// The Hollow: packs the plain's parts (one GLB each, from build/*.mjs and scans.mjs) into what the game loads:
//   public/models/plain/kit.glb    every shape, node '<part>@<lod>#<tile|atlas>', meshopt-compressed
//   public/models/plain/kit_lo.glb the same without the finest levels, for phones
//   public/models/plain/kit.json   { layers: { tile: [names], atlas: [names] }, parts: { name: [triangles a lod] },
//                                    off: { name: [how many centimetres the second and third level stray from the first] },
//                                    metal: { surface: 0..1 }, grain: { how many of the whole numbers in kit.glb make one }, lo: there is a kit_lo.glb }
// PLAIN_REALM=<realm> packs another world's: models/<realm>/. Its layers are given with their folder ('helion/marble',
// 'plain/stone'), and of the plain's surfaces only those its parts use.
// A part file's nodes are '<part>@<lod>'; levels of detail it does not bring are thinned from its finest. Its materials name
// their surface: a tileable one (kit.mjs TILE) or an atlas skin (textures/plain/<skin>/).
// `off` is measured, for levels made by hand too: stream.js gives way to a coarser level where that error is about a pixel.
//
// usage: node scripts/plain/pack.mjs [part ...] [--quiet]     (PLAIN_OUT: where to, default public/models/plain; PLAIN_PARTS: from where)
//        node scripts/plain/pack.mjs --again     the kit already there, written anew as this file writes them now: for a world
//                                                whose part files are gone. Its shapes stay as they are.
import fs from 'node:fs';
import path from 'node:path';
import { io, THREE, BVH, MeshoptSimplifier, MeshoptEncoder, PARTS_DIR, REPO, REALM, country } from './tools.mjs';
import { TILE, OWN, METAL } from './kit.mjs';

const OUT = process.env.PLAIN_OUT || path.join(REPO, 'public/models', REALM), quiet = process.argv.includes('--quiet'), only = process.argv.slice(2).filter(a => !a.startsWith('-'));
const ROWS = country().PARTS, PLAIN = REALM === 'plain';
const LODS = [[.26, .03, 40], [.06, .12, 12]];      // the second and third level: share of the triangles, error allowed (of its size), at least so many
const MOST = p => p.macro || Math.max(...p.size) > 12 ? 12000 : Math.max(...p.size) > 5.5 ? 6000 : Math.max(...p.size) > 1.5 ? 2500 : 700;
const again = process.argv.includes('--again');
// A world may say which of a part's levels it keeps, given how many triangles each has: LEVELS(name, triangles) => [numbers] in
// scripts/<realm>/slim-tables.mjs. Every level of every kind in view is a draw of its own.
const { LEVELS } = again ? {} : await import(new URL(`../${REALM}/slim-tables.mjs`, import.meta.url)).catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return {}; });
const files = again ? [] : fs.readdirSync(PARTS_DIR).filter(f => f.endsWith('.glb') && (!only.length || only.includes(f.slice(0, -4)))).sort();
const HANGS = new Set([...ROWS.values()].filter(p => p.hangs).map(p => p.name)), SETS = ['tile', 'atlas'], warnings = [], warn = (name, text) => warnings.push(name.padEnd(20) + ' ' + text);

const shapes = [], report = {}, off = {};      // shapes: [{ name, lod, set, size, g }], every level of every part
// Skins keep the numbers they had in the kit already there, so that one new skin does not renumber the rest.
const tile = PLAIN ? Object.keys(TILE) : []; let atlas = []; try { atlas = JSON.parse(fs.readFileSync(path.join(OUT, 'kit.json'), 'utf8')).layers.atlas; if (!PLAIN) atlas = atlas.map(s => s.split('/').pop()); } catch (e) { }
const home = skin => [REALM, 'plain'].find(d => fs.existsSync(path.join(REPO, 'public/textures', d, skin))) || null;
const used = new Set();
const blank = () => ({ p: [], n: [], uv: [], c: [], l: [], i: [] }), WIDE = [['p', 3], ['n', 3], ['uv', 2], ['c', 4], ['l', 2]];

// One level of detail read into two piles: tileable surfaces and atlas skins.
function read(node, name) {
  const out = { tile: blank(), atlas: blank() };
  for (const pr of node.getMesh().listPrimitives()) {
    const skin = pr.getMaterial()?.getName() || 'stone', set = skin in TILE ? 'tile' : 'atlas', list = set === 'tile' ? tile : atlas;
    if (set === 'atlas') { used.add(skin); if (!home(skin)) warn(name, `unknown surface '${skin}': neither a tileable one nor a skin in textures/${REALM} or textures/plain`); }
    if (!list.includes(skin)) list.push(skin);
    const layer = list.indexOf(skin), g = out[set], base = g.p.length / 3, A = k => pr.getAttribute(k)?.getArray(), P = A('POSITION'), N = A('NORMAL'), U = A('TEXCOORD_0'), C = A('COLOR_0'), W = A('_SWAY');
    for (let v = 0; v < P.length / 3; v++) { g.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); g.n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); g.uv.push(U ? U[v * 2] : 0, U ? U[v * 2 + 1] : 0); if (C) g.c.push(C[v * 4], C[v * 4 + 1], C[v * 4 + 2], C[v * 4 + 3]); else g.c.push(.5, .5, .5, 0); g.l.push(layer, W ? W[v] : 0); }
    for (const v of pr.getIndices().getArray()) g.i.push(v + base);
  }
  return out;
}
// Joins equal vertices and drops triangles without a face; the vertices keep their order.
function weld(g) {
  const map = new Map(), o = blank(), R = (v, k) => Math.round(v * k);
  const id = v => { const a = v * 3, b = v * 2, c = v * 4; return R(g.p[a], 4e3) + ' ' + R(g.p[a + 1], 4e3) + ' ' + R(g.p[a + 2], 4e3) + ' ' + R(g.n[a], 50) + ' ' + R(g.n[a + 1], 50) + ' ' + R(g.n[a + 2], 50) + ' ' + R(g.uv[b], 1e3) + ' ' + R(g.uv[b + 1], 1e3) + ' ' + g.l[b] + ' ' + R(g.c[c], 60) + ' ' + R(g.c[c + 1], 60) + ' ' + R(g.c[c + 2], 60) + ' ' + R(g.c[c + 3], 60); };
  const at = v => { const k = id(v); let j = map.get(k); if (j === undefined) { j = o.p.length / 3; map.set(k, j); for (const [f, n] of WIDE) for (let q = 0; q < n; q++) o[f].push(g[f][v * n + q]); } return j; };
  for (let t = 0; t < g.i.length; t += 3) { const a = at(g.i[t]), b = at(g.i[t + 1]), c = at(g.i[t + 2]); if (a !== b && b !== c && c !== a) o.i.push(a, b, c); }
  return o;
}
const triangle = (g, t) => { const P = v => [g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]], a = P(g.i[t]), b = P(g.i[t + 1]), c = P(g.i[t + 2]), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]); return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
// Thinned, with its corners moved to where they keep the form best. Edges of colour and hard edges may be given up
// (they cost more triangles than they are worth far off), the border between two surfaces may not.
// way: what the thinner may do. A thing of several pieces (a coffin and its lid, a barrel and its hoops) can lose a whole
// piece one way and keep it another: level() tries them and keeps what looks most like the original.
const WAYS = [{ flags: ['Permissive', 'Prune', 'Regularize'], more: 1 }, { flags: ['Permissive', 'Regularize'], more: 1.15 }, { flags: ['Permissive'], more: 1.6 }, { flags: [], more: 1.8 }];
function thin(src, share, error, least, way) {
  const g = weld(src), n = g.i.length / 3, want = Math.max(least, Math.round(n * share * way.more)); if (n <= want * 1.2) return null;
  const V = g.p.length / 3, p = Float32Array.from(g.p), W = 8, at = new Float32Array(V * W), lock = new Uint8Array(V), place = new Map();
  for (let v = 0; v < V; v++) {
    for (let k = 0; k < 3; k++) { at[v * W + k] = g.n[v * 3 + k]; at[v * W + 3 + k] = g.c[v * 4 + k]; } at[v * W + 6] = g.uv[v * 2]; at[v * W + 7] = g.uv[v * 2 + 1];
    const k = Math.round(p[v * 3] * 4e3) + ' ' + Math.round(p[v * 3 + 1] * 4e3) + ' ' + Math.round(p[v * 3 + 2] * 4e3), l = g.l[v * 2], q = place.get(k); if (!q) place.set(k, { l, mixed: false, list: [v] }); else { q.list.push(v); if (q.l !== l) q.mixed = true; }
  }
  for (const q of place.values()) if (q.mixed) for (const v of q.list) lock[v] = 2;                     // (2: not across this seam)
  const idx = Uint32Array.from(g.i), weights = [.3, .3, .3, .2, .2, .2, .01, .01], { flags } = way;
  let [count] = MeshoptSimplifier.simplifyWithUpdate(idx, p, 3, at, W, weights, lock, want * 3, error, flags);
  if (count / 3 > want * 1.8) [count] = MeshoptSimplifier.simplifyWithUpdate(idx.subarray(0, count), p, 3, at, W, weights.map(w => w * .2), lock, want * 3, error * 2.2, flags);
  if (count < 6) return null;
  const o = { ...g, p: Array.from(p), n: g.n.slice(), c: g.c.slice(), uv: g.uv.slice(), i: Array.from(idx.subarray(0, count)) };
  for (let v = 0; v < V; v++) {
    const x = at[v * W], y = at[v * W + 1], z = at[v * W + 2], l = Math.hypot(x, y, z) || 1; o.n[v * 3] = x / l; o.n[v * 3 + 1] = y / l; o.n[v * 3 + 2] = z / l;
    for (let k = 0; k < 3; k++) o.c[v * 4 + k] = Math.min(1, Math.max(0, at[v * W + 3 + k])); o.uv[v * 2] = at[v * W + 6]; o.uv[v * 2 + 1] = at[v * W + 7];
  }
  return straighten(o);
}
// A corner whose normal has nothing to do with its face any more gets the mean of the faces that meet there and look its way.
function straighten(g) {
  const T = g.i.length / 3, face = [], around = new Map(), key = v => Math.round(g.p[v * 3] * 4e3) + ' ' + Math.round(g.p[v * 3 + 1] * 4e3) + ' ' + Math.round(g.p[v * 3 + 2] * 4e3), keep = [];
  for (let t = 0; t < T; t++) { const f = triangle(g, t * 3), l = Math.hypot(...f); face.push([f[0] / (l || 1), f[1] / (l || 1), f[2] / (l || 1), l]); if (l < 1e-10) continue; keep.push(t); for (let k = 0; k < 3; k++) { const q = key(g.i[t * 3 + k]); let a = around.get(q); if (!a) around.set(q, a = []); a.push(t); } }
  const o = { p: g.p.slice(), n: g.n.slice(), uv: g.uv.slice(), c: g.c.slice(), l: g.l.slice(), i: [] };
  for (const t of keep) for (let k = 0; k < 3; k++) {
    const v = g.i[t * 3 + k], f = face[t]; if (f[0] * g.n[v * 3] + f[1] * g.n[v * 3 + 1] + f[2] * g.n[v * 3 + 2] > .45) { o.i.push(v); continue; }
    let x = 0, y = 0, z = 0; for (const q of around.get(key(v))) { const h = face[q]; if (h[0] * f[0] + h[1] * f[1] + h[2] * f[2] > .6) { x += h[0] * h[3]; y += h[1] * h[3]; z += h[2] * h[3]; } }
    const l = Math.hypot(x, y, z) || 1; o.i.push(o.p.length / 3); for (const [q, n] of WIDE) for (let j = 0; j < n; j++) o[q].push(g[q][v * n + j]); o.n.splice(-3, 3, x / l, y / l, z / l);
  }
  return o;
}
// Drops unused vertices and puts the rest in the order the GPU reads them.
function tidy(g) {
  const w = weld(g), index = Uint32Array.from(w.i), [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true), r = blank(); r.i = Array.from(index);
  for (const [k, n] of WIDE) { r[k] = new Array(unique * n); for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) for (let q = 0; q < n; q++) r[k][remap[v] * n + q] = w[k][v * n + q]; }
  return r;
}
// How much of the surface is lit as if it looked the other way.
function backwards(level) {
  let bad = 0, all = 0; for (const s of SETS) { const g = level[s]; for (let t = 0; t < g.i.length; t += 3) { const f = triangle(g, t), a = Math.hypot(...f); all += a; let d = 0; for (let k = 0; k < 3; k++) { const v = g.i[t + k] * 3; d += f[0] * g.n[v] + f[1] * g.n[v + 1] + f[2] * g.n[v + 2]; } if (d < 0) bad += a; } }
  return bad / (all || 1);
}
/* ---------- how far one level strays from another ---------- */
const join = level => { const p = [], i = []; for (const s of SETS) { const b = p.length / 3; for (const v of level[s].p) p.push(v); for (const v of level[s].i) i.push(v + b); } return { p, i }; };
const tree = m => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setIndex(m.i.slice()); return new BVH.MeshBVH(g); };
// Points spread evenly over the surface, always the same ones.
function points(m, n) {
  const sum = [0], out = []; for (let t = 0; t < m.i.length; t += 3) sum.push(sum[sum.length - 1] + Math.hypot(...triangle(m, t))); const all = sum[sum.length - 1];
  for (let k = 0, t = 0; k < n; k++) { const at = (k + .5) / n * all; while (sum[t + 1] < at) t++; let u = (k * .7548777) % 1, v = (k * .5698403) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const [a, b, c] = [0, 1, 2].map(j => m.i[t * 3 + j] * 3); out.push([0, 1, 2].map(j => m.p[a + j] + (m.p[b + j] - m.p[a + j]) * u + (m.p[c + j] - m.p[a + j]) * v)); }
  return out;
}
const area = m => { let a = 0; for (let t = 0; t < m.i.length; t += 3) a += Math.hypot(...triangle(m, t)); return a / 2; };
const _v = new THREE.Vector3(), _hit = {};
const strays = (from, to) => { const d = from.map(q => to.closestPointToPoint(_v.set(...q), _hit).distance).sort((a, b) => a - b); return { most: d[Math.floor(d.length * .95)], worst: d[d.length - 1] }; };

const bounds = level => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const s of SETS) for (const v of level[s].i) for (let k = 0; k < 3; k++) { const x = level[s].p[v * 3 + k]; a[k] = Math.min(a[k], x); b[k] = Math.max(b[k], x); } return { min: a, size: b.map((v, k) => v - a[k]) }; };
for (const f of files) {
  const name = f.slice(0, -4), row = ROWS.get(name), src = await io().read(path.join(PARTS_DIR, f)), lods = [];
  for (const n of src.getRoot().listNodes()) { const m = /@(\d)$/.exec(n.getName()); if (m && n.getMesh()) lods[+m[1]] = read(n, name); }
  if (!lods[0]) { warn(name, 'has no @0: skipped'); continue; }
  if (!row) warn(name, 'has no row in parts.js: nobody can place it');
  else {
    const b = bounds(lods[0]), foot = HANGS.has(name) ? 0 : b.min[1], big = ['wide', 'tall', 'deep'].map((w, k) => [w, b.size[k], row.size[k]]).filter(([, a, r]) => a > r * 1.15 + .02);
    if (big.length) warn(name, 'is bigger than its row: ' + big.map(([w, a, r]) => `${a.toFixed(2)} m ${w} (row ${r})`).join(', '));
    const small = HANGS.has(name) ? [] : ['wide', 'tall', 'deep'].map((w, k) => [w, b.size[k], row.size[k]]).filter(([, a, r]) => a < r * .7 - .02); if (small.length) warn(name, 'is much smaller than its row: ' + small.map(([w, a, r]) => `${a.toFixed(2)} m ${w} (row ${r})`).join(', '));
    if (foot > .06) warn(name, `floats ${foot.toFixed(2)} m over the ground`);
    const back = backwards(lods[0]); if (back > .2) warn(name, `${(back * 100).toFixed(0)} % of its surface has normals that look away from their faces: it will be lit from the wrong side`);
    const n = (lods[0].tile.i.length + lods[0].atlas.i.length) / 3; if (n > MOST(row) * 1.25) warn(name, `${n} triangles, about ${MOST(row)} would do`);
  }
  report[name] = []; off[name] = [];
  const whole = join(lods[0]), probe = points(whole, 700), first = tree(whole), size = Math.max(...bounds(lods[0]).size), skin = area(whole); let last = lods[0], lastTris = 1e9;
  // How far a level is from looking like the first: what it lost of the surface (a hole), what strays, and what it costs.
  const lost = m => Math.max(0, .88 - area(m) / skin);
  const unlike = (level, lod) => { const m = join(level); if (!m.i.length) return 1e8; const e = Math.max(strays(probe.filter((p, k) => k % 3 === 0), tree(m)).most, strays(points(m, 200), first).most) / size; return lost(m) + Math.max(0, e - (lod === 1 ? .015 : .05)) * 2 + .01 * Math.min(1, m.i.length / whole.i.length); };
  for (let lod = 0; lod < 3; lod++) {
    let now = lods[lod]; const byHand = !!now;
    if (!now) {
      const [share, error, least] = LODS[lod - 1]; let best = 1e9;
      for (const way of WAYS) {
        const t = thin(lods[0].tile, share, error, least, way), a = thin(lods[0].atlas, share, error, least, way); if (!t && !a) continue;
        const one = { tile: t || last.tile, atlas: a || last.atlas }, bad = unlike(one, lod); if (bad < best * .8) { best = bad; now = one; } if (best < .02) break;
      }
      if (!now) continue;                             // already as light as can be: the level before serves
    }
    now = { tile: tidy(now.tile), atlas: tidy(now.atlas) }; const tris = (now.tile.i.length + now.atlas.i.length) / 3;
    if (lod && !byHand && tris > lastTris * .8) continue;                                                 // hardly lighter than the level before
    if (lod) {
      const m = join(now), out = strays(probe, tree(m)), back = strays(points(m, 400), first), e = Math.max(out.most, back.most); off[name].push(+(e * 100).toFixed(1));
      if (out.most > size * (lod === 1 ? .05 : .14)) warn(name, `level ${lod} has holes: a twentieth of the surface is ${(out.most * 100).toFixed(0)} cm and more away${byHand ? '' : ' (make this level by hand)'}`);
      else if (!byHand && lost(m) > .3) warn(name, `level ${lod} has holes: ${((lost(m) + .12) * 100).toFixed(0)} % of the surface is gone (make this level by hand)`);
    }
    last = now; lastTris = tris;
    for (const set of SETS) if (now[set].i.length) shapes.push({ name, lod: report[name].length, set, size, g: now[set] });
    report[name].push(tris);
  }
  const stay = LEVELS && LEVELS(name, report[name]);
  if (stay && stay.length < report[name].length) {
    for (let k = shapes.length - 1; k >= 0 && shapes[k].name === name; k--) { const to = stay.indexOf(shapes[k].lod); if (to < 0) shapes.splice(k, 1); else shapes[k].lod = to; }
    off[name] = stay.slice(1).map(l => off[name][l - 1]); report[name] = stay.map(l => report[name][l]);
  }
}
if (again) {
  const old = JSON.parse(fs.readFileSync(path.join(OUT, 'kit.json'), 'utf8')); if (old.grain) throw new Error('this kit is in whole numbers already');
  Object.assign(report, old.parts); Object.assign(off, old.off); tile.splice(0, tile.length, ...old.layers.tile.map(s => s.split('/').pop())); for (const s of atlas) used.add(s);
  const nodes = (await (await io()).read(path.join(OUT, 'kit.glb'))).getRoot().listNodes().filter(n => n.getMesh()), first = {};
  for (const n of nodes) {
    const [, name, lod, set] = /^(.+)@(\d)#(tile|atlas)$/.exec(n.getName()), pr = n.getMesh().listPrimitives()[0], s = n.getScale(), g = blank(), e = [];
    const all = (key, to, k, by = 1) => { const a = pr.getAttribute(key); for (let v = 0; v < a.getCount(); v++) { a.getElement(v, e); for (let q = 0; q < k; q++) to.push(e[q] * by); } };
    all('POSITION', g.p, 3, s[0]); all('NORMAL', g.n, 3); all('TEXCOORD_0', g.uv, 2); all('COLOR_0', g.c, 4); all('_LAYER', g.l, 2); for (const v of pr.getIndices().getArray()) g.i.push(v);
    if (+lod === 0) (first[name] = first[name] || { tile: blank(), atlas: blank() })[set] = g;
    shapes.push({ name, lod: +lod, set, g });
  }
  for (const s of shapes) s.size = Math.max(...bounds(first[s.name]).size);
  shapes.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.lod - b.lod || (a.set < b.set ? 1 : -1));
}
if (!only.length && !again) { const gone = atlas.filter(s => !used.has(s)); if (gone.length) warn('skins', 'not used by any part any more, still loaded: ' + gone.join(' ') + ' (delete kit.json and pack again to renumber)'); }
for (const s of tile) if (!home(s)) warn('skins', `the surface '${s}' has no pictures yet: textures/${REALM}/${s}/`);
if (Object.keys(OWN).length > 8) warn('skins', 'a world may add eight surfaces of its own');
if (tile.length > 16) warn('skins', `${tile.length} tileable surfaces, at most 16 fit the memory of a phone`);
if (atlas.length > 24) warn('skins', `${atlas.length} atlas skins, at most 24 fit the memory of a phone`);
// The file. Every number is a whole one: places in millimetres (two to eight of a tower's; the node's scale says how many),
// normals in 24 steps a side (stream.js brings them to length), a surface's coordinates and the tints as kit.json `grain`
// says (so many to one). Shapes lie one behind another, some fifty to a view, so the description stays short; three's
// loader unpacks a view in one go.
const GRAIN = { tile: 256, atlas: 4096, color: 42 };
// (rooms, however large, and the town's great houses: a paper on a desk, the dial of a clock, a picture painted on a wall lie
// closer on what bears them than a tower's grain would keep apart)
const ROOM = /_in(_[a-z]\w*)?$|^(civ|care|mark|rail|wat)_/;
function glb(list) {
  const j = { asset: { version: '2.0', generator: 'scripts/plain/pack.mjs' }, extensionsUsed: ['KHR_mesh_quantization', 'KHR_meshopt_compression'], extensionsRequired: ['KHR_mesh_quantization', 'KHR_meshopt_compression'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }, { byteLength: 0, extensions: { KHR_meshopt_compression: { fallback: true } } }] };
  const packed = []; let at = 0, whole = 0;
  const view = (chunks, stride, mode) => {
    const n = chunks.reduce((a, c) => a + c.byteLength, 0), raw = new Uint8Array(n); let o = 0; for (const c of chunks) { raw.set(new Uint8Array(c.buffer, c.byteOffset, c.byteLength), o); o += c.byteLength; }
    const count = n / stride, data = mode === 'TRIANGLES' ? MeshoptEncoder.encodeIndexBuffer(raw, count, stride) : MeshoptEncoder.encodeVertexBufferLevel(raw, count, stride, 3, 1), pad = (4 - data.length % 4) % 4;
    j.bufferViews.push({ buffer: 1, byteOffset: whole, byteLength: n, ...(mode === 'TRIANGLES' ? {} : { byteStride: stride }), extensions: { KHR_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: data.length, byteStride: stride, count, mode } } });
    packed.push(Buffer.from(data), Buffer.alloc(pad)); at += data.length + pad; whole += n + (4 - n % 4) % 4; return j.bufferViews.length - 1;
  };
  for (let k = 0; k < list.length; k += 48) {
    const some = list.slice(k, k + 48), P = [], N = [], U = [], C = [], L = [], I = [[], []], from = j.accessors.length; let v = 0; const i0 = [0, 0];
    for (const { name, lod, set, size, g } of some) {
      const V = g.p.length / 3, grain = size > 12 && size < 60 && ROOM.test(name) ? 512 : size > 25 ? 128 : size > 12 ? 256 : size > 3 ? 512 : 1024, big = V > 65535 ? 1 : 0, p = new Int16Array(V * 4), n = new Int8Array(V * 4), u = new Int16Array(V * 2), c = new Uint8Array(V * 4), l = new Uint8Array(V * 4), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      // (a tiled surface may be pushed along by whole repeats: brought near nothing, its numbers stay small)
      const push = [0, 1].map(q => { if (set === 'atlas') return 0; let a = 1e9, b = -1e9; for (let e = 0; e < V; e++) { a = Math.min(a, g.uv[e * 2 + q]); b = Math.max(b, g.uv[e * 2 + q]); } if ((b - a) * GRAIN.tile > 65000) warn(name, 'its surface repeats too often for whole numbers'); return Math.round((a + b) / 2); });
      for (let e = 0; e < V; e++) {
        for (let q = 0; q < 3; q++) { const x = p[e * 4 + q] = Math.round(g.p[e * 3 + q] * grain); lo[q] = Math.min(lo[q], x); hi[q] = Math.max(hi[q], x); n[e * 4 + q] = Math.round(g.n[e * 3 + q] * 24); }
        for (let q = 0; q < 2; q++) u[e * 2 + q] = Math.round((g.uv[e * 2 + q] - push[q]) * GRAIN[set]); for (let q = 0; q < 4; q++) c[e * 4 + q] = Math.round(Math.min(1, Math.max(0, g.c[e * 4 + q])) * GRAIN.color);
        l[e * 4] = g.l[e * 2]; l[e * 4 + 1] = Math.round(Math.min(1, Math.max(0, g.l[e * 2 + 1])) * 15) * 17;
      }
      const A = (view, off, type, componentType, count, more) => j.accessors.push({ bufferView: view, ...(off ? { byteOffset: off } : {}), componentType, count, type, ...more }) - 1;       // (views are numbered below)
      const attributes = { POSITION: A(0, v * 8, 'VEC3', 5122, V, { min: lo, max: hi }), NORMAL: A(1, v * 4, 'VEC3', 5120, V), TEXCOORD_0: A(2, v * 4, 'VEC2', 5122, V), COLOR_0: A(3, v * 4, 'VEC4', 5121, V), _LAYER: A(4, v * 4, 'VEC2', 5121, V) }, indices = A(5 + big, i0[big], 'SCALAR', big ? 5125 : 5123, g.i.length);
      P.push(p); N.push(n); U.push(u); C.push(c); L.push(l); I[big].push(big ? Uint32Array.from(g.i) : Uint16Array.from(g.i)); v += V; i0[big] += g.i.length * (big ? 4 : 2);
      j.meshes.push({ primitives: [{ attributes, indices }] }); j.scenes[0].nodes.push(j.nodes.push({ name: `${name}@${lod}#${set}`, scale: [1 / grain, 1 / grain, 1 / grain], mesh: j.meshes.length - 1 }) - 1);
    }
    const views = [view(P, 8, 'ATTRIBUTES'), view(N, 4, 'ATTRIBUTES'), view(U, 4, 'ATTRIBUTES'), view(C, 4, 'ATTRIBUTES'), view(L, 4, 'ATTRIBUTES'), I[0].length ? view(I[0], 2, 'TRIANGLES') : -1, I[1].length ? view(I[1], 4, 'TRIANGLES') : -1];
    for (let a = from; a < j.accessors.length; a++) j.accessors[a].bufferView = views[j.accessors[a].bufferView];
  }
  j.buffers[0].byteLength = at; j.buffers[1].byteLength = whole;
  let text = Buffer.from(JSON.stringify(j)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16); mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4, 'latin1');
  return Buffer.concat([head, text, mid, ...packed]);
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'kit.glb'), glb(shapes));
// The same without the finest level of whatever has a coarser one: the lowest quality never draws those (phones load this one).
fs.writeFileSync(path.join(OUT, 'kit_lo.glb'), glb(shapes.filter(s => s.lod || report[s.name].length < 2)));
const rows = o => '{\n' + Object.keys(o).sort().map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(o[k])}`).join(',\n') + '\n }';
const named = list => PLAIN ? list : list.map(s => (home(s) || REALM) + '/' + s), metal = Object.fromEntries(Object.entries(METAL).filter(([s]) => tile.includes(s)));
fs.writeFileSync(path.join(OUT, 'kit.json'), `{\n "layers": {\n  "tile": ${JSON.stringify(named(tile))},\n  "atlas": ${JSON.stringify(named(atlas))}\n },${PLAIN ? '' : `\n "metal": ${JSON.stringify(metal)},`}\n "parts": ${rows(report)},\n "off": ${rows(off)},\n "grain": ${JSON.stringify(GRAIN)},\n "lo": true\n}\n`);
const kb = f => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB', total = [0, 1, 2].map(l => Object.values(report).reduce((n, t) => n + (t[l] || 0), 0));
console.log(Object.keys(report).length, 'parts', kb('kit.glb'), '(phones ' + kb('kit_lo.glb') + ')', total.map(n => (n / 1000).toFixed(0) + 'k').join(' / '), 'triangles, atlas', atlas.join(' ') || 'none');
if (!quiet) for (const [n, t] of Object.entries(report)) console.log(' ', n.padEnd(22), t.join(' / ').padEnd(20), off[n].map(v => v + ' cm').join(' / '));
if (fs.statSync(path.join(OUT, 'kit.glb')).size > 14 * 1048576) warn('kit.glb', 'is over 14 MB: a world should be there within seconds, and over 16 server.js neither compresses nor stamps files that big (MAX_CACHED_FILE)');
if (warnings.length) console.log('\nLook at these:\n  ' + warnings.join('\n  '));
if (!only.length) { const none = [...ROWS.keys()].filter(n => !report[n]); if (none.length) console.log(`\nStill plain blocks (${none.length}): ` + none.join(' ')); }
