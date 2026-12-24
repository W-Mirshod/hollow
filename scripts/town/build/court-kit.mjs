// The old courts' workshop: colours and small shapes that court.mjs, court-rooms.mjs and court-things.mjs share.
import { createRequire } from 'node:module';
import { Shape, face, extrude, lathe, tube, rng } from '../../plain/kit.mjs';
import { THREE, BVH } from '../../plain/tools.mjs';
import { Town, slat, pane } from '../house.mjs';
export const P = Town(); createRequire(import.meta.url)('../../../public/town/parts-court.js');
export const PI = Math.PI, blank = () => ({ p: [], n: [], uv: [], i: [] }), times = (a, k) => typeof k === 'number' ? [a[0] * k, a[1] * k, a[2] * k] : [a[0] * k[0], a[1] * k[1], a[2] * k[2]];
export const LIME = [.80, .77, .67], TAR = [.07, .07, .075], OAK = [.17, .125, .09], IRON = [.17, .175, .18], STONE = [.50, .47, .40], SOOT = [.03, .028, .026], PAPER = [.78, .74, .62], BRASS = [.62, .42, .14], WAX = [.8, .74, .56];
export const levels = fn => [0, 1, 2].map(q => { const s = new Shape(); fn(s, q); return s; });
// Takes away what no eye can reach: faces that lie on another face or look into a gap of a hand's breadth (the backs of boards
// nailed to a wall, the ends of beams, furniture against its wall), and undersides lower than a knee. A fifth of every house.
export function lean(s, { near = .17, knee = .8 } = {}) {
  const geo = new THREE.BufferGeometry(), p = [], idx = []; for (const g of s.groups.values()) { const b = p.length / 3; for (const v of g.p) p.push(v); for (const v of g.i) idx.push(v + b); } { const b = p.length / 3, r = 100; p.push(-r, -.01, -r, r, -.01, -r, r, -.01, r, -r, -.01, r); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(idx); const bvh = new BVH.MeshBVH(geo), ray = new THREE.Ray(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), o = new THREE.Vector3();
  const dirs = []; for (let k = 0; k < 18; k++) { const c = 1 - .62 * (k + .5) / 18, r = Math.sqrt(1 - c * c), f = k * 2.4; dirs.push([r * Math.cos(f), r * Math.sin(f), c]); } const spots = [[.34, .33, .33], [.9, .05, .05], [.05, .9, .05], [.05, .05, .9], [.48, .48, .04], [.04, .48, .48], [.48, .04, .48], [.7, .15, .15], [.15, .7, .15], [.15, .15, .7], [.72, .25, .03], [.25, .72, .03], [.03, .72, .25], [.03, .25, .72], [.72, .03, .25], [.25, .03, .72]];
  for (const g of s.groups.values()) { const i = []; for (let k = 0; k < g.i.length; k += 3) {
    const v = [g.i[k], g.i[k + 1], g.i[k + 2]]; [A, B, C].forEach((q, j) => q.set(g.p[v[j] * 3], g.p[v[j] * 3 + 1], g.p[v[j] * 3 + 2])); n.copy(B).sub(A).cross(t.copy(C).sub(A)).normalize(); if (n.y < -.9 && Math.max(A.y, B.y, C.y) < knee) continue; t.set(Math.abs(n.y) < .9 ? 0 : 1, Math.abs(n.y) < .9 ? 1 : 0, 0).cross(n).normalize(); u.copy(n).cross(t);
    if (spots.some(([a, b, c]) => { o.set(0, 0, 0).addScaledVector(A, a).addScaledVector(B, b).addScaledVector(C, c).addScaledVector(n, .002); return dirs.some(d => { ray.origin.copy(o); ray.direction.set(0, 0, 0).addScaledVector(t, d[0]).addScaledVector(u, d[1]).addScaledVector(n, d[2]).normalize(); return !bvh.raycastFirst(ray, THREE.DoubleSide, 0, near); }); })) i.push(...v);
  } g.i = i; }
  return s;
}
export const shaded = (l, o = {}) => l.map((s, i) => i === 2 ? s : lean(s).shade({ rays: i ? 14 : 26, reach: 1, dark: .4, ...o }));
// A box without its underside, from the middle of its foot.
export const crate = (w, h, d) => { const m = blank(), x = w / 2, z = d / 2; face(m, [[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]]); face(m, [[x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]]); face(m, [[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]]); face(m, [[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]]); face(m, [[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]]); return m; };
// Points in a flat outline, seen from +z; both: from behind as well.
export const flat = (pts, both = false) => { const m = blank(); face(m, pts.map(p => [p[0], p[1], p[2] || 0])); if (both) face(m, pts.slice().reverse().map(p => [p[0], p[1], p[2] || 0])); return m; };
export const ring = (r, n = 10, from = 0) => Array.from({ length: n }, (_, i) => { const a = from + i / n * PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
// A clock's face at z = 0, all of them stopped at five past four: r its radius.
export function dial(s, r, o, { q = 0, tint = [.86, .82, .68], glow = 0 } = {}) {
  s.join(new Shape().add(flat(ring(r, q ? 8 : 12)), 'paint', { tint, glow }), o); if (q >= 1) return; const t = new Shape(), ink = [.05, .045, .04];
  for (let i = 0; i < 12; i += q ? 3 : 1) { const a = i / 12 * PI * 2; t.add(flat([[-.012, 0], [.012, 0], [.012, .16], [-.012, .16]].map(([x, y]) => { const u = x * r * 3, v = (.98 - y * 1.1) * r; return [Math.cos(a) * v - Math.sin(a) * u, Math.sin(a) * v + Math.cos(a) * u, .003]; }).reverse()), 'paint', { tint: ink }); }
  for (const [a, l, w] of [[PI / 2 - 2.14, .5, .05], [PI / 2 - .52, .78, .036]]) t.add(flat([[-.12, -w], [l, -w * .4], [l, w * .4], [-.12, w]].map(([x, y]) => [(Math.cos(a) * x - Math.sin(a) * y) * r, (Math.sin(a) * x + Math.cos(a) * y) * r, .006])), 'paint', { tint: ink }); s.join(t, o);
}
// A candle burnt down to h, in what has run off it; flame: only its light.
export function candle(s, x, y, z, h = .12, q = 0) { if (q < 2) s.add(lathe([[.05, 0], [.022, .015], [.018, h * .8], [.016, h], [0, h]], q ? 4 : 6), 'paint', { at: [x, y, z], tint: WAX }); }
export function flame(s, x, y, z, k = 1) { s.add(lathe([[0, 0], [.012 * k, .014 * k], [.008 * k, .035 * k], [0, .062 * k]], 5), 'paint', { at: [x, y, z], tint: [1, .72, .3], glow: 1 }); }
export { slat, pane, extrude, lathe, tube, rng, Shape };
