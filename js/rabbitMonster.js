// THE RABBIT as the game's monster. Wraps js/rabbit/TheRabbit.js (the supplied rig + procedural animation) behind the exact
// interface the former monster exposed, so monsterAI.js, cinematics.js, puzzles.js and main.js need no logic changes:
//   root, glow, mode, speed, alert, target, onStep, oneShot, setMode, playOnce, isPlaying, oneShotProgress, syncGlow, update
import * as THREE from 'three';
import { TheRabbit } from './rabbit/TheRabbit.js';

export const RABBIT = {
  height: 2.6,       // nominal metres (ear tips ~2.8 m): ~1.5x the player, and still fits the 2.7 m doorways
  yawOffset: 0,      // radians; the supplied rig is built facing +Z, which is the game's yaw-0 direction
  walkSpeed: 1.17,   // m/s the walk cycle covers at height 3.0 and speedScale 1 (keeps the feet from sliding)
  chaseSpeed: 4.4,   // m/s the chase cycle covers at height 3.0 and speedScale 1
};

export class RabbitMonster {
  constructor(quality = 1) {
    this.rabbit = new TheRabbit({ height: RABBIT.height, quality, castShadow: true });
    this.root = new THREE.Group();
    this.root.name = 'MonsterRoot';
    this.model = this.rabbit.root;
    this.model.rotation.y = RABBIT.yawOffset;
    this.root.rotation.order = 'YXZ';   // yaw first, then lean/bank in the body's own frame (same result as before while lean = bank = 0)
    this.root.add(this.model);
    this.model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

    this.mode = 'idle'; this.speed = 0; this.alert = 0; this.target = null; this.onStep = null; this.t = 0;
    this.oneShot = { name: null, t: 0, dur: 0, id: 0 };
    this._ids = 0; this.grabbed = false; this.cur = 'idle'; this.curId = 0; this._stepIdx = 0; this._look = new THREE.Vector3();

    // Thin cool rim light (red when hunting) keeps the silhouette and face readable in the dark without brightening the fur.
    this.rimU = { value: new THREE.Color(0x1a2233) };
    for (const m of this.rabbit.materials.all) {
      if (!m.isMeshStandardMaterial) continue;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uRim = this.rimU;
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.2);');
      };
      m.customProgramCacheKey = () => 'rabbitrim';
    }
    // Soft light that travels with the monster so its face and body never vanish into the dark.
    this.glow = new THREE.PointLight(0x9fb0d8, 0, 10, 2);
    this.glowBase = 5.0;
  }

  // 'grab' (Game Over) is latched: the AI's same-frame update would otherwise overwrite it with idle and the catch would never play.
  setMode(m) { if (m === 'grab') this.grabbed = true; this.mode = this.grabbed ? 'grab' : m; }
  // two-handed capture: from now on the 'seize' pose is driven by reach / grip / pull (0..1) set every frame by the game
  seize(reach, grip, pull) { this.seizing = true; const s = this.rabbit.animator.seize; s.reach = reach; s.grip = grip; s.pull = pull; }
  reset() { this.seizing = false; const s = this.rabbit.animator.seize; s.reach = s.grip = s.pull = 0; this.grabbed = false; this.mode = 'idle'; this.oneShot = { name: null, t: 0, dur: 0, id: ++this._ids }; this.target = null; }
  playOnce(name, dur) { this.oneShot = { name, t: 0, dur, id: ++this._ids }; }
  isPlaying(name) { return this.oneShot.name === name && this.oneShot.t < this.oneShot.dur; }
  oneShotProgress() { return this.oneShot.name ? this.oneShot.t / this.oneShot.dur : 1; }

  syncGlow() {
    const r = this.root, y = r.rotation.y, a = this.alert;
    this.glow.position.set(r.position.x + Math.sin(y) * 1.4, r.position.y + 2.3, r.position.z + Math.cos(y) * 1.4);
    // dimmer while grabbing: the head is bowed right next to the light and would blow out
    const close = (this.seizing || this.mode === 'grab' || this.cur === 'catch' || this.cur === 'attack') ? (this.seizing ? 0.12 : 0.45) : 1;
    this.glow.intensity = r.visible ? this.glowBase * (0.9 + a * 0.35) * close : 0;
    this.glow.color.setRGB(0.62 + 0.25 * a, 0.69 - 0.32 * a, 0.85 - 0.5 * a);
  }

  // which of the Rabbit's animation states the game's mode / speed asks for
  _want(speed) {
    const os = this.oneShot;
    if (os.name && os.t < os.dur) { if (os.name === 'attack') return 'attack'; if (os.name === 'react') return 'react'; }
    if (this.seizing) return 'seize';
    if (this.mode === 'grab') return 'catch';
    if (this.mode === 'wave') return 'wave';
    if (this.mode === 'attack') return 'attack';
    if (speed > 3) return 'chase';
    if (speed > 0.25) return 'walk';
    return 'idle';
  }

  update(dt, speed, mode) {
    this.t += dt; this.speed = speed; if (mode && !this.grabbed) this.mode = mode;
    const os = this.oneShot, an = this.rabbit.animator;
    if (os.name) { os.t += dt; if (os.t >= os.dur + 0.4) os.name = null; }

    const want = this._want(speed), id = (want === 'attack' || want === 'react') ? os.id : 0;
    const loco = speed > 3 ? 'chase' : speed > 0.25 ? 'walk' : 'idle';
    an.returnState = loco;
    if (want !== this.cur || id !== this.curId) {
      this.cur = want; this.curId = id;
      an.holdAt = want === 'catch' ? 1.45 : null;
      if (want === 'attack') an.oneShotScale = 1.45 / Math.max(0.3, os.name === 'attack' ? os.dur : 0.9);
      else if (want === 'react') an.oneShotScale = 1.1 / Math.max(0.3, os.dur);
      else an.oneShotScale = 1;
      an.setState(want);
    }
    // keep the stride matched to the ground speed so the feet do not skate
    const k = RABBIT.height / 3.0;
    if (want === 'walk') an.speedScale = Math.max(0.4, Math.min(2.2, speed / (RABBIT.walkSpeed * k)));
    else if (want === 'chase') an.speedScale = Math.max(0.6, Math.min(1.6, speed / (RABBIT.chaseSpeed * k)));
    else an.speedScale = 1;

    // eyes follow whatever the AI is looking at
    if (this.target) { this._look.set(this.target.x, this.target.y, this.target.z); this.rabbit.lookAt(this._look); } else this.rabbit.lookAt(null);
    this.rabbit.update(dt);

    // one footstep per half gait cycle, in sync with the feet
    if (want === 'walk' || want === 'chase') {
      const idx = Math.floor(an.phase / Math.PI);
      if (idx !== this._stepIdx) { this._stepIdx = idx; if (speed > 0.4 && this.onStep) this.onStep(speed); }
    }
    // rim light / alert tint
    const a = this.alert; this.rimU.value.setRGB(0.10 + 0.30 * a, 0.14 - 0.10 * a, 0.20 - 0.17 * a);
  }

  dispose() { this.rabbit.dispose(); }
}
