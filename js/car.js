// Fictional, heavily damaged black compact hatchback (an original design; it does not reproduce any real vehicle or incident).
// Procedural, no external assets. The body is ONE smooth lofted shell (arc-length parameterised cross-sections, ~46k triangles) with
// real vertex-displaced dents/crush, alpha-cut bullet holes and torn openings, a clear-coat physical paint driven by an
// albedo / bump / (clear-coat, roughness, metalness) texture set, and a red message painted onto the driver's side.
// A private seeded RNG keeps the level's shared random stream untouched.
import * as THREE from 'three';

// ------------------------------------------------------------------ utilities
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sm = (t) => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hash2(ix, iy, s) { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s), c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s), u = sm(fx), v = sm(fy); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, y, s, o = 3) { let t = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { t += a * vnoise(x * f, y * f, s + i * 17); a *= 0.5; f *= 2.03; } return t / 0.875; }
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function hermite(P, x) {   // smooth piecewise-cubic through control points [[x, y], ...]
  const n = P.length; if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1];
  let i = 1; while (P[i][0] < x) i++; const p0 = P[i - 1], p1 = P[i], h = p1[0] - p0[0], t = (x - p0[0]) / h;
  const m = (k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p0[1] + (t3 - 2 * t2 + t) * h * m(i - 1) + (-2 * t3 + 3 * t2) * p1[1] + (t3 - t2) * h * m(i);
}

// ------------------------------------------------------------------ body shape (local metres: +x forward, +y up, z lateral, driver at -z)
const HALF = 1.8;
const HTOP = [[-1.8, 0.84], [-1.72, 0.92], [-1.3, 0.95], [0.7, 0.95], [0.95, 0.92], [1.3, 0.82], [1.62, 0.72], [1.8, 0.62]];
const HBOT = [[-1.8, 0.34], [-1.55, 0.25], [-1.3, 0.21], [1.3, 0.21], [1.55, 0.25], [1.8, 0.32]];
const WID = [[-1.8, 0.7], [-1.5, 0.78], [-1.0, 0.81], [1.0, 0.81], [1.5, 0.78], [1.8, 0.7]];
function section(x) {
  const ax = Math.abs(x), cap = ax > 1.66 ? Math.sqrt(Math.max(0, 1 - ((ax - 1.66) / 0.14) ** 2)) : 1;
  const Ht = hermite(HTOP, x), Hb = hermite(HBOT, x), W = hermite(WID, x) * cap, yc = (Ht + Hb) / 2, hh = ((Ht - Hb) / 2) * Math.sqrt(cap);
  return { W, yc, hh, Ht, Hb, n: 4 - 1.3 * sm(clamp((ax - 1.2) / 0.6, 0, 1)) };
}
const sup = (S, phi) => { const c = Math.cos(phi), s = Math.sin(phi); return [-S.W * Math.sign(c) * Math.pow(Math.abs(c), 2 / S.n), S.yc + S.hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / S.n)]; };   // [z, y]; phi 0 = driver flank, pi/2 = roof line, pi = passenger flank
function resample(S, nV) {   // nV+1 points at uniform arc length, from underside-centre round the driver flank, over the top, down the passenger flank
  const M = 600, z = new Float32Array(M + 1), y = new Float32Array(M + 1), L = new Float32Array(M + 1);
  for (let k = 0; k <= M; k++) { const p = sup(S, -Math.PI / 2 + (2 * Math.PI * k) / M); z[k] = p[0]; y[k] = p[1]; if (k) L[k] = L[k - 1] + Math.hypot(z[k] - z[k - 1], y[k] - y[k - 1]); }
  const oz = new Float32Array(nV + 1), oy = new Float32Array(nV + 1); let k = 1;
  for (let j = 0; j <= nV; j++) { const t = (j / nV) * L[M]; while (k < M && L[k] < t) k++; const f = (t - L[k - 1]) / ((L[k] - L[k - 1]) || 1); oz[j] = z[k - 1] + (z[k] - z[k - 1]) * f; oy[j] = y[k - 1] + (y[k] - y[k - 1]) * f; }
  return { z: oz, y: oy, total: L[M] };
}
// nominal section → texture mapping (the lofted shell is textured with v = arc fraction of this nominal section)
const NOM = { W: 0.81, yc: 0.58, hh: 0.37, n: 4 };
const NT = (() => { const M = 2400, v = new Float32Array(M + 1), z = new Float32Array(M + 1), y = new Float32Array(M + 1); let L = 0; for (let k = 0; k <= M; k++) { const p = sup(NOM, -Math.PI / 2 + (2 * Math.PI * k) / M); z[k] = p[0]; y[k] = p[1]; if (k) L += Math.hypot(z[k] - z[k - 1], y[k] - y[k - 1]); v[k] = L; } for (let k = 0; k <= M; k++) v[k] /= L; return { M, v, z, y, total: L }; })();
const TW = 3072, TH = 1536, PPU = TW / (2 * HALF), PPV = TH / NT.total;
const uOf = (x) => (x + HALF) / (2 * HALF);
function sideV(y) { const { M, v, y: Y } = NT; let lo = 0, hi = M / 2; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Y[m] < y) lo = m; else hi = m; } const f = (y - Y[lo]) / ((Y[hi] - Y[lo]) || 1); return v[lo] + (v[hi] - v[lo]) * clamp(f, 0, 1); }
function topV(z) { const { M, v, z: Z } = NT; let lo = M / 4, hi = (3 * M) / 4; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Z[m] < z) lo = m; else hi = m; } const f = (z - Z[lo]) / ((Z[hi] - Z[lo]) || 1); return v[lo] + (v[hi] - v[lo]) * clamp(f, 0, 1); }
// texture position (canvas px) of a body point: side -1 / +1 -> h is height y; side 0 -> roof-line, h is lateral z
function TP(x, h, side) { const v = side === 0 ? topV(h) : side < 0 ? sideV(h) : 1 - sideV(h); return [uOf(x) * TW, (1 - v) * TH]; }
function surfacePoint(x, h, side) {   // 3D position on the nominal body for damage placement
  const S = section(x);
  if (side === 0) { const s = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(h) / (S.W || 1), S.n))); return [x, S.yc + S.hh * Math.pow(s, 2 / S.n), h]; }
  const s = clamp((h - S.yc) / (S.hh || 1), -1, 1), sg = Math.sign(s) * Math.pow(Math.abs(s), S.n / 2), c = Math.sqrt(1 - sg * sg); return [x, h, side * S.W * Math.pow(c, 2 / S.n)];
}

// ------------------------------------------------------------------ painting
function Layers(seed) {
  const A = cvs(TW, TH), Bc = cvs(TW, TH), Oc = cvs(TW / 2, TH / 2), a = A.getContext('2d'), b = Bc.getContext('2d'), o = Oc.getContext('2d');
  o.setTransform(0.5, 0, 0, 0.5, 0, 0);
  a.fillStyle = '#0a0b0d'; a.fillRect(0, 0, TW, TH); b.fillStyle = '#808080'; b.fillRect(0, 0, TW, TH); o.fillStyle = 'rgb(235,92,0)'; o.fillRect(0, 0, TW, TH);
  return { A, Bc, Oc, a, b, o, R: rng(seed) };
}
const ell = (c, x, y, r) => { c.beginPath(); c.ellipse(x, y, r * PPU, r * PPV, 0, 0, 7); };
function stroke3(L, x, y, x2, y2, cx, cy, wid, al) {
  const { a, b, o } = L; a.strokeStyle = `rgba(${120 + L.R() * 60 | 0},${120 + L.R() * 60 | 0},${126 + L.R() * 50 | 0},${al})`; a.lineWidth = wid; a.beginPath(); a.moveTo(x, y); a.quadraticCurveTo(cx, cy, x2, y2); a.stroke();
  b.strokeStyle = 'rgba(40,40,40,0.75)'; b.lineWidth = Math.max(1, wid * 0.9); b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(cx, cy, x2, y2); b.stroke();
  o.strokeStyle = `rgba(0,200,150,${al * 1.6})`; o.lineWidth = wid; o.beginPath(); o.moveTo(x, y); o.quadraticCurveTo(cx, cy, x2, y2); o.stroke();
}
function weather(L) {   // dust, rain streaks, road spray, micro-scratches over the whole shell
  const { a, b, o, R } = L;
  for (let i = 0; i < 900; i++) { const x = R() * TW, y = R() * TH, r = 20 + R() * 130, g = a.createRadialGradient(x, y, 0, x, y, r), al = 0.008 + R() * 0.03; g.addColorStop(0, `rgba(104,96,84,${al})`); g.addColorStop(1, 'rgba(104,96,84,0)'); a.fillStyle = g; a.fillRect(x - r, y - r, 2 * r, 2 * r); o.fillStyle = `rgba(30,170,0,${al * 5})`; o.beginPath(); o.arc(x, y, r * 0.6, 0, 7); o.fill(); }
  for (let i = 0; i < 380; i++) { const x = R() * TW, y = R() * TH, l = 40 + R() * 220; a.strokeStyle = `rgba(118,110,98,${0.012 + R() * 0.03})`; a.lineWidth = 1 + R() * 3.5; a.beginPath(); a.moveTo(x, y); a.lineTo(x + (R() - 0.5) * 8, y + l); a.stroke(); }
  for (let i = 0; i < 4200; i++) { const x = R() * TW, y = R() * TH; a.fillStyle = `rgba(96,86,74,${0.05 + R() * 0.18})`; a.fillRect(x, y, 1 + R() * 2, 1 + R() * 2); }   // grit / mud flecks
  for (let i = 0; i < 520; i++) { const x = R() * TW, y = R() * TH, l = 12 + R() * 110, ang = (R() - 0.5) * 1.0 + (R() < 0.3 ? 1.57 : 0); stroke3(L, x, y, x + Math.cos(ang) * l, y + Math.sin(ang) * l, x + Math.cos(ang) * l / 2 + (R() - 0.5) * 8, y + Math.sin(ang) * l / 2 + (R() - 0.5) * 8, 0.6 + R() * 0.9, 0.06 + R() * 0.2); }
}
function scrape(L, cx, cy, r, kind) {   // paint torn back to bare, rust-flecked metal
  const { a, b, o, R } = L, n = 10, pts = []; for (let i = 0; i < n; i++) { const t = (i / n) * 6.283, rr = r * (0.55 + R() * 0.7); pts.push([cx + Math.cos(t) * rr * (1 + R() * 0.6), cy + Math.sin(t) * rr * 0.75]); }
  const path = (c) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  const g = a.createRadialGradient(cx, cy, 0, cx, cy, r * 1.3); g.addColorStop(0, '#4a4d50'); g.addColorStop(0.6, '#34373a'); g.addColorStop(1, '#1a1b1c'); a.fillStyle = g; path(a); a.fill(); a.strokeStyle = 'rgba(0,0,0,0.55)'; a.lineWidth = 2; a.stroke();
  for (let i = 0; i < r * 1.2; i++) { a.fillStyle = `rgba(${110 + R() * 50 | 0},${52 + R() * 26 | 0},${18 + R() * 14 | 0},${0.22 + R() * 0.4})`; const q = pts[(R() * n) | 0]; a.fillRect(q[0] + (cx - q[0]) * R() * 0.85, q[1] + (cy - q[1]) * R() * 0.85, 1 + R() * 3, 1 + R() * 2.4); }
  for (let i = 0; i < 9; i++) stroke3(L, cx - r + R() * 2 * r, cy - r * 0.6 + R() * r * 1.2, cx - r + R() * 2 * r, cy - r * 0.6 + R() * r * 1.2, cx + (R() - 0.5) * r, cy + (R() - 0.5) * r, 0.8, 0.5);
  b.fillStyle = 'rgba(96,96,96,0.92)'; path(b); b.fill(); o.fillStyle = 'rgb(0,150,255)'; path(o); o.fill();
  if (kind !== 'nomud') { a.fillStyle = 'rgba(70,40,22,0.12)'; path(a); a.fill(); }
}
function holeDeco(L, x, y, r) {   // everything around one impact (the see-through hole itself is punched later)
  const { a, b, o, R } = L, rx = r * 1, g = a.createRadialGradient(x, y, r * 0.4, x, y, r * 4.2); g.addColorStop(0, 'rgba(0,0,0,0.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); a.fillStyle = g; a.fillRect(x - r * 4.2, y - r * 4.2, r * 8.4, r * 8.4);
  const n = 6 + ((R() * 3) | 0); a.beginPath(); for (let i = 0; i < n * 2; i++) { const t = (i / (n * 2)) * 6.283 + (R() - 0.5) * 0.3, rr = (i % 2 ? 1.15 + R() * 0.25 : 1.4 + R() * 1.0) * rx; const px = x + Math.cos(t) * rr, py = y + Math.sin(t) * rr * 0.9; i ? a.lineTo(px, py) : a.moveTo(px, py); } a.closePath();
  a.fillStyle = `rgba(${74 + R() * 26 | 0},${76 + R() * 26 | 0},${80 + R() * 24 | 0},0.78)`; a.fill(); o.fillStyle = 'rgb(0,140,255)'; o.fill();
  for (let i = 0; i < 4; i++) { const t = R() * 6.28, l = r * (2 + R() * 3); stroke3(L, x + Math.cos(t) * r, y + Math.sin(t) * r, x + Math.cos(t) * l, y + Math.sin(t) * l * 0.9, x + Math.cos(t + 0.2) * l * 0.5, y + Math.sin(t + 0.2) * l * 0.5, 0.8, 0.55); }   // radial paint cracks
  if (R() < 0.75) { a.strokeStyle = `rgba(118,62,26,${0.18 + R() * 0.3})`; a.lineWidth = 1.2 + R(); a.beginPath(); a.moveTo(x + (R() - 0.5) * 2, y + r); a.lineTo(x + (R() - 0.5) * 6, y + r + 14 + R() * 46); a.stroke(); }
  const gb = b.createRadialGradient(x, y, 0, x, y, r * 3.2); gb.addColorStop(0, 'rgba(10,10,10,1)'); gb.addColorStop(0.35, 'rgba(225,225,225,1)'); gb.addColorStop(1, 'rgba(128,128,128,0)'); b.fillStyle = gb; b.fillRect(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4);
  a.fillStyle = '#040404'; a.beginPath(); a.ellipse(x, y, r, r * 0.9, 0, 0, 7); a.fill();
}
function peelNoise(c, W, H, amp, seed) { const id = c.getImageData(0, 0, W, H), d = id.data; for (let i = 0, p = 0; i < d.length; i += 4, p++) { const n = (hash2(p % W, (p / W) | 0, seed) - 0.5) * amp; d[i] += n; d[i + 1] += n; d[i + 2] += n; } c.putImageData(id, 0, 0); }
function jitterORM(c, W, H, seed) { const id = c.getImageData(0, 0, W, H), d = id.data; for (let i = 0, p = 0; i < d.length; i += 4, p++) { const x = p % W, y = (p / W) | 0, n = (fbm(x / 90, y / 90, seed) - 0.5) * 46 + (hash2(x, y, seed + 5) - 0.5) * 14; d[i + 1] = clamp(d[i + 1] + n, 0, 255); } c.putImageData(id, 0, 0); }

// the red message, hand-painted (spray/brush), worn; drawn mirrored so it reads correctly from outside the driver's side
function paintMessage(L, mask) {
  const R = L.R, t = cvs(TW, TH), c = t.getContext('2d'), red = '#c4151b';
  const X0 = uOf(0.66) * TW, Y1 = (1 - sideV(0.70)) * TH, Y2 = (1 - sideV(0.50)) * TH, cap = 0.15 * PPV;
  const line = (str, base, width) => {
    c.save(); c.font = 'bold 140px Arial, Helvetica, "Liberation Sans", sans-serif'; const m = c.measureText(str).width, sx = width / m, sy = cap / 100; let x = 0;
    for (const ch of str) { const cw = c.measureText(ch).width; c.save(); c.translate(X0 - (x * sx + (R() - 0.5) * 3), base + (R() - 0.5) * 5); c.scale(-sx, sy); c.rotate((R() - 0.5) * 0.07); c.fillStyle = red; c.globalAlpha = 0.93; c.fillText(ch, 0, 0); c.globalAlpha = 0.6; c.fillText(ch, 1.2, 0.8); c.strokeStyle = '#8f0d12'; c.lineWidth = 2.2; c.globalAlpha = 0.5; c.strokeText(ch, 0, 0); c.restore(); x += cw; }
    c.restore(); return x * sx;
  };
  const w1 = 1.28 * PPU; line('WE ARE SORRY,', Y1, w1); const w2 = line('HIND', Y2, 0.64 * PPU);
  const fx = X0 - w2 - 0.17 * PPU, fy = Y2 - cap * 0.5, fr = cap * 0.52; c.save(); c.strokeStyle = red; c.fillStyle = red; c.lineCap = 'round'; c.globalAlpha = 0.93; const wob = () => (R() - 0.5) * 2;
  c.lineWidth = fr * 0.14; c.beginPath(); for (let i = 0; i <= 44; i++) { const a = (i / 44) * 6.283; c.lineTo(fx + Math.cos(a) * (fr + wob()), fy + Math.sin(a) * (fr + wob())); } c.stroke();
  for (const s of [-1, 1]) { c.lineWidth = fr * 0.11; c.beginPath(); c.moveTo(fx + s * fr * 0.6, fy - fr * 0.38); c.lineTo(fx + s * fr * 0.22, fy - fr * 0.5); c.stroke(); c.beginPath(); c.moveTo(fx + s * fr * 0.6 - fr * 0.26, fy - fr * 0.12); c.lineTo(fx + s * fr * 0.6 + fr * 0.26, fy - fr * 0.12); c.stroke(); c.beginPath(); c.arc(fx + s * fr * 0.6, fy - fr * 0.12, fr * 0.24, 0.1, Math.PI - 0.1); c.fill(); }
  c.lineWidth = fr * 0.11; c.beginPath(); c.arc(fx, fy + fr * 0.88, fr * 0.36, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); c.restore();
  // distress: chips, scuffs and a few runs of paint
  const x0 = X0 - 1.34 * PPU, x1 = X0 + 0.04 * PPU, y0 = Y1 - cap * 1.2, y1 = Y2 + cap * 0.4;
  c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1100; i++) { c.fillStyle = `rgba(0,0,0,${0.5 + R() * 0.5})`; c.beginPath(); c.arc(x0 + R() * (x1 - x0), y0 + R() * (y1 - y0), 0.8 + R() * 2.6, 0, 7); c.fill(); }
  for (let i = 0; i < 40; i++) { c.strokeStyle = 'rgba(0,0,0,0.75)'; c.lineWidth = 1 + R(); c.beginPath(); const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 44, y + (R() - 0.5) * 16); c.stroke(); }
  c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(150,16,20,0.7)'; for (let i = 0; i < 9; i++) { const x = x0 + R() * (x1 - x0), y = Y1 + 4; c.lineWidth = 1.5 + R() * 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 2, y + 14 + R() * 50); c.stroke(); }
  mask.data = c.getImageData(0, 0, TW, TH).data; L.a.drawImage(t, 0, 0);
  const ob = L.o; ob.globalCompositeOperation = 'source-over'; const ot = cvs(TW, TH), oc = ot.getContext('2d'); oc.drawImage(t, 0, 0); oc.globalCompositeOperation = 'source-in'; oc.fillStyle = 'rgb(150,150,0)'; oc.fillRect(0, 0, TW, TH); ob.drawImage(ot, 0, 0);   // satin paint, no clear-coat
}

function buildBodyTextures(seed) {
  const L = Layers(seed), { a, b, o, R } = L, mask = {};
  // matte plastics: bumper ends, sills
  const matte = (x0, x1, y0, y1, side) => { const p0 = TP(x0, y0, side), p1 = TP(x1, y1, side), x = Math.min(p0[0], p1[0]), y = Math.min(p0[1], p1[1]), w = Math.abs(p1[0] - p0[0]), h = Math.abs(p1[1] - p0[1]); a.fillStyle = '#0c0c0d'; a.fillRect(x, y, w, h); o.fillStyle = 'rgb(0,185,0)'; o.fillRect(x, y, w, h); };
  for (const sd of [-1, 1]) { matte(-1.8, -1.2, 0.2, 0.46, sd); matte(1.25, 1.8, 0.2, 0.44, sd); matte(-1.2, 1.25, 0.2, 0.3, sd); }
  a.fillStyle = '#0c0c0d'; a.fillRect(0, 0, TW * 0.03, TH); a.fillRect(TW * 0.97, 0, TW * 0.03, TH);
  weather(L);
  // door seams
  for (const sd of [-1, 1]) for (const x of [0.72, -0.2, -1.25]) { const p0 = TP(x, 0.94, sd), p1 = TP(x, 0.3, sd); a.fillStyle = '#020203'; a.fillRect(p0[0] - 1.5, Math.min(p0[1], p1[1]), 3, Math.abs(p1[1] - p0[1])); a.fillStyle = 'rgba(70,76,84,0.4)'; a.fillRect(p0[0] + 1.5, Math.min(p0[1], p1[1]), 1, Math.abs(p1[1] - p0[1])); b.fillStyle = 'rgb(28,28,28)'; b.fillRect(p0[0] - 2, Math.min(p0[1], p1[1]), 4, Math.abs(p1[1] - p0[1])); }
  paintMessage(L, mask);
  const onText = (x, y, r) => { if (!mask.data) return false; for (let dy = -r - 6; dy <= r + 6; dy += 4) for (let dx = -r - 6; dx <= r + 6; dx += 4) { const ix = (x + dx) | 0, iy = (y + dy) | 0; if (ix > 0 && iy > 0 && ix < TW && iy < TH && mask.data[(iy * TW + ix) * 4 + 3] > 20) return true; } return false; };
  const holes = [], inArch = (x, y) => [1.2, -1.2].some((ax) => Math.hypot(x - ax, y - 0.29) < 0.43);
  const addHole = (x, y, side, h) => { if (x < -1.7 || x > 1.62 || y < 0.28 || y > 0.93 || inArch(x, y)) return false; const p = TP(x, y, side), r = 4.4 + R() * 3.6; if (side < 0 && onText(p[0], p[1], r * 2.6)) return false; if (holes.some((q) => q.side === side && Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 15)) return false; holes.push({ x, y, side, p, r }); return true; };
  const g = () => (R() + R() + R() - 1.5) * 1.1;
  const bursts = { '-1': [[0.35, 0.66, 0.16, 9], [-0.6, 0.72, 0.16, 8], [-1.45, 0.66, 0.15, 8], [1.1, 0.7, 0.13, 6], [-0.1, 0.42, 0.1, 5], [-0.95, 0.5, 0.12, 5]], '1': [[-0.5, 0.7, 0.15, 5], [0.5, 0.6, 0.13, 4]] };
  for (const sd of [-1, 1]) { for (const [bx, by, s, n] of bursts[sd]) for (let i = 0, k = 0; i < n && k < n * 8; k++) if (addHole(bx + g() * s, by + g() * s * 0.6, sd)) i++; for (let i = 0, k = 0; i < (sd < 0 ? 14 : 4) && k < 200; k++) if (addHole(-1.6 + R() * 3.2, 0.34 + R() * 0.58, sd)) i++; }
  for (let i = 0; i < 9; i++) { const x = -1.1 + R() * 2.0, z = -0.5 + R() * 1.0, p = TP(x, z, 0); holes.push({ x, y: z, side: 0, p, r: 4 + R() * 3 }); }   // a few through the roof / deck
  for (const sd of [-1, 1]) for (let i = 0; i < (sd < 0 ? 22 : 8); i++) { const x = -1.7 + R() * 3.3, y = 0.28 + R() * 0.2 + (R() < 0.35 ? R() * 0.5 : 0); if (!inArch(x, y)) { const p = TP(x, y, sd); scrape(L, p[0], p[1], 8 + R() * 38); } }
  const dents = [];   // 3D dents also drive the vertex displacement: [x, y|z, side, radius, depth]
  const D = [[0.25, 0.62, -1, 0.42, -0.014], [-0.8, 0.56, -1, 0.34, -0.022], [-1.5, 0.72, -1, 0.26, 0.012], [1.15, 0.6, -1, 0.5, -0.04], [1.5, 0.64, -1, 0.3, -0.06], [0.0, 0.84, -1, 0.1, -0.02], [-0.45, 0.9, -1, 0.2, 0.014], [0.6, 0.4, -1, 0.18, -0.016], [-1.05, 0.82, -1, 0.14, -0.018],
    [0.2, 0.6, 1, 0.45, -0.01], [-1.0, 0.7, 1, 0.36, 0.01], [1.3, 0.55, 1, 0.4, -0.04], [-1.5, 0.5, 1, 0.26, -0.02], [0.9, 0.85, 1, 0.2, -0.016],
    [-0.5, 0.0, 0, 0.35, -0.03], [0.3, 0.2, 0, 0.3, -0.02], [-1.3, -0.2, 0, 0.3, 0.015]];
  for (const d of D) { dents.push(d); const p = TP(d[0], d[1], d[2]), rr = d[3], gd = b.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr * PPU), v = clamp(128 + d[4] * 3600, 8, 248); gd.addColorStop(0, `rgba(${v | 0},${v | 0},${v | 0},0.9)`); gd.addColorStop(1, 'rgba(128,128,128,0)'); b.fillStyle = gd; b.save(); b.translate(p[0], p[1]); b.scale(1, PPV / PPU); b.translate(-p[0], -p[1]); b.fillRect(p[0] - rr * PPU, p[1] - rr * PPU, rr * PPU * 2, rr * PPU * 2); b.restore(); }
  for (const h of holes) holeDeco(L, h.p[0], h.p[1], h.r);
  // ---- punch the actual openings (alpha 0)
  a.globalCompositeOperation = 'destination-out'; a.fillStyle = '#000';
  for (const h of holes) { a.beginPath(); const n = 7; for (let i = 0; i < n; i++) { const t = (i / n) * 6.283, rr = h.r * (0.72 + R() * 0.32); const px = h.p[0] + Math.cos(t) * rr, py = h.p[1] + Math.sin(t) * rr * 0.9; i ? a.lineTo(px, py) : a.moveTo(px, py); } a.closePath(); a.fill(); }
  for (const sd of [-1, 1]) for (const ax of [1.2, -1.2]) { const p = TP(ax, 0.29, sd); ell(a, p[0], p[1], 0.345); a.fill(); }
  { const p0 = TP(-1.58, -0.62, 0), p1 = TP(0.70, 0.62, 0); a.fillRect(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.abs(p1[0] - p0[0]), Math.abs(p1[1] - p0[1])); }   // cabin opening in the shoulder line
  const tornPoly = (pts) => { a.beginPath(); pts.forEach((q, i) => { const p = TP(...q); i ? a.lineTo(p[0], p[1]) : a.moveTo(p[0], p[1]); }); a.closePath(); a.fill(); };
  const jag = (cx, cy, rx, ry, side, n = 14) => { const pts = []; for (let i = 0; i < n; i++) { const t = (i / n) * 6.283, k = 0.55 + R() * 0.6; pts.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k, side]); } return pts; };
  tornPoly(jag(1.45, -0.2, 0.3, 0.3, 0, 16)); tornPoly(jag(1.25, 0.25, 0.14, 0.22, 0, 10));                        // hood torn open over the engine bay
  tornPoly(jag(1.62, 0.5, 0.2, 0.17, -1, 12)); tornPoly(jag(1.55, 0.74, 0.12, 0.08, -1, 9)); tornPoly(jag(1.64, 0.5, 0.12, 0.12, 1, 9)); // wing / bumper corners ripped
  { const p0 = TP(-0.2, 0.9, -1), p1 = TP(-0.2, 0.78, -1); a.fillRect(p0[0] - 4, p0[1], 8, p1[1] - p0[1]); const q0 = TP(-0.2, 0.56, -1), q1 = TP(-0.2, 0.42, -1); a.fillRect(q0[0] - 4, q0[1], 8, q1[1] - q0[1]); }   // door gap pried open
  a.globalCompositeOperation = 'source-over';
  peelNoise(b, TW, TH, 8, seed + 3); jitterORM(L.Oc.getContext('2d'), TW / 2, TH / 2, seed + 9);
  return { map: tex(L.A), bump: tex(L.Bc, false), orm: tex(L.Oc, false), dents, holes };
}

// ------------------------------------------------------------------ the lofted shell
function buildShell(nU, nV, inner, dents, seed) {
  const pos = [], uv = [], idx = [], rows = nV + 1, ctr = [];
  for (let i = 0; i <= nU; i++) {
    const x = -HALF + (2 * HALF * i) / nU, S = section(x), P = resample(S, nV);
    for (let j = 0; j <= nV; j++) {
      let z = P.z[j], y = P.y[j], X = x;
      if (inner) { z *= 0.935; y = S.yc + (y - S.yc) * 0.935; }
      else {   // front crush (heavy), rear corner scuffs
        if (x > 0.9) { const t = clamp((x - 0.9) / 0.9, 0, 1), f = fbm(z * 3 + 4, y * 4, seed), side = clamp((-z + 0.4) / 1.0, 0, 1.2); X -= t * t * (0.16 + 0.22 * side * f) + t * 0.03; y -= t * t * 0.1 * (0.4 + f) * (y > S.yc ? 1 : 0.3); z += (fbm(y * 5, x * 3, seed + 3) - 0.5) * 0.12 * t; }
        if (x < -1.6) { const t = clamp((-1.6 - x) / 0.2, 0, 1); X += t * 0.025 * fbm(z * 5, y * 5, seed + 7); }
      }
      pos.push(X, y, z); uv.push(i / nU, j / nV); ctr.push(S.yc);
    }
  }
  for (let i = 0; i < nU; i++) for (let j = 0; j < nV; j++) { const a = i * rows + j, b = a + 1, c = a + rows, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (!inner) {   // push the real dents into the surface along the normals
    const p = g.attributes.position, n = g.attributes.normal, cs = dents.map((d) => ({ c: surfacePoint(d[0], d[1], d[2]), r2: d[3] * d[3], d: d[4] }));
    for (let k = 0; k < p.count; k++) { let off = 0; const X = p.getX(k), Y = p.getY(k), Z = p.getZ(k); for (const q of cs) { const dx = X - q.c[0], dy = Y - q.c[1], dz = Z - q.c[2], dd = dx * dx + dy * dy + dz * dz; if (dd < q.r2 * 6) off += q.d * Math.exp(-dd / q.r2); } off += 0.004 * (fbm(X * 3.1 + Z * 2, Y * 3.1, seed + 21) - 0.45) * 2; p.setXYZ(k, X + n.getX(k) * off, Y + n.getY(k) * off, Z + n.getZ(k) * off); }
    g.computeVertexNormals();
  }
  return g;
}

// ------------------------------------------------------------------ small panels (roof, hatch glass crazing)
function makePanel(seed, n, holes) {
  const R = rng(seed), c = cvs(n, n), a = c.getContext('2d'), cb = cvs(n, n), b = cb.getContext('2d'), co = cvs(n / 2, n / 2), o = co.getContext('2d'); o.setTransform(0.5, 0, 0, 0.5, 0, 0);
  a.fillStyle = '#0a0b0d'; a.fillRect(0, 0, n, n); b.fillStyle = '#808080'; b.fillRect(0, 0, n, n); o.fillStyle = 'rgb(235,92,0)'; o.fillRect(0, 0, n, n);
  const L = { a, b, o, R }, s = n / 1024;
  for (let i = 0; i < 260; i++) { const x = R() * n, y = R() * n, r = (20 + R() * 110) * s, gr = a.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(100,92,80,${0.01 + R() * 0.035})`); gr.addColorStop(1, 'rgba(100,92,80,0)'); a.fillStyle = gr; a.fillRect(x - r, y - r, 2 * r, 2 * r); o.fillStyle = `rgba(30,170,0,${0.04 + R() * 0.12})`; o.beginPath(); o.arc(x, y, r * 0.6, 0, 7); o.fill(); }
  for (let i = 0; i < 160; i++) { const x = R() * n, y = R() * n, l = (10 + R() * 90) * s, ang = R() * 6.28; stroke3(L, x, y, x + Math.cos(ang) * l, y + Math.sin(ang) * l, x + Math.cos(ang) * l / 2 + (R() - 0.5) * 6, y + Math.sin(ang) * l / 2 + (R() - 0.5) * 6, 0.7 + R(), 0.08 + R() * 0.25); }
  for (let i = 0; i < 6; i++) scrape(L, R() * n, R() * n, (12 + R() * 40) * s);
  for (let i = 0; i < holes; i++) holeDeco(L, R() * n, R() * n, (3.4 + R() * 2.6) * s);
  peelNoise(b, n, n, 7, seed); jitterORM(o, n / 2, n / 2, seed);
  return { map: tex(c), bump: tex(cb, false), orm: tex(co, false) };
}

// ------------------------------------------------------------------ the car
export function buildWreck(w, cx, cz) {
  const M = w.M, env = (M.metal && M.metal.envMap) || null, R = rng(20240211), G = new THREE.Group(); G.name = 'wreck_sedan';
  const mat = (c, rough, metal, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.45, ...extra });
  const steel = mat(0x050506, 0.6, 0.55), darkMetal = mat(0x1c1d1f, 0.55, 0.75), rustM = mat(0x4a2c1a, 0.9, 0.4), plastic = mat(0x111213, 0.82, 0.03), leather = mat(0x0a0a0b, 0.78, 0.02), foam = mat(0x2c2618, 1, 0), cloth = mat(0x15161a, 1, 0), rubber = mat(0x070707, 0.92, 0);
  const glass = new THREE.MeshStandardMaterial({ color: 0x8aa0a8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, envMap: env, envMapIntensity: 0.3 });
  const add = (geo, m, x, y, z, o = {}) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); if (o.rx) me.rotation.x = o.rx; if (o.ry) me.rotation.y = o.ry; if (o.rz) me.rotation.z = o.rz; me.castShadow = o.cast ?? false; me.receiveShadow = true; (o.parent || G).add(me); return me; };
  const tube = (pts, r, m, seg = 10, rad = 8, o = {}) => { const me = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rad), m); me.castShadow = o.cast ?? true; me.receiveShadow = true; G.add(me); return me; };
  const crumple = (bw, bh, bd, seg, amp, seed, m, x, y, z, o = {}) => { const g = new THREE.BoxGeometry(bw, bh, bd, seg, seg, seg), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); p.setXYZ(i, X + (fbm(Y * 5 + Z * 3, X * 4, seed) - 0.5) * amp, Y + (fbm(X * 5 + Z * 4, Y * 3, seed + 3) - 0.5) * amp, Z + (fbm(X * 4 + Y * 3, Z * 5, seed + 7) - 0.5) * amp); } g.computeVertexNormals(); return add(g, m, x, y, z, { cast: true, ...o }); };
  const shards = (poly, n, maxLen) => { const pts = [], c = poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length, s[2] + p[2] / poly.length], [0, 0, 0]); for (let i = 0; i < n; i++) { const e = (R() * poly.length) | 0, p0 = poly[e], p1 = poly[(e + 1) % poly.length], t = R(), q = [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t], wd = 0.025 + R() * 0.07, L = 0.03 + R() * maxLen, dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], dl = Math.hypot(dx, dy, dz) || 1, a = q, b = [q[0] + (dx / dl) * wd, q[1] + (dy / dl) * wd, q[2] + (dz / dl) * wd], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], inw = [c[0] - mid[0], c[1] - mid[1], c[2] - mid[2]], il = Math.hypot(...inw) || 1; pts.push(...a, ...b, mid[0] + (inw[0] / il) * L + (R() - 0.5) * 0.03, mid[1] + (inw[1] / il) * L + (R() - 0.5) * 0.03, mid[2] + (inw[2] / il) * L + (R() - 0.5) * 0.02); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return add(g, glass, 0, 0, 0); };

  // ---------------- body shell + dark inner shell, with arch flanges and wheel-house liners
  const T = buildBodyTextures(777);
  const paint = new THREE.MeshPhysicalMaterial({ map: T.map, bumpMap: T.bump, bumpScale: 2.4, roughnessMap: T.orm, metalnessMap: T.orm, clearcoatMap: T.orm, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.1, envMap: env, envMapIntensity: 0.4, alphaTest: 0.5, side: THREE.FrontSide });
  add(buildShell(260, 112, false, T.dents, 31), paint, 0, 0, 0, { cast: true });
  add(buildShell(130, 56, true, [], 31), new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.75, metalness: 0.3, side: THREE.BackSide }), 0, 0, 0);
  for (const sd of [-1, 1]) for (const ax of [1.2, -1.2]) {
    const S = section(ax), zz = sd * S.W * 0.985;
    add(new THREE.TorusGeometry(0.345, 0.011, 6, 28, Math.PI), mat(0x050506, 0.7, 0.4), ax, 0.29, zz, { cast: false });   // rolled arch lip (upper half)
    const liner = add(new THREE.CylinderGeometry(0.36, 0.36, 0.34, 24, 1, true, Math.PI / 2, Math.PI), mat(0x0a0a0b, 0.95, 0), ax, 0.29, sd * (S.W - 0.14)); liner.rotation.x = Math.PI / 2; liner.material.side = THREE.DoubleSide;
  }
  // sill / floor / bulkheads (so nothing is see-through from below)
  add(new THREE.BoxGeometry(2.7, 0.04, 1.4), plastic, -0.3, 0.26, 0); add(new THREE.BoxGeometry(1.0, 0.04, 1.2), steel, 1.3, 0.26, 0);
  add(new THREE.BoxGeometry(0.05, 0.66, 1.5), mat(0x08090a, 0.7, 0.3), 0.72, 0.58, 0);
  add(new THREE.BoxGeometry(0.9, 0.04, 1.4), mat(0x15161a, 1, 0), -1.5, 0.52, 0);          // luggage floor
  // door cards
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(1.95, 0.55, 0.03), mat(0x18191b, 0.82, 0), -0.28, 0.66, s * 0.7);
    add(new THREE.BoxGeometry(0.45, 0.06, 0.09), plastic, 0.18, 0.91, s * 0.66); add(new THREE.BoxGeometry(0.4, 0.06, 0.09), plastic, -0.75, 0.9, s * 0.65);
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.025, 18), mat(0x050505, 0.6, 0.2), 0.3, 0.45, s * 0.67).rotation.x = Math.PI / 2;   // speaker
  }

  // ---------------- roof, pillars, frames
  const roofT = makePanel(41, 1024, 12), roofMat = new THREE.MeshPhysicalMaterial({ map: roofT.map, bumpMap: roofT.bump, bumpScale: 2, roughnessMap: roofT.orm, metalnessMap: roofT.orm, clearcoatMap: roofT.orm, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.12, envMap: env, envMapIntensity: 0.4, side: THREE.DoubleSide });
  { const g = new THREE.PlaneGeometry(1.34, 1.4, 54, 54); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = clamp(Math.abs(z) / 0.7, 0, 1); p.setY(i, -0.05 * e * e - 0.012 * Math.sin(x * 2.3) - 0.025 * Math.exp(-((x * x + z * z) / 0.45)) - 0.055 * Math.exp(-(((x + 0.28) ** 2 + (z + 0.32) ** 2) / 0.04)) + 0.035 * (fbm(x * 3, z * 3, 61) - 0.5) + 0.03 * Math.exp(-(((z + 0.66) / 0.1) ** 2))); }
    g.computeVertexNormals(); add(g, roofMat, -0.53, 1.435, 0, { cast: true, rz: 0.012 }); }
  { const g = new THREE.PlaneGeometry(1.2, 1.2, 14, 14); g.rotateX(Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = sm(clamp((-z - 0.1) / 0.5, 0, 1)); p.setY(i, -0.32 * k - 0.1 * k * (fbm(x * 4, z * 4, 71) - 0.4)); } g.computeVertexNormals(); add(g, mat(0x22211e, 1, 0, { side: THREE.DoubleSide }), -0.53, 1.4, 0); }
  const PL = mat(0x060607, 0.62, 0.12);
  const kink = () => (R() - 0.5) * 0.06;
  for (const s of [-1, 1]) {
    const dm = s < 0 ? 1.7 : 1;
    tube([[0.78, 0.95, s * 0.71], [0.45, 1.19 + kink(), s * (0.68 - (s < 0 ? 0.04 : 0))], [0.1, 1.43, s * 0.63]], 0.033, PL);                                   // A
    tube([[-0.2, 0.95, s * 0.74], [-0.2 + kink() * dm, 1.2, s * 0.72], [-0.2, 1.43, s * 0.64]], 0.033, PL);                                                 // B
    tube([[-1.18, 1.43, s * 0.63], [-1.42, 1.2 + kink(), s * 0.66], [-1.64, 0.98, s * 0.68]], 0.036, PL);                                                   // C
    tube([[0.1, 1.43, s * 0.63], [-0.55, 1.445, s * 0.65], [-1.18, 1.43, s * 0.63]], 0.024, PL);                                                              // roof rail
    tube([[0.76, 0.96, s * 0.76], [-0.2, 0.96, s * 0.78], [-1.2, 0.96, s * 0.78], [-1.64, 0.97, s * 0.72]], 0.014, mat(0x1d1e20, 0.45, 0.6));                  // belt trim
  }
  tube([[0.1, 1.43, -0.63], [0.1, 1.45, 0], [0.1, 1.43, 0.63]], 0.025, PL); tube([[-1.18, 1.43, -0.63], [-1.18, 1.445, 0], [-1.18, 1.43, 0.63]], 0.025, PL);
  tube([[-1.64, 0.98, -0.68], [-1.66, 0.97, 0], [-1.64, 0.98, 0.68]], 0.025, PL);
  shards([[0.66, 0.97, -0.74], [0.3, 1.38, -0.66], [-0.14, 1.4, -0.68], [-0.14, 0.97, -0.76]], 9, 0.1);
  shards([[-0.26, 0.97, -0.76], [-0.26, 1.4, -0.68], [-1.1, 1.4, -0.66], [-1.5, 0.99, -0.72]], 11, 0.11);
  shards([[0.66, 0.97, 0.74], [0.3, 1.38, 0.66], [-0.14, 1.4, 0.68], [-0.14, 0.97, 0.76]], 5, 0.09);
  shards([[-0.26, 0.97, 0.76], [-0.26, 1.4, 0.68], [-1.1, 1.4, 0.66], [-1.5, 0.99, 0.72]], 7, 0.1);
  shards([[0.76, 0.95, -0.7], [0.12, 1.41, -0.62], [0.12, 1.41, 0.62], [0.76, 0.95, 0.7]], 14, 0.11);
  { // hatch glass, crazed, with a bite missing
    const c = cvs(512, 512), t = c.getContext('2d'); t.fillStyle = 'rgba(170,190,196,0.28)'; t.fillRect(0, 0, 512, 512); const rr = rng(444);
    for (const [hx, hy] of [[150, 330], [330, 250], [410, 400]]) { for (let i = 0; i < 20; i++) { const ang = rr() * 6.283, l = 50 + rr() * 200; t.strokeStyle = `rgba(235,240,242,${0.35 + rr() * 0.4})`; t.lineWidth = 1 + rr() * 1.4; t.beginPath(); t.moveTo(hx, hy); let x = hx, y = hy; for (let k = 1; k <= 5; k++) { x += Math.cos(ang + (rr() - 0.5) * 0.4) * l / 5; y += Math.sin(ang + (rr() - 0.5) * 0.4) * l / 5; t.lineTo(x, y); } t.stroke(); } for (let r = 20; r < 100; r += 26) { t.beginPath(); t.arc(hx, hy, r, 0, 6.283); t.strokeStyle = 'rgba(230,236,240,0.25)'; t.lineWidth = 1; t.stroke(); } t.globalCompositeOperation = 'destination-out'; t.beginPath(); t.arc(hx, hy, 5, 0, 7); t.fill(); t.globalCompositeOperation = 'source-over'; }
    t.globalCompositeOperation = 'destination-out'; t.beginPath(); t.moveTo(0, 0); t.lineTo(230, 0); t.lineTo(170, 90); t.lineTo(210, 150); t.lineTo(90, 200); t.lineTo(0, 140); t.closePath(); t.fill();
    const gm = new THREE.MeshStandardMaterial({ map: tex(c), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.06, envMap: env, envMapIntensity: 1.0, color: 0xffffff });
    const rw = add(new THREE.PlaneGeometry(1.3, 0.56), gm, -1.41, 1.205, 0), X = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0.46, 0.43, 0).normalize(); rw.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y))); }

  // ---------------- interior
  const seat = (x, z, tilt, torn) => {
    crumple(0.5, 0.13, 0.46, 5, 0.022, 120 + (z > 0 ? 1 : 0), leather, x, 0.45, z); crumple(0.11, 0.6, 0.45, 6, 0.028, 130 + (z > 0 ? 1 : 0), leather, x - 0.26 - tilt * 0.3, 0.76, z, { rz: tilt });
    add(new THREE.BoxGeometry(0.08, 0.18, 0.24), leather, x - 0.38 - tilt * 0.6, 1.13, z, { rz: tilt, cast: true }); add(new THREE.BoxGeometry(0.44, 0.05, 0.4), darkMetal, x, 0.32, z);
    if (torn) { crumple(0.06, 0.2, 0.18, 3, 0.04, 140, foam, x - 0.2 - tilt * 0.3, 0.84, z + 0.08, { rz: tilt }); crumple(0.1, 0.05, 0.2, 3, 0.03, 141, foam, x + 0.02, 0.52, z - 0.06); } };
  seat(-0.12, -0.36, 0.4, true); seat(-0.1, 0.36, 0.2, true);
  crumple(0.46, 0.13, 1.2, 5, 0.022, 150, leather, -0.88, 0.43, 0); crumple(0.1, 0.6, 1.24, 6, 0.036, 151, leather, -1.1, 0.74, 0, { rz: 0.12 });
  crumple(0.34, 0.05, 1.2, 3, 0.03, 152, mat(0x15161a, 1, 0), -1.5, 0.56, 0);
  crumple(0.34, 0.32, 1.46, 7, 0.032, 160, plastic, 0.54, 0.74, 0, { cast: true }); crumple(0.18, 0.09, 0.5, 3, 0.02, 161, plastic, 0.42, 0.93, -0.36);
  add(new THREE.BoxGeometry(0.03, 0.18, 0.3), mat(0x030405, 0.1, 0.4), 0.37, 0.84, 0.0, { rz: -0.25 }); crumple(0.24, 0.04, 0.6, 3, 0.05, 162, foam, 0.6, 0.91, 0.44);
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.03, 0.05, 0.12), mat(0x050505, 0.5, 0.2), 0.38, 0.8, 0.18 + i * 0.14);
  for (let i = 0; i < 7; i++) { const a0 = [0.6 + R() * 0.1, 0.86, 0.2 + R() * 0.5], a1 = [a0[0] - 0.1 - R() * 0.25, 0.56 - R() * 0.2, a0[2] + (R() - 0.5) * 0.3]; tube([a0, [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2 - 0.05, (a0[2] + a1[2]) / 2 + (R() - 0.5) * 0.1], a1], 0.006 + R() * 0.004, mat([0x7a1010, 0xb59a1a, 0x111111, 0x1a3a7a][i % 4], 0.8, 0), 8, 5, { cast: false }); }
  crumple(0.5, 0.3, 0.2, 4, 0.03, 170, plastic, -0.3, 0.42, 0); add(new THREE.CylinderGeometry(0.016, 0.02, 0.18, 10), mat(0x0a0a0a, 0.4, 0.3), -0.2, 0.62, 0, { rz: 0.2 }); add(new THREE.SphereGeometry(0.032, 12, 10), mat(0x0a0a0a, 0.3, 0.2), -0.18, 0.72, 0);
  { const axis = new THREE.Vector3(-0.92, 0.4, 0).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    const wh = add(new THREE.TorusGeometry(0.17, 0.019, 12, 32), mat(0x0a0a0b, 0.6, 0.1), 0.28, 0.84, -0.36, { cast: true }); wh.quaternion.copy(q); wh.scale.set(1, 0.93, 1);
    for (let i = 0; i < 3; i++) { const sp = add(new THREE.BoxGeometry(0.15, 0.024, 0.02), mat(0x0a0a0b, 0.6, 0.1), 0, 0, 0, { parent: wh }); sp.position.set(Math.cos(i * 2.1 + 0.5) * 0.08, Math.sin(i * 2.1 + 0.5) * 0.08, 0); sp.rotation.z = i * 2.1 + 0.5; }
    add(new THREE.CylinderGeometry(0.028, 0.032, 0.2, 10), plastic, 0.38, 0.78, -0.36, { rz: 1.2 }); crumple(0.3, 0.15, 0.28, 4, 0.08, 180, mat(0x77756e, 1, 0), 0.26, 0.58, -0.36);
    add(new THREE.BoxGeometry(0.2, 0.04, 0.04), mat(0x8a0f12, 0.7, 0), 0.3, 0.72, -0.5, { rz: 0.4 }); }
  for (let i = 0; i < 12; i++) { const x = -1.2 + R() * 1.7, z = (R() - 0.5) * 1.0; crumple(0.07 + R() * 0.12, 0.02 + R() * 0.03, 0.05 + R() * 0.1, 2, 0.03, 190 + i, [mat(0x7a776c, 1, 0), mat(0x4a483f, 1, 0), cloth][i % 3], x, 0.3 + (Math.abs(x + 0.9) < 0.3 ? 0.18 : 0), z, { ry: R() * 6 }); }

  // ---------------- front end: opened engine bay, bumper beam, lights
  crumple(0.46, 0.38, 0.55, 5, 0.06, 200, darkMetal, 1.3, 0.5, 0.0); add(new THREE.CylinderGeometry(0.05, 0.05, 0.44, 10), rustM, 1.24, 0.76, 0.0, { rx: Math.PI / 2 });
  crumple(0.18, 0.18, 0.26, 3, 0.04, 201, mat(0x0d1426, 0.7, 0), 1.1, 0.74, 0.5); crumple(0.06, 0.44, 0.9, 5, 0.1, 202, darkMetal, 1.55, 0.5, 0.0, { rz: -0.14 });
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 16), plastic, 1.5, 0.5, 0.12, { rz: Math.PI / 2 });
  tube([[1.3, 0.28, -0.62], [1.4, 0.3, 0], [1.38, 0.29, 0.55]], 0.03, darkMetal);
  crumple(0.16, 0.22, 1.4, 8, 0.12, 203, steel, 1.74, 0.4, 0.02, { cast: true });
  { const b2 = crumple(0.14, 0.2, 0.6, 5, 0.09, 204, steel, 1.7, 0.27, -0.5, { rz: -0.6 }); b2.rotation.y = 0.3; }
  for (const s of [-1, 1]) { const hs = add(new THREE.SphereGeometry(0.12, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x16171a, 0.12, 0.95), 1.58, 0.78, s * 0.56); hs.rotation.z = -Math.PI / 2; hs.scale.set(0.6, 1, 1.2); add(new THREE.SphereGeometry(0.035, 10, 8), mat(0xd8d2b8, 0.3, 0), 1.6, 0.78, s * 0.56); }
  shards([[1.6, 0.9, -0.7], [1.64, 0.7, -0.7], [1.64, 0.7, -0.42], [1.6, 0.9, -0.42]], 7, 0.1); shards([[1.6, 0.9, 0.42], [1.64, 0.7, 0.42], [1.64, 0.7, 0.7], [1.6, 0.9, 0.7]], 4, 0.08);
  for (let i = 0; i < 6; i++) { const a0 = [1.3 + R() * 0.3, 0.4 + R() * 0.2, (R() - 0.5) * 1.0], a1 = [a0[0] + 0.25 + R() * 0.2, a0[1] - 0.18 - R() * 0.15, a0[2] + (R() - 0.5) * 0.3]; tube([a0, [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2 + 0.05, (a0[2] + a1[2]) / 2 + (R() - 0.5) * 0.1], a1], 0.007 + R() * 0.005, mat([0x111111, 0x7a1010, 0xb59a1a][i % 3], 0.8, 0), 8, 5, { cast: false }); }
  // rear lamps (one cracked), plate, bumper step
  for (const s of [-1, 1]) crumple(0.07, 0.22, 0.2, 3, s < 0 ? 0.04 : 0.02, 225 + s, mat(0x4a0d0f, 0.18, 0.1), -1.76, 0.8, s * 0.62);
  add(new THREE.BoxGeometry(0.02, 0.12, 0.4), mat(0x181818, 0.6, 0), -1.82, 0.5, 0.02, { rz: 0.04 });
  // handles + mirror hanging by its cable
  for (const [x, s] of [[-0.1, -1], [-1.05, -1], [-0.1, 1], [-1.05, 1]]) { const hd = add(new THREE.CapsuleGeometry(0.014, 0.12, 4, 8), mat(0x2a2c2e, 0.3, 0.85), x, 0.84, s * 0.83); hd.rotation.z = Math.PI / 2; }
  { const mm = crumple(0.1, 0.1, 0.18, 4, 0.03, 230, plastic, 1.02, 0.6, -0.84, { rz: 0.9, ry: 0.5 }); tube([[0.78, 0.96, -0.76], [0.88, 0.8, -0.82], [0.99, 0.66, -0.84]], 0.006, mat(0x111111, 0.8, 0), 6, 5, { cast: false }); }
  add(new THREE.BoxGeometry(0.12, 0.09, 0.05), plastic, 0.74, 0.99, 0.78, { rz: 0.1 });

  // ---------------- wheels (lathe tyre with tread texture, real alloy spokes, disc, caliper, strut)
  const tc = cvs(1024, 512), tt = tc.getContext('2d'), tb = cvs(1024, 512), tbb = tb.getContext('2d'), rr2 = rng(909);
  tt.fillStyle = '#0b0b0b'; tt.fillRect(0, 0, 1024, 512); tbb.fillStyle = '#808080'; tbb.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 3000; i++) { tt.fillStyle = `rgba(${60 + rr2() * 50 | 0},${55 + rr2() * 40 | 0},${48 + rr2() * 30 | 0},${0.05 + rr2() * 0.2})`; tt.fillRect(rr2() * 1024, rr2() * 512, 1 + rr2() * 3, 1 + rr2() * 3); }
  tbb.fillStyle = 'rgb(40,40,40)'; for (const gy of [200, 256, 312]) tbb.fillRect(0, gy - 6, 1024, 12);
  for (let i = 0; i < 64; i++) for (const [y0, y1] of [[140, 190], [322, 372]]) { const x = i * 16; tbb.fillStyle = 'rgb(30,30,30)'; tbb.beginPath(); tbb.moveTo(x, y0); tbb.lineTo(x + 7, y1); tbb.lineTo(x + 11, y1); tbb.lineTo(x + 4, y0); tbb.fill(); }
  tt.strokeStyle = 'rgba(70,66,60,0.5)'; tt.lineWidth = 3; tt.beginPath(); tt.arc(512, 256, 0, 0, 0); for (let i = 0; i < 40; i++) { tt.fillStyle = 'rgba(90,86,80,0.4)'; tt.fillRect(60 + i * 24, 100, 10, 6); }
  const tireMat = new THREE.MeshStandardMaterial({ map: tex(tc), bumpMap: tex(tb, false), bumpScale: 3, roughness: 0.92, metalness: 0, color: 0xffffff });
  const tp = [[0.178, -0.088], [0.205, -0.093], [0.245, -0.09], [0.272, -0.074], [0.285, -0.045], [0.289, -0.015], [0.29, 0], [0.289, 0.015], [0.285, 0.045], [0.272, 0.074], [0.245, 0.09], [0.205, 0.093], [0.178, 0.088]].map((p) => new THREE.Vector2(p[0], p[1]));
  const tireGeo = new THREE.LatheGeometry(tp, 56);
  const spokeShape = new THREE.Shape(); spokeShape.moveTo(0.04, -0.026); spokeShape.bezierCurveTo(0.09, -0.032, 0.14, -0.036, 0.172, -0.03); spokeShape.lineTo(0.172, 0.03); spokeShape.bezierCurveTo(0.14, 0.036, 0.09, 0.032, 0.04, 0.026); spokeShape.closePath();
  const spokeGeo = new THREE.ExtrudeGeometry(spokeShape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x6a6d70, roughness: 0.5, metalness: 1, envMap: env, envMapIntensity: 0.7 });
  const barrelGeo = new THREE.LatheGeometry([[0.176, -0.085], [0.18, -0.09], [0.19, -0.088], [0.187, -0.07], [0.18, -0.02], [0.18, 0.04], [0.187, 0.075], [0.19, 0.088], [0.18, 0.09], [0.176, 0.085]].map((p) => new THREE.Vector2(p[0], p[1])), 40);
  const wheel = (x, z, o) => {
    const g = new THREE.Group(), s = z < 0 ? -1 : 1; g.position.set(x, o.y, z); g.rotation.y = o.steer || 0; g.rotation.x = (o.camber || 0) * s; G.add(g);
    const tg = new THREE.Group(); tg.scale.set(1, o.squash || 1, o.bulge || 1); g.add(tg); add(tireGeo, tireMat, 0, 0, 0, { parent: tg, cast: true }).rotation.x = Math.PI / 2;
    const rim = new THREE.Group(); g.add(rim); add(barrelGeo, rimMat, 0, 0, 0, { parent: rim }).rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const sp = add(spokeGeo, rimMat, 0, 0, s * 0.052, { parent: rim }); sp.rotation.z = (i / 5) * 6.283 + (o.spin || 0); if (s < 0) sp.position.z = -0.072; }
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 20), mat(0x15161a, 0.5, 0.8), 0, 0, s * 0.06, { parent: rim }).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4; add(new THREE.CylinderGeometry(0.008, 0.008, 0.016, 6), mat(0x8a8c8e, 0.4, 1), Math.cos(a) * 0.032, Math.sin(a) * 0.032, s * 0.084, { parent: rim }).rotation.x = Math.PI / 2; }
    add(new THREE.CylinderGeometry(0.135, 0.135, 0.016, 32), rustM, 0, 0, s * 0.03, { parent: g }).rotation.x = Math.PI / 2;     // brake disc
    add(new THREE.BoxGeometry(0.08, 0.1, 0.05), mat(0x1c1c1e, 0.6, 0.6), 0.1, 0.05, s * 0.03, { parent: g });                      // caliper
    add(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 24, 1, true), mat(0x050505, 0.9, 0.2, { side: THREE.BackSide }), 0, 0, s * 0.0, { parent: g }).rotation.x = Math.PI / 2;
    if (o.strut !== false) add(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), darkMetal, 0, 0.3, s * -0.08, { parent: g });
    return g; };
  wheel(1.2, -0.7, { y: 0.255, squash: 0.82, bulge: 1.15, steer: 0.35, camber: 0.2, spin: 0.3 });   // front driver: flat and knocked out of line
  wheel(1.2, 0.7, { y: 0.29, steer: 0.1, squash: 0.97, spin: 1.1 }); wheel(-1.2, -0.7, { y: 0.285, squash: 0.94, spin: 2.0 }); wheel(-1.2, 0.7, { y: 0.29, squash: 0.9, bulge: 1.05, spin: 0.7 });

  // ---------------- place, freeze, ground contact + debris, collision
  G.position.set(cx, 0.02, cz); G.rotation.y = Math.PI; G.updateMatrixWorld(true); G.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } }); w.cur.add(G);
  { const c = cvs(256, 128), t = c.getContext('2d'), gr = t.createRadialGradient(128, 64, 8, 128, 64, 124); gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); t.fillStyle = gr; t.fillRect(0, 0, 256, 128);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.0), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); sh.rotation.x = -Math.PI / 2; sh.position.set(cx, 0.03, cz); sh.matrixAutoUpdate = false; sh.updateMatrix(); w.cur.add(sh); }
  { const n = 170, im = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 4), new THREE.MeshStandardMaterial({ color: 0xb4c8cf, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55, side: THREE.DoubleSide, envMap: env, envMapIntensity: 1 }), n), d = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const a = (R() - 0.5) * 5.4, zz = 0.5 + R() * 2.4 * (R() < 0.85 ? 1 : -0.3); d.position.set(cx + a * 0.9 - (R() < 0.3 ? 1.3 : 0), 0.04, cz + zz); d.rotation.set(-Math.PI / 2 + (R() - 0.5) * 0.3, 0, R() * 6.28); const sc = 0.008 + R() * R() * 0.035; d.scale.set(sc, sc * (0.5 + R()), 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
    im.instanceMatrix.needsUpdate = true; im.matrixAutoUpdate = false; im.receiveShadow = true; w.cur.add(im);
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.2, 0.6), plastic, 14); for (let i = 0; i < 14; i++) { d.position.set(cx + (R() - 0.5) * 6, 0.04, cz + (R() - 0.3) * 3); d.rotation.set(0, R() * 6.28, 0); const sc = 0.04 + R() * 0.1; d.scale.set(sc, sc * 0.3, sc); d.updateMatrix(); pm.setMatrixAt(i, d.matrix); } pm.instanceMatrix.needsUpdate = true; pm.matrixAutoUpdate = false; pm.receiveShadow = true; w.cur.add(pm); }
  w.col.add(cx - 1.86, 0, cz - 0.85, cx + 1.86, 0.98, cz + 0.85, 'car');      // body to the belt line
  w.col.add(cx - 1.65, 0.98, cz - 0.72, cx + 0.8, 1.5, cz + 0.72, 'car');     // glasshouse
  return G;
}
