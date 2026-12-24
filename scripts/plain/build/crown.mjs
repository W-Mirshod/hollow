// The Hollow: the Crown round the plain of The Eclipse, its gatehouse, and the standing stones cut by the same hands.
//
// The great stones are not carved from a field but grown like the real thing: basalt(o) fills a drawn form with five- and
// six-sided columns (a relaxed Voronoi pattern), breaks each one off at a joint of its own where the form ends, and shears
// whole sides off along planes. Flat faces and hard edges are what basalt is made of, so few triangles carry far.
//
//   node scripts/plain/build/crown.mjs [name ...]
import { Shape, box, box as block, lathe, cylinder, tube, extrude, sheet, face, put, warp, split, normals, boxUV, carve, thin, S, rng, noise, fbm, ridged, clamp, lerp, smooth, build } from '../kit.mjs';

const TAU = Math.PI * 2, blank = () => ({ p: [], n: [], uv: [], i: [] }), tinted = () => ({ ...blank(), c: [] });   // (tinted: carries a shade of its own per corner)
const mul = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], grey = v => [v, v, v], mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
// A line through [[y, value], ...], and the same as a function.
const along = pts => y => { if (y <= pts[0][0]) return pts[0][1]; for (let k = 1; k < pts.length; k++) if (y <= pts[k][0]) { const a = pts[k - 1], b = pts[k]; return lerp(a[1], b[1], (y - a[0]) / (b[0] - a[0] || 1)); } return pts[pts.length - 1][1]; };

/* ---------------------------------------------------------------- basalt */
// The plan of a columnar cliff: cells with their corners (shared ids) and the neighbour behind each side.
function columns(w, d, cell, seed, relax = 2) {
  const R = rng(seed), W = w / 2 + cell * 2.4, D = d / 2 + cell * 2.4; let sites = [];
  for (let j = 0, z = -D; z <= D; z += cell * .87, j++) for (let x = -W + (j & 1) * cell / 2; x <= W; x += cell) sites.push([x + (R() - .5) * cell * .7, z + (R() - .5) * cell * .7]);
  let cells;
  for (let pass = 0; pass <= relax; pass++) {
    cells = sites.map((s, i) => {
      let poly = [[-W - cell, -D - cell], [W + cell, -D - cell], [W + cell, D + cell], [-W - cell, D + cell]].map(p => ({ x: p[0], z: p[1], to: -1 }));
      sites.forEach((q, j) => {
        const dx = q[0] - s[0], dz = q[1] - s[1], l = Math.hypot(dx, dz); if (i === j || l > cell * 3) return;
        const side = p => (p.x - (s[0] + q[0]) / 2) * dx + (p.z - (s[1] + q[1]) / 2) * dz, out = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k], b = poly[(k + 1) % poly.length], u = side(a), v = side(b);
          if (u <= 0) out.push(a);
          if ((u <= 0) !== (v <= 0)) { const t = u / (u - v); out.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), to: u <= 0 ? j : a.to }); }
        }
        poly = out;
      });
      return poly;
    });
    if (pass < relax) sites = cells.map((c, i) => { const m = c.reduce((a, p) => [a[0] + p.x / c.length, a[1] + p.z / c.length], [0, 0]); return [lerp(sites[i][0], m[0], .7), lerp(sites[i][1], m[1], .7)]; });
  }
  // One id for each corner; corners closer than a hand's breadth become one.
  const verts = [], grid = new Map(), near = cell * .13;
  const id = p => { const a = Math.round(p.x / near), b = Math.round(p.z / near); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const v of grid.get(i + ',' + j) || []) if (Math.hypot(verts[v].x - p.x, verts[v].z - p.z) < near) return v; verts.push({ x: p.x, z: p.z }); const k = a + ',' + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(verts.length - 1); return verts.length - 1; };
  return { verts, cells: cells.map((c, i) => { const ids = c.map(id), v = [], to = []; ids.forEach((q, k) => { if (q !== ids[(k + 1) % ids.length]) { v.push(q); to.push(c[k].to); } }); return { x: sites[i][0], z: sites[i][1], v, to, edge: Math.abs(sites[i][0]) > w / 2 + cell || Math.abs(sites[i][1]) > d / 2 + cell }; }) };
}
// The cliff itself. o:
//   w, d, h        the box it stands in; cell: metres across a column; seed
//   form(x, y, z)  metres to the form's surface, negative inside; a column stands wherever its middle is inside
//   cuts           [{ n: [x, y, z], at: [x, y, z], chip }] whole sides sheared off smooth
//   joint [lo, hi] metres between a column's cross joints; step: metres between extra points up its edges (0: none)
//   bend(x, y, z) -> [x, y, z]  taper, lean, sag: done last
//   ragged         metres by which neighbouring columns differ
//   clear          [{ x: [from, to], y: [from, to], z }]: no column comes further forward than z there (room for carving)
//   chips          metres: up to there its edges are broken every couple of metres (where a survivor stands before it)
//   footing        metres: a column that would hang lower than this, outside those, stands on the ground instead
function basalt(o) {
  const { w, d, h, cell, seed = 1, form, cuts = [], joint = [2.4, 6], step = 7, bend = (x, y, z) => [x, y, z], ragged = 1, crown = true, worn = .16, clear = [], footing = 9, chips = 0 } = o;
  const { verts, cells } = columns(w, d, cell, seed), R = rng(seed + 11), m = tinted(), between = new Map(), marks = verts.map(() => []);
  for (const f of cuts) { const l = Math.hypot(...f.n); f.u = f.n.map(v => v / l); f.k = f.u[0] * f.at[0] + f.u[1] * f.at[1] + f.u[2] * f.at[2]; }
  for (const c of cells) {
    c.r = R(); c.runs = []; const own = (R() - .5) * 2 * ragged, joints = [0], tilt = () => (R() - .5) * (R() < .2 ? .9 : .22); if (c.edge || c.v.length < 3) continue;
    for (let y = R() * joint[1]; y < h + joint[1]; y += lerp(joint[0], joint[1], R())) joints.push(y);
    const snap = y => joints.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a);
    let from = null; const ds = .4;
    for (let y = .2; y <= h + ds; y += ds) {
      const inside = y < h && form(c.x, y, c.z) + own < 0 && !clear.some(q => c.x > q.x[0] && c.x < q.x[1] && y > q.y[0] + own * .8 && y < q.y[1] + own * 1.6 && c.z > q.z);
      if (inside && from === null) from = y; else if (!inside && from !== null) {
        const lo = from < (clear.some(q => c.x > q.x[0] && c.x < q.x[1] && c.z > q.z) ? .9 : footing) ? 0 : snap(from), stump = clear.find(q => y < q.y[0] + 3 && c.x > q.x[0] && c.x < q.x[1] && c.z > q.z), hi = stump ? Math.min(y, stump.y[0] + .4) : Math.min(h, snap(y)); from = null; if (hi - lo < (stump ? .3 : 1.2)) continue;
        const ta = tilt(), tb = tilt(), tc = tilt(), td = tilt(), run = { lo: [], hi: [], cut: false };
        for (const q of c.v) {
          const dx = verts[q].x - c.x, dz = verts[q].z - c.z; let a = lo ? lo + dx * ta + dz * tb : 0, b = Math.min(h, hi + dx * tc + dz * td);
          for (const f of cuts) {
            const y1 = (f.k + (c.r - .5) * 2 * (f.chip ?? .3) - f.u[0] * verts[q].x - f.u[2] * verts[q].z) / f.u[1];
            if (f.u[1] > 0) { if (y1 < b) { b = y1; run.cut = true; } } else if (y1 > a) a = y1;
          }
          run.lo.push(a); run.hi.push(Math.max(a, b));
        }
        if (run.hi.some((v, k) => v - run.lo[k] > .3)) c.runs.push(run);
      }
    }
    c.at = new Map(c.v.map((v, k) => [v, k]));
  }
  // Nothing hangs in the air: a piece stays only if it is joined, side to side, to something that stands on the ground.
  const held = [], mean = l => l.reduce((a, b) => a + b, 0) / l.length; for (const c of cells) for (const r of c.runs) { r.a = mean(r.lo); r.b = mean(r.hi); r.of = c; if (r.a < .5) { r.held = true; held.push(r); } }
  while (held.length) { const r = held.pop(); for (const j of r.of.to) for (const q of (cells[j] || { runs: [] }).runs) if (!q.held && Math.min(q.b, r.b) - Math.max(q.a, r.a) > Math.min(2, (q.b - q.a) * .4)) { q.held = true; held.push(q); } }
  for (const c of cells) {
    c.runs = c.runs.filter(r => r.held);
    for (const r of c.runs) c.v.forEach((v, k) => marks[v].push({ l: r.lo, k }, { l: r.hi, k }));
  }
  // (ends that nearly meet at one edge are made to meet, or a hair of sky shows between them)
  marks.forEach((m, v) => { m.sort((a, b) => a.l[a.k] - b.l[b.k]); let from = 0; for (let i = 1; i <= m.length; i++) if (i === m.length || m[i].l[m[i].k] - m[i - 1].l[m[i - 1].k] > .22 || m[i].l[m[i].k] - m[from].l[m[from].k] > .5) { const y = m[from].l[m[from].k] < .05 ? 0 : m.slice(from, i).reduce((a, q) => a + q.l[q.k], 0) / (i - from); for (let j = from; j < i; j++) m[j].l[m[j].k] = y; from = i; } marks[v] = [...new Set(m.map(q => q.l[q.k]))]; });
  verts.forEach((v, k) => { const put = y => { if (marks[k].every(q => Math.abs(q - y) > .4)) marks[k].push(y); }; if (step) for (let y = step * (.3 + R() * .5); y < h; y += step * (.7 + R() * .6)) put(y); if (chips) for (let y = .8 + R() * 1.6; y < chips; y += 1.5 + R() * 2) put(y); marks[k].sort((a, b) => a - b); });
  const V = (x, y, z, u, v, t) => { m.p.push(x, y, z); m.n.push(0, 1, 0); m.uv.push(u, v); m.c.push(t, t, t, 0); return m.p.length / 3 - 1; };
  const tri = (a, b, c, out) => {                   // (a face looks the way it is told to)
    const P = q => [m.p[q * 3], m.p[q * 3 + 1], m.p[q * 3 + 2]], A = P(a), B = P(b), C = P(c), e = B.map((v, k) => v - A[k]), f = C.map((v, k) => v - A[k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (Math.hypot(...n) < 1e-4) return;
    n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0 ? m.i.push(a, b, c) : m.i.push(a, c, b);
  };
  // Walls: wherever one of two neighbours stands and the other does not.
  cells.forEach((c, i) => {
    if (!c.runs.length) return;
    c.v.forEach((va, k) => {
      const kb = (k + 1) % c.v.length, vb = c.v[kb], j = c.to[k], q = cells[j], other = q && q.runs.length && q.at.has(va) && q.at.has(vb); if (other && j < i) return;
      const A = verts[va], B = verts[vb], len = Math.hypot(B.x - A.x, B.z - A.z), curves = [];
      const list = [[c, 0], ...(other ? [[q, 1]] : [])];
      for (const [s, who] of list) { const a = s.at.get(va), b = s.at.get(vb); for (const r of s.runs) curves.push({ a: r.lo[a], b: r.lo[b], who, on: 1 }, { a: r.hi[a], b: r.hi[b], who, on: 0 }); }
      const ts = [0, 1]; for (let x = 0; x < curves.length; x++) for (let y = x + 1; y < curves.length; y++) { const u = curves[x].a - curves[y].a, v = curves[x].b - curves[y].b; if (u * v < -1e-6) ts.push(u / (u - v)); }
      ts.sort((x, y) => x - y);
      const shift = (c.r * 37.7 + k * 1.3) % 5, nx = B.z - A.z, nz = A.x - B.x, sgn = (A.x - c.x) * nx + (A.z - c.z) * nz > 0 ? 1 : -1;
      for (let s = 1; s < ts.length; s++) {
        const t0 = ts[s - 1], t1 = ts[s]; if (t1 - t0 < 1e-4) continue; const mid = (t0 + t1) / 2, at = (e, t) => lerp(e.a, e.b, t), order = curves.slice().sort((x, y) => at(x, mid) - at(y, mid)), on = [0, 0];
        for (let e = 0; e + 1 < order.length; e++) {
          on[order[e].who] += order[e].on ? 1 : -1; if ((on[0] > 0) === (on[1] > 0)) continue;
          const lo = order[e], hi = order[e + 1], who = on[0] > 0 ? 0 : 1, shade = .8 + (who ? q.r : c.r) * .4, out = [nx * sgn * (who ? -1 : 1), 0, nz * sgn * (who ? -1 : 1)];
          const chain = (t, v) => { const a = at(lo, t), b = at(hi, t), ys = [a]; if (v !== undefined) for (const y of marks[v]) if (y > ys[ys.length - 1] + .01 && y < b - .01) ys.push(y); if (b > a + .01) ys.push(b); const x = lerp(A.x, B.x, t), z = lerp(A.z, B.z, t), ids = ys.map(y => V(x, y, z, t * len + shift, y, shade)); if (v === undefined) ids.forEach((q, i) => { const e = i ? hi : lo; between.set(q, [A.x, e.a, A.z, B.x, e.b, B.z, t]); }); return ids; };
          const l = chain(t0, t0 === 0 ? va : undefined), r = chain(t1, t1 === 1 ? vb : undefined); let x = 0, y = 0;
          while (x < l.length - 1 || y < r.length - 1) {     // a strip between the two edges
            const up = x < l.length - 1 && (y >= r.length - 1 || m.p[l[x + 1] * 3 + 1] - m.p[r[y] * 3 + 1] < m.p[r[y + 1] * 3 + 1] - m.p[l[x] * 3 + 1]);
            if (up) { tri(l[x], r[y], l[x + 1], out); x++; } else { tri(l[x], r[y], r[y + 1], out); y++; }
          }
        }
      }
    });
    for (const r of c.runs) for (const [ys, up] of [[r.hi, 1], [r.lo, -1]]) {        // where a column ends
      if (up < 0 && Math.max(...ys) < .05) continue;
      const shade = .82 + c.r * .36, ids = c.v.map((v, k) => V(verts[v].x, ys[k], verts[v].z, verts[v].x + c.r * 9, -verts[v].z, shade));
      if (step && crown && !r.cut && up > 0) { const y = ys.reduce((a, b) => a + b, 0) / ys.length + (c.r - .4) * .5, o2 = V(c.x, y, c.z, c.x + c.r * 9, -c.z, shade * 1.06); ids.forEach((v, k) => tri(v, ids[(k + 1) % ids.length], o2, [0, up, 0])); }
      else for (let k = 2; k < ids.length; k++) tri(ids[0], ids[k - 1], ids[k], [0, up, 0]);
    }
  });
  // Worn edges, then the whole thing bent.
  const last = (x, y, z) => {
    if (worn && step) { const a = noise(x * .83, y * .71, z * .83, seed + 5), b = noise(x * .77 + 40, y * .69, z * .8, seed + 6); const q = y < chips && y > .3 ? 1.9 : 1; x += a * worn * q; z += b * worn * q; }
    return bend(x, y, z);
  };
  for (let k = 0; k < m.p.length; k += 3) {        // (where two edges cross in the middle of a side, the point goes with the worn edge)
    const e = between.get(k / 3), q = e ? mix(last(e[0], e[1], e[2]), last(e[3], e[4], e[5]), e[6]) : last(m.p[k], m.p[k + 1], m.p[k + 2]);
    m.p[k] = q[0]; m.p[k + 1] = q[1]; m.p[k + 2] = q[2];
  }
  return normals(m, 24);
}
// A form from its outline as one stands before it: how far it reaches left, right, front and back at each height.
function form({ left, right, front, back, power = 3.4, rough = 1.4, seed = 1 }) {
  const L = along(left), Rr = along(right), F = along(front), B = along(back);
  return (x, y, z) => {
    const l = L(y), r = Rr(y), f = F(y), b = B(y), hw = (r - l) / 2, hd = (f - b) / 2; if (hw <= .2 || hd <= .2) return 5;
    const u = Math.abs((x - (l + r) / 2) / hw), v = Math.abs((z - (f + b) / 2) / hd);
    return (Math.pow(u ** power + v ** power, 1 / power) - 1) * Math.min(hw, hd) + (rough ? fbm(x / 7, y / 17, z / 7, seed, 2) * rough : 0);
  };
}
// The Crown's colours: black basalt gone cold and green in the shadow, bleached toward the top, streaked by rain,
// rust-brown and mossy at the foot, pale with lichen where it lies flat.
const crownTint = (h, seed = 1) => (x, y, z, nx, ny, nz) => {
  const streak = noise(x * .9, y * .035, z * .9, seed + 70), patch = fbm(x / 11, y / 15, z / 11, seed + 71, 3), high = clamp(y / h);
  let t = mul([1.22, 1.5, 1.7], grey(lerp(.84, 1.1, high) * (1 + streak * .2 + patch * .34)));
  if (streak > .25 && Math.abs(ny) < .5) t = mix(t, [1.8, 1.94, 1.9], (streak - .25) * .7);                     // lime washed down the faces
  if (ny > .35) t = mix(t, mix([1.9, 2, 1.8], [1.3, 1.8, 1.05], clamp(patch + .5)), (ny - .35) * .75);          // lichen and moss where rain lies
  if (ny < -.3) t = mul(t, [.84, .88, .88]);
  const foot = 1 - smooth(1, 11, y + patch * 5); t = mix(t, [1.4, 1.2, .92], foot * .55);
  return t;
};
const lod = (list, k, ...v) => list[Math.min(k, list.length - 1)];
const shadeBig = s => s.shade({ rays: 36, reach: 26, dark: .5, ground: true, bias: .08 }).shade({ rays: 28, reach: 4, dark: .52, ground: false, bias: .05 });
// The great stones cast no shadow, on themselves neither, and the sun stands low behind the northern ones: left alone, it
// would catch the flank of every column through solid rock, in slivers of white. So a corner's normal leans toward the way
// that whole side of the cliff looks, and what contrast the columns lose is painted on (one flank darker than the other).
function lean(s, by, side = null) {
  for (const g of s.groups.values()) for (let v = 0; v < g.p.length / 3; v++) {
    const o = v * 3, f = side ? side(g.p[o], g.p[o + 1], g.p[o + 2], g.n[o + 2]) : [g.p[o] / 420, 0, g.p[o + 2] / 100], l = Math.hypot(...f) || 1, paint = 1 - .2 * g.n[o] * Math.sign(f[2] || 1) + .05 * g.n[o + 1];
    const n = [0, 1, 2].map(k => g.n[o + k] + f[k] / l * by), q = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) { g.n[o + k] = n[k] / q; g.c[v * 4 + k] *= paint; }
  }
  return s;
}
// Light from small flames, painted on what is near them: lamps = [[x, y, z, reach], ...].
function firelight(s, lamps, power = .5, colour = [1.9, .72, .2]) {
  for (const g of s.groups.values()) for (let v = 0; v < g.p.length / 3; v++) {
    if (g.c[v * 4 + 3] > .3) continue; let w = 0;
    for (const [x, y, z, r] of lamps) { const d = [x - g.p[v * 3], y - g.p[v * 3 + 1], z - g.p[v * 3 + 2]], l = Math.hypot(...d); if (l < r) w += (1 - l / r) ** 2 * clamp((d[0] * g.n[v * 3] + d[1] * g.n[v * 3 + 1] + d[2] * g.n[v * 3 + 2]) / (l || 1) * .8 + .25); }
    if (w < .01) continue; w = Math.min(1, w); const c = v * 4, lum = (g.c[c] + g.c[c + 1] + g.c[c + 2]) / 3; for (let k = 0; k < 3; k++) g.c[c + k] = lerp(g.c[c + k], lum * colour[k], 1 - (1 - Math.min(1, w * 5)) ** 2); g.c[c + 3] = Math.max(g.c[c + 3], w * power);
  }
  return s;
}

/* ---------------------------------------------------------------- carved things */
// A surface through rings [x, y, z, half width, half depth], from angle a0 to a1 (0 = the front, +z).
function loft(rings, seg, a0 = -Math.PI, a1 = Math.PI, fold = 0, folds = 7) {
  const g = sheet((u, v) => {
    const q = rings[Math.round(v * (rings.length - 1))], t = lerp(a0, a1, u), k = 1 + fold * Math.cos(t * folds) * (1 - v) ** .7;
    return [q[0] + Math.sin(t) * q[3] * k, q[1], q[2] + Math.cos(t) * q[4] * k];
  }, seg, rings.length - 1, { width: 2, height: rings[rings.length - 1][1] - rings[0][1], double: false });
  return normals(g, 50);
}
const dark = v => ({ tint: grey(v) });
// One of the small hooded dead, cut half out of the rock, h metres tall, walking toward dir (-1, 0, 1). carry: 'staff' | 'candle' | 'bier' | null
function walker(s, x, y, z, h, dir, R, { carry = null, fine = true, stone = 'rock', tint = [1.9, 2.1, 2.15] } = {}) {
  const w = h * (.17 + R() * .03), lean = h * (.05 + R() * .07) * dir, tall = 1 - R() * .06, X = v => x + lean * v * v, seg = fine ? 7 : 4;
  const rings = [[0, 1.25], [.3, 1.02], [.55, .92], [.7, 1.0], [.77, .7], [.83, .62], [.91, .6], [.97, .36], [1, .06]].filter((q, i) => fine || i % 2 === 0)
    .map(([v, r]) => [X(v) + (v > .8 ? dir * w * .18 : 0) * (1 - (v - .8) * 3), y + v * h * tall, z, w * r, w * r * .95]);
  const own = .82 + R() * .34, col = (px, py) => mul(tint, grey(own * lerp(.62, 1.12, clamp((py - y) / h))));
  s.add(loft(rings, seg, -1.75, 1.75, .1, 5), stone, { tint: col });
  if (!fine) return;
  // the hollow of the hood: a black almond, turned the way it walks
  const fx = X(.86) + dir * w * .44, fy = y + h * tall * .845, fz = z + w * (.6 - Math.abs(dir) * .12), a = dir * .5;
  const hole = blank(), pts = []; for (let k = 0; k < 6; k++) { const t = k / 6 * TAU; pts.push([fx + Math.sin(t) * w * .3 * Math.cos(a), fy + Math.cos(t) * w * .48, fz - Math.sin(t) * w * .3 * Math.sin(a) + .02]); }
  face(hole, pts.reverse()); s.add(hole, stone, dark(.12));
  if (carry === 'staff') s.add(tube([[x + dir * w * 1.15, y, z + w * .6, w * .07], [x + dir * w * 1.3 + lean * .5, y + h * 1.12, z + w * .5, w * .06]], 4, { cap: false }), stone, { tint: tint.map(v => v * .9) });
  if (carry === 'candle') { const cx = x + dir * w * 1.05 + lean * .4, cy = y + h * .62; s.add(put(box(w * .22, w * .6, w * .22), { at: [cx, cy - w * .5, z + w * .95] }), stone, { tint }); s.add(put(lathe([[0, 0], [w * .11, w * .12], [0, w * .5]], 4), { at: [cx, cy + w * .12, z + w * .95] }), 'bone', { tint: [1.6, .8, .3], glow: .8 }); (s.flames ||= []).push([cx, cy + w * .3, z + w * 1.2, h * 1.5]); }
}
// A row of them from x0 to x1 on a ledge at y before a wall at z. Four of them carry one of their own on a bier.
function procession(s, x0, x1, y, z, h, seed, dir = 1, curve = () => 0) {
  const R = rng(seed), gap = h * .4, n = Math.round((x1 - x0) / gap), bier = Math.round(n * (.3 + R() * .3));
  for (let i = 0; i < n; i++) {
    const x = lerp(x0, x1, (i + .5) / n) + (R() - .5) * gap * .3, k = i - bier, under = k >= 0 && k < 4; if (!under && R() < .06) continue;
    walker(s, x, y, z + curve(x), h * (under ? .84 : .92 + R() * .12), dir, R, { carry: under ? null : ['staff', null, 'candle', null, 'staff', 'candle', null][Math.floor(R() * 7)] });
  }
  const bx = lerp(x0, x1, (bier + 2) / n), by = y + h * .9, L = gap * 3.6, bz = z + curve(bx) + h * .1;
  s.add(put(box(L, h * .05, h * .24), { at: [bx, by, bz] }), 'rock', { tint: grey(1.1) });
  s.add(put(loft([[-.5, .02, 0, .02, .02], [-.42, .05, 0, .02, .02], [0, .1, 0, .02, .02]], 3), { at: [bx, by, bz] }), 'rock');
  const body = []; for (let k = 0; k <= 6; k++) { const u = k / 6; body.push([bx + (u - .5) * L * .92, by + h * (.07 + .035 * Math.sin(u * 9)), bz, h * [.05, .075, .07, .08, .1, .07, .02][k]]); }
  s.add(tube(body, 6), 'rock', { tint: [1.9, 2.1, 2.1] });
}
// A wall dressed flat for carving: from its outline [[x, y], ...] (anticlockwise), its face at z = 0, `deep` metres thick.
const panel = (outline, deep, fineness = 3.4) => split(put(faceOnly(extrude(outline, deep, { bevel: .14 })), { at: [0, 0, -deep / 2] }), fineness);
const faceOnly = m => ({ ...m, i: m.i.filter((_, k) => m.n[m.i[k - k % 3] * 3 + 2] > -.4) });
// The swallowed sun: a black disc in a ring of flames, r metres, looking toward +z.
function eclipse(s, x, y, z, r, seed, { layer = 'rock', rays = 18, glow = .55, tint = [1.9, 2.1, 2.1], half = 0 } = {}) {
  const R = rng(seed), at = { at: [x, y, z] }, ring = [], turn = Math.PI / 2, n = r > 3 ? 28 : 18;
  s.add(put(lathe([[r * .8, 0], [r * .74, r * .1], [r * .3, r * .15], [0, r * .16]], n), { rot: [turn, 0, 0], ...at }), layer, dark(.2));
  s.add(put(lathe([[r, 0], [r, r * .13], [r * .9, r * .17], [r * .8, r * .09], [r * .8, 0]], n, { hard: 20 }), { rot: [turn, 0, 0], ...at }), layer, { tint });
  s.add(put(lathe([[r * .815, r * .1], [r * .775, r * .1]], n), { rot: [turn, 0, 0], ...at }), 'bone', { tint: [1.8, .7, .22], glow });
  for (let k = 0; k < rays; k++) {
    const t = (k + R() * .4) / rays * TAU, l = r * (k & 1 ? .38 : .66) * (.8 + R() * .4), a = .11 * (k & 1 ? .8 : 1.1), m = blank(), P = (q, u, o) => [x + Math.sin(u) * q, y + Math.cos(u) * q, z + o], bend = (R() - .5) * .16;
    const b0 = P(r * .98, t - a, 0), b1 = P(r * .98, t + a, 0), top = P(r * .98, t, r * .11), tip = P(r + l, t + bend, .02); for (const q of [[b1, tip, top], [tip, b0, top]]) { const u = blank(); face(u, q); face(m, u.n[2] > 0 ? q : q.reverse()); }
    s.add(m, layer, { tint });
  }
}
// A tall veiled mourner standing free, h metres; its hood holds nothing at all.
function mournerField(h, R, { headless = true } = {}) {
  const k = h / 5, bow = .16 + R() * .14, q = v => v.map(a => a * k);
  const robe = S.blend(.35 * k, S.limb(q([0, .2, 0]), q([0, 2.6, .02]), .92 * k, .56 * k), S.ellipsoid(q([.86, .5, .56]), q([0, 3.35, .02])), S.limb(q([0, 3.6, .04]), q([0, 4.25, bow]), .42 * k, .4 * k), S.ellipsoid(q([.46, .62, .52]), q([0, 4.3, .06 + bow])));
  const arms = S.blend(.16 * k, S.limb(q([-.74, 3.3, .1]), q([-.2, 2.35, .72]), .27 * k, .24 * k), S.limb(q([.74, 3.3, .1]), q([.2, 2.35, .72]), .27 * k, .24 * k));
  const folds = (f) => (x, y, z) => { const d = f(x, y, z), a = Math.atan2(x, z); return d + Math.sin(a * 11 + noise(x, y * .4, z, 5) * 2) * .045 * k * clamp((3.4 * k - y) / k) + noise(x / k * 1.4, y / k * .8, z / k * 1.4, 9) * .05 * k; };
  const body = S.blend(.14 * k, folds(robe), arms);
  return S.carve(.05 * k, body, S.ellipsoid(q([.29, .47, .5]), q([0, 4.2, .42 + bow])), S.ellipsoid(q([.17, .2, .3]), q([0, 2.25, .95])));
}
const paleStone = (h, own = 1) => (x, y, z, nx, ny, nz) => { const n = fbm(x * .9, y * .5, z * .9, 41, 2); let t = mul([.72, .84, .86], grey(own * (1 + n * .5))); if (ny > .3) t = mix(t, [1.05, 1.15, 1], .5); return mul(t, grey(lerp(.6, 1.05, clamp(y / h * 1.6)))); };

/* ---------------------------------------------------------------- the great stones */
// The Blade: one long sheared side, columns falling away in steps on the other. Under its hanging columns a wall is dressed flat for carving.
function crownA(k) {
  const h = 96, s = new Shape(), f = form({
    left: [[0, -17], [10, -16.8], [34, -16], [35, -14.6], [52, -15], [70, -14.4], [84, -13.6], [96, -12.6]], right: [[0, 17], [18, 16.8], [48, 16.2], [50, 13.8], [66, 13], [68, 10], [80, 8.6], [82, 5.4], [91, 4], [92, .4], [96, -1]],
    front: [[0, 10], [40, 9], [70, 7], [96, 4]], back: [[0, -10], [40, -9], [96, -5]], seed: 3, rough: k > 1 ? 0 : 1.7
  });
  s.add(basalt({ w: 34, d: 20, h, cell: [2.6, 2.9, 6.2][k], seed: 31, form: f, clear: [{ x: [-14, 14], y: [2, 12.8], z: 4.6 }], ragged: [1.1, 1, .4][k], step: [6, 0, 0][k], joint: [2.4, 7], chips: [18, 0, 0][k],
    cuts: [{ n: [.36, .3, .88], at: [2, 70, 6.4], chip: .1 }, { n: [-.93, .2, .3], at: [-14.4, 62, 3], chip: .1 }],
    bend: (x, y, z) => { const t = y / h; return [x * (1 + .05 * (1 - t) ** 3) + Math.sin(t * 2.2) * 2.4 - 1.2, y, z * (1 + .08 * (1 - t) ** 3) + t * t * 1.6]; } }), 'rock', { tint: crownTint(h, 3) });
  return s;
}
// The Split Tooth: two horns and the black cleft between them; three niches at its foot.
function crownB(k) {
  const h = 78, s = new Shape(), rough = k > 1 ? 0 : 1.5;
  const l = form({ left: [[0, -14], [26, -13.6], [28, -12.2], [60, -11.4], [78, -9]], right: [[0, 6], [30, 5], [44, 1.6], [60, -1.4], [78, -4]], front: [[0, 9], [13, 8.6], [40, 7.4], [78, 3.4]], back: [[0, -9], [78, -4]], seed: 11, rough });
  const r = form({ left: [[0, -6], [28, -2], [40, 1.8], [64, 4]], right: [[0, 14], [20, 13.6], [22, 14.2], [40, 13.4], [42, 11.4], [64, 9.4]], front: [[0, 9], [30, 7.8], [64, 5]], back: [[0, -9], [64, -5]], seed: 12, rough });
  const f = (x, y, z) => Math.min(l(x, y, z), y < 64 ? r(x, y, z) : 9);
  s.add(basalt({ w: 28, d: 18, h, cell: [2.2, 2.4, 5.4][k], seed: 57, form: f, clear: [{ x: [-12.2, 12.2], y: [1.9, 14.4], z: 4.8 }], ragged: [1, .9, .4][k], step: [6, 0, 0][k], joint: [2, 6], chips: [18, 0, 0][k],
    cuts: [{ n: [.5, .5, .72], at: [9, 58, 5], chip: .14 }, { n: [-.3, .34, .9], at: [-8, 62, 5], chip: .12 }],
    bend: (x, y, z) => { const t = y / h; return [x * (1 + .06 * (1 - t) ** 3) + (x < 0 ? -1 : 1) * t * t * 1.4, y, z * (1 + .1 * (1 - t) ** 3) + Math.sin(t * 3) * 1.1]; } }), 'rock', { tint: crownTint(h, 11) });
  return s;
}
// The Cowl: the tallest. High up its columns hang like the edge of a hood over a hollow where a face should be.
function crownC(k) {
  const h = 112, s = new Shape(), f = form({
    left: [[0, -20], [16, -19], [40, -17.4], [62, -16.6], [70, -14], [78, -11], [98, -9.4], [106, -7], [112, -3.4]], right: [[0, 20], [22, 19], [48, 17.6], [58, 17], [68, 13.4], [80, 11], [96, 9.8], [105, 7.4], [112, 3.4]],
    front: [[0, 12], [14, 11.4], [16, 10], [50, 9.4], [70, 9.8], [84, 11.4], [104, 11.8], [112, 8]], back: [[0, -12], [60, -10.4], [112, -4]], seed: 21, rough: k > 1 ? .4 : 1.6, power: 3
  });
  const hollow = S.ellipsoid([6.6, 17, 11], [.4, 85, 12]);
  s.add(basalt({ w: 40, d: 24, h, cell: [2.8, 3.1, 6.6][k], seed: 83, form: (x, y, z) => Math.max(f(x, y, z), -hollow(x, y, z)), clear: [{ x: [-10.4, 10.4], y: [1.2, 20.5], z: 7.6 }], ragged: [1, 1, .3][k], step: [7, 0, 0][k], joint: [2.6, 7.5], chips: [18, 0, 0][k],
    cuts: [{ n: [-.86, .3, .42], at: [-15.4, 58, 6], chip: .1 }],
    bend: (x, y, z) => { const t = y / h; return [x * (1 + .08 * (1 - t) ** 3) + Math.sin(t * 3.4) * 1.3, y, z * (1 + .1 * (1 - t) ** 3) + t ** 3 * 3.4]; } }), 'rock', { tint: (x, y, z, nx, ny, nz) => { const t = crownTint(h, 21)(x, y, z, nx, ny, nz); return hollow(x - 1, y, z - 2) < .8 ? mul(t, grey(.3)) : t; } });
  return s;
}
// The Fan: broad and low, its columns swept over like wind-blown corn.
function crownD(k) {
  const h = 64, s = new Shape(), f = form({
    left: [[0, -15], [16, -14.4], [30, -13.6], [44, -12], [54, -8], [64, -4]], right: [[0, 15], [20, 15], [24, 15.4], [44, 14], [58, 13], [64, 11]],
    front: [[0, 11], [6, 10.6], [8, 9], [24, 8.6], [26, 9.6], [64, 5]], back: [[0, -11], [64, -6]], seed: 33, rough: k > 1 ? 0 : 1.7
  });
  s.add(basalt({ w: 30, d: 22, h, cell: [2.5, 2.8, 5.8][k], seed: 101, form: f, ragged: [1.3, 1.2, .4][k], step: [4.5, 0, 0][k], joint: [2, 6], chips: [18, 0, 0][k],
    cuts: [{ n: [-.5, .8, .32], at: [-2, 58, 0], chip: .5 }],
    bend: (x, y, z) => { const t = y / h, c = (x + 15) / 30; return [x * (1 + .05 * (1 - t) ** 3) + t * t * lerp(-1.5, 5, c) - 1.4, y - t * t * c * 3, z * (1 + .09 * (1 - t) ** 3) + t * t * 2]; } }), 'rock', { tint: crownTint(h, 33) });
  return s;
}
// What is carved on them stands in the same place as its stone (same origin), but is a part of its own: it is drawn only
// near by, and few stones carry any, so that finding one means something.
// crown_carving_a: a dressed wall and the procession along it, for crown_a. _b: three mourners in their niches, for crown_b.
// _c: the swallowed sun and those who kneel to it, for crown_c. _d: a fallen slab with far older marks, against crown_d.
const CARVED = {
  a(s) {
    s.add(panel([[-14.4, 2.2], [14.2, 2.4], [14.4, 9.4], [12.2, 12.4], [7, 13.4], [-2, 13], [-9, 13.6], [-14.2, 11]], 3), 'rock', { at: [0, 0, 8.3], tint: (x, y) => mul([1.06, 1.3, 1.44], grey(1 + fbm(x / 3, y / 3, 1, 8) * .5)) });
    procession(s, -13, 13, 3.1, 8.15, 3.5, 5, 1);
  },
  b(s) {
    const arch = (x, w, y0, y1) => { const p = [[x + w, y0], [x - w, y0]], q = j => { const t = j / 6 * Math.PI / 2; return [w * Math.cos(t) ** .8, y1 - w * 1.6 + Math.sin(t) * w * 1.6]; }; for (let j = 0; j <= 6; j++) p.push([x - q(j)[0], q(j)[1]]); for (let j = 5; j >= 0; j--) p.push([x + q(j)[0], q(j)[1]]); return p; };
    const wall = extrude([[-12.6, 1.8], [12.4, 2], [12.6, 11], [10.4, 14.6], [4, 15.8], [-3, 15.2], [-9, 15.4], [-12.8, 12.6]], 2.2, { holes: [[-8, 1.7, 3.2, 11.4], [0, 2, 3, 13], [8, 1.7, 3.2, 11]].map(a => arch(...a)), bevel: .1 });
    s.add(split(faceOnly(wall), 3.4), 'rock', { at: [0, 0, 6.9], tint: (x, y) => mul([1.16, 1.42, 1.56], grey(1 + fbm(x / 3, y / 3, 1, 8) * .5)) });
    const R = rng(9); for (const [x, y, t] of [[-8, 3, 7], [0, 3, 8.6], [8, 3, 6.8]]) s.add(thin(carve(mournerField(t, R), [-t * .24, 0, -t * .22], [t * .24, t * 1.02, t * .28], t / 44, 0), 620, .04), 'rock', { at: [x, y, 6.5], tint: (px, py) => mul([1.9, 2.1, 2.15], grey(lerp(.6, 1.1, clamp((py - 3) / 8)))) });
    // candles somebody still lights at their feet
    s.flames = []; for (const [x, n] of [[-8, 3], [0, 5], [8, 3]]) for (let i = 0; i < n; i++) { const q = x + (i - (n - 1) / 2) * .62, h = .35 + R() * .5, z = 8.5 + R() * .35; s.add(cylinder(.13, h, 5), 'bone', { at: [q, 3, z], tint: [1.5, 1.4, 1.1] }); s.add(lathe([[0, 0], [.09, .12], [0, .42]], 4), 'bone', { at: [q, 3 + h, z], tint: [1.6, .8, .3], glow: .8 }); if (i === n >> 1) s.flames.push([x, 4.4, 9.6, n > 3 ? 7 : 5.6]); }
  },
  c(s) {
    const pts = []; for (let j = 0; j <= 14; j++) { const t = -.35 + j / 14 * (Math.PI + .7); pts.push([Math.cos(t) * (8.6 + Math.sin(j * 2.3) * .5), 11.4 + Math.sin(t) * (8.2 + Math.cos(j * 3.1) * .5)]); } pts.push([-9.4, 2], [9.6, 1.8]);
    s.add(panel(pts, 4), 'rock', { at: [0, 0, 12.6], tint: (x, y) => mul([1.16, 1.42, 1.56], grey(1 + fbm(x / 3, y / 3, 1, 9) * .5)) });
    eclipse(s, 0, 13, 12.6, 3.7, 4); const R = rng(77); for (let i = 0; i < 9; i++) { const x = (i - 4) * 1.95 + (R() - .5) * .4; walker(s, x, 2.6, 12.5, 3 + Math.abs(i - 4) * .16, Math.sign(-x) * (Math.abs(i - 4) > .5 ? 1 : 0), R, { carry: i % 3 === 1 ? 'candle' : null }); }
  },
  d(s) {
    const lean = { at: [-6, -.6, 14.6], rot: [-.27, .1, .07] }, slab = panel([[-5, 0], [4.6, .3], [5.4, 9], [4.4, 17], [1.6, 21.4], [-2.4, 20.2], [-4.6, 15.6], [-5.6, 7]], 2.6, 3);
    s.add(slab, 'rock', { ...lean, tint: (x, y, z) => mul([1.4, 1.62, 1.68], grey(1 + fbm(x / 2.4, y / 4, z / 2, 8) * .5)) });
    for (const [x, y, r, n] of [[-.4, 14.4, 2.7, 4], [1.7, 7.6, 1.7, 3], [-2.6, 6.6, 1.2, 2]]) for (let i = 0; i < n; i++) { const q = r * (1 - i / n), ring = put(lathe([[q, 0], [q - .05, .14], [q - .24, .14], [q - .3, 0]], 20), { rot: [Math.PI / 2, 0, 0], at: [x, y, 0] }); s.add(put(ring, lean), 'rock', { tint: [1.95, 2.1, 2.1] }); }
  }
};
// (the shade is baked with the stone standing there)
function carving(which, stone) {
  const s = new Shape(); CARVED[which](s); const both = new Shape(); both.groups = new Map([...[...stone(0).groups].map(([l, g]) => ['stone behind ' + l, { ...g, c: g.c.slice() }]), ...s.groups]); shadeBig(both); lean(s, .8, (x, y, z) => [x / 420, 0, 1]);
  return firelight(s, s.flames || [], .3);
}
// Broken stone at the Crown's foot: lengths of column fallen every way, half buried. Three lobes, as wide at a man's
// height as parts.js says they are solid; round them only what one steps over.
const LOBES = [[0, -.6, 3.5, 6.4], [4.8, -.3, 2.5, 3.8], [-4.9, .1, 2.4, 3.4]];
function crownFoot(k) {
  const s = new Shape(), R = rng(17), stoneAt = (x, y, z, r, l, rot, shade) => {
    const sides = 5 + Math.floor(R() * 2), pts = []; for (let q = 0; q < sides; q++) { const t = (q + (R() - .5) * .4) / sides * TAU; pts.push([Math.cos(t) * r * (.85 + R() * .3), Math.sin(t) * r * (.85 + R() * .3)]); }
    const m = blank(), tx = (R() - .5) * .7, tz = (R() - .5) * .7, bx = (R() - .5) * .7, bz = (R() - .5) * .7, T = pts.map(p => [p[0], l / 2 + p[0] * tx + p[1] * tz, p[1]]), B = pts.map(p => [p[0], -l / 2 + p[0] * bx + p[1] * bz, p[1]]);
    face(m, T.slice().reverse()); face(m, B); for (let q = 0; q < sides; q++) { const a = (q + 1) % sides; face(m, [T[q], T[a], B[a], B[q]]); }
    s.add(m, 'rock', { at: [x, y, z], rot, tint: grey(shade) });
  };
  for (const [lx, lz, lr, lh] of LOBES) {
    // a ring of big pieces leaning inward, then a second and third course on them
    const rows = [[lr * .72, .5, [9, 7, 4][k]], [lr * .4, .5 + lh * .3, [6, 5, 3][k]], [lr * .12, .4 + lh * .56, [3, 2, 1][k]]];
    for (const [rr, y, n] of rows) for (let i = 0; i < Math.round(n * (lr / 3 + .15)); i++) { const t = (i + R() * .6) / (n * (lr / 3 + .15)) * TAU, r = lr * lerp(.24, .36, R()) * (k > 1 ? 1.35 : 1), up = rr > lr * .2 && R() < .45; stoneAt(lx + Math.sin(t) * rr, y + (up ? r * .5 : 0), lz + Math.cos(t) * rr, r, lr * lerp(.8, 1.5, R()), up ? [(R() - .5) * .7, t, (R() - .5) * .7] : [Math.PI / 2 - .35 + R() * .5, t + (R() - .5) * 1.4, (R() - .5) * .8], .8 + R() * .5); }
    stoneAt(lx, lh * .2, lz, lr * .82, lh * .6, [.22, R() * 6, .16], .7);
  }
  if (k < 2) for (let i = 0; i < [22, 10][k]; i++) { const t = R() * TAU, q = 1 + R() * .28, r = .18 + R() * .3; stoneAt(Math.sin(t) * 7.4 * q, r * .3, Math.cos(t) * 4.6 * q, r, r * (1.6 + R() * 2), [Math.PI / 2 + (R() - .5) * .5, R() * 6, (R() - .5) * .6], .8 + R() * .5); }
  const o = new Shape(), tint = crownTint(30, 6); for (const [layer, g] of s.groups) o.add({ p: g.p, n: g.n, uv: g.uv.map(v => v * 5), i: g.i, c: g.c }, layer, { tint: (x, y, z, nx, ny, nz) => mul(tint(x, y + 5.5, z, nx, ny, nz), y < .8 ? [.8, .76, .66] : [1.02, 1.02, 1]) });
  return lean(o.shade({ rays: 40, reach: 3.5, dark: .36 }), .9, (x) => [x / 60, 0, 1]);
}
const levels = fn => [0, 1, 2].map(k => lean(shadeBig(fn(k)), 1));

/* ---------------------------------------------------------------- the standing stones */
const stoneTint = (h, marks) => (x, y, z, nx, ny, nz) => {
  const n = fbm(x * 1.1, y * .8, z * 1.1, 51, 3), rain = noise(x * 2.4, y * .3, z * 2.4, 52); let t = mul([1.05, 1.28, 1.36], grey(1 + n * .42 + rain * .16));
  if (ny > .3) t = mix(t, [1.1, 1.5, .85], (ny - .3) * .9); if (n > .22) t = mix(t, [1.9, 2.05, 1.75], (n - .22) * 1.5);
  if (marks) t = mul(t, grey(marks(x, y, z))); return mix(t, [.62, .56, .42], (1 - smooth(0, 1.1, y + n * .6)) * .6);
};
// A groove along a spiral cut into the face toward +z.
const spiral = (cx, cy, r, turns, width, from = 0) => (x, y) => { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy); if (d > r + width) return 9; const p = r / turns, a = (Math.atan2(dy, dx) + from + TAU) % TAU / TAU, q = d / p - a; return Math.max(Math.abs(q - Math.round(q)) * p, d - r) - width / 2; };
function menhir(w, h, d, seed, { lean = [0, 0], hollow = null, cups = [], spirals = [], notch = null, count = 1700, cell = .052 } = {}) {
  const wide = along([[0, 1], [h * .3, 1.04], [h * .7, .88], [h * .93, .62], [h, .3]].map(q => q)), R = rng(seed), px = R() * 9;
  let f = (x, y, z) => { const k = wide(y), u = Math.abs(x - lean[0] * y / h) / (w / 2 * k), v = Math.abs(z - lean[1] * y / h) / (d / 2 * (.35 + .65 * k)), top = y - h + .25 + (x * .32 + z * .2) + noise(x * 2, 1, z * 2, seed) * .2; const side = ((u ** 3.2 + v ** 3.2) ** (1 / 3.2) - 1) * d / 2; return Math.max(side, top) + fbm(x * .8 + px, y * .55, z * .8, seed, 3) * .17 + Math.abs(noise(x * 1.7, y * 1.1 + px, z * 1.7, seed + 4)) * .06; };
  const front = (x, y) => z => 0, marks = (x, y, z) => { let g = 9; if (z > lean[1] * y / h) for (const q of spirals) g = Math.min(g, q(x, y)); return g; };
  const holes = [...cups.map(c => S.sphere(c[2], [c[0], c[1], d / 2 * wide(c[1]) + lean[1] * c[1] / h + c[2] * .35])), ...(hollow ? [hollow] : []), ...(notch ? [notch] : [])];
  const cut = (x, y, z) => { let v = f(x, y, z); for (const q of holes) { const e = -q(x, y, z), t = clamp(.5 - .5 * (e - v) / .05); v = lerp(e, v, t) + .05 * t * (1 - t); } const g = marks(x, y, z); return g < .05 ? v + clamp(-g / .05 + .4) * .055 : v; };
  const m = carve(cut, [-w * .8 + Math.min(0, lean[0]), 0, -d * .95 + Math.min(0, lean[1])], [w * .8 + Math.max(0, lean[0]), h + .3, d * .95 + Math.max(0, lean[1])], cell, count, { error: .008, floor: true });
  return new Shape().add(m, 'rock', { tint: stoneTint(h, (x, y, z) => marks(x, y, z) < .02 ? .45 : holes.some(q => q(x, y, z) < .06) ? .5 : 1) }).shade({ reach: 1.6, dark: .35 });
}
// A pocked block for what is built of several stones: the trilithon, the cairn.
function stoneBlock(w, h, d, seed, cell, count, power = 4, taper = 0, error = .012) {
  const m = Math.min(w, h, d) / 2, out = (v, half) => Math.max(0, 1 + (Math.abs(v) - half) / m);   // (alike along every side, or a long stone grows spurs at its ends)
  const f = (x, y, z) => { const q = 1 - taper * y / h, u = out(Math.abs(x + noise(1, y * .5, seed, 7) * .12 * w), w / 2 * q), v = out(y - h / 2, h / 2), t = out(z, d / 2 * q); return ((u ** power + v ** power + t ** power) ** (1 / power) - 1) * Math.min(w, h, d) / 2 + (fbm(x * .9 + seed, y * .7, z * .9, seed, 3) * .13 + Math.abs(noise(x * 1.5, y * .8 + seed, z * 1.5, 8)) * (power > 5 ? .12 : 0)) * Math.min(1.4, Math.min(w, h, d)); };
  const o = cell * 2; return carve(f, [-w * .66 - o, -h * .1 - o, -d * .66 - o], [w * .66 + o, h * 1.12 + o, d * .66 + o], cell, count, { error });
}
function trilithon() {
  const s = new Shape(), tint = stoneTint(5.8);
  s.add(stoneBlock(1.7, 5.05, 1.4, 3, .075, 900, 8, .16), 'rock', { at: [-1.9, -.2, 0], rot: [.02, .1, -.025], tint }); s.add(stoneBlock(1.62, 5, 1.45, 8, .075, 900, 8, .2), 'rock', { at: [1.9, -.2, .04], rot: [-.02, -.14, .03], tint });
  s.add(stoneBlock(5.5, 1.15, 1.5, 5, .08, 900, 8), 'rock', { at: [0, 4.66, 0], rot: [.02, .03, .014], tint });
  return s.shade({ reach: 2, dark: .35 });
}
function cairn() {
  const s = new Shape(), R = rng(61), tint = stoneTint(1.7); let y = 0;
  for (let ring = 0; ring < 6; ring++) { const r = .86 * (1 - ring / 6.4), n = Math.max(1, Math.round(r * 7.4)), h = .36 - ring * .02; for (let i = 0; i < n; i++) { const t = (i + R() * .5 + ring * .4) / n * TAU, w = (n > 1 ? TAU * r / n * 1.18 : .5); s.add(stoneBlock(w, h * (1 + R() * .3), .5 + R() * .12, 20 + ring * 9 + i, .13, 40, 4, 0, .05), 'rock', { at: [Math.sin(t) * r * .78, y - .03, Math.cos(t) * r * .78], rot: [(R() - .5) * .3, t, (R() - .5) * .3], tint }); } y += h * .8; }
  s.add(stoneBlock(.34, .5, .26, 77, .08, 60), 'rock', { at: [0, y - .06, 0], rot: [.1, .4, .16], tint });
  return s.shade({ reach: .9, dark: .3 });
}

/* ---------------------------------------------------------------- the gatehouse */
// A face of great rough blocks in the plane z = 0: w x h metres from (0, 0), courses about `course` high, each block with
// a bevelled front of its own, in or out by a thumb. skip(x0, x1, y0, y1): leaves blocks out.
function blocks(w, h, course, long, seed, { skip = () => false, deep = .16, bevel = .1, tilt = .03 } = {}) {
  const m = tinted(), R = rng(seed);
  for (let y = 0, row = 0; y < h - .05; row++) {
    const ch = Math.min(course * (.82 + R() * .4), h - y), y1 = h - y - ch < course * .4 ? h : y + ch; let x = 0;
    while (x < w - .05) {
      let x1 = Math.min(w, x + long * (.65 + R() * .8)); if (w - x1 < long * .4) x1 = w;
      if (!skip(x, x1, y, y1)) {
        const o = R() * deep, b = bevel, e = () => o + (R() - .5) * tilt * 2, g = .03, A = [[x + g, y + g], [x1 - g, y + g], [x1 - g, y1 - g], [x + g, y1 - g]].map(p => [p[0], p[1], -.12]), F = [[x + b, y + b], [x1 - b, y + b], [x1 - b, y1 - b], [x + b, y1 - b]].map(p => [p[0] + (R() - .5) * .08, p[1] + (R() - .5) * .08, e()]), k0 = m.p.length / 3, t = .8 + R() * .42;
        face(m, F); for (let q = 0; q < 4; q++) face(m, [A[q], A[(q + 1) % 4], F[(q + 1) % 4], F[q]]);
        for (let q = k0; q < m.p.length / 3; q++) m.c.push(t, t, t, 0);
      }
      x = x1;
    }
    y = y1;
  }
  return m;
}
// Half the outline of a pointed arch: jamb up to `spring`, then in to its point; [[x, y], ...] for half width a.
const pointed = (a, spring, rise, n = 7) => { const p = [[a, 0], [a, spring]]; for (let k = 1; k <= n; k++) { const t = k / n; p.push([a * (1 - t ** 1.9), spring + rise * (1 - (1 - t) ** 1.55)]); } return p; };
const bothSides = half => [...half, ...half.slice(0, -1).reverse().map(p => [-p[0], p[1]])];
// A ribbon between two equal lists of points.
function ribbon(a, b, flip = false) { const m = blank(); for (let k = 0; k + 1 < a.length; k++) face(m, flip ? [a[k], a[k + 1], b[k + 1], b[k]] : [a[k], b[k], b[k + 1], a[k + 1]]); return m; }
// Iron chain through points [x, y, z]: links of `size` metres, every second one turned.
function chain(s, pts, size, k = 0) {
  if (k) { s.add(tube(pts.map(p => [...p, size * .16]), 3, { cap: false }), 'iron', { tint: grey(.6) }); return; }
  const total = [0]; for (let i = 1; i < pts.length; i++) total.push(total[i - 1] + Math.hypot(...pts[i].map((v, j) => v - pts[i - 1][j]))); const L = total[total.length - 1], n = Math.max(2, Math.round(L / size / .72));
  const at = d => { let i = 1; while (i < total.length - 1 && total[i] < d) i++; const t = (d - total[i - 1]) / (total[i] - total[i - 1]); return pts[i].map((v, j) => lerp(pts[i - 1][j], v, t)); };
  for (let i = 0; i < n; i++) {
    const a = at((i + .5) / n * L), b = at(Math.min(L, (i + .6) / n * L)), d = b.map((v, j) => v - a[j]), yaw = Math.atan2(d[0], d[2]), pitch = -Math.atan2(d[1], Math.hypot(d[0], d[2])), loop = [];
    for (let q = 0; q <= 6; q++) { const t = q / 6 * TAU; loop.push([Math.sin(t) * size * .29, 0, Math.cos(t) * size * .5, size * .095]); }
    s.add(put(put(tube(loop, 3, { cap: false }), { rot: [0, 0, i & 1 ? Math.PI / 2 : 0] }), { rot: [pitch, yaw, 0], at: a }), 'iron', { tint: grey(.75) });
  }
}
const sag = (a, b, drop, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)]; });
const darkStone = (x, y, z, nx, ny, nz) => { const n = fbm(x / 3, y / 4, z / 3, 61, 3), run = noise(x * 1.3, y * .07, z * 1.3, 62); let t = mul([1.4, 1.68, 1.8], grey(1 + n * .4 + run * .22)); if (ny > .4) t = mix(t, [1.6, 1.95, 1.4], .55); if (run > .3) t = mix(t, [.75, .84, .82], (run - .3) * 1.4); return mix(t, [1.05, .95, .74], (1 - smooth(.5, 6, y + n * 3)) * .55); };
function gatehouse(k) {
  const box = (w, h, d, bevel = 0) => block(w, h, d, k ? 0 : bevel);         // (from farther off its edges need no light of their own)
  const s = new Shape(), R = rng(400), fine = k === 0, side = [-1, 1], T = { tint: darkStone }, EMBER = { tint: [1.8, .72, .22] };
  const put2 = (m, layer, o = {}) => s.add(m, layer, { ...T, ...o, ...(Array.isArray(o.tint) ? { tint: (...a) => mul(darkStone(...a), o.tint) } : {}) });   // (a tint of its own is laid over the stone's)
  /* ---- the two towers: a battered foot, a shaft, a corbelled head, and basalt left raw for a crown ---- */
  for (const e of side) {
    const X = v => e * v, mid = 10.1;
    put2(box(8.4, 34, 11.4, .3), 'rock', { at: [X(9.6), 0, -.5] });
    put2(warp(split(box(10.4, 5, 13.6, .3), 6), (x, y, z) => { const t = 1 - y / 5; return [x * (1 + t * .04), y, z * (1 + t * .05)]; }), 'rock', { at: [X(10.1), 0, -.2] });
    if (fine) { const slit = (x0, x1, y0, y1) => { const c = (x0 + x1) / 2, h = (y0 + y1) / 2; return y0 > 15.8 && y1 < 26.6 || Math.abs(c - 4.1) < 1.1 && (h > 7.6 && h < 14.4 || h > 26 && h < 29.6); }; put2(blocks(8.2, 25, 1.5, 2.6, 21 + e, { skip: slit }), 'rock', { at: [X(10.1) - 4.1, 5, 5.85] }); put2(blocks(9.6, 4.8, 1.7, 3, 41 + e, { deep: .22, bevel: .14 }), 'rock', { at: [X(10.1) - 4.8, 0, 6.85] }); }
    // slits, lit from within
    for (const [y, h] of [[12.2, 5.8], [31.2, 3.2]]) {
      const z = y > 20 ? 6.2 : 5.86; put2(box(1.9, h + 1.4, .5, .12), 'rock', { at: [X(mid), y - .5, z] });
      for (const [w, d, l, o] of [[.5, .1, 'bone', { ...EMBER, glow: .95 }]]) s.add(box(w, h, d), l, { at: [X(mid), y + .2, z + .24], ...o });
      for (const q of side) put2(box(.34, h + .5, .5, .08), 'rock', { at: [X(mid) + q * .46, y, z + .2], tint: grey(1.2) });
      s.add(put(extrude([[-.8, 0], [.8, 0], [0, 1.1]], .5), { at: [X(mid), y + h + .3, z + .22] }), 'rock', { tint: grey(1.15) });
    }
    // buttresses, stepping in as they rise
    for (const bx of [6.1, 14.1]) for (const [y0, y1, d, w] of [[0, 9.4, 2.6, 1.9], [9.4, 16.4, 1.8, 1.6], [26, 31, 1.1, 1.3]]) {
      put2(box(w, y1 - y0, d, .14), 'rock', { at: [X(bx), y0, 5.4 + d / 2 + (y0 > 20 ? .4 : 0)] });
      put2(put(extrude([[0, 0], [d + .2, 0], [0, 1.5]], w + .1), { rot: [0, -Math.PI / 2, 0], at: [X(bx), y1 - .02, 5.4 + (y0 > 20 ? .4 : 0)] }), 'rock', { tint: [1.05, 1.15, 1.05] });
    }
    // The head, on corbels: and round it, out of its flanks and over it, the raw columns it was cut from.
    put2(box(8.6, 1, 2.4, .2), 'rock', { at: [X(9.4), 29.6, 5.6] }); if (fine) for (let i = 0; i < 6; i++) put2(box(.8, 1.2, 1.1, .16), 'rock', { at: [X(9.4) - 3.75 + i * 1.5, 28.5, 6.3] });
    put2(box(6.6, 5.6, 2.4, .3), 'rock', { at: [X(9.4), 30.4, 5.2] });
    s.add(basalt({ w: 11.4, d: 14, h: 46, cell: [1.8, 2.1, 4.2][k], seed: 71 + e, step: 0, worn: 0, crown: false, joint: [1.6, 5], ragged: [1.2, 1, .3][k], footing: 60, cuts: [{ n: [e * -.62, .7, .36], at: [e * -2, 38.5, 3], chip: .16 }],
      form: (x, y, z) => { const u = x * e, tall = 33 + 10.5 * smooth(-3, 4.6, u) - 3 * clamp((z - 1) / 5) + noise(x * .5, 3, z * .5, 4) * 2.4, open = y > 17 && y < 27.6 ? z - 3.2 : u < 3.7 && z > (y < 29 ? 3.4 : 4.6) && y < 36 ? z - (y < 29 ? 3.4 : 4.6) : -1; return Math.max(u - 4.9, -u - 3.7, Math.abs(z + .5) - 6.1, y - tall, open); } }), 'rock', { at: [X(10), 0, 0], tint: (x, y, z, nx, ny, nz) => crownTint(60, 5)(x, y, z, nx, ny, nz) });
  }
  /* ---- the great arch: three orders stepping in, the wall over it, the lintel and what is carved there ---- */
  const orders = [5.7, 5, 4.3, 3.6], Z = [6.6, 5.3, 4, 2.7], n = fine ? 8 : k === 1 ? 5 : 3, arch = q => bothSides(pointed(orders[q], 8.6, orders[q] * 1.35 + .6, n));
  const front = arch(0), top = 18.2, outer = front.map(([x, y]) => [Math.abs(x) > 5.6 && y < 8.6 ? x : x, y]);
  const wall = [...outer.map(p => p), [-5.7, top], [5.7, top]].filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
  put2(split(extrude([[5.7, 8.6], [5.7, top], [-5.7, top], [-5.7, 8.6], ...outer.slice(2, -2).reverse().map(p => p)].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .02), 1), 4), 'rock', { at: [0, 0, 6.1] });
  for (let q = 0; q < 3; q++) {
    const a = arch(q), b = arch(q + 1), z = Z[q], z1 = Z[q + 1], own = i => grey(.86 + ((i * 7919) % 13) / 30);
    put2(ribbon(a.map(p => [p[0], p[1], z]), b.map(p => [p[0], p[1], z])), 'rock', { tint: (x, y, zz, nx, ny, nz) => mul(darkStone(x, y, zz, nx, ny, nz), own(Math.round(y * 2.2) + q * 3)) });
    put2(ribbon(b.map(p => [p[0], p[1], z]), b.map(p => [p[0], p[1], z1])), 'rock', { tint: (x, y, zz, nx, ny, nz) => mul(darkStone(x, y, zz, nx, ny, nz), grey(.8)) });
    if (k < 2) s.add(tube(b.map(p => [p[0] * .995, p[1], z + .02, .17]), fine ? 4 : 3, { cap: false }), 'stone', { tint: (x, y, zz) => mul([.5, .58, .6], grey(1 + noise(x * 2, y * 2, q) * .3)) });
  }
  const tym = arch(3).filter(p => p[1] >= 8.6); put2(extrude([[3.62, 8], ...tym, [-3.62, 8]], .8), 'rock', { at: [0, 0, 2.3], tint: grey(.62) });
  put2(box(7.6, 1.5, 1.5, .1), 'rock', { at: [0, 8, 2.35], tint: grey(1.1) });
  if (k < 2) eclipse(s, 0, 11.8, 2.72, 1.55, 8, { rays: fine ? 14 : 8, glow: .9 });
  if (fine) for (let i = 0; i < 11; i++) walker(s, (i - 5) * .64 + (R() - .5) * .1, 8.12, 3.08, 1.24, Math.sign(5 - i) * (i === 5 ? 0 : 1), R, { fine: false, stone: 'stone', tint: [.95, 1.08, 1.1] });
  // a steep gable over it, broken into by the gallery
  if (k < 2) for (const e of side) { const a = [e * 6.4, 9.6, 7.3], b = [e * .5, 18.6, 7.3], l = Math.hypot(b[0] - a[0], b[1] - a[1]); put2(put(box(.62, l, .9, .12), { rot: [0, 0, Math.atan2(a[0] - b[0], b[1] - a[1])], at: a }), 'rock', { tint: grey(1.2) }); if (fine) for (let i = 1; i < 7; i++) { const t = i / 7; s.add(put(lathe([[.26, 0], [.34, .22], [0, .8]], 4), { rot: [0, 0, e * -.5], at: [lerp(a[0], b[0], t) + e * .3, lerp(a[1], b[1], t) + .2, 7.35] }), 'rock', { tint: [1.2, 1.4, 1.4] }); } }
  /* ---- the passage: ribs, and room for the leaves to lie back ---- */
  for (const e of side) put2(box(1.9, 9, 9.4), 'rock', { at: [e * 5.05, 0, -2.4], tint: grey(.55) });
  put2(box(8.4, 9, 9.4), 'rock', { at: [0, 8.7, -2.4], tint: grey(.42) });
  if (k < 2) for (const z of [-3, -6.4]) { for (const e of side) put2(box(.62, 8.8, .8, .1), 'rock', { at: [e * 3.86, 0, z] }); put2(box(8, .7, .8, .1), 'rock', { at: [0, 8.1, z] }); }
  put2(box(11.5, 9.8, 8.6), 'rock', { at: [0, 17.4, -2.2] });
  /* ---- the gallery: eleven who wear hoods with nothing in them ---- */
  const G = 19.2; put2(box(29.4, .9, 3.4, .16), 'rock', { at: [0, G - .9, 6.6] }); put2(box(29, 1, 2.7, .16), 'rock', { at: [0, 25.4, 6.4] }); put2(box(28.6, 6.4, .5), 'rock', { at: [0, G, 5.3], tint: grey(.4) });
  if (fine) for (let i = 0; i < 19; i++) put2(box(.6, .8, .7), 'rock', { at: [(i - 9) * 1.55, G - 1.6, 7.3] });
  // a gablet over every bay; some have come down
  for (let i = 0; i < 11; i++) if (i !== 2 && i !== 8 && k < 2) { const x = (i - 5) * 2.56, t = 2.9 + (i % 3) * .25; put2(put(extrude([[-1.3, 0], [1.3, 0], [0, t]], .8), { at: [x, 26.2, 7.2] }), 'rock', { tint: grey(1.05) }); if (fine) s.add(lathe([[.16, 0], [.24, .3], [0, 1.1]], 4), 'rock', { at: [x, 26.1 + t, 7.2], tint: [1.2, 1.4, 1.4] }); }
  for (let i = 0; i <= 11; i++) { const x = (i - 5.5) * 2.56; if (k < 2) put2(cylinder(.2, 5.7, fine ? 6 : 4, { caps: false }), 'rock', { at: [x, G, 7.5], tint: grey(1.15) }); if (fine) { put2(box(.6, .4, .6), 'rock', { at: [x, G, 7.5] }); put2(box(.6, .4, .6), 'rock', { at: [x, G + 5.3, 7.5] }); } }
  if (fine) { const kinds = [1, 2, 3].map(q => thin(carve(mournerField(4.9, rng(q * 31)), [-1.3, 0, -1.2], [1.3, 5, 1.5], .11), 158, .25)); for (let i = 0; i < 11; i++) { const x = (i - 5) * 2.56, h = 1 + (R() - .5) * .08; if (i === 8) { s.add(put(warp(kinds[0], (x, y, z) => [x, Math.min(y, 2.3 + x * .5 + noise(x * 3, 1, z * 3) * .2), z]), { at: [x, G, 6.7] }), 'stone', { tint: paleStone(5) }); continue; } s.add(kinds[i % 3], 'stone', { at: [x, G, 6.7], rot: [0, (R() - .5) * .5, 0], scale: h, tint: (px, py, pz, nx, ny, nz) => paleStone(5, .8 + (i * 5 % 7) / 14)(px, py - G, pz, nx, ny, nz) }); } }
  else if (k === 1) for (let i = 0; i < 11; i++) s.add(lathe([[.75, 0], [.62, 3.2], [.3, 3.9], [.32, 4.4], [0, 4.9]], 5), 'stone', { at: [(i - 5) * 2.56, G, 6.7], tint: [.5, .58, .6] });
  /* ---- the hourglass: iron ribs, and sand that has not quite run out ---- */
  const hy = 26.4, H = 9.4, prof = [[2.3, .8], [2.55, 1.9], [2.2, 3.3], [.9, 4.4], [.3, 4.7], [.9, 5], [2.2, 6.1], [2.55, 7.5], [2.3, 8.6]];
  put2(box(8.8, 1, 5.4, .2), 'rock', { at: [0, hy - .8, 2.6] }); for (const y of [0, H - .8]) s.add(cylinder(3.1, .8, fine ? 12 : 6), 'iron', { at: [0, hy + y, 2.6], tint: grey(.6) });
  for (let i = 0; i < (k > 1 ? 4 : 8); i++) { const t = (i + .5) / (k > 1 ? 4 : 8) * TAU; s.add(tube(prof.map(p => [Math.sin(t) * p[0], hy + p[1], 2.6 + Math.cos(t) * p[0], .075]), 3, { cap: false }), 'iron', { tint: grey(.7) }); }
  for (const e of side) for (const z of [.4, 4.8]) s.add(cylinder(.26, H - 1, fine ? 6 : 4, { caps: false }), 'iron', { at: [e * 2.6, hy + .6, z], tint: grey(.55) });
  const sand = { tint: (x, y) => mul([1.7, .62, .18], grey(.7 + noise(x * 2, y * 2, 1) * .3)), glow: .85 };
  s.add(lathe([[2.3, .8], [2.1, 1.7], [.2, 3], [0, 3.1]], fine ? 12 : 5), 'bone', { at: [0, hy, 2.6], ...sand }); s.add(lathe([[0, 4.7], [.3, 4.9], [1.7, 5.9], [1.75, 6.1], [0, 5.7]], fine ? 12 : 5), 'bone', { at: [0, hy, 2.6], ...sand }); s.add(cylinder(.07, 1.8, 3, { caps: false }), 'bone', { at: [0, hy + 3, 2.6], ...sand });
  /* ---- chains and lantern cages ---- */
  for (const e of side) {
    if (k < 2) { chain(s, sag([e * 5.6, 33.4, 3.4], [e * 2.7, 34.6, 3.2], .8, 5), 1.15, k); chain(s, sag([e * 5.6, 28.2, 5], [e * 2.7, 27, 4.6], .5, 4), 1.15, k); chain(s, [[e * 8.1, 18.2, 8.4], [e * 8.1, 11.6, 8.4]], 1, k); }
    if (k < 2) { for (let i = 0; i < 6; i++) { const t = i / 6 * TAU, c = Math.sin(t), d = Math.cos(t); s.add(tube([[0, 2.3, 0, .05], [c * .55, 1.8, d * .55, .05], [c * .6, .5, d * .6, .05], [0, 0, 0, .05]].map(p => [p[0] + e * 8.1, p[1] + 9.3, p[2] + 8.4, p[3]]), 3, { cap: false }), 'iron', { tint: grey(.6) }); } s.add(lathe([[0, .5], [.34, .8], [.26, 1.5], [0, 1.8]], 6), 'bone', { at: [e * 8.1, 9.3, 8.4], ...EMBER, glow: 1 }); }
  }
  // two fires in iron baskets on the buttresses, either side of the way in
  if (k < 2) for (const e of side) {
    for (let i = 0; i < 5; i++) { const t = i / 5 * TAU, c = Math.sin(t), d = Math.cos(t); s.add(tube([[c * .16, 3, d * .16, .05], [c * .5, 3.4, d * .5, .05], [c * .62, 4.1, d * .62, .045]].map(p => [p[0] + e * 6.1, p[1], p[2] + 8.9, p[3]]), 3, { cap: false }), 'iron', { tint: grey(.7) }); }
    s.add(put(lathe([[.63, -.05], [.66, 0], [.63, .05]], 8), { at: [e * 6.1, 4.08, 8.9] }), 'iron', { tint: grey(.8) }); s.add(box(.16, .2, 1.4), 'iron', { at: [e * 6.1, 2.9, 8.4], tint: grey(.6) });
    for (const [x, z, h, w] of [[0, 0, 1.5, .3], [.2, .1, 1.05, .22], [-.18, .12, 1.15, .22], [.04, -.2, .9, .2]]) s.add(lathe([[w * .5, 0], [w, h * .22], [w * .45, h * .6], [0, h]], 5), 'bone', { at: [e * 6.1 + x, 3.5, 8.9 + z], tint: (px, y) => mix([2, .55, .1], [2, 1.2, .5], clamp((y - 3.5) / 1.2)), glow: 1 });
  }
  lean(s.shade({ rays: 40, reach: 9, dark: .42, bias: .04 }).shade({ rays: 24, reach: 1.6, dark: .6, ground: false }), .7, () => [0, 0, 1]);
  return firelight(s, [...side.flatMap(e => [[e * 8.1, 10.4, 8.9, 7.5], [e * 6.1, 4.3, 9.6, 9], [e * 10.1, 15, 7.4, 4]]), [0, 11.8, 4.6, 4.5], [0, 29.4, 5, 8]], .3);
}
// One leaf of the gate, 3.6 x 8 m, its hinge at x = 0. The second leaf is the first turned half round, so both its sides
// are carved: the front carries the half of the sun that still burns, the back the hooded dark that swallows it. Seen from
// the plain, front and back stand side by side and make one picture, which parts when the gate opens.
function gateDoor(k) {
  const s = new Shape(), W = 3.6, H = 8, R = rng(77), fine = k === 0, cy = 4.9, iron = (x, y, z) => mul([.9, .95, .95], grey(1 + noise(x * 2, y * .8, z * 2, 3) * .5)), stone = (x, y, z, nx, ny) => mul([.78, .92, .96], grey(1 + fbm(x, y * .7, z, 13) * .5 + (ny > .4 ? .4 : 0)));
  s.add(put(split(box(W - .04, H - .04, .26, .03), 1.6), { at: [W / 2, .02, 0] }), 'rock', { tint: (x, y, z) => mul([1.2, 1.5, 1.6], grey(.8 + fbm(x, y, z, 5) * .4)) });
  for (const f of [1, -1]) {
    // everything is drawn as on the front (z up toward the eye) and the back is the front turned about the leaf's middle
    const S2 = new Shape(), at = (x, y, z = 0) => [x, y, z + .13];
    // the frame, its straps and rivets
    for (const [x, y, w, h] of [[.16, 0, .32, H], [W - .1, 0, .2, H]]) S2.add(box(w, h, .1, .03), 'iron', { at: at(x, y, .05), tint: iron });
    for (const [y, h] of [[0, .4], [1.96, .24], [7.62, .38]]) S2.add(box(W, h, .1, .03), 'iron', { at: at(W / 2, y, .05), tint: iron });
    if (fine) for (const y of [.2, 2.08, 7.8]) for (let i = 0; i < 9; i++) S2.add(lathe([[.07, 0], [.05, .05], [0, .065]], 5), 'iron', { rot: [Math.PI / 2, 0, 0], at: at(.3 + i * .39, y, .1), tint: grey(1.1) });
    const edge = f > 0 ? W : 0, dir = f > 0 ? -1 : 1, sun = 1.75, arc = (r, z, a0 = 0, a1 = Math.PI, n = fine ? 14 : 7) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a0, a1, i / n); return at(edge + dir * Math.sin(t) * r, cy + Math.cos(t) * r, z); });
    const half = (r0, z0, r1, z1, layer, o) => S2.add(ribbon(arc(r0, z0), arc(r1, z1), dir < 0), layer, o);
    if (f > 0) {
      half(sun, .0, sun - .06, .22, 'stone', { tint: stone }); half(sun - .06, .22, sun - .34, .26, 'stone', { tint: [.9, 1, .98] }); half(sun - .34, .26, sun - .42, .1, 'stone', { tint: grey(.3) }); half(sun - .42, .1, .02, .24, 'stone', { tint: [.8, .84, .74] });
      half(sun - .4, .125, sun - .5, .135, 'bone', { tint: [1.8, .7, .2], glow: .9 });
      for (let i = 0; i < 9; i++) { const t = (i + .5) / 9 * Math.PI, l = i & 1 ? .8 : 1.55, a = .1, P = (r, u, z) => at(edge + dir * Math.sin(u) * r, cy + Math.cos(u) * r, z), wave = (i & 1 ? .05 : -.07); let L0 = P(sun + .04, t - a, 0), R0 = P(sun + .04, t + a, 0), M0 = P(sun + .04, t, .16);
        for (let q = 1; q <= 3; q++) { const r = sun + .04 + l * q / 3, w = a * (1 - q / 3) * sun / r, b = t + Math.sin(q * 2) * wave, L1 = P(r, b - w, 0), R1 = P(r, b + w, 0), M1 = P(r, b, .16 * (1 - q / 3) + .01); for (const tri of [[L0, M0, M1], [L0, M1, L1], [M0, R0, R1], [M0, R1, M1]]) { const m = blank(); if (Math.hypot(...tri[0].map((v, j) => v - tri[2][j])) < 1e-4 || Math.hypot(...tri[1].map((v, j) => v - tri[2][j])) < 1e-4) continue; face(m, tri); if (Number.isNaN(m.n[0]) || m.n.every(v => !v)) continue; S2.add(m.n[2] > 0 ? m : face(blank(), tri.slice().reverse()), 'stone', { tint: [.85, .94, .9] }); } [L0, R0, M0] = [L1, R1, M1]; } }
    } else {
      // the swallower: rings of a black hood closing over the disc, a row of teeth along the seam of light
      for (const [r, z, q, zz, t] of [[3.02, .0, 2.92, .2, .55], [2.92, .2, 2.6, .24, .8], [2.6, .24, 2.5, .08, .3], [2.5, .08, 2.42, .28, .5], [2.42, .28, 2.1, .32, .72], [2.1, .32, 1.98, .1, .25], [1.98, .1, 1.9, .34, .45], [1.9, .34, 1.62, .38, .66], [1.62, .38, 1.5, .02, .14], [1.5, .02, .02, .02, .1]]) half(r, z, q, zz, 'stone', { tint: (x, y, zq) => mul([.95, 1.12, 1.16], grey(t * (1 + noise(x * 3, y * 3, 2) * .3))) });
      half(1.56, .05, 1.5, .05, 'bone', { tint: [1.8, .7, .2], glow: .6 });
      if (fine) for (let i = 0; i < 9; i++) { const t = (i + .5) / 9 * Math.PI, l = .5 + (i & 1) * .22, P = (r, u, z) => at(edge + dir * Math.sin(u) * r, cy + Math.cos(u) * r, z), b = [P(1.66, t - .075, .36), P(1.66, t + .075, .36), P(1.6, t, .06)], tip = P(1.66 - l, t, .3); for (const q of [[b[0], b[1], tip], [b[1], b[2], tip], [b[2], b[0], tip]]) { const m = face(blank(), q); S2.add(m.n[2] >= -.05 ? m : face(blank(), q.slice().reverse()), 'bone', { tint: [.9, .92, .8] }); } }
    }
    // those who came to see it, arms raised, along the foot
    if (fine) for (let i = 0; i < 4; i++) { const x = .72 + i * .78, h = 1.24 + (R() - .5) * .16; walker(S2, x, .42, .12, h, -dir, R, { stone: 'stone', tint: [.92, 1.05, 1.08], carry: ['candle', 'staff', null, 'staff'][(i + (f > 0 ? 0 : 1)) % 4] }); }
    // a ring to pull it by
    if (fine) { const rx = f > 0 ? W - .52 : .52, ring = []; for (let q = 0; q <= 10; q++) { const t = q / 10 * TAU; ring.push([rx + Math.sin(t) * .24, 2.5 + Math.cos(t) * .24 - .1, .3 + Math.cos(t) * -.03, .035]); } S2.add(tube(ring, 4, { cap: false }), 'iron', { tint: grey(.9) }); S2.add(box(.2, .24, .14, .04), 'iron', { at: at(rx, 2.54, .07), tint: grey(.7) }); }
    s.join(S2, f > 0 ? {} : { rot: [0, Math.PI, 0], at: [W, 0, 0] });
  }
  if (fine) for (const y of [.7, 4, 7.2]) s.add(cylinder(.17, .7, 8), 'iron', { at: [0, y - .35, 0], tint: grey(.7) });
  return lean(s.shade({ rays: 40, reach: .8, dark: .42, ground: false }), .6, (x, y, z) => [0, 0, z || .01]);
}

const parts = {
  crown_a: () => levels(crownA), crown_b: () => levels(crownB), crown_c: () => levels(crownC), crown_d: () => levels(crownD),
  crown_carving_a: () => carving('a', crownA), crown_carving_b: () => carving('b', crownB), crown_carving_c: () => carving('c', crownC), crown_carving_d: () => carving('d', crownD),
  crown_foot: () => [0, 1, 2].map(crownFoot),
  menhir_a: () => menhir(1.7, 5.4, 1.1, 5, { lean: [.12, 0], spirals: [spiral(-.02, 3.5, .52, 3.5, .075), spiral(.22, 2.3, .34, 2.5, .07, 2)], cups: [[-.38, 1.5, .1], [-.1, 1.32, .12], [.24, 1.45, .09], [.42, 1.15, .1], [-.3, 1.05, .09]], count: 2100 }),
  menhir_b: () => menhir(1.4, 4.2, 1, 9, { lean: [-.16, .1], notch: S.ellipsoid([.5, .34, .6], [.75, 3.1, .1]), cups: [[-.25, 2.5, .13], [.1, 2.7, .11], [.2, 2.25, .14], [-.1, 2.05, .1], [-.36, 1.75, .11], [.28, 1.7, .1], [0, 1.45, .13]], count: 1500 }),
  menhir_c: () => menhir(2.2, 7, 1.4, 14, { lean: [.05, .28], hollow: S.ellipsoid([.44, .82, .62], [.03, 5.35, 1.0]), spirals: [spiral(.02, 3.1, .5, 3, .08)], cups: [[-.5, 2, .12], [.5, 2.1, .12], [-.3, 1.7, .1], [.3, 1.75, .1], [0, 1.6, .13]], count: 2400, cell: .062 }),
  trilithon, cairn,
  gatehouse: () => [0, 1, 2].map(gatehouse), gate_door: () => [0, 1].map(gateDoor)
};
await build(parts);
