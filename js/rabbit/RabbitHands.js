// RabbitHands.js — big plush hands with five long, individually jointed fingers.
// Local frame: fingers hang along -Y, the palm faces +Z.
import * as THREE from 'three';
import { capsuleSegment, noisyEllipsoid } from './RabbitGeometry.js';

function shadowed(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }

export function buildHand(mats, side, seed) {
  const hand = new THREE.Group();
  hand.name = 'hand' + side;

  // palm + knuckle pad + back-of-hand tuft
  const palm = shadowed(new THREE.Mesh(noisyEllipsoid(0.095, 0.115, 0.04, { seed, amp: 0.03 }), mats.cream));
  palm.position.set(0, -0.10, 0);
  hand.add(palm);
  const heel = shadowed(new THREE.Mesh(noisyEllipsoid(0.07, 0.06, 0.045, { seed: seed + 1, amp: 0.04 }), mats.creamDark));
  heel.position.set(0, -0.03, -0.004);
  hand.add(heel);
  // faded purple pad sewn on the palm
  const pad = shadowed(new THREE.Mesh(noisyEllipsoid(0.055, 0.06, 0.012, { seed: seed + 2, amp: 0.05, w: 18, h: 12 }), mats.purple));
  pad.position.set(0, -0.10, 0.037);
  hand.add(pad);

  // finger recipes: [x, y, z, angleZ, [len1,len2,len3], radius]
  const recipe = [
    [-0.066, -0.205, 0.0, -0.10, [0.14, 0.12, 0.10], 0.021],  // pinky side
    [-0.022, -0.215, 0.0, -0.03, [0.18, 0.15, 0.12], 0.023],
    [0.022, -0.215, 0.0, 0.03, [0.20, 0.17, 0.13], 0.024],  // middle: longest
    [0.066, -0.205, 0.0, 0.10, [0.17, 0.14, 0.11], 0.022],
  ];
  const fingers = [];
  const addFinger = (r, i, isThumb) => {
    const [x, y, z, ang, lens, rad] = r;
    const f0 = new THREE.Group();
    f0.position.set(x, y, z);
    f0.rotation.z = ang;
    const joints = [f0];
    let parent = f0, radius = rad;
    lens.forEach((len, k) => {
      const joint = k === 0 ? f0 : new THREE.Group();
      if (k > 0) { joint.position.set(0, -lens[k - 1], 0); parent.add(joint); }
      const r1 = radius * (k === 2 ? 0.5 : 0.82);
      const seg = shadowed(new THREE.Mesh(capsuleSegment(radius, r1, len, { radial: 10, cap: 4, sx: 1, sz: 0.85 }), k === 0 ? mats.cream : mats.creamDark));
      joint.add(seg);
      if (k > 0) joints.push(joint);
      parent = joint; radius = r1;
    });
    // needle claw at the tip
    const tip = parent;
    const claw = shadowed(new THREE.Mesh(new THREE.ConeGeometry(radius * 0.9, 0.075 + (isThumb ? 0 : 0.01 * i), 7, 1), mats.claw));
    claw.rotation.x = Math.PI;
    claw.position.set(0, -lens[2] - radius * 0.6 - 0.03, 0);
    tip.add(claw);
    hand.add(f0);
    fingers.push({ joints, base: f0 });
  };
  recipe.forEach((r, i) => addFinger(r, i, false));

  // thumb: shorter, springs from the inner side of the palm
  // (the right hand is a mirrored copy of this left-type hand)
  const thumb = [0.095, -0.12, 0.012, 0.55, [0.12, 0.10, 0.09], 0.025];
  addFinger(thumb, 0, true);
  hand.userData.fingers = fingers;
  return hand;
}

// Curl all fingers. amount 0 = relaxed claws, 1 = tight fist-like grab.
export function setHandPose(hand, curl, spread = 0, relax = 0.35) {
  const fingers = hand.userData.fingers;
  for (let i = 0; i < fingers.length; i++) {
    const f = fingers[i];
    const isThumb = i === 4;
    const base = (relax + curl * (isThumb ? 0.7 : 1.0));
    const j = f.joints;
    j[0].rotation.x = -base * (isThumb ? 0.6 : 0.85);
    j[1].rotation.x = -base * (isThumb ? 0.9 : 1.25);
    j[2].rotation.x = -base * (isThumb ? 0.9 : 1.1);
    if (!isThumb) j[0].rotation.z = (i - 1.5) * 0.07 * spread + [-0.10, -0.03, 0.03, 0.10][i];
  }
}
