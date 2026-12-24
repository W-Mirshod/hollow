// The Folded Town: the workshop for whatever has wheels. A car is not a box: it is a ring of sections (its flanks, nose
// and tail in one sweep, cut open over the wheels), two decks laid across that ring (bonnet, boot), and a glasshouse that
// leans in on all four sides. All of it comes from a handful of curves in metres, so that a saloon, a van and a lorry's cab
// are the same few functions with other numbers. Shapes of the cars themselves: build/cars.mjs.
//
//   vehicle(spec, q, state) -> Shape        q: level of detail 0, 1, 2; spec and state: see SALOON and STATE below
//   wheel(s, at, opts, q), ribbon, ringOf, chrome, painted, orient, join2: pieces for whoever builds one by hand
//
// x to the car's left (+x) and right (-x, where the wheel is), y up, its nose toward +z, the ground at 0.
import { THREE } from '../plain/tools.mjs';
import { Shape, box, put, lathe, normals, rng, clamp, lerp, smooth, fbm, tube, boxUV } from '../plain/kit.mjs';

const mesh = () => ({ p: [], n: [], uv: [], i: [] }), V3 = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const mul = (a, k) => Array.isArray(k) ? a.map((v, i) => v * k[i]) : a.map(v => v * k);
// A soft curve through [[t, value], ...], t falling or rising; flat beyond its ends.
export function curve(T) { const t = T.slice().sort((a, b) => a[0] - b[0]); return z => { if (z <= t[0][0]) return t[0][1]; for (let k = 1; k < t.length; k++) if (z <= t[k][0]) { const u = (z - t[k - 1][0]) / (t[k][0] - t[k - 1][0]), m = (a, b) => (t[b][1] - t[a][1]) / (t[b][0] - t[a][0]) * (t[k][0] - t[k - 1][0]), d0 = k > 1 ? m(k - 2, k) : m(k - 1, k), d1 = k + 1 < t.length ? m(k - 1, k + 1) : m(k - 1, k), a = t[k - 1][1], b = t[k][1]; return a + d0 * u + (3 * (b - a) - 2 * d0 - d1) * u * u + (2 * (a - b) + d0 + d1) * u * u * u; } return t[t.length - 1][1]; }; }
export function join2(...list) { const o = mesh(); for (const m of list) { const b = o.p.length / 3; for (const v of m.p) o.p.push(v); for (const v of m.n) o.n.push(v); for (const v of m.uv) o.uv.push(v); for (const v of m.i) o.i.push(v + b); } return o; }
export const mirror = m => put(m, { scale: [-1, 1, 1] });
export const back = m => { const o = { ...m, n: m.n.map(v => -v), i: m.i.slice() }; for (let k = 0; k < o.i.length; k += 3) [o.i[k + 1], o.i[k + 2]] = [o.i[k + 2], o.i[k + 1]]; return o; };
export const both = m => join2(m, back(m));
// Turns every triangle to the side its corners' normals look to, and drops those without a face.
export function orient(m) { const i = []; for (let k = 0; k < m.i.length; k += 3) { const [a, b, c] = [m.i[k], m.i[k + 1], m.i[k + 2]], P = v => m.p.slice(v * 3, v * 3 + 3), n = cross(sub(P(b), P(a)), sub(P(c), P(a))); if (Math.hypot(...n) < 1e-7) continue; const s = [0, 1, 2].map(j => m.n[a * 3 + j] + m.n[b * 3 + j] + m.n[c * 3 + j]); dot(n, s) < 0 ? i.push(a, c, b) : i.push(a, b, c); } m.i = i; return m; }
// A net of points, rows of equal length: rows[j][i] = [x, y, z]; its front where (along a row) x (to the next row) points.
export function net(rows, { skip = null, hard = 38, flip = false } = {}) {
  const m = mesh(), w = rows[0].length; let vs = 0;
  rows.forEach((r, j) => { let us = 0; r.forEach((p, i) => { if (i) us += Math.hypot(...sub(p, r[i - 1])); m.p.push(...p); m.n.push(0, 0, 0); m.uv.push(us, j ? m.uv[((j - 1) * w + i) * 2 + 1] + Math.hypot(...sub(p, rows[j - 1][i])) : 0); }); });
  const area = (a, b, c) => Math.hypot(...cross(sub(m.p.slice(b * 3, b * 3 + 3), m.p.slice(a * 3, a * 3 + 3)), sub(m.p.slice(c * 3, c * 3 + 3), m.p.slice(a * 3, a * 3 + 3)))) > 1e-7, tri = (a, b, c) => { if (area(a, b, c)) flip ? m.i.push(a, c, b) : m.i.push(a, b, c); };
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < w; i++) { if (skip && skip(i, j)) continue; const a = j * w + i, b = a + 1, c = a + w, d = c + 1; tri(a, b, c); tri(b, d, c); }
  return hard ? normals(m, hard) : m;
}

/* ---------------------------------------------------------------- what they are painted with */
// Chrome has no light of its own at night: what one sees in it is the sky above, the dark street, the wet road.
export const chrome = (k = 1) => (x, y, z, nx, ny, nz) => { const v = (ny > .35 ? .46 : ny > -.1 ? lerp(.13, .36, clamp((ny + .1) / .45)) : .08) * k; return [v * .97, v, v * 1.06]; };
export const DARK = [.035, .036, .04], RUBBER = [.11, .11, .115], TYRE = [.15, .15, .155];
// Years of rain on it: the sills brown with the road, rust over the arches, dust and leaf mould on what lies flat.
export function painted(c, { seed = 1, sill = .2, rust = .4, arches = [], grime = 1, two = null } = {}) {
  return (x, y, z, nx, ny) => {
    const base = two && y < two.y ? two.tint : c, n = fbm(x * 1.7, y * 1.9, z * 1.4, seed, 3), low = 1 - smooth(sill, sill + .34, y + n * .16); let r = smooth(.24, .5, fbm(x * 2.3 + 9, y * 3.1, z * 2.6, seed + 3, 2) + low * .3);
    for (const [az, ay, R] of arches) { const d = Math.hypot(z - az, y - ay) - R; if (d < .14) r = Math.max(r, (1 - smooth(0, .14, d)) * smooth(-.3, .5, n + .1)); }
    r *= rust; let o = mul(base, 1 + n * .22 - .1 * Math.max(0, ny)); o = V3(o, [.1, .085, .066], low * .62 * grime); return V3(o, [.2, .085, .04], clamp(r) * .85);
  };
}
export const misted = (seed = 1) => (x, y, z) => { const n = fbm(x * 2.2, y * 2.6, z * 2.2, seed, 2) * .5 + .5, k = .7 + n * 1.1; return [k * .92, k, k * 1.05]; };

// The paint of the houses' doors is laid on with a brush and flakes in patches. On a car: finer (rain has drawn it down in
// thin lines, it blisters in spots), and CLEAN, one sound spot of it, for chrome, lamps and plates.
export const coat = (m, k = 2.1) => { m = boxUV(m); for (let v = 0; v < m.uv.length; v += 2) { m.uv[v] *= k * 2.2; m.uv[v + 1] *= k; } return m; };
export const strip = m => { const o = { ...m, uv: m.uv.slice() }; for (let v = 0; v < o.uv.length; v += 2) { o.uv[v] *= 4.6; o.uv[v + 1] *= 2.1; } return o; };
export const clean = m => { const o = { ...m, uv: new Array(m.p.length / 3 * 2) }; for (let v = 0; v < o.uv.length; v += 2) { o.uv[v] = .879 * 1.6; o.uv[v + 1] = .215 * 1.6; } return o; };

/* ---------------------------------------------------------------- pieces */
// A line drawn on a surface: points with the way the surface looks there; lift: metres it stands off.
export function ribbon(pts, nrm, width, lift = .004) {
  const m = mesh(); let run = 0;
  pts.forEach((p, k) => { const d = unit(sub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)])), n = unit(nrm[k]), s = unit(cross(n, d)); if (k) run += Math.hypot(...sub(p, pts[k - 1])); for (const e of [-1, 1]) { m.p.push(...p.map((v, j) => v + s[j] * e * width / 2 + n[j] * lift)); m.n.push(...n); m.uv.push(e * width / 2, run); } if (k) { const a = k * 2 - 2; m.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  return orient(m);
}
// A bar swept along points on the body: section [[out, up], ...] from its upper edge to its lower one.
export function sweep(pts, nrm, section, hard = 50) { const m = net(section.map(([o, u]) => pts.map((p, k) => [p[0] + nrm[k][0] * o, p[1] + u, p[2] + nrm[k][2] * o])), { hard }); let k = 0; const far = pts.map(p => p); for (let v = 0; v < m.p.length; v += 3) { let b = 0, d = 1e9; far.forEach((p, i) => { const e = (p[0] - m.p[v]) ** 2 + (p[2] - m.p[v + 2]) ** 2; if (e < d) { d = e; b = i; } }); k += m.n[v] * nrm[b][0] + m.n[v + 2] * nrm[b][2]; } return k < 0 ? back(m) : m; }

// One wheel, its outer face toward side * x. sag: metres the hub has sunk (a tyre without air).
export function wheel(s, [x, y, z], { r = .295, w = .165, side = 1, rim = .62, cap = 'dome', sag = 0, tint = [.42, .43, .44], turn = 0, tyre = true, bare = false, twin = false } = {}, q = 0) {
  const seg = q ? 8 : 12, k = r * rim, h = w / 2, at = [x, y - sag, z], rot = [0, turn, -side * Math.PI / 2];
  const flat = m => { m = put(m, { rot, at }); for (let v = 0; v < m.p.length; v += 3) { const low = .012 + sag * .1; if (m.p[v + 1] < low + sag * .8) { const over = low + sag * .8 - m.p[v + 1]; m.p[v] += Math.sign(m.p[v] - x) * over * .5; if (m.p[v + 1] < .004) m.p[v + 1] = .004; } } return m; };
  if (q === 2) { const a = r * .92, m = mesh(); for (let i = 0; i < 6; i++) { const t = (i + .5) / 6 * Math.PI * 2; m.p.push(at[0] + side * h, Math.max(.01, at[1] + Math.cos(t) * a), at[2] + Math.sin(t) * a); m.n.push(side, 0, 0); m.uv.push(Math.cos(t) * a, Math.sin(t) * a); } for (let i = 1; i < 5; i++) m.i.push(0, i, i + 1); s.add(orient(m), 'cloth', { tint: [.2, .2, .21] }); return; }
  if (tyre) s.add(flat(lathe(q ? [[r, -h], [r, h * .7], [k, h]] : [[r, -h], [r, h * .6], [r * .93, h], [k, h * .92]], seg, { hard: 48 })), 'cloth', { tint: TYRE });
  const R = q ? [[k, h * .9], [0, h * .55]] : cap === 'dome' ? [[k, h * .9], [k * .74, h * .38], [k * .54, h * .86], [0, h * 1.1]] : [[k, h * .86], [k * .82, h * .05], [k * .5, -h * .05], [k * .42, h * .3], [0, h * .36]];
  s.add((bare ? m => m : clean)(put(lathe(R, seg, { hard: 42 }), { rot, at })), bare ? 'iron' : 'paint', { tint: bare ? [.5, .42, .36] : (px, py, pz, nx, ny) => { const d = Math.hypot(py - at[1], pz - at[2]) / k; return d < .6 && cap === 'dome' ? chrome(1.1)(px, py, pz, nx, ny + .25 * (1 - d)) : mul(tint, .55 + .35 * clamp((py - at[1]) / k * .5 + .5) + (ny > .3 ? .2 : 0)); } });
}

/* ---------------------------------------------------------------- the ring */
// Half its outline seen from above, from the middle of the nose round +x to the middle of the tail. Every station: where it
// stands, the way it looks (nx, nz), how low its skin comes down there (over a wheel: the arch), and who it belongs to.
export function ringOf(S, q) {
  const out = [], add = (x, z, nx, nz, zone, bot) => out.push({ x, z, nx, nz, zone, bot: bot ?? S.sill(z), top: S.belt(z) }), H = S.half;
  const end = (E, sgn) => { const r = E.r, z1 = E.z - sgn * r, w = H(z1), c = w - r, bow = x => E.z - sgn * E.bow * (x / c) ** 2, l = [], n = q === 0 ? E.n ?? 2 : 1; for (let i = 0; i <= n; i++) { const x = c * (i / n), nx = i ? 2 * E.bow * x / c / c : 0, d = Math.hypot(nx, 1); l.push([x, bow(x), nx / d, sgn / d, 'end', E.low]); } const cz = bow(c) - sgn * r, m = q === 0 ? E.round ?? 3 : q === 1 ? 2 : 1; for (let i = 1; i <= m; i++) { const a = i / m * Math.PI / 2; l.push([c + r * Math.sin(a), cz + sgn * r * Math.cos(a), Math.sin(a), sgn * Math.cos(a), i === m ? 'side' : 'end', i === m ? undefined : lerp(E.low, S.sill(cz), i / m)]); } return l; };
  const f = end(S.front, 1), b = end(S.rear, -1).reverse(), z0 = f[f.length - 1][1], z1 = b[0][1]; for (const v of f) add(...v);
  const side = []; for (const z of S.at || []) if (z < z0 - .03 && z > z1 + .03) side.push([z, null]);
  if (q < 2) for (const A of S.arches) { const n = q ? 3 : 6, h = A.R; side.push([A.z + h, null, 1], [A.z - h, null, 1]); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI, y = A.y + Math.sin(a) * (A.tall ?? h); side.push([A.z + Math.cos(a) * h, Math.max(S.sill(A.z), y), i === 0 ? 1.5 : i === n ? .5 : 1]); } for (let i = side.length - 1; i >= 0; i--) if (side[i][1] === null && !side[i][2] && Math.abs(side[i][0] - A.z) < h - .001) side.splice(i, 1); }
  // (over an arch's ends two stations share a z: the skin first, then the arch, whichever way one comes)
  side.sort((p, r) => r[0] - p[0] || 0);
  for (const A of S.arches) for (const e of [1, -1]) { const at = side.filter(v => Math.abs(v[0] - (A.z + e * A.R)) < 1e-6); if (at.length < 2) continue; const k = side.indexOf(at[0]); at.sort((p, r) => e > 0 ? (p[1] === null ? 0 : 1) - (r[1] === null ? 0 : 1) : (p[1] === null ? 1 : 0) - (r[1] === null ? 1 : 0)); side.splice(k, at.length, ...at); }
  for (const [z, bot] of side) { const s = (H(z + .02) - H(z - .02)) / .04, d = Math.hypot(1, s); add(H(z), z, 1 / d, -s / d, bot === null ? 'side' : 'arch', bot ?? undefined); }
  for (const v of b) add(...v); return out;
}
// How far the skin stands in from the ring at height y: tucked under at the sill, fullest under the waist, turned over above.
const flank = [[0, .055], [.18, .022], [.5, 0], [.7, .004], [.74, .014], [.94, .03], [1, .06]], nose = [[0, .04], [.2, .01], [.5, 0], [.9, .012], [1, .04]];
const along = (T, t) => { for (let k = 1; k < T.length; k++) if (t <= T[k][0]) return lerp(T[k - 1][1], T[k][1], (t - T[k - 1][0]) / (T[k][0] - T[k - 1][0])); return T[T.length - 1][1]; };
export function inset(S, st, y) { const t = clamp((y - S.low) / (st.top - S.low)), w = st.nx * st.nx, e = st.nz > 0 ? S.nose || nose : S.tail || nose; return along(S.flank || flank, t) * w + along(e, t) * (1 - w); }
export const skinAt = (S, st, y, off = 0) => { const k = off - inset(S, st, y); return [st.x + st.nx * k, y, st.z + st.nz * k]; };
// Stands anywhere on the flank: z along, y up.
export const flankAt = (S, z, y, off = 0) => { const st = { x: S.half(z), z, nx: 1, nz: 0, top: S.belt(z) }; return skinAt(S, st, y, off); };

/* ---------------------------------------------------------------- the glasshouse */
// Four leaning sides, each a function (u, v) -> point: u along it 0..1, v from the waist to the roof's edge.
export function house(S) {
  const G = S.glass, xb = z => S.half(z) - (G.in ?? .075), xt = z => G.top(z), yt = z => G.cant(z), yb = z => S.belt(z) - .012;
  // (square: from there back the glasshouse stands upright, as on a van)
  const k = G.square, kz = k ? lerp(G.a[0], G.c[0], k) : 0, topZ = u => !k ? lerp(G.a[1], G.c[1], u) : u < k ? lerp(G.a[1], kz, u / k) : lerp(kz, G.c[1], (u - k) / (1 - k));
  const side = (u, v) => { const zb = lerp(G.a[0], G.c[0], u), zt = topZ(u), z = lerp(zb, zt, v); return [lerp(xb(zb), xt(zt), v) + Math.sin(Math.PI * v) * (G.bulge ?? .018), lerp(yb(zb), yt(zt), v), z]; };
  const end = (z, bow, sgn) => (u, v) => { const i = u * 2 - 1, w = 1 - i * i, zz = lerp(z[0], z[1], v); return [lerp(xb(z[0]), xt(z[1]), v) * i, lerp(yb(z[0]), yt(z[1]), v) + w * lerp(G.dip ?? .02, G.crown * roofEdge, v), zz + sgn * w * lerp(bow[0], bow[1], v)]; };
  const roofEdge = 1, roof = (u, w) => { const i = u * 2 - 1, z = lerp(G.a[1], G.c[1], w), c = 1 - i * i, e = lerp(G.bowA[1], -G.bowC[1], w), f = 1 - Math.abs(i) ** 2.5; return [xt(z) * i, yt(z) + G.crown * lerp(c, f, Math.sin(Math.PI * w)), z + c * e]; };
  return { side, front: end(G.a, G.bowA, 1), rear: end(G.c, G.bowC, -1), roof };
}
const nat = (F, u, v, out) => { const e = .004, a = F(u + e, v), b = F(u - e, v), c = F(u, v + e), d = F(u, v - e), n = unit(cross(sub(a, b), sub(c, d))); return dot(n, out) < 0 ? n.map(v => -v) : n; };
// A window in such a side: columns [u, lower v, upper v] with its corners rounded; cut: how far its upper corners lean in.
function columns({ u0, u1, v0 = .1, v1 = .9, r = [.03, .14], n = 1, lean0 = 0, lean1 = 0 }, q) {
  const c = [], [ru, rv] = r; if (q) { for (let i = 0; i <= (n > 2 ? 3 : 1); i++) { const u = lerp(u0, u1, i / (n > 2 ? 3 : 1)); c.push([u, v0, v1]); } } else { c.push([u0, v0 + rv, v1 - rv], [u0 + ru * .3, v0 + rv * .3, v1 - rv * .3]); for (let i = 0; i <= n; i++) c.push([lerp(u0 + ru, u1 - ru, i / n), v0, v1]); c.push([u1 - ru * .3, v0 + rv * .3, v1 - rv * .3], [u1, v0 + rv, v1 - rv]); }
  const g = (u, v) => { const k = (u - u0) / (u1 - u0); return [u + lerp(lean0, lean1, k) * (v - v0) / (v1 - v0), v]; }; return c.map(([u, a, b]) => [g(u, a), g(u, b)]);
}
// One side of the glasshouse: skin with its windows cut out, glass set back in them, a bright frame round each.
// flat: u and v are metres already, so the paint is laid on by them. outline: its border in (u, v), anticlockwise seen from outside or not; size: metres of u and v, for the triangles' shape.
export function glazed(s, F, { outline, wins, out, size, paint, glass, trim, layer = 'paint', deep = .014, open = false, flat = false, place = m => m }, q) {
  const pt = (u, v, off) => { const n = nat(F, u, v, out(u, v)), p = F(u, v); return [p.map((c, j) => c + n[j] * off), n]; }, put1 = (m, [p, n], uv) => { m.p.push(...p); m.n.push(...n); m.uv.push(uv[0] * size[0], uv[1] * size[1]); return m.p.length / 3 - 1; };
  const cols = wins.map(w => columns(w, q)), loops = cols.map(c => [...c.map(k => k[0]), ...c.slice().reverse().map(k => k[1])]);
  if (q === 2 && outline) { const m = mesh(), o = outline.length > 4 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : outline; for (const p of o) put1(m, pt(p[0], p[1], 0), p); m.i.push(0, 1, 2, 0, 2, 3); s.add(place(orient(m)), layer, { tint: paint }); }
  else if (outline) { const m = mesh(), sc = p => new THREE.Vector2(p[0] * size[0], p[1] * size[1]), O = outline.map(sc), H = loops.map(l => l.map(sc)); if (THREE.ShapeUtils.isClockWise(O)) { O.reverse(); outline = outline.slice().reverse(); } const L = loops.map((l, k) => { if (!THREE.ShapeUtils.isClockWise(H[k])) { H[k].reverse(); return l.slice().reverse(); } return l; });
    const all = [outline, ...L].flat(); for (const p of all) put1(m, pt(p[0], p[1], 0), p); for (const f of THREE.ShapeUtils.triangulateShape(O, H)) m.i.push(...f); s.add((flat ? strip : layer === 'paint' ? coat : boxUV)(place(orient(m))), layer, { tint: paint }); }
  cols.forEach((c, k) => {
    const set = q === 2 ? -.006 : q ? 0 : deep; if (!open && !wins[k].gone) { const m = mesh(), rows = wins[k].rows && !q ? wins[k].rows : 1; for (const [a, b] of c) for (let j = 0; j <= rows; j++) { const p = V3(a, b, j / rows); put1(m, pt(p[0], p[1], -set), p); } for (let i = 0; i + 1 < c.length; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; m.i.push(a, b, a + 1, b, b + 1, a + 1); } s.add(place(orient(m)), 'glass', { tint: glass }); }
    if (q) return; const l = loops[k], m = mesh(), mid = l.reduce((a, p) => [a[0] + p[0] / l.length, a[1] + p[1] / l.length], [0, 0]), w = wins[k].frame ?? .016;
    l.forEach(p => { const d = [(p[0] - mid[0]) * size[0], (p[1] - mid[1]) * size[1]], e = Math.hypot(...d) || 1, o = [p[0] + d[0] / e * w / size[0], p[1] + d[1] / e * w / size[1]]; put1(m, pt(o[0], o[1], .005), o); put1(m, pt(p[0], p[1], -deep), p); });
    for (let i = 0; i < l.length; i++) { const a = i * 2, b = (i + 1) % l.length * 2; m.i.push(a, b, a + 1, b, b + 1, a + 1); } const keep = m.n.slice(); orient(m); m.n = keep; s.add(clean(place(m)), 'paint', { tint: trim });
  });
}

/* ---------------------------------------------------------------- a whole one */
// What befell it: flat: wheels without air (0 front left, 1 front right, 2 rear left, 3 rear right), door: the driver's
// stands open (radians), boot, bonnet (radians), leaves: how many lie on it, seed.
export const STATE = { flat: [], door: 0, boot: 0, bonnet: 0, leaves: 0, seed: 1, rust: .4, glass: true, tyres: true };

const sgnOf = (from, to) => from + to > 0 ? 1 : -1;
export function vehicle(S, q = 0, state = {}) {
  const T = { ...STATE, ...state }, s = new Shape(), rolling = new Shape(), r = rng(T.seed * 131 + 7), R = ringOf(S, q), H = S.glass && house(S), G = S.glass, arches = S.arches.map(a => [a.z, a.y, a.R]);
  const col = T.tint || S.tint, paint = T.paint || (q === 2 ? painted(col, { seed: T.seed, rust: T.rust * .4, sill: S.low, grime: .8, two: S.two }) : painted(col, { seed: T.seed, rust: T.rust, sill: S.low, arches, two: S.two })), L = T.layer || S.layer || 'paint', skin = (m, tint = paint, layer = L) => s.add(layer === 'paint' ? coat(m) : boxUV(m), layer, { tint });
  const trim = q ? DARK : S.trim === 'rubber' ? RUBBER : chrome(.8), glass = misted(T.seed + 5), D = S.door || [0, 0];
  /* its flanks, nose and tail */
  const waist = S.crease ?? .72, ys = st => { const c = S.low + (st.top - S.low) * waist, a = Math.min(st.bot, c - .03); return q === 2 ? [st.bot, st.top] : q === 1 ? [st.bot, c, st.top] : [st.bot, lerp(a, c, .5), c, c + .032, st.top - .028, st.top]; };
  const n = ys(R[0]).length, rows = Array.from({ length: n }, (_, j) => R.map(st => skinAt(S, st, ys(st)[j], j === 0 && st.zone === 'arch' ? .012 : 0)));
  const inDoor = i => T.door && R[i + 1] && R[i].z <= D[0] + .001 && R[i + 1].z >= D[1] - .001 && R[i].zone === 'side' && R[i + 1].zone === 'side';
  const L0 = net(rows, { hard: 0 }), R0 = mirror(net(rows, { hard: 0, skip: q === 0 && T.door ? (i, j) => inDoor(i) && j > 0 : null }));
  { let m = join2(L0, R0); m = normals(m, 36); skin(m); if (T.shell) s.add(back(m), 'iron', { tint: T.shell }); }
  /* bonnet and boot: lines from one edge of the ring to the other */
  const X = q === 2 ? [-1, 1] : q === 1 ? [-1, 0, 1] : T.boot || T.bonnet ? [-1, -.87, -.5, -.36, .36, .5, .87, 1] : [-1, -.52, -.36, .36, .52, 1], deckAt = (z, i, st) => { const w = st || { x: S.half(z), top: S.belt(z), z, nx: 1, nz: 0 }, e = skinAt(S, w, w.top), near = Math.min(S.front.z - w.z, w.z - S.rear.z), c = S.crown(w.z) * smooth(0, .45, near); return [e[0] * i, w.top + c * (1 - Math.abs(i) ** 2.4) + (S.lump ? S.lump(i, w.z) * smooth(.05, .35, near) : 0), e[2]]; };
  const deck = (from, to, turn, hinge) => {
    const k = R.filter((v, i) => v.z <= from + .001 && v.z >= to - .001 && !(v.zone === 'arch' && R[i - 1].zone === 'arch' && R[i + 1].zone === 'arch' && i % 3)), l = k.filter((v, i) => !i || v.zone === 'end' || Math.abs(v.z - k[i - 1].z) > 1e-4); if (!l.length) return; const cut = z => { const st = { x: S.half(z), z, nx: 1, nz: 0, top: S.belt(z) }; return st; }; if (from < S.front.z - .3) l.unshift(cut(from)); if (to > S.rear.z + .3) l.push(cut(to));
    const foot = G && (sgnOf(from, to) > 0 ? G.a[0] + G.bowA[0] + .03 : G.c[0] - G.bowC[0] - .03); if (q === 0 && foot && foot < l[0].z - .02 && foot > l[l.length - 1].z + .02) { const k = l.findIndex(v => v.z < foot); if (Math.abs(l[k].z - foot) > .03 && Math.abs(l[k - 1].z - foot) > .03) l.splice(k, 0, cut(foot)); }
    const g = l.map(st => X.map(i => deckAt(st.z, i, st))), lid = (i, j) => Math.abs(X[i]) < .9 && Math.abs(X[i + 1]) < .9;
    if (!turn || q) { skin(net(g, { hard: 32, flip: false })); return; }
    skin(net(g, { skip: lid, hard: 32 })); const only = net(g, { skip: (i, j) => !lid(i, j), hard: 32 }), y = deckAt(hinge, 0)[1] - .02, m = put(put(only, { at: [0, -y, -hinge] }), { rot: [turn, 0, 0], at: [0, y, hinge] }); skin(m); s.add(put(back(m), { at: [0, -.012, 0] }), 'paint', { tint: mul(col, .35) });
    // (what is under it: a dark tray)
    const z0 = Math.max(from, to) - .02, z1 = Math.min(from, to) + .06, w = S.half((z0 + z1) / 2) * .8, b = S.low + .16, top = Math.min(S.belt(z0), S.belt(z1)) - .03; s.add(back(put(box(w * 2, top - b, z0 - z1), { at: [0, b, (z0 + z1) / 2] })), 'carpet', { tint: [.16, .15, .14] });
  };
  if (S.bonnet !== undefined && S.bonnet !== null) deck(S.front.z, S.bonnet, -T.bonnet, S.bonnet + .12); if (S.boot !== undefined && S.boot !== null) deck(S.boot, S.rear.z, T.boot, S.boot - .1);
  /* the glasshouse */
  if (H) {
    const W = S.wins, lenS = Math.abs(G.a[0] - G.c[0]), hi = G.cant(0) - S.belt(0), ends = q === 2 ? 1 : q === 1 ? 2 : 6, line = v => Array.from({ length: ends + 1 }, (_, i) => [i / ends, v]), nu = q === 2 ? 1 : q === 1 ? 2 : 6, nw = q === 2 ? 1 : q === 1 ? 2 : 5, eave = Array.from({ length: nw + 1 }, (_, j) => [1 - j / nw, 1]), foot = (q < 2 && G.foot || [0, .5, 1]).map(u => [u, 0]);
    for (const e of [1, -1]) {
      const place = m => e > 0 ? m : mirror(m), open = T.door && e < 0 && q === 0, wins = (W.side || []).filter((w, k) => !(open && k === 0)), d = W.side && W.side[0];
      const outline = open ? [[0, 0], [d.u0 - .012, 0], [d.u0 - .012 + (d.lean0 || 0), 1 - .045], [d.u1 + .012 + (d.lean1 || 0), 1 - .045], [d.u1 + .012, 0], [1, 0], ...eave] : [...foot, ...eave];
      if (q === 2 && W.side && W.side.length) glazed(s, H.side, { outline: [[0, 0], [1, 0], [1, 1], [0, 1]], wins: [{ u0: W.side[0].u0, u1: W.side[W.side.length - 1].u1, v0: .1, v1: .88 }], out: () => [1, 0, 0], size: [lenS, hi], paint, glass, trim, layer: L, place }, 2);
      else glazed(s, H.side, { outline, wins: wins.map(w => ({ ...w, gone: !T.glass })), out: () => [1, 0, 0], size: [lenS, hi], paint, glass, trim, layer: L, place }, q);
      if (q === 0 && S.gutter !== false) { const p = [0, .25, .5, .75, 1].map(u => H.side(u, 1)); s.add(place(orient(sweep(p.map(v => [v[0] - .004, v[1], v[2]]), p.map(() => [1, 0, 0]), [[0, .014], [.016, .008], [.012, -.012]]))), 'paint', { tint: S.trim === 'rubber' ? mul(col, .6) : chrome(.75) }); }
      if (open) swung(s, S, H, T, { outline: [[d.u0 - .01, .0], [d.u1 + .01, .0], [d.u1 + .01 + (d.lean1 || 0), 1 - .05], [d.u0 - .01 + (d.lean0 || 0), 1 - .05]], wins: [d], out: () => [1, 0, 0], size: [lenS, hi], paint, glass, trim }, R, rows, inDoor, place);
    }
    const half = S.half(G.a[0]) * 2, len = z => Math.hypot(z[0] - z[1], hi);
    for (const [F, w, z, o] of [[H.front, W.front, G.a, [0, .3, 1]], [H.rear, W.rear, G.c, [0, .3, -1]]]) glazed(s, F, { outline: [...line(0), ...line(1).reverse()], wins: (w || []).map(v => ({ ...v, gone: !T.glass })), out: () => o, size: [half, len(z)], paint, glass, trim, layer: L }, q);
    const m = net(Array.from({ length: nw + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => H.roof(i / nu, j / nw))), { hard: 40 }); skin(m, T.roofTint ? painted(T.roofTint, { seed: T.seed + 2, rust: T.rust * .7, sill: 0, grime: 0 }) : paint); if (T.shell) s.add(back(m), 'iron', { tint: T.shell });
  }
  /* what is in the arches and under the floor */
  for (const st of S.arches) for (const e of [1, -1]) {
    const k = st.z > 0 ? (e > 0 ? 0 : 1) : (e > 0 ? 2 : 3), low = T.flat.includes(k) ? st.r * .2 : .004, place = m => e > 0 ? m : mirror(m);
    if (q < 2) { const a = R.filter(v => v.zone === 'arch' && Math.abs(v.z - st.z) <= st.R + .001), lip = a.map(v => skinAt(S, v, v.bot, .012)), wd = st.well ?? .34, m = net([lip, lip.map(p => [p[0] - wd, p[1], p[2]])], { hard: 60 }); for (let v = 0; v < m.p.length; v += 3) { const d = unit([0, st.y - m.p[v + 1], st.z - m.p[v + 2]]); m.n.splice(v, 3, ...d); } orient(m); s.add(place(m), 'iron', { tint: [.16, .14, .13] });
      const f = mesh(); f.p.push(lip[0][0] - wd, st.y, st.z); f.n.push(1, 0, 0); f.uv.push(0, 0); for (const p of lip) { f.p.push(p[0] - wd, p[1], p[2]); f.n.push(1, 0, 0); f.uv.push(p[2], p[1]); } for (let i = 1; i < lip.length; i++) f.i.push(0, i, i + 1); s.add(place(orient(f)), 'iron', { tint: [.1, .09, .085] }); }
    if (T.wheels !== false) wheel(rolling, [e * (st.track ?? S.half(st.z) - .115), st.r - .004, st.z], { r: st.r, w: st.w ?? .165, side: e, sag: low, cap: S.cap || 'dome', rim: st.rim ?? .62, turn: st.z > 0 ? T.steer || 0 : 0, tyre: T.tyres, bare: !T.tyres, tint: S.rims || [.42, .43, .44] }, q);
  }
  { const m = mesh(), w = S.half(0) - .06, y = S.low + .02; for (const [x, z] of [[-w, S.rear.z + .1], [w, S.rear.z + .1], [w, S.front.z - .1], [-w, S.front.z - .1]]) { m.p.push(x, y, z); m.n.push(0, -1, 0); m.uv.push(x, z); } m.i.push(0, 1, 2, 0, 2, 3); s.add(orient(m), 'iron', { tint: [.12, .11, .1] }); }
  const kit = { S, T, s, R, H, G, q, r, paint, col, chrome, deckAt, trim, skinAt: (st, y, o) => skinAt(S, st, y, o), flankAt: (z, y, o) => flankAt(S, z, y, o) };
  if (S.bumpers && q < 2) for (const [E, sgn, Y] of S.bumpers.map(b => b.rear ? [S.rear, -1, b] : [S.front, 1, b])) bumper(kit, E, sgn, Y);
  if (S.dress) S.dress(kit); if (T.leaves && q === 0) leaves(kit, T.leaves);
  if (q === 0) for (const [z, y0, y1] of S.shuts || []) for (const e of [1, -1]) { if (T.door && e < 0 && (Math.abs(z - D[0]) < .001 || Math.abs(z - D[1]) < .001)) continue; const m = shut(kit, z, y0, y1); s.add(e > 0 ? m : mirror(m), 'paint', { tint: DARK }); }
  if (T.door && !q) cabin(s, S, G);
  if (T.flat.length) sink(s, T.flat); return s.join(rolling);
}
// A car on a flat tyre hangs over it: down at that corner, a little up at the one across.
export function sink(s, flat, by = .062) { for (const g of s.groups.values()) for (let v = 0; v < g.p.length; v += 3) for (const k of flat) g.p[v + 1] = Math.max(.02, g.p[v + 1] - by * (.42 + .38 * g.p[v] / .8 * (k % 2 ? -1 : 1) + .38 * g.p[v + 2] / 1.6 * (k < 2 ? 1 : -1)) / (flat.length > 2 ? 2 : 1)); return s; }
// What one sees through an open door: the body's own shape from within, in dark lining, its panes dull; seats, the wheel, the dash.
function cabin(s, S, G) {
  const H = house(S), D = S.door, z0 = D[0] + .03, z1 = G.c[0] + .04, y0 = S.low + .06, mid = [0, .85, (z0 + z1) / 2], cloth = (x, y, z) => mul([.2, .13, .08], .8 + .6 * fbm(x * 5, y * 5, z * 5, 3, 2)), dark = [.13, .11, .095];
  // (a sheet that shows its face to the middle of the cabin, a finger's breadth inside the skin)
  const sheetIn = (F, nu, nv, layer, tint, off = .03, [u0, u1, v0, v1] = [0, 1, 0, 1]) => { const m = mesh(); for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = F(lerp(u0, u1, i / nu), lerp(v0, v1, j / nv)), d = unit(sub(mid, p)); m.p.push(...p.map((c, k) => c + d[k] * off)); m.n.push(...d); m.uv.push(i / nu, j / nv); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; for (const f of [[a, b, b + 1], [a, b + 1, a + 1]]) { const P = f.map(k => m.p.slice(k * 3, k * 3 + 3)); m.i.push(...(dot(cross(sub(P[1], P[0]), sub(P[2], P[0])), sub(mid, P[0])) < 0 ? [f[0], f[2], f[1]] : f)); } } s.add(boxUV(m), layer, { tint }); };
  const far = (u, v) => flankAt(S, lerp(z0, z1, u), lerp(y0, S.belt(lerp(z0, z1, u)), v), -.03), near = (u, v) => { const p = flankAt(S, lerp(D[1], z1, u), lerp(y0, S.belt(lerp(D[1], z1, u)), v), -.03); return [-p[0], p[1], p[2]]; }, wall = z => (u, v) => { const y = lerp(y0, S.belt(z), v), x = flankAt(S, z, y, -.05)[0]; return [x * (u * 2 - 1), y, z]; };
  const pane = [.32, .37, .42], kD = (D[1] - G.a[0]) / (G.c[0] - G.a[0]), flip = F => (u, v) => { const p = F(u, v); return [-p[0], p[1], p[2]]; };
  sheetIn(far, 4, 2, 'carpet', dark); sheetIn(near, 2, 1, 'carpet', dark); sheetIn(wall(z0), 1, 1, 'carpet', dark); sheetIn(wall(z1), 1, 1, 'carpet', dark); sheetIn((u, v) => [(flankAt(S, lerp(z0, z1, v), y0, -.04)[0]) * (u * 2 - 1), y0, lerp(z0, z1, v)], 1, 3, 'carpet', mul(dark, .7));
  sheetIn(H.side, 3, 1, 'carpet', dark); sheetIn(flip(H.side), 2, 1, 'carpet', dark, .03, [kD + .03, 1, 0, 1]); sheetIn(H.front, 4, 1, 'carpet', dark); sheetIn(H.rear, 4, 1, 'carpet', dark); sheetIn(H.roof, 4, 3, 'carpet', [.3, .27, .22]);
  for (const w of S.wins.side) { const r = [w.u0 + .02, w.u1 - .02, w.v0 + .04, w.v1 - .04]; sheetIn(H.side, 1, 1, 'glass', pane, .045, r); if (w.u0 > kD) sheetIn(flip(H.side), 1, 1, 'glass', pane, .045, r); }
  sheetIn(H.front, 4, 1, 'glass', pane, .045, [.08, .92, .1, .86]); sheetIn(H.rear, 4, 1, 'glass', pane, .045, [.12, .88, .14, .84]);
  for (const x of [-.37, .37]) { s.add(box(.5, .2, .5, .04), 'carpet', { at: [x, y0 + .05, D[1] + .3], tint: cloth }); s.add(put(box(.5, .58, .11, .04), { rot: [-.26, 0, 0], at: [x, y0 + .2, D[1] + .08] }), 'carpet', { tint: cloth }); }
  s.add(box(1.3, .2, .44, .04), 'carpet', { at: [0, y0 + .05, z1 + .34], tint: cloth }); s.add(put(box(1.3, .5, .09, .03), { rot: [-.3, 0, 0], at: [0, y0 + .2, z1 + .19] }), 'carpet', { tint: cloth });
  const w = S.half(z0) - .11, by = S.belt(z0), at = [-.37, by - .06, z0 - .38], rim = [.1, .1, .105];
  s.add(box(w * 2, .17, .2, .03), 'cloth', { at: [0, by - .19, z0 - .1], tint: [.1, .095, .09] }); s.add(put(lathe([[.168, 0], [.186, .011], [.168, .022]], 14, { hard: 90 }), { at, rot: [-1.15, 0, 0] }), 'cloth', { tint: rim }); s.add(put(box(.34, .035, .014), { at, rot: [-1.15 + Math.PI / 2, 0, 0] }), 'cloth', { tint: rim }); s.add(tube([[...at, .024], [-.37, by - .14, z0 - .14, .03]], 5, { cap: false }), 'cloth', { tint: rim });
}
// A door that nobody shut: skin, lining and window, turned about its front edge.
function swung(s, S, H, T, pane, R, rows, inDoor, place) {
  const [z0] = S.door, x = S.half(z0) - .03, move = m => put(put(m, { at: [-x, 0, -z0] }), { rot: [0, -T.door, 0], at: [x, 0, z0] }), all = m => place(move(m));
  const cols = R.map((_, i) => i).filter(i => inDoor(i) || i && inDoor(i - 1)), g = rows.slice(1).map(r => cols.map(i => r[i])); const m = net(g, { hard: 36 }); s.add(all(m), 'paint', { tint: pane.paint });
  s.add(all(put(back(m), { at: [-.055, 0, 0] })), 'carpet', { tint: [.3, .22, .16] }); const rim = (a, b) => net([a, b], { hard: 60 }), inn = p => [p[0] - .055, p[1], p[2]];
  for (const line of [g[0], g.map(r => r[0]), g.map(r => r[r.length - 1])]) s.add(all(both(rim(line, line.map(inn)))), 'paint', { tint: mul(T.tint || S.tint, .5) });
  glazed(s, H.side, { ...pane, place: all }, 0); glazed(s, H.side, { ...pane, paint: mul(T.tint || S.tint, .5), glass: [.8, .8, .8], out: () => [-1, 0, 0], deep: -.004, place: all }, 1);
}
// The gap a door leaves: a dark line from y1 down to y0 (or to the arch).
export function shut({ S }, z, y0, y1) { const l = [], N = [], w = S.belt(z), c = S.low + (w - S.low) * (S.crease ?? .72); for (const y of [lerp(S.low, c, .5), c, c + .032, w - .028]) if (y > y0 + .02 && y < y1 - .01) l.push(flankAt(S, z, y)); l.unshift(flankAt(S, z, y0)); l.push(flankAt(S, z, y1)); for (const p of l) N.push([1, .1, 0]); return ribbon(l, N, .011, .0035); }
export function bumper({ S, s, R, q }, E, sgn, { y, h = .055, out = .06, back: b = .35, over = null, tint = chrome(1), layer = 'paint' }) {
  const k = R.filter(st => sgn * (E.z - st.z) < b && (st.zone !== 'arch')); if (sgn < 0) k.reverse(); if (!q && k.length > 6) k.splice(2, 1); const half = k.map(st => [st.x + st.nx * (out - .03), y, st.z + st.nz * (out - .03)]), N = k.map(st => [st.nx, 0, st.nz]);
  const P = [...half.slice(1).reverse().map(p => [-p[0], p[1], p[2]]), ...half], M = [...N.slice(1).reverse().map(p => [-p[0], 0, p[2]]), ...N], sec = q ? [[0, h], [.045, 0], [0, -h]] : [[-.03, h * .85], [.026, h * .9], [.046, 0], [-.01, -h * .95]], m = sweep(P, M, sec); m.n.forEach((v, i) => { if (!Number.isFinite(v)) m.n[i] = 0; });
  s.add(layer === 'paint' ? clean(m) : m, layer, { tint });
  if (over && !q) for (const e of [1, -1]) s.add((layer === 'paint' ? clean : boxUV)(put(box(.045, h * 2 + .09, .04), { at: [e * over, y - h - .045, 0] })), layer, { at: [0, 0, E.z + sgn * (out + .012) - sgn * E.bow * (over / S.half(E.z)) ** 2], tint });
}
// Wet leaves: on the roof, the bonnet, along the screen's foot.
export function leaves({ S, s, H, r, deckAt }, count) {
  const m = mesh(), c = []; const lay = (p, nrm) => { const a = r() * 6.28, l = .025 + r() * .028, w = l * .6, n = unit(nrm), t = unit(cross(n, [Math.cos(a), 0, Math.sin(a)])), b = cross(n, t), k = m.p.length / 3, v = .5 + r() * .7, h = r(); for (const [e, f] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) { m.p.push(...p.map((o, j) => o + t[j] * e * l + b[j] * f * w + n[j] * (.005 + (e ? 0 : .008 * r())))); m.n.push(...n); m.uv.push(e * l, f * w); c.push(v * lerp(.3, .2, h), v * lerp(.15, .14, h), v * .06); } m.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 0; i < count; i++) { const t = r(); if (H && t < .5) { const u = .06 + r() * .88, w = .04 + r() * .92; lay(H.roof(u, w), nat(H.roof, u, w, [0, 1, 0])); } else if (H && t < .72 && S.bonnet) { const u = .08 + r() * .84, v = .02 + Math.abs(r() - r()) * .3; lay(H.front(u, v), nat(H.front, u, v, [0, .3, 1])); } else if (S.bonnet) { const i = (r() - .5) * 1.7, z = lerp(S.bonnet, S.front.z - .25, r() ** 1.6); lay(deckAt(z, i), [i * .1, 1, .05]); } }
  orient(m); const o = m.p.length / 3; let q = 0; s.add(m, 'cloth', { tint: () => { const k = q++ % o, j = (k / 4 | 0) * 3; return [c[j], c[j + 1], c[j + 2]]; } });
}

/* ---------------------------------------------------------------- what is screwed on */
// A point on the nose (sgn 1) or the tail (-1), x across, y up, off metres out; and the way it looks there.
export function noseAt(S, sgn, x, y, off = 0) { const E = sgn > 0 ? S.front : S.rear, c = S.half(E.z - sgn * E.r) - E.r, nx = 2 * E.bow * x / c / c, d = Math.hypot(nx, 1), st = { x, z: E.z - sgn * E.bow * (x / c) ** 2, nx: nx / d, nz: sgn / d, top: S.belt(E.z) }; return [skinAt(S, st, y, off), [st.nx, 0, st.nz]]; }
// A panel on the nose or tail from x0 to x1, y0 to y1, standing off by `off`; its edges go back into the skin.
export function plate({ S, s }, sgn, x0, x1, y0, y1, off, layer, tint, n = 1, edge = true) {
  const xs = Array.from({ length: n + 1 }, (_, i) => lerp(x0, x1, i / n)), row = (y, o) => xs.map(x => noseAt(S, sgn, x, y, o)[0]), rows = edge ? [row(y1, -.01), row(y1, off), row(y0, off), row(y0, -.01)] : [row(y1, off), row(y0, off)];
  let m = net(rows, { hard: 40 }); const want = [0, 0, sgn]; let k = 0; for (let v = 0; v < m.n.length; v += 3) k += dot(m.n.slice(v, v + 3), want); if (k < 0) m = back(m); if (layer === 'paint') m = clean(m); s.add(m, layer, { tint });
  if (edge) for (const [x, e] of [[x0, -1], [x1, 1]]) { const a = [noseAt(S, sgn, x, y0, -.01)[0], noseAt(S, sgn, x, y1, -.01)[0], noseAt(S, sgn, x, y1, off)[0], noseAt(S, sgn, x, y0, off)[0]], b = mesh(); for (const p of a) { b.p.push(...p); b.n.push(e, 0, 0); b.uv.push(p[2], p[1]); } b.i.push(0, 1, 2, 0, 2, 3); s.add(layer === 'paint' ? clean(orient(b)) : orient(b), layer, { tint }); }
}
export const LENS = (x, y, z, nx, ny, nz) => { const k = .42 + .3 * ny; return [k * .94, k, k * 1.02]; };
export function lampRound({ S, s, q }, sgn, x, y, r, { hood = .02, tint = LENS, ring = chrome(1) } = {}) {
  for (const e of [1, -1]) { const [p] = noseAt(S, sgn, e * x, y, 0), o = { at: [p[0], y, p[2] - sgn * .012], rot: [sgn * Math.PI / 2, 0, 0] }; if (q === 2) continue; const seg = q ? 6 : 9;
    if (!q) s.add(clean(lathe([[r + .014, 0], [r + .01, hood + .016], [r - .004, hood + .004]], seg, { hard: 80 })), 'paint', { ...o, tint: ring }); s.add(clean(lathe([[r, hood], [r * .6, hood + .02], [0, hood + .028]], seg, { hard: 80 })), 'paint', { ...o, tint }); }
}
export function grille(kit, { x0 = null, w, y0, y1, bars = 5, frame = true, tint = chrome(.8), sgn = 1 }) {
  const { S, s, q } = kit, a = x0 ?? -w; plate(kit, sgn, a, w, y0, y1, .004, 'iron', [.07, .068, .066], q ? 2 : 4, false); if (q) return;
  for (let i = 0; i < bars; i++) { const y = lerp(y0, y1, (i + .5) / bars), xs = [0, .25, .5, .75, 1].map(k => lerp(a, w, k)), P = xs.map(x => noseAt(S, sgn, x, y)), h = (y1 - y0) / bars * .2; s.add(clean(sweep(P.map(p => p[0]), P.map(p => p[1]), [[.002, h], [.014, h * .3], [.002, -h]], 70)), 'paint', { tint }); }
  if (frame) for (const y of [y0, y1]) { const xs = [0, .5, 1].map(k => lerp(a, w, k)), P = xs.map(x => noseAt(S, sgn, x, y)); s.add(clean(sweep(P.map(p => p[0]), P.map(p => p[1]), [[0, .012], [.02, .006], [0, -.012]], 60)), 'paint', { tint: chrome(1) }); }
}
// A number plate that says nothing any more: worn marks.
export function number(kit, sgn, y, { x = 0, w = .26, h = .056, off = .02, tint = null } = {}) {
  const { S, s, r, q } = kit; if (q === 2) return; const c = tint || (sgn > 0 ? [.52, .52, .47] : [.55, .4, .1]); plate(kit, sgn, x - w, x + w, y - h, y + h, off, 'paint', c, 1, !q); if (q) return;
  for (let i = 0; i < 6; i++) { if (i === 3 || r() < .1) continue; const u = x - w + .05 + i * (w * 2 - .1) / 5.4, b = .012 + r() * .01; plate(kit, sgn, u - b, u + b, y - h * .62, y + h * (r() < .3 ? .1 : .6), off + .002, 'paint', [.09, .09, .1], 1, false); }
}
export function wipers({ s, H, q }, list) {
  if (q) return; const out = [0, .3, 1];
  for (const [u0, v0, u1, v1] of list) { const P = (u, v, o) => { const n = nat(H.front, u, v, out), p = H.front(u, v); return [p.map((c, j) => c + n[j] * o), n]; }, a = P(u0, v0, .012), b = P(lerp(u0, u1, .55), lerp(v0, v1, .55), .03), c = [0, .5, 1].map(k => P(lerp(u0, u1, .2 + k * .85), lerp(v0, v1, .2 + k * .85) , .012)); s.add(ribbon([a[0], b[0]], [a[1], b[1]], .01, 0), 'paint', { tint: chrome(.5) }); s.add(ribbon(c.map(p => p[0]), c.map(p => p[1]), .011, .002), 'paint', { tint: DARK }); }
}
export function handle({ S, T, s, q }, z, y, { len = .13, tint = chrome(1) } = {}) { if (q) return; for (const e of [1, -1]) { if (T.door && e < 0 && z < S.door[0] && z > S.door[1]) continue; const p = flankAt(S, z, y, .0); s.add(clean(put(box(.026, .022, len), { at: [e * (p[0] + .01), y, z] })), 'paint', { tint }); } }
export function mirrors({ S, s, q }, z, y, { out = .05, arm = .09, r = .055, sides = [1, -1], tint = chrome(.95) } = {}) { if (q) return; for (const e of sides) { const p = flankAt(S, z, y, -out); s.add(tube([[e * p[0], y - .01, z, .008], [e * (p[0] + arm * .5), y + arm * .8, z + .01, .007]], 3, { cap: false }), 'paint', { tint }); s.add(put(lathe([[0, 0], [r, .025], [0, .036]], 7, { squash: 1, hard: 50 }), { rot: [-Math.PI / 2, 0, 0], scale: [1.25, .85, 1], at: [e * (p[0] + arm * .55), y + arm * .8 + r * .55, z + .035] }), 'paint', { tint: (x, yy, zz, nx, ny, nz) => nz < -.8 ? [.12, .14, .16] : typeof tint === 'function' ? tint(x, yy, zz, nx, ny, nz) : tint }); } }
export function aerial({ s, deckAt, q }, z, i, h, bend = .1) { if (q) return; const p = deckAt(z, i); s.add(tube([[p[0], p[1] - .01, p[2], .006], [p[0] - bend * .2, p[1] + h * .5, p[2] - bend * .4, .004], [p[0] - bend, p[1] + h, p[2] - bend * 1.6, .003]], 3, { cap: false }), 'paint', { tint: chrome(.8) }); }
// Lines on the bonnet or the boot: [[z, i] ...] on the deck.
export function deckLine({ s, deckAt, q }, pts, width = .011, tint = DARK, lift = .0035) { if (q) return; const P = pts.map(([z, i]) => deckAt(z, i)); s.add(ribbon(P, P.map(() => [0, 1, .02]), width, lift), 'paint', { tint }); }

// Moves a finished Shape's points (a car that sank on its rims, one that was pressed flat): fn(x, y, z) -> [x, y, z].
export function bend(s, fn, hard = 32) { for (const [k, g] of s.groups) { const p = []; for (let v = 0; v < g.p.length; v += 3) p.push(...fn(g.p[v], g.p[v + 1], g.p[v + 2])); s.groups.set(k, hard ? normals({ ...g, p }, hard) : { ...g, p }); } return s; }

// A suitcase with straps and a handle, standing on its foot at `at`.
export function suitcase(s, at, yaw, w, h, d, tint, q = 0, { rot = null } = {}) {
  const c = new Shape(); c.add(box(w, h, d, q ? 0 : .02), 'carpet', { tint: (x, y, z) => mul(tint, .8 + .5 * fbm(x * 4, y * 4, z * 4, 3, 2)) });
  if (!q) { for (const e of [-.3, .3]) c.add(box(.03, h + .012, d + .012), 'cloth', { at: [e * w, -.006, 0], tint: mul(tint, .5) }); c.add(tube([[-.07, h * .5, d / 2, .009], [-.06, h * .5, d / 2 + .035, .009], [.06, h * .5, d / 2 + .035, .009], [.07, h * .5, d / 2, .009]], 4, { cap: false }), 'cloth', { tint: [.12, .09, .07] }); }
  s.join(c, { at, rot: rot || [0, yaw, 0] });
}
