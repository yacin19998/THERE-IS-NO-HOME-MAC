// RabbitGeometry.js — procedural geometry helpers used to sculpt THE RABBIT.
// Everything is generated from math: skinned tubes (smooth bending limbs and
// ears), noisy ellipsoids, capsule segments, surface patches and stitching.
import * as THREE from 'three';

export function rng(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Average normals of vertices that share a position (hides UV seams / poles).
export function weldNormals(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const map = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = Math.round(pos.getX(i) * 5000) + ',' + Math.round(pos.getY(i) * 5000) + ',' + Math.round(pos.getZ(i) * 5000);
    let e = map.get(k);
    if (!e) { e = { x: 0, y: 0, z: 0, ids: [] }; map.set(k, e); }
    e.x += nor.getX(i); e.y += nor.getY(i); e.z += nor.getZ(i); e.ids.push(i);
  }
  for (const e of map.values()) {
    const l = Math.hypot(e.x, e.y, e.z) || 1;
    for (const i of e.ids) nor.setXYZ(i, e.x / l, e.y / l, e.z / l);
  }
  nor.needsUpdate = true;
  return geo;
}

export function scaleUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geo;
}

// Minimal merge for indexed or non-indexed geometries (position/normal/uv).
export function mergeGeometries(list) {
  let vCount = 0, iCount = 0;
  for (const g of list) {
    vCount += g.attributes.position.count;
    iCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2);
  const idx = new Uint32Array(iCount);
  let vo = 0, io = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, vo * 3);
    if (n) nor.set(n.array, vo * 3);
    if (u) uv.set(u.array, vo * 2);
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.array[i] + vo; }
    else { for (let i = 0; i < p.count; i++) idx[io++] = i + vo; }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// Smooth plush-like ellipsoid with low-frequency lumpiness.
export function noisyEllipsoid(rx, ry, rz, o = {}) {
  const { w = 20, h = 14, amp = 0.025, seed = 1, uvDensity = 2.2 } = o;
  const R = rng(seed);
  const ph = [R() * 6.28, R() * 6.28, R() * 6.28];
  const g = new THREE.SphereGeometry(1, w, h);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + amp * (Math.sin(x * 4.1 + ph[0]) * Math.cos(y * 3.3 + ph[1]) + 0.7 * Math.sin(z * 5.3 + x * 2.1 + ph[2]));
    p.setXYZ(i, x * rx * n, y * ry * n, z * rz * n);
  }
  g.computeVertexNormals();
  weldNormals(g);
  const circ = Math.PI * (rx + rz);
  scaleUV(g, Math.max(1, Math.round(circ * uvDensity)), Math.max(1, Math.round(Math.PI * ry * uvDensity)));
  return g;
}

// Tapered capsule hanging down from its pivot (y=0 down to y=-len).
export function capsuleSegment(r0, r1, len, o = {}) {
  const { radial = 12, cap = 6, sx = 1, sz = 1, uvDensity = 2.2 } = o;
  const pts = [];
  for (let i = 0; i <= cap; i++) {
    const a = -Math.PI / 2 + (i / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0001, r1 * Math.cos(a)), -len + r1 * Math.sin(a)));
  }
  for (let i = 1; i <= cap; i++) {
    const a = (i / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0001, r0 * Math.cos(a)), r0 * Math.sin(a)));
  }
  const g = new THREE.LatheGeometry(pts, radial);
  g.scale(sx, 1, sz);
  const circ = Math.PI * (r0 + r1);
  scaleUV(g, Math.max(1, Math.round(circ * uvDensity)), Math.max(1, (len + r0 + r1) * uvDensity));
  return g;
}

// ---------------------------------------------------------------------------
// Skinning
// ---------------------------------------------------------------------------
// joints: distance along the tube axis of each bone. bw: half width of the soft
// blend zone around every joint. Weights telescope so they always sum to 1.
export function applySkinning(geo, joints, bw, axisFn) {
  const pos = geo.attributes.position;
  const n = pos.count, B = joints.length;
  const idx = new Uint16Array(n * 4), wts = new Float32Array(n * 4);
  const b = new Array(B + 1);
  for (let v = 0; v < n; v++) {
    const s = axisFn(pos.getX(v), pos.getY(v), pos.getZ(v));
    b[0] = 1; b[B] = 0;
    for (let k = 1; k < B; k++) b[k] = sstep(joints[k] - bw, joints[k] + bw, s);
    let slot = 0, total = 0;
    for (let i = 0; i < B && slot < 4; i++) {
      const w = b[i] - b[i + 1];
      if (w > 1e-4) { idx[v * 4 + slot] = i; wts[v * 4 + slot] = w; total += w; slot++; }
    }
    if (total === 0) { idx[v * 4] = B - 1; wts[v * 4] = 1; total = 1; }
    for (let k = 0; k < 4; k++) wts[v * 4 + k] /= total;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  return geo;
}

// A smooth tube along local Y (dir = -1 hangs down, +1 grows up) bound to a
// chain of bones. profile(t) -> [rx, rz, cx, cz].
export function createSkinnedTube(o) {
  const { length, dir = -1, rings = 28, radial = 22, profile, joints, bw = 0.08, seed = 1, lump = 0.012, uvDensity = 2.2 } = o;
  const R = rng(seed);
  const ph = [R() * 6.28, R() * 6.28, R() * 6.28];
  const lumpAt = (t, a) => 1 + lump * (Math.sin(a * 3 + t * 9 + ph[0]) + 0.7 * Math.sin(a * 5 - t * 13 + ph[1]) + 0.5 * Math.sin(a * 2 + t * 21 + ph[2]));
  const sample = (t, a, out = new THREE.Vector3()) => {
    const [rx, rz, cx, cz] = profile(Math.min(1, Math.max(0, t)));
    const l = lumpAt(t, a);
    return out.set(cx + Math.sin(a) * rx * l, dir * t * length, cz + Math.cos(a) * rz * l);
  };
  const normalAt = (t, a) => {
    const e = 0.004;
    const p = sample(t, a), pt = sample(Math.min(1, t + e), a), pa = sample(t, a + e);
    const n = new THREE.Vector3().subVectors(pt, p).cross(new THREE.Vector3().subVectors(pa, p)).normalize();
    const [, , cx, cz] = profile(Math.min(1, Math.max(0, t)));
    if (n.x * (p.x - cx) + n.z * (p.z - cz) < 0) n.negate();
    return n;
  };

  const verts = [], uvs = [], index = [];
  let avgR = 0;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const [rx, rz] = profile(t);
    avgR += (rx + rz) / 2 / (rings + 1);
  }
  const uRep = Math.max(1, Math.round(2 * Math.PI * avgR * uvDensity));
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const p = sample(t, a);
      verts.push(p.x, p.y, p.z);
      uvs.push((j / radial) * uRep, t * length * uvDensity);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = (i + 1) * (radial + 1) + j, c = b + 1, d = a + 1;
      if (dir < 0) { index.push(a, b, d, b, c, d); } else { index.push(a, d, b, b, d, c); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  weldNormals(geometry);
  const axisFn = (x, y) => dir * y;
  applySkinning(geometry, joints, bw, axisFn);

  const bones = joints.map((s, i) => {
    const bone = new THREE.Bone();
    bone.position.set(0, i === 0 ? 0 : dir * (s - joints[i - 1]), 0);
    return bone;
  });
  for (let i = 1; i < bones.length; i++) bones[i - 1].add(bones[i]);
  return { geometry, bones, sample, normalAt, length, dir, joints, bw, axisFn, profile };
}

// A raised, sewn-on patch following the tube surface (ragged outline).
export function createSurfacePatch(tube, o) {
  const { t0, t1, a0, a1, offset = 0.006, jitter = 0.18, seed = 1, rows = 8, cols = 10, uvDensity = 2.2 } = o;
  const R = rng(seed);
  const verts = [], uvs = [], index = [];
  const grid = [];
  for (let i = 0; i <= rows; i++) {
    grid[i] = [];
    for (let j = 0; j <= cols; j++) {
      const edge = i === 0 || i === rows || j === 0 || j === cols;
      const jt = edge ? (R() - 0.5) * jitter * (t1 - t0) : 0;
      const ja = edge ? (R() - 0.5) * jitter * (a1 - a0) : 0;
      const t = t0 + (i / rows) * (t1 - t0) + jt;
      const a = a0 + (j / cols) * (a1 - a0) + ja;
      const n = tube.normalAt(t, a);
      const lift = offset * (edge ? 0.8 : 1);
      const p = tube.sample(t, a).addScaledVector(n, lift);
      grid[i][j] = { p, n };
      verts.push(p.x, p.y, p.z);
      uvs.push(j / cols * (a1 - a0) * 0.3 * uvDensity + seed, (i / rows) * (t1 - t0) * tube.length * uvDensity);
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j, b = (i + 1) * (cols + 1) + j, c = b + 1, d = a + 1;
      if (tube.dir < 0) { index.push(a, b, d, b, c, d); } else { index.push(a, d, b, b, d, c); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  applySkinning(geometry, tube.joints, tube.bw, tube.axisFn);

  // border polyline (clockwise) for stitching
  const border = [];
  for (let j = 0; j <= cols; j++) border.push(grid[0][j]);
  for (let i = 1; i <= rows; i++) border.push(grid[i][cols]);
  for (let j = cols - 1; j >= 0; j--) border.push(grid[rows][j]);
  for (let i = rows - 1; i > 0; i--) border.push(grid[i][0]);
  border.push(border[0]);
  return { geometry, border };
}

// Thread: a continuous thin tube plus short cross stitches along a polyline of
// {p, n} points. Returned geometry is merged (static) — caller may skin it.
export function buildStitchGeometry(points, o = {}) {
  const { spacing = 0.03, half = 0.014, radius = 0.0028, slant = 0.35, lift = 0.0025, thread = true } = o;
  if (points.length < 2) return null;
  const pieces = [];
  const curvePts = points.map(q => q.p.clone().addScaledVector(q.n, lift));
  if (thread) {
    const curve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.2);
    pieces.push(new THREE.TubeGeometry(curve, Math.max(8, points.length * 2), radius, 3, false));
  }
  // walk the polyline at constant spacing
  let carry = 0;
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4();
  for (let i = 0; i < points.length - 1; i++) {
    const a = curvePts[i], b = curvePts[i + 1];
    const seg = a.distanceTo(b);
    if (seg < 1e-6) continue;
    const T = new THREE.Vector3().subVectors(b, a).divideScalar(seg);
    const N = points[i].n;
    const B = new THREE.Vector3().crossVectors(T, N).normalize();
    let d = spacing - carry;
    while (d <= seg) {
      const c = a.clone().addScaledVector(T, d);
      const dirV = B.clone().multiplyScalar(1).addScaledVector(T, slant).normalize();
      const g = new THREE.CylinderGeometry(radius * 0.95, radius * 0.95, half * 2, 3, 1, true);
      q.setFromUnitVectors(up, dirV);
      m.compose(c, q, new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(m);
      pieces.push(g);
      d += spacing;
    }
    carry = seg - (d - spacing);
  }
  return mergeGeometries(pieces.map(g => {
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  }));
}

// Helper used by the rabbit builder: create a SkinnedMesh that will be bound
// later (after the whole hierarchy is assembled) to a skeleton.
export function makeSkinned(geometry, material, name) {
  const m = new THREE.SkinnedMesh(geometry, material);
  m.name = name || '';
  m.frustumCulled = false;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
