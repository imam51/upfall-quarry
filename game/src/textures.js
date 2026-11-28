// Every texture is drawn here, pixel by pixel, into one 96x16 atlas. No image
// files and no borrowed art: the look is generated from code at load time.
import * as THREE from 'three';

export const TILE = 16;
export const TILE_COUNT = 6;

function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paint(ctx, ox, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(ox + x, y, 1, 1);
}

function scatter(ctx, ox, rand, colors, count) {
  for (let i = 0; i < count; i += 1) {
    paint(ctx, ox, Math.floor(rand() * TILE), Math.floor(rand() * TILE), colors[Math.floor(rand() * colors.length)]);
  }
}

function turfTop(ctx, ox) {
  const rand = makeRandom(11);
  ctx.fillStyle = '#6cc957';
  ctx.fillRect(ox, 0, TILE, TILE);
  scatter(ctx, ox, rand, ['#7fdb63', '#5cb84a', '#8ce87a', '#67c951'], 120);
  for (let i = 0; i < 5; i += 1) {
    paint(ctx, ox, Math.floor(rand() * TILE), Math.floor(rand() * TILE), '#f6e487');
  }
}

function turfSide(ctx, ox) {
  const rand = makeRandom(23);
  ctx.fillStyle = '#8a5c3d';
  ctx.fillRect(ox, 0, TILE, TILE);
  scatter(ctx, ox, rand, ['#7a4f33', '#9b6b49', '#845638', '#6f472e'], 90);
  for (let x = 0; x < TILE; x += 1) {
    const depth = 3 + (rand() > 0.55 ? 1 : 0);
    for (let y = 0; y < depth; y += 1) {
      paint(ctx, ox, x, y, y === 0 ? '#8ce87a' : y === depth - 1 ? '#4f9f43' : '#67c951');
    }
  }
  paint(ctx, ox, 5, 10, '#6f472e');
  paint(ctx, ox, 11, 7, '#9b6b49');
}

function slate(ctx, ox) {
  const rand = makeRandom(37);
  ctx.fillStyle = '#93a7ba';
  ctx.fillRect(ox, 0, TILE, TILE);
  scatter(ctx, ox, rand, ['#8699ac', '#a4b8c8', '#7d92a6', '#9fb3c4'], 130);
  ctx.fillStyle = '#74889c';
  ctx.fillRect(ox + 3, 4, 4, 1);
  ctx.fillRect(ox + 4, 5, 1, 3);
  ctx.fillRect(ox + 10, 11, 4, 1);
  ctx.fillStyle = '#b3c6d4';
  ctx.fillRect(ox + 2, 9, 2, 1);
  ctx.fillRect(ox + 9, 2, 3, 1);
}

function ember(ctx, ox) {
  const rand = makeRandom(53);
  ctx.fillStyle = '#c07a45';
  ctx.fillRect(ox, 0, TILE, TILE);
  for (let x = 0; x < TILE; x += 1) {
    const shade = x % 4 === 0 ? '#a96533' : x % 4 === 1 ? '#d99a63' : '#c07a45';
    for (let y = 0; y < TILE; y += 1) {
      if (rand() > 0.22) paint(ctx, ox, x, y, shade);
    }
  }
  ctx.fillStyle = '#8f5228';
  ctx.fillRect(ox + 3, 6, 10, 1);
  ctx.fillRect(ox + 7, 2, 1, 12);
  ctx.fillStyle = '#e8b07a';
  ctx.fillRect(ox + 5, 11, 2, 1);
}

function prism(ctx, ox) {
  const rand = makeRandom(71);
  ctx.fillStyle = '#7fe0f0';
  ctx.fillRect(ox, 0, TILE, TILE);
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#a9f2fd' : '#5fc8dc';
    const x = Math.floor(rand() * 14);
    const y = Math.floor(rand() * 14);
    ctx.fillRect(ox + x, y, 3, 1);
    ctx.fillRect(ox + x + 2, y + 1, 1, 3);
  }
  scatter(ctx, ox, rand, ['#d6fbff', '#8aeaf6'], 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + 4, 5, 1, 1);
  ctx.fillRect(ox + 11, 9, 1, 1);
  ctx.fillRect(ox + 8, 2, 1, 1);
}

function cloud(ctx, ox) {
  const rand = makeRandom(97);
  ctx.fillStyle = '#f3eadf';
  ctx.fillRect(ox, 0, TILE, TILE);
  scatter(ctx, ox, rand, ['#fff9f2', '#e8dccd', '#f8f1e7'], 110);
  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(ox + 2, 3, 5, 3);
  ctx.fillRect(ox + 9, 8, 4, 3);
  ctx.fillStyle = '#e3d6c6';
  ctx.fillRect(ox + 6, 11, 6, 2);
  ctx.fillRect(ox + 1, 12, 4, 1);
}

/** Draws the atlas and returns a NearestFiltered THREE.CanvasTexture. */
export function makeBlockTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = TILE * TILE_COUNT;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const tiles = [turfTop, turfSide, slate, ember, prism, cloud];
  tiles.forEach((draw, i) => draw(ctx, i * TILE));

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** UV window of one tile, inset slightly so filtering never samples a neighbour. */
export function tileUV(tile) {
  const pad = 0.0015;
  return { u0: tile / TILE_COUNT + pad, u1: (tile + 1) / TILE_COUNT - pad };
}
