// The render stage: one WebGLRenderer, a soft gradient sky dome with a sun glow,
// warm key light, cool hemisphere fill, shadows, and drifting cloud puffs that
// give the two islands a sense of height.
import * as THREE from 'three';

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 lowColor;
uniform vec3 sunColor;
uniform vec3 sunDir;
void main() {
  float h = vDir.y;
  vec3 col = mix(horizonColor, topColor, smoothstep(0.0, 0.6, h));
  col = mix(col, lowColor, smoothstep(0.02, -0.55, h));
  float d = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
  col += sunColor * (pow(d, 240.0) * 1.5 + pow(d, 7.0) * 0.22);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const SUN_DIR = new THREE.Vector3(0.46, 0.8, 0.4).normalize();

export function createStage(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id = 'view';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdff1ff, 90, 260);

  const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 900);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 20),
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3f9df2) },
        horizonColor: { value: new THREE.Color(0xe4f6ff) },
        lowColor: { value: new THREE.Color(0xc4e2f7) },
        sunColor: { value: new THREE.Color(0xfff6d8) },
        sunDir: { value: SUN_DIR.clone() },
      },
    }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xcfeaff, 0x7d6a58, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1d2, 2.15);
  sun.position.copy(SUN_DIR).multiplyScalar(110);
  sun.target.position.set(3, 10, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -52;
  sun.shadow.camera.right = 52;
  sun.shadow.camera.top = 52;
  sun.shadow.camera.bottom = -52;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 230;
  sun.shadow.bias = -0.0009;
  sun.shadow.normalBias = 0.045;
  scene.add(sun, sun.target);

  const rim = new THREE.DirectionalLight(0x8ec9ff, 0.55);
  rim.position.set(-60, 20, -50);
  scene.add(rim);

  const clouds = buildClouds();
  scene.add(clouds.group);

  const scenery = buildDistantRocks();
  scene.add(scenery);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, sky, sun, clouds, resize };
}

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

function buildClouds() {
  const rand = makeRandom(20261128);
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9dc8ee, emissiveIntensity: 0.28 });
  const drifters = [];
  for (let c = 0; c < 26; c += 1) {
    const cloud = new THREE.Group();
    const puffs = 4 + Math.floor(rand() * 4);
    for (let p = 0; p < puffs; p += 1) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.5 + rand() * 6, 1.1 + rand() * 1.6, 2 + rand() * 5), material);
      box.position.set((p - puffs / 2) * (2.4 + rand() * 1.2), rand() * 1.4, (rand() - 0.5) * 4.5);
      box.rotation.y = rand() * 0.6;
      cloud.add(box);
    }
    const angle = rand() * Math.PI * 2;
    const radius = 62 + rand() * 120;
    cloud.position.set(Math.cos(angle) * radius, -30 + rand() * 82, Math.sin(angle) * radius);
    cloud.scale.setScalar(0.9 + rand() * 1.5);
    group.add(cloud);
    drifters.push({ cloud, speed: 0.35 + rand() * 0.5 });
  }
  function update(dt) {
    for (const d of drifters) {
      d.cloud.position.x += d.speed * dt;
      if (d.cloud.position.x > 190) d.cloud.position.x = -190;
    }
  }
  return { group, update };
}

function buildDistantRocks() {
  const rand = makeRandom(77231);
  const group = new THREE.Group();
  const slate = new THREE.MeshLambertMaterial({ color: 0x9db2c4 });
  const grass = new THREE.MeshLambertMaterial({ color: 0x86c96f });
  for (let i = 0; i < 9; i += 1) {
    const rock = new THREE.Group();
    const size = 2.5 + rand() * 5;
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), slate);
    body.scale.y = 0.65 + rand() * 0.4;
    rock.add(body);
    if (rand() > 0.4) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.72, size * 0.72, size * 0.22, 6), grass);
      cap.position.y = size * 0.5;
      rock.add(cap);
    }
    const angle = rand() * Math.PI * 2;
    const radius = 95 + rand() * 95;
    rock.position.set(Math.cos(angle) * radius, -6 + rand() * 62, Math.sin(angle) * radius);
    rock.rotation.y = rand() * Math.PI;
    rock.scale.setScalar(0.8 + rand() * 1.4);
    group.add(rock);
  }
  return group;
}
