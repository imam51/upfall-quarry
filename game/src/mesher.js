// Turns the voxel array into triangle meshes, one BufferGeometry per 16-block
// chunk. Only faces with open air in front of them are emitted, each with a
// baked ambient-occlusion shade in its vertex colours, so the world keeps its
// chunky readability without a texture file or a heavy light setup.
import * as THREE from 'three';
import { AIR, BLOCKS } from './blocks.js';
import { tileUV } from './textures.js';

export const CHUNK = 16;

// Faces are given by an origin plus two axes u, v with u x v = normal, which
// keeps every quad's winding counter-clockwise when seen from outside.
const FACES = [
  { normal: [1, 0, 0], origin: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], shade: 0.84 },
  { normal: [-1, 0, 0], origin: [0, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: 0.72 },
  { normal: [0, 1, 0], origin: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], shade: 1.0 },
  { normal: [0, -1, 0], origin: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 0.55 },
  { normal: [0, 0, 1], origin: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], shade: 0.9 },
  { normal: [0, 0, -1], origin: [1, 0, 0], u: [-1, 0, 0], v: [0, 1, 0], shade: 0.66 },
];

const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

function tileFor(info, face) {
  if (face.normal[1] === 1) return info.top;
  if (face.normal[1] === -1) return info.bottom;
  return info.side;
}

function jitter(x, y, z, faceIndex) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + faceIndex * 19.19) * 43758.5453;
  return 0.965 + (h - Math.floor(h)) * 0.07;
}

/** Builds one chunk's geometry, or returns null when the chunk is empty. */
export function buildChunkGeometry(world, chunkX, chunkY, chunkZ) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const ox = chunkX * CHUNK;
  const oy = chunkY * CHUNK;
  const oz = chunkZ * CHUNK;

  for (let x = ox; x < ox + CHUNK; x += 1) {
    for (let y = oy; y < oy + CHUNK; y += 1) {
      for (let z = oz; z < oz + CHUNK; z += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const info = BLOCKS[id];
        if (!info) continue;

        for (let f = 0; f < FACES.length; f += 1) {
          const face = FACES[f];
          const [nx, ny, nz] = face.normal;
          if (world.solid(x + nx, y + ny, z + nz)) continue;

          const [ux, uy, uz] = face.u;
          const [vx, vy, vz] = face.v;
          const tile = tileFor(info, face);
          const { u0, u1 } = tileUV(tile);
          const shade = face.shade * jitter(x, y, z, f);
          const corners = [];

          for (const [cu, cv] of CORNERS) {
            const px = x + face.origin[0] + ux * cu + vx * cv;
            const py = y + face.origin[1] + uy * cu + vy * cv;
            const pz = z + face.origin[2] + uz * cu + vz * cv;

            // Vertex AO: the two edge neighbours and the diagonal behind this corner.
            const su = cu === 1 ? 1 : -1;
            const sv = cv === 1 ? 1 : -1;
            const bx = x + nx;
            const by = y + ny;
            const bz = z + nz;
            const side1 = world.solid(bx + ux * su, by + uy * su, bz + uz * su) ? 1 : 0;
            const side2 = world.solid(bx + vx * sv, by + vy * sv, bz + vz * sv) ? 1 : 0;
            const diagonal = world.solid(bx + ux * su + vx * sv, by + uy * su + vy * sv, bz + uz * su + vz * sv) ? 1 : 0;
            const ao = side1 && side2 ? 0 : 3 - (side1 + side2 + diagonal);
            const light = shade * (0.66 + 0.34 * (ao / 3));

            corners.push({
              x: px,
              y: py,
              z: pz,
              u: u0 + (u1 - u0) * cu,
              v: 0.004 + 0.992 * cv,
              light,
            });
          }

          // Two triangles per quad, counter-clockwise from outside.
          for (const i of [0, 1, 2, 0, 2, 3]) {
            const c = corners[i];
            positions.push(c.x, c.y, c.z);
            normals.push(nx, ny, nz);
            uvs.push(c.u, c.v);
            colors.push(c.light, c.light, c.light);
          }
        }
      }
    }
  }

  if (positions.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
