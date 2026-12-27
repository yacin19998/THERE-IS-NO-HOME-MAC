// RabbitSkin.js — helpers that dress skinned limbs: seams, sewn patches, tears.
import * as THREE from 'three';
import {
  applySkinning, buildStitchGeometry, createSurfacePatch, makeSkinned,
  mergeGeometries, noisyEllipsoid, rng, sstep,
} from './RabbitGeometry.js';

// Piecewise smooth profile from keys [t, rx, rz, cx, cz].
export function keyProfile(keys) {
  return (t) => {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1];
    const u = sstep(a[0], b[0], t);
    const L = (k) => (a[k] || 0) * (1 - u) + (b[k] || 0) * u;
    return [L(1), L(2), L(3), L(4)];
  };
}

// Register a skinned mesh so it is bound to its tube's skeleton after the
// whole hierarchy has been assembled (see bindAll).
export function skinTo(rig, tube, mesh) {
  let g = rig.skinGroups.find((x) => x.tube === tube);
  if (!g) { g = { tube, meshes: [] }; rig.skinGroups.push(g); }
  g.meshes.push(mesh);
}

export function bindAll(rig) {
  rig.root.updateMatrixWorld(true);
  for (const g of rig.skinGroups) {
    const sk = new THREE.Skeleton(g.tube.bones);
    for (const m of g.meshes) m.bind(sk);
    g.skeleton = sk;
  }
}

// Mount a tube: root bone + main mesh under `mount`.
export function mountLimb(rig, mount, tube, material, name) {
  const mesh = makeSkinned(tube.geometry, material, name);
  mount.add(tube.bones[0]);
  mount.add(mesh);
  skinTo(rig, tube, mesh);
  return mesh;
}

function addSkinnedGeometry(rig, mount, tube, geo, material, name, shadow = true) {
  applySkinning(geo, tube.joints, tube.bw, tube.axisFn);
  const m = makeSkinned(geo, material, name);
  m.castShadow = shadow;
  mount.add(m);
  skinTo(rig, tube, m);
  return m;
}

export function seamPoints(tube, t0, t1, a, n = 26) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + (i / n) * (t1 - t0);
    pts.push({ p: tube.sample(t, a), n: tube.normalAt(t, a) });
  }
  return pts;
}

export function addSeam(rig, mount, tube, mats, t0, t1, a, o = {}) {
  const pts = seamPoints(tube, t0, t1, a, o.n || 26);
  const geo = buildStitchGeometry(pts, { spacing: o.spacing || 0.032, half: o.half || 0.014, radius: o.radius || 0.0026 });
  return addSkinnedGeometry(rig, mount, tube, geo, mats.thread, 'seam', false);
}

export function addPatch(rig, mount, tube, mats, o) {
  const { geometry, border } = createSurfacePatch(tube, o);
  const mat = o.material || mats.purple;
  const mesh = addSkinnedGeometry(rig, mount, tube, geometry, mat, 'patch');
  const sg = buildStitchGeometry(border, { spacing: 0.026, half: 0.012, radius: 0.0024, lift: 0.004 });
  if (sg) addSkinnedGeometry(rig, mount, tube, sg, mats.thread, 'patchStitch', false);
  return mesh;
}

// A rip in the fabric: dark hollow, ragged flaps around the rim, stuffing.
export function addTear(rig, mount, tube, mats, o) {
  const { t, a, dt = 0.05, da = 0.35, seed = 7 } = o;
  const R = rng(seed);
  const hole = createSurfacePatch(tube, {
    t0: t - dt / 2, t1: t + dt / 2, a0: a - da / 2, a1: a + da / 2,
    offset: 0.004, jitter: 0.9, seed, rows: 5, cols: 6,
  });
  addSkinnedGeometry(rig, mount, tube, hole.geometry, mats.hollow, 'tearHollow', false);

  // ragged flaps along the border, bent outward from the centre
  const center = tube.sample(t, a);
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4();
  const flaps = [];
  const border = hole.border;
  for (let i = 0; i < border.length - 1; i += 2) {
    const { p, n } = border[i];
    const out = new THREE.Vector3().subVectors(p, center).normalize();
    const dir = n.clone().multiplyScalar(0.8).addScaledVector(out, 0.55 + R() * 0.4).normalize();
    const h = 0.025 + R() * 0.035;
    const g = new THREE.ConeGeometry(0.011 + R() * 0.008, h, 5, 1);
    g.translate(0, h / 2, 0);
    q.setFromUnitVectors(up, dir);
    m.compose(p.clone().addScaledVector(n, 0.003), q, new THREE.Vector3(1, 1, 0.45));
    g.applyMatrix4(m);
    flaps.push(g);
  }
  if (flaps.length) addSkinnedGeometry(rig, mount, tube, mergeGeometries(flaps), mats.creamDark, 'tearFlaps');

  // stuffing puffs poking out
  const puffs = [];
  const n0 = tube.normalAt(t, a);
  for (let i = 0; i < 4; i++) {
    const g = noisyEllipsoid(0.018 + R() * 0.02, 0.014 + R() * 0.012, 0.018 + R() * 0.02, { w: 10, h: 8, amp: 0.25, seed: seed + i });
    const off = new THREE.Vector3((R() - 0.5) * da * 0.18, (R() - 0.5) * dt * tube.length * 0.4, (R() - 0.5) * 0.02);
    const pos = center.clone().addScaledVector(n0, 0.008 + R() * 0.012).add(off);
    g.translate(pos.x, pos.y, pos.z);
    puffs.push(g);
  }
  addSkinnedGeometry(rig, mount, tube, mergeGeometries(puffs), mats.stuffing, 'stuffing');
}
