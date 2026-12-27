// Keyboard + mouse input with Pointer Lock. Mouse deltas are consumed once per frame, so the camera stops the
// instant the mouse stops. ESC (handled by the browser) releases the pointer and fires onUnlock (pause).
export class Controls {
  constructor(canvas) {
    this.canvas = canvas; this.keys = new Set(); this.dx = 0; this.dy = 0; this.locked = false;
    this.pressed = new Set();     // keys pressed this frame
    this.onUnlock = null; this.onLockFail = null; this.enabled = true;
    this.touch = !!window.__isTouch;   // touch devices have no pointer lock: "locked" is simulated (see lock/unlock) and the touch layer (touch.js) feeds keys / look deltas
    const prevent = new Set(['Space', 'ControlLeft', 'ControlRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);
    addEventListener('keydown', (e) => {
      if (prevent.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', (e) => {
      if (!this.locked || this.touch) return;
      // ignore the occasional huge spike some browsers emit when the lock engages
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.dx += e.movementX; this.dy += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === canvas;
      this.dx = this.dy = 0;
      if (was && !this.locked && this.onUnlock) this.onUnlock();
    });
    document.addEventListener('pointerlockerror', () => { if (this.onLockFail) this.onLockFail(); });
  }
  lock() {
    if (this.touch) { this.locked = true; this.dx = this.dy = 0; return; }
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => this.onLockFail && this.onLockFail()); } catch (e) { /* ignore */ }
  }
  unlock() {
    if (this.touch) { if (this.locked) { this.locked = false; this.dx = this.dy = 0; setTimeout(() => { if (this.onUnlock) this.onUnlock(); }, 0); } return; }   // same asynchronous "pointer released" behaviour as the real pointer lock
    if (document.pointerLockElement) document.exitPointerLock();
  }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }
  consumeMouse() { const r = [this.dx, this.dy]; this.dx = this.dy = 0; return r; }
  endFrame() { this.pressed.clear(); }
}
