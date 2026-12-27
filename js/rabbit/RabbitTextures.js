// RabbitTextures.js — fully procedural canvas textures (no external assets).
// Produces color / normal / roughness maps for the plush fabric, the faded
// purple patches, the inner mouth, the eyes and the stitching.
import * as THREE from 'three';

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

// Small deterministic PRNG so the rabbit looks identical on every load.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tileable value-noise on a grid, returns Float32Array height field in 0..1
function noiseField(size, cells, rand) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  const out = new Float32Array(size * size);
  const smooth = t => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, fy = (y / size) * cells;
      const x0 = Math.floor(fx) % cells, y0 = Math.floor(fy) % cells;
      const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      const tx = smooth(fx - Math.floor(fx)), ty = smooth(fy - Math.floor(fy));
      const a = g[y0 * cells + x0], b = g[y0 * cells + x1];
      const c = g[y1 * cells + x0], d = g[y1 * cells + x1];
      out[y * size + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
  }
  return out;
}

function fbm(size, rand, octaves = [4, 8, 16, 32], weights = [0.5, 0.28, 0.14, 0.08]) {
  const out = new Float32Array(size * size);
  octaves.forEach((cells, i) => {
    const f = noiseField(size, cells, rand);
    for (let k = 0; k < out.length; k++) out[k] += f[k] * weights[i];
  });
  return out;
}

function heightToNormal(height, size, strength) {
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((nz / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function toTexture(canvas, srgb, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
// Plush fabric: dirty cream pile with dark grime, tiny fibre strokes.
// ---------------------------------------------------------------------------
function buildFabric(kind, size, seed) {
  const rand = mulberry32(seed);
  const base = kind === 'purple' ? [112, 78, 140] : [214, 198, 160];
  const dark = kind === 'purple' ? [58, 36, 78] : [112, 92, 62];
  const grime = fbm(size, rand);
  const stains = fbm(size, mulberry32(seed + 77), [2, 4, 8], [0.6, 0.3, 0.1]);

  const color = makeCanvas(size), cctx = color.getContext('2d');
  const img = cctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    // grime builds up in low spots and in big blotchy stains
    const g = Math.min(1, Math.max(0, (0.55 - grime[i]) * 1.4 + (stains[i] - 0.45) * 1.1));
    const j = i * 4;
    for (let c = 0; c < 3; c++) {
      img.data[j + c] = base[c] * (1 - g) + dark[c] * g;
    }
    img.data[j + 3] = 255;
  }
  cctx.putImageData(img, 0, 0);

  // Fibre strokes: thousands of tiny light/dark hairs for a plush look.
  cctx.lineWidth = 1;
  for (let i = 0; i < size * 14; i++) {
    const x = rand() * size, y = rand() * size;
    const a = rand() * Math.PI * 2, l = 2 + rand() * 5;
    const light = rand() > 0.5;
    cctx.strokeStyle = light ? 'rgba(255,248,225,0.10)' : 'rgba(40,28,15,0.12)';
    cctx.beginPath();
    cctx.moveTo(x, y);
    cctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    cctx.stroke();
  }

  // Normal map: woven pile bumps + fibre strokes baked into a height field.
  const height = new Float32Array(size * size);
  const bump = fbm(size, mulberry32(seed + 5), [64, 128], [0.6, 0.4]);
  for (let i = 0; i < height.length; i++) height[i] = bump[i];
  const hc = makeCanvas(size), hctx = hc.getContext('2d');
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);
  const r2 = mulberry32(seed + 9);
  for (let i = 0; i < size * 10; i++) {
    const x = r2() * size, y = r2() * size, a = r2() * Math.PI * 2, l = 3 + r2() * 6;
    hctx.strokeStyle = r2() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
    hctx.beginPath(); hctx.moveTo(x, y);
    hctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); hctx.stroke();
  }
  const hd = hctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < height.length; i++) height[i] = height[i] * 0.5 + (hd[i * 4] / 255) * 0.5;
  const normal = heightToNormal(height, size, 3.2);

  // Roughness: very matte, slightly shinier where grime/oil collected.
  const rough = makeCanvas(size), rctx = rough.getContext('2d');
  const rimg = rctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 215 + grime[i] * 40;
    rimg.data[i * 4] = rimg.data[i * 4 + 1] = rimg.data[i * 4 + 2] = v;
    rimg.data[i * 4 + 3] = 255;
  }
  rctx.putImageData(rimg, 0, 0);

  return { color, normal, rough };
}

export function createRabbitMaterials(quality = 1) {
  const size = quality >= 1 ? 512 : 256;
  const cream = buildFabric('cream', size, 1337);
  const purple = buildFabric('purple', size, 4242);

  // UVs are authored in "tiles per meter" by RabbitGeometry, so repeat stays 1.
  const mkFabric = (maps, repeat, tint) => {
    const m = new THREE.MeshPhysicalMaterial({
      map: toTexture(maps.color, true, repeat),
      normalMap: toTexture(maps.normal, false, repeat),
      roughnessMap: toTexture(maps.rough, false, repeat),
      roughness: 1.0,
      metalness: 0.0,
      color: tint || 0xffffff,
      sheen: 1.0,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xfff3dc),
    });
    m.normalScale.set(1.1, 1.1);
    return m;
  };

  const materials = {
    cream: mkFabric(cream, 1),
    creamDark: mkFabric(cream, 1, 0xb9a98a),
    purple: mkFabric(purple, 1),
    // inside of the ears: faded pinkish-purple
    earInner: mkFabric(purple, 1, 0xd8a8c0),
    // stuffing poking out of rips
    stuffing: new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 1, metalness: 0 }),
    // dark hollow beneath torn fabric
    hollow: new THREE.MeshStandardMaterial({ color: 0x0a0605, roughness: 1, metalness: 0 }),
    // thick dark thread for seams and stitching
    thread: new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.85, metalness: 0 }),
    // inside of mouth: wet, dark crimson-black
    mouth: new THREE.MeshStandardMaterial({ color: 0x1b0507, roughness: 0.35, metalness: 0, emissive: 0x050000 }),
    // sharp teeth: stained yellowed porcelain, a bit glossy
    teeth: new THREE.MeshStandardMaterial({ color: 0xcfc29a, roughness: 0.38, metalness: 0.0 }),
    // eye socket / sclera: cracked, dirty glass-like button eye
    eyeWhite: new THREE.MeshPhysicalMaterial({
      color: 0xe4dcc0, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12,
    }),
    iris: new THREE.MeshStandardMaterial({
      color: 0x8a0f0f, roughness: 0.3, metalness: 0, emissive: 0x3a0000, emissiveIntensity: 0.9,
    }),
    pupil: new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.1, metalness: 0 }),
    nose: new THREE.MeshStandardMaterial({ color: 0x5a1830, roughness: 0.4, metalness: 0 }),
    claw: new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.6, metalness: 0.05 }),
  };
  materials.all = Object.values(materials).filter(v => v && v.isMaterial);
  return materials;
}
