// Chapter 1 expansion story: lounge clues -> security keypad -> office loot -> toy-gallery symbol puzzle (+ dark chase) ->
// generator wiring puzzle (+ lockdown chase) -> freight elevator call (+ final chase) -> ending.
// Everything is flag/inventory driven so a retry (applyStateToWorld -> restoreStory2) rebuilds the world exactly.
import { DOCS, SEC_CODE, SYMBOL_ORDER, WIRING } from './config.js';
import { state, flag, setFlag, has, give, take } from './gameState.js';
import { S } from './monsterAI.js';

const CALL_TIME = 30;       // seconds from using the freight panel until the cab arrives
const YAW_W = Math.PI / 2, YAW_E = -Math.PI / 2, YAW_N = 0;   // yaw: forward = (-sin yaw, -cos yaw)

// ---------------------------------------------------------------------------------------------------------------- objective
export function computeObjective() {
  if (flag('call_started') || flag('elev_arrived')) return flag('elev_arrived') ? 'board' : 'call';
  if (flag('gen_on')) return flag('sec2_open') ? (has('elev_key') ? 'call' : 'key') : 'lockdown';
  const board = has('ctrl_board') || flag('board_seated'), relay = has('relay') || flag('relay_seated');
  if (flag('wired')) return has('elev_key') ? 'install' : 'key';
  if (flag('gen_open')) { if (flag('board_seated') && flag('relay_seated')) return 'install'; if (board && relay) return 'install'; return !board && !relay ? 'parts' : !board ? 'parts_b' : 'parts_r'; }
  return has('card_l2') ? 'power' : (flag('elev_seen') ? 'power' : 'lower');
}

export function setupStory2(g) {
  const { world: w, ui, audio, inter } = g;
  g.q = []; g.symSeq = []; g.callT = 0; g.lurkT = 0; g.alarmT = 0; g.peekDone = {};
  g.later = (sec, fn) => g.q.push({ t: sec, fn });
  g.updateObjective = () => { const k = computeObjective(); if (k !== state.objective) g.setObjective(k); };
  const say = (t, ms = 3400) => g.say(t, ms, 'Yacin');
  const buzz = (x, z) => { audio.tone({ type: 'square', f0: 140, dur: 0.42, gain: 0.1 }); audio.tone({ type: 'square', f0: 105, dur: 0.42, gain: 0.07, delay: 0.02 }); if (x !== undefined && g.ai.active) g.ai.hearNoise(x, z, 9); };
  const chime = () => { audio.tone({ type: 'sine', f0: 880, dur: 0.25, gain: 0.08 }); audio.tone({ type: 'sine', f0: 1320, dur: 0.4, gain: 0.07, delay: 0.14 }); };
  const closePuzzle = () => { ui.closeKeypad(); ui.closeWiring(); g.modal = null; try { g.ctl.lock(); } catch (e) { /* ignore */ } };
  g.closePuzzle = closePuzzle;
  const openPuzzle = () => { g.modal = 'puzzle'; ui.prompt(null); try { g.ctl.unlock(); } catch (e) { /* ignore */ } };
  const lamp = (m, on) => { if (m) { m.material.emissive.setHex(on ? 0x22ff55 : 0xff2200); } };

  // ------------------------------------------------------------ documents
  for (const id of ['log_incident', 'note_crossed', 'note_diary', 'subject_002', 'rhyme_gallery', 'wiring_gen', 'ending_note']) inter.on(id, () => g.readDoc(id));

  // ------------------------------------------------------------ puzzle A: security keypad (code from the night log: last incident 23:45)
  inter.on('keypad_sec', () => {
    if (flag('sec_open')) { say('Already open.', 1800); return; }
    openPuzzle(); ui.kpClick = () => audio.click(true);
    ui.openKeypad((code) => {
      if (code === SEC_CODE) {
        setFlag('sec_open'); chime(); lamp(w.keypadLamp, true); w.keypadScreen.emissiveIntensity = 1.2;
        setTimeout(() => {
          closePuzzle(); w.setDoor('secoff', true); audio.doorSound('slide', -2, -80.5); w.setInteract('keypad_sec', false);
          g.checkpoint(-0.7, -80.6, YAW_W, 'keypad'); g.updateObjective();
          setTimeout(() => say('The log was right. Voss never thought anyone would read it.', 3800), 1200);
        }, 750);
        return true;
      }
      buzz(-1.5, -78.5); lamp(w.keypadLamp, false); const base = w.keypadScreen.emissiveIntensity; w.keypadScreen.emissiveIntensity = 2.2; setTimeout(() => { w.keypadScreen.emissiveIntensity = base; }, 160);
      w.fixtures.forEach((f) => { if (f.emergency && f.zone === 'sec') f.surge = w.time + 0.4; });
      return false;
    }, () => closePuzzle());
  });

  // ------------------------------------------------------------ puzzle C: hidden card / board / key
  inter.on('teddy_card', () => {
    if (flag('card_taken')) return;
    setFlag('card_taken'); give('card_l2'); w.setInteract('teddy_card', false); audio.pickup(); ui.pickup('Level 2 keycard');
    g.readDoc('card_note'); setTimeout(() => g.updateObjective(), 400);
  });
  inter.on('ctrl_board', () => {
    give('ctrl_board'); w.hideItem('ctrl_board'); audio.pickup(); ui.pickup('Control board (CB-7)'); g.updateObjective();
    say('A control board. It has "GEN-1" scratched into the back.', 3400);
    if (!g.peekDone.board) { g.peekDone.board = 1; g.later(6, () => peek(g, 0.2, -80.5, -YAW_W * 1, 2600)); }
  });
  inter.on('elev_key', () => { give('elev_key'); w.hideItem('elev_key'); audio.pickup(); ui.pickup('Freight elevator override key'); g.updateObjective(); });
  inter.on('relay', () => {
    if (flag('relay_taken')) return;
    setFlag('relay_taken'); give('relay'); w.hideItem('relay'); audio.pickup(); ui.pickup('Relay (R-2)'); galleryTrap(g);
  });

  // ------------------------------------------------------------ puzzle D: the wake-up song (sun, moon, heart, star)
  const lightSym = (k, on) => { const s = w.symbols[k]; if (s) s.mat.emissiveIntensity = on ? 1.3 : 0; };
  for (const k of SYMBOL_ORDER) {
    inter.on('sym_' + k, () => {
      if (flag('sym_done')) { say('The sleepers have already woken.', 2200); return; }
      const s = w.symbols[k]; s.cap.position.y -= 0.035; setTimeout(() => { s.cap.position.y += 0.035; }, 140); audio.clunk(s.x, -61.9);
      if (k === SYMBOL_ORDER[g.symSeq.length]) {
        g.symSeq.push(k); lightSym(k, true); audio.tone({ type: 'sine', f0: 400 + g.symSeq.length * 110, dur: 0.5, gain: 0.09, pos: [s.x, 1.2, -61.9] });
        if (g.symSeq.length === SYMBOL_ORDER.length) {
          setFlag('sym_done'); chime(); audio.clunk(20.3, -66.6, 0.3); w.setCabinet(true); g.later(0.25, () => audio.doorSound('slide', 19.9, -66.6)); g.later(1.4, () => { if (!flag('relay_taken')) w.setInteract('relay', true); });
          g.checkpoint(16, -65.5, YAW_E, 'booth'); setTimeout(() => say('Something unlocked in the toy cabinet.', 3200), 700); g.updateObjective();
        }
      } else {
        buzz(); g.symSeq = []; for (const q of SYMBOL_ORDER) lightSym(q, false);
        for (const q of SYMBOL_ORDER) { w.symbols[q].mat.emissive.setHex(0xff2200); w.symbols[q].mat.emissiveIntensity = 0.9; }
        setTimeout(() => { for (const q of SYMBOL_ORDER) { w.symbols[q].mat.emissive.setHex(0xffffff); w.symbols[q].mat.emissiveIntensity = 0; } }, 450);
        say('Wrong order. The sleepers go dark again.', 2600);
      }
    });
  }
  inter.on('gal_exit', () => {
    if (flag('gen_on')) { g.say('The emergency door is locked down.', 2200, 'Yacin'); return; }
    if (flag('chase2_done')) {   // after the chase the door is an ordinary emergency exit: it must work every time it is used
      if (w.doors.gal_out.target) return;
      w.setDoor('gal_out', true); audio.doorSound('slide', 6.5, -78); audio.bang(6.5, -78);
      const shut = () => { if (!flag('chase2_done')) return; if (Math.hypot(g.player.pos.x - 6.5, g.player.pos.z + 78) < 1.5) { g.later(0.8, shut); return; } w.setDoor('gal_out', false); audio.doorSound('slide', 6.5, -78); };
      g.later(4, shut); return;
    }
    if (flag('gal_exit_open')) return;
    setFlag('gal_exit_open'); w.setDoor('gal_out', true); audio.doorSound('slide', 6.5, -78); audio.bang(6.5, -78);
  });

  // ------------------------------------------------------------ puzzle B: generator (keycard door, seat parts, wire, start)
  inter.on('gen_reader', () => {
    if (flag('gen_open')) return;
    if (!has('card_l2')) { buzz(); say('"LEVEL 2 ACCESS REQUIRED." There must be a keycard somewhere.', 3600); g.updateObjective(); return; }
    setFlag('gen_open'); chime(); lamp(w.readerLamp, true); w.readerScreen.emissiveIntensity = 1.2;
    w.setDoor('gen', true); audio.doorSound('slide', 8.5, -84); w.setInteract('gen_reader', false);
    g.checkpoint(8.5, -81.2, YAW_N, 'gen_door'); g.updateObjective();
  });
  const wiringOpen = () => {
    openPuzzle();
    ui.openWiring(['red', 'blue', 'yellow', 'green'], (inv) => {
      const ok = Object.keys(WIRING).every((c) => inv[c] === WIRING[c]);
      if (ok) {
        setFlag('wired'); chime(); audio.clunk(21, -91.5); w.setInteract('gen_start', true);
        setTimeout(() => { closePuzzle(); g.checkpoint(19.8, -91, YAW_E, 'gen_wired'); g.updateObjective(); setTimeout(() => say(has('elev_key') ? 'Now the start lever. Whatever wakes up... I have to get to the elevator.' : "The generator will wake everything. I should have the freight key before I start it.", 4200), 900); }, 900);
      } else { audio.zap(21, -91.5); g.shake(0.4); w.fixtures.forEach((f) => { if (!f.emergency) f.surge = w.time + 0.6; }); }
      return ok;
    }, () => closePuzzle());
  };
  inter.on('gen_panel', () => {
    if (flag('wired')) { say('Wired and armed. The start lever is below the panel.', 3000); return; }
    let did = false;
    for (const [it, fl, slot] of [['ctrl_board', 'board_seated', 'A'], ['relay', 'relay_seated', 'B']]) {
      if (!flag(fl) && has(it)) { take(it); setFlag(fl); w.genSeated[slot].visible = true; w.genSlots[slot].material.emissiveIntensity = 0; did = true; }
    }
    if (did) { audio.pickup(); audio.clunk(21, -92); g.updateObjective(); }
    if (flag('board_seated') && flag('relay_seated')) { wiringOpen(); return; }
    if (!flag('board_seated') && !flag('relay_seated')) say('Two empty slots: a control board (CB-7) and a relay (R-2).', 4200);
    else if (!flag('board_seated')) say('The control board slot is still empty.', 3000); else say('The relay slot is still empty.', 3000);
  });
  inter.on('gen_start', () => {
    if (flag('gen_on') || !flag('wired')) return;
    if (!has('elev_key')) { buzz(); say("Wait. Once this starts there's no going back for the freight key. It's in the security office.", 4600); g.updateObjective(); return; }
    startGenerator(g);
  });
  inter.on('btn_sec2', () => {
    if (flag('sec2_open')) return;
    setFlag('sec2_open'); w.setDoor('sec2', true); audio.doorSound('shutter', 25, -92); w.alarm = false; lamp(w.sec2Lamp, true); w.setInteract('btn_sec2', false);
    g.updateObjective();   // (no checkpoint here: the escape sequence always restarts at the generator lever)
  });

  // ------------------------------------------------------------ the freight elevator
  inter.on('elev_call', () => {
    if (flag('call_started') || flag('elev_arrived')) return;
    setFlag('elev_seen');
    if (!flag('gen_on')) { buzz(); say('Dead. The whole freight line is without power.', 3200); g.updateObjective(); return; }
    if (!has('elev_key')) { buzz(); say('"KEY REQUIRED". It must be in the security office.', 3400); g.updateObjective(); return; }
    startCall(g);
  });

  // lockers added by the expansion hide the player exactly like the originals
  for (const id of ['locker_lounge', 'locker_sec', 'locker_gal', 'locker_gen', 'locker_e']) g.regLocker(id);
}

// ---------------------------------------------------------------------------------------------------------------- sequences
function peek(g, x, z, yaw, ms) {
  const { ai, audio, world: w } = g;
  if (ai.active || g.mode !== 'play') return;
  ai.spawn(x, z, yaw, S.IDLE); ai.frozen = true; ai.peek = true; g.grin.setMode('idle'); audio.sting();
  w.fixtures.forEach((f) => { if (f.emergency) f.surge = w.time + 0.5; });
  g.later(ms / 1000, () => { if (ai.peek) { ai.despawn(); ai.frozen = false; ai.peek = false; audio.monsterSound('moan', x, z); } });
}

// Chase 2: she wakes the gallery. Lights die, the entrance slams, a rack of crates drops across the south aisle; the Rabbit
// breaks in through the entrance after a few seconds. Exit: round the ring of racks to the emergency door (hold E).
function galleryTrap(g) {
  const { world: w, audio, ai, player: p } = g;
  setFlag('gal_chase'); w.zoneDark.gal = true; audio.sting(); g.shake(0.9); audio.zap(15, -66);
  w.setDoor('gal_in', false); audio.doorSound('slam', 21.5, -78); audio.bang(21.5, -78);
  g.later(1.2, () => { w.setDoor('gal_block', false); audio.clunk(15, -75); audio.bang(15, -75); });
  g.later(1.6, () => g.say('The lights! The door... I have to find another way out. The green sign!', 4200, 'Yacin', { pitch: 0.85, rate: 1.1 }));
  if (!p.flashlightOn) g.later(0.8, () => { ui_flash(g); });
  g.later(2.6, () => { audio.bang(21.5, -78); audio.monsterSound('low', 21.5, -80); });
  g.later(4.4, () => { audio.bang(21.5, -78); });
  g.later(6.0, () => {
    const inGal = ai.active && w.zoneOf(ai.pos.x, ai.pos.z) === 'gal';
    if (ai.active && !inGal) { ai.despawn(); ai.frozen = false; ai.peek = false; }
    if (inGal) { ai.hunt = true; ai.frozen = false; ai.peek = false; ai.lastKnown = { x: p.pos.x, z: p.pos.z }; ai.alert = 1; ai.setState(S.CHASE); return; }
    w.setDoor('gal_in', true); audio.doorSound('slide', 21.5, -78); audio.bang(21.5, -78); audio.monsterSound('roar', 21.5, -78);
    ai.spawn(21.6, -79.6, 0, S.CHASE); ai.hunt = true; ai.lastKnown = { x: p.pos.x, z: p.pos.z }; ai.alert = 1; ai.huntForever = false; g.shake(0.6);
  });
  g.updateObjective();
}
function ui_flash(g) { g.ui.subtitle('Press <b>F</b> for your flashlight.', 3500); }

// Chase 3: starting the generator wakes the building. Alarm, lockdown shutter, the Rabbit comes to investigate.
function startGenerator(g) {
  const { world: w, audio, ai, player: p } = g;
  setFlag('gen_on'); g.checkpoint(19.8, -91, YAW_E, 'gen_wired');   // the one fixed checkpoint for the whole escape sequence (beside the lever)
  w.interact('gen_start').enabled = false; audio.powerOn(10, -92); g.shake(0.8);
  w.setBlackout(false); w.setPower(2); w.alarm = true; g.alarmT = 0; w.genLever && (w.genLever.rotation.z = 0.7);
  g.later(1.2, () => g.say('Power! ...And an alarm. It heard that.', 3400, 'Yacin', { pitch: 0.85 }));
  g.later(2.4, () => { w.setDoor('sec2', false); audio.doorSound('shutter', 25, -92); audio.bang(25, -92); g.ui.subtitle('<b>LOCKDOWN:</b> Door 9 sealed. Override at the panel.', 4200); });
  // the building seals itself behind the lockdown: the security-office door and the gallery entrance shut (nobody can double back or hide in those wings);
  // the generator-room door stays open, so the way out (generator room -> corridor -> Door 9 -> freight elevator) is the only route left
  const seal = (id, x, z, at) => g.later(at, function shut() {
    if (!flag('gen_on')) return;
    if (Math.hypot(g.player.pos.x - x, g.player.pos.z - z) < 1.8) { g.later(0.8, shut); return; }
    w.setDoor(id, false); audio.doorSound('slide', x, z);
  });
  seal('secoff', -2, -80.5, 3.0); seal('gal_in', 21.5, -78, 3.6);
  g.later(4.2, () => { w.setInteract('btn_sec2', true); g.updateObjective(); });
  // it heard the shutter slam and comes for the noise at a run: the override panel is exactly where it is heading
  g.later(6.5, () => {
    if (ai.active) ai.despawn(); ai.frozen = false; ai.peek = false;
    ai.spawn(-1, -74, Math.PI, S.CHASE); ai.huntForever = true; ai.alert = 0.8; ai.lastKnown = { x: 25, z: -86 }; audio.monsterSound('roar', 0, -74);
    g.say("It's coming! The override panel, quick!", 3000, 'Yacin', { pitch: 0.9, rate: 1.15 });
  });
  g.updateObjective();
}

function startCall(g) {
  const { world: w, audio, ai } = g;
  setFlag('call_started'); g.callT = 0; audio.click(true); audio.buttonBeep(); audio.clunk(21.8, -113.6);
  w.callLamp.material.emissive.setHex(0xffaa00); w.alarm = true; g.alarmT = 0;
  g.say('Come on... come on...', 2400, 'Yacin', { pitch: 0.85, rate: 1.1 });
  g.ui.subtitle('<b>FREIGHT LIFT:</b> Cab arriving in ' + CALL_TIME + ' seconds.', 3600);
  g.hideLostT = 0; g.lift = null; g.dismiss = false; g.roomHideT = 0;
  g.later(5, () => { if (ai.active) ai.despawn(); ai.spawn(25, -89.4, Math.PI, S.CHASE); ai.lastKnown = { x: g.player.pos.x, z: g.player.pos.z }; ai.alert = 1; ai.huntForever = true; });
  g.updateObjective();
}

// ---------------------------------------------------------------------------------------------------------------- per frame
export function storyTick2(g, dt) {
  const { player: p, world: w, ai, audio } = g, px = p.pos.x, pz = p.pos.z;
  // scheduled events (they pause with the game, and are discarded on retry)
  if (g.q.length) { const run = []; g.q = g.q.filter((e) => { e.t -= dt; if (e.t <= 0) { run.push(e); return false; } return true; }); for (const e of run) e.fn(); }

  if (w.alarm) { g.alarmT -= dt; if (g.alarmT <= 0) { g.alarmT = 1.5; audio.tone({ type: 'sawtooth', f0: 520, f1: 330, dur: 0.8, gain: 0.07, lp: 1400 }); } }

  // first visit to the lounge (the room with the stopped clock): once the player is inside and TURNS to look back at the doorway they came through,
  // the Rabbit is standing motionless in it; a moment later it is simply gone. Strictly view-driven (no timer), once per playthrough, no chase.
  if (flag('l1_reached') && w.zone === 'lounge' && !flag('peek_lounge') && !ai.active && g.mode === 'play' && !g.cine && !p.dead) {
    const hx = -1.4, hz = -65.5, dx = hx - px, dz = hz - pz, d = Math.hypot(dx, dz) || 1;
    if (px < -3.5 && d < 22) {
      const f = p.forward();
      if ((f.x * dx + f.z * dz) / d > 0.86 && !w.col.blocked(px, p.eyeY(), pz, hx, 1.8, hz, ['nomonster', 'glass', 'rail'])) {
        setFlag('peek_lounge');
        ai.spawn(hx, hz, -YAW_W, S.IDLE); ai.frozen = true; ai.peek = true; g.grin.setMode('idle');
        g.later(1.7, () => { if (ai.peek) { ai.despawn(); ai.frozen = false; ai.peek = false; } });
      }
    }
  }

  // Chase 2 resolution: through the emergency door, which slams behind the player
  if (flag('gal_exit_open') && !flag('chase2_done') && pz < -79.3 && px > 3 && px < 10) {
    setFlag('chase2_done'); w.setDoor('gal_out', false); audio.doorSound('slam', 6.5, -78); audio.bang(6.5, -78); g.shake(0.5);
    w.zoneDark.gal = false; ai.hunt = false; g.dismiss = true; g.dismissT = 0;
    g.later(1.0, () => { w.setDoor('gal_in', true); });
    g.later(1.4, () => g.say("It can't open that door... I think.", 3000, 'Yacin', { pitch: 0.85 }));
    g.checkpoint(6.5, -81.4, YAW_W, 'gallery_exit'); g.updateObjective();
  }
  // Chase 3 resolution: past the lockdown shutter, which drops behind the player
  if (flag('sec2_open') && !flag('sec2_passed') && pz < -95.2 && px > 22) {
    setFlag('sec2_passed'); w.setDoor('sec2', false); audio.doorSound('shutter', 25, -92); audio.bang(25, -92);
    ai.huntForever = false; g.dismiss = true; g.dismissT = 0; g.updateObjective();   // (no checkpoint: see the generator lever)
  }
  // Chase 4: the cab is coming
  if (flag('call_started') && !flag('elev_arrived')) {
    g.callT += dt; const left = Math.ceil(CALL_TIME - g.callT);
    if (left > 0 && left % 10 === 0 && g.callLast !== left) { g.callLast = left; g.ui.subtitle('<b>FREIGHT LIFT:</b> ' + left + '...', 1600); }
    if (g.callT >= CALL_TIME) {
      setFlag('elev_arrived'); w.alarm = false; w.setDoor('elevL', true); w.setDoor('elevR', true); audio.doorSound('slide', 25, -114); audio.tone({ type: 'sine', f0: 1046, dur: 0.6, gain: 0.1 });
      w.setInteract('elev_btn', true); w.callLamp.material.emissive.setHex(0x22ff55); g.updateObjective(); g.say('The doors! Get in!', 2600, 'Yacin', { rate: 1.2 });
    }
  }
  // the Rabbit that lost you is dismissed once it is out of sight and well away (no vanishing in front of the player)
  if (g.dismiss && ai.active && !ai.frozen && !ai.hasLOS && ai.dist > 14 && ai.state !== S.CHASE) { g.dismissT += dt; if (g.dismissT > 2) { ai.despawn(); g.dismiss = false; } } else if (g.dismiss && !ai.active) g.dismiss = false;
  liftHide(g, dt);
  lurk(g, dt);
}

// Freight-lift scene (called-in Rabbit, huntForever): the player hides in the locker beside the cab.
//  hunt   : the Rabbit chases; after losing a hidden player for 3 s it searches the room (middle of the room, never at the locker)
//  search : when the search ends it physically walks out through the entrance and away down the corridor (never despawned)
//  away   : 10-15 s after it left the room it turns around and walks back to search again (the player may hide again, or be seen and caught)
//  Pressing the cab button is handled by the elevator cinematic (the Rabbit hears it). Everything else is the normal AI; a visible player is always hunted.
const LIFT_SEARCH = [{ x: 25, z: -108 }, { x: 29.6, z: -111.8 }, { x: 23, z: -112.4 }];
function liftHide(g, dt) {
  const { player: p, ai, world: w } = g;
  if (!flag('call_started') || flag('ending') || !ai.active || ai.frozen) { g.hideLostT = 0; return; }
  const L = g.lift || (g.lift = { stage: 'hunt', t: 0, delay: 12 });
  g.roomHideT = (p.hidden && ai.pos.z <= -104) ? (g.roomHideT || 0) + dt : 0;
  const done = ai.state === S.RETURN || ai.state === S.PATROL || ai.state === S.IDLE || ai.state === S.OBSERVE;
  if (ai.state === S.CHASE) { L.stage = 'hunt'; }
  if (p.hidden && !ai.hasLOS && ai.state === S.CHASE) { g.hideLostT = (g.hideLostT || 0) + dt; if (g.hideLostT > 3) { g.hideLostT = 0; ai.huntForever = false; ai.setState(S.SEARCH); } } else g.hideLostT = 0;
  if (L.stage === 'hunt' && p.hidden && ai.state === S.SEARCH) { L.stage = 'search'; ai.searchPts = LIFT_SEARCH.map((q) => ({ ...q })); ai.searchLeg = 0; ai.pathGoal = null; ai.searchWait = 0; }
  else if (L.stage === 'search' && done) { L.stage = 'leave'; ai.setState(S.RETURN); ai.goto(25, -90); }   // back out through the entrance, then away
  else if (L.stage === 'leave') { if (ai.pos.z > -102.5) { L.stage = 'away'; L.t = 0; L.delay = 10 + Math.random() * 5; } else if (done && !ai.path.length) ai.goto(25, -90); }
  else if (L.stage === 'away') {
    L.t += dt;
    if (L.t > L.delay && ai.state !== S.CHASE) {      // turns around and comes back to search the room again
      L.stage = 'return'; ai.setState(S.SEARCH); ai.timer = 40; ai.searchPts = [{ x: 25, z: -105.8 }, ...LIFT_SEARCH.map((q) => ({ ...q }))]; ai.searchLeg = 0; ai.pathGoal = null; ai.searchWait = 0;
    }
  } else if (L.stage === 'return' && done) { L.stage = 'leave'; ai.setState(S.RETURN); ai.goto(25, -90); }
}

// Ambient patrol: while the player explores the lower corridors a Rabbit walks the route, investigates noise, and searches.
function lurk(g, dt) {
  const { player: p, world: w, ai } = g;
  const quiet = flag('l1_reached') && !flag('ending') && !flag('gal_chase') && !flag('call_started') && !(flag('gen_on') && !flag('sec2_passed')) && !flag('elev_arrived') && w.zone !== 'elev' && w.zone !== 'gal' && !p.dead;
  if (!quiet) return;
  if (!ai.active) {
    g.lurkT += dt; if (g.lurkT < 75 || !flag('sec_open')) return;
    // spawn far from the player and out of sight, on the patrol route
    const nodes = ['c4', 'c5', 'e1', 'e3', 'f1', 'gn6', 'lg1'].map((n) => w.nav.nodes[w.nav.id(n)]);
    let best = null, bd = 0;
    for (const n of nodes) { const d = Math.hypot(n.x - p.pos.x, n.z - p.pos.z); if (d > 24 && d > bd && w.col.blocked(p.pos.x, p.eyeY(), p.pos.z, n.x, 1.6, n.z, ['nomonster', 'glass', 'rail'])) { best = n; bd = d; } }
    if (!best) return;
    w.patrol = ['c3', 'c4', 'c5', 'e0', 'e1', 'e2', 'e3', 'e2', 'e1', 'e0', 'c5', 'lg0', 'c3'];
    ai.spawn(best.x, best.z, 0, S.PATROL); ai.huntForever = false; g.lurkLife = 0; g.lurkT = 0;
  } else if (!ai.frozen && !ai.peek && g.lurkLife !== undefined) {
    g.lurkLife += dt;
    if (g.lurkLife > 50 && !ai.hasLOS && ai.dist > 16 && ai.state !== S.CHASE) { ai.despawn(); g.lurkLife = undefined; g.lurkT = 0; }
  }
}

// ---------------------------------------------------------------------------------------------------------------- retry / load
export function restoreStory2(g) {
  const w = g.world, ai = g.ai;
  g.q = []; g.symSeq = []; g.callT = 0; g.callLast = 0; g.lurkT = 0; g.lurkLife = undefined; g.dismiss = false; g.loungeT = 0; ai.peek = false; ai.huntForever = false;
  for (const k of ['gal_chase', 'call_started', 'elev_arrived', 'gal_exit_open']) delete state.flags[k];
  if (flag('gen_on') && !flag('sec2_open')) delete state.flags.gen_on;      // the lockdown chase replays
  // R-2: the whole retrieval sequence (pick-up, trap, chase, gallery exit) replays until the relay has been SEATED in the generator panel
  if (!flag('relay_seated')) {
    const held = has('relay') || flag('relay_taken');
    delete state.flags.relay_taken; delete state.flags.chase2_done; take('relay');
    if (held && state.checkpoint && (state.checkpoint.name === 'gallery_exit' || state.checkpoint.name === 'gen_door')) state.checkpoint = { x: 16, z: -65.5, yaw: YAW_E, name: 'booth' };
  }
  w.alarm = false; w.zoneDark = {}; w.sec1Sealed = flag('l1_reached');
  w.batter = {
    sec2: { x: 25, z: -92, r: 1.4, sealed: () => !flag('call_started') },
    gal_out: { x: 6.5, z: -78, r: 1.3, sealed: () => true },
  };
  const lamp = (m, on) => { if (m) m.material.emissive.setHex(on ? 0x22ff55 : 0xff2200); };
  w.snapDoor('secoff', !!flag('sec_open')); lamp(w.keypadLamp, flag('sec_open')); w.keypadScreen.emissiveIntensity = flag('sec_open') ? 1.2 : 0.5; w.setInteract('keypad_sec', !flag('sec_open'));
  w.snapDoor('gen', !!flag('gen_open')); lamp(w.readerLamp, flag('gen_open')); w.readerScreen.emissiveIntensity = flag('gen_open') ? 1.2 : 0.5; w.setInteract('gen_reader', !flag('gen_open'));
  w.snapDoor('gal_in', true); w.snapDoor('gal_block', true); w.snapDoor('gal_out', false);
  w.snapDoor('sec2', !flag('sec2_passed')); lamp(w.sec2Lamp, flag('sec2_open')); w.setInteract('btn_sec2', false);
  w.setInteract('teddy_card', !flag('card_taken'));
  // items
  const shown = (id, gone) => { if (gone) w.hideItem(id); else { w.showItem(id); w.setInteract(id, true); } };
  shown('ctrl_board', has('ctrl_board') || flag('board_seated'));
  shown('elev_key', has('elev_key'));
  const relayGone = has('relay') || flag('relay_seated');
  if (relayGone) w.hideItem('relay'); else { w.items.relay.visible = true; w.setInteract('relay', !!flag('sym_done')); }
  w.setCabinet(!!flag('sym_done'), true);
  // generator panel
  for (const [fl, slot] of [['board_seated', 'A'], ['relay_seated', 'B']]) { w.genSeated[slot].visible = !!flag(fl); w.genSlots[slot].material.emissiveIntensity = flag(fl) ? 0 : 0.6; }
  w.setInteract('gen_start', !!flag('wired') && !flag('gen_on'));
  if (w.genLever) w.genLever.rotation.z = -0.7;
  // symbols
  for (const k of SYMBOL_ORDER) { const s = w.symbols[k]; s.mat.emissive.setHex(0xffffff); s.mat.emissiveIntensity = flag('sym_done') ? 1.3 : 0; s.cap.position.y = 1.15; }
  // freight elevator
  w.snapDoor('elevL', false); w.snapDoor('elevR', false); w.setInteract('elev_btn', false);
  if (w.callLamp) w.callLamp.material.emissive.setHex(flag('gen_on') ? 0x22ff55 : 0xff2200);
  if (flag('l1_reached')) state.objective = computeObjective();
}
