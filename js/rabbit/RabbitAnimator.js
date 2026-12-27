// RabbitAnimator.js — procedural animation state machine for THE RABBIT.
//
// Every state is a function that writes *delta rotations* into a pose. States
// are cross-faded by smoothed weights, so any state can blend into any other
// without snapping. Ears, eyes and the jaw have their own secondary motion.
//
// Axis conventions (rig is built facing +Z):
//   rotation.x  > 0 : a hanging limb swings BACKWARD, the upper body tips FORWARD
//   rotation.x  < 0 : a hanging limb swings FORWARD (arms raise, knees lift)
//   rotation.z  > 0 : left-side (x>0) limbs swing outward; right side uses -sx
import * as THREE from 'three';
import { setHandPose } from './RabbitHands.js';

const J = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw',
  'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR',
  'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'];
const TAU = Math.PI * 2;
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sin = Math.sin, cos = Math.cos, max = Math.max;

function newPose() {
  const p = { j: {}, b: [0, 0, 0, 0, 0, 0], hc: [0, 0], hs: [0, 0] }; // b = x,y,z,rx,ry,rz
  for (const n of J) p.j[n] = [0, 0, 0];
  return p;
}
function addScaled(dst, src, w) {
  for (const n of J) { const d = dst.j[n], s = src.j[n]; d[0] += s[0] * w; d[1] += s[1] * w; d[2] += s[2] * w; }
  for (let i = 0; i < 6; i++) dst.b[i] += src.b[i] * w;
  for (let i = 0; i < 2; i++) { dst.hc[i] += src.hc[i] * w; dst.hs[i] += src.hs[i] * w; }
}

// ----------------------------------------------------------------------------
// State definitions (deltas on top of the rest pose)
// ----------------------------------------------------------------------------
const STATES = {
  idle(p, t) {
    const br = sin(t * 1.55);
    p.j.chest[0] = br * 0.025; p.j.spine[0] = br * 0.012;
    p.j.shoulderL[2] = br * 0.015; p.j.shoulderR[2] = -br * 0.015;
    p.b[1] = br * 0.006;
    p.b[5] = sin(t * 0.31) * 0.012; p.b[0] = sin(t * 0.27) * 0.02;
    p.j.head[1] = sin(t * 0.47) * 0.16 + sin(t * 1.31) * 0.035;
    p.j.head[2] = sin(t * 0.33 + 1) * 0.07 + sin(t * 2.1) * 0.012;
    p.j.head[0] = sin(t * 0.91) * 0.04;
    p.j.neck[1] = sin(t * 0.47 - 0.4) * 0.08;
    p.j.jaw[0] = 0.02 + max(0, sin(t * 0.7)) * 0.03 + max(0, sin(t * 6.3) * sin(t * 0.9)) * 0.025;
    p.j.shoulderL[0] = sin(t * 0.8) * 0.02; p.j.shoulderR[0] = sin(t * 0.8 + 2) * 0.02;
    p.j.elbowL[0] = sin(t * 0.8 + 0.5) * 0.04; p.j.elbowR[0] = sin(t * 0.8 + 2.5) * 0.04;
    p.j.wristL[0] = sin(t * 1.3) * 0.05; p.j.wristR[0] = sin(t * 1.1 + 1) * 0.05;
    p.hc[0] = 0.12 * sin(t * 1.7) + 0.05; p.hc[1] = 0.12 * sin(t * 1.5 + 1.3) + 0.05;
  },

  walk(p, t, c) {
    const ph = c.phase;
    for (const [side, off] of [['L', 0], ['R', Math.PI]]) {
      const q = ph + off;
      const hip = -0.44 * sin(q), knee = 0.10 + 0.85 * max(0, cos(q));
      p.j['hip' + side][0] = hip; p.j['knee' + side][0] = knee;
      p.j['ankle' + side][0] = -(hip + knee) * 0.78 + 0.18 * max(0, -cos(q));
      const arm = side === 'L' ? 1 : -1;
      p.j['shoulder' + side][0] = arm * 0.30 * sin(ph);
      p.j['elbow' + side][0] = -0.16 + 0.22 * sin(ph + off - 0.9);
      p.j['wrist' + side][0] = 0.25 * sin(ph + off - 1.8);
      p.hc[side === 'L' ? 0 : 1] = 0.18 + 0.12 * sin(ph * 2 + off);
    }
    p.b[1] = 0.034 * cos(2 * ph) - 0.03;
    p.b[3] = 0.07;
    p.j.hips[1] = 0.11 * sin(ph); p.j.chest[1] = -0.16 * sin(ph);
    p.j.spine[2] = 0.05 * sin(ph); p.j.hips[2] = 0.05 * sin(ph);
    p.b[5] = -0.02 * sin(ph);
    p.j.neck[0] = 0.10; p.j.head[2] = 0.10 * sin(ph * 0.5 + 0.5) + 0.07;
    p.j.head[1] = 0.12 * sin(ph * 0.5);
    p.j.jaw[0] = 0.06 + 0.03 * sin(ph * 4);
  },

  run(p, t, c) {
    const ph = c.phase;
    for (const [side, off] of [['L', 0], ['R', Math.PI]]) {
      const q = ph + off;
      const hip = -0.95 * sin(q) + 0.08, knee = 0.30 + 1.35 * max(0, cos(q));
      p.j['hip' + side][0] = hip; p.j['knee' + side][0] = knee;
      p.j['ankle' + side][0] = -(hip + knee) * 0.62;
      const arm = side === 'L' ? 1 : -1;
      p.j['shoulder' + side][0] = arm * 0.95 * sin(ph) - 0.15;
      p.j['shoulder' + side][2] = arm * 0.05;
      p.j['elbow' + side][0] = -1.0 + 0.35 * sin(ph + off - 1.2);
      p.j['wrist' + side][0] = 0.3 * sin(ph + off);
      p.hc[side === 'L' ? 0 : 1] = 0.25; p.hs[side === 'L' ? 0 : 1] = 0.6;
    }
    p.b[1] = 0.11 * cos(2 * ph + 0.4) + 0.03;
    p.b[3] = 0.30; p.b[5] = 0.04 * sin(ph);
    p.j.hips[1] = 0.22 * sin(ph); p.j.chest[1] = -0.34 * sin(ph);
    p.j.spine[2] = 0.08 * sin(ph);
    p.j.neck[0] = -0.12; p.j.head[0] = -0.10; p.j.head[2] = 0.08 * sin(ph * 2);
    p.j.jaw[0] = 0.22 + 0.06 * sin(ph * 4);
  },

  chase(p, t, c) {
    const ph = c.phase;
    STATES.run(p, t, c);
    p.b[3] = 0.52; p.b[1] += 0.02;
    p.j.neck[0] = -0.50; p.j.head[0] = -0.28;
    p.j.head[2] = 0.14 * sin(ph * 3) + 0.10; p.j.head[1] = 0.18 * sin(ph * 5.3);
    p.j.jaw[0] = 0.48 + 0.10 * sin(ph * 8);
    // arms flail out of sync with the legs, elbows folding the wrong way
    for (const [side, arm] of [['L', 1], ['R', -1]]) {
      const o = side === 'L' ? 0.3 : 2.6;
      p.j['shoulder' + side][0] = -0.55 - 0.75 * sin(ph * 1.0 + o);
      p.j['shoulder' + side][2] = arm * (0.35 + 0.28 * sin(ph * 2 + o));
      p.j['elbow' + side][0] = -0.20 + 0.95 * sin(ph + o + 1.7);
      p.j['wrist' + side][0] = 0.7 * sin(ph * 3 + o);
      p.j['wrist' + side][2] = arm * 0.45 * sin(ph * 2 + o);
      p.hc[side === 'L' ? 0 : 1] = 0.0; p.hs[side === 'L' ? 0 : 1] = 1.0;
    }
  },

  attack(p, t) {
    const wind = S(0, 0.42, t) * (1 - S(0.42, 0.58, t));
    const strike = S(0.40, 0.60, t) * (1 - S(1.0, 1.35, t));
    const grab = S(0.85, 1.05, t) * (1 - S(1.15, 1.35, t));
    p.b[3] = -0.20 * wind + 0.46 * strike; p.b[2] = -0.10 * wind + 0.52 * strike;
    p.j.chest[0] = -0.22 * wind + 0.28 * strike;
    p.j.hipL[0] = 0.30 * wind - 0.75 * strike; p.j.kneeL[0] = 0.25 * wind + 0.95 * strike;
    p.j.hipR[0] = 0.15 * wind + 0.45 * strike; p.j.kneeR[0] = 0.20 * wind + 0.30 * strike;
    p.j.ankleL[0] = -(p.j.hipL[0] + p.j.kneeL[0]) * 0.7; p.j.ankleR[0] = -(p.j.hipR[0] + p.j.kneeR[0]) * 0.7;
    for (const [side, arm] of [['L', 1], ['R', -1]]) {
      p.j['shoulder' + side][0] = -2.35 * wind - 1.45 * strike;
      p.j['shoulder' + side][2] = arm * (0.55 * wind + 0.14 * strike);
      p.j['elbow' + side][0] = -0.95 * wind - 0.05 * strike;
      p.j['wrist' + side][0] = -0.35 * strike;
      const i = side === 'L' ? 0 : 1;
      p.hc[i] = 0.7 * wind + 0.9 * grab; p.hs[i] = 1.0 * strike * (1 - grab);
    }
    p.j.jaw[0] = 0.16 * wind + 0.68 * strike;
    p.j.head[0] = -0.28 * wind + 0.18 * strike; p.j.neck[0] = 0.12 * strike;
    p.j.head[1] = sin(t * 30) * 0.03 * strike;
  },

  catch(p, t) {
    const r = S(0, 0.42, t) * (1 - S(0.55, 0.9, t));
    const c = S(0.45, 0.9, t) * (1 - S(1.7, 2.1, t));
    const q = sin(t * 38) * 0.05 * c;
    p.b[3] = 0.36 * r + 0.22 * c; p.b[2] = 0.38 * r;
    p.j.chest[0] = 0.18 * c;
    p.j.hipL[0] = -0.55 * r; p.j.kneeL[0] = 0.55 * r; p.j.hipR[0] = 0.22 * r; p.j.kneeR[0] = 0.22 * r;
    p.j.ankleL[0] = -(p.j.hipL[0] + p.j.kneeL[0]) * 0.7;
    for (const [side, arm] of [['L', 1], ['R', -1]]) {
      p.j['shoulder' + side][0] = -1.50 * r - 0.95 * c + q;
      p.j['shoulder' + side][2] = arm * (0.72 * r - 0.62 * c);
      p.j['elbow' + side][0] = -0.12 * r - 1.75 * c;
      p.j['wrist' + side][0] = -0.45 * c;
      const i = side === 'L' ? 0 : 1;
      p.hs[i] = 1.0 * r * (1 - c); p.hc[i] = 1.0 * c;
    }
    p.j.head[0] = 0.12 * r + 0.38 * c; p.j.neck[0] = 0.32 * c;
    p.j.jaw[0] = 0.55 * r + 0.28 * c + 0.12 * sin(t * 31) * c;
    p.j.head[2] = 0.10 * sin(t * 6) * c;
  },
  // Two-handed seize-and-pull (the capture). Driven live by ctx.seize = { reach, grip, pull } (0..1 each) so the arms stay locked to the camera motion:
  // reach = lunge with both arms thrown forward and a little outward, grip = fingers close, pull = elbows fold and haul the player in toward the face.
  seize(p, t, ctx) {
    const s = ctx.seize || { reach: 0, grip: 0, pull: 0 }, r = s.reach, g = s.grip, u = s.pull;
    p.b[3] = 0.14 * r + 0.04 * u; p.b[2] = 0.30 * r + 0.06 * u;
    p.j.chest[0] = 0.16 * r + 0.08 * u; p.j.spine[0] = 0.08 * r + 0.05 * u;
    p.j.hipL[0] = -0.50 * r; p.j.kneeL[0] = 0.50 * r; p.j.hipR[0] = 0.25 * r; p.j.kneeR[0] = 0.25 * r;
    p.j.ankleL[0] = -(p.j.hipL[0] + p.j.kneeL[0]) * 0.7;
    const shake = sin(t * 46) * 0.035 * g * (1 - u);
    for (const [side, arm] of [['L', 1], ['R', -1]]) {
      p.j['shoulder' + side][0] = -1.62 * r + 0.55 * u + shake;
      p.j['shoulder' + side][2] = arm * (0.55 * r - 0.32 * u);
      p.j['elbow' + side][0] = -0.10 * r - 1.55 * u;
      p.j['wrist' + side][0] = -0.30 * g;
      const i = side === 'L' ? 0 : 1;
      p.hs[i] = 1.0 * r * (1 - g); p.hc[i] = 1.1 * g;
    }
    p.j.neck[0] = 0.20 * r - 0.25 * u; p.j.head[0] = 0.10 * r - 0.30 * u;   // face stays turned toward the player while the body folds in
    p.j.jaw[0] = 0.45 * r + 0.30 * u + 0.12 * sin(t * 37) * u;
  },
  // Startled rear-up with a wide-open jaw: played when the Rabbit notices the player (suspicion / start of a chase).
  react(p, t) {
    const up = S(0, 0.22, t) * (1 - S(0.6, 1.1, t));
    p.b[3] = -0.20 * up; p.b[2] = -0.06 * up; p.b[1] = 0.05 * up;
    p.j.chest[0] = -0.22 * up; p.j.neck[0] = -0.28 * up; p.j.head[0] = -0.30 * up;
    p.j.head[1] = sin(t * 26) * 0.04 * up;
    p.j.jaw[0] = 0.62 * up + sin(t * 22) * 0.05 * up;
    for (const [side, arm] of [['L', 1], ['R', -1]]) {
      p.j['shoulder' + side][0] = -0.55 * up;
      p.j['shoulder' + side][2] = arm * 0.85 * up;
      p.j['elbow' + side][0] = -0.55 * up;
      p.hc[side === 'L' ? 0 : 1] = 0.2 * up; p.hs[side === 'L' ? 0 : 1] = 1.0 * up;
    }
  },

  // Slow, creepy wave (used by the elevator cutscene).
  wave(p, t) {
    const w = sin(t * 5.2);
    p.j.shoulderR[0] = -2.55; p.j.shoulderR[2] = -0.42;
    p.j.elbowR[0] = -0.35 + 0.30 * w; p.j.wristR[0] = 0.25 * sin(t * 5.2 + 1.2); p.j.wristR[2] = -0.35 * w;
    p.hc[1] = 0.0; p.hs[1] = 1.0;
    p.j.head[2] = 0.16 + 0.05 * sin(t * 1.1); p.j.head[1] = -0.10;
    p.j.jaw[0] = 0.05 + max(0, sin(t * 0.7)) * 0.03;
    p.b[5] = 0.025 * sin(t * 1.4); p.j.chest[1] = 0.12;
    p.b[1] = 0.006 * sin(t * 1.55);
  },
};

const FREQ = { idle: 0, walk: 0.55, run: 1.35, chase: 1.55, attack: 0, catch: 0, react: 0, wave: 0, seize: 0 };
const ONE_SHOT = { attack: 1.45, catch: 2.2, react: 1.1 };
const BLEND_TAU = { idle: 0.28, walk: 0.30, run: 0.22, chase: 0.20, attack: 0.07, catch: 0.09, react: 0.08, wave: 0.30, seize: 0.05 };

export class RabbitAnimator {
  constructor(rig) {
    this.rig = rig;
    this.state = 'idle';
    this.returnState = 'idle';
    this.time = 0;
    this.phase = 0;
    this.clock = {};
    this.weights = {};
    for (const s of Object.keys(STATES)) { this.clock[s] = 0; this.weights[s] = s === 'idle' ? 1 : 0; }
    this.pose = newPose();
    this.tmp = newPose();
    this.groundOffset = 0;
    this.onComplete = null;
    this.lookTarget = null;
    this.speedScale = 1;
    this.oneShotScale = 1;   // playback speed of attack/catch/react (the game stretches them to fit its own timings)
    this.seize = { reach: 0, grip: 0, pull: 0 };   // live parameters of the 'seize' state (set by the game)
    this.holdAt = null;      // when set, a one-shot freezes at this clock time instead of returning to idle
    this.noise = Math.random() * 100;

    // rest pose (hunched, long arms dangling, head tilted)
    this.rest = newPose();
    const r = this.rest.j;
    r.spine[0] = 0.10; r.chest[0] = 0.07; r.neck[0] = 0.14; r.head[0] = 0.10;
    r.shoulderL[2] = 0.07; r.shoulderR[2] = -0.07; r.shoulderL[0] = -0.05; r.shoulderR[0] = -0.05;
    r.elbowL[0] = -0.12; r.elbowR[0] = -0.12;
    r.hipL[2] = 0.02; r.hipR[2] = -0.02;

    // ear springs: per bone x/z displacement and velocity
    this.ears = {};
    for (const side of ['L', 'R']) {
      const n = rig.earBones[side].length;
      this.ears[side] = { x: new Float32Array(n), z: new Float32Array(n), vx: new Float32Array(n), vz: new Float32Array(n) };
    }
    this.earBase = [2.30, -0.55, -0.55, -0.55, -0.55, -0.06, -0.02];
    this.lp = { y: 0, z: 0, rx: 0, ry: 0, hy: 0 };

    // face
    this.blink = { next: 2 + Math.random() * 3, t: -1 };
    this.sacc = { next: 0.5, tx: 0, ty: 0, x: 0, y: 0 };
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
  }

  setState(name, onComplete) {
    if (!STATES[name]) return;
    if (name === this.state && !ONE_SHOT[name]) return;
    if (ONE_SHOT[name]) { this.clock[name] = 0; this.onComplete = onComplete || null; }
    this.state = name;
  }

  update(dt) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    const ws = this.weights;

    // blend weights toward the active state, then normalise
    let sum = 0;
    for (const s of Object.keys(ws)) {
      const target = s === this.state ? 1 : 0;
      const tau = BLEND_TAU[this.state] || 0.2;
      ws[s] += (target - ws[s]) * (1 - Math.exp(-dt / tau));
      if (ws[s] < 0.0005 && s !== this.state) ws[s] = 0;
      sum += ws[s];
    }
    if (sum > 0) for (const s of Object.keys(ws)) ws[s] /= sum;

    // gait phase advances at the blended frequency
    let freq = 0;
    for (const s of Object.keys(ws)) freq += ws[s] * FREQ[s];
    this.phase += freq * TAU * dt * this.speedScale;
    if (this.phase > TAU * 100) this.phase -= TAU * 100;

    // clocks: one-shots advance only while active/blending out
    for (const s of Object.keys(ws)) {
      if (ONE_SHOT[s]) { if (s === this.state || ws[s] > 0) this.clock[s] += dt * this.oneShotScale; }
      else this.clock[s] += dt;
    }
    if (this.holdAt != null && ONE_SHOT[this.state] && this.clock[this.state] > this.holdAt) this.clock[this.state] = this.holdAt;
    if (ONE_SHOT[this.state] && this.clock[this.state] >= ONE_SHOT[this.state]) {
      const cb = this.onComplete; this.onComplete = null;
      this.state = this.returnState;
      if (cb) cb();
    }

    // blend poses
    const pose = this.pose;
    for (const n of J) pose.j[n][0] = pose.j[n][1] = pose.j[n][2] = 0;
    pose.b.fill(0); pose.hc.fill(0); pose.hs.fill(0);
    const ctx = { phase: this.phase, seize: this.seize };
    for (const s of Object.keys(ws)) {
      if (ws[s] <= 0) continue;
      const tp = this.tmp;
      for (const n of J) tp.j[n][0] = tp.j[n][1] = tp.j[n][2] = 0;
      tp.b.fill(0); tp.hc.fill(0); tp.hs.fill(0);
      STATES[s](tp, this.clock[s], ctx);
      addScaled(pose, tp, ws[s]);
    }
    addScaled(pose, this.rest, 1);

    this._apply(pose);
    this._updateEars(dt, pose);
    this._updateFace(dt);
    this._ground(dt);
  }

  _apply(pose) {
    const rig = this.rig;
    for (const n of J) {
      const o = rig[n]; if (!o) continue;
      const v = pose.j[n];
      o.rotation.set(v[0], v[1], v[2]);
    }
    const b = pose.b;
    rig.body.position.set(b[0], b[1] + this.groundOffset, b[2]);
    rig.body.rotation.set(b[3], b[4], b[5]);
    setHandPose(rig.handL, Math.min(1.2, pose.hc[0]), pose.hs[0], 0.30);
    setHandPose(rig.handR, Math.min(1.2, pose.hc[1]), pose.hs[1], 0.30);
  }

  // Ears are chains of damped springs driven by head/body motion.
  _updateEars(dt, pose) {
    const lp = this.lp, k = 1 - Math.exp(-dt * 5);
    const sig = { y: pose.b[1], z: pose.b[2], rx: pose.b[3], ry: pose.b[4] + pose.j.hips[1] + pose.j.chest[1] + pose.j.head[1], hy: pose.j.head[2] };
    const drive = {};
    for (const key of Object.keys(sig)) { drive[key] = sig[key] - lp[key]; lp[key] += (sig[key] - lp[key]) * k; }
    const t = this.time;
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1;
      const bones = this.rig.earBones[side], st = this.ears[side];
      for (let i = 1; i < bones.length; i++) {
        const w = 0.55 + 0.18 * i;
        const kk = 46 - i * 3, cc = 5.5;
        const fx = (-drive.z * 60 - drive.rx * 40 + drive.y * 30) * w * 0.5 + sin(t * 0.9 + i * 0.7 + sx) * 0.9 * w;
        const fz = sx * ((drive.ry * 70 + drive.hy * 30) * w + sin(t * 0.7 + i * 0.5) * 0.8 * w) + (drive.y * -50) * w * sx * 0.3;
        st.vx[i] += (fx - kk * st.x[i] - cc * st.vx[i]) * dt;
        st.vz[i] += (fz - kk * st.z[i] - cc * st.vz[i]) * dt;
        st.x[i] = Math.max(-0.7, Math.min(0.7, st.x[i] + st.vx[i] * dt));
        st.z[i] = Math.max(-0.7, Math.min(0.7, st.z[i] + st.vz[i] * dt));
      }
      for (let i = 0; i < bones.length; i++) {
        const base = this.earBase[i] * sx;
        bones[i].rotation.set(st.x[i], 0, base + st.z[i]);
      }
    }
  }

  _updateFace(dt) {
    const rig = this.rig, t = this.time;
    // blinking: the slanted lids slam shut now and then
    const bl = this.blink;
    bl.next -= dt;
    if (bl.next <= 0 && bl.t < 0) { bl.t = 0; bl.next = 3 + Math.random() * 5; }
    let close = 0;
    if (bl.t >= 0) { bl.t += dt; close = sin(Math.min(1, bl.t / 0.28) * Math.PI); if (bl.t > 0.28) bl.t = -1; }

    // eye saccades + optional staring at a target
    const sc = this.sacc;
    sc.next -= dt;
    if (sc.next <= 0) { sc.tx = (Math.random() - 0.5) * 0.30; sc.ty = (Math.random() - 0.5) * 0.18; sc.next = 0.25 + Math.random() * 1.4; }
    sc.x += (sc.tx - sc.x) * (1 - Math.exp(-dt * 25));
    sc.y += (sc.ty - sc.y) * (1 - Math.exp(-dt * 25));

    for (const eye of rig.eyes) {
      let ex = sc.y, ey = sc.x * eye.side;
      if (this.lookTarget) {
        const v = this._v.copy(this.lookTarget);
        eye.anchor.worldToLocal(v);
        ey = Math.max(-0.45, Math.min(0.45, Math.atan2(v.x, v.z)));
        ex = Math.max(-0.35, Math.min(0.35, -Math.atan2(v.y, Math.hypot(v.x, v.z))));
      }
      eye.ball.rotation.x += (ex - eye.ball.rotation.x) * 0.35;
      eye.ball.rotation.y += (ey - eye.ball.rotation.y) * 0.35;
      eye.lid.rotation.x = close * 1.05 + 0.04 * sin(t * 0.7);
      const dil = 1 + 0.10 * sin(t * 1.9 + eye.side) + (this.state === 'attack' || this.state === 'chase' ? 0.12 : 0);
      eye.pupil.scale.set(dil, dil, 1);
    }
  }

  // Keep the soles on the floor (planted when walking, free in the run's air phase).
  _ground(dt) {
    const rig = this.rig, root = rig.root;
    root.updateMatrixWorld(true);
    const v = this._v, rootPos = this._v2;
    root.getWorldPosition(rootPos);
    const sy = root.getWorldScale(v).y || 1;
    let minY = Infinity;
    const pts = [[0, -0.22, 0.14], [0, -0.21, -0.10], [0, -0.20, 0.46]];
    for (const side of ['L', 'R']) {
      const bone = rig['ankle' + side];
      const foot = bone.children[bone.children.length - 1];
      for (const p of pts) {
        v.set(p[0], p[1], p[2]);
        foot.localToWorld(v);
        minY = Math.min(minY, v.y);
      }
    }
    const err = (minY - rootPos.y) / sy;
    const w = this.weights;
    const lock = Math.min(1, w.idle + w.walk + 0.5 * (w.attack + w.catch));
    const delta = err < 0 ? -err : -err * lock * 0.6;
    this.groundOffset = Math.max(-0.7, Math.min(0.7, this.groundOffset + delta));
    rig.body.position.y = this.pose.b[1] + this.groundOffset;
  }
}
