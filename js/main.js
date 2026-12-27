// Game bootstrap and main loop. Orchestrates renderer, world, player, AI, audio, UI, save/load and game modes.
import * as THREE from 'three';
import { QUALITY, SHADOW_SIZES, START, OBJECTIVES } from './config.js';
import { state, flag, setFlag, has, resetState, saveGame, loadGame, hasSave, loadSettings, saveSettings } from './gameState.js';
import { createMaterials, makeEnvMap } from './textures.js';
import { World } from './world.js';
import { buildLevel } from './level.js';
import { RabbitMonster } from './rabbitMonster.js';
import { MonsterAI, S } from './monsterAI.js';
import { AudioSys } from './audio.js';
import { Controls } from './controls.js';
import { Player } from './player.js';
import { Interaction } from './interaction.js';
import { UI, sleep } from './ui.js';
import { setupStory, storyTick } from './puzzles.js';
import { setupStory2, storyTick2, restoreStory2 } from './puzzles2.js';
import * as Cine from './cinematics.js';
import { TouchControls } from './touch.js';

const tick = () => new Promise((r) => setTimeout(r, 16));

class Game {
  constructor() {
    this.mode = 'loading'; this.prevMode = null; this.modal = null; this.t = 0; this.lastDt = 0.016; this.cine = null; this.sighting = null;
    this.settings = loadSettings(); if (window.__isTouch && !this.settings.touchInit) { this.settings.touchInit = true; this.settings.quality = 'low'; }   // first launch on a phone: start on the light preset (changeable in Settings)
    this.slow = 0; this.fpsAcc = 0; this.fpsN = 0; this.redLights = false;
  }

  async boot() {
    const ui = this.ui = new UI(); window.__gameLoaded = true;
    try {
      ui.loading(0.02, 'Starting renderer');
      const q = QUALITY[this.settings.quality];
      const canvas = document.getElementById('game');
      const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.aa, powerPreference: 'high-performance' });
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = this.settings.brightness;
      renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      const scene = this.scene = new THREE.Scene();
      const camera = this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, 230); camera.position.set(0, 8, 60); scene.add(camera);
      this.audio = new AudioSys();
      this.installDiagnostics(canvas, renderer);
      ui.loading(0.06, 'Preparing materials'); await tick();
      const env = q.env ? makeEnvMap(renderer) : null;
      const M = this.M = createMaterials(q.aniso, env);
      const world = this.world = new World(scene, M, q);
      world.onLightning = (d) => this.audio.thunder(d);
      world.onEvent = (n, x, z) => { if (n === 'press_warn') this.audio.pressWarn(x, z); if (n === 'press_slam') this.audio.pressSlam(x, z); };
      await buildLevel(world, async (p, text) => { ui.loading(0.1 + p * 0.7, text); await tick(); });
      ui.loading(0.84, 'Waking The Rabbit'); await tick();
      const grin = this.grin = new RabbitMonster(this.settings.quality === 'low' ? 0.5 : 1); grin.root.visible = false; scene.add(grin.root); scene.add(grin.glow);
      this.ai = new MonsterAI(world, grin, this.audio); this.ai.onCatch = () => this.beginCapture();
      this.ctl = new Controls(canvas);
      this.player = new Player(camera, world, this.audio);
      this.inter = new Interaction(world, ui);
      setupStory(this); setupStory2(this);
      ui.bindSettings(this.settings, (k) => this.applySettings(k));
      this.applySettings('all');
      this.wireUI();
      if (window.__isTouch) this.touchUI = new TouchControls(this);   // on-screen controls: touch devices only
      addEventListener('resize', () => this.resize());
      ui.loading(1, 'Ready'); await sleep(350);
      ui.hide('loading'); ui.show('mainmenu'); ui.el['btn-continue'].disabled = !hasSave();
      this.mode = 'menu'; this.last = performance.now();
      requestAnimationFrame((n) => this.frame(n));
    } catch (e) {
      console.error(e);
      ui.loadError('The game could not start: ' + (e && e.message ? e.message : e) + '<br><br>Please make sure your browser supports WebGL2 and that you launched the game through the included start script or a web server (see README.txt).');
    }
  }

  // ------------------------------------------------------------------ diagnostics
  // Always on: WebGL context-loss handling + error capture. Add ?debug to the URL to show a live status panel.
  installDiagnostics(canvas, renderer) {
    this.errors = [];
    const note = (m) => { this.errors.push(String(m).slice(0, 160)); if (this.errors.length > 5) this.errors.shift(); };
    addEventListener('error', (e) => note(e.message || 'script error'));
    addEventListener('unhandledrejection', (e) => note('promise: ' + (e.reason && e.reason.message ? e.reason.message : e.reason)));
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.glLost = true; note('WebGL context lost'); if (this.ui) this.ui.pickup('Graphics context lost - restoring...'); });
    canvas.addEventListener('webglcontextrestored', () => { this.glLost = false; if (this.scene) this.scene.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; }); }); });
    if (!/[?&]debug\b/.test(location.search)) return;
    const box = document.createElement('pre');
    box.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;margin:0;padding:6px 8px;background:rgba(0,0,0,.75);color:#7dff9a;font:11px/1.35 monospace;pointer-events:none;max-width:60vw;white-space:pre-wrap';
    document.body.appendChild(box);
    setInterval(() => {
      const g = this, c = g.camera, i = renderer.info, gl = renderer.getContext();
      box.textContent = 'WebGL2: ' + (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) + (g.glLost ? '  CONTEXT LOST' : '') + '\n' +
        'mode: ' + g.mode + '  zone: ' + (g.world ? g.world.zone : '-') + '\n' +
        'camera: ' + (c ? [c.position.x, c.position.y, c.position.z].map((v) => v.toFixed(1)).join(', ') : '-') + '\n' +
        'canvas: ' + canvas.width + 'x' + canvas.height + '  fadeOpacity: ' + getComputedStyle(document.getElementById('fade')).opacity + '\n' +
        'draw calls: ' + i.render.calls + '  tris: ' + i.render.triangles + '  geo: ' + i.memory.geometries + '  tex: ' + i.memory.textures + '\n' +
        'errors: ' + (g.errors.length ? g.errors.join(' | ') : 'none');
    }, 500);
  }

  // ------------------------------------------------------------------ settings
  applySettings(key) {
    const s = this.settings, q = QUALITY[s.quality], r = this.renderer;
    this.player.sens = s.sensitivity; this.audio.setVolumes(s.master, s.sfx); this.audio.voiceOn = !!s.voice;
    r.toneMappingExposure = s.brightness;
    if (key === 'all' || key === 'quality' || key === 'resScale') { this.world.setQuality(q); this.resize(); }
    if (key === 'all' || key === 'quality' || key === 'shadows') {
      const size = SHADOW_SIZES[q.shadows === 'off' ? 'off' : s.shadows] ?? 0, was = r.shadowMap.enabled;
      r.shadowMap.enabled = size > 0; this.player.setShadowQuality(size);
      if (was !== r.shadowMap.enabled) { const seen = new Set(); this.scene.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { if (!seen.has(x)) { seen.add(x); x.needsUpdate = true; } }); }); }
    }
    saveSettings(s);
  }
  resize() {
    const q = QUALITY[this.settings.quality], ratio = Math.min(devicePixelRatio || 1, q.pixelRatio) * this.settings.resScale;
    this.renderer.setPixelRatio(Math.max(0.4, ratio)); this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ UI wiring
  wireUI() {
    const ui = this.ui, $ = (id) => document.getElementById(id);
    let from = 'mainmenu';
    $('btn-new').onclick = () => this.startNew();
    $('btn-continue').onclick = () => this.startContinue();
    $('btn-settings').onclick = () => { from = 'mainmenu'; ui.hide('mainmenu'); ui.show('settings'); };
    $('btn-pause-settings').onclick = () => { from = 'pause'; ui.hide('pause'); ui.show('settings'); };
    $('btn-settings-back').onclick = () => { ui.hide('settings'); ui.show(from); };
    $('btn-quit').onclick = () => { try { window.close(); } catch (e) { /* ignore */ } document.body.innerHTML = '<div style="color:#8d8672;display:flex;height:100%;align-items:center;justify-content:center;font:20px sans-serif;letter-spacing:.2em">YOU CAN CLOSE THIS TAB NOW</div>'; };
    $('btn-resume').onclick = () => this.resume();
    $('btn-pause-menu').onclick = () => location.reload();
    $('btn-dead-menu').onclick = () => location.reload();
    $('btn-end-menu').onclick = () => location.reload();
    $('btn-retry').onclick = () => this.respawn();
    $('clickpause').onclick = () => { ui.hide('clickpause'); this.ctl.lock(); };
    $('reader').onclick = () => this.closeReader();
    this.ctl.onUnlock = () => {
      if (this.modal === 'puzzle') return;   // keypad / wiring panels release the pointer on purpose
      if (this.ui.readerOpen) { this.closeReader(); ui.show('clickpause'); return; }
      if (['play', 'cutscene', 'intro'].includes(this.mode)) this.pause();
    };
    this.ctl.onLockFail = () => { if (['play', 'cutscene', 'intro'].includes(this.mode)) ui.show('clickpause'); };
    document.addEventListener('visibilitychange', () => { if (document.hidden && ['play', 'cutscene'].includes(this.mode)) { this.ctl.unlock(); } });
  }
  pause() { this.prevMode = this.mode; this.mode = 'paused'; this.audio.suspend(); this.audio.stopSpeech(); this.ui.show('pause'); this.ui.prompt(null); }
  resume() { this.ui.hide('pause'); this.ui.hide('settings'); this.mode = this.prevMode || 'play'; this.audio.resume(); this.ctl.lock(); }
  closeReader() { if (!this.ui.readerOpen) return; this.ui.closeReader(); this.modal = null; this.audio.click(false); }

  // ------------------------------------------------------------------ game flow
  async startNew() {
    resetState(); this.audio.init(); this.ctl.lock(); this.audio.resume();
    for (const id of ['mainmenu', 'settings']) this.ui.hide(id);
    this.applyStateToWorld(true);
    await Cine.intro(this);
  }
  async startContinue() {
    if (!hasSave() || !loadGame()) return;
    this.audio.init(); this.ctl.lock(); this.audio.resume(); this.ui.hide('mainmenu');
    await this.ui.fade(true, 500);
    this.applyStateToWorld(false); this.ui.hudVisible(true); this.mode = 'play';
    this.ui.objective(OBJECTIVES[state.objective] || ''); await this.ui.fade(false, 900);
  }

  setObjective(key) { state.objective = key; this.ui.objective(OBJECTIVES[key] || key); }
  say(text, ms = 3500, who = '', voice = null) { this.ui.subtitle(text, ms, who); if (voice && who) this.audio.speak(text, { ...voice, who }); else if (who === 'Yacin') this.audio.speak(text, { pitch: 0.8, rate: 0.92, who }); }
  shake(a) { this.player.shake = Math.max(this.player.shake, a); }
  checkpoint(x, z, yaw, name) { state.checkpoint = { x, z, yaw, name }; saveGame(); this.ui.pickup('Progress saved'); }

  // Rebuild all world state from story flags (new game, continue, retry).
  applyStateToWorld(fresh) {
    const w = this.world, ai = this.ai, p = this.player, ui = this.ui;
    ai.despawn(); ai.frozen = false; ai.yOff = 0; ai.manualSpeed = 0; this.sighting = null; this.cine = null; this.leverSeq = []; this.lockerIn = null; this.capture = null; p.capDrop = 0; p.capRoll = 0; ai.lean = 0; ai.bank = 0; this.grin.target = null; { const f = ui.el.flashfx; if (f) f.style.opacity = ''; }
    p.hidden = false; p.dead = false; p.locked = false; ui.hiding(false); this.modal = null; ui.closeReader(); ui.closeKeypad(); ui.closeWiring();
    for (const k of ['chase_started', 'sec1_closed', 'crouch_hint', 'silhouette_done']) delete state.flags[k];
    if (!flag('sighted')) delete state.flags.grin_staged;
    const doors = { maint: false, hall: false, research: false, sec1: false, elevL: false, elevR: false };
    if (flag('maint_open')) { doors.maint = true; w.setInteract('door_maint', false); w.setInteract('door_main', false); }
    if (has('badge')) w.hideItem('badge');
    if (flag('power1')) { doors.hall = true; w.setPowerInstant(1); w.terminalScreen.emissiveIntensity = 1.2; }
    if (has('fuse')) w.hideItem('fuse');
    if (flag('fuse_seated')) { w.fuseSeated.visible = true; w.fuseSocket.material.emissiveIntensity = 0; for (let i = 1; i <= 3; i++) w.setInteract('lever_' + i, !flag('power2')); w.hideItem('fuse'); }
    w.levers.forEach((l) => { l.h.rotation.z = flag('power2') ? 0.7 : -0.7; l.led.material.emissive.setHex(flag('power2') ? 0x22ff55 : 0x330000); });
    if (flag('power2')) { doors.research = true; w.setPowerInstant(2); for (let i = 1; i <= 3; i++) w.setInteract('lever_' + i, false); }
    if (flag('file_read') && !flag('rec_played')) w.setInteract('dictaphone', true);
    if (flag('rec_played')) w.setInteract('dictaphone', false);
    if (flag('sec1_open') && !flag('l1_reached')) doors.sec1 = true;   // unlocked but not yet passed: keep it open after a retry (the override button will not run twice); once passed it stays sealed
    // escape sequence (generator lever -> freight lift): any death / retry / load restarts it from the generator lever checkpoint
    if (flag('gen_on') && !flag('ending')) {
      for (const k of ['gen_on', 'sec2_open', 'sec2_passed', 'call_started', 'elev_arrived']) delete state.flags[k];
      if (state.checkpoint && (state.checkpoint.name === 'lockdown' || state.checkpoint.name === 'elevator')) state.checkpoint = { x: 19.8, z: -91, yaw: -Math.PI / 2, name: 'gen_wired' };   // saves made before the single checkpoint existed
      this.hideLostT = 0; this.lift = null; this.callT = 0; this.callLast = 0;
      w.interacts.forEach((it) => { if (it.id.startsWith('locker_')) it.label = 'Hide in the locker'; });
    }
    const dark = !!flag('blackout') && !flag('gen_on');
    w.setBlackout(dark); p.toggleFlashlight(dark); p.flash.visible = p.flashlightOn;
    for (const [id, open] of Object.entries(doors)) w.snapDoor(id, open);
    for (const f of w.fixtures) f.cur = 0;
    restoreStory2(this);
    if (!fresh && state.checkpoint) {
      const c = state.checkpoint; p.teleport(c.x, c.z, c.yaw); p.applyCamera(0);
      // no monster is placed on or near the player after a retry; scripted chases replay from their trigger, ambient patrols start far away
      if (flag('rec_played') && c.name === 'research') { /* sighting replays when the flashlight is on */ }
      this.setObjective(state.objective);
    }
    this.syncZone();
  }
  syncZone() { const z = this.world.zoneOf(this.player.pos.x, this.player.pos.z); this.world.zone = z; this.world.applyVisibility(); }

  // Game Over. Only two callers exist: the monster physically catching the player ('grin', see MonsterAI.doChase)
  // and the hydraulic press head actually coming down on the player ('press'). Walls and props never end the game.
  die(reason, quick) {
    if (this.mode !== 'play' && this.mode !== 'cutscene' && this.mode !== 'capture') return; if (this.player.dead) return;
    this.player.dead = true; this.player.locked = true; this.mode = 'dead'; this.ai.frozen = true; this.ui.prompt(null);
    const title = document.getElementById('dead-title'); if (title) title.textContent = reason === 'press' ? 'CRUSHED' : 'HE FOUND YOU';
    this.audio.stopSpeech();
    if (reason === 'press') { this.audio.sting(); this.audio.pressSlam(this.player.pos.x, this.player.pos.z); }
    else if (quick) { this.ai.manualSpeed = 0; }
    else { this.audio.sting(); this.audio.grab(this.ai.pos.x, this.ai.pos.z); this.grin.setMode('grab'); this.ai.manualSpeed = 0; }
    if (!quick) this.player.shake = reason === 'press' ? 1.4 : 2.2;
    setTimeout(() => { this.ctl.unlock(); this.ui.show('dead'); }, reason === 'press' ? 500 : quick ? 300 : 1100);
  }
  // ------------------------------------------------------------------ capture: two-handed grab and violent pull (replaces the instant game over)
  beginCapture() {
    if (this.capture || this.player.dead || (this.mode !== 'play' && this.mode !== 'cutscene')) return;
    const p = this.player, ai = this.ai, yaw = p.yaw;
    const rx = ai.pos.x - p.pos.x, rz = ai.pos.z - p.pos.z, rl = Math.hypot(rx, rz) || 1, ux = rx / rl, uz = rz / rl;
    const front = -Math.sin(yaw) * ux - Math.cos(yaw) * uz, right = Math.cos(yaw) * ux - Math.sin(yaw) * uz;
    const dir = front > 0.5 ? 'front' : front < -0.5 ? 'behind' : right > 0 ? 'right' : 'left';
    if (p.hidden) { p.hidden = false; this.lockerIn = null; this.ui.hiding(false); }
    this.mode = 'capture'; this.capture = { t: 0, dir, sx: p.pos.x, sz: p.pos.z, yaw0: yaw, pitch0: p.pitch, ev: {}, cx: p.pos.x, cz: p.pos.z };
    p.locked = true; p.vx = p.vz = 0; this.cine = null; this.modal = null;
    ai.catching = false; ai.frozen = true; ai.manualSpeed = 0;
    this.grin.seize(0, 0, 0); this.ui.prompt(null); this.inter.target = null; this.audio.stopSpeech();
  }
  tickCapture(dt) {
    const c = this.capture, p = this.player, ai = this.ai, w = this.world, audio = this.audio, cam = this.camera;
    if (!c) return;
    c.t += dt; const t = c.t, ev = c.ev, once = (k, at, f) => { if (t >= at && !ev[k]) { ev[k] = 1; f(); } };
    const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    this.ctl.consumeMouse();
    // 0.00-0.18 lunge: both arms thrown out, the rabbit steps in (collision-checked) and squares up to the player
    // 0.18-0.30 grip: hands close on either side of the camera, impact
    // 0.30-1.05 pull: elbows fold, the camera is hauled to the face
    // 1.00-1.45 face fills the frame (roar), then a flash cut into the death screen
    const reach = ease(t / 0.18), grip = ease((t - 0.18) / 0.12), pull = ease((t - 0.30) / 0.62);
    const dx = c.cx - ai.pos.x, dz = c.cz - ai.pos.z, d = Math.hypot(dx, dz) || 1;
    ai.yaw += wrap(Math.atan2(dx, dz) - ai.yaw) * Math.min(1, dt * 16);
    if (t < 0.30 && d > 1.25) { const sp = Math.min(5, (d - 1.25) * 12 + 0.5) * dt; ai.pos.x += dx / d * sp; ai.pos.z += dz / d * sp; w.col.resolve(ai.pos, 0.5, 0, 2.6, 'nomonster'); }
    ai.lean = 0.30 * reach + 0.08 * pull;
    this.grin.seize(reach, grip, pull);
    this.grin.target = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    ai.manualSpeed = 0;
    ai.update(dt, p);                                   // frozen branch: applies the pose and the lean
    const head = this._hv || (this._hv = new THREE.Vector3()); const hb = this.grin.rabbit.rig.head; hb.getWorldPosition(head);
    // camera: a recoil on impact, then dragged along the line to the face, turning to look at it
    const rec = Math.sin(Math.min(1, Math.max(0, (t - 0.18) / 0.25)) * Math.PI);
    let fx = head.x - c.cx, fz = head.z - c.cz;
    if (fx * (ai.pos.x - c.cx) + fz * (ai.pos.z - c.cz) < 0) { fx = ai.pos.x - c.cx; fz = ai.pos.z - c.cz; }   // never aim at a head that has swung past the camera: look back at the body instead
    const fd = Math.hypot(fx, fz) || 1;
    // the grab knocks the player back (the face never passes the camera), then the pull drags the camera in on the face
    if (c.s0 == null) c.s0 = Math.max(0.6, fd);
    const dh = t < 0.30 ? c.s0 + (1.45 - c.s0) * ease((t - 0.12) / 0.18) : 1.45 + (0.68 - 1.45) * pull;
    const nx = head.x - fx / fd * dh, nz = head.z - fz / fd * dh;
    const ox = p.pos.x, oz = p.pos.z; p.pos.x = nx; p.pos.z = nz; w.col.resolve(p.pos, 0.2, p.y, p.y + 1.6, null, p.y);
    if (!isFinite(p.pos.x) || !isFinite(p.pos.z)) { p.pos.x = ox; p.pos.z = oz; }
    c.cx = p.pos.x; c.cz = p.pos.z;
    const camY = p.eyeY() + (Math.min(1.9, Math.max(1.1, head.y - 0.05)) - p.eyeY()) * pull - 0.06 * rec;
    p.capDrop = p.eyeY() - camY;
    const side = c.dir === 'left' ? 1 : c.dir === 'right' ? -1 : 0, turn = ease((t - 0.1) / 0.5);
    const aimYaw = Math.atan2(-fx, -fz), hd = Math.max(0.3, fd), aimPitch = Math.atan2(head.y - camY, hd);
    const kick = rec * (c.dir === 'behind' ? 0.45 : 0.28);                       // head snapped back by the impact
    p.yaw = c.yaw0 + wrap(aimYaw - c.yaw0) * turn + side * 0.05 * rec;
    p.pitch = c.pitch0 + (aimPitch - c.pitch0) * ease((t - 0.2) / 0.6) + kick;
    p.capRoll = (side * 0.16 + (c.dir === 'behind' ? 0.12 : 0)) * Math.sin(Math.min(1, t / 0.9) * Math.PI) + 0.05 * rec * (side || 1);
    p.shake = 0; p.applyCamera(dt);
    // short, strong shake along the pull (view axis) with a little lateral component, strongest during impact and drag
    const amp = (0.9 * rec + 0.7 * Math.sin(Math.min(1, Math.max(0, (t - 0.3) / 0.62)) * Math.PI)) * 0.045 + (t > 0.9 ? 0.03 : 0);
    const sx = Math.sin(t * 61) * amp, sy = Math.sin(t * 47 + 1) * amp * 0.8, sz = Math.sin(t * 53) * amp * 1.2;
    cam.position.x += Math.cos(p.yaw) * sx - Math.sin(p.yaw) * sz; cam.position.z += -Math.sin(p.yaw) * sx - Math.cos(p.yaw) * sz; cam.position.y += sy; cam.rotation.z += Math.sin(t * 40) * amp * 0.5;
    once('impact', 0.19, () => { audio.grab(ai.pos.x, ai.pos.z); audio.clunk(p.pos.x, p.pos.z); });
    once('pull', 0.32, () => audio.heart());
    once('roar', 0.80, () => { audio.monsterSound('roar', ai.pos.x, ai.pos.z); audio.sting(); });
    once('flash', 1.28, () => { const f = this.ui.el.flashfx; if (f) f.style.opacity = '0.95'; });
    w.update(dt, this.t, p.pos, p); this.grin.syncGlow(); audio.update(dt, cam, p, w);
    this.grin.root.visible = true;
    if (t >= 1.36) { this.capture = null; this.mode = 'play'; this.die('grin', true); setTimeout(() => { const f = this.ui.el.flashfx; if (f) f.style.opacity = ''; }, 140); }
  }
  async respawn() {
    this.ui.hide('dead'); await this.ui.fade(true, 600);
    this.applyStateToWorld(false); this.mode = 'play'; this.ctl.lock(); await this.ui.fade(false, 900);
  }
  // hard stop for the elevator ending: no simulation, no AI, no timers, no input; the last frame stays rendered
  freezeEnding() { this.mode = 'ended'; this.cine = null; this.q = []; this.ai.frozen = true; this.ai.manualSpeed = 0; this.player.locked = true; this.player.shake = 0; this.ctl.unlock(); this.ui.prompt(null); this.audio.stopSpeech(); this.audio.elevatorRun(false); this.audio.suspend(); setFlag('finished'); this.ui.hudVisible(false); setTimeout(() => { const e = document.getElementById('ending'); e.style.background = 'transparent'; e.style.justifyContent = 'flex-end'; e.style.paddingBottom = '40px'; e.style.pointerEvents = 'none'; e.querySelectorAll('h1,h2,h3,h4,h5').forEach((x) => { x.style.display = 'none'; }); const bt = document.getElementById('btn-end-menu'); bt.style.pointerEvents = 'auto'; bt.style.animationDelay = '0s'; this.ui.show('ending'); this.ui.show('btn-end-menu'); }, 3500); }
  endGame() { this.mode = 'ended'; this.ctl.unlock(); this.ui.hudVisible(false); this.ui.show('ending'); this.ui.hide('hud'); setTimeout(() => this.ui.show('btn-end-menu'), 7000); setFlag('finished'); this.audio.stopSpeech(); }

  // ------------------------------------------------------------------ simulation
  simulate(dt) {
    const { player: p, world: w, ai, ctl, inter, ui, audio, camera } = this;
    if (ctl.hit('KeyF') && !p.locked && !p.dead) p.toggleFlashlight();
    if (p.hidden) {
      const L = this.lockerIn; if (ctl.hit('KeyE')) this.leaveLocker();
      else if (L) { const [dx, dy] = ctl.consumeMouse(); p.look(dx, dy); let d = Math.atan2(Math.sin(p.yaw - L.yaw), Math.cos(p.yaw - L.yaw)); d = Math.max(-0.7, Math.min(0.7, d)); p.yaw = L.yaw + d; p.pitch = Math.max(-0.5, Math.min(0.5, p.pitch)); p.pos.x = L.x; p.pos.z = L.z; p.noise = 0; p.applyCamera(dt); }
    } else if (!this.cine) {
      // when Mr. Grin grabs Yacin, the camera turns to face him
      if (ai.catching) p.locked = true;   // the lunge locks the player; the camera is NOT turned, so the capture reflects where the rabbit really is
      p.update(dt, ctl, {});
    } else { this.cine(dt); p.vx = p.vz = 0; p.applyCamera(dt); }
    inter.disabled = p.hidden || !!this.cine;
    if (p.hidden) { inter.target = null; ui.prompt(null); } else inter.update(dt, camera, ctl, p);
    if (p.hidden) { /* leaving handled above */ }
    storyTick(this, dt); storyTick2(this, dt);
    w.update(dt, this.t, p.pos, p);
    ai.update(dt, p);
    const mz = w.zones[w.zoneOf(ai.pos.x, ai.pos.z)];
    this.grin.root.visible = ai.active && !!mz && mz.visible; this.grin.syncGlow();
    audio.setEnv(w.zone, w.power, w.blackout, w.beltsOn); audio.update(dt, camera, p, w);
    ui.lightning(w.flash);
  }

  frame(now) {
    requestAnimationFrame((n) => this.frame(n));
    if (window.__introActive) { this.last = now; return; }   // opening cinematic overlay is up: no world updates, no 3D rendering
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.lastDt = dt;
    const m = this.mode;
    if (m === 'menu') { this.t += dt; Cine.menuCamera(this, this.t); this.world.update(dt, this.t, this.camera.position, null); this.ui.lightning(this.world.flash); }
    else if (m === 'intro') { this.t += dt; this.world.update(dt, this.t, this.camera.position, null); this.audio.setEnv('ext', 0, false, false); this.audio.update(dt, this.camera, this.player, this.world); this.ui.lightning(this.world.flash); }
    else if ((m === 'play' || m === 'cutscene') && !this.modal) this.simulate(dt);
    else if (m === 'capture') { this.t += dt; if (!this.modal) this.tickCapture(dt); else this.player.applyCamera(dt); }
    else if (m === 'dead') { this.ai.update(dt, this.player); this.player.shake *= 0.96; this.player.applyCamera(dt); }
    if (this.modal === 'reader' && this.ctl.hit('KeyE', 'Enter', 'Space')) this.closeReader();
    if (m === 'play' || m === 'cutscene' || m === 'menu') this.autoQuality(dt);
    this.renderer.render(this.scene, this.camera);
    this.ctl.endFrame();
  }

  // gently drop quality if the machine cannot keep up (integrated GPUs)
  autoQuality(dt) {
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc < 5) return; const fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0;
    if (fps < 26 && this.settings.quality !== 'low' && !this.autoDone) {
      this.slow++; if (this.slow >= 2) { this.slow = 0; this.settings.quality = this.settings.quality === 'high' ? 'medium' : 'low'; document.getElementById('s-quality').value = this.settings.quality; this.applySettings('quality'); this.ui.pickup('Graphics lowered to ' + this.settings.quality.toUpperCase() + ' for smoother play'); }
    } else this.slow = 0;
  }
}

const game = new Game(); window.__game = game; game.boot();
