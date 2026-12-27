// Touch controls for phones / tablets. Only created when the page detects a touch device (see index.html: window.__isTouch).
// It does not change any game rule: it just feeds the same inputs the keyboard and mouse feed (ctl.keys / ctl.pressed / ctl.dx / ctl.dy),
// so every action (move, run, look, interact / hold-interact, jump, crouch, flashlight, pause) behaves exactly like on PC.
//   left side  : floating move stick (push to the outer ring to run)
//   right side : drag anywhere to look around
//   buttons    : USE (hold for timed actions), JUMP, CROUCH (toggle), FLASHLIGHT, PAUSE
export class TouchControls {
  constructor(game) {
    this.g = game; this.ctl = game.ctl; this.ui = game.ui;
    this.R = 56; this.stick = null; this.look = null; this.crouchOn = false; this.shown = false; this.held = new Set();
    this.build(); this.patchText(); this.guards(); this.orientation();
    setInterval(() => this.sync(), 100);
  }

  // ------------------------------------------------------------------ DOM
  build() {
    const el = (tag, id, cls, html) => { const e = document.createElement(tag); if (id) { e.id = id; e.classList.add(id); } if (cls) cls.split(' ').forEach((c) => e.classList.add(c)); if (html) e.innerHTML = html; return e; };
    const root = this.root = el('div', 'touch-ui', 'hidden');
    this.zoneMove = el('div', 't-move'); this.zoneLook = el('div', 't-look');
    this.base = el('div', 't-base', 'hidden', '<i></i>'); this.knob = this.base.firstElementChild;
    this.hint = el('div', 't-stickhint');
    this.bUse = el('button', 't-use', 't-btn', '<span>USE</span>'); this.bJump = el('button', 't-jump', 't-btn', '<span>JUMP</span>');
    this.bCrouch = el('button', 't-crouch', 't-btn', '<span>CROUCH</span>'); this.bLight = el('button', 't-light', 't-btn', '<span>LIGHT</span>');
    this.bPause = el('button', 't-pause', 't-btn small', '<span>II</span>');
    root.append(this.zoneMove, this.zoneLook, this.hint, this.base, this.bUse, this.bJump, this.bCrouch, this.bLight, this.bPause);
    document.body.appendChild(root);
    this.skip = el('button', 't-skip', 'hidden', 'SKIP &#9656;'); document.body.appendChild(this.skip);
    this.rotate = el('div', 't-rotate', 'hidden', '<div><b>&#8635;</b><p>Please rotate your phone to landscape</p></div>'); document.body.appendChild(this.rotate);

    this.bindStick(this.zoneMove); this.bindLook(this.zoneLook);
    this.bindKey(this.bUse, 'KeyE'); this.bindKey(this.bJump, 'Space'); this.bindKey(this.bLight, 'KeyF');
    this.bindToggle(this.bCrouch);
    this.tap(this.bPause, () => { const m = this.g.mode; if (m === 'play' || m === 'cutscene') this.ctl.unlock(); });
    this.tap(this.skip, () => { this.g.skipIntro = true; });
  }

  tap(btn, fn) { btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.classList.add('on'); }); btn.addEventListener('pointerup', (e) => { e.preventDefault(); btn.classList.remove('on'); fn(); }); ['pointercancel', 'pointerleave'].forEach((n) => btn.addEventListener(n, () => btn.classList.remove('on'))); }

  press(code) { const c = this.ctl; if (!c.keys.has(code)) c.pressed.add(code); c.keys.add(code); this.held.add(code); }
  release(code) { this.ctl.keys.delete(code); this.held.delete(code); }
  releaseAll() { for (const k of [...this.held]) this.release(k); this.endStick(); this.look = null; for (const b of [this.bUse, this.bJump, this.bLight]) b.classList.remove('on'); }

  bindKey(btn, code) {
    const up = (e) => { if (e.pointerId !== btn._pid) return; btn._pid = null; btn.classList.remove('on'); this.release(code); };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (btn._pid != null) return; btn._pid = e.pointerId; try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } btn.classList.add('on'); this.press(code); });
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
  }
  bindToggle(btn) {   // crouch is a toggle: easier than holding a button while also moving and looking
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.setCrouch(!this.crouchOn); });
  }
  setCrouch(on) { this.crouchOn = on; this.bCrouch.classList.toggle('on', on); if (on) this.ctl.keys.add('KeyC'); else this.ctl.keys.delete('KeyC'); }

  // ------------------------------------------------------------------ move stick (floating)
  bindStick(zone) {
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (this.stick) return;
      try { zone.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.R = Math.max(44, Math.min(innerWidth, innerHeight) * 0.13);
      this.base.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;width:${this.R * 2}px;height:${this.R * 2}px`;
      this.base.classList.remove('hidden'); this.hint.classList.add('hidden'); this.setKnob(0, 0);
    });
    zone.addEventListener('pointermove', (e) => {
      const s = this.stick; if (!s || e.pointerId !== s.id) return; e.preventDefault();
      let dx = e.clientX - s.x, dy = e.clientY - s.y; const d = Math.hypot(dx, dy), R = this.R;
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      this.setKnob(dx, dy); this.applyStick(dx / R, dy / R, Math.min(1, d / R));
    });
    const up = (e) => { if (this.stick && e.pointerId === this.stick.id) this.endStick(); };
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up); zone.addEventListener('lostpointercapture', up);
  }
  setKnob(x, y) { this.knob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`; }
  applyStick(x, y, mag) {
    const dz = 0.22, set = (code, on) => { if (on) this.ctl.keys.add(code); else this.ctl.keys.delete(code); };
    const active = mag > dz;
    set('KeyW', active && y < -0.38); set('KeyS', active && y > 0.38); set('KeyD', active && x > 0.38); set('KeyA', active && x < -0.38);
    const run = active && mag > 0.88 && y < -0.38;   // outer ring, pushed forwards = run (same as holding SHIFT + W)
    set('ShiftLeft', run); this.base.classList.toggle('run', run);
  }
  endStick() {
    if (!this.stick) return; this.stick = null;
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) this.ctl.keys.delete(k);
    this.base.classList.add('hidden'); this.base.classList.remove('run'); if (this.shown) this.hint.classList.remove('hidden');
  }

  // ------------------------------------------------------------------ look (drag on the right side)
  bindLook(zone) {
    const K = 1.7;   // touch drag -> look: the "sensitivity" setting still scales it
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (this.look) return;
      try { zone.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    zone.addEventListener('pointermove', (e) => {
      const l = this.look; if (!l || e.pointerId !== l.id) return; e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null, list = evs && evs.length ? evs : [e];
      for (const ev of list) { this.ctl.dx += (ev.clientX - l.x) * K; this.ctl.dy += (ev.clientY - l.y) * K; l.x = ev.clientX; l.y = ev.clientY; }
    });
    const up = (e) => { if (this.look && e.pointerId === this.look.id) this.look = null; };
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up); zone.addEventListener('lostpointercapture', up);
  }

  // ------------------------------------------------------------------ visibility / state sync
  sync() {
    const g = this.g, ui = this.ui, m = g.mode;
    const hudOn = !ui.el.hud.classList.contains('hidden');
    const playing = (m === 'play' || m === 'cutscene') && hudOn && !g.modal && !ui.readerOpen && !ui.terminalBusy && !ui.kpOpen && !ui.wrOpen && !window.__introActive;
    if (playing !== this.shown) {
      this.shown = playing; this.root.classList.toggle('hidden', !playing);
      if (!playing) { this.releaseAll(); this.base.classList.add('hidden'); } else this.hint.classList.remove('hidden');
    }
    this.skip.classList.toggle('hidden', !(m === 'intro' && !window.__introActive));
    if (!playing) return;
    const p = g.player, ready = !!(g.inter && g.inter.target) || p.hidden;
    this.bUse.classList.toggle('ready', ready);
    if (this.crouchOn) this.ctl.keys.add('KeyC');   // a window blur clears the key set: keep the crouch toggle
  }

  // ------------------------------------------------------------------ wording (touch only): replace keyboard hints with touch hints
  patchText() {
    const g = this.g, ui = this.ui, $ = (id) => document.getElementById(id);
    const tx = (s) => (typeof s !== 'string' ? s : s
      .replace(/Press <b>F<\/b> (?:to turn on your flashlight|for your flashlight)\./g, 'Tap the <b>LIGHT</b> button for your flashlight.')
      .replace(/Press F to turn on your flashlight\./g, 'Tap LIGHT to turn on your flashlight.')
      .replace(/\(CTRL or C\)/g, '(tap CROUCH)'));
    const sub = ui.subtitle.bind(ui), pk = ui.pickup.bind(ui), say = g.say.bind(g);
    ui.subtitle = (t, ...a) => sub(tx(t), ...a); ui.pickup = (t, ...a) => pk(tx(t), ...a); g.say = (t, ...a) => say(tx(t), ...a);
    const key = document.querySelector('#prompt .key'); if (key) key.textContent = 'USE';
    const small = document.querySelector('#mainmenu .menu-box .small'); if (small) small.innerHTML = 'Left thumb move (push far to run) &middot; Drag right side to look &middot; USE interact &middot; JUMP &middot; CROUCH &middot; LIGHT flashlight &middot; II pause';
    const rd = document.querySelector('#reader .paper .small'); if (rd) rd.textContent = 'Tap to close';
    const kp = document.querySelector('#keypad .small'); if (kp) kp.innerHTML = 'Tap the keys &middot; OK to confirm &middot; STEP BACK to leave';
    const cp = document.querySelector('#clickpause p'); if (cp) cp.textContent = 'Tap to continue';
    const sens = $('s-sens'); if (sens && sens.parentElement && sens.parentElement.firstChild && sens.parentElement.firstChild.nodeType === 3) sens.parentElement.firstChild.textContent = 'Look sensitivity ';
    const full = $('s-full'); if (full && !(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) full.parentElement.classList.add('hidden');
    const q = $('btn-quit'); if (q) q.classList.add('hidden');   // a phone browser tab cannot be closed by the page
  }

  // ------------------------------------------------------------------ no page scroll / zoom / browser gestures
  guards() {
    const stop = (e) => e.preventDefault();
    for (const n of ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'dragstart']) document.addEventListener(n, stop);
    document.addEventListener('touchmove', (e) => { if (!(e.target.closest && e.target.closest('.paper, .menu-box.wide'))) e.preventDefault(); }, { passive: false });
    document.addEventListener('touchstart', (e) => { if (e.touches.length > 1 && !(e.target.closest && e.target.closest('.paper, .menu-box.wide'))) e.preventDefault(); }, { passive: false });
    let last = 0; document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - last < 320 && !(e.target.closest && e.target.closest('button, input, select, label'))) e.preventDefault(); last = n; }, { passive: false });   // blocks double-tap zoom
    document.addEventListener('fullscreenchange', () => { try { if (document.fullscreenElement && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* ignore */ } });
  }

  // ------------------------------------------------------------------ portrait: ask to rotate, and pause a running game
  orientation() {
    const mq = matchMedia('(orientation: portrait)');
    const apply = () => {
      const portrait = mq.matches && innerHeight > innerWidth; this.rotate.classList.toggle('hidden', !portrait);
      if (portrait) { this.releaseAll(); const m = this.g.mode; if ((m === 'play' || m === 'cutscene') && !this.g.modal) this.ctl.unlock(); }
    };
    (mq.addEventListener ? mq.addEventListener('change', apply) : mq.addListener(apply)); addEventListener('resize', apply); apply();
  }
}
