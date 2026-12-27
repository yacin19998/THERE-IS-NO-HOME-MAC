// Chapter 1 expansion: the lower corridors. Four new wings hang off the existing corridor system:
//   staff lounge (clues, hidden keycard), security office (keypad door), toy testing gallery (symbol puzzle + dark chase),
//   generator room (keycard door, parts + wiring puzzle) and the lockdown shutter in front of the freight elevator.
// Coordinates: x east, y up, z south (the elevator is at z = -118).
import * as THREE from 'three';
import * as TX from './textures.js';
import { rnd } from './world.js';
import { teddy, doll, robot, blockPile, goods, mat } from './props.js';
import { crt, locker } from './level.js';
import { detailGeneratorPanel, buildLever, detailBoard, detailRelay } from './industrial.js';

const R2 = Math.PI / 2;
const ct = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return ct(c); }

function clockTex(hh, mm) {
  return canvasTex(256, 256, (x) => {
    x.fillStyle = '#d9d2bd'; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill();
    x.strokeStyle = '#222'; x.lineWidth = 8; x.stroke();
    x.fillStyle = '#222'; x.font = 'bold 26px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) x.fillText(String(i), 128 + Math.sin(i * Math.PI / 6) * 92, 128 - Math.cos(i * Math.PI / 6) * 92);
    const hand = (a, l, wd) => { x.lineWidth = wd; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); x.stroke(); };
    hand(((hh % 12) + mm / 60) * Math.PI / 6, 62, 9); hand(mm * Math.PI / 30, 92, 5);
    x.fillStyle = '#7a1c1c'; x.beginPath(); x.arc(128, 128, 8, 0, 7); x.fill();
    x.fillStyle = 'rgba(70,50,20,0.28)'; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 30, 2);
  });
}

// toy symbols used by the wake-up puzzle (drawn once, reused on buttons and on the plaque)
export function symbolTex(kind, lit = false) {
  const col = { sun: '#f0c53a', moon: '#9fb6e8', heart: '#e0485a', star: '#f4e27a' }[kind];
  return canvasTex(128, 128, (x) => {
    x.fillStyle = lit ? '#1b1b1f' : '#0e0e10'; x.fillRect(0, 0, 128, 128);
    x.fillStyle = col; x.strokeStyle = col; x.lineWidth = 6;
    if (kind === 'sun') { x.beginPath(); x.arc(64, 64, 22, 0, 7); x.fill(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(64 + Math.cos(a) * 32, 64 + Math.sin(a) * 32); x.lineTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48); x.stroke(); } }
    else if (kind === 'moon') { x.beginPath(); x.arc(64, 64, 40, 0, 7); x.fill(); x.fillStyle = lit ? '#1b1b1f' : '#0e0e10'; x.beginPath(); x.arc(84, 56, 34, 0, 7); x.fill(); }
    else if (kind === 'heart') { x.beginPath(); x.moveTo(64, 100); x.bezierCurveTo(8, 60, 30, 14, 64, 44); x.bezierCurveTo(98, 14, 120, 60, 64, 100); x.fill(); }
    else { x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 20 : 46, a = -R2 + i * Math.PI / 5; x.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } x.closePath(); x.fill(); }
  });
}

// ---------------------------------------------------------------------------------------------------------------- lounge
function lounge(w) {
  const M = w.M; w.use('lounge');
  const wl = M.plasterYellow, cloth = M.paint(0x5c3d2e, 0.95), top = M.paint(0x3a2b1d, 0.55);
  w.floor(-20, -72, -2, -58, M.tile); w.ceil(-20, -72, -2, -58, 3.0, M.concreteDark);
  w.wallX(-20, -72, -58, [], 3, wl); w.wallZ(-58, -20, -2, [], 3, wl); w.wallZ(-72, -20, -2, [], 3, wl);
  // couch + low table
  w.box(-19.6, 0, -70.8, -17.4, 0.45, -67.8, cloth); w.box(-19.9, 0, -70.8, -19.6, 1.0, -67.8, cloth);
  w.box(-16.2, 0, -69.6, -14.6, 0.45, -68.4, M.wood);
  // two tables with chairs
  for (const [x, z] of [[-11, -66], [-7.2, -62]]) {
    w.box(x - 1.0, 0.72, z - 0.6, x + 1.0, 0.78, z + 0.6, M.wood); for (const [dx, dz] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]]) w.box(x + dx - 0.04, 0, z + dz - 0.04, x + dx + 0.04, 0.72, z + dz + 0.04, M.metal);
  }
  // vending machine, west wall
  w.box(-19.9, 0, -63.2, -18.8, 1.95, -61.4, M.paint(0x8a1f1f, 0.5, 0.4));
  const vm = new THREE.MeshStandardMaterial({ map: TX.screenTex(['PLAY-O-MAT', '', ' A1 A2 A3', ' B1 B2 B3', '', ' SOLD OUT'], '#ffb347'), emissive: 0xffa040, emissiveIntensity: 0.0, roughness: 0.4 }); vm.emissiveMap = vm.map; w.screens.push(vm);
  // product window (bottom of the face): four snacks in numbered coils, plus a faded service sticker. Same texture, drawn over its empty lower part.
  {
    const c = vm.map.image, x = c.getContext('2d'); x.textAlign = 'left';
    [['#2a6fd0', 'BERRY'], ['#2fa04a', 'LIME'], ['#c0392b', 'CHERRY'], ['#d9b520', 'LEMON']].forEach(([col, name], i) => {
      const px = 14 + i * 58;
      x.fillStyle = '#120c06'; x.fillRect(px - 4, 112, 52, 62);
      x.fillStyle = col; x.fillRect(px, 118, 44, 38); x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(px, 118, 44, 7); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(px, 150, 44, 6);
      x.fillStyle = '#f2e9d0'; x.font = 'bold 8px monospace'; x.fillText(name, px + 3, 140);
      x.strokeStyle = '#8a6a3a'; x.lineWidth = 1; x.beginPath(); x.moveTo(px - 2, 160); x.lineTo(px + 46, 160); x.stroke();
      x.fillStyle = '#ffb347'; x.font = 'bold 13px monospace'; x.fillText(String(i + 1), px + 17, 172);
    });
    x.fillStyle = '#8a6a3a'; x.font = '9px monospace'; x.fillText('SERVICE: COILS = R-2 PINS', 14, 185);
    x.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 111; y < 192; y += 3) x.fillRect(0, y, 256, 1);   // same scanlines as the rest of the face
    vm.map.needsUpdate = true;
  }
  w.plane(-18.78, 1.25, -62.3, 0.9, 1.3, vm, { ry: R2 });
  // lockers on the hall-side wall: the one at the end is where Aml hid
  locker(w, 'locker_lounge', -3.1, -58.55, 0, -1);
  for (const x of [-4.0, -4.8, -5.6]) w.box(x - 0.35, 0, -58.9, x + 0.35, 2.0, -58.2, M.paint(0x4a5a4a, 0.6, 0.4));
  // kids' drawings pinned on the lockers side
  w.decal(ct(TX.docImage('drawing')), -9, 1.7, -58.24, 0.9, 0.6, Math.PI);
  // west shelf with the teddy that hides the keycard
  w.box(-19.8, 0, -67.2, -19.1, 0.95, -65.0, M.wood);
  const bt = teddy(w, w.cur, -19.45, 1.0, -66.1, 0.8, 0x9a6a3a, R2, false); w.registerItem('teddy_card', bt);
  w.addInteract('teddy_card', 'Search the teddy bear', -19.45, 1.35, -66.1, 1.0, 1.0, 1.4, { range: 3 });
  // wall clock stopped at 11:45 (the same time the log gives in 24-hour time)
  w.decal(clockTex(11, 45), -10, 2.35, -71.76, 0.7, 0.7, 0);
  // notice board (south wall): crossed-out note
  const board = canvasTex(256, 160, (x) => { x.fillStyle = '#7a5a3a'; x.fillRect(0, 0, 256, 160); for (let i = 0; i < 9; i++) { x.fillStyle = ['#e8e2cf', '#d9c89a', '#cdd8c8'][i % 3]; x.fillRect(12 + (i % 5) * 48, 12 + Math.floor(i / 5) * 68, 38, 52); } x.fillStyle = '#b01c1c'; x.font = 'bold 22px Comic Sans MS, cursive'; x.fillText('1017 ?', 130, 100); });
  w.decal(board, -14.5, 1.7, -71.76, 2.0, 1.25, 0);
  w.addInteract('note_crossed', 'Read the pinned note', -14.5, 1.7, -71.5, 1.6, 1.2, 1.0, { range: 3 });
  // documents on the tables
  w.deco(-11.4, 0.78, -66.2, -11.0, 0.785, -65.8, M.paint(0xcfc7a8, 0.9), { cast: false });
  w.addInteract('log_incident', 'Read the night security log', -11.2, 0.9, -66.0, 0.9, 0.5, 0.9, { range: 3.2 });
  w.deco(-7.6, 0.78, -62.2, -7.2, 0.785, -61.8, M.paint(0xd8d0b0, 0.9), { cast: false });
  w.addInteract('note_diary', 'Read the handwritten notes', -7.4, 0.9, -62.0, 0.9, 0.5, 0.9, { range: 3.2 });
  // toys: unsettling
  teddy(w, w.cur, -12, 0.78, -66.4, 0.7, 0x6a8a9a, 0.4, true); doll(w, w.cur, -7.8, 0.78, -61.4, 0.7, 0x7a2f3a, 2.8, true);
  w.decal(TX.posterTex(1), -19.88, 2.2, -69.4, 1.0, 1.5, R2);
  blockPile(w.cur, -15.4, 0.45, -69.0, 8, 0.25, 0.1);
  // lights
  w.fixture(-10, 2.9, -65, { req: 2, I: 22, dist: 9, broken: true }); w.fixture(-6, 2.9, -62, { req: 2, I: 22, dist: 9 });
  w.fixture(-17, 2.9, -63, { emergency: true, I: 16, dist: 10, color: 0xff2a1a, len: 0.4, em: 3 }); w.fixture(-6, 2.9, -69, { emergency: true, I: 14, dist: 9, color: 0xff2a1a, len: 0.4, em: 3 });
  w.drips.push([-9, -69]);
}

// ---------------------------------------------------------------------------------------------------------------- security office
function securityOffice(w) {
  const M = w.M; w.use('sec');
  const wl = M.plasterTeal;
  w.floor(-16, -84, -2, -74, M.concreteDark); w.ceil(-16, -84, -2, -74, 3.0, M.concreteDark);
  w.wallX(-16, -84, -74, [], 3, wl); w.wallZ(-84, -16, -2, [], 3, wl); w.wallZ(-74, -16, -2, [], 3, wl);
  // door (slides into the wall) + keypad on the corridor side
  w.use('cor');
  w.addDoor('secoff', 'slide', [-2.15, 0, -82, -1.85, 2.7, -79], M.paint(0x3a4044, 0.5, 0.7), { axis: 'z', dist: 3.1, speed: 0.6 });
  w.box(-1.8, 1.0, -78.85, -1.58, 1.55, -78.25, M.paint(0x24272a, 0.5, 0.6), { collide: false });
  const pad = new THREE.MeshStandardMaterial({ map: TX.screenTex(['SECURITY', '', 'ENTER CODE', '[ _ _ _ _ ]'], '#ffb347'), emissive: 0xffa040, emissiveIntensity: 0.5, roughness: 0.3 }); pad.emissiveMap = pad.map;
  w.plane(-1.565, 1.35, -78.55, 0.42, 0.3, pad, { ry: R2 }); w.keypadScreen = pad;
  const kl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xff2200, emissiveIntensity: 1 })); kl.position.set(-1.57, 1.5, -78.55); w.cur.add(kl); w.keypadLamp = kl;
  w.addInteract('keypad_sec', 'Use the keypad', -1.5, 1.3, -78.55, 1.1, 1.0, 1.2, { range: 2.8 });
  w.decal(TX.warningTex('SECURITY', 'OFFICE'), -1.78, 2.1, -80.5, 0.9, 0.68, R2);
  w.use('sec');
  // desk + monitors (west)
  w.box(-15.8, 0, -83, -14.6, 0.85, -76.2, M.wood);
  crt(w, -15.2, 0.85, -81.8, R2, ['CAM 04 GALLERY', 'NO SIGNAL']); crt(w, -15.2, 0.85, -79.4, R2, ['CAM 07 CORRIDOR B', 'MOTION: 1']); crt(w, -15.2, 0.85, -77.0, R2, ['CAM 02 HALL 2', 'OFFLINE']);
  // workbench with the control board
  w.box(-10.5, 0, -83.8, -6.5, 0.85, -82.2, M.wood);
  const pcb = new THREE.Group(); pcb.position.set(-8.6, 0.88, -83.0); w.cur.add(pcb);
  pcb.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.18), M.paint(0x1f6a3a, 0.5, 0.2)));
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.05), M.black); c.position.set(-0.09 + i * 0.045, 0.02, (i % 2 ? 0.03 : -0.03)); pcb.add(c); }
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.04), new THREE.MeshBasicMaterial({ map: TX.signTex('CB-7', { w: 128, h: 48, bg: '#ddd', fg: '#111', font: 'bold 34px Arial' }) })); lbl.rotation.x = -R2; lbl.position.set(0.05, 0.0125, 0.05); pcb.add(lbl);
  detailBoard(pcb, M);
  w.registerItem('ctrl_board', pcb); w.addInteract('ctrl_board', 'Take the control board (CB-7)', -8.6, 0.95, -83.0, 0.9, 0.5, 0.9, { range: 3 });
  // key hook board (north wall) with the elevator override key
  w.deco(-11.5, 1.1, -74.4, -8.5, 1.9, -74.2, M.paint(0x5a4a3a, 0.9), { cast: false });
  for (let i = 0; i < 4; i++) w.deco(-11.1 + i * 0.7, 1.55, -74.45, -11.07 + i * 0.7, 1.6, -74.4, M.metal);
  const key = new THREE.Group(); key.position.set(-10.0, 1.45, -74.5); w.cur.add(key);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.01), M.paint(0xb99a3a, 0.3, 0.9)); key.add(kb);
  const kr = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 12), M.paint(0xb99a3a, 0.3, 0.9)); kr.position.y = 0.07; key.add(kr);
  w.registerItem('elev_key', key); w.addInteract('elev_key', 'Take the elevator override key', -10.0, 1.4, -74.5, 1.0, 0.7, 0.8, { range: 3 });
  w.decal(TX.signTex('FREIGHT LIFT', { w: 256, h: 64, bg: '#5a4a3a', fg: '#1b1510', font: 'bold 38px Arial' }), -10.0, 1.72, -74.39, 0.34, 0.085, Math.PI);
  // file on the table
  w.box(-6.2, 0, -79.8, -4.2, 0.85, -78.0, M.wood);
  w.deco(-5.9, 0.85, -79.7, -5.55, 0.855, -79.3, M.paint(0xd8d0b0, 0.9), { cast: false });
  w.addInteract('subject_002', 'Read the file', -5.75, 0.95, -79.5, 0.8, 0.5, 0.8, { range: 3 });
  locker(w, 'locker_sec', -15.47, -75.2, 1, 0);
  teddy(w, w.cur, -3.2, 0, -82.8, 0.9, 0x5a4a6a, -R2, true);
  w.fixture(-9, 2.9, -79, { req: 2, I: 24, dist: 9 }); w.fixture(-9, 2.9, -76, { emergency: true, I: 14, dist: 9, color: 0xff2a1a, len: 0.4, em: 3 });
  w.fixture(-13, 2.9, -81, { emergency: true, I: 14, dist: 9, color: 0xff2a1a, len: 0.4, em: 3 });
}

// ---------------------------------------------------------------------------------------------------------------- testing gallery
function rack(w, x0, z0, x1, z1, h = 2.2, toys = true) {
  const M = w.M;
  w.box(x0, 0, z0, x1, h, z1, M.paint(0x2c3a4a, 0.55, 0.5), { tag: 'shelf' });
  if (toys) {
    const items = []; const along = (x1 - x0) > (z1 - z0);
    for (let i = 0; i < 6; i++) { const t = 0.25 + i * 0.5; const px = along ? x0 + t : (x0 + x1) / 2, pz = along ? (z0 + z1) / 2 : z0 + t; if ((along ? px : pz) > (along ? x1 : z1) - 0.2) break; items.push([px, h + 0.12, pz, 0.28, 0.22, 0.28, rnd() * 0.5]); }
    goods(w.cur, items);
  }
}

function gallery(w) {
  const M = w.M; w.use('gal');
  const wl = M.concreteDark;
  w.floor(2, -78, 28, -54, M.concrete); w.ceil(2, -78, 28, -54, 3.0, wl);
  w.wallZ(-54, 2, 28, [], 3, wl); w.wallX(28, -78, -54, [], 3, wl);
  // booth (central block): door in its south wall, east of the collapsing rack
  w.wallZ(-72, 9, 21, [[17.5, 20.5]], 3, M.plasterTeal); w.wallZ(-60, 9, 21, [], 3, M.plasterTeal);
  w.wallX(9, -72, -60, [], 3, M.plasterTeal); w.wallX(21, -72, -60, [], 3, M.plasterTeal);
  w.floor(9, -72, 21, -60, M.tile, 0.003);   // 3 mm above the gallery floor: both tops were at y=0 over 144 m2, so the two floors z-fought (flickering stripes) inside the booth
  w.decal(TX.signTex('TOY TESTING GALLERY', { w: 1024, h: 160, bg: '#14161a', fg: '#e6bd4a', font: 'bold 82px Arial Black, sans-serif' }), 13, 2.3, -72.22, 5.2, 0.8, Math.PI);
  // ---- doors: entrance (east, starts open), emergency exit (west, closed), and the rack that collapses when the lights die
  w.use('cor');
  w.addDoor('gal_in', 'slide', [20, 0, -78.15, 23, 2.7, -77.85], M.paint(0x4a5258, 0.5, 0.7), { axis: 'x', dist: 3.1, speed: 1.6 });
  w.addDoor('gal_out', 'slide', [5, 0, -78.15, 8, 2.7, -77.85], M.paint(0x2a5a3a, 0.5, 0.7), { axis: 'x', dist: -3.1, speed: 1.2,
    // the red push bar is part of the leaf: it is a child of the door group, so it slides with the door (it used to be a static box left floating in the doorway)
    extra: (dg) => { const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.12), M.paint(0xb23b2f, 0.5, 0.5)); bar.position.set(6.5, 1.06, -77.74); bar.castShadow = true; bar.receiveShadow = true; dg.add(bar); } });
  w.snapDoor('gal_in', true);
  w.use('gal');
  const block = w.addDoor('gal_block', 'lift', [14, 0, -78, 16, 3.0, -72], M.paint(0x3a3d40, 0.6, 0.6), {
    dist: -3.1, speed: 3.2,
    extra: (g) => { for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.8 + rnd(), 0.3, 1.2 + rnd() * 0.5), M.wood); b.position.set(15 + (rnd() - 0.5) * 0.5, 0.2 + i * 0.4, -75 + (rnd() - 0.5) * 3.2); b.rotation.y = (rnd() - 0.5) * 0.9; b.castShadow = true; g.add(b); } },
  });
  w.snapDoor('gal_block', true);
  // exit sign (emergency exit, glows green in the dark) + hold-to-open bar
  const ex = TX.signTex('EXIT', { w: 256, h: 96, bg: '#04230e', fg: '#44ff7a', font: 'bold 72px Arial' });
  const exm = new THREE.MeshStandardMaterial({ map: ex, emissive: 0x33ff66, emissiveMap: ex, emissiveIntensity: 1.1, roughness: 0.4 });
  w.plane(6.5, 2.55, -77.78, 1.0, 0.38, exm, {});
  w.addInteract('gal_exit', 'Hold to push the emergency bar', 6.5, 1.4, -77.5, 3.0, 2.8, 1.0, { hold: 0.7, range: 2.6 }); // full door height (0-2.8): the old 0.65-1.45 box ignored aim at the upper door and the EXIT sign
  // ---- booth: symbol console, plaque, cabinet
  const podium = w.box(11.5, 0, -62.6, 18.5, 1.0, -61.2, M.paint(0x3a4044, 0.5, 0.6));
  w.deco(11.4, 1.0, -62.7, 18.6, 1.05, -61.1, M.paint(0x2a2c2e, 0.5, 0.6));
  w.symbols = {};
  const kinds = ['sun', 'moon', 'heart', 'star'];
  kinds.forEach((k, i) => {
    const x = 12.5 + i * 1.5;
    const bm = new THREE.MeshStandardMaterial({ map: symbolTex(k, false), emissive: 0xffffff, emissiveMap: symbolTex(k, true), emissiveIntensity: 0.0, roughness: 0.45 });
    const btn = w.mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.12, 20), M.paint(0x1b1b1f, 0.5, 0.3), x, 1.08, -61.9, {});
    const cap = w.mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 20), bm, x, 1.15, -61.9, { dynamic: true });
    w.symbols[k] = { cap, mat: bm, x };
    w.addInteract('sym_' + k, 'Press the ' + k, x, 1.15, -61.9, 0.9, 0.6, 0.9, { range: 2.8 });
  });
  w.decal(TX.blueprintTex(), 10.6, 1.9, -60.22, 1.6, 1.2, Math.PI);
  w.decal(TX.signTex('THE WAKE-UP SONG', { w: 256, h: 96, bg: '#d8cfb0', fg: '#231d14', font: 'bold 34px Arial' }), 18.4, 1.6, -60.22, 0.9, 0.34, Math.PI);
  w.addInteract('rhyme_gallery', 'Read the plaque', 18.4, 1.55, -60.3, 1.2, 0.8, 1.0, { range: 3.2 });
  // toy cabinet holding the relay (locked until the console is solved)
  w.box(19.9, 0, -68.2, 20.8, 0.3, -65.0, M.metal); // glass cabinet: fixed back / side / top panes plus two hinged front doors (they unlock and swing open when the sleepers puzzle is solved)
  for (const [a, b, c, d, e, f] of [[20.77, 0.3, -68.2, 20.8, 2.0, -65.0], [19.9, 0.3, -68.2, 20.8, 2.0, -68.17], [19.9, 0.3, -65.03, 20.8, 2.0, -65.0], [19.9, 1.97, -68.2, 20.8, 2.0, -65.0]]) w.deco(a, b, c, d, e, f, M.glass, { cast: false });
  w.col.add(19.9, 0.3, -68.2, 20.8, 2.0, -65.0, 'glass');
  { const at = (m, x, y, z) => { m.position.set(x, y, z); return m; }, frame = M.paint(0x3a3f44, 0.45, 0.7), mk = (pz, dir) => { const g = new THREE.Group(); g.position.set(19.9, 0, pz); w.cur.add(g);
      g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.7, 1.6), M.glass), 0, 1.15, dir * 0.8));
      for (const y of [0.3, 2.0]) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 1.6), frame), 0, y, dir * 0.8));
      g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.74, 0.04), frame), 0, 1.15, dir * 1.6));
      return g; };
    const dl = mk(-68.2, 1), dr = mk(-65.0, -1);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.22), new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xff2200, emissiveIntensity: 0.8 })); latch.position.set(19.87, 1.15, -66.5); w.cur.add(latch);
    w.cabinet = { dl, dr, latch, open: 0, target: 0 }; }
  // relay on a small display stand, slightly to one side of the cabinet
  { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.97, 14), M.paint(0x30363c, 0.5, 0.6)); st.position.set(20.1, 0.785, -66.6); w.cur.add(st);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 18), M.paint(0x8a7a52, 0.4, 0.8)); top.position.set(20.1, 1.285, -66.6); w.cur.add(top); }
  teddy(w, w.cur, 20.35, 0.3, -66.0, 0.9, 0x6a8a9a, -R2); doll(w, w.cur, 20.35, 0.3, -67.3, 0.9, 0x7a2f3a, -R2);
  const relay = new THREE.Group(); relay.position.set(20.1, 1.35, -66.6); w.cur.add(relay);
  relay.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.1), M.paint(0x2c3e5a, 0.5, 0.4)));
  const rl = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.05), new THREE.MeshBasicMaterial({ map: TX.signTex('R-2', { w: 128, h: 64, bg: '#ddd', fg: '#111', font: 'bold 44px Arial' }) })); rl.position.z = 0.051; relay.add(rl);
  detailRelay(relay, M);
  relay.visible = true; w.registerItem('relay', relay);   // on its stand from the start; the puzzle only unlocks the cabinet
  w.addInteract('relay', 'Take the relay (R-2)', 20.1, 1.35, -66.6, 1.0, 0.8, 1.2, { range: 3 }); w.setInteract('relay', false);
  w.cabinetGlass = null;
  // ---- ring decoration and cover
  for (const r of [[2.3, -70, 3.0, -66], [5.2, -64, 5.9, -62], [24.2, -69, 25.0, -65], [24.2, -64, 25.0, -62], [6, -58.1, 10, -57.3], [21.5, -58.8, 24, -58.0], [14.5, -57.4, 17.5, -56.6], [24.5, -77.7, 27.5, -76.9], [10, -77.6, 12.5, -76.8], [2.3, -77.7, 4.0, -77.0]]) rack(w, ...r);
  locker(w, 'locker_gal', 27.45, -58.4, -1, 0);
  teddy(w, w.cur, 6.9, 0, -72.6, 1.1, 0x7a5a3a, 0.4, true); robot(w.cur, 26.4, 0, -73.5, 1.0, 0xb23b2f, 2.4); doll(w, w.cur, 3.6, 0, -66.8, 1.2, 0x5a3a6a, R2, true);
  blockPile(w.cur, 24, 0, -59.2, 16, 0.5, 0.12);
  w.decal(TX.warningTex('TESTING', 'DO NOT RUN'), 27.78, 1.9, -66, 0.9, 0.68, -R2);
  w.decal(TX.warningTex('EMERGENCY EXIT', '-> WEST'), 21.5, 2.2, -77.78, 0.9, 0.68, 0);
  // ---- lights
  for (const [x, z] of [[6, -66], [14, -57], [24.5, -66], [24, -75]]) w.fixture(x, 2.9, z, { req: 2, I: 24, dist: 10, broken: (x + z) % 3 === 0 });
  for (const [x, z] of [[5, -74], [15, -75], [26, -60], [8, -60]]) w.fixture(x, 2.85, z, { emergency: true, I: 14, dist: 9, color: 0xff2a1a, len: 0.4, em: 3 });
  w.fixture(15, 2.9, -66, { req: 2, I: 26, dist: 10 });   // booth
  w.drips.push([10, -56]);
}

// ---------------------------------------------------------------------------------------------------------------- generator room
function generatorRoom(w) {
  const M = w.M; w.use('gen');
  const wl = M.concreteDark;
  w.floor(-2, -104, 22, -84, M.metal); w.ceil(-2, -104, 22, -84, 3.4, wl);
  w.wallX(-2, -104, -84, [], 3.4, wl); w.wallZ(-104, -2, 22, [], 3.4, wl); // east side of the room is the existing x=22 wall
  // keycard door (slides into the wall) with the reader on the corridor side
  w.use('cor');
  w.addDoor('gen', 'slide', [7, 0, -84.15, 10, 2.7, -83.85], M.paint(0x5a3030, 0.5, 0.7), { axis: 'x', dist: 3.1, speed: 0.7 });
  w.box(5.8, 1.0, -83.84, 6.5, 1.55, -83.62, M.paint(0x24272a, 0.5, 0.6), { collide: false });
  const rm = new THREE.MeshStandardMaterial({ map: TX.screenTex(['GENERATOR', 'LEVEL 2 ACCESS', '', 'SWIPE CARD'], '#ffb347'), emissive: 0xffa040, emissiveIntensity: 0.5, roughness: 0.3 }); rm.emissiveMap = rm.map;
  w.plane(6.15, 1.35, -83.6, 0.5, 0.3, rm, {}); w.readerScreen = rm;
  const rl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xff2200, emissiveIntensity: 1 })); rl.position.set(6.4, 1.5, -83.6); w.cur.add(rl); w.readerLamp = rl;
  w.addInteract('gen_reader', 'Use the keycard reader', 6.15, 1.3, -83.6, 1.2, 1.0, 1.2, { range: 2.8 });
  w.decal(TX.warningTex('GENERATOR', 'ROOM 1'), 8.5, 2.35, -83.78, 0.9, 0.68, 0);
  w.use('gen');
  // the generator
  w.box(7, 0, -100, 14, 2.3, -95, M.paint(0x2e4a3a, 0.55, 0.4)); w.deco(6.9, 2.3, -100.1, 14.1, 2.5, -94.9, M.metal);
  for (const x of [8.5, 10.5, 12.5]) w.cyl(x, 2.5, -97.5, 0.35, 0.5, M.metal, {});
  w.cyl(7.6, 0, -94.5, 0.25, 2.8, M.rust, { collide: false }); w.mesh(new THREE.CylinderGeometry(0.2, 0.2, 14, 8), M.rust, 10.5, 3.1, -102, { rz: R2 });
  w.decal(TX.warningTex('DANGER', 'DO NOT START'), 10.5, 1.4, -94.88, 0.9, 0.68, 0);
  // control panel, east wall: board slot A, relay slot B, wiring terminals
  w.box(21.4, 0.9, -93.2, 21.8, 2.3, -90.0, M.paint(0x4a5258, 0.5, 0.6));
  const slotA = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xff2200, emissiveIntensity: 0.6 })); slotA.position.set(21.37, 1.9, -92.5); w.cur.add(slotA);
  const slotB = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xff2200, emissiveIntensity: 0.6 })); slotB.position.set(21.37, 1.9, -91.5); w.cur.add(slotB);
  w.genSlots = { A: slotA, B: slotB };
  const seatedA = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.22), M.paint(0x1f6a3a, 0.5, 0.2)); seatedA.position.set(21.34, 1.9, -92.5); seatedA.visible = false; w.cur.add(seatedA);
  const seatedB = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.14), M.paint(0x2c3e5a, 0.5, 0.4)); seatedB.position.set(21.34, 1.9, -91.5); seatedB.visible = false; w.cur.add(seatedB);
  w.genSeated = { A: seatedA, B: seatedB };
  const wires = [0xc0392b, 0x2a6fd0, 0xd9b520, 0x2fa04a];
  wires.forEach((c, i) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }); const t = w.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 6), m, 21.34, 1.3, -92.9 + i * 0.38, { rx: 0.2 + i * 0.1 }); });
  detailGeneratorPanel(w);
  w.addInteract('gen_panel', 'Inspect the generator control panel', 21.2, 1.7, -91.6, 1.3, 1.6, 3.4, { range: 3.2 });
  // start lever (enabled after the wiring is right)
  const lg = new THREE.Group(); lg.position.set(21.3, 1.0, -89.2); w.cur.add(lg);
  w.genLever = buildLever(w, lg);   // visual only: same group position, the game still rotates w.genLever about z (-0.7 rest, 0.7 thrown)
  w.addInteract('gen_start', 'Hold to start the generator', 21.0, 1.0, -89.2, 0.9, 0.7, 0.9, { hold: 1.6, range: 3 }); w.setInteract('gen_start', false);
  // sheets
  w.box(20.0, 0, -88.4, 21.6, 0.9, -86.4, M.wood);
  w.deco(20.6, 0.9, -87.8, 21.0, 0.905, -87.4, M.paint(0xd8d0b0, 0.9), { cast: false });
  w.addInteract('wiring_gen', 'Read the restart sheet', 20.8, 1.0, -87.6, 0.9, 0.5, 0.9, { range: 3.2 });
  // cover: columns, drums, crates, a locker
  for (const [x, z] of [[3, -92], [3, -99], [17, -99], [17, -93]]) { w.box(x - 0.5, 0, z - 0.5, x + 0.5, 3.4, z + 0.5, M.concrete); }
  for (const [x, z] of [[-1.0, -101], [0.2, -101.3], [19.5, -102], [-0.8, -88]]) w.cyl(x, 0, z, 0.4, 1.0, M.rust, { collide: true });
  w.box(11.5, 0, -90.5, 13.2, 1.0, -89.2, M.wood); w.box(4.5, 0, -102.5, 6.2, 1.0, -101.0, M.wood);
  locker(w, 'locker_gen', -1.475, -95, 1, 0);
  teddy(w, w.cur, 12.3, 1.0, -89.85, 0.8, 0x6a8a9a, 3.4, true);
  w.fixture(9, 3.3, -91, { req: 2, I: 28, dist: 12, broken: true }); w.fixture(15, 3.3, -91, { req: 2, I: 26, dist: 11 }); w.fixture(8, 3.3, -102, { req: 2, I: 26, dist: 11, broken: true });
  w.fixture(2, 3.2, -88, { emergency: true, I: 16, dist: 10, color: 0xff2a1a, len: 0.4, em: 3 }); w.fixture(18, 3.2, -88, { emergency: true, I: 16, dist: 10, color: 0xff2a1a, len: 0.4, em: 3 });
  w.fixture(10, 3.2, -102, { emergency: true, I: 16, dist: 10, color: 0xff2a1a, len: 0.4, em: 3 });
  w.drips.push([14, -92]);
}

// ---------------------------------------------------------------------------------------------------------------- lockdown shutter (S leg)
function lockdown(w) {
  const M = w.M; w.use('cor');
  w.addDoor('sec2', 'lift', [22, 0, -92.15, 28, 2.8, -91.85], M.paint(0x6a2a2a, 0.5, 0.6), { dist: 2.85, speed: 0.55 });
  w.deco(22, 2.8, -92.3, 28, 3.0, -91.7, M.metal);
  w.snapDoor('sec2', true);
  w.box(27.62, 1.0, -89.8, 27.8, 1.55, -89.2, M.paint(0x2a2c2e, 0.5, 0.6), { collide: false });
  const bl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xff2200, emissiveIntensity: 1 })); bl.position.set(27.58, 1.3, -89.5); w.cur.add(bl); w.sec2Lamp = bl;
  w.addInteract('btn_sec2', 'Hold to override the lockdown', 27.4, 1.25, -89.5, 1.2, 1.0, 1.4, { hold: 3.5, range: 2.8 }); w.setInteract('btn_sec2', false);
  w.decal(TX.warningTex('LOCKDOWN', 'DOOR 9'), 27.78, 1.9, -90.6, 0.9, 0.68, -R2);
}

// ---------------------------------------------------------------------------------------------------------------- navigation for the new wings
function nav2(w) {
  const n = w.nav;
  // lounge
  n.addNode('lg0', -6, -65.5); n.addNode('lg1', -9, -68.5); n.addNode('lg2', -14.5, -64.5); n.addNode('lg3', -10, -60.5);
  n.link('c3', 'lg0'); n.link('lg0', 'lg1'); n.link('lg1', 'lg2'); n.link('lg0', 'lg3');
  // security office (behind a keypad door)
  n.addNode('so0', -6, -81.5); n.addNode('so1', -11.5, -78.8);
  n.link('c5', 'so0', 'secoff'); n.link('so0', 'so1');
  // generator room (behind a keycard door)
  n.addNode('gp', 8.5, -81); n.addNode('gd', 8.5, -86.5); n.addNode('gn1', 8.5, -91); n.addNode('gn2', 4.8, -91); n.addNode('gn3', 4.8, -99.5); n.addNode('gn4', 10.5, -102.2); n.addNode('gn5', 15.5, -96.5); n.addNode('gn6', 15.5, -91);
  n.link('e0', 'gp'); n.link('gp', 'e1'); n.link('gp', 'gd', 'gen'); n.link('gd', 'gn1'); n.link('gn1', 'gn2'); n.link('gn2', 'gn3'); n.link('gn3', 'gn4'); n.addNode('gn4b', 15.2, -101.5); n.link('gn4', 'gn4b'); n.link('gn4b', 'gn5'); n.link('gn5', 'gn6'); n.link('gn6', 'gn1');
  // gallery ring: entrance (east) ... south aisle ... exit (west). The rack at x=14..16 splits the south aisle.
  n.addNode('gi', 21.5, -76.2); n.addNode('gse', 24.6, -74.2); n.addNode('gs2', 18.5, -75.2); n.addNode('gs1', 11.5, -75.2); n.addNode('gsw', 6.5, -75.2); n.addNode('gx', 6.5, -76.6);
  n.addNode('ge1', 26, -66.5); n.addNode('gne', 26, -56.2); n.addNode('gn_m', 15.5, -55.6); n.addNode('gn_w', 3.8, -55.8); n.addNode('gw1', 3.8, -66.5);
  n.addNode('gb0', 19, -74.5); n.addNode('gb1', 19, -69); n.addNode('gb2', 15.5, -65.5);
  n.link('e2', 'gi', 'gal_in'); n.link('gi', 'gs2'); n.link('gi', 'gse'); n.link('gs2', 'gse'); n.link('gs2', 'gs1', 'gal_block'); n.link('gs1', 'gsw'); n.link('gsw', 'gx'); n.link('e0', 'gx', 'gal_out');
  n.link('gse', 'ge1'); n.link('ge1', 'gne'); n.link('gne', 'gn_m'); n.link('gn_m', 'gn_w'); n.link('gn_w', 'gw1'); n.link('gw1', 'gsw');
  n.link('gs2', 'gb0'); n.link('gb0', 'gb1'); n.link('gb1', 'gb2');
  // freight-lift room (x 18..32, z -104..-114): only 'el' existed, so a target in a corner or behind one of the two columns (x 20.8..22 and 28..29.2, z -110.2..-109)
  // had no visible node and the Rabbit ran in place. A ring of waypoints around both columns and into every corner fixes the route.
  n.addNode('rN', 25, -105.4); n.addNode('rA', 19.2, -105.6); n.addNode('rB', 29.4, -105.4); n.addNode('rC', 19.8, -109.6); n.addNode('rD', 30.8, -109.6);
  n.addNode('rE', 19.8, -112.8); n.addNode('rF', 30.8, -112.8); n.addNode('rB2', 29.4, -108.3); n.addNode('rG', 25, -112.6);
  n.link('f2', 'rN'); n.link('rN', 'el'); n.link('rN', 'rA'); n.link('rN', 'rB'); n.link('rA', 'rC'); n.link('rB', 'rB2'); n.link('rB2', 'rD'); n.link('rC', 'rE'); n.link('rD', 'rF'); n.link('el', 'rG'); n.link('rE', 'rG'); n.link('rF', 'rG');
}

function elevLocker(w) { w.use('elev'); locker(w, 'locker_e', 18.525, -110.5, 1, 0); }

export function buildExpansion(w) {
  elevLocker(w); lounge(w); securityOffice(w); gallery(w); generatorRoom(w); lockdown(w); nav2(w);
  // ring: the east leg of the corridor connects to every wing; lockers outside the shutter are part of the first-half level
  w.zoneDark = {};
}
