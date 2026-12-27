// Mr. Grin AI: 8-state machine (idle, patrol, suspicious, investigate, observe, chase, search, return).
// Senses: raycast line of sight inside a vision cone, proximity, and noise. Movement follows A* paths on the
// waypoint graph (world.nav), with steering + collision so he cannot walk through geometry. No teleporting.
import { OBJECTIVES } from './config.js';

export const S = { IDLE: 'idle', PATROL: 'patrol', SUSPICIOUS: 'suspicious', INVESTIGATE: 'investigate', OBSERVE: 'observe', CHASE: 'chase', SEARCH: 'search', RETURN: 'return' };
const VIS_SKIP = ['nomonster', 'glass', 'rail'];
const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const GRAB_LOCKERS = ['locker_hall', 'locker_e'];
export class MonsterAI {
  constructor(world, grin, audio) {
    this.w = world; this.grin = grin; this.audio = audio;
    this.pos = { x: 0, z: 0 }; this.yaw = 0;
    this.state = S.IDLE; this.timer = 0; this.alert = 0;
    this.active = false; this.frozen = false;
    this.path = []; this.pathGoal = null; this.repathT = 0;
    this.lastKnown = null; this.stimulus = null; this.hasLOS = false; this.dist = 99;
    this.patrolIdx = 0; this.searchPts = []; this.stuckT = 0; this.stuckPos = { x: 0, z: 0 };
    this.speed = 0; this.targetSpeed = 0; this.breathT = 2; this.growlT = 6; this.doorWait = 0;
    this.lean = 0; this.bank = 0; this.chaseT = 0; this.chaseRamp = 1; this.prevYaw = 0;
    this.onCatch = null; this.onState = null; this.speedMul = 1; this.canCatch = true; this.huntForever = false; this.hunt = false;   // hunt: gallery chase after taking R-2 - lockers are the only safe place
    this.attackT = 0; this.catching = false; this.yOff = 0; this.manualSpeed = 0; this.hideT = 0; this.lockerGrab = 0;
    grin.onStep = (spd) => { if (this.audio && this.visibleToAudio()) this.audio.monsterStep(this.pos.x, this.pos.z, spd > 3); };
  }

  visibleToAudio() { return this.active; }

  // swap the visual model (e.g. a loaded GLB) without touching any AI state
  setModel(grin) { const old = this.grin; grin.onStep = old.onStep; grin.alert = old.alert; grin.root.visible = old.root.visible; old.root.visible = false; this.grin = grin; this.syncModel(); }

  spawn(x, z, yaw = 0, state = S.IDLE) {
    this.pos.x = x; this.pos.z = z; this.yaw = yaw; this.active = true; this.frozen = false; this.catching = false;
    this.path = []; this.pathGoal = null; this.alert = 0; this.lastKnown = null; this.stimulus = null; this.hideT = 0; this.lockerGrab = 0; this.chaseLostT = 0; this.lean = 0; this.bank = 0; this.chaseRamp = 1; this.prevYaw = yaw;
    if (this.grin.reset) this.grin.reset();
    this.grin.root.visible = true; this.syncModel();
    this.setState(state);
  }
  despawn() { this.hunt = false; this.lean = 0; this.bank = 0; this.active = false; this.grin.root.visible = false; if (this.grin.reset) this.grin.reset(); }

  setState(s, arg) {
    if (this.state === s && !arg) return;
    const prev = this.state; this.state = s; this.timer = 0; this.path = []; this.pathGoal = null;
    if (s === S.IDLE) this.timer = 2 + Math.random() * 3;
    if (s === S.SUSPICIOUS) { this.timer = 1.4; this.grin.playOnce('react', 1.2); this.audio && this.audio.monsterSound('hum', this.pos.x, this.pos.z); }
    if (s === S.OBSERVE) this.timer = 3 + Math.random() * 2;
    if (s === S.SEARCH) { this.timer = this.hunt ? 1e6 : 15; this.searchPts = []; this.searchLeg = 0; }
    if (s === S.CHASE) { this.chaseT = 0; this.audio && this.audio.monsterSound('roar', this.pos.x, this.pos.z); this.grin.playOnce('react', 0.9); }
    if (this.onState) this.onState(s, prev);
  }

  // ----- helpers
  eye() { return { x: this.pos.x, y: 2.25, z: this.pos.z }; }
  syncModel() { const g = this.grin.root; g.position.set(this.pos.x, this.yOff || 0, this.pos.z); g.rotation.y = this.yaw; g.rotation.x = this.lean || 0; g.rotation.z = this.bank || 0;
    if (this.lean) { const H = 1.3, L = this.lean; g.position.x -= Math.sin(this.yaw) * H * Math.sin(L); g.position.z -= Math.cos(this.yaw) * H * Math.sin(L); g.position.y += H * (1 - Math.cos(L)); }   // lean from the hips, not the feet
  }

  canSee(player, range) {
    if (player.hidden) return false;
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    this.dist = d;
    if (d > range) return false;
    // cone: facing = +Z rotated by yaw -> (sin yaw, cos yaw)
    const dot = (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / (d || 1);
    if (dot < 0.5 && d > 2.2) return false;       // ~120 degree cone; very close = peripheral awareness
    const e = this.eye(), py = player.eyeY();
    return !this.w.col.blocked(e.x, e.y, e.z, player.pos.x, py, player.pos.z, VIS_SKIP);
  }

  // Physical reach: true only when nothing solid (wall, closed door, glass, machine) is between the monster's body and the
  // player. Used for catching. Walls never kill; they only stop the monster from reaching the player.
  reachClear(player) {
    const px = player.pos.x, pz = player.pos.z;
    for (const h of [0.7, 1.3]) if (this.w.col.blocked(this.pos.x, h, this.pos.z, px, h, pz, ['nomonster'])) return false;
    return true;
  }

  hearNoise(x, z, loudness) {
    if (!this.active || this.frozen || this.state === S.CHASE) return;
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    const blocked = this.w.col.blocked(this.pos.x, 1.4, this.pos.z, x, 1.4, z, VIS_SKIP);
    const reach = loudness * (blocked ? 0.55 : 1);
    if (d > reach) return;
    this.stimulus = { x, z };
    if (this.state === S.IDLE || this.state === S.PATROL || this.state === S.RETURN || this.state === S.OBSERVE) this.setState(S.SUSPICIOUS);
    else if (this.state === S.INVESTIGATE || this.state === S.SEARCH) { this.goto(x, z); }
  }

  // ----- navigation
  nodeVisible(x, z) { return (n) => this.w.col.walkClear(x, z, n.x, n.z, 0.4); }

  goto(x, z) {
    this.pathGoal = { x, z }; this.repathT = 0.5;
    if (this.w.col.walkClear(this.pos.x, this.pos.z, x, z, 0.42)) { this.path = [{ x, z }]; return true; }
    const nav = this.w.nav, doorOK = (d) => d === 'sec1' ? true : this.w.doorOpen(d);
    const a = nav.nearest(this.pos.x, this.pos.z, this.nodeVisible(this.pos.x, this.pos.z), 14);
    const b = nav.nearest(x, z, this.nodeVisible(x, z), 14);
    const ids = nav.path(a, b, doorOK);
    if (!ids) { this.path = []; return false; }
    this.path = ids.map((i) => ({ x: nav.nodes[i].x, z: nav.nodes[i].z, id: i }));
    // drop the first node when it is behind us and the second is already reachable
    if (this.path.length > 1 && this.w.col.walkClear(this.pos.x, this.pos.z, this.path[1].x, this.path[1].z, 0.42)) this.path.shift();
    // never walk back to a node that lies behind us: skip leading nodes we are already past (closer to the next node than they are)
    while (this.path.length > 1) {
      const n0 = this.path[0], n1 = this.path[1];
      if (Math.hypot(this.pos.x - n1.x, this.pos.z - n1.z) < Math.hypot(n0.x - n1.x, n0.z - n1.z) - 0.3 && Math.hypot(this.pos.x - n0.x, this.pos.z - n0.z) > 0.8) this.path.shift(); else break;
    }
    this.path.push({ x, z });
    return true;
  }

  // Moves along the path. Returns true when the path is finished.
  follow(dt, speed) {
    this.targetSpeed = speed;
    if (!this.path.length) { this.targetSpeed = 0; return true; }
    const p = this.path[0];
    let dx = p.x - this.pos.x, dz = p.z - this.pos.z; const d = Math.hypot(dx, dz);
    if (d < 0.55 && this.path.length > 1) { this.path.shift(); return false; }
    if (d < 0.3) { this.path.shift(); return this.path.length === 0; }
    // batterable doors (lockdown shutter, emergency door): a closed one in front of him is hammered; sealed ones make him give up
    const bd = this.w.batter;
    if (bd) for (const id in bd) {
      const b = bd[id];
      if (this.w.doorOpen(id) || Math.hypot(this.pos.x - b.x, this.pos.z - b.z) > b.r) continue;
      this.targetSpeed = 0; this.speed *= 0.8; this.doorWait2 = (this.doorWait2 || 0) + dt;
      this.turnToward(Math.atan2(b.x - this.pos.x, b.z - this.pos.z), dt, 5);
      if (this.doorWait2 > 1.2 && this.doorWait2 - dt <= 1.2) { this.audio && this.audio.bang(b.x, b.z); this.grin.playOnce('attack', 1.0); }
      if (this.doorWait2 > 3.0) {
        this.doorWait2 = 0;
        if (b.sealed()) { this.alert = 0; this.lastKnown = null; this.stimulus = null; this.setState(S.RETURN); }
        else { this.w.setDoor(id, true); this.audio && this.audio.doorSound('shutter', b.x, b.z); }
      }
      return false;
    }
    this.doorWait2 = 0;
    // doors: a closed security shutter on the way makes him batter it open instead of walking through it
    const sec = this.w.doors.sec1;
    if (sec && !this.w.doorOpen('sec1') && this.pos.z > -60 && p.z < -59.5 && Math.abs(this.pos.x) < 3) {
      if (this.pos.z < -57.5) {
        this.targetSpeed = 0; this.doorWait += dt;
        if (this.doorWait > 1.6 && this.doorWait - dt <= 1.6) { this.audio && this.audio.bang(0, -60); this.grin.playOnce('attack', 1.0); }
        if (this.w.sec1Sealed) { if (this.doorWait > 2.8) { this.doorWait = 0; this.alert = 0; this.lastKnown = null; this.stimulus = null; this.setState(S.RETURN); } }
        else if (this.doorWait > 3.2) { this.w.setDoor('sec1', true); this.audio && this.audio.doorSound('shutter', 0, -60); this.doorWait = 0; }
        this.turnToward(Math.atan2(0, -1), dt, 5); return false;
      }
    } else this.doorWait = 0;
    const want = Math.atan2(dx, dz);
    this.turnToward(want, dt, speed > 3 ? 6 : 3.2);
    const ang = Math.abs(norm(want - this.yaw));
    const k = ang > 1.2 ? 0.1 : ang > 0.5 ? 0.6 : 1;
    const tgt = this.targetSpeed * k * this.chaseRamp, rate = tgt > this.speed ? 3.4 : 6;   // eases into a run, brakes a little faster than it accelerates
    this.speed += (tgt - this.speed) * Math.min(1, dt * rate);
    if (ang > 0.3 && !this.grin.target) this.grin.target = { x: this.pos.x + Math.sin(want) * 4, y: 1.9, z: this.pos.z + Math.cos(want) * 4 };   // the head leads the turn
    const step = this.speed * dt * this.speedMul;
    this.pos.x += Math.sin(this.yaw) * step; this.pos.z += Math.cos(this.yaw) * step;
    this.w.col.resolve(this.pos, 0.5, 0, 2.6, 'nomonster');
    return false;
  }

  // ----- hiding: useful, never completely safe. A Rabbit that ends up beside the locker you are in will rattle it (a warning),
  // and if it stays it opens it.
  updateHiding(dt, player) {
    const L = player.hidden && this.w.lockers.find((l) => Math.hypot(l.x - player.pos.x, l.z - player.pos.z) < 0.5);
    if (!L || this.catching) { this.hideT = Math.max(0, (this.hideT || 0) - dt * 2); this.hideTold = false; return; }
    const d = Math.hypot(this.pos.x - L.x, this.pos.z - L.z);
    const near = d < 2.3 && (this.state === S.SEARCH || this.state === S.INVESTIGATE || this.state === S.OBSERVE || this.state === S.CHASE || this.state === S.SUSPICIOUS);
    if (!near) { this.hideT = Math.max(0, (this.hideT || 0) - dt); this.hideTold = false; return; }
    this.hideT = (this.hideT || 0) + dt;
    this.turnToward(Math.atan2(L.x - this.pos.x, L.z - this.pos.z), dt, 3);
    this.grin.target = { x: L.x, y: 1.5, z: L.z };
    if (this.hideT > 1.5 && !this.hideTold) { this.hideTold = true; this.audio && (this.audio.bang(L.x, L.z), this.audio.monsterSound('low', this.pos.x, this.pos.z)); this.grin.playOnce('react', 1.0); }
    // Only the Factory Hall locker and the scripted freight-elevator locker keep the old 'opens it after 4 s' behaviour; in every other locker a hidden player is never grabbed
    if (!GRAB_LOCKERS.includes(L.id)) { this.hideT = Math.min(this.hideT, 4.1); return; }
    if (this.hideT > 4.2 && !player.dead && this.canCatch) { this.hideT = 0; this.catching = false; this.audio && this.audio.monsterSound('roar', this.pos.x, this.pos.z); this.grin.playOnce('attack', 0.9); this.lockerGrab = 0.65; }
  }

  turnToward(a, dt, rate) { const d = norm(a - this.yaw); this.yaw += Math.max(-rate * dt, Math.min(rate * dt, d)); }

  checkStuck(dt) {
    if (this.speed < 0.5) { this.stuckT = 0; return; }
    this.stuckT += dt;
    if (this.stuckT > 1.5) {
      const moved = Math.hypot(this.pos.x - this.stuckPos.x, this.pos.z - this.stuckPos.z);
      if (moved < 0.35 && this.pathGoal) this.goto(this.pathGoal.x, this.pathGoal.z);
      this.stuckPos = { x: this.pos.x, z: this.pos.z }; this.stuckT = 0;
    }
  }

  // ----- main update
  update(dt, player) {
    if (!this.active) return;
    if (this.frozen) { this.speed = this.manualSpeed; this.grin.update(dt, this.manualSpeed, this.grin.mode); this.syncModel(); return; }
    if (this.lockerGrab > 0) { this.lockerGrab -= dt; this.speed *= 0.8; this.grin.update(dt, 0, 'attack'); this.syncModel(); if (this.lockerGrab <= 0) { this.lockerGrab = 0; if (player.hidden && !player.dead && this.onCatch) this.onCatch(); } return; }
    this.updateHiding(dt, player);
    // ---- senses
    const lit = player.flashlightOn;
    const range = (lit ? 26 : 19) * (player.crouch > 0.5 ? 0.65 : 1) * (player.moving ? 1 : 0.8);
    this.hasLOS = this.canSee(player, range);
    const closeSense = !player.hidden && this.dist < (this.hunt ? 2.8 : 1.7) && this.reachClear(player);   // (hunt: a player crouched in a corner a few metres away is noticed; walls still block it)
    if (this.hasLOS || closeSense) {
      const prox = 1 - Math.min(1, this.dist / range);
      const gain = (this.state === S.CHASE ? 3 : 0.7 + prox * 2.4) * (player.crouch > 0.5 ? 0.6 : 1);
      this.alert = Math.min(1, this.alert + dt * gain);
      this.lastKnown = { x: player.pos.x, z: player.pos.z };
      if (this.dist < 4 && this.hasLOS) this.alert = 1;
    } else this.alert = Math.max(0, this.alert - dt * (this.state === S.CHASE ? 0.15 : 0.25));
    if (player.noise > 0.05) this.hearNoise(player.pos.x, player.pos.z, player.noise * 14);
    this.grin.alert += ((this.state === S.CHASE ? 1 : this.alert * 0.6) - this.grin.alert) * Math.min(1, dt * 4);
    if (this.alert >= 0.99 && this.state !== S.CHASE) this.setState(S.CHASE);
    else if (this.alert > 0.3 && (this.state === S.IDLE || this.state === S.PATROL || this.state === S.RETURN || this.state === S.OBSERVE) && this.hasLOS) { this.stimulus = this.lastKnown; this.setState(S.SUSPICIOUS); }

    this.timer -= dt; this.grin.target = null;
    if (this.state === S.CHASE) { this.chaseT += dt; this.chaseRamp = Math.min(1, 0.4 + 0.6 * this.chaseT / 0.5); } else this.chaseRamp = 1;   // short reaction before the sprint
    switch (this.state) {
      case S.IDLE: this.grin.setMode('look'); this.targetSpeed = 0; this.speed *= 0.9; if (this.timer <= 0) this.setState(S.PATROL); break;
      case S.PATROL: this.doPatrol(dt); break;
      case S.SUSPICIOUS: {
        this.grin.setMode('idle'); this.speed *= 0.85;
        const s = this.stimulus || this.lastKnown;
        if (s) { this.turnToward(Math.atan2(s.x - this.pos.x, s.z - this.pos.z), dt, 2.6); this.grin.target = { x: s.x, y: 1.5, z: s.z }; }
        if (this.timer <= 0) { if (this.hasLOS && this.alert > 0.5) this.setState(S.CHASE); else if (s) this.setState(S.INVESTIGATE); else this.setState(S.RETURN); }
        break;
      }
      case S.INVESTIGATE: {
        this.grin.setMode('walk');
        const s = this.stimulus || this.lastKnown;
        if (!s) { this.setState(S.RETURN); break; }
        if (!this.pathGoal || this.repathT <= 0 && Math.hypot(this.pathGoal.x - s.x, this.pathGoal.z - s.z) > 1) this.goto(s.x, s.z);
        this.repathT -= dt;
        if (this.follow(dt, 2.1) || Math.hypot(this.pos.x - s.x, this.pos.z - s.z) < 1.2) this.setState(S.OBSERVE);
        this.checkStuck(dt);
        break;
      }
      case S.OBSERVE: this.grin.setMode('look'); this.speed *= 0.88; if (this.timer <= 0) this.setState(this.alert > 0.2 ? S.SEARCH : S.RETURN); break;
      case S.CHASE: this.doChase(dt, player); break;
      case S.SEARCH: this.doSearch(dt); break;
      case S.RETURN: this.doReturn(dt); break;
    }
    // ----- animation + audio cues
    const mode = this.state === S.CHASE ? (this.catching ? 'attack' : 'run') : this.state === S.SEARCH ? 'search' : (this.grin.mode === 'look' ? 'look' : this.grin.mode);
    this.grin.update(dt, this.speed, this.state === S.CHASE && !this.catching ? 'idle' : mode);
    { const tr = dt > 0 ? Math.atan2(Math.sin(this.yaw - this.prevYaw), Math.cos(this.yaw - this.prevYaw)) / dt : 0; this.prevYaw = this.yaw; const want = Math.max(-0.07, Math.min(0.07, -tr * 0.02)) * Math.min(1, this.speed / 4); this.bank += (want - this.bank) * Math.min(1, dt * 5); }   // leans slightly into fast turns
    this.syncModel();
    this.breathT -= dt; this.growlT -= dt;
    if (this.audio && this.breathT <= 0) { this.audio.monsterBreath(this.pos.x, this.pos.z, this.state === S.CHASE); this.breathT = this.state === S.CHASE ? 1.1 : 3.4; }
    if (this.audio && this.growlT <= 0 && this.state !== S.CHASE) { this.audio.monsterSound(this.state === S.PATROL ? 'hum' : 'moan', this.pos.x, this.pos.z); this.growlT = 9 + Math.random() * 10; }
  }

  doPatrol(dt) {
    this.grin.setMode('walk');
    const nav = this.w.nav, id = nav.id(this.w.patrol[this.patrolIdx % this.w.patrol.length]), n = nav.nodes[id];
    if (!this.pathGoal || this.pathGoal.id !== id) { this.goto(n.x, n.z); this.pathGoal.id = id; }
    const done = this.follow(dt, 1.5);
    this.checkStuck(dt);
    if (done || Math.hypot(this.pos.x - n.x, this.pos.z - n.z) < 1.2) { this.patrolIdx++; this.pathGoal = null; if (Math.random() < 0.5) this.setState(S.IDLE); }
  }

  doChase(dt, player) {
    const tx = player.pos.x, tz = player.pos.z, d = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    this.catchCool = Math.max(0, (this.catchCool || 0) - dt);
    if (this.catching) {
      // Lunge: turn to face the player, close the last metre while the attack animation plays.
      this.attackT += dt; this.turnToward(Math.atan2(tx - this.pos.x, tz - this.pos.z), dt, 9);
      const reach = this.reachClear(player);
      if (d > 1.0) { const step = Math.min(d - 0.95, 3.4 * dt); this.pos.x += Math.sin(this.yaw) * step; this.pos.z += Math.cos(this.yaw) * step; this.w.col.resolve(this.pos, 0.5, 0, 2.6, 'nomonster'); this.speed = 3.4; } else this.speed *= 0.8;
      this.grin.target = { x: tx, y: player.eyeY(), z: tz };
      // the player slipped away, hid, or something solid is in the way: the grab fails, no Game Over
      if (!reach || player.hidden || d > 2.4) { this.catching = false; this.attackT = 0; this.catchCool = 0.7; this.grin.oneShot.name = null; return; }
      if (this.attackT >= 0.62) {
        this.catching = false; this.attackT = 0;
        if (d < 1.9 && reach && !player.dead) { if (this.onCatch) this.onCatch(); } else this.catchCool = 0.7;
      }
      return;
    }
    const sees = this.hasLOS || (d < 2 && !player.hidden);
    if (sees) { this.chaseLostT = 0; this.goto(tx, tz); this.repathT = 0.25; }
    else { this.chaseLostT = (this.chaseLostT || 0) + dt; if (this.repathT <= 0 && this.lastKnown) this.goto(this.lastKnown.x, this.lastKnown.z); this.repathT -= dt; }
    const speed = (d < 6 && sees ? 5.0 : 4.7);
    this.follow(dt, speed);
    this.checkStuck(dt);
    // reached the last known position without finding anyone -> search
    if (!sees && this.path.length === 0 && this.chaseLostT > 1) this.setState(S.SEARCH);
    if (!sees && this.chaseLostT > 5 && !this.huntForever && !this.hunt) { this.setState(S.SEARCH); }
    // start the attack only when the monster is really next to the player with a clear, wall-free line to them
    if (d < 1.7 && this.canCatch && !player.dead && !player.hidden && this.catchCool <= 0 && this.reachClear(player)) {
      this.catching = true; this.attackT = 0; this.grin.playOnce('attack', 0.9); this.audio && this.audio.monsterSound('roar', this.pos.x, this.pos.z);
    }
    if (this.hasLOS) this.grin.target = { x: tx, y: player.eyeY(), z: tz };
  }

  doSearch(dt) {
    this.grin.setMode('search');
    if (!this.searchPts.length) {
      const lk = this.lastKnown || { x: this.pos.x, z: this.pos.z }; this.searchPts.push(lk);
      const nav = this.w.nav, near = nav.nearest(lk.x, lk.z);
      for (const e of nav.adj[near].slice(0, 3)) if (!e.door || this.w.doorOpen(e.door)) this.searchPts.push({ x: nav.nodes[e.to].x, z: nav.nodes[e.to].z });
      if (this.hunt) {   // sweep every reachable node around the last known position, nearest first (no knowledge of where the player really is)
        const seen = new Set(this.searchPts.map((q) => q.x + ',' + q.z));
        let pool = nav.nodes.filter((n) => !seen.has(n.x + ',' + n.z) && this.w.zoneOf(n.x, n.z) === this.w.zoneOf(lk.x, lk.z)), cur = this.searchPts[this.searchPts.length - 1];
        const extra = [];   // greedy nearest-neighbour tour of the zone, so the sweep covers every corner without backtracking
        while (pool.length && extra.length < 16) { pool.sort((a, b) => Math.hypot(a.x - cur.x, a.z - cur.z) - Math.hypot(b.x - cur.x, b.z - cur.z)); cur = pool.shift(); extra.push(cur); }
        for (const n of extra) this.searchPts.push({ x: n.x, z: n.z });
      }
      this.searchLeg = 0; this.pathGoal = null;
    }
    const tgt = this.searchPts[Math.min(this.searchLeg, this.searchPts.length - 1)];
    if (!this.pathGoal) this.goto(tgt.x, tgt.z);
    const done = this.follow(dt, 1.9);
    this.checkStuck(dt);
    if (done || Math.hypot(this.pos.x - tgt.x, this.pos.z - tgt.z) < 1.3) { this.searchWait = (this.searchWait || 0) + dt; this.speed *= 0.8; if (this.searchWait > (this.hunt ? 1.3 : 2.6)) { this.searchWait = 0; this.searchLeg++; this.pathGoal = null; } }
    if (this.hunt && this.searchLeg >= this.searchPts.length && this.timer > 0) { this.searchPts = []; this.searchLeg = 0; this.pathGoal = null; this.lastKnown = { x: this.pos.x, z: this.pos.z }; return; }   // keep sweeping until it finds someone or gives up
    if (this.searchLeg >= this.searchPts.length || this.timer <= 0) { this.alert = 0; this.setState(S.RETURN); }
  }

  doReturn(dt) {
    this.grin.setMode('walk');
    const nav = this.w.nav;
    if (!this.pathGoal) { const id = nav.nearest(this.pos.x, this.pos.z); const n = nav.nodes[id]; this.goto(n.x, n.z); this.pathGoal.id = id; }
    this.alert = Math.max(0, this.alert - dt * 0.2);
    if (this.follow(dt, 1.8)) this.setState(S.PATROL);
    this.checkStuck(dt);
  }
}

export { OBJECTIVES };
