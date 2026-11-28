// Generation of the two islands: a broad lowland slab and, far above it, a
// hanging island whose underside is walkable once gravity is flipped. The world
// is a small bounded voxel grid so lookups stay a single array index.
import { AIR, TURF, SLATE, EMBER, PRISM, CLOUD } from './blocks.js';

export const BOUNDS = { x0: -32, y0: -24, z0: -32, sx: 64, sy: 72, sz: 64 };

export const LOWLAND = { cx: 0, cz: 0, radius: 19 };
export const SKY_ISLAND = { cx: 7, cz: 3, radius: 12.5, baseY: 26 };

const { x0, y0, z0, sx, sy, sz } = BOUNDS;
const VOLUME = sx * sy * sz;

function noise2(x, z) {
  return Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
}

function frac(v) {
  return v - Math.floor(v);
}

function edgeRadius(cx, cz, radius, x, z, phase) {
  const a = Math.atan2(z - cz, x - cx);
  return radius + Math.sin(a * 3 + phase) * 2.4 + Math.cos(a * 5 - phase * 1.7) * 1.7 + Math.sin(a * 7) * 0.8;
}

export class World {
  constructor() {
    this.data = new Uint8Array(VOLUME);
    this.crystals = [];
    this.spawn = { x: 0, z: 10, y: 2.5 };
    this.generate();
  }

  index(x, y, z) {
    return (y - y0) * sx * sz + (z - z0) * sx + (x - x0);
  }

  inside(x, y, z) {
    return x >= x0 && x < x0 + sx && y >= y0 && y < y0 + sy && z >= z0 && z < z0 + sz;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  solid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  /** Highest solid block in a column, searching down from `from`. */
  topSolid(x, z, from = 16) {
    for (let y = from; y >= y0; y -= 1) {
      if (this.solid(x, y, z)) return y;
    }
    return null;
  }

  /** Lowest solid block in a column, searching up from `from`: the ceiling of the sky island. */
  bottomSolid(x, z, from = 20) {
    for (let y = from; y < y0 + sy; y += 1) {
      if (this.solid(x, y, z)) return y;
    }
    return null;
  }

  generate() {
    this.data.fill(AIR);
    this.buildLowland();
    this.buildSkyIsland();
    this.plantTrees();
    this.hangStalactites();
    this.placeCrystals();
    this.placeShards();
  }

  buildLowland() {
    const { cx, cz, radius } = LOWLAND;
    for (let x = cx - 26; x <= cx + 26; x += 1) {
      for (let z = cz - 26; z <= cz + 26; z += 1) {
        const dist = Math.hypot((x - cx) * 0.96, z - cz);
        const edge = edgeRadius(cx, cz, radius, x, z, 0.6);
        if (dist > edge) continue;
        const t = 1 - dist / edge;
        const crown = Math.sin(x * 0.19) * 0.9 + Math.cos(z * 0.23) * 0.8 + Math.pow(t, 3) * 2.1;
        const top = Math.round(crown);
        const depth = Math.round(2 + 11 * Math.pow(t, 0.65));
        for (let y = top - depth; y <= top; y += 1) {
          this.set(x, y, z, y === top ? TURF : SLATE);
        }
      }
    }
  }

  buildSkyIsland() {
    const { cx, cz, radius, baseY } = SKY_ISLAND;
    for (let x = cx - 18; x <= cx + 18; x += 1) {
      for (let z = cz - 18; z <= cz + 18; z += 1) {
        const dist = Math.hypot((x - cx) * 0.98, (z - cz) * 1.06);
        const edge = edgeRadius(cx, cz, radius, x, z, 0.3);
        if (dist > edge) continue;
        const t = 1 - dist / edge;
        const base = Math.round(baseY + Math.sin(x * 0.31) * 0.7 + Math.cos(z * 0.27) * 0.6);
        const thick = Math.round(2 + 7 * Math.pow(t, 0.8));
        for (let y = base; y <= base + thick; y += 1) {
          let id = SLATE;
          if (y <= base + 1) id = CLOUD;
          else if (y === base + thick && t > 0.3) id = TURF;
          this.set(x, y, z, id);
        }
      }
    }
  }

  plantTrees() {
    const spots = [
      { x: -8, z: 6, h: 5 },
      { x: 11, z: -3, h: 4 },
      { x: -15, z: -10, h: 4 },
      { x: 4, z: -16, h: 3 },
    ];
    for (const spot of spots) {
      const ground = this.topSolid(spot.x, spot.z);
      if (ground === null) continue;
      for (let i = 1; i <= spot.h; i += 1) this.set(spot.x, ground + i, spot.z, EMBER);
      const crownY = ground + spot.h;
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
          if (corner) continue;
          if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
            this.set(spot.x + dx, crownY, spot.z + dz, TURF);
          }
          this.set(spot.x + dx, crownY + 1, spot.z + dz, TURF);
        }
      }
      this.set(spot.x, crownY + 2, spot.z, TURF);
      this.set(spot.x + 1, crownY + 2, spot.z, TURF);
      this.set(spot.x, crownY + 2, spot.z + 1, TURF);
    }

    // Two trees on the sky island's top, seen in silhouette from the underside.
    for (const spot of [{ x: 7, z: 4, h: 5 }, { x: 10, z: 0, h: 4 }]) {
      const ground = this.topSolid(spot.x, spot.z, 42);
      if (ground === null || ground < 30) continue;
      for (let i = 1; i <= spot.h; i += 1) this.set(spot.x, ground + i, spot.z, EMBER);
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          this.set(spot.x + dx, ground + spot.h + 1, spot.z + dz, TURF);
        }
      }
      this.set(spot.x, ground + spot.h + 2, spot.z, TURF);
    }
  }

  hangStalactites() {
    const { cx, cz, baseY } = SKY_ISLAND;
    const spots = [
      [-4, 6, 2],
      [7, -6, 3],
      [15, 7, 2],
      [-1, 12, 1],
      [12, -2, 1],
      [4, -8, 2],
    ];
    for (const [dx, dz, len] of spots) {
      const x = cx + dx;
      const z = cz + dz;
      const base = this.bottomSolid(x, z, baseY - 6);
      if (base === null) continue;
      for (let i = 1; i <= len; i += 1) this.set(x, base - i, z, i === len ? PRISM : CLOUD);
    }
  }

  placeCrystals() {
    const lowSpots = [
      [-11, -2],
      [9, -7],
      [11, 7],
      [-6, 10],
      [-13, 7],
      [2, -13],
    ];
    for (const [x, z] of lowSpots) {
      const top = this.topSolid(x, z);
      if (top === null) continue;
      const cy = top + 1.6;
      this.crystals.push({ x: x + 0.5, y: cy, z: z + 0.5, island: 'low', collected: false });
    }

    const skySpots = [
      [0, 0],
      [-5, -2],
      [5, 2],
      [-1, 7],
      [4, 6],
      [-4, 3],
    ];
    for (const [dx, dz] of skySpots) {
      const x = SKY_ISLAND.cx + dx;
      const z = SKY_ISLAND.cz + dz;
      const base = this.bottomSolid(x, z, SKY_ISLAND.baseY - 8);
      if (base === null) continue;
      const cy = base - 1.35;
      this.crystals.push({ x: x + 0.5, y: cy, z: z + 0.5, island: 'sky', collected: false });
    }

    this.spawn = { x: -1.5, z: 12.5, y: (this.topSolid(-1, 12) ?? 0) + 1.9 };
  }

  placeShards() {
    // Small prism clusters that catch the light near the lowland rim.
    const spots = [
      [-17, 3, 1],
      [15, 10, 1],
      [-3, -18, 1],
      [14, -12, 1],
      [-18, -6, 1],
    ];
    for (const [x, z, h] of spots) {
      const top = this.topSolid(x, z);
      if (top === null) continue;
      for (let i = 1; i <= h; i += 1) this.set(x, top + i, z, PRISM);
    }
  }
}
