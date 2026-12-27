// Level layout: exterior, reception, production hall, research room, corridors, elevator, nav graph.
// Coordinates: x east, y up, z south. The player starts at z=+46 and the elevator is at z=-118.
import * as THREE from 'three';
import * as TX from './textures.js';
import { rnd } from './world.js';
import { buildExpansion } from './level2.js';
import { buildWreck } from './car.js';
import { teddy, doll, robot, blockPile, headBin, goods, mat } from './props.js';

const ct = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const dummy = new THREE.Object3D();

export function inst(parent, geo, m, items, cast = false) {
  const im = new THREE.InstancedMesh(geo, m, items.length);
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    dummy.scale.set(it.sx, it.sy ?? it.sx, it.sz ?? it.sx); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    if (it.c !== undefined) im.setColorAt(i, new THREE.Color(it.c));
  });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.castShadow = cast; im.receiveShadow = true; parent.add(im); return im;
}
const R2 = Math.PI / 2;

// ------------------------------------------------------------------ helpers
export function crt(w, x, y, z, ry = 0, screenLines = null) {
  const M = w.M, g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; w.cur.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.45), M.cream); body.position.y = 0.2; g.add(body);
  const scr = new THREE.MeshStandardMaterial({ map: TX.screenTex(screenLines || ['C:\\> _', '', 'NO SIGNAL', '']), emissive: 0x88ffaa, emissiveMap: null, emissiveIntensity: 0, roughness: 0.3 });
  scr.emissiveMap = scr.map; w.screens.push(scr);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.27), scr); s.position.set(0, 0.22, 0.226); g.add(s);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.3), M.cream); base.position.set(0, 0.02, 0.35); g.add(base);
  return g;
}

export function locker(w, id, x, z, dirx, dirz) {
  // 0.7 wide, 0.65 deep, 2.0 high, door facing (dirx,dirz). (x,z) = centre of the footprint.
  const M = w.M, hw = dirx ? 0.325 : 0.35, hd = dirx ? 0.35 : 0.325;
  w.box(x - hw, 0, z - hd, x + hw, 2.0, z + hd, M.paint(0x4a5a4a, 0.6, 0.4));
  const fx = x + dirx * (hw + 0.005), fz = z + dirz * (hd + 0.005);
  for (let i = 0; i < 6; i++) {
    const s = w.deco(fx - (dirx ? 0.003 : 0.2), 1.45 + i * 0.07, fz - (dirz ? 0.003 : 0.2), fx + (dirx ? 0.003 : 0.2), 1.48 + i * 0.07, fz + (dirz ? 0.003 : 0.2), M.black);
  }
  w.addInteract(id, 'Hide in the locker', x + dirx * 0.7, 1.0, z + dirz * 0.7, dirx ? 1.0 : 1.2, 2.0, dirz ? 1.0 : 1.2, { range: 2.2 });
  w.lockers.push({ id, x, z, dirx, dirz, yaw: Math.atan2(-dirx, -dirz) });
}

export function shelf(w, x0, z0, x1, z1) {
  const M = w.M, steel = M.paint(0x2c4a7a, 0.55, 0.5), board = M.paint(0x6a6e70, 0.5, 0.7);
  w.cur.add(new THREE.Group());
  const px = [x0, x1 - 0.06], pz = [z0, (z0 + z1) / 2 - 0.03, z1 - 0.06];
  for (const a of px) for (const b of pz) w.deco(a, 0, b, a + 0.06, 3.6, b + 0.06, steel);
  const ys = [0.15, 1.2, 2.2, 3.2], items = [];
  for (const y of ys) {
    w.deco(x0, y, z0, x1, y + 0.05, z1, board, { cast: false });
    for (let z = z0 + 0.2; z < z1 - 0.3; z += 0.5 + rnd() * 0.4) {
      if (rnd() < 0.2) continue;
      const sx = (x1 - x0) * (0.5 + rnd() * 0.35), sy = 0.25 + rnd() * 0.5, sz = 0.3 + rnd() * 0.35;
      items.push([(x0 + x1) / 2 + (rnd() - 0.5) * 0.1, y + 0.05 + sy / 2, z, sx, sy, sz, (rnd() - 0.5) * 0.2]);
    }
  }
  goods(w.cur, items);
  w.col.add(x0, 0, z0, x1, 3.65, z1, 'shelf');
}

function conveyor(w, x0, x1, z0, z1, items = 10) {
  const M = w.M;
  w.box(x0, 0.6, z0, x0 + 0.12, 1.0, z1, M.metal, { collide: false });
  w.box(x1 - 0.12, 0.6, z0, x1, 1.0, z1, M.metal, { collide: false });
  w.deco(x0 + 0.12, 0.82, z0, x1 - 0.12, 0.9, z1, M.rubber, { cast: false });
  w.col.add(x0, 0, z0, x1, 0.95, z1, 'belt');
  const legs = []; for (let z = z0 + 0.3; z < z1; z += 2.2) { legs.push({ x: x0 + 0.1, y: 0.3, z, sx: 0.06, sy: 0.6, sz: 0.06 }, { x: x1 - 0.1, y: 0.3, z, sx: 0.06, sy: 0.6, sz: 0.06 }); }
  inst(w.cur, new THREE.BoxGeometry(1, 1, 1), M.paint(0x3a3d40, 0.6, 0.6), legs);
  const cols = [0xc94f3d, 0xe0b73a, 0x3f8f6b, 0x4a6fb5, 0xd97a2b, 0x8a5aa0];
  const list = []; for (let i = 0; i < items; i++) list.push({ x: (x0 + x1) / 2, y: 1.04, z: z0 + ((i + 0.5) / items) * (z1 - z0), sx: 1, sy: 1, sz: 1, c: cols[i % cols.length], ry: rnd() * 6 });
  const im = inst(w.cur, new THREE.CapsuleGeometry(0.1, 0.18, 3, 8), mat(0xffffff, 0.9), list.map((l) => ({ ...l, sx: 1.2 })), true);
  const len = z1 - z0;
  w.anim.push((dt) => {
    if (!w.beltsOn) return;
    for (const l of list) { l.z += dt * 0.55; if (l.z > z1 - 0.1) l.z -= len - 0.2; dummy.position.set(l.x, l.y, l.z); dummy.rotation.set(Math.PI / 2 * 0, l.ry, 0); dummy.scale.set(1.2, 1, 1); dummy.updateMatrix(); }
    list.forEach((l, i) => { dummy.position.set(l.x, l.y, l.z); dummy.rotation.set(0, l.ry, R2 * 0); dummy.scale.set(1.2, 1, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.instanceMatrix.needsUpdate = true;
  });
}

function arm(w, x, z, dir, phase) {
  const M = w.M, yellow = M.paint(0xc79a1e, 0.55, 0.3), dark = M.paint(0x2a2c2e, 0.5, 0.6);
  w.cyl(x, 0, z, 0.5, 1.0, yellow, { collide: true });
  const g = new THREE.Group(); g.position.set(x, 1.05, z); g.rotation.y = dir > 0 ? 0 : Math.PI; w.cur.add(g);
  const p1 = new THREE.Group(); g.add(p1);
  const up = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.26, 0.26), yellow); up.position.x = 0.9; up.castShadow = true; p1.add(up);
  const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.4, 12), dark); joint.rotation.x = R2; p1.add(joint);
  const p2 = new THREE.Group(); p2.position.x = 1.85; p1.add(p2);
  const fore = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 0.2), yellow); fore.position.x = 0.7; fore.castShadow = true; p2.add(fore);
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.05), dark); c.position.set(1.55, 0, s * 0.12); p2.add(c); }
  w.anim.push((dt, t) => {
    const k = w.beltsOn ? 1 : 0;
    g.rotation.y = (dir > 0 ? 0 : Math.PI) + k * Math.sin(t * 0.5 + phase) * 0.35;
    p1.rotation.z = -0.5 + k * Math.sin(t * 0.8 + phase) * 0.35;
    p2.rotation.z = -0.9 + k * Math.sin(t * 1.3 + phase) * 0.45;
  });
}

function table(w, x0, z0, x1, z1, withDrawing = false) {
  const M = w.M;
  w.box(x0, 0, z0, x1, 0.95, z1, M.wood);
  w.deco(x0 - 0.05, 0.95, z0 - 0.05, x1 + 0.05, 1.0, z1 + 0.05, M.paint(0x6d5a44, 0.7));
  const cx = (x0 + x1) / 2;
  teddy(w, w.cur, x0 + 0.5, 1.0, z0 + 0.45, 0.8, 0x9a7a52, 0.5);
  doll(w, w.cur, cx, 1.0, z0 + 0.6, 0.9, 0x3a5f8a, -0.6, true);
  robot(w.cur, x1 - 0.5, 1.0, z0 + 0.5, 0.9, 0xb23b2f, 0.3);
  headBin(w.cur, x1 - 0.9, 1.1, z1 - 0.3, 22);
  crt(w, cx, 1.0, z1 - 0.35, Math.PI, ['PIECEWORK', 'UNIT 4417', 'QUEUE: 212', 'STATUS: HALTED']);
}

// ------------------------------------------------------------------ exterior
function exterior(w) {
  const M = w.M; w.use('ext');
  w.deco(-140, -0.7, -140, 140, -0.06, 140, M.ground, { cast: false });
  w.deco(-44, -0.5, 10, 44, 0, 64, M.ground, { cast: false });
  w.deco(-12, -0.01, 10, 12, 0.02, 64, M.asphalt, { cast: false });
  const pm = new THREE.MeshStandardMaterial({ color: 0x070b11, roughness: 0.04, metalness: 0.2, envMapIntensity: 1 });
  for (const [x, z, a, b] of [[-5, 40, 4, 3], [6, 28, 5, 2.5], [-9, 22, 3, 4], [2, 54, 6, 3], [10, 44, 3, 2]]) w.plane(x, 0.035, z, a, b, pm, { rx: -R2 });

  // fence
  const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fx = fc.getContext('2d');
  fx.strokeStyle = '#a0a6ac'; fx.lineWidth = 2;
  for (let k = -64; k <= 64; k += 16) { fx.beginPath(); fx.moveTo(k, 0); fx.lineTo(k + 64, 64); fx.stroke(); fx.beginPath(); fx.moveTo(k, 64); fx.lineTo(k + 64, 0); fx.stroke(); }
  const ftex = new THREE.CanvasTexture(fc); ftex.wrapS = ftex.wrapT = THREE.RepeatWrapping;
  const fence = (cx, cz, len, ry) => {
    const t = ftex.clone(); t.needsUpdate = true; t.repeat.set(len / 0.8, 3);
    const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, color: 0x80868c, metalness: 0.5, roughness: 0.6 });
    w.plane(cx, 1.2, cz, len, 2.4, m, { ry });
  };
  fence(0, 64, 88, 0); fence(-44, 37, 54, R2); fence(44, 37, 54, R2);
  w.col.add(-44, 0, 63.8, 44, 3, 64.2, 'fence'); w.col.add(-44.2, 0, 10, -43.8, 3, 64, 'fence'); w.col.add(43.8, 0, 10, 44.2, 3, 64, 'fence');
  const posts = []; for (let x = -44; x <= 44; x += 5.5) posts.push({ x, y: 1.3, z: 64, sx: 0.06, sy: 2.6, sz: 0.06 });
  for (let z = 10; z <= 64; z += 6) posts.push({ x: -44, y: 1.3, z, sx: 0.06, sy: 2.6, sz: 0.06 }, { x: 44, y: 1.3, z, sx: 0.06, sy: 2.6, sz: 0.06 });
  inst(w.cur, new THREE.BoxGeometry(1, 1, 1), M.paint(0x4a4e52, 0.6, 0.6), posts);

  // building: facade wings + roof + giant sign
  w.box(-46, 0, -8, -16, 10, 10, M.plasterYellow); w.box(16, 0, -8, 46, 10, 10, M.plasterYellow);
  w.deco(-46, 10, -8, 46, 10.6, 10, M.concreteDark, { cast: false });
  const winA = new THREE.MeshBasicMaterial({ map: TX.windowTex(false), color: 0x222a38, side: THREE.DoubleSide });
  const winB = new THREE.MeshBasicMaterial({ map: TX.windowTex(true), color: 0x222a38, side: THREE.DoubleSide });
  w.winMats.push(winA, winB);
  [-43, -39, -35, -31, -27, -23, -19.5, 19.5, 23, 27, 31, 35, 39, 43].forEach((x, i) => w.plane(x, 5, 10.04, 2.2, 4.2, i % 3 ? winB : winA));
  [-43, -39, -35, -31, -27, -23, -19.5, 19.5, 23, 27, 31, 35, 39, 43].forEach((x, i) => w.plane(x, 1.6, 10.04, 2.2, 1.6, i % 2 ? winB : winA, { sx: 1 }));
  const sign = w.decal(TX.signTex('WONDERLAND', { w: 1024, h: 256, bg: '#141018', fg: '#f2c14e', font: 'bold 170px Impact, Arial Black, sans-serif', dead: [3, 7] }), 0, 12.9, 10.4, 40, 10, 0, { emissive: 0xffffff });
  for (const x of [-16, -6, 6, 16]) w.deco(x - 0.2, 10.6, 10.0, x + 0.2, 17, 10.3, M.rust);
  w.anim.push((dt, t) => { const k = Math.sin(t * 47) * Math.sin(t * 5.3); sign.material.emissiveIntensity = k > 0.55 ? 0.12 : k < -0.7 ? 0.35 : 0.85; });
  w.fixture(0, 11.5, 18, { noMesh: true, color: 0xffd890, I: 420, dist: 38, req: 0, lightY: 11.5 });

  // entrance: facade door, awning, lamp
  const ent = (x0, x1) => { };
  w.use('rec');
  w.wallZ(10, -16, 16, [[-2, 2], [-13, -11, 2.45]], 10, M.concreteDark, 0.4);
  w.box(-2, 0, 9.85, 2, 3, 10.15, M.metal);
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 16), M.paint(0x555555, 0.5, 0.8)); chain.position.set(0, 1.2, 10.25); w.cur.add(chain);
  w.addInteract('door_main', 'Examine the main doors', 0, 1.3, 11.2, 4.4, 2.6, 2.2);
  w.addDoor('maint', 'swing', [-13, 0, 9.9, -11, 2.45, 10.1], M.rust, { angle: 1.55, speed: 1.4 });
  w.addInteract('door_maint', 'Force open the maintenance door', -12, 1.2, 11.2, 2.8, 2.4, 2.4, { range: 3.4 });
  w.decal(TX.signTex('MAINTENANCE', { bg: '#2a2a1a', fg: '#c9b45a', font: 'bold 60px Arial, sans-serif' }), -12, 2.72, 10.23, 2.2, 0.55);
  w.use('ext');
  w.deco(-14.5, 3.05, 10.2, -9.5, 3.2, 12.2, M.rust);
  w.fixture(-12, 2.95, 11.6, { len: 0.5, color: 0xffb070, I: 60, dist: 15, req: 0, broken: true, em: 3 });
  w.decal(TX.warningTex('KEEP OUT', 'NO ENTRY'), -8, 1.8, 10.25, 0.9, 0.68);

  // vegetation, trees, props
  const bushes = [];
  for (let i = 0; i < 46; i++) { const side = rnd() < 0.5 ? -1 : 1; bushes.push({ x: side * (14 + rnd() * 30), y: 0.5, z: 11 + rnd() * 3.5, sx: 0.8 + rnd() * 1.3, sy: 0.6 + rnd() * 0.9, sz: 0.8 + rnd() * 1.1, c: new THREE.Color(0x1b2a18).multiplyScalar(0.7 + rnd() * 0.7).getHex() }); }
  for (let i = 0; i < 30; i++) bushes.push({ x: (rnd() < 0.5 ? -1 : 1) * (13 + rnd() * 28), y: 0.4, z: 20 + rnd() * 42, sx: 0.5 + rnd(), sy: 0.4 + rnd() * 0.6, sz: 0.5 + rnd(), c: 0x1d2b1a });
  for (let i = 0; i < 16; i++) bushes.push({ x: (rnd() < 0.5 ? -1 : 1) * (17 + rnd() * 26), y: 3 + rnd() * 5, z: 10.4, sx: 1 + rnd() * 1.5, sy: 0.6 + rnd(), sz: 0.25, c: 0x1a2a16 });
  inst(w.cur, new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, 1), bushes);
  const trunks = [], crowns = [];
  for (let i = 0; i < 26; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (28 + rnd() * 24), z = 14 + rnd() * 62, h = 5 + rnd() * 3;
    trunks.push({ x, y: h / 2, z, sx: 0.3, sy: h, sz: 0.3 }); crowns.push({ x, y: h + 1.6, z, sx: 2 + rnd(), sy: 4.2, sz: 2 + rnd() });
  }
  inst(w.cur, new THREE.CylinderGeometry(1, 1, 1, 8), mat(0x2a1f17, 1), trunks); inst(w.cur, new THREE.ConeGeometry(1, 1, 10), mat(0x14221a, 1), crowns);
  for (const [x, z] of [[20, 18], [22, 19.5], [-22, 16], [-20, 17.5], [26, 30]]) w.cyl(x, 0, z, 0.35, 0.95, M.rust, { collide: true });
  w.box(19.5, 0.35, 28, 21.7, 1.0, 33, M.rust); w.deco(19.7, 1.0, 29, 21.5, 1.55, 31.8, M.paint(0x14181c, 0.2)); for (const z of [28.7, 32.3]) for (const x of [19.6, 21.6]) w.cyl(x, 0, z, 0.32, 0.3, M.black, {});
  // abandoned wreck beside the entrance path (memorial; see car.js)
  buildWreck(w, -7.8, 34.0);
  // lamps
  [[-9, 30, false], [10, 20, true], [0, 54, false]].forEach(([x, z, br]) => { w.cyl(x, 0, z, 0.1, 5.6, M.metal, { collide: true }); w.deco(x - 0.5, 5.5, z - 0.12, x + 0.5, 5.62, z + 0.12, M.metal); w.fixture(x, 5.45, z, { len: 0.7, color: 0xffc880, I: 140, dist: 26, req: 0, broken: br, em: 3 }); });
  // mascot statue and billboard
  w.box(12.6, 0, 32.6, 15.4, 0.9, 35.4, M.concrete); teddy(w, w.cur, 14, 0.9, 34, 3.4, 0x7a5a3a, Math.PI, true);
  w.deco(-26, 0, 36, -25.8, 3.2, 36.3, M.rust); w.deco(-19.2, 0, 36, -19, 3.2, 36.3, M.rust);
  w.decal(TX.signTex('WELCOME TO WONDERLAND', { w: 1024, h: 256, bg: '#2a2a40', fg: '#d9c9a0', font: 'bold 80px Arial Black, sans-serif', dead: [1, 4] }), -22.5, 2.4, 36.35, 7, 1.75);
  // skyline masses
  const dark = M.paint(0x07090c, 1);
  for (const [a, b, c, d, e] of [[-130, -70, -50, 10, 16], [70, 130, -60, 0, 20], [-140, -90, 30, 90, 12], [90, 140, 20, 90, 14]]) w.deco(a, 0, c, b, e, d, dark, { cast: false });
  w.cyl(-38, 0, -30, 2.4, 30, M.rust, {}); w.cyl(40, 0, -26, 1.8, 24, M.paint(0x1a1c20, 0.9), {});
}

// ------------------------------------------------------------------ reception
function reception(w) {
  const M = w.M; w.use('rec');
  w.floor(-16, -8, 16, 10, M.tile); w.ceil(-16, -8, 16, 10, 4.2, M.concreteDark);
  // interior skins (teal plaster)
  w.deco(-15.9, 0, -7.8, -15.8, 4.2, 9.8, M.plasterTeal, { cast: false }); w.deco(15.8, 0, -7.8, 15.9, 4.2, 9.8, M.plasterTeal, { cast: false });
  for (const [a, b] of [[-16, -1.5], [1.5, 16]]) w.deco(a, 0, -7.8, b, 4.2, -7.7, M.plasterTeal, { cast: false });
  for (const [a, b] of [[-16, -13], [-11, -2], [2, 16]]) w.deco(a, 0, 9.7, b, 4.2, 9.8, M.plasterTeal, { cast: false });
  // front wall windows (boarded look, both sides)
  const win = new THREE.MeshBasicMaterial({ map: TX.windowTex(true), color: 0x222a38, side: THREE.DoubleSide }); w.winMats.push(win);
  for (const x of [-8, -5, 6, 9, 13]) { w.plane(x, 2.5, 10.22, 1.6, 2.2, win); w.plane(x, 2.5, 9.78, 1.6, 2.2, win, { ry: Math.PI }); }
  // hall door + logo
  w.addDoor('hall', 'slide', [-1.5, 0, -8.15, 1.5, 2.7, -7.85], M.paint(0x4a5258, 0.5, 0.7), { axis: 'x', dist: 3.1, speed: 0.55 });
  w.decal(TX.signTex('WONDERLAND', { w: 1024, h: 256, bg: '#14161a', fg: '#e6bd4a', font: 'bold 150px Impact, Arial Black, sans-serif', dead: [5] }), 0, 3.5, -7.68, 6, 1.5);
  // reception desk
  const wood = M.wood, top = M.paint(0x3a2b1d, 0.55);
  w.box(-8, 0, 3.4, 3, 1.1, 4.4, wood); w.deco(-8.1, 1.1, 3.3, 3.1, 1.15, 4.5, top);
  w.box(-8, 0, 1.4, 3, 0.8, 2.8, wood); w.deco(-8.05, 0.8, 1.35, 3.05, 0.84, 2.85, top);
  crt(w, -6.4, 0.84, 2.05, 0, ['WELCOME DESK', 'VISITORS: 0', 'NEXT TOUR: --']); crt(w, -3.4, 0.84, 2.05, 0.15, ['LOG 10/17/24', 'FAMILY DAY', 'CHECK-IN: 211']);
  w.deco(-1.9, 0.84, 1.8, -1.5, 0.92, 2.2, M.black);
  // badge
  const badge = new THREE.Group(); badge.position.set(-4.7, 0.86, 2.35); w.cur.add(badge);
  const bm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.15), M.paint(0xd9d9d0, 0.6)); badge.add(bm);
  const bs = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.0125, 0.03), M.paint(0x2f5faa, 0.6)); bs.position.z = -0.05; badge.add(bs);
  w.registerItem('badge', badge); w.addInteract('badge', 'Take the maintenance badge', -4.7, 0.95, 2.35, 0.7, 0.4, 0.7, { range: 3.2 });
  // memo
  w.deco(-1.2, 0.84, 2.0, -0.8, 0.845, 2.4, M.paint(0xcfc7a8, 0.9), { cast: false });
  w.addInteract('memo_voss', 'Read the memo', -1.0, 0.95, 2.2, 0.7, 0.4, 0.7, { range: 3.2 });
  // security terminal
  w.box(9.2, 0, -7.7, 10.8, 1.2, -6.9, M.paint(0x3a4044, 0.5, 0.6));
  const tscr = new THREE.MeshStandardMaterial({ map: TX.screenTex(['FACILITY CONTROL', '', 'AUX POWER: OFFLINE', '', 'INSERT BADGE']), emissive: 0x88ffaa, emissiveIntensity: 0.4, roughness: 0.3 }); tscr.emissiveMap = tscr.map;
  w.plane(10, 1.35, -6.85, 1.2, 0.6, tscr, { rx: -0.45 }); w.terminalScreen = tscr;
  w.addInteract('terminal_sec', 'Use the security terminal', 10, 1.2, -6.4, 1.8, 1.4, 1.4, { range: 3 });
  // sofa, table, chairs
  const cloth = M.paint(0x5c3d2e, 0.95);
  w.box(-14.8, 0, 0, -12.4, 0.45, 3.2, cloth); w.box(-15.2, 0, 0, -14.8, 1.0, 3.2, cloth);
  w.box(-11.4, 0, 0.5, -10.2, 0.45, 1.7, wood); blockPile(w.cur, -10.8, 0.45, 1.1, 12, 0.3, 0.1);
  for (const [x, z, rz] of [[-6, 7, 1.5], [4, 6, 0.4], [10, 7.5, 2.2]]) { const ch = w.mesh(new THREE.BoxGeometry(0.5, 0.06, 0.5), cloth, x, 0.2, z, { ry: rz, rz: 1.2 }); w.col.add(x - 0.4, 0, z - 0.4, x + 0.4, 0.5, z + 0.4, 'nomonster'); }
  // display case
  w.box(12, 0, 0.6, 15.5, 0.25, 2.2, M.metal); w.deco(12, 0.25, 0.6, 15.5, 2.0, 2.2, M.glass, { cast: false }); w.col.add(12, 0.25, 0.6, 15.5, 2.0, 2.2, 'glass');
  teddy(w, w.cur, 13, 0.25, 1.4, 1.2, 0x9a5a3a, 0.2); teddy(w, w.cur, 14.4, 0.25, 1.4, 1.1, 0x4a7a9a, -0.3, true); doll(w, w.cur, 13.7, 0.25, 1.1, 1.2, 0x7a2f3a, 0.4);
  // photo wall
  const photoT = ct(TX.docImage('photo'));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) w.decal(photoT, -15.84, 1.4 + j * 0.75, -6.4 + i * 1.25, 0.55, 0.62, R2);
  w.addInteract('photo_staff', 'Examine the photographs', -15.5, 1.8, -3.9, 0.8, 1.6, 5, { range: 3.2 });
  // posters
  [[-15.88, 3.0, -1.2, R2, 0], [-15.88, 3.0, 4, R2, 1], [15.88, 2.4, -2, -R2, 2], [15.88, 2.4, 5, -R2, 3], [8, 2.4, 9.77, Math.PI, 1], [-6, 2.4, -7.76, 0, 3]].forEach(([x, y, z, ry, i]) => w.decal(TX.posterTex(i), x, y, z, 1.0, 1.5, ry));
  // cameras
  [[-15.2, 4.0, -7.2, 0.6], [15.2, 4.0, 9.2, 3.6]].forEach(([x, y, z, ph], k) => {
    const g = new THREE.Group(); g.position.set(x, y, z); w.cur.add(g);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.4), M.paint(0x2a2c2e, 0.5, 0.5)); g.add(b);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2020 })); led.position.set(0.06, 0.06, 0.2); g.add(led);
    w.anim.push((dt, t) => { g.rotation.y = (k ? 2.4 : 0.8) + Math.sin(t * 0.4 + ph) * 0.6; led.visible = (t * 1.1 + ph) % 1 < 0.15; });
  });
  // debris
  const paper = []; for (let i = 0; i < 46; i++) paper.push({ x: -14 + rnd() * 28, y: 0.012 + rnd() * 0.003, z: -7 + rnd() * 16.5, rx: -R2, rz: rnd() * 6, sx: 0.28, sy: 0.2, c: 0xb8b09a });
  inst(w.cur, new THREE.PlaneGeometry(1, 1), mat(0xffffff, 1), paper);
  const glass = []; for (let i = 0; i < 70; i++) glass.push({ x: -12 + rnd() * 24, y: 0.015, z: 5 + rnd() * 4.5, rx: -R2, rz: rnd() * 6, sx: 0.04 + rnd() * 0.05, c: 0xaec4c8 });
  inst(w.cur, new THREE.CircleGeometry(1, 3), new THREE.MeshStandardMaterial({ color: 0xaec4c8, roughness: 0.1, metalness: 0.2 }), glass);
  const leak = new THREE.MeshStandardMaterial({ color: 0x070b11, roughness: 0.04, metalness: 0.2 });
  w.plane(-8, 0.025, -3, 2.2, 2.0, leak, { rx: -R2 }); w.drips.push([-8, -3]);
  w.mesh(new THREE.BoxGeometry(1.4, 0.05, 0.9), M.concreteDark, 5, 3.9, -2, { rz: 0.3, ry: 0.5 });
  // dead plant
  w.cyl(15, 0, 8.4, 0.3, 0.5, M.paint(0x6a4a3a, 0.9), { collide: true });
  // lamps
  w.fixture(-8, 4.05, 0, { req: 0, I: 34, dist: 13 }); w.fixture(5, 4.05, 4, { req: 0, broken: true, I: 30, dist: 13 });
  w.fixture(0, 4.05, -5, { req: 1 }); w.fixture(10, 4.05, -2, { req: 1, broken: true });
}

// ------------------------------------------------------------------ production hall
function hall(w) {
  const M = w.M; w.use('hall');
  w.floor(-30, -50, 30, -8, M.concrete); w.ceil(-30, -50, 30, -8, 12.4, M.concreteDark);
  w.wallZ(-8, -30, 30, [[-1.5, 1.5]], 12.4, M.concrete); w.wallX(-30, -50, -8, [[-24, -21]], 12.4, M.concrete);
  w.wallX(30, -50, -8, [], 12.4, M.concrete); w.wallZ(-50, -30, 30, [[-2, 2]], 12.4, M.concrete);
  // trusses (instanced)
  const trus = []; for (let z = -12; z >= -48; z -= 6) trus.push({ x: 0, y: 11.7, z, sx: 60, sy: 0.5, sz: 0.4 });
  for (const x of [-20, -10, 0, 10, 20]) trus.push({ x, y: 11.5, z: -29, sx: 0.4, sy: 0.5, sz: 42 });
  inst(w.cur, new THREE.BoxGeometry(1, 1, 1), M.paint(0x24272a, 0.6, 0.6), trus);
  // pipes & cables
  for (const z of [-20, -40]) w.mesh(new THREE.CylinderGeometry(0.2, 0.2, 58, 10), M.metal, 0, 10.8, z, { rz: R2 });
  for (const x of [-12, 12]) w.mesh(new THREE.CylinderGeometry(0.16, 0.16, 40, 10), M.rust, x, 10.4, -29, { rx: R2 });
  for (let i = 0; i < 9; i++) {
    const x = -24 + rnd() * 48, z = -46 + rnd() * 36;
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 12.3, z), new THREE.Vector3(x + 1.2, 9.6 - rnd() * 1.5, z + 0.8), new THREE.Vector3(x + 2.6 + rnd() * 2, 11.0, z - 1)]);
    w.mesh(new THREE.TubeGeometry(c, 14, 0.035, 5, false), M.black, 0, 0, 0);
  }
  // murals + windows
  w.decal(TX.muralTex(0), -12.5, 5.6, -49.78, 19, 7.1); w.decal(TX.muralTex(1), 12.5, 5.6, -49.78, 19, 7.1);
  const winA = new THREE.MeshBasicMaterial({ map: TX.windowTex(false), color: 0x222a38, side: THREE.DoubleSide });
  const winB = new THREE.MeshBasicMaterial({ map: TX.windowTex(true), color: 0x222a38, side: THREE.DoubleSide }); w.winMats.push(winA, winB);
  [-45, -38, -31, -17, -10].forEach((z, i) => { w.plane(-29.78, 8.7, z, 3.2, 4.2, i % 2 ? winB : winA, { ry: R2 }); });
  [-45, -38, -31, -24, -17, -10].forEach((z, i) => { w.plane(29.78, 8.7, z, 3.2, 4.2, i % 2 ? winA : winB, { ry: -R2 }); });
  // light shafts (high quality only): faint additive planes that brighten with lightning
  if (w.q.shafts) {
    const sc = document.createElement('canvas'); sc.width = 8; sc.height = 128; const sx = sc.getContext('2d');
    const gr = sx.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(160,190,255,0.9)'); gr.addColorStop(1, 'rgba(160,190,255,0)'); sx.fillStyle = gr; sx.fillRect(0, 0, 8, 128);
    const shm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide });
    for (const z of [-45, -38, -31, -24, -17, -10]) w.plane(26.5, 5.4, z, 2.4, 8.6, shm, { ry: -R2, rz: 0.5 });
    w.anim.push(() => { shm.opacity = 0.03 + w.flash * 0.35; });
  }
  // safety lines
  const yel = M.paint(0xb8960f, 0.8);
  for (const x of [-3.9, 3.9]) w.plane(x, 0.012, -29, 0.14, 40, yel, { rx: -R2 });
  w.plane(0, 0.012, -22.5, 58, 0.14, yel, { rx: -R2 }); w.plane(0, 0.012, -11, 58, 0.14, yel, { rx: -R2 });

  // conveyors + arms
  for (const sx of [-1, 1]) {
    const xa = sx < 0 ? -9 : 6, xb = sx < 0 ? -6 : 9;
    conveyor(w, xa, xb, -46, -25, 11); conveyor(w, xa, xb, -20, -12, 6);
    for (const z of [-15, -30, -40]) arm(w, sx * 4.6, z, -sx, z);
  }
  // production tables
  table(w, -13.2, -15.2, -10.2, -13.8, true); table(w, -13.2, -44.2, -10.2, -42.8); table(w, 10.2, -15.2, 13.2, -13.8); table(w, 10.2, -44.2, 13.2, -42.8);
  w.addInteract('drawing', 'Look at the drawing', -11.7, 1.0, -14.5, 1.2, 0.5, 1.2, { range: 3 });
  w.deco(-11.9, 1.0, -14.2, -11.5, 1.005, -13.9, M.paint(0xe8e2cf, 0.9), { cast: false });
  // big machines
  for (const sx of [-1, 1]) for (const [z0, z1] of [[-19, -14], [-47, -42.5]]) {
    const x0 = sx < 0 ? -19 : 16, x1 = sx < 0 ? -16 : 19;
    w.box(x0, 0, z0, x1, 2.4, z1, M.paint(0x3c6a5a, 0.55, 0.3)); w.deco(x0 - 0.05, 2.4, z0 - 0.05, x1 + 0.05, 2.55, z1 + 0.05, M.metal);
    w.deco(x0 + 0.3, 0.3, z0 + (z1 - z0) / 2 - 0.5, x1 - 0.3, 1.4, z0 + (z1 - z0) / 2 + 0.5, M.black, { cast: false });
    w.decal(TX.warningTex('DANGER', 'MOVING PARTS'), sx < 0 ? x1 + 0.01 : x0 - 0.01, 1.7, (z0 + z1) / 2, 0.9, 0.68, sx < 0 ? R2 : -R2);
  }
  // shelves
  for (const sx of [-1, 1]) for (const [z0, z1] of [[-48, -42], [-40, -34], [-32, -26]]) {
    const a = sx < 0 ? [-26, -24.8] : [24.8, 26], b = sx < 0 ? [-21, -19.8] : [19.8, 21];
    shelf(w, a[0], z0, a[1], z1); shelf(w, b[0], z0, b[1], z1);
  }
  teddy(w, w.cur, -24.5, 1.25, -37, 0.7, 0x6a8a9a, R2, true); doll(w, w.cur, -20.4, 2.25, -29, 0.8, 0x5a3a6a, R2, true); teddy(w, w.cur, 20.6, 2.25, -45, 0.8, 0xa06a6a, -R2, true);
  // fuse (west rack, middle section)
  const fuse = new THREE.Group(); fuse.position.set(-24.7, 1.27, -37.2); w.cur.add(fuse);
  const ftube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0xcfe0e8, roughness: 0.1, transparent: true, opacity: 0.7 })); ftube.rotation.z = R2; fuse.add(ftube);
  for (const s of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 10), M.paint(0xb0802a, 0.3, 0.9)); cap.rotation.z = R2; cap.position.x = s * 0.085; fuse.add(cap); }
  w.registerItem('fuse', fuse); w.addInteract('fuse', 'Take the fuse', -24.4, 1.3, -37.2, 1.0, 0.5, 0.8, { range: 3.4 });
  // electrical panel (east wall) + levers
  w.box(29.2, 0.8, -35, 29.8, 2.8, -31, M.paint(0x4a5258, 0.5, 0.6));
  w.decal(TX.warningTex('DANGER', 'HIGH VOLTAGE'), 29.18, 2.5, -33, 0.9, 0.68, -R2);
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xff2200, emissiveIntensity: 0.6 })); socket.rotation.z = R2; socket.position.set(29.16, 2.1, -33); w.cur.add(socket); w.fuseSocket = socket;
  const seated = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0xcfe0e8, roughness: 0.1, emissive: 0x335566 })); seated.rotation.z = R2; seated.position.set(29.1, 2.1, -33); seated.visible = false; w.cur.add(seated); w.fuseSeated = seated;
  w.addInteract('panel', 'Inspect the electrical panel', 28.6, 2.3, -33, 1.2, 1.0, 1.6, { range: 3 }); // upper part only (y 1.8-2.8: covers the fuse socket) so it no longer swallows the breaker levers below (y 1.25-1.75)
  w.levers = [];
  for (let i = 0; i < 3; i++) {
    const z = -34 + i, g = new THREE.Group(); g.position.set(29.15, 1.5, z); w.cur.add(g);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.12), M.black); g.add(base);
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), M.paint(0xb23b2f, 0.5)); h.position.x = -0.12; h.rotation.z = -0.7; g.add(h);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0x330000, emissiveIntensity: 1 })); led.position.set(-0.03, 0.2, 0); g.add(led);
    w.decal(TX.signTex(String(i + 1), { w: 64, h: 64, bg: '#111', fg: '#ddd', font: 'bold 44px Arial' }), 29.14, 1.28, z, 0.14, 0.14, -R2);
    w.levers.push({ g, h, led }); w.addInteract('lever_' + (i + 1), 'Throw breaker ' + (i + 1), 28.9, 1.5, z, 0.7, 0.5, 0.7, { range: 3 }); w.setInteract('lever_' + (i + 1), false);
  }
  w.box(26.8, 0, -30.2, 29.6, 0.9, -28.2, M.wood); w.deco(28, 0.9, -29.5, 28.6, 0.91, -28.8, M.paint(0xd8d0b0, 0.9), { cast: false });
  w.addInteract('note_fuses', 'Read the maintenance note', 28.3, 1.0, -29.1, 1.0, 0.5, 1.0, { range: 3 });
  // west console + locker + crates
  w.box(-29.6, 0, -19, -28.4, 1.1, -16.6, M.paint(0x3a4044, 0.5, 0.6)); crt(w, -29.0, 1.1, -17.8, R2, ['HALL 2 DRIVES', 'BELT A: --', 'BELT B: --']);
  locker(w, 'locker_hall', -29.45, -13.8, 1, 0);
  for (const [x0, z0, s, h] of [[-29.6, -11, 1.4, 1.2], [28.2, -11, 1.4, 1.2], [-29.6, -48.8, 1.6, 1.0], [28.2, -48.8, 1.6, 1.0], ]) {
    w.box(x0, 0, z0, x0 + s, h, z0 + s, M.wood); w.box(x0 + 0.1, h, z0 + 0.1, x0 + s - 0.1, h + 0.5, z0 + s - 0.1, M.paint(0x5a4a3a, 0.9));
  }
  // research door (disguised shelving, slides along the wall)
  const dm = M.wood;
  w.addDoor('research', 'slide', [-30.15, 0, -24, -29.85, 2.6, -21], dm, {
    axis: 'z', dist: 3.1, speed: 0.4,
    extra: (g) => {
      for (const y of [0.5, 1.2, 1.9]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 2.9), dm); b.position.set(-29.7, y, -22.5); g.add(b); }
      const t1 = teddy(null, g, -29.6, 1.25, -23.4, 0.5, 0x6a8a9a, R2); const t2 = doll(null, g, -29.6, 1.95, -22.0, 0.55, 0x7a2f3a, R2);
    },
  });
  // lamps
  for (const x of [-18, -6, 6, 18]) for (const z of [-14, -26, -38, -47]) {
    const req = Math.abs(x) < 10 ? 1 : 2;
    w.deco(x - 0.02, 10.7, z - 0.02, x + 0.02, 12.4, z + 0.02, M.black);
    w.fixture(x, 10.6, z, { req, I: 70, dist: 24, broken: (x + z) % 12 === 0 });
  }
  w.fixture(0, 4.5, -48.5, { req: 2, I: 40, dist: 14 });
  // catwalks
  const grate = M.grate;
  w.box(-29.8, 4.9, -48, -26, 5.0, -20, grate); w.box(26, 4.9, -48, 29.8, 5.0, -19.5, grate);
  w.box(-26.05, 5.0, -48, -25.95, 6.0, -20, M.metal, { tag: 'rail' }); w.box(25.95, 5.0, -48, 26.05, 6.0, -19.5, M.metal, { tag: 'rail' });
  for (let z = -47; z < -19; z += 2) { w.deco(-26.04, 5.0, z, -25.96, 6.0, z + 0.06, M.metal); w.deco(25.96, 5.0, z, 26.04, 6.0, z + 0.06, M.metal); }
  for (const x of [-28, 28]) for (const z of [-46, -34, -22]) w.deco(x - 0.03, 5.0, z - 0.03, x + 0.03, 12.4, z + 0.03, M.metal);
  const steps = 16, sh = 5 / steps, sd = 0.47;
  for (let i = 0; i < steps; i++) { const zz = -12 - i * sd; w.box(26, 0, zz - sd, 28.4, sh * (i + 1), zz, M.grate); }
  w.box(26, 4.9, -19.52 - 0.0, 28.4, 5.0, -19.5, grate, { collide: false });
  // press-floor hazard stripes + warning signs
  w.decal(TX.warningTex('WARNING', 'AUTHORIZED ONLY'), -29.78, 1.8, -10, 0.9, 0.68, R2); w.decal(TX.warningTex('CAUTION', 'WATCH YOUR STEP'), 29.78, 1.8, -12, 0.9, 0.68, -R2);
  w.decal(TX.posterTex(2), 29.78, 2.2, -41, 1.0, 1.5, -R2);
  w.drips.push([-10, -30], [14, -20]);
}

// ------------------------------------------------------------------ research room
function research(w) {
  const M = w.M; w.use('res');
  const wall = M.paint(0x6f8a82, 0.9);
  wall.map = null;
  w.floor(-54, -29, -42, -16, M.tile); w.floor(-42, -24, -30, -21, M.concreteDark);
  w.ceil(-54, -29, -42, -16, 3.2, M.concreteDark); w.ceil(-42, -24, -30, -21, 3.2, M.concreteDark);
  w.wallX(-54, -29, -16, [], 3.2, M.plasterTeal); w.wallX(-42, -29, -16, [[-24, -21]], 3.2, M.plasterTeal);
  w.wallZ(-29, -54, -42, [], 3.2, M.plasterTeal); w.wallZ(-16, -54, -42, [], 3.2, M.plasterTeal);
  w.wallZ(-24, -42, -30, [], 3.2, M.concrete); w.wallZ(-21, -42, -30, [], 3.2, M.concrete);
  // terminal
  w.box(-53.8, 0, -23.4, -52.8, 1.1, -21.6, M.paint(0x3a4044, 0.5, 0.6));
  const rs = new THREE.MeshStandardMaterial({ map: TX.screenTex(['EVERPLAY ARCHIVE', '', 'SUBJECT 001', 'LEAD: T. REED', 'STATUS: UNEXPLAINED']), emissive: 0x88ffaa, emissiveIntensity: 0.9, roughness: 0.3 }); rs.emissiveMap = rs.map; w.screens.push(rs);
  w.plane(-52.76, 1.35, -22.5, 1.2, 0.7, rs, { ry: R2, rz: 0 });
  w.addInteract('terminal_research', 'Read the terminal', -52.6, 1.2, -22.5, 1.2, 1.4, 2.2, { range: 3.2 });
  // desks, dictaphone
  w.box(-52, 0, -17.6, -46, 0.85, -16.05, M.wood); w.box(-52, 0, -29, -46, 0.85, -27.6, M.wood);
  crt(w, -50, 0.85, -28.4, 0, ['SYNC LOG', 'FRAME REV.7', 'CHANNELS: 8']); crt(w, -47.5, 0.85, -28.4, 0.1, ['VOSS - HOLD']);
  const dict = w.deco(-48.0, 0.85, -17.2, -47.7, 0.93, -16.8, M.paint(0x1a1a1c, 0.4)); w.deco(-47.85, 0.93, -17.05, -47.8, 0.95, -17.0, new THREE.MeshBasicMaterial({ color: 0xff2020 }));
  w.addInteract('dictaphone', 'Play the recording', -47.85, 0.95, -16.9, 0.9, 0.5, 0.9, { range: 3 });
  w.decal(TX.blueprintTex(), -50, 1.9, -28.78, 3.0, 2.25, 0);
  // cork board
  const cc = document.createElement('canvas'); cc.width = 256; cc.height = 160; const cx = cc.getContext('2d');
  cx.fillStyle = '#7a5a3a'; cx.fillRect(0, 0, 256, 160);
  for (let i = 0; i < 14; i++) { cx.fillStyle = ['#e8e2cf', '#d9c89a', '#cdd8c8'][i % 3]; cx.fillRect(10 + (i % 5) * 48, 10 + Math.floor(i / 5) * 50, 38, 40); }
  cx.strokeStyle = '#a01c1c'; cx.lineWidth = 2; for (let i = 0; i < 9; i++) { cx.beginPath(); cx.moveTo(30 + (i % 5) * 48, 30 + Math.floor(i / 5) * 50); cx.lineTo(60 + ((i * 3) % 5) * 48, 40 + ((i + 1) % 3) * 50); cx.stroke(); }
  w.decal(ct(cc), -53.78, 1.75, -26, 2.0, 1.25, R2);
  // calibration chair
  w.box(-48.3, 0, -26.6, -47.2, 0.5, -25.6, M.paint(0x34383a, 0.5, 0.6)); w.box(-48.3, 0.5, -26.6, -48.1, 1.5, -25.6, M.paint(0x34383a, 0.5, 0.6));
  for (const z of [-26.5, -25.7]) w.deco(-48.3, 0.5, z, -47.2, 0.55, z + 0.06, M.paint(0x7a5a3a, 0.9));
  w.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-48.2, 1.5, -26.1), new THREE.Vector3(-48.6, 2.6, -25), new THREE.Vector3(-49.5, 3.1, -24)]), 10, 0.02, 5), M.black, 0, 0, 0);
  locker(w, 'locker_res', -53.45, -19.2, 1, 0);
  teddy(w, w.cur, -46.5, 0.85, -16.8, 0.8, 0x6a8a9a, 0.5, true);
  w.decal(TX.warningTex('STAFF ONLY', 'EVERPLAY'), -41.78, 2.2, -22.5 + 1.0, 0.8, 0.6, R2);
  w.fixture(-48, 3.05, -22.5, { req: 2, I: 28, dist: 11 }); w.fixture(-36, 3.05, -22.5, { req: 2, I: 22, dist: 9, broken: true });
  w.fixture(-52, 2.9, -17.5, { emergency: true, I: 16, dist: 10, color: 0xff2a1a, len: 0.4, em: 3 });
  w.fixture(-33, 2.9, -22.5, { emergency: true, I: 16, dist: 10, color: 0xff2a1a, len: 0.4, em: 3 });
}

// ------------------------------------------------------------------ corridors + press + lockers
function corridors(w) {
  const M = w.M; w.use('cor');
  const wl = M.concreteDark;
  w.floor(-2, -84, 2, -50, M.metal); w.floor(2, -84, 28, -78, M.metal); w.floor(22, -104, 28, -84, M.metal);
  w.ceil(-2, -84, 2, -50, 3.0, wl); w.ceil(2, -84, 28, -78, 3.0, wl); w.ceil(22, -104, 28, -84, 3.0, wl);
  w.wallX(-2, -84, -50, [[-67, -64], [-82, -79]], 3, wl); w.wallX(2, -78, -50, [], 3, wl); w.wallZ(-84, -2, 22, [[7, 10]], 3, wl);
  w.wallZ(-78, 2, 28, [[5, 8], [20, 23]], 3, wl); w.wallX(28, -104, -78, [], 3, wl); w.wallX(22, -104, -84, [], 3, wl);
  // pipes / cables / signs
  for (const [x0, z0, x1, z1] of [[-1.7, -84, -1.7, -50], [1.7, -78, 1.7, -50]]) w.mesh(new THREE.CylinderGeometry(0.1, 0.1, z0 - z1 < 0 ? z1 - z0 : z0 - z1, 8), M.rust, x0, 2.6, (z0 + z1) / 2, { rx: R2 });
  w.mesh(new THREE.CylinderGeometry(0.1, 0.1, 24, 8), M.rust, 15, 2.65, -83.6, { rz: R2 });
  w.mesh(new THREE.CylinderGeometry(0.1, 0.1, 20, 8), M.metal, 27.6, 2.6, -94, { rx: R2 });
  w.decal(TX.warningTex('DANGER', 'PRESS AHEAD'), 2.0 - 0.02, 1.8, -77.5, 0.9, 0.68, -R2);
  w.decal(TX.warningTex('SECURITY', 'DOOR 7'), -1.78, 1.8, -58, 0.9, 0.68, R2);
  w.decal(TX.warningTex('LOW CLEARANCE', 'DUCK'), 1.78, 1.6, -69, 0.9, 0.68, -R2);
  w.decal(TX.warningTex('FREIGHT', 'ELEVATOR'), 22.2, 1.8, -90, 0.9, 0.68, R2);
  // security shutter (lift door) at z=-60 and its button
  w.addDoor('sec1', 'lift', [-2, 0, -60.15, 2, 2.8, -59.85], M.paint(0x6a2a2a, 0.5, 0.6), { dist: 2.85, speed: 0.7 });
  w.deco(-2, 2.8, -60.3, 2, 3.0, -59.7, M.metal);
  w.box(1.82, 1.0, -58.8, 2.0, 1.5, -58.2, M.paint(0x2a2c2e, 0.5, 0.6), { collide: false });
  const bl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xff2200, emissiveIntensity: 1 })); bl.position.set(1.8, 1.3, -58.5); w.cur.add(bl);
  w.addInteract('btn_sec1', 'Hold to override the security door', 1.5, 1.25, -58.5, 1.3, 0.9, 1.4, { hold: 1.6, range: 2.6 });
  // low pipe barrier (crouch under), z=-70
  w.box(-2, 1.15, -70.1, 2, 1.45, -69.9, M.paint(0xb8960f, 0.6, 0.4), { tag: 'nomonster' });
  w.box(-1.9, 0, -70.1, -1.75, 1.45, -69.9, M.metal, { tag: 'nomonster', collide: false }); w.box(1.75, 0, -70.1, 1.9, 1.45, -69.9, M.metal, { tag: 'nomonster', collide: false });
  // press in corridor 2 (x=14)
  w.box(12.6, 0, -83.6, 15.4, 0.3, -78.4, M.paint(0x2a2c2e, 0.5, 0.6), { collide: false });
  // Press frame: two yellow gantries across the corridor. Each is solid (pillars + lintel) with a real 2.8 m wide, 2.7 m high
  // doorway in the middle, so the player can only pass through the opening and the monster fits under the lintel.
  const pressYellow = M.paint(0xc79a1e, 0.55, 0.3);
  for (const x of [12.45, 15.4]) {
    w.box(x, 0, -83.7, x + 0.15, 3.0, -82.4, pressYellow);   // south pillar plate
    w.box(x, 0, -79.6, x + 0.15, 3.0, -78.3, pressYellow);   // north pillar plate
    w.box(x, 2.7, -82.4, x + 0.15, 3.0, -79.6, pressYellow); // lintel over the doorway
  }
  const head = w.box(12.7, 0, -83.5, 15.3, 0.8, -78.5, M.paint(0xc79a1e, 0.55, 0.3), { collide: false, dynamic: true, cast: true });
  head.castShadow = true;
  const press = { x0: 12.6, x1: 15.4, bottom: 2.2, warn: false, lethal: false, last: 0, shake: 0 };
  w.hazards.press = press;
  w.anim.push((dt, t) => {
    const p = t % 3.4;
    let b = 2.2;
    if (p < 1.9) b = 2.2; else if (p < 2.3) b = 2.2 - 0.03 * Math.sin(t * 90); else if (p < 2.55) { const k = (p - 2.3) / 0.25; b = 2.2 - 1.9 * k * k; } else if (p < 2.85) b = 0.3; else b = 0.3 + 1.9 * ((p - 2.85) / 0.55);
    press.bottom = b; press.lethal = b < 1.95; head.position.y = b + 0.4;
    if (press.last < 1.9 && p >= 1.9 && w.onEvent) w.onEvent('press_warn', 14, -81);
    if (press.last < 2.5 && p >= 2.5 && w.onEvent) w.onEvent('press_slam', 14, -81);
    press.last = p;
  });
  // lockers (corridors)
  locker(w, 'locker_c1', -1.5, -55, 1, 0); locker(w, 'locker_c3', 22.5, -93, 1, 0);
  // debris / barrels / crates
  for (const [x, z] of [[1.4, -52], [-1.4, -64], [1.3, -76], [26.5, -89], [26.6, -100]]) w.cyl(x, 0, z, 0.3, 0.9, M.rust, { collide: true });
  w.box(23, 0, -87, 24.4, 1.0, -85.6, M.wood); w.box(3.0, 0, -83.6, 4.2, 0.9, -82.4, M.wood);
  // lamps (red emergency in blackout, dim fluorescents otherwise)
  for (const [x, z] of [[0, -55], [0, -66], [0, -75], [8, -81], [20, -81], [25, -90], [25, -100]]) {
    w.fixture(x, 2.9, z, { emergency: true, I: 16, dist: 9, color: 0xff2a1a, len: 0.4, em: 3 });
  }
  w.fixture(0, 2.9, -52, { req: 2, I: 24, dist: 8, broken: true }); w.fixture(0, 2.9, -63, { req: 2, I: 24, dist: 8 });
  w.fixture(14, 2.9, -81, { req: 2, I: 24, dist: 8 }); w.fixture(25, 2.9, -95, { req: 2, I: 24, dist: 8, broken: true });
  w.drips.push([0, -72], [25, -92]);
}

// ------------------------------------------------------------------ elevator
function elevator(w) {
  const M = w.M; w.use('elev');
  w.floor(18, -114, 32, -104, M.concreteDark); w.ceil(18, -114, 32, -104, 3.6, M.concreteDark);
  w.wallZ(-104, 18, 32, [[22, 28]], 3.6, M.concrete); w.wallX(18, -114, -104, [], 3.6, M.concrete); w.wallX(32, -114, -104, [], 3.6, M.concrete);
  w.wallZ(-114, 18, 32, [[22.8, 27.2]], 3.6, M.concrete);
  // hazard markings
  const yel = M.paint(0xb8960f, 0.8), blk = M.paint(0x111111, 0.8);
  for (let i = 0; i < 12; i++) w.plane(22.4 + i * 0.4, 0.012, -112.6, 0.2, 0.9, i % 2 ? yel : blk, { rx: -R2 });
  w.decal(TX.warningTex('FREIGHT', 'LIFT - NO RIDERS'), 25, 3.0, -104.22, 1.4, 1.05, Math.PI);
  teddy(w, w.cur, 19.5, 0, -106, 1.0, 0x7a5a3a, 0.9, true); w.box(30.2, 0, -108, 31.8, 1.1, -106.4, M.wood);
  // cab
  w.floor(22.6, -118, 27.4, -114, M.metal); w.ceil(22.6, -118, 27.4, -114, 3.0, M.metal);
  w.wallX(22.6, -118, -114, [], 3.0, M.metal, 0.3); w.wallX(27.4, -118, -114, [], 3.0, M.metal, 0.3); w.wallZ(-118, 22.4, 27.6, [], 3.0, M.metal, 0.3);
  w.addDoor('elevL', 'slide', [22.8, 0, -114.15, 25, 2.7, -113.85], M.paint(0x6a6e70, 0.45, 0.8), { axis: 'x', dist: -2.3, speed: 0.9 });
  w.addDoor('elevR', 'slide', [25, 0, -114.15, 27.2, 2.7, -113.85], M.paint(0x6a6e70, 0.45, 0.8), { axis: 'x', dist: 2.3, speed: 0.9 });
  w.snapDoor('elevL', false); w.snapDoor('elevR', false);
  const sign = w.decal(TX.everplayTex(), 25, 1.7, -114.2, 2.6, 0.98, Math.PI, { emissive: 0xffffff }); sign.material.emissiveIntensity = 0.7; sign.visible = false; w.elevSign = sign;
  w.box(27.2, 1.0, -116.4, 27.38, 1.6, -115.6, M.paint(0x2a2c2e, 0.5, 0.6), { collide: false });
  const eb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0x22ff44, emissiveIntensity: 1 })); eb.position.set(27.15, 1.3, -116); w.cur.add(eb);
  w.addInteract('elev_btn', 'Press the button', 26.7, 1.3, -116, 1.2, 0.9, 1.4, { range: 2.6 }); w.setInteract('elev_btn', false);
  const speaker = w.deco(24.6, 2.9, -116.2, 25.4, 3.0, -115.8, M.black);
  // two columns give the final chase something to run around; call panel with a key slot beside the doors
  for (const [cx, cz] of [[21.4, -109.6], [28.6, -109.6]]) { w.box(cx - 0.6, 0, cz - 0.6, cx + 0.6, 3.6, cz + 0.6, M.concrete); w.deco(cx - 0.68, 0, cz - 0.68, cx + 0.68, 0.25, cz + 0.68, M.concreteDark); }
  w.box(21.3, 0.95, -113.82, 22.3, 1.65, -113.62, M.paint(0x2a2c2e, 0.5, 0.6), { collide: false });
  const ck = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xff2200, emissiveIntensity: 1 })); ck.position.set(21.55, 1.5, -113.6); w.cur.add(ck); w.callLamp = ck;
  w.decal(TX.warningTex('FREIGHT CALL', 'KEY REQUIRED'), 21.8, 1.9, -113.8, 0.9, 0.68, 0);
  w.addInteract('elev_call', 'Use the freight call panel', 21.8, 1.3, -113.6, 1.3, 1.0, 1.2, { range: 3 });
  w.cab = { lamp: w.fixture(25, 2.85, -116, { len: 0.8, I: 22, dist: 6, req: 0, color: 0xffe2b0 }) };
  w.fixture(25, 3.4, -108, { req: 0, I: 30, dist: 10, color: 0xffd8a0, broken: true });
  w.fixture(20, 3.3, -110, { emergency: true, I: 16, dist: 9, color: 0xff2a1a, len: 0.4, em: 3 });
}

// ------------------------------------------------------------------ navigation graph for Mr. Grin
function buildNav(w) {
  const n = w.nav;
  const cols = [-22.9, -14.4, 0, 14.4, 22.9], rows = [-11, -17, -23, -29, -35, -41, -49];
  cols.forEach((x, ci) => rows.forEach((z, ri) => n.addNode(`g${ci}_${ri}`, x, z)));
  for (let ci = 0; ci < cols.length; ci++) for (let ri = 0; ri < rows.length - 1; ri++) n.link(`g${ci}_${ri}`, `g${ci}_${ri + 1}`);
  for (const ri of [0, 2, 6]) for (let ci = 0; ci < cols.length - 1; ci++) n.link(`g${ci}_${ri}`, `g${ci + 1}_${ri}`);
  n.addNode('rd', -29, -22.5); n.link('rd', 'g0_2', 'research');
  n.addNode('c0', 0, -53); n.link('g2_6', 'c0');
  n.addNode('c1', 0, -58); n.addNode('c2', 0, -63); n.addNode('c3', 0, -66); n.addNode('c4', 0, -74); n.addNode('c5', 0, -81);
  n.link('c0', 'c1'); n.link('c1', 'c2', 'sec1'); n.link('c2', 'c3'); n.link('c3', 'c4'); n.link('c4', 'c5');
  n.addNode('e0', 6, -81); n.addNode('e1', 14, -81); n.addNode('e2', 22, -81); n.addNode('e3', 25, -81);
  n.link('c5', 'e0'); n.link('e0', 'e1'); n.link('e1', 'e2'); n.link('e2', 'e3');
  n.addNode('f0', 25, -87); n.addNode('f1', 25, -95); n.addNode('f2', 25, -103); n.addNode('el', 25, -109);
  n.link('e3', 'f0'); n.link('f0', 'f1'); n.link('f1', 'f2'); n.link('f2', 'el');
  w.patrol = ['g0_6', 'g0_2', 'g0_0', 'g1_0', 'g2_0', 'g3_0', 'g4_0', 'g4_2', 'g4_6', 'g2_6'];
}

export async function buildLevel(w, progress = async () => {}) {
  await progress(0.05, 'Building the grounds');   exterior(w);
  await progress(0.25, 'Furnishing the reception'); reception(w);
  await progress(0.45, 'Assembling the production hall'); hall(w);
  await progress(0.7, 'Opening the research wing'); research(w);
  await progress(0.82, 'Laying out the corridors'); corridors(w);
  await progress(0.9, 'Installing the elevator'); elevator(w);
  buildNav(w);
  await progress(0.95, 'Sealing the lower levels'); buildExpansion(w);
  w.applyVisibility();
}
