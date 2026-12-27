// Axis-aligned box collision world. Pure maths: no Three.js dependency.
// Coordinates: x east, y up, z south. Boxes are stored as min/max.

const STEP = 0.35; // max step-up height

export class Collision {
  constructor() { this.boxes = []; }

  add(minx, miny, minz, maxx, maxy, maxz, tag = '') {
    const b = { minx, miny, minz, maxx, maxy, maxz, tag, enabled: true };
    this.boxes.push(b);
    return b;
  }

  // Push a circle (pos.x,pos.z, radius r) out of every box that overlaps the body's vertical range.
  // stepRef: the height the step-up allowance is measured from. A walking agent passes its feet; a jumping player passes the
  // last ground level, so a jump never lets it ride over furniture taller than a step (this used to depend on the frame rate).
  resolve(pos, r, feetY, topY, ignoreTag = null, stepRef = feetY) {
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const b of this.boxes) {
        if (!b.enabled || (ignoreTag && b.tag === ignoreTag)) continue;
        if (topY <= b.miny + 0.02 || b.maxy <= Math.max(stepRef + STEP, feetY + 0.02)) continue;
        const cx = Math.max(b.minx, Math.min(pos.x, b.maxx));
        const cz = Math.max(b.minz, Math.min(pos.z, b.maxz));
        const dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          pos.x = cx + (dx / d) * r;
          pos.z = cz + (dz / d) * r;
        } else {
          // centre inside the box: leave through the nearest face
          const l = pos.x - b.minx, rr = b.maxx - pos.x, t = pos.z - b.minz, bt = b.maxz - pos.z;
          const m = Math.min(l, rr, t, bt);
          if (m === l) pos.x = b.minx - r; else if (m === rr) pos.x = b.maxx + r;
          else if (m === t) pos.z = b.minz - r; else pos.z = b.maxz + r;
        }
        moved = true;
      }
      if (!moved) break;
    }
  }

  // Highest walkable surface under (x,z) that is reachable from feetY (step or jump).
  groundAt(x, z, feetY, reach = STEP) {
    let g = 0;
    for (const b of this.boxes) {
      if (!b.enabled || b.tag === 'nostand') continue;
      if (x < b.minx - 0.15 || x > b.maxx + 0.15 || z < b.minz - 0.15 || z > b.maxz + 0.15) continue;
      if (b.maxy <= feetY + reach && b.maxy > g) g = b.maxy;
    }
    return g;
  }

  // Distance along a ray to the first enabled box (Infinity if none within maxD).
  raycast(ox, oy, oz, dx, dy, dz, maxD, skipTag = null) {
    let best = Infinity;
    const skip = Array.isArray(skipTag) ? skipTag : skipTag ? [skipTag] : null;
    const ex = dx * maxD, ey = dy * maxD, ez = dz * maxD;
    for (const b of this.boxes) {
      if (!b.enabled || (skip && skip.includes(b.tag))) continue;
      let t0 = 0, t1 = 1, ok = true;
      const O = [ox, oy, oz], D = [ex, ey, ez];
      const mn = [b.minx, b.miny, b.minz], mx = [b.maxx, b.maxy, b.maxz];
      for (let i = 0; i < 3; i++) {
        if (Math.abs(D[i]) < 1e-9) {
          if (O[i] < mn[i] || O[i] > mx[i]) { ok = false; break; }
        } else {
          let a = (mn[i] - O[i]) / D[i], c = (mx[i] - O[i]) / D[i];
          if (a > c) { const s = a; a = c; c = s; }
          if (a > t0) t0 = a;
          if (c < t1) t1 = c;
          if (t0 > t1) { ok = false; break; }
        }
      }
      if (ok && t0 * maxD < best) best = t0 * maxD;
    }
    return best;
  }

  // True when the segment a->b is blocked by geometry.
  blocked(ax, ay, az, bx, by, bz, skipTag = null) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return false;
    return this.raycast(ax, ay, az, dx / len, dy / len, dz / len, len, skipTag) < len - 0.02;
  }

  // Clearance test for walking agents: three parallel rays (centre +- radius) at two heights.
  walkClear(ax, az, bx, bz, radius = 0.45, skipTag = ['nomonster', 'glass']) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    const px = -dz / len * radius, pz = dx / len * radius;
    for (const h of [0.5, 1.4]) {
      for (const k of [-1, 0, 1]) {
        if (this.blocked(ax + px * k, h, az + pz * k, bx + px * k, h, bz + pz * k, skipTag)) return false;
      }
    }
    return true;
  }
}
