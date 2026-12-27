// Procedural toy props. Shared geometries/materials keep draw cost low.
import * as THREE from 'three';

const G = {};
const geo = (k, f) => G[k] || (G[k] = f());
const SPH = () => geo('sph', () => new THREE.SphereGeometry(1, 12, 10));
const BOX = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const CYL = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 10));
const CONE = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 12));

const matCache = new Map();
export function mat(hex, rough = 0.95, metal = 0) {
  const k = hex + '_' + rough + '_' + metal;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }));
  return matCache.get(k);
}
function part(parent, g, m, x, y, z, sx, sy = sx, sz = sx, cast = false) {
  const p = new THREE.Mesh(g, m); p.position.set(x, y, z); p.scale.set(sx, sy, sz); p.castShadow = cast; p.receiveShadow = true;
  p.updateMatrix(); p.matrixAutoUpdate = false; parent.add(p); return p;
}

export function teddy(w, parent, x, y, z, s = 1, color = 0x8a6a46, ry = 0, watch = false) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
  const fur = mat(color, 1), light = mat(new THREE.Color(color).multiplyScalar(1.35).getHex(), 1), black = mat(0x050505, 0.3);
  part(g, SPH(), fur, 0, 0.26, 0, 0.22, 0.26, 0.2);
  part(g, SPH(), fur, 0, 0.62, 0, 0.17, 0.16, 0.15);
  part(g, SPH(), fur, -0.12, 0.76, 0, 0.065); part(g, SPH(), fur, 0.12, 0.76, 0, 0.065);
  part(g, SPH(), light, 0, 0.58, 0.12, 0.075, 0.06, 0.06);
  part(g, SPH(), black, 0, 0.6, 0.18, 0.025);
  part(g, SPH(), black, -0.06, 0.66, 0.135, 0.02); part(g, SPH(), black, 0.06, 0.66, 0.135, 0.02);
  part(g, SPH(), fur, -0.24, 0.3, 0.03, 0.07, 0.12, 0.07); part(g, SPH(), fur, 0.24, 0.3, 0.03, 0.07, 0.12, 0.07);
  part(g, SPH(), fur, -0.1, 0.06, 0.05, 0.09, 0.08, 0.1); part(g, SPH(), fur, 0.1, 0.06, 0.05, 0.09, 0.08, 0.1);
  parent.add(g); if (watch && w) w.watchers.push({ obj: g });
  return g;
}

export function doll(w, parent, x, y, z, s = 1, dress = 0x7a2f3a, ry = 0, watch = false) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
  const skin = mat(0xcdb9a6, 0.5), hair = mat(0x1a1210, 0.9), cloth = mat(dress, 0.95), black = mat(0x050505, 0.2);
  part(g, CONE(), cloth, 0, 0.32, 0, 0.2, 0.5, 0.2);
  part(g, SPH(), skin, 0, 0.66, 0, 0.1);
  part(g, SPH(), hair, 0, 0.7, -0.02, 0.105, 0.09, 0.1);
  part(g, SPH(), black, -0.04, 0.665, 0.085, 0.018); part(g, SPH(), black, 0.04, 0.665, 0.085, 0.018);
  part(g, CYL(), skin, -0.05, 0.03, 0, 0.025, 0.12, 0.025); part(g, CYL(), skin, 0.05, 0.03, 0, 0.025, 0.12, 0.025);
  part(g, CYL(), skin, -0.17, 0.42, 0, 0.02, 0.22, 0.02); part(g, CYL(), skin, 0.17, 0.42, 0, 0.02, 0.22, 0.02);
  parent.add(g); if (watch && w) w.watchers.push({ obj: g });
  return g;
}

export function robot(parent, x, y, z, s = 1, color = 0xb23b2f, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
  const body = mat(color, 0.5, 0.3), grey = mat(0x7d8083, 0.4, 0.7), glow = mat(0xc8c060, 0.4);
  part(g, BOX(), body, 0, 0.3, 0, 0.3, 0.35, 0.2); part(g, BOX(), grey, 0, 0.58, 0, 0.2, 0.2, 0.18);
  part(g, BOX(), glow, -0.05, 0.6, 0.095, 0.05, 0.03, 0.01); part(g, BOX(), glow, 0.05, 0.6, 0.095, 0.05, 0.03, 0.01);
  part(g, CYL(), grey, 0, 0.74, 0, 0.012, 0.12, 0.012);
  part(g, BOX(), grey, -0.2, 0.3, 0, 0.05, 0.28, 0.05); part(g, BOX(), grey, 0.2, 0.3, 0, 0.05, 0.28, 0.05);
  part(g, CYL(), grey, -0.1, 0.07, 0, 0.07, 0.04, 0.07); part(g, CYL(), grey, 0.1, 0.07, 0, 0.07, 0.04, 0.07);
  parent.add(g); return g;
}

// Instanced coloured cubes (toy blocks)
export function blockPile(parent, x, y, z, n = 14, spread = 0.4, size = 0.1) {
  const im = new THREE.InstancedMesh(BOX(), mat(0xffffff, 0.7), n); const d = new THREE.Object3D();
  const cols = [0xc94f3d, 0xe0b73a, 0x3f8f6b, 0x4a6fb5, 0xd97a2b];
  for (let i = 0; i < n; i++) {
    d.position.set(x + (Math.random() - 0.5) * spread * 2, y + size / 2 + Math.floor(i / 6) * size, z + (Math.random() - 0.5) * spread * 2);
    d.rotation.set(0, Math.random() * 3, 0); d.scale.setScalar(size * (0.8 + Math.random() * 0.4)); d.updateMatrix();
    im.setMatrixAt(i, d.matrix); im.setColorAt(i, new THREE.Color(cols[i % cols.length]).multiplyScalar(0.7));
  }
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = true;
  parent.add(im); return im;
}

// Instanced pale doll heads / plastic eyes in a bin
export function headBin(parent, x, y, z, n = 30, w = 0.5, d = 0.35) {
  const im = new THREE.InstancedMesh(SPH(), mat(0xcdb9a6, 0.5), n); const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    o.position.set(x + (Math.random() - 0.5) * w, y + Math.random() * 0.08, z + (Math.random() - 0.5) * d);
    o.scale.setScalar(0.06 + Math.random() * 0.02); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
  }
  im.instanceMatrix.needsUpdate = true; parent.add(im); return im;
}

// Crates / goods on shelves with per-instance colour
export function goods(parent, boxes, palette = [0x7a5a3a, 0x4a6a8a, 0x8a4a3a, 0x6a6a4a, 0x3f5f4f]) {
  const im = new THREE.InstancedMesh(BOX(), mat(0xffffff, 0.85), boxes.length); const o = new THREE.Object3D();
  boxes.forEach((b, i) => {
    o.position.set(b[0], b[1], b[2]); o.rotation.set(0, b[6] || 0, 0); o.scale.set(b[3], b[4], b[5]); o.updateMatrix();
    im.setMatrixAt(i, o.matrix); im.setColorAt(i, new THREE.Color(palette[i % palette.length]).multiplyScalar(0.55 + Math.random() * 0.3));
  });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = true; im.receiveShadow = true;
  parent.add(im); return im;
}
