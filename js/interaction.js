// Reusable interaction system: look at an interactable (ray vs AABB, occluded by geometry), show a prompt,
// press E (or hold E for timed actions). The game logic registers handlers by interactable id.
export class Interaction {
  constructor(world, ui) {
    this.w = world; this.ui = ui; this.handlers = {}; this.target = null; this.hold = 0; this.holding = null; this.disabled = false;
    this.blockedMsg = {}; this.canUse = {};
  }
  on(id, fn) { this.handlers[id] = fn; }

  static rayBox(ox, oy, oz, dx, dy, dz, b, maxD) {
    let t0 = 0, t1 = maxD;
    const O = [ox, oy, oz], D = [dx, dy, dz], mn = [b.minx, b.miny, b.minz], mx = [b.maxx, b.maxy, b.maxz];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(D[i]) < 1e-9) { if (O[i] < mn[i] || O[i] > mx[i]) return Infinity; continue; }
      let a = (mn[i] - O[i]) / D[i], c = (mx[i] - O[i]) / D[i]; if (a > c) { const s = a; a = c; c = s; }
      if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return Infinity;
    }
    return t0;
  }

  find(cam) {
    const dirx = -Math.sin(cam.rotation.y) * Math.cos(cam.rotation.x), diry = Math.sin(cam.rotation.x), dirz = -Math.cos(cam.rotation.y) * Math.cos(cam.rotation.x);
    const ox = cam.position.x, oy = cam.position.y, oz = cam.position.z;
    let best = null, bd = Infinity;
    for (const it of this.w.interacts) {
      if (!it.enabled) continue;
      const d = Interaction.rayBox(ox, oy, oz, dirx, diry, dirz, it, it.range);
      if (d < bd) { bd = d; best = it; }
    }
    if (best) {
      const wall = this.w.col.raycast(ox, oy, oz, dirx, diry, dirz, bd, ['nomonster', 'glass', 'rail', 'shelf', 'belt']);
      if (wall < bd - 0.15) return null;
    }
    return best;
  }

  update(dt, cam, ctl, player) {
    if (this.disabled || player.locked || player.dead) { this.target = null; this.ui.prompt(null); this.cancelHold(); return; }
    let it = this.find(cam);
    if (it && this.canUse[it.id] && this.canUse[it.id]() === false) it = null;
    this.target = it;
    if (!it) { this.ui.prompt(null); this.cancelHold(); return; }
    if (it.hold) {
      if (ctl.down('KeyE')) {
        if (this.holding !== it) { this.holding = it; this.hold = 0; }
        this.hold += dt;
        this.ui.prompt(it.label, this.hold / it.hold);
        if (this.hold >= it.hold) { this.cancelHold(); this.fire(it); }
      } else { this.cancelHold(); this.ui.prompt(it.label, 0, true); }
    } else {
      this.ui.prompt(it.label, 0, true);
      if (ctl.hit('KeyE')) this.fire(it);
    }
  }
  cancelHold() { this.holding = null; this.hold = 0; }
  fire(it) { const h = this.handlers[it.id]; if (h) h(it); else console.warn('No handler for interactable', it.id); }
}
