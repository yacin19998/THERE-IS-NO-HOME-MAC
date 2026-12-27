// DOM user interface: HUD, menus, settings, document reader, terminal, subtitles, fades, title cards.
import { docImage } from './textures.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class UI {
  constructor() {
    this.el = {}; for (const id of ['hud', 'prompt', 'prompt-text', 'hold', 'objective', 'objective-text', 'pickups', 'subtitle', 'loading', 'load-bar', 'load-text', 'load-error', 'mainmenu', 'pause', 'settings', 'reader', 'reader-title', 'reader-img', 'reader-text', 'terminal', 'terminal-text', 'dead', 'clickpause', 'fade', 'titlecard', 'ending', 'hidevig', 'flashfx', 'btn-continue', 'btn-end-menu', 'keypad', 'wiring']) this.el[id] = $(id);
    this.subT = 0; this.objT = 0; this.readerOpen = false; this.terminalBusy = false; this.promptKey = '';
  }
  show(id) { this.el[id].classList.remove('hidden'); }
  hide(id) { this.el[id].classList.add('hidden'); }

  // ---- loading
  loading(p, text) { this.el['load-bar'].style.width = Math.round(p * 100) + '%'; if (text) this.el['load-text'].textContent = text; }
  loadError(msg) { this.el['load-error'].classList.remove('hidden'); this.el['load-error'].innerHTML = msg; this.el['load-text'].textContent = ''; }

  // ---- HUD
  prompt(text, hold = 0, show = true) {
    const k = text ? text + '|' + (hold > 0) : '';
    const p = this.el.prompt;
    if (!text) { if (!p.classList.contains('hidden')) p.classList.add('hidden'); this.el.hold.classList.remove('on'); this.promptKey = ''; return; }
    if (this.promptKey !== k) { this.el['prompt-text'].textContent = text; this.promptKey = k; }
    p.classList.remove('hidden');
    const h = this.el.hold; h.classList.toggle('on', hold > 0); h.firstElementChild.style.width = Math.round(hold * 100) + '%';
  }
  objective(text, silent = false) {
    this.el['objective-text'].textContent = text; const o = this.el.objective; o.classList.add('show'); clearTimeout(this.objT);
    this.objT = setTimeout(() => o.classList.remove('show'), 7000);
  }
  flashObjective() { const o = this.el.objective; o.classList.add('show'); clearTimeout(this.objT); this.objT = setTimeout(() => o.classList.remove('show'), 5000); }
  pickup(text, ms = 3300, cls = '') { const d = document.createElement('div'); d.className = 'pickup' + (cls ? ' ' + cls : ''); d.textContent = text; this.el.pickups.appendChild(d); setTimeout(() => d.remove(), ms); }
  subtitle(text, ms = 3500, who = '') {
    const s = this.el.subtitle; s.innerHTML = (who ? `<b>${who}:</b> ` : '') + text; s.classList.add('show'); clearTimeout(this.subT);
    this.subT = setTimeout(() => s.classList.remove('show'), ms);
  }
  hudVisible(v) { this.el.hud.classList.toggle('hidden', !v); }
  hiding(on) { this.el.hidevig.classList.toggle('on', on); }
  lightning(a) { this.el.flashfx.style.opacity = String(Math.min(0.5, a * 0.35)); }

  // ---- fades / cards
  fade(on, ms = 1000) { const f = this.el.fade; f.style.opacity = ''; f.style.transition = `opacity ${ms}ms`; f.classList.toggle('on', on); return sleep(ms); }
  async titleCard(text, ms = 3600) { const t = this.el.titlecard; t.textContent = text; t.classList.remove('hidden'); void t.offsetWidth; t.classList.add('show'); await sleep(ms); t.classList.remove('show'); await sleep(1600); t.classList.add('hidden'); }

  // ---- reader / terminal
  openReader(title, text, image) {
    this.readerOpen = true; this.el['reader-title'].textContent = title; this.el['reader-text'].textContent = text;
    const c = this.el['reader-img'], ctx = c.getContext('2d');
    if (image) { c.classList.remove('none'); ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(docImage(image), 0, 0); } else c.classList.add('none');
    this.show('reader');
  }
  closeReader() { this.readerOpen = false; this.hide('reader'); }

  async runTerminal(lines, audio, endDelay = 1400) {
    this.terminalBusy = true; this.show('terminal'); const pre = this.el['terminal-text']; pre.textContent = '';
    for (const line of lines) {
      for (const ch of line) { pre.textContent += ch; if (ch !== ' ') audio && audio.terminalKey(); await sleep(14); }
      pre.textContent += '\n'; await sleep(line ? 140 : 60);
    }
    pre.textContent += '\n_'; await sleep(endDelay);
    this.hide('terminal'); this.terminalBusy = false;
  }

  // ---- puzzle modals: keypad + wiring. Both resolve with the player's result; the game decides what it means.
  openKeypad(onSubmit, onClose) {
    this.show('keypad'); this.kpOpen = true; let code = ''; const disp = $('kp-display'), grid = $('kp-grid'); this.kpLocked = false;
    const render = () => { disp.className = ''; disp.textContent = (code + '- - - -'.replace(/ /g, '').slice(code.length)).split('').join(' '); };
    const press = (k) => {
      if (this.kpLocked) return;
      if (k === 'C' || k === 'Backspace') { code = code.slice(0, -1); render(); return; }
      if (k === 'OK' || k === 'Enter') { if (code.length < 4) return; this.kpLocked = true; const r = onSubmit(code); disp.className = r ? 'ok' : 'bad'; if (!r) setTimeout(() => { code = ''; this.kpLocked = false; render(); }, 800); return; }
      if (/^[0-9]$/.test(k) && code.length < 4) { code += k; render(); this.kpClick && this.kpClick(); }
    };
    grid.innerHTML = ''; for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK']) { const b = document.createElement('button'); b.type = 'button'; b.textContent = k; b.dataset.k = k; b.onclick = () => press(k); grid.appendChild(b); }
    { const b = document.createElement('button'); b.type = 'button'; b.className = 'kp-back'; b.textContent = 'STEP BACK'; b.onclick = () => { if (disp.className === 'ok') return; this.closeKeypad(); onClose && onClose(); }; grid.appendChild(b); }   // exit button: same path as Esc, never edits or submits the code
    this.kpKey = (e) => { if (e.code === 'Escape' || e.code === 'KeyE') { this.closeKeypad(); onClose && onClose(); e.preventDefault(); return; } if (e.code.startsWith('Digit') || e.code.startsWith('Numpad') && /\d$/.test(e.code)) press(e.code.slice(-1)); else if (e.code === 'Enter' || e.code === 'NumpadEnter') press('Enter'); else if (e.code === 'Backspace') press('Backspace'); e.stopPropagation(); };
    addEventListener('keydown', this.kpKey, true); render();
    this.kpPress = press;
  }
  closeKeypad() { if (!this.kpOpen) return; this.kpOpen = false; this.hide('keypad'); removeEventListener('keydown', this.kpKey, true); }

  openWiring(colors, onTest, onClose) {
    this.show('wiring'); this.wrOpen = true; const wires = $('wr-wires'), terms = $('wr-terms'), msg = $('wr-msg'); let sel = null; const map = {};
    const say = (t, c = '') => { msg.textContent = t; msg.className = 'small ' + c; };
    const hex = { red: '#c0392b', blue: '#2a6fd0', yellow: '#d9b520', green: '#2fa04a' };
    const draw = () => {
      wires.innerHTML = ''; terms.innerHTML = '';
      for (const c of colors) { const b = document.createElement('button'); b.type = 'button'; b.className = 'wr-wire' + (sel === c ? ' sel' : '') + (Object.values(map).includes(c) ? ' used' : ''); b.style.background = hex[c]; b.style.color = c === 'yellow' ? '#111' : '#fff'; b.textContent = c.toUpperCase(); b.dataset.wire = c; b.onclick = () => { sel = c; draw(); }; wires.appendChild(b); }
      for (let t = 1; t <= 4; t++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'wr-term'; b.dataset.term = t; b.innerHTML = 'TERMINAL ' + t + '<b style="background:' + (map[t] ? hex[map[t]] : '#111') + '"></b>'; b.onclick = () => { if (!sel) { say('Pick a wire first.', 'bad'); return; } for (const k of Object.keys(map)) if (map[k] === sel) delete map[k]; map[t] = sel; sel = null; draw(); }; terms.appendChild(b); }
    };
    $('wr-clear').onclick = () => { for (const k of Object.keys(map)) delete map[k]; sel = null; say('Cleared.'); draw(); };
    $('wr-close').onclick = () => { this.closeWiring(); onClose && onClose(); };
    $('wr-test').onclick = () => {
      if (Object.keys(map).length < 4) { say('All four wires must be connected.', 'bad'); return; }
      const inv = {}; for (const t of Object.keys(map)) inv[map[t]] = +t;
      const r = onTest(inv);
      if (r) say('Circuit closed. Relay armed.', 'ok'); else { say('SHORT CIRCUIT! The board sparks. Reconnect the wires.', 'bad'); for (const k of Object.keys(map)) delete map[k]; sel = null; draw(); }
    };
    this.wrKey = (e) => { if (e.code === 'Escape' || e.code === 'KeyE') { this.closeWiring(); onClose && onClose(); e.preventDefault(); e.stopPropagation(); } };
    addEventListener('keydown', this.wrKey, true); draw(); say('Pick a wire, then the terminal it belongs to.');
    this.wrMap = map; this.wrSelect = (c) => { sel = c; draw(); };
  }
  closeWiring() { if (!this.wrOpen) return; this.wrOpen = false; this.hide('wiring'); removeEventListener('keydown', this.wrKey, true); }

  // ---- settings panel
  bindSettings(settings, onChange) {
    const map = [['s-sens', 'v-sens', 'sensitivity', (v) => v.toFixed(2)], ['s-master', 'v-master', 'master', (v) => Math.round(v * 100) + '%'], ['s-sfx', 'v-sfx', 'sfx', (v) => Math.round(v * 100) + '%'], ['s-bright', 'v-bright', 'brightness', (v) => v.toFixed(2)]];
    for (const [id, vid, key, fmt] of map) {
      const el = $(id), out = $(vid); el.value = settings[key]; out.textContent = fmt(+el.value);
      el.addEventListener('input', () => { settings[key] = +el.value; out.textContent = fmt(+el.value); onChange(key); });
    }
    for (const [id, key] of [['s-res', 'resScale'], ['s-quality', 'quality'], ['s-shadows', 'shadows']]) {
      const el = $(id); el.value = String(settings[key]);
      el.addEventListener('change', () => { settings[key] = key === 'resScale' ? +el.value : el.value; onChange(key); });
    }
    const v = $('s-voice'); v.checked = !!settings.voice; v.addEventListener('change', () => { settings.voice = v.checked; onChange('voice'); });
    $('s-full').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); });
  }
}
export { sleep };
