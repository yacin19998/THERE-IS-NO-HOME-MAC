// World core: geometry helpers, collision registration, doors, fixtures + pooled lights, weather, zone culling.
// The actual level layout lives in level.js.
import * as THREE from 'three';
import { Collision } from './collision.js';
import { Nav } from './nav.js';

export const DOOR_H = 2.7;

// Which zone groups are rendered while the player is in a given zone.
const ZONE_VIS = {
  ext: ['ext', 'rec'], rec: ['rec', 'ext', 'hall'], hall: ['hall', 'rec', 'res', 'cor'],
  res: ['res', 'hall'], cor: ['cor', 'hall', 'elev', 'lounge', 'sec', 'gal', 'gen'], elev: ['elev', 'cor'],
  lounge: ['lounge', 'cor'], sec: ['sec', 'cor'], gal: ['gal', 'cor'], gen: ['gen', 'cor'],
};
const ZONE_ENV = {
  ext: { fog: 0x0c121c, d: 0.016, hemi: 0.55 }, rec: { fog: 0x13120f, d: 0.02, hemi: 0.16 },
  hall: { fog: 0x0a0b0e, d: 0.012, hemi: 0.14 }, res: { fog: 0x0c0e10, d: 0.02, hemi: 0.12 },
  cor: { fog: 0x0b0a0a, d: 0.03, hemi: 0.1 }, elev: { fog: 0x0a0a0a, d: 0.025, hemi: 0.12 },
  lounge: { fog: 0x0b0a0a, d: 0.03, hemi: 0.1 }, sec: { fog: 0x0a0b0c, d: 0.03, hemi: 0.1 },
  gal: { fog: 0x09090b, d: 0.034, hemi: 0.09 }, gen: { fog: 0x0b0a09, d: 0.026, hemi: 0.1 },
};

let rs = 99;
export const rnd = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);

export class World {
  constructor(scene, M, quality) {
    this.scene = scene; this.M = M; this.q = quality;
    this.col = new Collision(); this.nav = new Nav();
    this.zones = {}; this.cur = null; this.zone = 'ext';
    this.doors = {}; this.fixtures = []; this.interacts = []; this.items = {}; this.lockers = [];
    this.anim = []; this.watchers = []; this.geoCache = new Map();
    this.power = 0; this.blackout = false; this.time = 0; this.flash = 0; this.zoneDark = {}; this.alarm = false;
    this.hazards = {}; this.onLightning = null; this.beltsOn = false;
    this.fog = new THREE.FogExp2(0x0c121c, 0.016); scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight(0x3a4a66, 0x1c1812, 0.3); scene.add(this.hemi);
    this.bolt = new THREE.DirectionalLight(0x9fb4ff, 0); this.bolt.position.set(-30, 60, 40); scene.add(this.bolt);
    this.winMats = []; // window materials; brightened by lightning
    this.screens = []; // monitor materials; glow when powered
    this.drips = [];   // leak positions for audio
    this.pool = [];
    for (let i = 0; i < quality.lights; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 24, 2); l.userData.fx = null; scene.add(l); this.pool.push(l);
    }
    this.poolTimer = 0; this.bolt_t = 6 + rnd() * 6; this.boltSeq = null;
    for (const z of Object.keys(ZONE_VIS)) this.group(z);
    this.initWeather();
  }

  // ------------------------------------------------------------ builders
  group(name) { const g = new THREE.Group(); g.name = name; this.scene.add(g); this.zones[name] = g; return g; }
  use(name) { this.cur = this.zones[name]; return this; }

  boxGeo(w, h, d, tile) {
    const key = [w, h, d, tile].map((v) => v.toFixed(3)).join('|');
    let g = this.geoCache.get(key);
    if (g) return g;
    g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
      const i = f * 4 + v; uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
    }
    this.geoCache.set(key, g);
    return g;
  }

  // Box by min/max corner. Static by default (matrix frozen). Registers a collider unless collide:false.
  box(x0, y0, z0, x1, y1, z1, mat, o = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const m = new THREE.Mesh(this.boxGeo(w, h, d, (mat.userData && mat.userData.tile) || 2), mat);
    m.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
    m.castShadow = o.cast ?? Math.max(w, h, d) < 8;
    m.receiveShadow = true;
    if (!o.dynamic) { m.matrixAutoUpdate = false; m.updateMatrix(); }
    (o.parent || this.cur).add(m);
    if (o.collide !== false) m.userData.col = this.col.add(x0, y0, z0, x1, y1, z1, o.tag || '');
    return m;
  }
  deco(x0, y0, z0, x1, y1, z1, mat, o = {}) { return this.box(x0, y0, z0, x1, y1, z1, mat, { collide: false, ...o }); }

  floor(x0, z0, x1, z1, mat, y = 0) { return this.deco(x0, y - 0.3, z0, x1, y, z1, mat, { cast: false }); }
  ceil(x0, z0, x1, z1, y, mat) { return this.deco(x0, y, z0, x1, y + 0.3, z1, mat, { cast: false }); }

  // Wall along x at fixed z, with door gaps [[a,b,doorHeight?],...]
  wallZ(z, x0, x1, gaps, h, mat, th = 0.4) {
    let cur = x0;
    for (const [a, b, dh = DOOR_H] of [...gaps].sort((p, q) => p[0] - q[0])) {
      if (a > cur) this.box(cur, 0, z - th / 2, a, h, z + th / 2, mat);
      if (h > dh) this.box(a, dh, z - th / 2, b, h, z + th / 2, mat);
      cur = b;
    }
    if (cur < x1) this.box(cur, 0, z - th / 2, x1, h, z + th / 2, mat);
  }
  wallX(x, z0, z1, gaps, h, mat, th = 0.4) {
    let cur = z0;
    for (const [a, b, dh = DOOR_H] of [...gaps].sort((p, q) => p[0] - q[0])) {
      if (a > cur) this.box(x - th / 2, 0, cur, x + th / 2, h, a, mat);
      if (h > dh) this.box(x - th / 2, dh, a, x + th / 2, h, b, mat);
      cur = b;
    }
    if (cur < z1) this.box(x - th / 2, 0, cur, x + th / 2, h, z1, mat);
  }

  mesh(geo, mat, x, y, z, o = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
    if (o.sx) m.scale.set(o.sx, o.sy ?? o.sx, o.sz ?? o.sx);
    m.castShadow = o.cast ?? false; m.receiveShadow = true;
    if (!o.dynamic) { m.updateMatrix(); m.matrixAutoUpdate = false; }
    (o.parent || this.cur).add(m);
    return m;
  }
  cyl(x, y, z, r, h, mat, o = {}) {
    const m = this.mesh(new THREE.CylinderGeometry(r, o.r2 ?? r, h, o.seg || 14), mat, x, y + h / 2, z, o);
    if (o.collide) m.userData.col = this.col.add(x - r, y, z - r, x + r, y + h, z + r, o.tag || '');
    return m;
  }
  plane(x, y, z, w, h, mat, o = {}) {
    return this.mesh(new THREE.PlaneGeometry(w, h), mat, x, y, z, o);
  }
  decal(tex, x, y, z, w, h, ry = 0, o = {}) {
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: o.emissive ?? 0x000000, emissiveMap: o.emissive ? tex : null, side: THREE.DoubleSide });
    return this.plane(x, y, z, w, h, mat, { ry, ...o });
  }

  // ------------------------------------------------------------ doors
  // kind: 'swing' (hinge pivot, rotation.y), 'slide' (axis x/z), 'lift' (y)
  addDoor(id, kind, bounds, mat, o = {}) {
    const [x0, y0, z0, x1, y1, z1] = bounds;
    const g = new THREE.Group();
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const leaf = new THREE.Mesh(this.boxGeo(w, h, d, (mat.userData && mat.userData.tile) || 2), mat);
    leaf.castShadow = true; leaf.receiveShadow = true;
    if (kind === 'swing') { g.position.set(x0, 0, (z0 + z1) / 2); leaf.position.set(w / 2, y0 + h / 2, 0); }
    else { g.position.set(0, 0, 0); leaf.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2); }
    g.add(leaf); this.cur.add(g);
    if (o.extra) o.extra(g, leaf);
    const col = this.col.add(x0, y0, z0, x1, y1, z1, o.tag || '');
    const door = { id, kind, g, col, cb: { minx: x0, miny: y0, minz: z0, maxx: x1, maxy: y1, maxz: z1 }, open: 0, target: 0, speed: o.speed ?? 1.2, dist: o.dist ?? 2.7, axis: o.axis || 'x', angle: o.angle ?? 1.6, base: g.position.clone(), onMove: o.onMove || null };
    this.doors[id] = door; return door;
  }
  setDoor(id, open) { if (this.doors[id]) this.doors[id].target = open ? 1 : 0; }
  doorOpen(id) { const d = this.doors[id]; return !!d && d.open > 0.85; }
  snapDoor(id, open) { const d = this.doors[id]; if (d) { d.target = d.open = open ? 1 : 0; this.applyDoor(d); } }
  applyDoor(d) {
    const e = d.open * d.open * (3 - 2 * d.open);
    if (d.kind === 'swing') d.g.rotation.y = e * d.angle;
    else if (d.kind === 'lift') d.g.position.y = e * d.dist;
    else if (d.axis === 'x') d.g.position.x = e * d.dist; else d.g.position.z = e * d.dist;
    // The collider always matches what the player SEES: a lift door raises its collision box with the leaf, a sliding
    // door slides it, and a swing door blocks until its leaf has swung clear of the doorway.
    const c = d.col, b = d.cb;
    if (d.kind === 'lift') { c.miny = b.miny + e * d.dist; c.maxy = b.maxy + e * d.dist; c.enabled = true; }
    else if (d.kind === 'slide') { const s = e * d.dist; if (d.axis === 'x') { c.minx = b.minx + s; c.maxx = b.maxx + s; } else { c.minz = b.minz + s; c.maxz = b.maxz + s; } c.enabled = true; }
    else c.enabled = d.open < 0.55;
    if (d.onMove) d.onMove(d);
  }

  // ------------------------------------------------------------ fixtures (lamps) and the pooled lights
  fixture(x, y, z, o = {}) {
    const color = o.color ?? 0xdfe8ff, len = o.len ?? 1.3;
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: color, emissiveIntensity: 0, roughness: 0.5 });
    if (!o.noMesh) {
      this.deco(x - len / 2 - 0.05, y + 0.04, z - 0.14, x + len / 2 + 0.05, y + 0.1, z + 0.14, this.M.paint(0x2a2b2c, 0.6, 0.5), { cast: false });
      const tube = this.mesh(new THREE.BoxGeometry(len, 0.05, 0.12), mat, x, y, z);
      tube.castShadow = false;
    } else { this.mesh(new THREE.SphereGeometry(0.1, 8, 6), mat, x, y, z); }
    const f = { x, y: o.lightY ?? y - 0.4, z, mat, color, I: o.I ?? 38, dist: o.dist ?? 14, req: o.req ?? 0, emergency: !!o.emergency, broken: !!o.broken, zone: this.cur.name, flick: rnd(), cur: 0, surge: 0, em: o.em ?? 2.2 };
    this.fixtures.push(f); return f;
  }
  fxTarget(f, t) {
    if (f.emergency) {
      if (this.zoneDark[f.zone]) return 0;
      if (this.alarm) return 0.3 + 0.7 * Math.max(0, Math.sin(t * 5 + f.flick * 2));   // lockdown: red strobing
      return this.blackout ? 0.55 + 0.45 * Math.sin(t * 3 + f.flick * 6) : 0;
    }
    if (this.blackout || this.power < f.req || this.zoneDark[f.zone]) return 0;
    if (t < f.surge) return Math.sin(t * 60 + f.flick * 40) > 0 ? 1 : 0.05;
    if (f.broken) { const s = Math.sin(t * 41 + f.flick * 97) * Math.sin(t * 13 + f.flick * 31); return s > 0.35 ? 0.1 : s < -0.55 ? 0.04 : 0.9; }
    return Math.sin(t * 1.7 + f.flick * 50) > 0.994 ? 0.25 : 1;
  }
  setPower(stage) {
    for (const f of this.fixtures) if (!f.emergency && f.req <= stage && f.req > this.power) f.surge = this.time + 1.4;
    this.power = stage; this.beltsOn = stage >= 1;
  }
  setBlackout(b) { this.blackout = b; }
  setPowerInstant(stage) { this.power = stage; this.beltsOn = stage >= 1; }

  updateLights(dt, t, focus) {
    for (const f of this.fixtures) {
      const tg = this.fxTarget(f, t);
      f.cur += (tg - f.cur) * Math.min(1, dt * 14);
      f.mat.emissiveIntensity = f.cur * f.em;
    }
    this.poolTimer -= dt;
    if (this.poolTimer <= 0) {
      this.poolTimer = 0.2;
      const vis = ZONE_VIS[this.zone];
      const cand = this.fixtures.filter((f) => f.cur > 0.05 && vis.includes(f.zone))
        .map((f) => ({ f, d: Math.hypot(f.x - focus.x, f.z - focus.z) })).sort((a, b) => a.d - b.d).slice(0, this.pool.length).map((c) => c.f);
      const keep = new Set(cand);
      const free = this.pool.filter((l) => !l.userData.fx || !keep.has(l.userData.fx));
      for (const f of cand) {
        if (this.pool.some((l) => l.userData.fx === f)) continue;
        const l = free.shift(); if (!l) break;
        l.intensity = 0; l.userData.fx = f; l.position.set(f.x, f.y, f.z); l.color.setHex(f.color); l.distance = f.dist;
      }
      for (const l of free) l.userData.fx = null;
    }
    for (const l of this.pool) {
      const f = l.userData.fx;
      const tg = f ? f.I * f.cur : 0;
      l.intensity += (tg - l.intensity) * Math.min(1, dt * 10);
    }
  }

  // ------------------------------------------------------------ interactables
  addInteract(id, label, x, y, z, sx, sy, sz, o = {}) {
    const it = { id, label, minx: x - sx / 2, maxx: x + sx / 2, miny: y - sy / 2, maxy: y + sy / 2, minz: z - sz / 2, maxz: z + sz / 2, enabled: true, hold: o.hold || 0, range: o.range || 2.6, cx: x, cy: y, cz: z };
    this.interacts.push(it); return it;
  }
  interact(id) { return this.interacts.find((i) => i.id === id); }
  setInteract(id, on, label) { const i = this.interact(id); if (i) { i.enabled = on; if (label) i.label = label; } }
  applyCabinet() { const c = this.cabinet; if (!c) return; const k = Math.max(0, Math.min(1, (c.open - 0.15) / 0.85)), e = k * k * (3 - 2 * k);
    c.dl.rotation.y = -1.75 * e; c.dr.rotation.y = 1.75 * e; c.latch.position.z = -66.5 + 0.35 * Math.min(1, c.open / 0.15); c.latch.material.emissive.setHex(c.open > 0.02 ? 0x22ff55 : 0xff2200); }
  setCabinet(open, snap = false) { const c = this.cabinet; if (!c) return; c.target = open ? 1 : 0; if (snap) { c.open = c.target; this.applyCabinet(); } }
  registerItem(id, obj) { this.items[id] = obj; }
  hideItem(id) { const o = this.items[id]; if (o) o.visible = false; this.setInteract(id, false); }
  showItem(id) { const o = this.items[id]; if (o) o.visible = true; }

  // ------------------------------------------------------------ zones
  zoneOf(x, z) {
    if (z > 10) return 'ext';
    if (z <= -104) return 'elev';
    // expansion wings (lower corridors); each is entered through a doorway from the corridor system
    if (z < -50) {
      if (x < -2 && x > -22 && z > -73 && z < -57) return 'lounge';
      if (x < -2 && x > -18 && z > -85 && z <= -73) return 'sec';
      if (x > 2 && x < 29 && z > -78 && z < -53) return 'gal';
      if (x > -2.2 && x < 22 && z < -84) return 'gen';
    }
    if (z <= -50) return 'cor';
    if (x < -30 && z > -30 && z < -14) return 'res';
    if (x >= -16 && x <= 16 && z > -8) return 'rec';
    return 'hall';
  }
  applyVisibility() {
    const vis = ZONE_VIS[this.zone];
    for (const [n, g] of Object.entries(this.zones)) g.visible = vis.includes(n);
  }

  // ------------------------------------------------------------ weather
  initWeather() {
    const n = 3000; this.rainN = this.q.rain;
    const pos = new Float32Array(n * 6); this.rain = [];
    for (let i = 0; i < n; i++) this.rain.push({ x: (rnd() - 0.5) * 60, y: rnd() * 22, z: (rnd() - 0.5) * 60, v: 18 + rnd() * 8 });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setDrawRange(0, this.rainN * 2);
    this.rainMesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fb2c8, transparent: true, opacity: 0.32, depthWrite: false }));
    this.rainMesh.frustumCulled = false; this.scene.add(this.rainMesh);
    const dn = 400; const dp = new Float32Array(dn * 3); this.dust = [];
    for (let i = 0; i < dn; i++) this.dust.push({ x: (rnd() - 0.5) * 16, y: rnd() * 4, z: (rnd() - 0.5) * 16, s: rnd() });
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    dg.setDrawRange(0, this.q.dust);
    this.dustMesh = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xbfb9a8, size: 0.03, transparent: true, opacity: 0.35, depthWrite: false }));
    this.dustMesh.frustumCulled = false; this.scene.add(this.dustMesh);
  }
  updateWeather(dt, t, focus) {
    const outside = this.zone === 'ext';
    this.rainMesh.visible = outside;
    if (outside) {
      const a = this.rainMesh.geometry.attributes.position.array;
      for (let i = 0; i < this.rainN; i++) {
        const d = this.rain[i]; d.y -= d.v * dt;
        if (d.y < 0) { d.y = 18 + rnd() * 4; d.x = (rnd() - 0.5) * 60; d.z = (rnd() - 0.5) * 60; }
        const k = i * 6;
        a[k] = focus.x + d.x; a[k + 1] = d.y; a[k + 2] = focus.z + d.z;
        a[k + 3] = a[k] + 0.12; a[k + 4] = d.y + 0.9; a[k + 5] = a[k + 2];
      }
      this.rainMesh.geometry.attributes.position.needsUpdate = true;
    }
    this.dustMesh.visible = !outside && this.q.dust > 0;
    if (this.dustMesh.visible) {
      const a = this.dustMesh.geometry.attributes.position.array;
      for (let i = 0; i < this.q.dust; i++) {
        const d = this.dust[i];
        a[i * 3] = focus.x + d.x + Math.sin(t * 0.15 + d.s * 20) * 0.6;
        a[i * 3 + 1] = d.y + Math.sin(t * 0.2 + d.s * 9) * 0.3;
        a[i * 3 + 2] = focus.z + d.z + Math.cos(t * 0.13 + d.s * 15) * 0.6;
      }
      this.dustMesh.geometry.attributes.position.needsUpdate = true;
    }
    // lightning scheduler
    this.bolt_t -= dt;
    if (this.bolt_t <= 0 && !this.boltSeq) { this.boltSeq = { t: 0 }; this.bolt_t = 7 + rnd() * 13; if (this.onLightning) this.onLightning(0.4 + rnd() * 1.6); }
    let f = 0;
    if (this.boltSeq) {
      this.boltSeq.t += dt; const s = this.boltSeq.t;
      f = Math.max(s < 0.08 ? 1 : 0, s > 0.14 && s < 0.2 ? 0.45 : 0, s > 0.26 && s < 0.4 ? 0.9 * (1 - (s - 0.26) / 0.14) : 0);
      if (s > 0.5) this.boltSeq = null;
    }
    this.flash = f;
  }

  updateEnv(dt) {
    const e = ZONE_ENV[this.zone], k = 1 - Math.exp(-dt * 2.5);
    this.fog.density += (e.d - this.fog.density) * k;
    const c = new THREE.Color(e.fog); this.fog.color.lerp(c, k); this.scene.background = this.fog.color;
    const flashAmt = this.zone === 'ext' ? 2.2 : 0.35;
    const tgt = e.hemi * (this.q.hemiBoost || 1) + this.flash * flashAmt;
    this.hemi.intensity += (tgt - this.hemi.intensity) * Math.min(1, dt * 20);
    this.bolt.intensity = this.zone === 'ext' ? this.flash * 3.5 : 0;
    const wc = 0.14 + this.flash * 1.6;
    for (const m of this.winMats) m.color.setScalar(wc);
    const sg = this.power >= 1 && !this.blackout ? 0.9 : 0;
    for (const m of this.screens) m.emissiveIntensity += (sg - m.emissiveIntensity) * Math.min(1, dt * 6);
  }

  update(dt, t, focus, player = null) {
    this.time = t;
    const z = this.zoneOf(focus.x, focus.z);
    if (z !== this.zone) { this.zone = z; this.applyVisibility(); }
    if (this.cabinet) { const c = this.cabinet;   // R-2 display cabinet: latch releases, then both doors swing out
      if (c.open !== c.target) { c.open += Math.sign(c.target - c.open) * Math.min(Math.abs(c.target - c.open), dt * 0.8); this.applyCabinet(); } }
    for (const d of Object.values(this.doors)) {
      if (d.open !== d.target) {
        d.open += Math.sign(d.target - d.open) * Math.min(Math.abs(d.target - d.open), dt * d.speed);
        this.applyDoor(d);
      }
    }
    this.updateWeather(dt, t, focus); this.updateEnv(dt); this.updateLights(dt, t, focus);
    for (const a of this.anim) a(dt, t, focus, player);
    // toys that turn their heads while nobody is looking
    if (player) {
      for (const w of this.watchers) {
        const dx = player.pos.x - w.obj.position.x, dz = player.pos.z - w.obj.position.z, d = Math.hypot(dx, dz);
        if (d > 11 || d < 0.8 || !w.obj.parent || !w.obj.parent.visible) continue;
        const f = player.forward(); const vx = w.obj.position.x - player.pos.x, vz = w.obj.position.z - player.pos.z;
        const dot = (f.x * vx + f.z * vz) / (Math.hypot(vx, vz) || 1);
        if (dot > 0.55) continue; // being watched: stay still
        const target = Math.atan2(dx, dz); let diff = target - w.obj.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        w.obj.rotation.y += Math.max(-1, Math.min(1, diff)) * Math.min(Math.abs(diff), dt * 0.7);
      }
    }
  }

  setQuality(q) {
    this.q = q; this.rainN = q.rain; this.rainMesh.geometry.setDrawRange(0, this.rainN * 2);
    this.dustMesh.geometry.setDrawRange(0, q.dust);
    while (this.pool.length > q.lights) { const l = this.pool.pop(); this.scene.remove(l); l.dispose && l.dispose(); }
    while (this.pool.length < q.lights) { const l = new THREE.PointLight(0xffffff, 0, 24, 2); l.userData.fx = null; this.scene.add(l); this.pool.push(l); }
  }
}
