// Scripted sequences: main-menu camera, arrival cinematic, silhouette in the production hall, elevator ending.
import * as THREE from 'three';
import { START } from './config.js';
import { S } from './monsterAI.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// ---- main menu: slow drift across the rainy facade
export function menuCamera(g, t) {
  const c = g.camera, k = t * 0.045;
  c.position.set(Math.sin(k) * 26 - 4, 6.5 + Math.sin(k * 1.7) * 1.2, 60 - Math.cos(k * 0.8) * 6);
  c.lookAt(Math.sin(k * 0.6) * 6, 8.5, 10);
}

// ---- arrival: crane-like push-in from the road to Yacin's eye height
export async function intro(g) {
  const { camera: c, ui, audio, world: w } = g;
  g.mode = 'intro'; g.skipIntro = false;
  const skip = (e) => { if (e.code === 'Space' || e.code === 'Enter') g.skipIntro = true; }; addEventListener('keydown', skip);
  g.player.flashlightOn = false; g.player.flash.visible = false;
  ui.hide('mainmenu'); ui.hudVisible(false); ui.el.fade.style.transition = 'none'; ui.el.fade.classList.add('on'); void ui.el.fade.offsetWidth; // start fully black via the CSS class only (an inline opacity would override the class and keep the screen black forever)
  w.zone = 'ext'; w.applyVisibility(); w.bolt_t = 2.2;
  await sleep(300);
  ui.fade(false, 1800);
  ui.titleCard('WONDERLAND INDUSTRIES  -  2040', 2600);
  const start = new THREE.Vector3(0, 11, 70), mid = new THREE.Vector3(6, 4.5, 56), end = new THREE.Vector3(START.x, 1.65, START.z);
  const look0 = new THREE.Vector3(0, 11, 10), look1 = new THREE.Vector3(0, 6, 10), look2 = new THREE.Vector3(0, 1.6, 10);
  const D = 13.5; let t = 0, said1 = false, said2 = false;
  try {
  while (t < D && !g.skipIntro && (g.mode === 'intro' || g.mode === 'paused')) {
    await new Promise((r) => requestAnimationFrame(r));
    if (g.mode === 'paused') continue;
    const dt = Math.min(0.05, g.lastDt || 0.016); t += dt;
    const u = t / D;
    const p = u < 0.65 ? start.clone().lerp(mid, ease(u / 0.65)) : mid.clone().lerp(end, ease((u - 0.65) / 0.35));
    const l = u < 0.65 ? look0.clone().lerp(look1, ease(u / 0.65)) : look1.clone().lerp(look2, ease((u - 0.65) / 0.35));
    c.position.copy(p); c.lookAt(l);
    if (t > 4.2 && !said1) { said1 = true; g.say('Sixteen years, Aml...', 3600, 'Yacin', { pitch: 0.8, rate: 0.85 }); }
    if (t > 8.5 && !said2) { said2 = true; g.say("I'm still coming.", 3000, 'Yacin', { pitch: 0.8, rate: 0.85 }); }
  }
  } catch (err) { console.error('Intro cinematic failed, skipping to gameplay:', err); }
  removeEventListener('keydown', skip); g.audio.stopSpeech();
  await ui.fade(true, 600);
  g.player.teleport(START.x, START.z, START.yaw); g.player.pitch = 0.05;
  g.setObjective('enter'); g.mode = 'play'; ui.hudVisible(true);
  g.checkpoint(START.x, START.z, START.yaw, 'arrival');
  await ui.fade(false, 900);
}

// ---- hall: a silhouette stands on the east catwalk for a few seconds, revealed by lightning
export function silhouette(g) {
  const { ai, world: w, audio } = g;
  if (ai.active || g.mode !== 'play') return;
  w.bolt_t = 0; // forces the next lightning flash now
  setTimeout(() => {
    ai.yOff = 5.0; ai.spawn(27.8, -39, -Math.PI / 2, S.IDLE); ai.frozen = true; g.grin.setMode('idle'); g.grin.root.visible = true;
    setTimeout(() => { w.bolt_t = 0; }, 2200);
    setTimeout(() => { if (ai.frozen && ai.yOff === 5.0) { ai.despawn(); ai.yOff = 0; ai.frozen = false; audio.monsterSound('moan', 27.8, -39); } }, 3600);
  }, 700);
}

// ---- elevator: the button beep carries down the corridor, the Rabbit (still nearby) stops, turns toward the cab and runs for it; the doors shut just
// before it arrives and it is left outside. Then: descent, intercom, fade.
export async function elevatorEnding(g) {
  const { player: p, world: w, ai, ui, audio, camera } = g;
  g.mode = 'cutscene'; p.locked = true; ui.prompt(null); ui.el.objective.classList.remove('show');
  audio.buttonBeep(); w.setInteract('elev_btn', false);
  // the Rabbit is driven by the cutscene from here (no catch logic); it is never respawned or removed
  if (!ai.active) ai.spawn(25, -92, Math.PI, S.IDLE);
  ai.yOff = 0; ai.frozen = true; ai.catching = false; ai.lockerGrab = 0; ai.huntForever = false; ai.manualSpeed = ai.speed || 0;
  const door = { x: 25, z: -112.3 }, RUN = 5.0 * (ai.speedMul || 1);
  ai.goto(door.x, door.z);
  let D = 0, px = ai.pos.x, pz = ai.pos.z; for (const q of ai.path) { D += Math.hypot(q.x - px, q.z - pz); px = q.x; pz = q.z; }
  const Tc = Math.max(3.0, Math.min(8.0, 1.3 + D / RUN - 0.6));          // door closing time: a little less than the Rabbit needs
  const react = Math.max(1.3, Tc + 0.5 - D / RUN);                          // stops, hears, turns; never arrives before the doors are shut
  w.doors.elevL.speed = 1 / Tc; w.doors.elevR.speed = 1 / Tc; w.setDoor('elevL', false); w.setDoor('elevR', false);
  audio.doorSound('slide', 25, -114);
  let t = 0, phase = 'react', reacted = false, arrived = false, closedT = null, started = false;
  g.cine = (dt) => {
    t += dt;
    // Yacin turns to face the closing doors (+Z) and stays in the cab
    const want = Math.PI; let d = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)); p.yaw += Math.max(-1.6 * dt, Math.min(1.6 * dt, d)); p.pitch += (0.0 - p.pitch) * Math.min(1, dt * 2);
    p.pos.x += (25 - p.pos.x) * Math.min(1, dt * 2); p.pos.z += (-116 - p.pos.z) * Math.min(1, dt * 2);
    if (phase === 'react') {
      // stops moving away, head and body turn toward the sound
      ai.path = []; ai.pathGoal = null; ai.speed *= Math.max(0, 1 - dt * 6); ai.manualSpeed = ai.speed;
      ai.turnToward(Math.atan2(25 - ai.pos.x, -116 - ai.pos.z), dt, 4.5); g.grin.target = { x: 25, y: 1.7, z: -116 };
      if (!reacted && t > 0.25) { reacted = true; g.grin.playOnce('react', 1.0); audio.monsterSound('hum', ai.pos.x, ai.pos.z); }
      if (t > react) { phase = 'run'; ai.goto(door.x, door.z); audio.monsterSound('roar', ai.pos.x, ai.pos.z); g.grin.playOnce('react', 0.6); }
    } else if (phase === 'run') {
      g.grin.target = null; ai.follow(dt, RUN); ai.manualSpeed = ai.speed; ai.checkStuck(dt);
      if (!ai.path.length || Math.hypot(ai.pos.x - door.x, ai.pos.z - door.z) < 0.7) { phase = 'arrived'; arrived = true; }
    } else if (phase === 'arrived') {
      ai.speed *= Math.max(0, 1 - dt * 8); ai.manualSpeed = ai.speed; ai.turnToward(Math.PI, dt, 6); g.grin.target = { x: 25, y: 1.7, z: -116 };
    }
    if (closedT === null && w.doors.elevL.open <= 0.001) closedT = t;
    if (!started && closedT !== null && (arrived || t - closedT > 3.0)) { started = true; audio.bang(25, -113.2); g.grin.playOnce('attack', 0.9); p.shake = 0.8; descend(); }
  };
  async function descend() {
    audio.clunk(25, -114); await sleep(600);
    w.elevSign.visible = true; audio.elevatorRun(true); p.shake = 1.4;
    const rumble = setInterval(() => { p.shake = Math.max(p.shake, 0.6); }, 400);
    audio.tone({ type: 'sawtooth', f0: 50, f1: 65, dur: 7, gain: 0.12, lp: 240 });
    await sleep(2600);
    // lights turn red
    w.cab.lamp.color = 0xff2a1a; w.cab.lamp.I = 30; w.cab.lamp.em = 3; w.cab.lamp.mat.emissive.setHex(0xff2a1a); w.hemi.color.setHex(0x771010);
    w.fixtures.forEach((f) => { if (!f.emergency) f.color = 0xff2a1a; }); w.setBlackout(false); w.power = 2; g.redLights = true;
    audio.zap(25, -116);
    await sleep(2400);
    ui.subtitle('<b>INTERCOM:</b> "Yacin... you\'re finally here."', 5200);
    audio.speak("Yacin... you're finally here.", { pitch: 1.9, rate: 0.82, who: 'INTERCOM' });
    audio.tone({ type: 'square', f0: 900, dur: 0.05, gain: 0.04 }); audio.burst({ dur: 4.5, type: 'bandpass', f0: 2500, q: 0.8, gain: 0.025, white: true });
    await sleep(3400);
    ui.subtitle('<b>Yacin:</b> "...Aml?"', 3000); audio.speak('Aml?', { pitch: 0.8, rate: 0.8, who: 'Yacin' });
    await sleep(3200);
    clearInterval(rumble); audio.elevatorRun(false);
    await ui.fade(true, 2200);
    g.endGame();
  }
}
