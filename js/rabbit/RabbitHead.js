// RabbitHead.js — the skull shell, hinged jaw, cavernous smile, teeth, eyes,
// nose, whiskers and the two long floppy skinned ears.
//
// Head frame: origin = skull centre, +Z = face direction, +Y = up.
import * as THREE from 'three';
import {
  createSkinnedTube, mergeGeometries, noisyEllipsoid, rng, sstep, weldNormals,
  buildStitchGeometry, scaleUV,
} from './RabbitGeometry.js';
import { keyProfile, mountLimb, addSeam, addPatch, addTear } from './RabbitSkin.js';

const HR = { rx: 0.33, ry: 0.35, rz: 0.34 };
const MUZZLE = new THREE.Vector3(0, -0.22, 1).normalize();
const dirOf = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
const CHEEK_L = dirOf(1.0, -0.18), CHEEK_R = dirOf(-1.0, -0.18);

function radiusAt(d) {
  let r = 1 / Math.sqrt((d.x / HR.rx) ** 2 + (d.y / HR.ry) ** 2 + (d.z / HR.rz) ** 2);
  const ang = (v) => Math.acos(Math.min(1, Math.max(-1, d.dot(v))));
  const m = Math.exp(-((ang(MUZZLE) / 0.52) ** 2));
  const cl = Math.exp(-((ang(CHEEK_L) / 0.5) ** 2)), cr = Math.exp(-((ang(CHEEK_R) / 0.5) ** 2));
  const lump = 1 + 0.012 * (Math.sin(d.x * 9 + 1.3) * Math.cos(d.y * 7) + 0.6 * Math.sin(d.z * 8 + d.x * 4));
  return r * (1 + 0.34 * m + 0.10 * (cl + cr)) * lump;
}
export function headSurface(az, el, k = 1) {
  const d = dirOf(az, el);
  return d.clone().multiplyScalar(radiusAt(d) * k);
}

// Elevation of the mouth line at azimuth az: a wide smile curling up into the
// cheeks, then sweeping down and back so the jaw tapers away behind the face.
const AC = 1.25, T0 = -0.30, K = 0.36;
export function mouthLine(az) {
  const a = Math.abs(az);
  if (a <= AC) return T0 + K * (a / AC) ** 2;
  const te = T0 + K;
  return te - (te + Math.PI / 2 - 0.03) * sstep(AC, AC + 0.85, a);
}

// Parametric shell between two elevation functions.
function buildShell(lo, hi, k = 1, W = 96, H = 26) {
  const verts = [], uvs = [], index = [];
  for (let j = 0; j <= W; j++) {
    const az = -Math.PI + (j / W) * Math.PI * 2;
    const a = lo(az), b = hi(az);
    for (let i = 0; i <= H; i++) {
      const el = a + (i / H) * (b - a);
      const p = headSurface(az, el, k);
      verts.push(p.x, p.y, p.z);
      uvs.push((j / W) * 5, ((el + Math.PI / 2) / Math.PI) * 4);
    }
  }
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < H; i++) {
      const a = j * (H + 1) + i, b = a + 1, d = (j + 1) * (H + 1) + i, c = d + 1;
      index.push(a, d, b, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  weldNormals(g);
  return g;
}

const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
const quatZ = (dir) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());

function surfaceStitch(pts, o) {
  return buildStitchGeometry(pts.map((p) => ({ p: p.p, n: p.n })), o);
}
function seamOnHead(fn, n, o) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const d = fn(i / n).normalize();
    pts.push({ p: d.clone().multiplyScalar(radiusAt(d) * 1.0), n: d });
  }
  return surfaceStitch(pts, o);
}

export function buildHead(rig, mats) {
  const head = rig.head;
  const R = rng(1234);

  // ------------------------------------------------ shells
  const upper = shadowed(new THREE.Mesh(buildShell(mouthLine, () => Math.PI / 2), mats.cream));
  upper.name = 'headUpper';
  head.add(upper);

  const hinge = new THREE.Vector3(0, -0.12, -0.07);
  const jaw = new THREE.Group();
  jaw.name = 'jaw';
  jaw.position.copy(hinge);
  head.add(jaw);
  const jawGeo = buildShell(() => -Math.PI / 2, mouthLine, 1.0, 96, 20);
  jawGeo.translate(-hinge.x, -hinge.y, -hinge.z);
  const jawMesh = shadowed(new THREE.Mesh(jawGeo, mats.cream));
  jaw.add(jawMesh);

  // dark cavity inside the head, visible when the jaw opens
  const cavity = new THREE.Mesh(buildShell(() => -Math.PI / 2, () => Math.PI / 2, 0.9, 48, 24), mats.mouth);
  head.add(cavity);
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), mats.hollow);
  throat.position.set(0, -0.18, -0.06);
  throat.scale.set(1, 0.9, 1.1);
  head.add(throat);

  // ------------------------------------------------ smile: lips, stitches, teeth
  const upperPts = [], lowerPts = [];
  const N = 54;
  for (let i = 0; i <= N; i++) {
    const az = -1.22 + (i / N) * 2.44;
    const el = mouthLine(az);
    const d = dirOf(az, el);
    upperPts.push({ p: headSurface(az, el + 0.006, 1.003), n: d });
    lowerPts.push({ p: headSurface(az, el - 0.006, 1.003), n: d });
  }
  const lipUp = surfaceStitch(upperPts, { spacing: 0.052, half: 0.030, radius: 0.0042, lift: 0.002, slant: 0.5 });
  head.add(new THREE.Mesh(lipUp, mats.thread));
  const lipLow = surfaceStitch(lowerPts, { spacing: 0.052, half: 0.030, radius: 0.0042, lift: 0.002, slant: -0.5 });
  lipLow.translate(-hinge.x, -hinge.y, -hinge.z);
  jaw.add(new THREE.Mesh(lipLow, mats.thread));

  // teeth: irregular cones along the mouth line, upper hang down, lower point up
  const makeTeeth = (upperRow) => {
    const list = [];
    const count = upperRow ? 21 : 19;
    for (let i = 0; i < count; i++) {
      if (R() < 0.08) continue; // a missing tooth
      const u = (i + 0.5) / count;
      const az = (u - 0.5) * 2 * 1.08 + (R() - 0.5) * 0.03;
      const el = mouthLine(az);
      const d = dirOf(az, el);
      const cornerFade = 1 - 0.35 * Math.abs(az) / 1.1;
      const h = (0.045 + R() * 0.075) * cornerFade * (R() < 0.15 ? 1.45 : 1);
      const rad = 0.012 + R() * 0.012;
      const g = new THREE.ConeGeometry(rad, h, 4, 1);
      g.translate(0, h / 2, 0);
      // cone points +Y; flip for the upper row so tips hang downward
      const q = new THREE.Quaternion();
      const tilt = new THREE.Euler((R() - 0.5) * 0.45, (R() - 0.5) * 0.6, (R() - 0.5) * 0.5);
      q.setFromEuler(tilt);
      const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), upperRow ? Math.PI : 0);
      const align = quatZ(d);
      const m = new THREE.Matrix4().compose(
        headSurface(az, el + (upperRow ? 0.004 : -0.004), 0.992),
        align.multiply(q).multiply(flip),
        new THREE.Vector3(1, 1, 0.7)
      );
      g.applyMatrix4(m);
      list.push(g);
    }
    return mergeGeometries(list);
  };
  head.add(shadowed(new THREE.Mesh(makeTeeth(true), mats.teeth)));
  const lowTeeth = makeTeeth(false);
  lowTeeth.translate(-hinge.x, -hinge.y, -hinge.z);
  jaw.add(shadowed(new THREE.Mesh(lowTeeth, mats.teeth)));

  // the two huge rabbit incisors, chipped and too big
  for (const sx of [-1, 1]) {
    const h = 0.15 - (sx > 0 ? 0.02 : 0);
    const g = new THREE.ConeGeometry(0.036, h, 4, 1);
    g.translate(0, h / 2, 0);
    g.scale(1, 1, 0.55);
    const d = dirOf(sx * 0.085, mouthLine(0.085) + 0.02);
    const q = quatZ(d).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sx * 0.08));
    g.applyMatrix4(new THREE.Matrix4().compose(headSurface(sx * 0.085, mouthLine(0.085) + 0.006, 0.99), q, new THREE.Vector3(1, 1, 1)));
    head.add(shadowed(new THREE.Mesh(g, mats.teeth)));
  }

  // ------------------------------------------------ nose, philtrum, brows
  const noseAz = 0, noseEl = 0.02;
  const nose = shadowed(new THREE.Mesh(noisyEllipsoid(0.052, 0.036, 0.034, { seed: 5, amp: 0.05, w: 18, h: 12 }), mats.nose));
  nose.position.copy(headSurface(noseAz, noseEl, 1.0)).add(new THREE.Vector3(0, 0, 0.012));
  head.add(nose);
  const phil = [];
  for (let i = 0; i <= 8; i++) {
    const el = noseEl - 0.03 - (i / 8) * (noseEl - mouthLine(0) - 0.05);
    phil.push({ p: headSurface(0, el, 1.002), n: dirOf(0, el) });
  }
  head.add(new THREE.Mesh(surfaceStitch(phil, { spacing: 0.035, half: 0.012, radius: 0.0032, lift: 0.002 }), mats.thread));

  // ------------------------------------------------ eyes
  const eyes = [];
  for (const sx of [-1, 1]) {
    const az = sx * 0.64, el = 0.28;
    const d = dirOf(az, el);
    const anchor = new THREE.Group();
    anchor.position.copy(headSurface(az, el, 0.97));
    anchor.quaternion.copy(quatZ(d));
    head.add(anchor);

    const socket = new THREE.Mesh(noisyEllipsoid(0.135, 0.150, 0.045, { seed: 30 + sx, amp: 0.05, w: 20, h: 14 }), mats.hollow);
    socket.position.z = 0.012;
    anchor.add(socket);
    const bag = new THREE.Mesh(noisyEllipsoid(0.13, 0.05, 0.03, { seed: 33 + sx, amp: 0.08, w: 16, h: 10 }), mats.hollow);
    bag.position.set(0, -0.145, 0.0);
    bag.rotation.z = sx * 0.12;
    anchor.add(bag);

    const ball = new THREE.Group();
    ball.position.z = 0.02;
    anchor.add(ball);
    ball.add(shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.095, 28, 20), mats.eyeWhite)));
    const irisG = new THREE.SphereGeometry(0.0962, 28, 12, 0, Math.PI * 2, 0, 0.66);
    irisG.rotateX(Math.PI / 2);
    const iris = new THREE.Mesh(irisG, mats.iris);
    ball.add(iris);
    const pupilG = new THREE.SphereGeometry(0.0972, 24, 10, 0, Math.PI * 2, 0, 0.46);
    pupilG.rotateX(Math.PI / 2);
    const pupil = new THREE.Mesh(pupilG, mats.pupil);
    ball.add(pupil);

    // eyelid: a shaded cap hinged at the eye centre, slanted to look furious
    const lidG = new THREE.SphereGeometry(0.104, 24, 12, 0, Math.PI * 2, 0, 1.15);
    const lid = new THREE.Group();
    lid.position.z = 0.02;
    lid.rotation.z = -sx * 0.30;
    const lidMesh = shadowed(new THREE.Mesh(lidG, mats.creamDark));
    // cap pole is +Y so it covers the top of the eyeball; lid.rotation.x > 0 closes it
    lid.add(lidMesh);
    lid.userData.restX = 0.0;
    anchor.add(lid);

    const brow = shadowed(new THREE.Mesh(noisyEllipsoid(0.15, 0.032, 0.05, { seed: 40 + sx, amp: 0.06, w: 18, h: 10 }), mats.purple));
    brow.position.set(0, 0.125, 0.035);
    brow.rotation.z = -sx * 0.38;
    anchor.add(brow);
    eyes.push({ side: sx, anchor, ball, lid, iris, pupil });
  }

  // ------------------------------------------------ whiskers
  const whiskers = [];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const az = sx * 0.78, el = -0.16 - i * 0.05;
      const base = headSurface(az, el, 1.0);
      const out = new THREE.Vector3(sx, 0, 0.2).normalize();
      const pts = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        pts.push(base.clone().addScaledVector(out, t * 0.5).add(new THREE.Vector3(0, -0.02 - t * t * 0.14 + (1 - i) * t * 0.09, t * 0.12)));
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0026, 5, false);
      whiskers.push(g);
    }
  }
  head.add(new THREE.Mesh(mergeGeometries(whiskers), mats.thread));

  // ------------------------------------------------ head seams + sewn patches
  const seam1 = seamOnHead((t) => { const f = 0.12 + t * (Math.PI - 0.95); return new THREE.Vector3(0, Math.sin(f), Math.cos(f)); }, 40, { spacing: 0.034, half: 0.016 });
  head.add(new THREE.Mesh(seam1, mats.thread));
  const seam2 = seamOnHead((t) => { const f = 0.25 + t * (Math.PI - 0.5); return new THREE.Vector3(Math.cos(f), Math.sin(f) * 0.96, -0.08); }, 40, { spacing: 0.034, half: 0.016 });
  head.add(new THREE.Mesh(seam2, mats.thread));

  const headPatch = (az0, az1, el0, el1, seed, rows = 7, cols = 8) => {
    const Rp = rng(seed);
    const verts = [], uvs = [], index = [];
    const grid = [];
    for (let i = 0; i <= rows; i++) {
      grid[i] = [];
      for (let j = 0; j <= cols; j++) {
        const edge = i === 0 || j === 0 || i === rows || j === cols;
        const az = az0 + (j / cols) * (az1 - az0) + (edge ? (Rp() - 0.5) * 0.12 * (az1 - az0) : 0);
        const el = el0 + (i / rows) * (el1 - el0) + (edge ? (Rp() - 0.5) * 0.12 * (el1 - el0) : 0);
        const d = dirOf(az, el);
        const p = headSurface(az, el, 1.0).addScaledVector(d, edge ? 0.005 : 0.007);
        grid[i][j] = { p, n: d };
        verts.push(p.x, p.y, p.z); uvs.push(j * 0.5 + seed, i * 0.5);
      }
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j, b = (i + 1) * (cols + 1) + j, c = b + 1, d = a + 1;
      index.push(a, d, b, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    // flip winding check: normals must face away from the head centre
    const n0 = g.attributes.normal;
    if (n0.getX(Math.floor(n0.count / 2)) * verts[Math.floor(n0.count / 2) * 3] + n0.getY(Math.floor(n0.count / 2)) * verts[Math.floor(n0.count / 2) * 3 + 1] + n0.getZ(Math.floor(n0.count / 2)) * verts[Math.floor(n0.count / 2) * 3 + 2] < 0) {
      const idx = g.index.array;
      for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      g.computeVertexNormals();
    }
    const border = [];
    for (let j = 0; j <= cols; j++) border.push(grid[0][j]);
    for (let i = 1; i <= rows; i++) border.push(grid[i][cols]);
    for (let j = cols - 1; j >= 0; j--) border.push(grid[rows][j]);
    for (let i = rows - 1; i > 0; i--) border.push(grid[i][0]);
    border.push(border[0]);
    head.add(shadowed(new THREE.Mesh(g, mats.purple)));
    head.add(new THREE.Mesh(buildStitchGeometry(border, { spacing: 0.026, half: 0.012, radius: 0.0024, lift: 0.004 }), mats.thread));
  };
  headPatch(0.9, 1.35, -0.28, 0.12, 3);      // left cheek
  headPatch(-0.35, 0.40, 0.95, 1.30, 9, 6, 9); // forehead / crown

  // ------------------------------------------------ ears (skinned, 7-bone chains)
  rig.earBones = { L: [], R: [] };
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? 1 : -1;
    const earLen = 1.38;
    const joints = [0, 0.23, 0.46, 0.69, 0.92, 1.15, 1.38];
    const ear = createSkinnedTube({
      length: earLen, dir: -1, rings: 56, radial: 18, seed: 300 + sx, lump: 0.02, bw: 0.12, uvDensity: 2.2,
      joints,
      profile: keyProfile([
        [0.00, 0.060, 0.030, 0, 0],
        [0.10, 0.098, 0.026, 0, 0],
        [0.30, 0.118, 0.022, 0, 0],
        [0.62, 0.106, 0.020, 0, 0],
        [0.88, 0.070, 0.018, 0, 0],
        [0.97, 0.035, 0.014, 0, 0],
        [1.00, 0.004, 0.004, 0, 0],
      ]),
    });
    const mount = new THREE.Group();
    mount.name = 'earMount' + side;
    mount.position.set(sx * 0.15, 0.30, -0.06);
    mount.rotation.y = -sx * 0.30;
    head.add(mount);
    mountLimb(rig, mount, ear, mats.cream, 'ear' + side);
    ear.bones.forEach((b, i) => { b.name = 'ear' + side + i; });
    rig.earBones[side] = ear.bones;
    rig['ear' + side + 'Tube'] = ear;
    addPatch(rig, mount, ear, mats, { t0: 0.06, t1: 0.92, a0: -0.55, a1: 0.55, offset: 0.004, seed: 400 + sx, rows: 20, cols: 5, jitter: 0.1, material: mats.earInner });
    addSeam(rig, mount, ear, mats, 0.03, 0.97, Math.PI / 2, { n: 40 });
    addSeam(rig, mount, ear, mats, 0.03, 0.97, -Math.PI / 2, { n: 40 });
    if (side === 'L') {
      addTear(rig, mount, ear, mats, { t: 0.86, a: 2.9, dt: 0.12, da: 0.9, seed: 411 });
      addPatch(rig, mount, ear, mats, { t0: 0.55, t1: 0.72, a0: Math.PI - 0.6, a1: Math.PI + 0.6, seed: 412, rows: 7, cols: 7 });
    } else {
      addTear(rig, mount, ear, mats, { t: 0.40, a: 3.3, dt: 0.10, da: 0.8, seed: 421 });
    }
  }

  rig.jaw = jaw;
  rig.eyes = eyes;
  rig.headParts = { upper, nose, cavity };
}
