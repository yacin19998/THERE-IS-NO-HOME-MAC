// Procedural Web Audio: rain, thunder, wind, machinery, buzz, footsteps, doors, monster sounds, elevator, UI.
// All sounds are synthesized at runtime (no audio files, no music). Positional sounds use PannerNode.

export class AudioSys {
  constructor() {
    this.ctx = null; this.master = null; this.sfx = null;
    this.vol = { master: 0.8, sfx: 1 }; this.voiceOn = true;
    this.zone = 'ext'; this.power = 0; this.blackout = false; this.belts = false;
    this.creakT = 12; this.dripT = 6; this.clankT = 10; this.lastZoneChange = 0;
    this.loops = {}; this.targets = {};
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.sfx = c.createGain(); this.sfx.connect(this.master);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; this.master.connect(comp); comp.connect(c.destination);
    this.applyVolumes();
    // shared noise buffers
    const len = c.sampleRate * 3; this.noise = c.createBuffer(1, len, c.sampleRate); const d = this.noise.getChannelData(0);
    let b0 = 0, b1 = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99 * b0 + w * 0.1; b1 = 0.96 * b1 + w * 0.3; d[i] = (b0 + b1 * 0.5 + w * 0.2) * 0.6; }
    this.white = c.createBuffer(1, len, c.sampleRate); const dw = this.white.getChannelData(0); for (let i = 0; i < len; i++) dw[i] = Math.random() * 2 - 1;
    // loops (always running, gain driven by zone; inaudible = zero gain)
    this.loop('rain', 'white', 'highpass', 1400, 0.4);
    this.loop('rainLow', 'noise', 'lowpass', 500, 0.6);
    this.loop('wind', 'noise', 'bandpass', 380, 1.4);
    this.loop('rumble', 'noise', 'lowpass', 120, 0.7);
    this.loop('hall', 'noise', 'bandpass', 220, 2);
    this.loop('buzz', null, null, 0, 0);
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(); o.frequency.value = 100; o2.frequency.value = 200; o.type = 'sawtooth'; o2.type = 'sine';
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; g.gain.value = 0; o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.sfx); o.start(); o2.start(); this.loops.buzz = { g };
    this.loop('elev', 'noise', 'lowpass', 90, 0.5);
    this.windLfo = c.createOscillator(); const lg = c.createGain(); lg.gain.value = 160; this.windLfo.frequency.value = 0.12; this.windLfo.connect(lg); lg.connect(this.loops.wind.f.frequency); this.windLfo.start();
  }

  loop(name, buf, type, freq, q) {
    if (!buf) return;
    const c = this.ctx, s = c.createBufferSource(); s.buffer = buf === 'white' ? this.white : this.noise; s.loop = true; s.loopStart = Math.random() * 1.5;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.sfx); s.start();
    this.loops[name] = { s, f, g };
  }

  applyVolumes() { if (!this.ctx) return; this.master.gain.value = this.vol.master; this.sfx.gain.value = this.vol.sfx; }
  setVolumes(m, s) { this.vol.master = m; this.vol.sfx = s; this.applyVolumes(); }
  suspend() { if (this.ctx) this.ctx.suspend(); }
  resume() { if (this.ctx) this.ctx.resume(); }

  setEnv(zone, power, blackout, belts) { this.zone = zone; this.power = power; this.blackout = blackout; this.belts = belts; }

  update(dt, cam, player, world) {
    const c = this.ctx; if (!c) return;
    // listener
    const l = c.listener, p = cam.position; this.listenerPos = [p.x, p.z];
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; } else l.setPosition(p.x, p.y, p.z);
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    if (l.forwardX) { l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else l.setOrientation(fx, 0, fz, 0, 1, 0);
    // desired loop gains
    const out = this.zone === 'ext', t = {
      rain: out ? 0.16 : 0, rainLow: out ? 0.25 : (this.zone === 'rec' ? 0.07 : 0.02), wind: out ? 0.22 : 0.02,
      rumble: (this.belts && (this.zone === 'hall' || this.zone === 'res')) ? 0.22 : (this.belts ? 0.06 : 0),
      hall: (this.belts && this.zone === 'hall') ? 0.05 : 0,
      buzz: (!this.blackout && this.power >= 0 && this.zone !== 'ext' && this.zone !== 'elev') ? 0.012 : 0,
      elev: this.elevRun ? 0.35 : 0,
    };
    for (const k in t) { const L = this.loops[k]; if (!L || !L.g) continue; const tg = t[k] * (k === 'buzz' ? 1 : 1); L.g.gain.value += (tg - L.g.gain.value) * Math.min(1, dt * 1.5); }
    // sparse ambience: creaks, drips, distant clanks (silence is allowed to breathe)
    if (this.zone !== 'ext') {
      this.creakT -= dt; this.dripT -= dt; this.clankT -= dt;
      if (this.creakT <= 0) { this.creak(); this.creakT = 14 + Math.random() * 26; }
      if (this.dripT <= 0 && world && world.drips.length) { const d = world.drips[(Math.random() * world.drips.length) | 0]; if (Math.hypot(d[0] - p.x, d[1] - p.z) < 22) this.drip(d[0], d[1]); this.dripT = 4 + Math.random() * 9; }
      if (this.clankT <= 0) { if (this.belts && this.zone === 'hall') this.clank(); this.clankT = 8 + Math.random() * 14; }
    }
  }

  // ---------------------------------------------------------------- primitives
  out(pos, ref = 4, max = 60) {
    const c = this.ctx;
    if (!pos) return this.sfx;
    const pn = c.createPanner(); pn.panningModel = 'HRTF'; pn.distanceModel = 'inverse'; pn.refDistance = ref; pn.maxDistance = max; pn.rolloffFactor = 1.4;
    if (pn.positionX) { pn.positionX.value = pos[0]; pn.positionY.value = pos[1]; pn.positionZ.value = pos[2]; } else pn.setPosition(pos[0], pos[1], pos[2]);
    pn.connect(this.sfx); return pn;
  }
  burst({ dur = 0.2, type = 'lowpass', f0 = 800, f1 = null, q = 1, gain = 0.3, attack = 0.005, pos = null, white = false, delay = 0, ref = 4 }) {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime + delay, s = c.createBufferSource(); s.buffer = white ? this.white : this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t0); if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur); f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(this.out(pos, ref)); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
  }
  tone({ type = 'sine', f0 = 200, f1 = null, dur = 0.2, gain = 0.2, attack = 0.005, pos = null, delay = 0, lp = 0, ref = 4 }) {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime + delay, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let n = o; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
    n.connect(g); g.connect(this.out(pos, ref)); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // ---------------------------------------------------------------- sounds
  footstep(surface, vol = 1) {
    if (!this.ctx) return;
    const S = { tile: [900, 0.9], concrete: [600, 1], metal: [1500, 0.8], ground: [300, 1.3], grate: [1800, 0.9] }[surface] || [600, 1];
    this.burst({ dur: 0.09, f0: S[0], f1: S[0] * 0.4, q: S[1], gain: 0.22 * vol });
    if (surface === 'metal' || surface === 'grate') this.tone({ type: 'triangle', f0: 260, f1: 140, dur: 0.12, gain: 0.05 * vol });
    if (surface === 'ground') this.burst({ dur: 0.18, f0: 2400, q: 0.5, type: 'highpass', gain: 0.05 * vol, white: true });
  }
  monsterStep(x, z, run) {
    if (!this.ctx) return;
    const pos = [x, 0.2, z];
    this.burst({ dur: 0.22, f0: run ? 280 : 200, f1: 70, q: 1.2, gain: run ? 0.9 : 0.6, pos, ref: 5 });
    this.tone({ type: 'sine', f0: 70, f1: 40, dur: 0.2, gain: run ? 0.5 : 0.35, pos, ref: 5 });
    this.burst({ dur: 0.05, type: 'highpass', f0: 2500, gain: 0.1, pos, white: true, ref: 5 });
  }
  monsterBreath(x, z, hard) {
    if (!this.ctx) return; const pos = [x, 2.2, z];
    const d = hard ? 0.5 : 1.1;
    this.burst({ dur: d, type: 'bandpass', f0: 500, f1: 900, q: 2.2, gain: hard ? 0.2 : 0.12, attack: d * 0.4, pos, ref: 3 });
    this.burst({ dur: d * 0.8, type: 'bandpass', f0: 800, f1: 400, q: 2.2, gain: hard ? 0.14 : 0.07, attack: d * 0.3, pos, ref: 3, delay: d });
  }
  monsterSound(kind, x, z) {
    if (!this.ctx) return; const pos = [x, 2.2, z], c = this.ctx, t0 = c.currentTime;
    const voice = (f0, f1, dur, gain, form1 = 700, form2 = 1200) => {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 22; lg.gain.value = f0 * 0.04; lfo.connect(lg); lg.connect(o.frequency);
      const a = c.createBiquadFilter(); a.type = 'bandpass'; a.frequency.value = form1; a.Q.value = 5; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = form2; b.Q.value = 6;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      const out = this.out(pos, 6, 90); o.connect(a); o.connect(b); a.connect(g); b.connect(g); g.connect(out); o.start(t0); lfo.start(t0); o.stop(t0 + dur + 0.1); lfo.stop(t0 + dur + 0.1);
    };
    if (kind === 'roar') { voice(95, 55, 1.6, 0.55, 600, 1100); this.burst({ dur: 1.4, type: 'bandpass', f0: 900, q: 1.5, gain: 0.25, pos, ref: 6, attack: 0.2 }); }
    else if (kind === 'moan') voice(70, 52, 2.2, 0.35, 450, 900);
    else if (kind === 'hum') { voice(110, 95, 1.2, 0.18, 500, 1000); }
    else if (kind === 'low') voice(60, 45, 2.5, 0.4, 350, 700);
    else if (kind === 'shriek') { voice(520, 190, 1.1, 0.5, 1100, 2400); this.burst({ dur: 0.9, type: 'bandpass', f0: 2600, f1: 1200, q: 2, gain: 0.18, pos, ref: 6, white: true }); }
  }
  doorSound(kind, x, z) {
    if (!this.ctx) return; const pos = x === undefined ? null : [x, 1.5, z];
    if (kind === 'shutter') { this.burst({ dur: 2.2, type: 'bandpass', f0: 400, f1: 900, q: 3, gain: 0.35, pos, attack: 0.3, ref: 6 }); this.tone({ type: 'sawtooth', f0: 90, f1: 140, dur: 2.2, gain: 0.08, pos, lp: 400, ref: 6 }); this.clunk(x, z, 2.1); }
    else if (kind === 'slide') { this.burst({ dur: 1.8, type: 'bandpass', f0: 300, f1: 600, q: 4, gain: 0.25, pos, attack: 0.25, ref: 6 }); this.tone({ type: 'sawtooth', f0: 70, f1: 90, dur: 1.8, gain: 0.07, pos, lp: 300, ref: 6 }); this.clunk(x, z, 1.7); }
    else if (kind === 'creak') { this.tone({ type: 'sawtooth', f0: 220, f1: 130, dur: 1.2, gain: 0.07, pos, lp: 900, ref: 4 }); this.burst({ dur: 1.2, type: 'bandpass', f0: 1800, f1: 900, q: 8, gain: 0.08, pos, white: true, ref: 4 }); }
    else if (kind === 'wrench') { this.burst({ dur: 0.5, type: 'bandpass', f0: 1200, f1: 500, q: 6, gain: 0.3, pos }); this.clunk(x, z, 0.4); this.doorSound('creak', x, z); }
  }
  clunk(x, z, delay = 0) { const pos = x === undefined ? null : [x, 1, z]; this.tone({ type: 'sine', f0: 120, f1: 45, dur: 0.35, gain: 0.5, delay, pos, ref: 6 }); this.burst({ dur: 0.12, f0: 2000, f1: 500, q: 1.5, gain: 0.25, delay, pos, ref: 6 }); }
  bang(x, z) { const pos = [x, 1.5, z]; this.tone({ type: 'sine', f0: 90, f1: 30, dur: 0.6, gain: 0.8, pos, ref: 8 }); this.burst({ dur: 0.4, f0: 3000, f1: 300, q: 1, gain: 0.5, pos, ref: 8 }); }
  click(on = true) { if (!this.ctx) return; this.tone({ type: 'square', f0: on ? 1800 : 1300, f1: on ? 900 : 700, dur: 0.035, gain: 0.07 }); this.burst({ dur: 0.03, type: 'highpass', f0: 3000, gain: 0.07, white: true }); }
  pickup() { if (!this.ctx) return; this.tone({ type: 'sine', f0: 660, dur: 0.18, gain: 0.08 }); this.tone({ type: 'sine', f0: 990, dur: 0.3, gain: 0.06, delay: 0.08 }); }
  lever(x, z, ok) { const pos = [x, 1.5, z]; this.clunk(x, z, 0); this.burst({ dur: 0.1, f0: 4000, type: 'highpass', gain: 0.2, pos, white: true }); if (ok) this.tone({ type: 'sine', f0: 880, dur: 0.25, gain: 0.07, delay: 0.1, pos }); }
  zap(x, z) { const pos = x === undefined ? null : [x, 1.5, z]; this.burst({ dur: 0.7, type: 'highpass', f0: 1500, q: 0.7, gain: 0.5, white: true, pos, ref: 6 }); this.tone({ type: 'sawtooth', f0: 220, f1: 40, dur: 0.6, gain: 0.25, pos, ref: 6 }); }
  powerOn(x, z) { const pos = [x, 1.5, z]; this.tone({ type: 'sawtooth', f0: 40, f1: 160, dur: 2.4, gain: 0.3, pos, lp: 500, ref: 12 }); this.burst({ dur: 2.4, f0: 300, f1: 2000, q: 1, gain: 0.25, pos, ref: 12, attack: 1.2 }); this.clunk(x, z, 2.3); }
  powerOff() { this.tone({ type: 'sawtooth', f0: 160, f1: 25, dur: 1.4, gain: 0.35, lp: 500 }); this.clunk(undefined, undefined, 0.1); }
  thunder(delay = 0) {
    if (!this.ctx) return;
    const out = this.zone === 'ext', k = out ? 1 : 0.45;
    this.burst({ dur: 0.35, type: 'highpass', f0: 1200, gain: 0.55 * k, white: true, delay });
    this.burst({ dur: 3.6, type: 'lowpass', f0: 380, f1: 60, q: 0.7, gain: 0.9 * k, attack: 0.25, delay: delay + 0.05 });
    this.burst({ dur: 2.2, type: 'lowpass', f0: 220, f1: 50, q: 0.7, gain: 0.5 * k, attack: 0.8, delay: delay + 0.6 });
    this.tone({ type: 'sine', f0: 48, f1: 28, dur: 2.8, gain: 0.45 * k, delay: delay + 0.1 });
  }
  creak() { const a = Math.random() * 6.28, r = 9 + Math.random() * 10, c = this.listenerPos || [0, 0]; this.doorSound('creak', c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r); }
  clank() { const c = this.listenerPos || [0, 0], a = Math.random() * 6.28, r = 12 + Math.random() * 12, pos = [c[0] + Math.cos(a) * r, 2, c[1] + Math.sin(a) * r]; this.tone({ type: 'triangle', f0: 320 + Math.random() * 200, f1: 160, dur: 0.5, gain: 0.25, pos, ref: 8 }); this.burst({ dur: 0.12, type: 'highpass', f0: 2000, gain: 0.2, pos, white: true, ref: 8 }); }
  drip(x, z) { const pos = [x, 0.2, z]; this.tone({ type: 'sine', f0: 1500, f1: 700, dur: 0.07, gain: 0.12, pos, ref: 2 }); this.tone({ type: 'sine', f0: 2400, f1: 1200, dur: 0.05, gain: 0.04, pos, delay: 0.03, ref: 2 }); }
  pressWarn(x, z) { const pos = [x, 2, z]; this.burst({ dur: 0.5, type: 'highpass', f0: 2500, gain: 0.2, white: true, pos, ref: 7 }); }
  pressSlam(x, z) { const pos = [x, 1, z]; this.bang(x, z); this.burst({ dur: 0.8, type: 'highpass', f0: 3500, gain: 0.3, white: true, pos, delay: 0.05, ref: 9 }); }
  // The monster's grab: heavy body impact, tearing fabric, a shriek and a low sub drop.
  grab(x, z) {
    if (!this.ctx) return; const pos = [x, 1.4, z];
    this.tone({ type: 'sine', f0: 95, f1: 28, dur: 0.7, gain: 0.95, pos, ref: 8 });
    this.burst({ dur: 0.35, f0: 2500, f1: 300, q: 1, gain: 0.55, pos, white: true, ref: 8 });
    this.burst({ dur: 0.7, type: 'highpass', f0: 1800, gain: 0.3, white: true, pos, delay: 0.08, ref: 8 });
    this.monsterSound('shriek', x, z);
    this.tone({ type: 'sine', f0: 48, f1: 24, dur: 2.2, gain: 0.7, delay: 0.1 });
  }
  sting() { this.tone({ type: 'sine', f0: 55, f1: 30, dur: 1.8, gain: 0.7 }); this.burst({ dur: 1.4, type: 'lowpass', f0: 250, f1: 50, gain: 0.5 }); }
  heart() { this.tone({ type: 'sine', f0: 60, f1: 40, dur: 0.14, gain: 0.5 }); this.tone({ type: 'sine', f0: 55, f1: 38, dur: 0.14, gain: 0.35, delay: 0.17 }); }
  elevatorRun(on) { this.elevRun = on; if (on) { this.tone({ type: 'sawtooth', f0: 55, f1: 70, dur: 6, gain: 0.08, lp: 260 }); } }
  buttonBeep() { this.tone({ type: 'square', f0: 1200, dur: 0.1, gain: 0.05 }); }
  terminalKey() { this.tone({ type: 'square', f0: 1500 + Math.random() * 600, dur: 0.02, gain: 0.025 }); }
  flickerZap(pos) { this.burst({ dur: 0.2, type: 'highpass', f0: 2500, gain: 0.15, white: true, pos }); }

  // ---- Spoken dialogue -------------------------------------------------------------------------------------------
  // Browser text-to-speech (no audio files, no API, works offline when the player's system has a local English voice).
  // Quality depends on the installed voices, so the engine picks the best English voice available, gives each
  // character its own voice and delivery, splits lines into phrases with natural pauses, and respells names for the
  // synthesiser only (the visible spelling is never touched). Subtitles always show.
  static PRONOUNCE = [[/\bAml\b/g, 'Ahmal'], [/\bYacin\b/g, 'Yahseen'], [/\bOkafor\b/g, 'Oh-kah-for'], [/\bVoss\b/g, 'Voss']];
  static ROLES = {
    yacin:    { gender: 'm', pitch: 0.94, rate: 0.93, vol: 1.0, pick: 0 },
    voss:     { gender: 'm', pitch: 0.80, rate: 0.84, vol: 1.0, pick: 1 },
    okafor:   { gender: 'm', pitch: 1.00, rate: 0.90, vol: 1.0, pick: 2 },
    recording:{ gender: 'm', pitch: 0.86, rate: 0.86, vol: 0.95, pick: 3 },
    intercom: { gender: 'f', pitch: 1.35, rate: 0.84, vol: 0.9, pick: 0 },
  };
  static GOOD = /natural|neural|online|enhanced|premium|siri|google|aria|guy|ryan|davis|jenny|christopher|eric|roger|steffan|sonia|libby|thomas|daniel|oliver|aaron|alex|samantha|serena|karen|arthur|fred/i;
  static MALE = /male|david|mark|guy|ryan|davis|christopher|eric|roger|steffan|thomas|daniel|oliver|aaron|alex|fred|arthur|george|james|richard|rishi|gordon|lee|liam|brian|andrew|prabhat|ravi/i;
  static FEMALE = /female|zira|aria|jenny|sonia|libby|hazel|susan|samantha|karen|serena|victoria|moira|fiona|tessa|catherine|emma|ava|allison|kate|amy|joanna|salli/i;

  _voices() {
    if (!('speechSynthesis' in window)) return [];
    if (!this._vl) { this._vl = []; try { speechSynthesis.addEventListener('voiceschanged', () => { this._vcache = null; }); } catch (e) { /* ignore */ } }
    if (this._vcache) return this._vcache;
    let all = []; try { all = speechSynthesis.getVoices() || []; } catch (e) { /* ignore */ }
    const online = typeof navigator === 'undefined' || navigator.onLine !== false; this._bad = this._bad || new Set();
    const isEn = (v) => /^en([-_]|$)/i.test(v.lang) && !this._bad.has(v.voiceURI);
    const local = all.filter((v) => isEn(v) && v.localService);
    // local voices always work offline (this is what the original game used); online "Natural" voices are only a guarded bonus
    const en = local.concat(online ? all.filter((v) => isEn(v) && !v.localService) : []);
    const score = (v) => (AudioSys.GOOD.test(v.name) ? 4 : 0) + (/natural|neural/i.test(v.name) && !v.localService ? 6 : 0) + (v.localService ? 3 : 0) + (/en[-_](US|GB)/i.test(v.lang) ? 1 : 0) - (/^google/i.test(v.name) && !v.localService ? 5 : 0) - (/espeak|compact|novelty|bad|good news|whisper|zarvox|trinoids|cellos|bubbles/i.test(v.name) ? 8 : 0);
    en.sort((x, y) => score(y) - score(x));
    if (en.length) this._vcache = en; // only cache once voices are really loaded
    return en;
  }
  _pickVoice(role) {
    const en = this._voices(); if (!en.length) return null;
    this._assigned = this._assigned || {}; if (this._assigned[role.key]) { const k = en.find((v) => v.voiceURI === this._assigned[role.key]); if (k) return k; }
    const wantM = role.gender === 'm';
    let pool = en.filter((v) => (wantM ? !AudioSys.FEMALE.test(v.name) : !AudioSys.MALE.test(v.name)));
    if (!pool.length) pool = en;
    // top voices first; different roles take different voices when the system has enough of them
    const used = new Set(Object.values(this._assigned));
    const v = pool.find((x) => !used.has(x.voiceURI)) || pool[role.pick % pool.length];
    this._assigned[role.key] = v.voiceURI; return v;
  }
  _role(who) {
    const w = String(who || '').toLowerCase(); let key = 'yacin';
    if (/voss/.test(w)) key = 'voss'; else if (/okafor/.test(w)) key = 'okafor'; else if (/record/.test(w)) key = 'recording'; else if (/intercom/.test(w)) key = 'intercom';
    return { key, ...AudioSys.ROLES[key] };
  }
  // Split a line into short phrases so the engine breathes naturally; '...' becomes a real pause.
  _phrases(text) {
    const parts = []; const re = /[^.!?,;:\u2026]+(?:\.{2,}|[.!?,;:\u2026]+)?/g; let m;
    while ((m = re.exec(text))) { const t = m[0].trim(); if (!t) continue; const tail = (t.match(/(\.{2,}|[.!?,;:\u2026])+$/) || [''])[0]; const body = t.replace(/(\.{2,}|[.!?,;:\u2026])+$/, '').trim(); if (!body) { if (parts.length) parts[parts.length - 1].gap += 220; continue; } parts.push({ t: body + (tail.includes('?') ? '?' : tail.includes('!') ? '!' : /[.\u2026]/.test(tail) ? '.' : ','), q: tail.includes('?'), x: tail.includes('!'), gap: /\.{2,}|\u2026/.test(tail) ? 520 : /[.!?]/.test(tail) ? 340 : 160 }); }
    if (parts.length) parts[parts.length - 1].gap = 0;
    return parts;
  }
  speak(text, { pitch = 1, rate = 1, vol = 1, who = '' } = {}) {
    if (!this.voiceOn || !('speechSynthesis' in window)) return;
    try {
      this.stopSpeech();
      const clean = String(text).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(); if (!clean) return;
      const role = this._role(who);
      let spoken = clean; for (const [re, to] of AudioSys.PRONOUNCE) spoken = spoken.replace(re, to);
      const phrases = this._phrases(spoken); if (!phrases.length) return;
      const voice = this._pickVoice(role);
      // natural voices sound worst at extreme pitch/rate: keep delivery near neutral and let the voice itself carry identity
      const rel = Math.max(0.85, Math.min(1.15, pitch / 0.85)), rrel = Math.max(0.9, Math.min(1.1, rate / 0.9));
      const basePitch = Math.max(0.7, Math.min(1.9, role.pitch * (role.key === 'intercom' ? 1 : rel)));
      const baseRate = Math.max(0.7, Math.min(1.2, role.rate * rrel));
      const volume = Math.min(1, 0.95 * role.vol * vol * this.vol.master * (this.vol.sfx > 0 ? 1 : 0));
      const gen = this._sgen = (this._sgen || 0) + 1; let i = 0; let cur = voice;
      const next = () => { if (gen !== this._sgen || i >= phrases.length) return; const ph = phrases[i++]; play(ph, cur, 0, i === phrases.length); };
      const play = (ph, v, tries, last) => {
        const u = new SpeechSynthesisUtterance(ph.t);
        if (v) { u.voice = v; u.lang = v.lang; }
        u.pitch = Math.max(0.1, Math.min(2, basePitch * (ph.q ? 1.06 : 1) * (ph.x ? 1.04 : 1) * (last ? 0.96 : 1)));
        u.rate = Math.max(0.5, Math.min(2, baseRate * (ph.x ? 1.06 : 1) * (last ? 0.94 : 1)));
        u.volume = volume;
        let done = false, started = false, wd = 0, safe = 0;
        const finish = () => { if (done) return; done = true; clearTimeout(wd); clearTimeout(safe); if (gen === this._sgen) setTimeout(next, ph.gap); };
        // a voice that never starts (e.g. an online voice with no connection) is dropped and the line is retried with a local voice
        const fail = () => {
          if (done) return; done = true; clearTimeout(wd); clearTimeout(safe); if (gen !== this._sgen) return;
          if (v) { this._bad.add(v.voiceURI); this._vcache = null; delete this._assigned[role.key]; }
          try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
          setTimeout(() => { if (gen !== this._sgen) return; if (tries < 2) { cur = tries === 0 ? this._pickVoice(role) : null; play(ph, cur, tries + 1, last); } else setTimeout(next, ph.gap); }, 60);
        };
        u.onstart = () => { started = true; clearTimeout(wd); };
        u.onend = finish;
        u.onerror = (e) => { if (e && (e.error === 'interrupted' || e.error === 'canceled')) finish(); else fail(); };
        if (v && !v.localService) wd = setTimeout(() => { if (!started) fail(); }, 3000);
        safe = setTimeout(() => { if (started || !v || v.localService) finish(); }, 600 + ph.t.length * 160); // never stall the line if an engine forgets to fire onend
        speechSynthesis.speak(u);
      };
      try { speechSynthesis.resume(); } catch (e) { /* ignore */ }
      next();
    } catch (e) { this._speakBasic(text, { pitch, rate, vol }); }
  }
  // The original, simple voice path (unchanged behaviour): kept as the safety net if the richer path ever throws.
  _speakBasic(text, { pitch = 1, rate = 1, vol = 1 } = {}) {
    try {
      const u = new SpeechSynthesisUtterance(String(text).replace(/<[^>]*>/g, '')); u.pitch = pitch; u.rate = rate; u.volume = Math.min(1, vol * this.vol.master * (this.vol.sfx > 0 ? 1 : 0));
      const v = speechSynthesis.getVoices().find((x) => x.localService && /en/i.test(x.lang)); if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  }
  stopSpeech() { this._sgen = (this._sgen || 0) + 1; try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
}
