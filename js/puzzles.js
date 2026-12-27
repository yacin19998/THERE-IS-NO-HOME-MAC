// Story logic: interaction handlers, the electrical puzzle (fuse + breaker order), research room sequence,
// hiding, checkpoints and the per-frame triggers that drive the six sections of the chapter.
import { DOCS, SECURITY_TERMINAL_LINES } from './config.js';
import { state, flag, setFlag, saveGame, has, give, take } from './gameState.js';
import { S } from './monsterAI.js';
import * as Cine from './cinematics.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BREAKER_ORDER = [2, 3, 1];

export function setupStory(g) {
  const { world: w, ui, audio, inter } = g;

  // ------------------------------------------------------------ documents
  g.readDoc = (id) => {
    const d = DOCS[id]; if (!d) return;
    if (!state.docs.includes(id)) { state.docs.push(id); ui.pickup('Added: ' + d.title); }
    audio.pickup(); ui.openReader(d.title, d.text, d.image); g.modal = 'reader';
    if (id === 'note_fuses') setFlag('note_read');
  };
  for (const id of ['memo_voss', 'photo_staff', 'drawing', 'note_fuses']) inter.on(id, () => g.readDoc(id));

  // ------------------------------------------------------------ section 1: arrival
  inter.on('door_main', () => g.say('Chained from the inside. There has to be another way in.', 3800, 'Yacin'));
  inter.on('door_maint', () => {
    if (flag('maint_open')) return;
    setFlag('maint_open'); audio.doorSound('wrench', -12, 10); w.setDoor('maint', true); w.setInteract('door_maint', false); w.setInteract('door_main', false);
    g.setObjective('badge'); g.checkpoint(-12, 7.5, 0, 'reception');
    setTimeout(() => g.say("Aml... I'm coming in.", 3200, 'Yacin', { pitch: 0.8, rate: 0.9 }), 1500);
  });

  // ------------------------------------------------------------ section 2: reception
  inter.on('badge', () => {
    give('badge'); w.hideItem('badge'); audio.pickup(); ui.pickup('Maintenance badge (M. OKAFOR)');
    g.setObjective('terminal'); g.say("'M. Okafor, Maintenance.' I worked with him. This should open something.", 4200, 'Yacin');
  });
  inter.on('terminal_sec', async () => {
    if (flag('power1')) { g.say('The terminal is running: "FULL POWER REQUIRES FUSE F-7".', 3500, 'Yacin'); return; }
    if (!has('badge')) { g.say('"INSERT EMPLOYEE BADGE." There must be one around here.', 3500, 'Yacin'); audio.click(false); return; }
    setFlag('power1'); g.player.locked = true; audio.click(true);
    w.terminalScreen.emissiveIntensity = 1.2;
    await ui.runTerminal(SECURITY_TERMINAL_LINES, audio, 1100);
    g.player.locked = false; g.modal = null;
    w.setPower(1); audio.powerOn(0, -30); w.setDoor('hall', true); audio.doorSound('slide', 0, -8);
    g.shake(0.6);
    g.setObjective('hall'); g.checkpoint(8, -4, Math.PI * 0.0, 'terminal');
    setTimeout(() => g.say('Something just started up... deep inside.', 4000, 'Yacin'), 2500);
  });

  // ------------------------------------------------------------ section 3: production floor / electrical puzzle
  inter.on('fuse', () => {
    give('fuse'); w.hideItem('fuse'); audio.pickup(); ui.pickup('Fuse F-7'); g.setObjective('panel');
    g.say('Fuse F-7. The panel is on the east wall.', 3500, 'Yacin');
    if (!flag('silhouette_done')) { setFlag('silhouette_done'); setTimeout(() => Cine.silhouette(g), 5000); }
  });
  inter.on('panel', () => {
    if (flag('power2')) { g.say('The panel hums quietly.', 2500, 'Yacin'); return; }
    if (!flag('fuse_seated')) {
      if (!has('fuse')) { g.say('The fuse socket is empty. The label says F-7.', 3800, 'Yacin'); audio.click(false); return; }
      take('fuse'); setFlag('fuse_seated'); w.fuseSeated.visible = true; w.fuseSocket.material.emissiveIntensity = 0; audio.pickup(); audio.clunk(29, -33);
      for (let i = 1; i <= 3; i++) w.setInteract('lever_' + i, true);
      g.setObjective('levers'); g.say('Three breakers. The order probably matters.', 3800, 'Yacin');
      g.checkpoint(24, -33, Math.PI / 2, 'panel'); return;
    }
    g.say('Three breakers. The order probably matters.', 3000, 'Yacin');
  });
  g.leverSeq = [];
  const resetLevers = () => { g.leverSeq = []; w.levers.forEach((l) => { l.h.rotation.z = -0.7; l.led.material.emissive.setHex(0x330000); }); for (let i = 1; i <= 3; i++) w.setInteract('lever_' + i, true); };
  for (let n = 1; n <= 3; n++) {
    inter.on('lever_' + n, async () => {
      if (flag('power2')) return;
      const L = w.levers[n - 1], expect = BREAKER_ORDER[g.leverSeq.length];
      L.h.rotation.z = 0.7; w.setInteract('lever_' + n, false);
      if (n === expect) {
        g.leverSeq.push(n); L.led.material.emissive.setHex(0x22ff55); audio.lever(28.9, -34 + (n - 1), true);
        if (g.leverSeq.length === 3) {
          setFlag('power2'); await sleep(700);
          w.setPower(2); audio.powerOn(20, -30); g.shake(0.8);
          w.setDoor('research', true); setTimeout(() => audio.doorSound('slide', -30, -22.5), 1800);
          g.setObjective('research'); g.checkpoint(24, -33, Math.PI / 2, 'power');
          setTimeout(() => g.say('Full power. Something opened over on the west wall.', 4200, 'Yacin'), 2400);
        }
      } else {
        audio.lever(28.9, -34 + (n - 1), false); await sleep(350);
        audio.zap(29, -33); w.fixtures.forEach((f) => { if (!f.emergency) f.surge = w.time + 0.8; }); g.shake(0.5);
        g.say(flag('note_read') ? 'Wrong order! The breakers tripped.' : 'The breakers tripped. There has to be a procedure somewhere.', 3800, 'Yacin');
        resetLevers();
      }
    });
  }

  // ------------------------------------------------------------ section 4: research room
  inter.on('terminal_research', () => {
    if (!flag('file_read')) { setFlag('file_read'); w.setInteract('dictaphone', true); g.setObjective('recording'); }
    g.readDoc('reed_file');
  });
  inter.on('dictaphone', async () => {
    if (flag('rec_played')) { g.say('The tape is spent.', 2500, 'Yacin'); return; }
    setFlag('rec_played'); w.setInteract('dictaphone', false); g.player.locked = true; ui.pickup('Recording collected');
    audio.click(true); audio.burst({ dur: 1.2, type: 'highpass', f0: 3000, gain: 0.06, white: true });
    await sleep(900);
    g.say("Don't let Adrian finish the project. The children aren't supposed to wake up like this.", 7200, 'RECORDING', { pitch: 0.75, rate: 0.82 });
    await sleep(7600);
    g.player.locked = false;
    // blackout
    w.setBlackout(true); audio.powerOff(); g.shake(0.7); ui.hudVisible(true);
    setFlag('blackout'); g.setObjective('escape'); ui.subtitle('Press <b>F</b> to turn on your flashlight.', 5000);
    g.say('The power... Aml?', 3200, 'Yacin', { pitch: 0.8 });
    setTimeout(() => ui.subtitle('Press <b>F</b> to turn on your flashlight.', 6000), 3400);
    g.checkpoint(-47, -21, Math.PI / 2, 'research');
  });

  // ------------------------------------------------------------ section 5/6: corridor, elevator
  inter.on('btn_sec1', () => {
    if (flag('sec1_open')) return;
    setFlag('sec1_open'); w.setDoor('sec1', true); audio.doorSound('shutter', 0, -60); w.hazards.sec1Open = true;
    g.say('Come on, come on...', 2200, 'Yacin', { pitch: 0.85, rate: 1.1 });
    // one-time flashlight tutorial, right after the first override door opens (saved flag: never repeats)
    if (!flag('tip_flashlight')) { setFlag('tip_flashlight'); saveGame(); ui.pickup('Press F to turn on your flashlight.', 7000, 'tip-top'); }
  });
  inter.on('elev_btn', () => { if (!flag('ending')) { setFlag('ending'); Cine.elevatorEnding(g); } });

  // ------------------------------------------------------------ hiding
  g.lockerIn = null;
  const hideAt = (id) => {
    const L = w.lockers.find((l) => l.id === id); if (!L) return;
    g.lockerIn = L; g.player.hidden = true; g.player.pos.x = L.x; g.player.pos.z = L.z; g.player.yaw = L.yaw; g.player.pitch = 0; g.player.vx = g.player.vz = 0; g.player.crouch = 0;
    g.player.noise = 0; audio.clunk(L.x, L.z); ui.hiding(true); ui.prompt(null);
    w.interacts.forEach((it) => { if (it.id.startsWith('locker_')) it.label = 'Leave the locker'; });
  };
  const leave = () => {
    const L = g.lockerIn; if (!L) return;
    g.player.hidden = false; g.lockerIn = null; g.player.teleport(L.x + L.dirx * 1.1, L.z + L.dirz * 1.1, L.yaw, 0);
    audio.clunk(L.x, L.z); ui.hiding(false);
    w.interacts.forEach((it) => { if (it.id.startsWith('locker_')) it.label = 'Hide in the locker'; });
  };
  g.leaveLocker = leave;
  const regLocker = (id) => {
    inter.canUse[id] = () => g.lockerIn ? (g.lockerIn.id === id) : true;
    inter.on(id, () => {
      if (g.lockerIn) {
        // freight-lift scene: Yacin waits until the Rabbit has actually left the room (safety valve after 60 s)
        if (flag('call_started') && !flag('ending') && g.ai.active && g.ai.pos.z <= -104 && (g.roomHideT || 0) < 60) { g.say('Not yet...', 1200, 'Yacin', { rate: 1.1 }); return; }
        leave(); return;
      }
      if (g.ai.active && g.ai.state === S.CHASE && g.ai.hasLOS && g.ai.dist < 28) { g.say("He's watching me. Not now!", 2200, 'Yacin', { rate: 1.2 }); return; }
      hideAt(id);
    });
  };
  g.regLocker = regLocker; g.hideAt = hideAt;
  for (const id of ['locker_hall', 'locker_res', 'locker_c1', 'locker_c3']) regLocker(id);
}

// -------------------------------------------------------------------------------- per-frame story triggers
export function storyTick(g, dt) {
  const { player: p, world: w, ai, ui, audio } = g;
  g.t += dt;
  const px = p.pos.x, pz = p.pos.z;

  if (flag('power1') && !flag('hall_entered') && w.zone === 'hall') { setFlag('hall_entered'); g.setObjective('fuse'); g.checkpoint(0, -12, Math.PI, 'hall'); g.say('Enormous. And still warm... like it never stopped.', 4200, 'Yacin'); }

  // blackout: the player must switch the flashlight on; Grin appears at the end of the passage
  if (flag('blackout') && !flag('grin_staged') && p.flashlightOn) {
    setFlag('grin_staged');
    setTimeout(() => { audio.sting(); ai.spawn(-31.4, -22.5, -Math.PI / 2, S.IDLE); ai.frozen = true; g.grin.setMode('idle'); g.sighting = { seen: 0, lookedAway: 0, done: false }; }, 1800);
  }
  if (g.sighting && !g.sighting.done) {
    const s = g.sighting, gx = ai.pos.x, gz = ai.pos.z, dx = gx - px, dz = gz - pz, d = Math.hypot(dx, dz) || 1;
    const f = p.forward(), dot = (f.x * dx + f.z * dz) / d;
    const clear = !w.col.blocked(px, p.eyeY(), pz, gx, 2.0, gz, ['nomonster', 'glass', 'rail']);
    if (clear && d < 24 && dot > 0.9) { s.seen += dt; if (s.seen > 0.12 && !s.stung) { s.stung = true; w.fixtures.forEach((f2) => { if (f2.emergency) f2.surge = w.time + 0.5; }); audio.monsterSound('low', gx, gz); } }
    if (s.seen > 1.4 && dot < 0.55) s.lookedAway += dt; else if (dot > 0.7) s.lookedAway = 0;
    if (s.seen > 1.4 && s.lookedAway > 0.2 || s.seen > 6.5 || (d < 6 && clear)) {
      s.done = true; if (s.seen > 6.5 || d < 6) { p.toggleFlashlight(false); setTimeout(() => p.toggleFlashlight(true), 450); }
      ai.despawn(); setFlag('sighted'); g.setObjective('escape');
      setTimeout(() => g.say("Where did it go? ... Don't think. Move.", 3500, 'Yacin', { pitch: 0.85 }), 900);
    }
  }
  // the chase starts when Yacin leaves the passage and steps into the hall
  if (flag('sighted') && !flag('chase_started') && w.zone === 'hall' && px > -27.5) {
    setFlag('chase_started'); startChase(g);
  }
  // security shutter closes behind the player
  if (flag('sec1_open') && !flag('sec1_closed') && !flag('l1_reached') && pz < -62.2) { setFlag('sec1_closed'); setFlag('l1_reached'); w.sec1Sealed = true; g.setObjective('lower'); g.closeSecAt = g.t + 0.7; g.checkpoint(0, -66, Math.PI, 'corridor'); }
  if (g.closeSecAt && g.t >= g.closeSecAt) { g.closeSecAt = 0; w.setDoor('sec1', false); audio.doorSound('shutter', 0, -60); }
  // crouch hint
  if (pz < -67 && pz > -70.5 && Math.abs(px) < 2 && p.crouch < 0.5 && !flag('crouch_hint') && flag('sec1_open')) { setFlag('crouch_hint'); g.say('Too low to walk under. Crouch! (CTRL or C)', 3500, 'Yacin', { rate: 1.15 }); }
  if (px > 20 && pz < -79 && pz > -83 && !flag('cp_press')) { setFlag('cp_press'); g.checkpoint(24, -82, 0, 'press'); }
  // hydraulic press
  const pr = w.hazards.press;
  // only while the moving head really is above the player: inside the head's footprint and lower than the player's head
  if (pr && !p.dead && px > pr.x0 && px < pr.x1 && pz > -83.5 && pz < -78.5 && pr.lethal && p.y + p.height() > pr.bottom) g.die('press');
  // heartbeat while hiding with the monster close
  if (p.hidden && ai.active && ai.dist < 4) { g.heartT = (g.heartT || 0) - dt; if (g.heartT <= 0) { audio.heart(); g.heartT = 0.85; } }
  // the freight elevator is now the end of a longer road: see puzzles2.js (power, key, call, final chase)
}

export function startChase(g) {
  const { ai, audio, player } = g;
  audio.monsterSound('roar', 22.9, -11);
  g.shake(0.4);
  ai.spawn(22.9, -11, -Math.PI / 2, S.SUSPICIOUS);
  ai.stimulus = { x: player.pos.x, z: player.pos.z };
  g.setObjective('escape');
}
