// Visual-only detailing for the generator control panel, the start lever, CB-7 and R-2. Everything is procedural (canvas textures + simple geometry),
// added as non-colliding children next to the existing objects. Positions, interaction boxes and game logic live elsewhere and are untouched.
import * as THREE from 'three';

let seed = 7;
const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const std = (o) => new THREE.MeshStandardMaterial(o);

function grime(ctx, w, h, { dust = 0.5, scratches = 60, rust = 6, drips = 5 } = {}) {
  for (let i = 0; i < scratches; i++) {                                   // fine scratches
    ctx.strokeStyle = `rgba(${190 + R() * 50},${190 + R() * 50},${190 + R() * 50},${0.05 + R() * 0.12})`; ctx.lineWidth = 0.6 + R();
    const x = R() * w, y = R() * h, l = 10 + R() * 70, a = (R() - 0.5) * 0.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  for (let i = 0; i < rust; i++) {                                         // rust blooms
    const x = R() * w, y = R() * h, r = 10 + R() * 40, g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(120,64,30,0.30)'); g.addColorStop(1, 'rgba(120,64,30,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < drips; i++) {                                        // dirty streaks running down
    const x = R() * w, y = R() * h * 0.5, l = 30 + R() * h * 0.5, g = ctx.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, 'rgba(20,16,10,0)'); g.addColorStop(0.3, 'rgba(20,16,10,0.22)'); g.addColorStop(1, 'rgba(20,16,10,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, 1 + R() * 3, l);
  }
  const g = ctx.createLinearGradient(0, h * 0.55, 0, h);                   // dust and grease collect at the bottom
  g.addColorStop(0, 'rgba(60,52,40,0)'); g.addColorStop(1, `rgba(60,52,40,${0.35 * dust})`); ctx.fillStyle = g; ctx.fillRect(0, h * 0.55, w, h * 0.45);
  for (let i = 0; i < w * h / 500; i++) { ctx.fillStyle = `rgba(${R() * 255},${R() * 255},${R() * 255},0.035)`; ctx.fillRect(R() * w, R() * h, 1 + R() * 2, 1); }
}
const screw = (ctx, x, y, r) => {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r); g.addColorStop(0, '#9a9a96'); g.addColorStop(1, '#3a3a38');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#1a1a19'; ctx.lineWidth = r * 0.25;
  const a = R() * 3; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * r * 0.7, y - Math.sin(a) * r * 0.7); ctx.lineTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7); ctx.stroke();
};
function dial(ctx, x, y, r, label, max) {
  ctx.fillStyle = '#17181a'; ctx.beginPath(); ctx.arc(x, y, r + 7, 0, 6.283); ctx.fill();                  // bezel
  ctx.fillStyle = '#d8d2bc'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();                      // faded face
  ctx.strokeStyle = '#2a251a'; ctx.fillStyle = '#2a251a'; ctx.font = `bold ${r * 0.22}px Arial`; ctx.textAlign = 'center';
  for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.8 + 1.4 * i / 10), c = Math.cos(a), s = Math.sin(a); ctx.lineWidth = i % 5 ? 1.2 : 2.4; ctx.beginPath(); ctx.moveTo(x + c * r * 0.82, y + s * r * 0.82); ctx.lineTo(x + c * r * 0.96, y + s * r * 0.96); ctx.stroke(); if (i % 5 === 0) ctx.fillText(String(Math.round(max * i / 10)), x + c * r * 0.62, y + s * r * 0.62 + 4); }
  ctx.fillText(label, x, y + r * 0.8); ctx.strokeStyle = '#a01c14'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(Math.PI * 0.8) * r * 0.8, y + Math.sin(Math.PI * 0.8) * r * 0.8); ctx.stroke();   // needle rests at zero
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.283); ctx.fill();
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();   // cracked-glass sheen
}

// ---------------------------------------------------------------------------------------------------------------- generator control panel
// Panel face (box x 21.4..21.8, y 0.9..2.3, z -93.2..-90.0) is seen from -x. The texture's u runs along world +z. Slot A (z -92.5, y 1.9), slot B (z -91.5, y 1.9),
// and the four wire stubs (z -92.9..-91.76, y 1.3) are existing objects sitting in front of it, so their labels are painted right under them.
export function detailGeneratorPanel(w) {
  const parent = w.cur, M = w.M, X = 21.395;
  const W = 1024, H = 448, [c, ctx] = cv(W, H);
  const base = ctx.createLinearGradient(0, 0, 0, H); base.addColorStop(0, '#5a636a'); base.addColorStop(1, '#434a50'); ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) { ctx.fillStyle = `rgba(${R() > 0.5 ? 255 : 0},${R() > 0.5 ? 255 : 0},${R() > 0.5 ? 255 : 0},0.025)`; ctx.fillRect(0, y, W, 1); }   // brushed steel
  // hazard stripe along the top and a stamped title plate
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, 34); ctx.clip(); ctx.fillStyle = '#c9a21c'; ctx.fillRect(0, 0, W, 34); ctx.fillStyle = '#141414';
  for (let x = -40; x < W + 40; x += 44) { ctx.beginPath(); ctx.moveTo(x, 34); ctx.lineTo(x + 22, 34); ctx.lineTo(x + 44, 0); ctx.lineTo(x + 22, 0); ctx.closePath(); ctx.fill(); } ctx.restore();
  ctx.fillStyle = '#1c1f22'; ctx.fillRect(40, 48, 520, 46); ctx.fillStyle = '#c8c2ac'; ctx.font = 'bold 30px Arial'; ctx.textAlign = 'left'; ctx.fillText('GEN-1  CONTROL PANEL', 56, 82);
  ctx.font = '15px monospace'; ctx.fillStyle = '#1a1a18'; ctx.fillText('MAIN FEED 480V 3PH  /  AUX 24VDC', 580, 66); ctx.fillText('MFR: HALVERSON ELECTRIC  MDL GCP-400', 580, 86);
  // slot labels under the two slots
  const lab = (u, a, b) => { const x = u * W; ctx.fillStyle = '#d6d0b8'; ctx.fillRect(x - 78, 168, 156, 46); ctx.fillStyle = '#1a1a18'; ctx.textAlign = 'center'; ctx.font = 'bold 18px Arial'; ctx.fillText(a, x, 188); ctx.font = '14px Arial'; ctx.fillText(b, x, 206); };
  lab(0.219, 'SLOT A', 'CONTROL BOARD'); lab(0.531, 'SLOT B', 'RELAY MODULE');
  ctx.strokeStyle = '#1a1a18'; ctx.lineWidth = 3; ctx.strokeRect(0.219 * W - 90, 120, 180, 100); ctx.strokeRect(0.531 * W - 90, 120, 180, 100);   // card-guide outlines around the slots
  // terminal strip under the wire stubs
  ctx.fillStyle = '#26282a'; ctx.fillRect(60, 300, 420, 70);
  ['T1', 'T2', 'T3', 'T4'].forEach((t, i) => { const x = [0.094, 0.213, 0.331, 0.45][i] * W; screw(ctx, x, 335, 11); ctx.fillStyle = '#d6d0b8'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center'; ctx.fillText(t, x, 392); });
  ctx.fillStyle = '#d6d0b8'; ctx.font = '13px Arial'; ctx.fillText('FIELD WIRING TERMINALS', 270, 296);
  // right-hand side: gauges, lamps, switch legends, warning plates
  dial(ctx, 690, 190, 62, 'VOLTS', 600); dial(ctx, 860, 190, 62, 'AMPS', 100);
  [['RUN', '#1b3a1e'], ['FAULT', '#4a1410'], ['OIL', '#4a3a10']].forEach(([t, col], i) => { const x = 640 + i * 110, y = 320; ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, y, 18, 0, 6.283); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 13, 0, 6.283); ctx.fill(); ctx.fillStyle = '#d6d0b8'; ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center'; ctx.fillText(t, x, y + 36); });
  ctx.fillStyle = '#c9a21c'; ctx.fillRect(560, 372, 200, 52); ctx.fillStyle = '#141414'; ctx.font = 'bold 22px Arial Black, Arial'; ctx.textAlign = 'center'; ctx.fillText('DANGER', 660, 396); ctx.font = 'bold 13px Arial'; ctx.fillText('HIGH VOLTAGE  -  AUTHORIZED STAFF ONLY', 660, 415);
  ctx.fillStyle = '#17181a'; ctx.fillRect(790, 372, 200, 52); ctx.fillStyle = '#b8b29c'; ctx.font = '12px monospace'; ctx.textAlign = 'left'; ctx.fillText('S/N  GCP-400-0917', 800, 392); ctx.fillText('LOCKOUT BEFORE SERVICE', 800, 408); ctx.fillText('INSP 03/04  NOT CURRENT', 800, 421);
  // frame lines, rivets and screws, then dirt on top of everything
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, W - 16, H - 16); [[24, 52], [W - 24, 52], [24, H - 24], [W - 24, H - 24], [W / 2, H - 20], [540, 118]].forEach(([x, y]) => screw(ctx, x, y, 8));
  grime(ctx, W, H, { dust: 1, scratches: 90, rust: 8, drips: 8 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.4), std({ map: tex(c), roughness: 0.6, metalness: 0.45 })); face.rotation.y = -Math.PI / 2; face.position.set(X, 1.6, -91.6); parent.add(face);

  // 3D hardware: bezel frame, hood, corner bolts, toggle switches, push buttons, rotary selector, door latch
  const steel = std({ color: 0x3a4046, roughness: 0.5, metalness: 0.8 }), dark = M.black, brass = std({ color: 0xb08a3a, roughness: 0.4, metalness: 0.85 });
  const add = (geo, mat, x, y, z, rot = [0, 0, 0]) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(...rot); m.castShadow = false; parent.add(m); return m; };
  const FX = 21.36;
  add(new THREE.BoxGeometry(0.06, 0.06, 3.36), steel, FX, 2.32, -91.6); add(new THREE.BoxGeometry(0.06, 0.06, 3.36), steel, FX, 0.88, -91.6);          // top / bottom rails
  add(new THREE.BoxGeometry(0.06, 1.44, 0.06), steel, FX, 1.6, -93.2); add(new THREE.BoxGeometry(0.06, 1.44, 0.06), steel, FX, 1.6, -90.0);            // side rails
  add(new THREE.BoxGeometry(0.16, 0.05, 3.4), steel, 21.32, 2.36, -91.6, [0, 0, -0.35]);                                                                 // sloped rain hood
  for (const [y, z] of [[2.32, -93.2], [2.32, -90.0], [0.88, -93.2], [0.88, -90.0], [1.6, -93.2], [1.6, -90.0]]) add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 6), M.metal, 21.325, y, z, [0, 0, Math.PI / 2]);   // hex bolts
  const col = [0xb23b2f, 0x2a6fd0, 0xd9b520];
  for (let i = 0; i < 3; i++) {                                                                                  // toggle switches: collar + lever + tip
    const z = -90.62 + i * 0.12; add(new THREE.CylinderGeometry(0.026, 0.03, 0.03, 10), brass, 21.35, 1.98, z, [0, 0, Math.PI / 2]);
    add(new THREE.CylinderGeometry(0.008, 0.01, 0.1, 6), M.metal, 21.31, 1.98 + (i === 1 ? -0.015 : 0.02), z, [0, 0, Math.PI / 2 + (i === 1 ? 0.5 : -0.3)]); add(new THREE.SphereGeometry(0.014, 8, 6), dark, 21.265, 1.98 + (i === 1 ? -0.03 : 0.035), z);
  }
  for (let i = 0; i < 3; i++) { const z = -91.1 + i * 0.12; add(new THREE.CylinderGeometry(0.034, 0.034, 0.04, 14), dark, 21.34, 1.62, z, [0, 0, Math.PI / 2]); add(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 14), std({ color: col[i], roughness: 0.5 }), 21.32, 1.62, z, [0, 0, Math.PI / 2]); }   // push buttons
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.05, 16), dark, 21.34, 1.2, -90.4, [0, 0, Math.PI / 2]); add(new THREE.BoxGeometry(0.03, 0.025, 0.09), M.metal, 21.3, 1.2, -90.4, [0.5, 0, 0]);   // rotary selector knob
  add(new THREE.BoxGeometry(0.05, 0.16, 0.05), steel, 21.34, 1.6, -93.05); add(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8), brass, 21.31, 1.6, -93.05, [0, 0, Math.PI / 2]);               // door latch + keyhole
  // conduit entering the top of the cabinet and a cable gland
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), M.rust, 21.6, 2.5, -92.4); add(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8), steel, 21.6, 2.32, -92.4);
}

// ---------------------------------------------------------------------------------------------------------------- start lever
// Rebuilds the contents of the lever group `lg` (position unchanged). The returned object is the pivoting arm: the game only rotates it about z
// (-0.7 at rest, 0.7 when thrown), exactly as it did with the old red bar.
export function buildLever(w, lg) {
  const M = w.M, steel = std({ color: 0x3b4147, roughness: 0.45, metalness: 0.85 }), worn = std({ color: 0x6a6d6e, roughness: 0.35, metalness: 0.9 }), rubber = std({ color: 0x141414, roughness: 0.95 }), red = std({ color: 0xb23b2f, roughness: 0.5, metalness: 0.2 });
  const add = (g, geo, mat, x, y, z, rot = [0, 0, 0]) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(...rot); m.castShadow = true; g.add(m); return m; };
  while (lg.children.length) lg.remove(lg.children[0]);
  // back plate bolted to the wall with a worn painted label
  const [pc, pctx] = cv(256, 320); pctx.fillStyle = '#4a5156'; pctx.fillRect(0, 0, 256, 320); for (let y = 0; y < 320; y += 2) { pctx.fillStyle = `rgba(255,255,255,${R() * 0.04})`; pctx.fillRect(0, y, 256, 1); }
  pctx.fillStyle = '#c9a21c'; pctx.fillRect(14, 14, 228, 40); pctx.fillStyle = '#141414'; pctx.font = 'bold 28px Arial Black, Arial'; pctx.textAlign = 'center'; pctx.fillText('START', 128, 44);
  pctx.fillStyle = '#d6d0b8'; pctx.font = 'bold 20px Arial'; pctx.fillText('RUN', 214, 100); pctx.fillText('OFF', 214, 262); pctx.font = '14px monospace'; pctx.fillText('GEN-1 MAIN STARTER', 128, 304);
  for (const [x, y] of [[22, 76], [234, 76], [22, 292], [234, 292]]) screw(pctx, x, y, 8); grime(pctx, 256, 320, { dust: 1, scratches: 30, rust: 4, drips: 4 });
  const plate = add(lg, new THREE.BoxGeometry(0.03, 0.42, 0.3), std({ map: tex(pc), roughness: 0.55, metalness: 0.5 }), 0.085, 0, 0);
  for (const [y, z] of [[0.17, 0.12], [0.17, -0.12], [-0.17, 0.12], [-0.17, -0.12]]) add(lg, new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6), M.metal, 0.065, y, z, [0, 0, Math.PI / 2]);   // hex bolts
  // quadrant guide: an arc rail with stops at both ends, beside the arm
  add(lg, new THREE.TorusGeometry(0.3, 0.008, 6, 28, 1.7), worn, 0, 0, 0.065, [0, 0, Math.PI - 0.85]);
  for (const a of [-0.85, 0.85]) add(lg, new THREE.BoxGeometry(0.03, 0.03, 0.03), steel, -Math.cos(a) * 0.3, -Math.sin(a) * 0.3, 0.065);
  // pivot housing
  add(lg, new THREE.CylinderGeometry(0.07, 0.07, 0.12, 16), steel, 0.0, 0, 0.0, [Math.PI / 2, 0, 0]); add(lg, new THREE.CylinderGeometry(0.035, 0.035, 0.16, 12), worn, 0.0, 0, 0.0, [Math.PI / 2, 0, 0]);
  add(lg, new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6), M.metal, 0, 0, 0.088, [Math.PI / 2, 0, 0]);
  // the arm: forged steel shaft, clevis at the pivot, ribbed rubber grip, red ball end. Pivot is the arm group's origin.
  const arm = new THREE.Group(); arm.rotation.z = -0.7; lg.add(arm);
  add(arm, new THREE.BoxGeometry(0.1, 0.05, 0.1), steel, -0.04, 0, 0);                                                         // clevis block around the pivot
  add(arm, new THREE.CylinderGeometry(0.016, 0.02, 0.3, 10), worn, -0.19, 0, 0, [0, 0, Math.PI / 2]);                           // shaft (slightly tapered)
  add(arm, new THREE.CylinderGeometry(0.03, 0.03, 0.13, 12), rubber, -0.36, 0, 0, [0, 0, Math.PI / 2]);                         // grip
  for (let i = 0; i < 5; i++) add(arm, new THREE.CylinderGeometry(0.032, 0.032, 0.008, 12), std({ color: 0x050505, roughness: 1 }), -0.32 - i * 0.025, 0, 0, [0, 0, Math.PI / 2]);   // grip ribs
  add(arm, new THREE.SphereGeometry(0.036, 12, 10), red, -0.435, 0, 0);                                                         // knob
  add(arm, new THREE.CylinderGeometry(0.034, 0.034, 0.012, 12), steel, -0.29, 0, 0, [0, 0, Math.PI / 2]);                        // collar under the grip
  return arm;
}

// ---------------------------------------------------------------------------------------------------------------- CB-7 control board
// `pcb` is the existing item group (centre of a 0.26 x 0.02 x 0.18 board). Adds a printed solder-mask texture, components, connectors, screws, a heat sink.
export function detailBoard(pcb, M) {
  const [c, ctx] = cv(512, 352); ctx.fillStyle = '#1d5a33'; ctx.fillRect(0, 0, 512, 352);
  for (let i = 0; i < 70; i++) { ctx.strokeStyle = `rgba(${150 + R() * 60},${180 + R() * 40},${110 + R() * 40},0.35)`; ctx.lineWidth = 2; ctx.beginPath(); let x = R() * 512, y = R() * 352; ctx.moveTo(x, y); for (let k = 0; k < 3; k++) { if (k % 2) y += (R() - 0.5) * 80; else x += (R() - 0.5) * 120; ctx.lineTo(x, y); } ctx.stroke(); }
  for (let i = 0; i < 90; i++) { ctx.fillStyle = '#c9b06a'; ctx.beginPath(); ctx.arc(R() * 512, R() * 352, 3 + R() * 2, 0, 6.283); ctx.fill(); }          // pads
  ctx.fillStyle = 'rgba(235,235,215,0.8)'; ctx.font = 'bold 26px monospace'; ctx.fillText('GEN-1 CTRL  REV C', 24, 40); ctx.font = '15px monospace'; ctx.fillText('(C) HALVERSON 2009   MADE IN USA', 24, 330); ctx.fillText('J1', 30, 120); ctx.fillText('J2', 440, 120); ctx.fillText('U3', 250, 150);
  ctx.strokeStyle = 'rgba(235,235,215,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(120, 90, 90, 70); ctx.strokeRect(230, 170, 110, 70);
  for (const [x, y] of [[16, 16], [496, 16], [16, 336], [496, 336]]) { ctx.fillStyle = '#c9b06a'; ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.283); ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 6.283); ctx.fill(); }
  grime(ctx, 512, 352, { dust: 1.2, scratches: 40, rust: 0, drips: 0 });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.18), std({ map: tex(c), roughness: 0.4, metalness: 0.1 })); top.rotation.x = -Math.PI / 2; top.position.y = 0.0106; pcb.add(top);
  const add = (geo, mat, x, y, z, rot = [0, 0, 0]) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(...rot); pcb.add(m); return m; };
  const alu = std({ color: 0x9aa0a4, roughness: 0.4, metalness: 0.9 }), gold = std({ color: 0xc9a23a, roughness: 0.3, metalness: 1 }), blue = std({ color: 0x1f3f7a, roughness: 0.5 }), white = std({ color: 0xd8d4c4, roughness: 0.6 });
  for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.05, 0.03, 0.003), alu, 0.075, 0.025, -0.06 + i * 0.012);                  // heat-sink fins
  add(new THREE.BoxGeometry(0.05, 0.006, 0.09), alu, 0.075, 0.012, -0.02);
  for (const [x, z, h] of [[-0.1, -0.05, 0.035], [-0.07, -0.05, 0.035], [-0.1, 0.0, 0.028]]) { add(new THREE.CylinderGeometry(0.01, 0.01, h, 12), blue, x, 0.01 + h / 2, z); add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.002, 12), alu, x, 0.012 + h, z); }   // electrolytic caps
  add(new THREE.BoxGeometry(0.04, 0.012, 0.03), M.black, 0.005, 0.016, 0.03); for (let i = 0; i < 6; i++) { add(new THREE.BoxGeometry(0.002, 0.003, 0.006), alu, -0.012 + i * 0.0145 * 0.7 + 0.005, 0.012, 0.047); add(new THREE.BoxGeometry(0.002, 0.003, 0.006), alu, -0.012 + i * 0.0145 * 0.7 + 0.005, 0.012, 0.013); }
  add(new THREE.BoxGeometry(0.05, 0.016, 0.014), white, -0.095, 0.018, 0.075); for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(0.003, 0.012, 0.003), gold, -0.115 + i * 0.0065, 0.03, 0.075);   // header J1
  add(new THREE.BoxGeometry(0.014, 0.016, 0.05), white, 0.12, 0.018, 0.03); for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.003, 0.012, 0.003), gold, 0.12, 0.03, 0.007 + i * 0.0085);   // header J2
  for (let i = 0; i < 12; i++) add(new THREE.BoxGeometry(0.008, 0.004, 0.012), gold, -0.12 + i * 0.0105, 0.001, 0.093);                // edge-connector fingers
  add(new THREE.SphereGeometry(0.004, 8, 6), std({ color: 0x401010, emissive: 0x300505, emissiveIntensity: 0.4 }), 0.1, 0.014, 0.07);   // dead LED
  for (const [x, z] of [[-0.12, -0.075], [0.12, -0.075], [-0.12, 0.075], [0.12, 0.075]]) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), alu, x, 0.013, z); add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 6), M.black, x, 0.016, z); }   // mounting screws
}

// ---------------------------------------------------------------------------------------------------------------- R-2 relay
// `relay` is the existing item group (a 0.14 x 0.16 x 0.1 blue block with the R-2 sticker on its +z face). Adds a flange, cover, terminals, screws, print.
export function detailRelay(relay, M) {
  const add = (geo, mat, x, y, z, rot = [0, 0, 0]) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(...rot); relay.add(m); return m; };
  const flange = std({ color: 0x15171c, roughness: 0.7 }), brass = std({ color: 0xb8913a, roughness: 0.35, metalness: 0.9 }), steel = std({ color: 0x9a9fa3, roughness: 0.4, metalness: 0.9 }), cover = std({ color: 0x3a5f9a, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.85 });
  add(new THREE.BoxGeometry(0.17, 0.014, 0.12), flange, 0, -0.087, 0);                                                          // base flange
  add(new THREE.BoxGeometry(0.15, 0.008, 0.108), cover, 0, 0.084, 0);                                                           // top cover lip
  for (const [x, z] of [[-0.075, -0.05], [0.075, -0.05], [-0.075, 0.05], [0.075, 0.05]]) { add(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 8), steel, x, -0.08, z); }     // flange screws
  for (let i = 0; i < 4; i++) { add(new THREE.BoxGeometry(0.014, 0.03, 0.004), brass, -0.045 + i * 0.03, -0.1, 0.03); add(new THREE.BoxGeometry(0.014, 0.03, 0.004), brass, -0.045 + i * 0.03, -0.1, -0.03); }   // spade terminals under the base
  for (let i = 0; i < 4; i++) { add(new THREE.CylinderGeometry(0.0065, 0.0065, 0.014, 8), steel, -0.045 + i * 0.03, 0.093, 0.025); }                                          // terminal screws on top
  add(new THREE.BoxGeometry(0.024, 0.012, 0.024), std({ color: 0xc8a420, roughness: 0.5 }), 0.045, 0.092, -0.025);              // yellow manual-test button
  add(new THREE.SphereGeometry(0.004, 8, 6), std({ color: 0x401010, emissive: 0x300505, emissiveIntensity: 0.3 }), -0.05, 0.09, -0.03);
  // printed rating and coil data (separate from the existing R-2 sticker, which stays on the +z face)
  const [c, ctx] = cv(256, 128); ctx.fillStyle = '#2b4f8a'; ctx.fillRect(0, 0, 256, 128); ctx.fillStyle = '#e9e5d4'; ctx.font = 'bold 22px monospace'; ctx.fillText('RELAY  DPDT', 14, 32); ctx.font = '17px monospace'; ctx.fillText('COIL 24VDC  520 OHM', 14, 58); ctx.fillText('10A 250VAC / 28VDC', 14, 82); ctx.fillText('T-STYLE  LOT 0714', 14, 106);
  ctx.strokeStyle = '#e9e5d4'; ctx.lineWidth = 2; ctx.strokeRect(150, 8, 98, 20); grime(ctx, 256, 128, { dust: 1, scratches: 20, rust: 0, drips: 2 });
  const info = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.06), std({ map: tex(c), roughness: 0.5 })); info.position.set(0, -0.045, 0.0515); relay.add(info);
  const [d, dctx] = cv(64, 64); grime(dctx, 64, 64, { dust: 1, scratches: 4, rust: 1, drips: 1 });                                // dust film over the housing sides
  const sideMat = std({ map: tex(d), roughness: 0.9, transparent: true, opacity: 0.6, depthWrite: false });
  const side = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.16), sideMat); side.rotation.y = Math.PI / 2; side.position.set(0.0705, 0, 0); relay.add(side);
}
