// RabbitBody.js — torso, neck, legs, feet, arms and hands (skinned, jointed).
import * as THREE from 'three';
import { createSkinnedTube, noisyEllipsoid, capsuleSegment } from './RabbitGeometry.js';
import { keyProfile, mountLimb, addSeam, addPatch, addTear } from './RabbitSkin.js';
import { buildHand } from './RabbitHands.js';

// Rest-pose dimensions in meters (also read by the animator).
export const DIM = {
  hipY: 1.70, torsoLen: 0.75, thighLen: 0.75, shinLen: 0.73,
  upperArm: 0.68, foreArm: 0.72, shoulderDrop: 0.14, shoulderX: 0.30, hipX: 0.14,
  neckLen: 0.20,
};

const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

export function buildBody(rig, mats) {
  const body = rig.body;

  // ---------------- torso (hips -> spine -> chest) ----------------
  const torso = createSkinnedTube({
    length: DIM.torsoLen, dir: +1, rings: 34, radial: 26, seed: 11, lump: 0.016, bw: 0.14,
    joints: [0, DIM.torsoLen * 0.5, DIM.torsoLen],
    profile: keyProfile([
      [0.00, 0.17, 0.13, 0, 0],
      [0.10, 0.215, 0.16, 0, 0],   // hips
      [0.38, 0.150, 0.118, 0, 0.005], // narrow waist
      [0.66, 0.245, 0.165, 0, 0.01], // ribcage
      [0.88, 0.285, 0.150, 0, 0.0],  // shoulders
      [1.00, 0.100, 0.090, 0, 0.0],  // neck base
    ]),
  });
  const hipsMount = new THREE.Group();
  hipsMount.position.set(0, DIM.hipY, 0);
  body.add(hipsMount);
  mountLimb(rig, hipsMount, torso, mats.cream, 'torso');
  const [hips, spine, chest] = torso.bones;
  hips.name = 'hips'; spine.name = 'spine'; chest.name = 'chest';
  Object.assign(rig, { hips, spine, chest, torso });

  // torso decoration: seams, big sewn belly patch, rips
  addSeam(rig, hipsMount, torso, mats, 0.08, 0.92, Math.PI / 2);
  addSeam(rig, hipsMount, torso, mats, 0.08, 0.92, -Math.PI / 2);
  addSeam(rig, hipsMount, torso, mats, 0.12, 0.72, 0, { spacing: 0.04 });
  addPatch(rig, hipsMount, torso, mats, { t0: 0.50, t1: 0.80, a0: -0.55, a1: 0.35, seed: 3, rows: 9, cols: 9 });
  addPatch(rig, hipsMount, torso, mats, { t0: 0.18, t1: 0.30, a0: 0.5, a1: 1.5, seed: 8, rows: 6, cols: 8 });
  addTear(rig, hipsMount, torso, mats, { t: 0.40, a: -0.9, dt: 0.07, da: 0.45, seed: 21 });
  addTear(rig, hipsMount, torso, mats, { t: 0.70, a: Math.PI * 0.9, dt: 0.09, da: 0.55, seed: 31 });

  // ---------------- neck + shoulder yoke ----------------
  const neck = new THREE.Group();
  neck.name = 'neck';
  chest.add(neck);
  const neckGeo = capsuleSegment(0.085, 0.07, DIM.neckLen, { radial: 14, cap: 5 });
  neckGeo.rotateX(Math.PI);
  neck.add(shadowed(new THREE.Mesh(neckGeo, mats.cream)));
  const ruff = shadowed(new THREE.Mesh(noisyEllipsoid(0.15, 0.06, 0.12, { seed: 5, amp: 0.05 }), mats.creamDark));
  ruff.position.set(0, 0.0, 0.01);
  neck.add(ruff);
  const headPivot = new THREE.Group();
  headPivot.name = 'head';
  headPivot.position.set(0, DIM.neckLen + 0.07, 0.03);
  neck.add(headPivot);
  Object.assign(rig, { neck, head: headPivot });

  // ---------------- legs ----------------
  const legLen = DIM.thighLen + DIM.shinLen;
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? 1 : -1;
    const leg = createSkinnedTube({
      length: legLen, dir: -1, rings: 34, radial: 20, seed: side === 'L' ? 41 : 42, lump: 0.014, bw: 0.12,
      joints: [0, DIM.thighLen, legLen],
      profile: keyProfile([
        [0.00, 0.125, 0.125, 0, 0],
        [0.18, 0.115, 0.115, 0, 0],
        [0.44, 0.088, 0.088, 0, 0],
        [0.51, 0.082, 0.082, 0, 0.004],  // knee
        [0.66, 0.095, 0.090, 0, -0.012], // calf
        [0.92, 0.064, 0.064, 0, 0],
        [1.00, 0.070, 0.070, 0, 0],
      ]),
    });
    const mount = new THREE.Group();
    mount.position.set(sx * DIM.hipX, -0.02, 0);
    hips.add(mount);
    mountLimb(rig, mount, leg, mats.cream, 'leg' + side);
    const [hipJ, kneeJ, ankleJ] = leg.bones;
    hipJ.name = 'hip' + side; kneeJ.name = 'knee' + side; ankleJ.name = 'ankle' + side;
    rig['hip' + side] = hipJ; rig['knee' + side] = kneeJ; rig['ankle' + side] = ankleJ;
    rig['leg' + side] = leg;

    addSeam(rig, mount, leg, mats, 0.05, 0.95, Math.PI / 2 * sx);
    if (side === 'L') {
      addPatch(rig, mount, leg, mats, { t0: 0.43, t1: 0.58, a0: -1.0, a1: 1.0, seed: 14, rows: 6, cols: 10 });
      addTear(rig, mount, leg, mats, { t: 0.28, a: 0.3, dt: 0.06, da: 0.5, seed: 51 });
    } else {
      addPatch(rig, mount, leg, mats, { t0: 0.10, t1: 0.30, a0: 0.9, a1: 2.2, seed: 15, rows: 7, cols: 8 });
      addTear(rig, mount, leg, mats, { t: 0.76, a: -0.4, dt: 0.07, da: 0.4, seed: 52 });
    }

    // oversized plush foot
    const foot = new THREE.Group();
    foot.name = 'foot' + side;
    ankleJ.add(foot);
    const sole = shadowed(new THREE.Mesh(noisyEllipsoid(0.15, 0.10, 0.34, { seed: 60 + sx, amp: 0.03 }), mats.cream));
    sole.position.set(0, -0.12, 0.14);
    foot.add(sole);
    for (let i = 0; i < 3; i++) {
      const toe = shadowed(new THREE.Mesh(noisyEllipsoid(0.058, 0.06, 0.08, { seed: 70 + i, amp: 0.04, w: 16, h: 12 }), mats.creamDark));
      toe.position.set((i - 1) * 0.088, -0.145, 0.43 - Math.abs(i - 1) * 0.03);
      foot.add(toe);
    }
    const instep = shadowed(new THREE.Mesh(noisyEllipsoid(0.10, 0.035, 0.15, { seed: 80, amp: 0.05 }), mats.purple));
    instep.position.set(0, -0.045, 0.2);
    foot.add(instep);
    const heel = shadowed(new THREE.Mesh(noisyEllipsoid(0.11, 0.09, 0.10, { seed: 81, amp: 0.04 }), mats.creamDark));
    heel.position.set(0, -0.11, -0.12);
    foot.add(heel);
    // stitched ring around the foot
    const ringPts = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * 0.152, -0.12 + Math.sin(a) * 0.101 * 0.0, 0.14 + Math.sin(a) * 0.342));
    }
    const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ringPts, true), 64, 0.0035, 5, true), mats.thread);
    ring.castShadow = false;
    foot.add(ring);
  }

  // ---------------- arms + hands ----------------
  const armLen = DIM.upperArm + DIM.foreArm;
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? 1 : -1;
    const arm = createSkinnedTube({
      length: armLen, dir: -1, rings: 36, radial: 18, seed: side === 'L' ? 91 : 92, lump: 0.012, bw: 0.10,
      joints: [0, DIM.upperArm, armLen],
      profile: keyProfile([
        [0.00, 0.085, 0.085, 0, 0],
        [0.12, 0.070, 0.070, 0, 0],
        [0.44, 0.056, 0.056, 0, 0],
        [0.49, 0.058, 0.058, 0, 0],   // elbow
        [0.62, 0.066, 0.062, 0, 0],   // forearm swell
        [0.92, 0.046, 0.046, 0, 0],
        [1.00, 0.052, 0.052, 0, 0],   // wrist cuff
      ]),
    });
    const mount = new THREE.Group();
    mount.position.set(sx * DIM.shoulderX, -DIM.shoulderDrop, 0);
    chest.add(mount);
    mountLimb(rig, mount, arm, mats.cream, 'arm' + side);
    const [shoulderJ, elbowJ, wristJ] = arm.bones;
    shoulderJ.name = 'shoulder' + side; elbowJ.name = 'elbow' + side; wristJ.name = 'wrist' + side;
    rig['shoulder' + side] = shoulderJ; rig['elbow' + side] = elbowJ; rig['wrist' + side] = wristJ;
    rig['arm' + side] = arm;

    const ball = shadowed(new THREE.Mesh(noisyEllipsoid(0.105, 0.115, 0.10, { seed: 95, amp: 0.04 }), mats.creamDark));
    shoulderJ.add(ball);
    addSeam(rig, mount, arm, mats, 0.04, 0.96, Math.PI / 2 * sx);
    addPatch(rig, mount, arm, mats, { t0: 0.43, t1: 0.56, a0: Math.PI - 1.0, a1: Math.PI + 1.0, seed: 22 + sx, rows: 6, cols: 10 });
    if (side === 'L') addTear(rig, mount, arm, mats, { t: 0.72, a: 0.5, dt: 0.07, da: 0.55, seed: 101 });
    else addTear(rig, mount, arm, mats, { t: 0.25, a: -1.2, dt: 0.06, da: 0.5, seed: 102 });

    // hand (left-type; right hand mirrored in world X)
    const mirror = new THREE.Group();
    mirror.scale.x = sx;
    const rot = new THREE.Group();
    rot.rotation.y = -Math.PI / 2;
    const hand = buildHand(mats, side, 200 + (sx > 0 ? 0 : 7));
    rot.add(hand);
    mirror.add(rot);
    wristJ.add(mirror);
    rig['hand' + side] = hand;
  }
}
