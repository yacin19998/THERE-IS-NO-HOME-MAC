// Lightweight waypoint navigation graph with A*. Pure maths: no Three.js dependency.
// Edges may be gated by a door id: they are only traversable while that door is open.

export class Nav {
  constructor() {
    this.nodes = [];      // {id,x,z}
    this.byName = new Map();
    this.adj = [];        // adj[i] = [{to, cost, door}]
  }

  addNode(name, x, z) {
    const id = this.nodes.length;
    this.nodes.push({ id, name, x, z });
    this.byName.set(name, id);
    this.adj.push([]);
    return id;
  }

  id(name) {
    const i = this.byName.get(name);
    if (i === undefined) throw new Error('Unknown nav node ' + name);
    return i;
  }

  link(a, b, door = null) {
    const i = typeof a === 'string' ? this.id(a) : a, j = typeof b === 'string' ? this.id(b) : b;
    const cost = Math.hypot(this.nodes[i].x - this.nodes[j].x, this.nodes[i].z - this.nodes[j].z);
    this.adj[i].push({ to: j, cost, door });
    this.adj[j].push({ to: i, cost, door });
  }

  nearest(x, z, visibleFn = null, maxD = Infinity) {
    let best = -1, bd = Infinity, bestAny = -1, bad = Infinity;
    for (const n of this.nodes) {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bad) { bad = d; bestAny = n.id; }
      if (d < bd && d <= maxD && (!visibleFn || visibleFn(n))) { bd = d; best = n.id; }
    }
    return best >= 0 ? best : bestAny;
  }

  // Returns an array of node ids from -> to (inclusive) or null.
  path(from, to, isDoorOpen = () => true) {
    if (from === to) return [from];
    const open = new Set([from]), came = new Map(), g = new Map([[from, 0]]), f = new Map();
    const h = (i) => Math.hypot(this.nodes[i].x - this.nodes[to].x, this.nodes[i].z - this.nodes[to].z);
    f.set(from, h(from));
    while (open.size) {
      let cur = -1, cf = Infinity;
      for (const i of open) { const v = f.get(i) ?? Infinity; if (v < cf) { cf = v; cur = i; } }
      if (cur === to) {
        const out = [cur];
        while (came.has(cur)) { cur = came.get(cur); out.push(cur); }
        return out.reverse();
      }
      open.delete(cur);
      for (const e of this.adj[cur]) {
        if (e.door && !isDoorOpen(e.door)) continue;
        const tg = g.get(cur) + e.cost;
        if (tg < (g.get(e.to) ?? Infinity)) {
          came.set(e.to, cur); g.set(e.to, tg); f.set(e.to, tg + h(e.to)); open.add(e.to);
        }
      }
    }
    return null;
  }
}
