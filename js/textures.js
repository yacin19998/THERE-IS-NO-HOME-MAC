// Procedural canvas textures + material library + decals. Everything is generated locally (no image downloads).
import * as THREE from 'three';

let seed = 1337;
const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const rgba = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

function speckle(ctx, w, h, n, size, col, spread, alpha = 0.5) {
  for (let i = 0; i < n; i++) {
    const v = (R() - 0.5) * spread;
    ctx.fillStyle = rgba(col[0] + v, col[1] + v, col[2] + v, alpha);
    ctx.fillRect(R() * w, R() * h, 1 + R() * size, 1 + R() * size);
  }
}
function stains(ctx, w, h, n, col, maxR) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, r = 8 + R() * maxR;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col[0], col[1], col[2], 0.25 + R() * 0.25));
    g.addColorStop(1, rgba(col[0], col[1], col[2], 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
function streaks(ctx, w, h, n, col) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h * 0.6, l = 30 + R() * h * 0.5;
    const g = ctx.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, rgba(col[0], col[1], col[2], 0)); g.addColorStop(0.3, rgba(col[0], col[1], col[2], 0.25)); g.addColorStop(1, rgba(col[0], col[1], col[2], 0));
    ctx.fillStyle = g; ctx.fillRect(x, y, 1 + R() * 3, l);
  }
}
function cracks(ctx, w, h, n) {
  ctx.strokeStyle = 'rgba(20,20,20,0.55)'; ctx.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    let x = R() * w, y = R() * h; ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (R() - 0.5) * 40; y += (R() - 0.2) * 30; ctx.lineTo(x, y); }
    ctx.stroke();
  }
}

const PAINT = {
  concrete(ctx, w, h) {
    ctx.fillStyle = '#6f6d68'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 9000, 3, [110, 108, 102], 70, 0.5); stains(ctx, w, h, 14, [40, 38, 34], 90);
    stains(ctx, w, h, 5, [90, 60, 30], 60); cracks(ctx, w, h, 5); streaks(ctx, w, h, 12, [30, 30, 28]);
  },
  concreteDark(ctx, w, h) {
    ctx.fillStyle = '#4a4946'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 8000, 3, [80, 80, 76], 60, 0.5); stains(ctx, w, h, 16, [20, 20, 18], 100); cracks(ctx, w, h, 6);
  },
  tile(ctx, w, h) {
    const t = w / 8;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const a = (x + y) % 2; ctx.fillStyle = a ? '#8b8574' : '#6a6558'; ctx.fillRect(x * t, y * t, t, t);
    }
    ctx.strokeStyle = 'rgba(20,18,14,0.7)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(i * t, 0); ctx.lineTo(i * t, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * t); ctx.lineTo(w, i * t); ctx.stroke(); }
    speckle(ctx, w, h, 6000, 3, [90, 85, 75], 60, 0.5); stains(ctx, w, h, 14, [35, 28, 20], 90); cracks(ctx, w, h, 4);
  },
  plasterTeal(ctx, w, h) {
    ctx.fillStyle = '#5c8a86'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a98d4b'; ctx.fillRect(0, h * 0.62, w, h * 0.38);
    ctx.fillStyle = '#d7cfb3'; ctx.fillRect(0, h * 0.6, w, 6);
    speckle(ctx, w, h, 7000, 3, [110, 120, 110], 70, 0.45); streaks(ctx, w, h, 20, [25, 22, 18]);
    stains(ctx, w, h, 12, [50, 36, 22], 80);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = rgba(190, 180, 150, 0.5); ctx.fillRect(R() * w, R() * h * 0.6, 10 + R() * 40, 8 + R() * 30); }
  },
  plasterYellow(ctx, w, h) {
    ctx.fillStyle = '#b9a45c'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9a4b45'; ctx.fillRect(0, h * 0.75, w, h * 0.25);
    speckle(ctx, w, h, 7000, 3, [120, 110, 80], 70, 0.45); streaks(ctx, w, h, 22, [30, 24, 16]); stains(ctx, w, h, 12, [55, 40, 20], 90);
  },
  metal(ctx, w, h) {
    ctx.fillStyle = '#575c60'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = 70 + R() * 50; ctx.strokeStyle = rgba(v, v + 4, v + 8, 0.25); ctx.beginPath(); const y = R() * h; ctx.moveTo(0, y); ctx.lineTo(w, y + (R() - 0.5) * 3); ctx.stroke(); }
    stains(ctx, w, h, 8, [20, 20, 20], 70); speckle(ctx, w, h, 2500, 2, [120, 120, 120], 60, 0.4);
  },
  rust(ctx, w, h) {
    ctx.fillStyle = '#5a4a40'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { const v = 60 + R() * 50; ctx.strokeStyle = rgba(v + 10, v, v - 10, 0.25); ctx.beginPath(); const y = R() * h; ctx.moveTo(0, y); ctx.lineTo(w, y + (R() - 0.5) * 3); ctx.stroke(); }
    stains(ctx, w, h, 30, [140, 70, 30], 90); stains(ctx, w, h, 10, [30, 20, 15], 80); speckle(ctx, w, h, 4000, 3, [130, 80, 50], 80, 0.5);
  },
  wood(ctx, w, h) {
    ctx.fillStyle = '#654a33'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) { const v = 70 + R() * 60; ctx.strokeStyle = rgba(v, v * 0.7, v * 0.45, 0.3); ctx.beginPath(); const x = R() * w; ctx.moveTo(x, 0); ctx.lineTo(x + (R() - 0.5) * 12, h); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(15,10,6,0.7)'; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo((i * w) / 4, 0); ctx.lineTo((i * w) / 4, h); ctx.stroke(); }
    stains(ctx, w, h, 8, [25, 18, 10], 70);
  },
  rubber(ctx, w, h) {
    ctx.fillStyle = '#1d1d1f'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2e2e30'; for (let y = 0; y < h; y += 24) ctx.fillRect(0, y, w, 6);
    speckle(ctx, w, h, 2500, 2, [50, 50, 50], 40, 0.4);
  },
  grate(ctx, w, h) {
    ctx.fillStyle = '#2a2c2e'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6d7276'; ctx.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(i * (w / 8), 0); ctx.lineTo(i * (w / 8), h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * (h / 8)); ctx.lineTo(w, i * (h / 8)); ctx.stroke(); }
    stains(ctx, w, h, 8, [110, 60, 30], 50);
  },
  ground(ctx, w, h) {
    ctx.fillStyle = '#2f3a24'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 14000, 4, [60, 80, 40], 90, 0.55); stains(ctx, w, h, 20, [45, 38, 26], 110); stains(ctx, w, h, 8, [20, 28, 15], 80);
  },
  asphalt(ctx, w, h) {
    ctx.fillStyle = '#303234'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 12000, 3, [70, 72, 74], 80, 0.5); cracks(ctx, w, h, 8); stains(ctx, w, h, 10, [15, 15, 15], 90);
  },
  fabricBlue(ctx, w, h) {
    ctx.fillStyle = '#2c5f97'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(10,30,60,0.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 4) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
    speckle(ctx, w, h, 9000, 2, [70, 120, 170], 80, 0.5); stains(ctx, w, h, 14, [20, 24, 30], 70); stains(ctx, w, h, 6, [110, 80, 40], 50);
  },
};

const TEXCACHE = {};
function canvasTex(name, size, srgb) {
  const key = name + (srgb ? 's' : 'l');
  if (TEXCACHE[key]) return TEXCACHE[key];
  if (!TEXCACHE['c_' + name]) {
    const [c, ctx] = cv(size); PAINT[name](ctx, size, size); TEXCACHE['c_' + name] = c;
  }
  const t = new THREE.CanvasTexture(TEXCACHE['c_' + name]);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return (TEXCACHE[key] = t);
}

// Material library. userData.tile = metres per texture repeat (used for world-scaled UVs).
export function createMaterials(aniso = 4, envMap = null) {
  const M = {};
  const std = (name, paint, { tile = 3, rough = 0.9, metal = 0, bump = 1.2, color = 0xffffff, size = 256, env = 0.3 } = {}) => {
    const map = canvasTex(paint, size, true), bm = canvasTex(paint, size, false);
    map.anisotropy = aniso; bm.anisotropy = aniso;
    const m = new THREE.MeshStandardMaterial({ map, bumpMap: bm, bumpScale: bump, roughness: rough, metalness: metal, color, envMap, envMapIntensity: env });
    m.userData.tile = tile; M[name] = m; return m;
  };
  std('concrete', 'concrete', { tile: 3 });
  std('concreteDark', 'concreteDark', { tile: 3 });
  std('tile', 'tile', { tile: 2.4, rough: 0.75 });
  std('plasterTeal', 'plasterTeal', { tile: 3 });
  std('plasterYellow', 'plasterYellow', { tile: 3 });
  std('metal', 'metal', { tile: 2, rough: 0.55, metal: 0.8, env: 0.6 });
  std('rust', 'rust', { tile: 2, rough: 0.85, metal: 0.5 });
  std('wood', 'wood', { tile: 1.5, rough: 0.8 });
  std('rubber', 'rubber', { tile: 1, rough: 0.95 });
  std('grate', 'grate', { tile: 1, rough: 0.6, metal: 0.7, bump: 2 });
  std('ground', 'ground', { tile: 6, rough: 1 });
  std('asphalt', 'asphalt', { tile: 5, rough: 0.35, env: 0.5 });
  std('fabricBlue', 'fabricBlue', { tile: 0.8, rough: 1, bump: 0.8 });
  M.paintCache = {};
  M.paint = (hex, rough = 0.7, metal = 0) => {
    const k = hex + '_' + rough + '_' + metal;
    return M.paintCache[k] || (M.paintCache[k] = Object.assign(new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }), { userData: { tile: 2 } }));
  };
  M.glass = new THREE.MeshStandardMaterial({ color: 0x9fb8c0, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false });
  M.glass.userData.tile = 2;
  M.black = M.paint(0x0b0b0c, 0.9);
  M.cream = M.paint(0xb8ae94, 0.85);
  return M;
}

// ---------------------------------------------------------------- decals
function texFrom(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export function drawSign(text, w = 1024, h = 256, bg = '#1a1612', fg = '#e9c76a', font = 'bold 150px Impact, Arial Black, sans-serif', dead = []) {
  const [c, ctx] = cv(w, h);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const cw = ctx.measureText(text).width, startX = w / 2 - cw / 2; let x = startX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], mw = ctx.measureText(ch).width;
    ctx.fillStyle = dead.includes(i) ? 'rgba(90,70,30,0.35)' : fg;
    ctx.textAlign = 'left'; ctx.fillText(ch, x, h / 2 + 4); x += mw;
  }
  return c;
}

function poster(ctx, w, h, hue, title, sub) {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `hsl(${hue},55%,52%)`); g.addColorStop(1, `hsl(${hue + 40},45%,38%)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,240,200,0.9)'; ctx.beginPath(); ctx.arc(w / 2, h * 0.45, w * 0.28, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(40,30,20,0.8)'; ctx.beginPath(); ctx.arc(w / 2 - 22, h * 0.42, 10, 0, 7); ctx.arc(w / 2 + 22, h * 0.42, 10, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,20,0.8)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(w / 2, h * 0.46, 44, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.fillStyle = '#fff4d0'; ctx.font = `bold ${w * 0.11}px Arial Black, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(title, w / 2, h * 0.12);
  ctx.font = `${w * 0.07}px Arial, sans-serif`; ctx.fillText(sub, w / 2, h * 0.92);
  stainsOver(ctx, w, h);
}
function stainsOver(ctx, w, h) { stains(ctx, w, h, 8, [40, 30, 20], 60); streaks(ctx, w, h, 8, [20, 16, 10]); speckle(ctx, w, h, 1200, 2, [200, 190, 170], 80, 0.25); }

export function posterTex(i = 0) {
  const [c, ctx] = cv(256, 384);
  const T = [['PLAY!', 'WHERE PLAY NEVER ENDS'], ['FAMILY DAY', 'OCTOBER 17 - BRING THE KIDS'], ['SAFETY FIRST', 'SMILE. WE ARE WATCHING.'], ['NEW!', 'EVERPLAY FRIENDS']];
  poster(ctx, 256, 384, [20, 190, 340, 100][i % 4], ...T[i % 4]);
  return texFrom(c);
}

export function warningTex(text = 'DANGER', sub = 'HIGH VOLTAGE') {
  const [c, ctx] = cv(256, 192);
  ctx.fillStyle = '#c9a21c'; ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = '#111'; ctx.font = 'bold 56px Arial Black, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(text, 128, 70);
  ctx.font = 'bold 26px Arial, sans-serif'; ctx.fillText(sub, 128, 120);
  ctx.beginPath(); ctx.moveTo(128, 130); ctx.lineTo(152, 175); ctx.lineTo(104, 175); ctx.closePath(); ctx.fill();
  stainsOver(ctx, 256, 192);
  return texFrom(c);
}

export function signTex(text, opts = {}) {
  return texFrom(drawSign(text, opts.w || 512, opts.h || 128, opts.bg || '#1b2230', opts.fg || '#d9d4c0', opts.font || 'bold 70px Arial, sans-serif', opts.dead || []));
}

export function screenTex(lines, color = '#7dff9a') {
  const [c, ctx] = cv(256, 192);
  ctx.fillStyle = '#031006'; ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = color; ctx.font = '13px monospace';
  lines.forEach((l, i) => ctx.fillText(l, 10, 22 + i * 16));
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < 192; y += 3) ctx.fillRect(0, y, 256, 1);
  return texFrom(c);
}

export function windowTex(broken = false) {
  const [c, ctx] = cv(256, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#2a3a52'); g.addColorStop(1, '#10161f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#0a0b0c'; ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 504); ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 512); ctx.moveTo(0, 170); ctx.lineTo(256, 170); ctx.moveTo(0, 340); ctx.lineTo(256, 340); ctx.stroke();
  if (broken) {
    ctx.fillStyle = '#000'; for (let i = 0; i < 4; i++) { ctx.beginPath(); const x = R() * 200 + 20, y = R() * 400 + 20; ctx.moveTo(x, y); for (let k = 0; k < 6; k++) ctx.lineTo(x + (R() - 0.5) * 90, y + (R() - 0.5) * 90); ctx.fill(); }
    ctx.strokeStyle = 'rgba(200,220,230,0.5)'; ctx.lineWidth = 1; for (let i = 0; i < 18; i++) { ctx.beginPath(); const x = R() * 256, y = R() * 512; ctx.moveTo(x, y); ctx.lineTo(x + (R() - 0.5) * 120, y + (R() - 0.5) * 120); ctx.stroke(); }
  }
  stainsOver(ctx, 256, 512);
  return texFrom(c);
}

export function muralTex(variant = 0) {
  const [c, ctx] = cv(1024, 384);
  const g = ctx.createLinearGradient(0, 0, 0, 384); g.addColorStop(0, '#4a7ba8'); g.addColorStop(1, '#8bb27a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 384);
  const cols = ['#c94f3d', '#e0b73a', '#3f8f6b', '#7b4fa0', '#d97a2b'];
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 110 + (R() - 0.5) * 30, y = 230 + (R() - 0.5) * 60, s = 40 + R() * 30;
    ctx.fillStyle = cols[(i + variant) % cols.length]; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x - s * 0.7, y - s * 0.8, s * 0.35, 0, 7); ctx.arc(x + s * 0.7, y - s * 0.8, s * 0.35, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - s * 0.3, y - s * 0.1, s * 0.16, 0, 7); ctx.arc(x + s * 0.3, y - s * 0.1, s * 0.16, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x - s * 0.3, y - s * 0.1, s * 0.07, 0, 7); ctx.arc(x + s * 0.3, y - s * 0.1, s * 0.07, 0, 7); ctx.fill();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y + s * 0.1, s * 0.45, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  }
  ctx.fillStyle = '#fff6d8'; ctx.font = 'bold 70px Arial Black, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(variant ? 'EVERY TOY HAS A FRIEND' : 'WONDERLAND', 512, 90);
  stainsOver(ctx, 1024, 384); streaks(ctx, 1024, 384, 30, [10, 10, 10]);
  return texFrom(c);
}

export function everplayTex() {
  const [c, ctx] = cv(512, 192);
  ctx.fillStyle = '#b01c1c'; ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = '#f2e8e0'; ctx.font = 'bold 44px Arial Black, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('PROJECT EVERPLAY', 256, 70); ctx.font = 'bold 30px Arial, sans-serif'; ctx.fillText('RESTRICTED ACCESS', 256, 118);
  ctx.strokeStyle = '#f2e8e0'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, 492, 172);
  stainsOver(ctx, 512, 192);
  return texFrom(c);
}

export function blueprintTex() {
  const [c, ctx] = cv(512, 384);
  ctx.fillStyle = '#16355c'; ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = 'rgba(180,210,255,0.5)'; ctx.lineWidth = 1;
  for (let i = 0; i < 512; i += 16) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 384); ctx.stroke(); }
  for (let i = 0; i < 384; i += 16) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke(); }
  ctx.strokeStyle = '#d6e6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(256, 90, 40, 0, 7); ctx.moveTo(256, 130); ctx.lineTo(256, 260); ctx.moveTo(256, 160); ctx.lineTo(120, 330); ctx.moveTo(256, 160); ctx.lineTo(392, 330); ctx.moveTo(256, 260); ctx.lineTo(220, 360); ctx.moveTo(256, 260); ctx.lineTo(292, 360); ctx.stroke();
  ctx.fillStyle = '#d6e6ff'; ctx.font = '16px monospace'; ctx.fillText('EVERPLAY-001  FRAME REV.7', 20, 30); ctx.fillText('LEARNING CORE INTERFACE: HEAD', 290, 60);
  return texFrom(c);
}

// Canvases used in the document reader
export function docImage(kind) {
  const [c, ctx] = cv(420, 280);
  if (kind === 'photo') {
    const g = ctx.createLinearGradient(0, 0, 0, 280); g.addColorStop(0, '#8a8066'); g.addColorStop(1, '#4e4838'); ctx.fillStyle = g; ctx.fillRect(0, 0, 420, 280);
    for (let i = 0; i < 9; i++) {
      const x = 40 + (i % 5) * 75, y = 60 + Math.floor(i / 5) * 90;
      ctx.fillStyle = '#2a2620'; ctx.beginPath(); ctx.arc(x, y, 18, 0, 7); ctx.fill(); ctx.fillRect(x - 24, y + 18, 48, 50);
      if (i === 2 || i === 6) { ctx.strokeStyle = '#b01c1c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - 20, y - 20); ctx.lineTo(x + 20, y + 20); ctx.moveTo(x + 20, y - 20); ctx.lineTo(x - 20, y + 20); ctx.stroke(); }
    }
    ctx.fillStyle = '#d9b82b'; ctx.fillRect(360, 180, 30, 70); ctx.beginPath(); ctx.arc(375, 168, 14, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8c0d0'; ctx.fillRect(388, 205, 8, 22);
  } else if (kind === 'drawing') {
    ctx.fillStyle = '#e8e2cf'; ctx.fillRect(0, 0, 420, 280);
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.strokeStyle = '#2f64b0'; ctx.beginPath(); ctx.arc(130, 70, 28, 0, 7); ctx.moveTo(130, 98); ctx.lineTo(130, 200); ctx.moveTo(130, 120); ctx.lineTo(60, 250); ctx.moveTo(130, 120); ctx.lineTo(210, 250); ctx.moveTo(130, 200); ctx.lineTo(105, 265); ctx.moveTo(130, 200); ctx.lineTo(155, 265); ctx.stroke();
    ctx.beginPath(); ctx.arc(130, 78, 14, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
    ctx.strokeStyle = '#d6a31c'; ctx.beginPath(); ctx.arc(290, 150, 16, 0, 7); ctx.moveTo(290, 166); ctx.lineTo(290, 220); ctx.moveTo(290, 180); ctx.lineTo(215, 215); ctx.moveTo(290, 180); ctx.lineTo(340, 215); ctx.moveTo(290, 220); ctx.lineTo(275, 262); ctx.moveTo(290, 220); ctx.lineTo(305, 262); ctx.stroke();
    ctx.fillStyle = '#222'; ctx.font = '20px Comic Sans MS, cursive'; ctx.fillText('ME + MR. GRIN', 130, 30);
  } else if (kind === 'grin') {
    ctx.fillStyle = '#04120d'; ctx.fillRect(0, 0, 420, 280);
    ctx.fillStyle = '#2f6aa8'; ctx.beginPath(); ctx.ellipse(210, 120, 70, 82, 0, 0, 7); ctx.fill();
    ctx.fillRect(196, 195, 28, 40); ctx.fillRect(130, 232, 160, 48);
    ctx.strokeStyle = '#2f6aa8'; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(135, 240); ctx.lineTo(70, 280); ctx.moveTo(285, 240); ctx.lineTo(350, 280); ctx.stroke();
    ctx.fillStyle = '#eee'; ctx.beginPath(); ctx.arc(180, 100, 16, 0, 7); ctx.arc(240, 100, 16, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(184, 103, 7, 0, 7); ctx.arc(236, 98, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#080808'; ctx.beginPath(); ctx.ellipse(210, 150, 52, 30, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#f0f0e8'; for (let i = 0; i < 9; i++) ctx.fillRect(162 + i * 12, 148 + Math.sin((i / 8) * Math.PI) * 22, 8, 9);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < 280; y += 3) ctx.fillRect(0, y, 420, 1);
    ctx.fillStyle = '#7dff9a'; ctx.font = '14px monospace'; ctx.fillText('SUBJECT 001', 12, 22);
  }
  return c;
}

export function makeEnvMap(renderer) {
  const s = new THREE.Scene();
  const g = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const pos = g.geometry.attributes.position, col = [];
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10; const v = 0.12 + Math.max(0, y) * 0.2; col.push(v * 0.8, v * 0.9, v); }
  g.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  s.add(g);
  const light = new THREE.Mesh(new THREE.PlaneGeometry(6, 2), new THREE.MeshBasicMaterial({ color: 0xbfd0ff, side: THREE.DoubleSide }));
  light.position.set(0, 8, 0); light.rotation.x = Math.PI / 2; s.add(light);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.04); pm.dispose();
  return rt.texture;
}
