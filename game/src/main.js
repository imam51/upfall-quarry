// UPFALL's game loop: title / playing / dying / won / lost states, voxel edits,
// crystal collection, first-person camera (including the upside-down roll when
// gravity flips), and the ?shot= staging used for screenshots.
import * as THREE from 'three';
import { World } from './world.js';
import { buildChunkGeometry, CHUNK } from './mesher.js';
import { makeBlockTexture } from './textures.js';
import { BLOCKS, HOTBAR, AIR } from './blocks.js';
import { createStage } from './scene.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { UI } from './ui.js';

const TOTAL_CRYSTALS = 12;
const MINE_RANGE = 6;
const SENSITIVITY = 0.0023;

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(210, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(120, 240, 255, 0.7)');
  grad.addColorStop(0.65, 'rgba(60, 200, 255, 0.16)');
  grad.addColorStop(1, 'rgba(40, 170, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Amanatides-Woo voxel traversal; returns the first solid block and the face it was hit on. */
function raycastVoxel(world, origin, dir, maxDist) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
  const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
  const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;
  const dX = stepX !== 0 ? Math.abs(1 / dir.x) : Infinity;
  const dY = stepY !== 0 ? Math.abs(1 / dir.y) : Infinity;
  const dZ = stepZ !== 0 ? Math.abs(1 / dir.z) : Infinity;
  let tX = stepX !== 0 ? (stepX > 0 ? x + 1 - origin.x : origin.x - x) * dX : Infinity;
  let tY = stepY !== 0 ? (stepY > 0 ? y + 1 - origin.y : origin.y - y) * dY : Infinity;
  let tZ = stepZ !== 0 ? (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * dZ : Infinity;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;
  for (let i = 0; i < 160; i += 1) {
    if (world.solid(x, y, z)) return { x, y, z, nx, ny, nz };
    if (t > maxDist) break;
    if (tX < tY && tX < tZ) {
      x += stepX;
      t = tX;
      tX += dX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tY < tZ) {
      y += stepY;
      t = tY;
      tY += dY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      t = tZ;
      tZ += dZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
  }
  return null;
}

export class Game {
  constructor() {
    this.stage = createStage(document.getElementById('stage'));
    this.ui = new UI();
    this.sfx = new Sfx();

    this.blockMaterial = new THREE.MeshLambertMaterial({ map: makeBlockTexture(), vertexColors: true });
    this.chunkGroup = new THREE.Group();
    this.stage.scene.add(this.chunkGroup);
    this.chunkMeshes = new Map();

    this.crystalGroup = new THREE.Group();
    this.stage.scene.add(this.crystalGroup);
    this.crystalGeometry = new THREE.OctahedronGeometry(0.46, 0);
    this.crystalMaterial = new THREE.MeshLambertMaterial({ color: 0xc8fbff, emissive: 0x2ba9c9, flatShading: true });
    this.glowMaterial = new THREE.SpriteMaterial({
      map: glowTexture(),
      color: 0x9ff4ff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.005, 1.005, 1.005)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
    );
    this.highlight.visible = false;
    this.stage.scene.add(this.highlight);

    this.particleGeometry = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    this.particles = [];

    this.world = new World();
    this.rebuildWorld();
    this.player = new Player(this.world, this.world.spawn);
    this.buildCrystals();

    this.yaw = 0;
    this.pitch = -0.05;
    this.roll = 0;
    this.selected = 0;
    this.crystalCount = 0;
    this.lowCount = 0;
    this.skyCount = 0;
    this.dug = 0;
    this.flips = 0;
    this.elapsed = 0;
    this.startedAt = 0;
    this.state = 'title';
    this.titleTime = 0;
    this.last = performance.now();
    this.flipCooldown = 0;
    this.dyingTimer = 0;
    this.shotPending = false;
    this.shotFrames = 0;

    const canvas = this.stage.renderer.domElement;
    this.input = new Input(canvas, {
      flip: () => this.flipGravity(),
      mine: () => this.tryMine(),
      place: () => this.tryPlace(),
      select: (i) => this.selectSlot(i),
      scroll: (d) => this.selectSlot((this.selected + d + HOTBAR.length) % HOTBAR.length),
      lockChange: (locked) => {
        if (!locked && this.state === 'playing') this.ui.setPaused(true);
        else this.ui.setPaused(false);
      },
    });
    canvas.addEventListener('click', () => {
      if (this.state === 'playing' && !this.input.locked) this.input.lock();
    });
    document.getElementById('pause').addEventListener('click', () => {
      this.sfx.unlock();
      if (this.state === 'playing') this.input.lock();
    });

    document.getElementById('btn-start').addEventListener('click', () => {
      this.sfx.unlock();
      this.sfx.ui();
      this.startRun();
      this.input.lock();
    });
    document.getElementById('btn-again').addEventListener('click', () => {
      this.sfx.ui();
      this.startRun();
      this.input.lock();
    });
    document.getElementById('btn-retry').addEventListener('click', () => {
      this.sfx.ui();
      this.startRun();
      this.input.lock();
    });

    this.ui.setCrystals(0, 0, 0);
    this.ui.setDug(0);
    this.ui.setGravity(false);
    this.ui.setTime(0);
    this.ui.setSelected(0);

    const thisRef = this;
    const debug = new URLSearchParams(window.location.search).has('debug');
    window.__upfall = {
      debug,
      snapshot: () => ({
        x: thisRef.player.x,
        y: thisRef.player.y,
        z: thisRef.player.z,
        onGround: thisRef.player.onGround,
        flipped: thisRef.player.flipped,
        crystals: thisRef.crystalCount,
        blocksDug: thisRef.dug,
        flips: thisRef.flips,
        state: thisRef.state,
      }),
      get y() { return thisRef.player.y; },
      get onGround() { return thisRef.player.onGround; },
      get flipped() { return thisRef.player.flipped; },
      get crystals() { return thisRef.crystalCount; },
      get crystalsTotal() { return TOTAL_CRYSTALS; },
      get blocksDug() { return thisRef.dug; },
      get flips() { return thisRef.flips; },
      get state() { return thisRef.state; },
      get x() { return thisRef.player.x; },
      get z() { return thisRef.player.z; },
    };
  }

  boot() {
    const shot = new URLSearchParams(window.location.search).get('shot');
    if (shot) this.stageShot(shot);
    else this.showTitle();
    window.__shotReady = false;
    requestAnimationFrame(this.tick);
  }

  /* ---------- world & meshes ---------- */

  chunkKey(cx, cy, cz) {
    return `${cx},${cy},${cz}`;
  }

  rebuildWorld() {
    for (const mesh of this.chunkMeshes.values()) {
      this.chunkGroup.remove(mesh);
      mesh.geometry.dispose();
    }
    this.chunkMeshes.clear();
    const minX = Math.floor(-32 / CHUNK);
    const maxX = Math.floor((32 - 1) / CHUNK);
    const minY = Math.floor(-24 / CHUNK);
    const maxY = Math.floor((48 - 1) / CHUNK);
    const minZ = Math.floor(-32 / CHUNK);
    const maxZ = Math.floor((32 - 1) / CHUNK);
    for (let cx = minX; cx <= maxX; cx += 1) {
      for (let cy = minY; cy <= maxY; cy += 1) {
        for (let cz = minZ; cz <= maxZ; cz += 1) {
          this.rebuildChunk(cx, cy, cz);
        }
      }
    }
  }

  rebuildChunk(cx, cy, cz) {
    const key = this.chunkKey(cx, cy, cz);
    const existing = this.chunkMeshes.get(key);
    if (existing) {
      this.chunkGroup.remove(existing);
      existing.geometry.dispose();
      this.chunkMeshes.delete(key);
    }
    const geometry = buildChunkGeometry(this.world, cx, cy, cz);
    if (!geometry) return;
    const mesh = new THREE.Mesh(geometry, this.blockMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.chunkGroup.add(mesh);
    this.chunkMeshes.set(key, mesh);
  }

  rebuildAt(x, y, z) {
    const seen = new Set();
    for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const cx = Math.floor((x + dx) / CHUNK);
      const cy = Math.floor((y + dy) / CHUNK);
      const cz = Math.floor((z + dz) / CHUNK);
      const key = this.chunkKey(cx, cy, cz);
      if (seen.has(key)) continue;
      seen.add(key);
      this.rebuildChunk(cx, cy, cz);
    }
  }

  setBlock(x, y, z, id) {
    this.world.set(x, y, z, id);
    this.rebuildAt(x, y, z);
  }

  buildCrystals() {
    this.crystalGroup.clear();
    for (const crystal of this.world.crystals) {
      const group = new THREE.Group();
      group.position.set(crystal.x, crystal.y, crystal.z);
      const mesh = new THREE.Mesh(this.crystalGeometry, this.crystalMaterial);
      mesh.castShadow = false;
      group.add(mesh);
      const glow = new THREE.Sprite(this.glowMaterial);
      glow.scale.setScalar(2.6);
      group.add(glow);
      this.crystalGroup.add(group);
      crystal.group = group;
      crystal.mesh = mesh;
      crystal.glow = glow;
      crystal.phase = (crystal.x * 0.7 + crystal.z * 1.3) % 6.28;
    }
  }

  /* ---------- run lifecycle ---------- */

  showTitle() {
    this.state = 'title';
    this.titleTime = 1.2;
    this.ui.showTitle();
    this.highlight.visible = false;
  }

  startRun(pose = null) {
    this.world = new World();
    this.rebuildWorld();
    this.buildCrystals();
    this.player.reset(this.world, pose ?? this.world.spawn);
    this.crystalCount = 0;
    this.lowCount = 0;
    this.skyCount = 0;
    this.dug = 0;
    this.flips = 0;
    this.elapsed = 0;
    this.startedAt = performance.now();
    this.roll = 0;
    this.yaw = pose?.yaw ?? 0;
    this.pitch = pose?.pitch ?? -0.04;
    this.state = 'playing';
    this.flipCooldown = 0;
    this.dyingTimer = 0;
    if (pose?.flipped) {
      this.player.flipped = true;
      this.roll = Math.PI;
      this.player.onGround = this.player.groundProbe(this.world);
    }
    this.ui.showPlay();
    this.ui.setCrystals(0, 0, 0);
    this.ui.setDug(0);
    this.ui.setGravity(this.player.flipped);
    this.ui.setTime(0);
    this.ui.setSelected(this.selected);
    this.applyCamera();
  }

  win() {
    this.state = 'won';
    this.input.unlock();
    this.highlight.visible = false;
    this.sfx.win();
    this.ui.showWin({ time: this.elapsed, dug: this.dug, flips: this.flips });
  }

  lose() {
    this.state = 'lost';
    this.input.unlock();
    this.highlight.visible = false;
    this.sfx.lose();
    const reason = this.player.y > 0
      ? 'You drifted up past the hanging island and into open sky.'
      : 'You fell past the edge of the lowland and into the clouds.';
    this.ui.showLose(reason, { crystals: this.crystalCount, time: this.elapsed });
  }

  /* ---------- actions ---------- */

  selectSlot(index) {
    this.selected = index;
    this.ui.setSelected(index);
  }

  flipGravity() {
    if (this.state !== 'playing' || this.flipCooldown > 0) return;
    this.player.flipped = !this.player.flipped;
    this.flips += 1;
    this.flipCooldown = 0.28;
    this.player.vy = this.player.gravityDir * 2.6;
    this.player.onGround = false;
    this.sfx.flip(this.player.flipped);
    this.ui.setGravity(this.player.flipped);
    this.ui.toast(this.player.flipped ? 'GRAVITY UP' : 'GRAVITY DOWN', 900);
  }

  tryMine() {
    if (this.state !== 'playing') return;
    const hit = this.target();
    if (!hit) return;
    this.setBlock(hit.x, hit.y, hit.z, AIR);
    this.dug += 1;
    this.ui.setDug(this.dug);
    this.sfx.mine();
    this.spawnBurst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, this.blockColor(hit.x, hit.y, hit.z), 9);
    if (this.dug === 1) this.ui.toast('BLOCK MINED', 800);
  }

  tryPlace() {
    if (this.state !== 'playing') return;
    const hit = this.target();
    if (!hit) return;
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (this.world.get(x, y, z) !== AIR) return;
    if (this.blockHitsPlayer(x, y, z)) return;
    this.setBlock(x, y, z, HOTBAR[this.selected]);
    this.sfx.place();
  }

  blockColor(x, y, z) {
    const id = this.world.get(x, y, z);
    const info = BLOCKS[id];
    return new THREE.Color(info ? info.swatch : '#ffffff');
  }

  blockHitsPlayer(x, y, z) {
    const p = this.player;
    const halfW = 0.32;
    const halfH = 0.86;
    return (
      p.x + halfW > x && p.x - halfW < x + 1 &&
      p.y + halfH > y && p.y - halfH < y + 1 &&
      p.z + halfW > z && p.z - halfW < z + 1
    );
  }

  target() {
    const eye = this.player.eye();
    const dir = new THREE.Vector3();
    this.stage.camera.getWorldDirection(dir);
    return raycastVoxel(this.world, eye, dir, MINE_RANGE);
  }

  spawnBurst(x, y, z, color, count) {
    for (let i = 0; i < count; i += 1) {
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.particleGeometry, material);
      mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6);
      mesh.scale.setScalar(0.6 + Math.random() * 0.9);
      this.stage.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 4,
        vy: 1.5 + Math.random() * 3.5,
        vz: (Math.random() - 0.5) * 4,
        life: 0.6 + Math.random() * 0.25,
        maxLife: 0.85,
      });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      if (p.life <= 0) {
        this.stage.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  /* ---------- per-frame ---------- */

  applyCamera() {
    const eye = this.player.eye();
    const camera = this.stage.camera;
    camera.position.set(eye.x, eye.y, eye.z);
    camera.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.stage.sky.position.copy(camera.position);
  }

  updatePlay(dt) {
    const mouse = this.input.consumeMouse();
    this.yaw -= mouse.dx * SENSITIVITY;
    this.pitch -= mouse.dy * SENSITIVITY;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));

    const targetRoll = this.player.flipped ? Math.PI : 0;
    let delta = targetRoll - this.roll;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.roll += delta * (1 - Math.exp(-11 * dt));

    const forward = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
    const right = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
    const wish = this.input.wish(forward, right);
    const jump = this.input.consumeJump(dt);
    this.flipCooldown = Math.max(0, this.flipCooldown - dt);

    this.player.update(dt, wish, jump, this.world);
    this.elapsed = (performance.now() - this.startedAt) / 1000;
    this.ui.setTime(this.elapsed);
    this.applyCamera();

    const hit = this.target();
    this.highlight.visible = Boolean(hit);
    if (hit) this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);

    this.collectCrystals();

    if (this.crystalCount >= TOTAL_CRYSTALS) {
      this.win();
      return;
    }
    if (this.player.y < -38 || this.player.y > 70) {
      this.state = 'dying';
      this.dyingTimer = 0;
      this.ui.setPaused(false);
    }
  }

  updateDying(dt) {
    this.dyingTimer += dt;
    this.player.update(dt, { x: 0, z: 0, moving: false }, false, this.world);
    this.elapsed = (performance.now() - this.startedAt) / 1000;
    this.ui.setTime(this.elapsed);
    this.applyCamera();
    if (this.dyingTimer > 0.75) this.lose();
  }

  updateTitle(dt) {
    this.titleTime += dt;
    const t = this.titleTime;
    const camera = this.stage.camera;
    const radius = 54;
    camera.position.set(Math.cos(t * 0.1) * radius + 4, 24 + Math.sin(t * 0.18) * 3.5, Math.sin(t * 0.1) * radius + 3);
    camera.lookAt(4, 13, 2);
    this.stage.sky.position.copy(camera.position);
  }

  updateCrystals(dt) {
    const t = performance.now() / 1000;
    for (const crystal of this.world.crystals) {
      if (!crystal.group || crystal.collected) continue;
      crystal.group.rotation.y += dt * 1.4;
      crystal.mesh.rotation.x += dt * 0.5;
      const bob = Math.sin(t * 2 + crystal.phase) * 0.12;
      crystal.group.position.y = crystal.y + bob;
      const pulse = 2.35 + Math.sin(t * 3 + crystal.phase) * 0.28;
      crystal.glow.scale.setScalar(pulse);
    }
  }

  collectCrystals() {
    for (const crystal of this.world.crystals) {
      if (crystal.collected) continue;
      const dx = crystal.x - this.player.x;
      const dy = crystal.y - this.player.y;
      const dz = crystal.z - this.player.z;
      if (dx * dx + dy * dy + dz * dz > 3.4) continue;
      crystal.collected = true;
      crystal.group.visible = false;
      this.crystalCount += 1;
      if (crystal.island === 'low') this.lowCount += 1;
      else this.skyCount += 1;
      this.sfx.collect(this.crystalCount - 1);
      this.ui.setCrystals(this.crystalCount, this.lowCount, this.skyCount);
      this.ui.toast(`SKY-CRYSTAL ${this.crystalCount} / ${TOTAL_CRYSTALS}`, 1400);
      this.spawnBurst(crystal.x, crystal.y, crystal.z, new THREE.Color(0x9ff4ff), 14);
      if (this.crystalCount === 6) this.ui.toast('SIX FOUND — THE OTHER SIX HANG ABOVE', 2200);
    }
  }

  tick = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;

    if (this.state === 'playing') this.updatePlay(dt);
    else if (this.state === 'dying') this.updateDying(dt);
    else if (this.state === 'title') this.updateTitle(dt);

    this.updateCrystals(dt);
    this.updateParticles(dt);
    this.stage.clouds.update(dt);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);

    if (this.shotPending) {
      this.shotFrames += 1;
      if (this.shotFrames >= 4) {
        window.__shotReady = true;
        this.shotPending = false;
      }
    }
    requestAnimationFrame(this.tick);
  };

  /* ---------- screenshot scenes ---------- */

  stand(x, z, extra = 1.95) {
    const top = this.world.topSolid(x, z);
    return (top === null ? 0 : top + 1) + extra - 0.85;
  }

  poseAt(x, y, z, targetX, targetY, targetZ, flipped = false) {
    const eyeOffset = flipped ? -0.62 : 0.62;
    const dx = targetX - x;
    const dy = targetY - (y + eyeOffset);
    const dz = targetZ - z;
    return {
      x,
      y,
      z,
      flipped,
      yaw: Math.atan2(-dx, -dz),
      pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    };
  }

  seedBuild() {
    // A small ember-and-prism gateway plus a dug pit, so a play screenshot
    // shows the world built in as well as mined.
    const top = this.world.topSolid(10, 9) ?? 0;
    for (let i = 1; i <= 3; i += 1) {
      this.world.set(10, top + i, 9, 3);
      this.world.set(14, top + i, 9, 3);
    }
    for (let x = 10; x <= 14; x += 1) this.world.set(x, top + 4, 9, 4);
    for (let x = 7; x <= 9; x += 1) this.world.set(x, top, 6, AIR);
    this.world.set(13, top + 1, 14, 4);
    this.world.set(13, top + 2, 14, 4);
    this.rebuildWorld();
  }

  stageShot(name) {
    if (name === 'title') {
      this.showTitle();
      this.titleTime = 1.35;
      this.applyCamera();
    } else if (name === 'play') {
      const x = -6;
      const z = 17;
      const pose = this.poseAt(x, this.stand(x, z), z, 9, 8, 1);
      this.startRun(pose);
      this.seedBuild();
      this.elapsed = 83;
      this.startedAt = performance.now() - 83000;
      this.dug = 34;
      this.ui.setTime(83);
      this.ui.setDug(34);
      this.crystalCount = 3;
      this.lowCount = 3;
      this.ui.setCrystals(3, 3, 0);
      for (let i = 0; i < 3; i += 1) {
        this.world.crystals[i].collected = true;
        this.world.crystals[i].group.visible = false;
      }
      this.applyCamera();
    } else if (name === 'sky') {
      const x = 8;
      const z = 11;
      const base = this.world.bottomSolid(x, z, 20) ?? 26;
      const pose = this.poseAt(x + 0.5, base - 0.85, z, 2, base - 4, 1, true);
      this.startRun(pose);
      this.elapsed = 131;
      this.startedAt = performance.now() - 131000;
      this.dug = 47;
      this.flips = 4;
      this.crystalCount = 7;
      this.lowCount = 6;
      this.skyCount = 1;
      this.ui.setCrystals(7, 6, 1);
      this.ui.setTime(131);
      this.ui.setDug(47);
      for (const crystal of this.world.crystals) {
        if (crystal.island === 'low' || (crystal.island === 'sky' && crystal !== this.world.crystals[6])) {
          crystal.collected = true;
          crystal.group.visible = false;
        }
      }
      this.applyCamera();
    } else if (name === 'win') {
      const x = 8;
      const z = 11;
      const base = this.world.bottomSolid(x, z, 20) ?? 26;
      const pose = this.poseAt(x + 0.5, base - 0.85, z, 2, base - 4, 1, true);
      this.startRun(pose);
      this.elapsed = 244;
      this.dug = 61;
      this.flips = 9;
      for (const crystal of this.world.crystals) {
        crystal.collected = true;
        crystal.group.visible = false;
      }
      this.crystalCount = 12;
      this.lowCount = 6;
      this.skyCount = 6;
      this.ui.setCrystals(12, 6, 6);
      this.ui.setTime(244);
      this.ui.setDug(61);
      this.state = 'won';
      this.ui.showWin({ time: 244, dug: 61, flips: 9 });
      this.applyCamera();
    } else if (name === 'lose') {
      const x = -15;
      const z = 8;
      const pose = this.poseAt(x, this.stand(x, z), z, -28, -6, 14);
      this.startRun(pose);
      this.elapsed = 96;
      this.startedAt = performance.now() - 96000;
      this.crystalCount = 5;
      this.lowCount = 5;
      this.dug = 23;
      this.ui.setCrystals(5, 5, 0);
      this.ui.setTime(96);
      this.ui.setDug(23);
      this.state = 'lost';
      this.ui.showLose('You fell past the edge of the lowland and into the clouds.', { crystals: 5, time: 96 });
      this.applyCamera();
    } else {
      this.showTitle();
      this.applyCamera();
    }
    this.shotPending = true;
    this.shotFrames = 0;
  }
}

const game = new Game();
game.boot();
