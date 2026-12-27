// First-person controller: acceleration, collision, gravity, jump, crouch, run, head bob, flashlight, noise.
import * as THREE from 'three';

const STAND_H = 1.75, CROUCH_H = 1.0, RADIUS = 0.32;

export class Player {
  constructor(camera, world, audio) {
    this.cam = camera; this.w = world; this.audio = audio;
    this.pos = { x: 0, z: 46 }; this.y = 0; this.vy = 0; this.vx = 0; this.vz = 0;
    this.yaw = 0; this.pitch = 0; this.crouch = 0; this.onGround = true; this.lastGround = 0;
    this.sens = 1; this.bob = 0; this.stepAcc = 0; this.noise = 0; this.moving = false; this.running = false;
    this.locked = false;       // input locked (cutscenes, reading, hiding)
    this.hidden = false; this.dead = false; this.speedNow = 0; this.canCrouchUp = true;
    this.hideRef = null; this.shake = 0; this.landDip = 0; this.capDrop = 0; this.capRoll = 0;
    this.flashlightOn = false; this.flash = this.makeFlashlight();
    camera.rotation.order = 'YXZ';
  }

  makeFlashlight() {
    const s = new THREE.SpotLight(0xfff1d6, 55, 32, 0.46, 0.55, 1.6);
    s.position.set(0.12, -0.1, 0.1); s.visible = false;
    const t = new THREE.Object3D(); t.position.set(0, 0, -6); this.cam.add(t); s.target = t;
    this.cam.add(s); return s;
  }
  setShadowQuality(size) {
    this.flash.castShadow = size > 0;
    if (size > 0) { this.flash.shadow.mapSize.set(size, size); this.flash.shadow.camera.near = 0.3; this.flash.shadow.camera.far = 28; this.flash.shadow.bias = -0.0008; this.flash.shadow.radius = 3; if (this.flash.shadow.map) { this.flash.shadow.map.dispose(); this.flash.shadow.map = null; } }
  }
  toggleFlashlight(force) {
    this.flashlightOn = force === undefined ? !this.flashlightOn : force; this.flash.visible = this.flashlightOn;
    this.audio && this.audio.click(this.flashlightOn);
  }

  forward() { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; }
  height() { return STAND_H + (CROUCH_H - STAND_H) * this.crouch; }
  eyeY() { return this.y + this.height() - 0.12; }
  teleport(x, z, yaw = this.yaw, y = null) {
    this.pos.x = x; this.pos.z = z; this.yaw = yaw; this.pitch = 0; this.vx = this.vz = this.vy = 0;
    this.y = y === null ? 0 : y; this.lastGround = this.y; this.dead = false;
  }
  groundSurface() {
    if (this.y > 4) return 'grate';
    const z = this.w.zone; return z === 'ext' ? 'ground' : z === 'rec' ? 'tile' : (z === 'cor' || z === 'elev') ? 'metal' : 'concrete';
  }

  look(dx, dy) {
    const k = 0.0021 * this.sens;
    this.yaw -= dx * k; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * k));
    if (this.yaw > Math.PI * 2 || this.yaw < -Math.PI * 2) this.yaw %= Math.PI * 2;
  }

  update(dt, ctl, extra = {}) {
    const col = this.w.col;
    if (!this.locked && !this.dead) {
      const [dx, dy] = ctl.consumeMouse(); this.look(dx, dy);
      // crouch (CTRL or C): can only stand up when there is room above
      const wantCrouch = ctl.down('ControlLeft', 'ControlRight', 'KeyC');
      const tgt = wantCrouch ? 1 : 0;
      if (tgt < this.crouch && !this.roomToStand()) { /* stay crouched under low obstacles */ }
      else this.crouch += Math.sign(tgt - this.crouch) * Math.min(Math.abs(tgt - this.crouch), dt * 7);
      let fx = 0, fz = 0;
      if (ctl.down('KeyW', 'ArrowUp')) fz += 1; if (ctl.down('KeyS', 'ArrowDown')) fz -= 1;
      if (ctl.down('KeyD', 'ArrowRight')) fx += 1; if (ctl.down('KeyA', 'ArrowLeft')) fx -= 1;
      const len = Math.hypot(fx, fz) || 1; fx /= len; fz /= len;
      this.running = ctl.down('ShiftLeft', 'ShiftRight') && this.crouch < 0.3 && fz > 0 && !extra.noRun;
      const maxS = this.crouch > 0.5 ? 1.7 : this.running ? 5.3 : 2.9;
      const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
      const wx = -sinY * fz + cosY * fx, wz = -cosY * fz - sinY * fx;
      const has = fx !== 0 || fz !== 0;
      const accel = has ? (this.onGround ? 16 : 3) : (this.onGround ? 14 : 0.5);
      const tx = has ? wx * maxS : 0, tz = has ? wz * maxS : 0;
      const k = Math.min(1, accel * dt);
      this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
      if (ctl.hit('Space') && this.onGround && this.crouch < 0.3) { this.vy = 4.3; this.onGround = false; }
    } else { this.vx *= 0.8; this.vz *= 0.8; }

    // integrate with per-axis collision
    const h = this.height(), feet = this.y;
    // sub-stepped so that no single step is longer than 0.1 m: a long frame can never carry the player through a thin wall
    const sub = Math.max(1, Math.ceil(Math.max(Math.abs(this.vx), Math.abs(this.vz)) * dt / 0.1)), sdt = dt / sub;
    for (let i = 0; i < sub; i++) {
      const ref = this.onGround ? feet : Math.min(feet, this.lastGround);
      this.pos.x += this.vx * sdt; col.resolve(this.pos, RADIUS, feet, feet + h, null, ref);
      this.pos.z += this.vz * sdt; col.resolve(this.pos, RADIUS, feet, feet + h, null, ref);
    }
    // vertical
    this.vy -= 14 * dt; this.y += this.vy * dt;
    const g = col.groundAt(this.pos.x, this.pos.z, this.y, this.onGround ? 0.36 : 0.08 + Math.max(0, -this.vy) * dt);
    if (this.y <= g + 0.001) {
      if (!this.onGround && this.vy < -3) { this.landDip = Math.min(0.12, -this.vy * 0.015); this.audio && this.audio.footstep(this.groundSurface(), 1.3); this.noise = Math.max(this.noise, 0.8); }
      // smooth step-up
      this.y += Math.min(g - this.y, 9 * dt) ; if (g - this.y > 0.001) { /* still stepping */ } else this.y = g;
      this.vy = 0; this.onGround = true; this.lastGround = this.y;
    } else this.onGround = false;
    // ceiling above head (low pipes): hit when jumping
    const ceilY = this.ceilingAt(); if (this.y + h > ceilY && this.vy > 0) { this.vy = 0; this.y = ceilY - h; }
    if (this.y < -5) this.y = 0;

    this.speedNow = Math.hypot(this.vx, this.vz); this.moving = this.speedNow > 0.4 && this.onGround;
    // noise level used by the AI: running loud, walking quiet, crouching nearly silent
    const targetNoise = !this.moving ? 0 : this.running ? 1 : this.crouch > 0.5 ? 0.15 : 0.5;
    this.noise += (targetNoise - this.noise) * Math.min(1, dt * (targetNoise > this.noise ? 20 : 3));
    // footsteps
    if (this.moving) {
      this.stepAcc += this.speedNow * dt; const stride = this.running ? 2.1 : this.crouch > 0.5 ? 1.2 : 1.55;
      if (this.stepAcc > stride) { this.stepAcc = 0; this.audio && this.audio.footstep(this.groundSurface(), this.running ? 1.1 : this.crouch > 0.5 ? 0.4 : 0.7); }
      this.bob += dt * this.speedNow * 2.2;
    } else this.bob += dt * 1.2;
    this.landDip *= Math.max(0, 1 - dt * 7);
    this.applyCamera(dt);
  }

  roomToStand() {
    const c = this.w.col, p = this.pos;
    for (const b of c.boxes) {
      if (!b.enabled || b.miny < this.y + CROUCH_H + 0.05 || b.miny > this.y + STAND_H + 0.05) continue;
      if (p.x > b.minx - RADIUS && p.x < b.maxx + RADIUS && p.z > b.minz - RADIUS && p.z < b.maxz + RADIUS) return false;
    }
    return true;
  }
  ceilingAt() {
    let m = 99; const p = this.pos;
    for (const b of this.w.col.boxes) { if (!b.enabled || b.miny < this.y + 0.9) continue; if (p.x > b.minx - RADIUS && p.x < b.maxx + RADIUS && p.z > b.minz - RADIUS && p.z < b.maxz + RADIUS && b.miny < m) m = b.miny; }
    return m;
  }

  applyCamera(dt) {
    const sway = this.moving ? 1 : 0.12, bobY = Math.sin(this.bob) * 0.022 * sway * (this.running ? 1.4 : 1), bobX = Math.cos(this.bob * 0.5) * 0.012 * sway;
    this.cam.position.set(this.pos.x, this.eyeY() + bobY - this.landDip - this.capDrop, this.pos.z);
    this.cam.rotation.set(this.pitch, this.yaw, Math.cos(this.bob * 0.5) * 0.004 * sway + bobX * 0.1 + this.capRoll);
    if (this.shake > 0) { this.cam.position.x += (Math.random() - 0.5) * this.shake * 0.06; this.cam.position.y += (Math.random() - 0.5) * this.shake * 0.06; this.cam.rotation.z += (Math.random() - 0.5) * this.shake * 0.02; this.shake = Math.max(0, this.shake - dt * 1.2); }
  }
}
