// The Hollow Heart: what the builders made, made light enough to be sent. Between build/*.mjs and scripts/plain/pack.mjs:
//   PLAIN_REALM=abyss node scripts/abyss/slim.mjs [part ...]          abyss-parts/ -> abyss-slim/
//   PLAIN_REALM=abyss PLAIN_PARTS=/home/user/abyss-slim node scripts/plain/pack.mjs
// Each part's finest level is thinned to what a thing of its size needs (MOST below; KEEP for those that earn more), a second
// or third level made by hand is thinned with it, surfaces too rare to be worth a layer in a phone's memory become the one
// most like them (LIKE: the tint makes up for the difference), and what is rounded to a grain nobody sees packs better.
import fs from 'node:fs'; import path from 'node:path'; import { fork } from 'node:child_process';
import { core, io, sharp, MeshoptSimplifier, PARTS_DIR, REPO, country } from '../plain/tools.mjs';
import { TILE } from './kit.mjs';

const OUT = process.env.PLAIN_SLIM || path.join(path.dirname(PARTS_DIR), 'abyss-slim'), LIKE = { slate: 'stone', wall: 'stone', brick: 'stone', earth: 'rock' };
const MOST = m => m > 25 ? 2600 : m > 12 ? 2050 : m > 5.5 ? 1350 : m > 3 ? 920 : m > 1.5 ? 700 : m > .7 ? 400 : 240;
// What is met face to face, in a story beat or at every step.
const KEEP = { bone_house: 1.7, bone_tower: 1.4, bone_tomb: 1.4, skull_pillar: 1.6, skull_arch: 1.5, skull_arcade: 1.4, narthex_portal: 1.5, narthex_front: 1.4, narthex_leaf_l: 1.3, narthex_leaf_r: 1.3, altar_ash: 1.4, altar_chains: 1.3, altar_whispers: 1.5, altar_drowned: 1.5, bone_chandelier: 1.3, wax_altar: 1.4, wax_figure_a: 1.3, wax_figure_b: 1.3, wax_figure_c: 1.3,
  chandelier: 1.5, great_bell: 1.6, eye_socket: 1.5, eye_ball: 1.6, throat_maw: 1.5, mouth_tongue: 1.3, mouth_jaw: 1.4, portal_saints: 1.7, conductor: 2.6, organist: 1.8, narthex_dead_l: 1.9, narthex_dead_r: 1.9, narthex_dead_sit: 1.6, giant_king: 1.6, ash_keep: 1.3, belfry_drowned: 1.3, belfry_whispers: 1.2, chains_tower: 1.4, climb_stair: 1.3, tree_hands: 1.6, wax_hand: 1.6, skull_giant: 1.5, skull_wall: 1.4, skull_wall_low: 1.4, skull: 1.3, skull_heap: 1.4, nave_rib: 1.2, tooth_small: 1.1 };

const mean = async s => { for (const d of ['abyss', 'plain']) { const f = path.join(REPO, 'public/textures', d, s, 'c-1024.webp'); if (fs.existsSync(f)) return (await sharp(f).stats()).channels.slice(0, 3).map(c => ((c.mean / 255 + .055) / 1.055) ** 2.4); } throw new Error('no surface ' + s); };
const WIDE = [['p', 3], ['n', 3], ['uv', 2], ['c', 4], ['w', 1]], near = (v, k) => Math.round(v * k) / k;

// One level: its surfaces together, each corner with the number of its own.
function read(node, swap) {
  const g = { p: [], n: [], uv: [], c: [], w: [], l: [], i: [] }, names = [];
  for (const pr of node.getMesh().listPrimitives()) {
    const was = pr.getMaterial()?.getName() || 'stone', like = swap[was], s = like ? like.to : was; let k = names.indexOf(s); if (k < 0) k = names.push(s) - 1;
    const base = g.p.length / 3, A = q => pr.getAttribute(q)?.getArray(), P = A('POSITION'), N = A('NORMAL'), U = A('TEXCOORD_0'), C = A('COLOR_0'), W = A('_SWAY'), tint = like ? like.tint : [1, 1, 1], laid = like ? like.laid : 1;
    for (let v = 0; v < P.length / 3; v++) {
      g.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); g.n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); g.uv.push(U ? U[v * 2] * laid : 0, U ? U[v * 2 + 1] * laid : 0); g.l.push(k); g.w.push(W ? W[v] : 0);
      for (let q = 0; q < 3; q++) g.c.push(C ? Math.min(1, C[v * 4 + q] * tint[q]) : .5 * tint[q]); g.c.push(C ? C[v * 4 + 3] : 0);
    }
    for (const v of pr.getIndices().getArray()) g.i.push(v + base);
  }
  return { g, names };
}
function weld(g) {
  const map = new Map(), o = { p: [], n: [], uv: [], c: [], w: [], l: [], i: [] };
  const at = v => {
    let k = g.l[v] + ''; for (const [f, n, r] of [['p', 3, 2e3], ['n', 3, 24], ['uv', 2, 256], ['c', 4, 40], ['w', 1, 16]]) for (let q = 0; q < n; q++) k += ' ' + Math.round(g[f][v * n + q] * r);
    let j = map.get(k); if (j === undefined) { j = o.l.length; map.set(k, j); for (const [f, n] of WIDE) for (let q = 0; q < n; q++) o[f].push(g[f][v * n + q]); o.l.push(g.l[v]); } return j;
  };
  for (let t = 0; t < g.i.length; t += 3) { const a = at(g.i[t]), b = at(g.i[t + 1]), c = at(g.i[t + 2]); if (a !== b && b !== c && c !== a) o.i.push(a, b, c); } return o;
}
// Thinned to about `want` triangles, never straying more than `error` of its size; the border between two surfaces holds.
function thin(src, want, error) {
  const g = weld(src), n = g.i.length / 3; if (n <= want * 1.12) return g;
  const V = g.l.length, p = Float32Array.from(g.p), W = 8, at = new Float32Array(V * W), lock = new Uint8Array(V), place = new Map();
  for (let v = 0; v < V; v++) {
    for (let k = 0; k < 3; k++) { at[v * W + k] = g.n[v * 3 + k]; at[v * W + 3 + k] = g.c[v * 4 + k]; } at[v * W + 6] = g.uv[v * 2]; at[v * W + 7] = g.uv[v * 2 + 1];
    const k = Math.round(p[v * 3] * 2e3) + ' ' + Math.round(p[v * 3 + 1] * 2e3) + ' ' + Math.round(p[v * 3 + 2] * 2e3), q = place.get(k); if (!q) place.set(k, { l: g.l[v], mixed: false, list: [v] }); else { q.list.push(v); if (q.l !== g.l[v]) q.mixed = true; }
  }
  for (const q of place.values()) if (q.mixed) for (const v of q.list) lock[v] = 2;
  const idx = Uint32Array.from(g.i); let count = idx.length;
  // (gently first; only what will not give way is asked harder)
  for (const [w, e, flags] of [[1, 1, ['Permissive', 'Regularize']], [.35, 1.6, ['Permissive', 'Prune']]]) { if (count / 3 <= want * 1.25) break; [count] = MeshoptSimplifier.simplifyWithUpdate(idx.subarray(0, count), p, 3, at, W, [.3, .3, .3, .25, .25, .25, .01, .01].map(x => x * w), lock, Math.round(want) * 3, error * e, flags); }
  if (count < 12) return g;
  const o = { ...g, p: Array.from(p), n: g.n.slice(), c: g.c.slice(), uv: g.uv.slice(), i: Array.from(idx.subarray(0, count)) };
  for (let v = 0; v < V; v++) {
    const x = at[v * W], y = at[v * W + 1], z = at[v * W + 2], l = Math.hypot(x, y, z) || 1; o.n[v * 3] = x / l; o.n[v * 3 + 1] = y / l; o.n[v * 3 + 2] = z / l;
    for (let k = 0; k < 3; k++) o.c[v * 4 + k] = Math.min(1, Math.max(0, at[v * W + 3 + k])); o.uv[v * 2] = at[v * W + 6]; o.uv[v * 2 + 1] = at[v * W + 7];
  }
  return straight(o);
}
// A corner whose normal looks away from its face gets the face's own.
function straight(g) {
  const o = { ...g, i: [] }, P = v => [g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]];
  for (let t = 0; t < g.i.length; t += 3) {
    const [a, b, c] = [P(g.i[t]), P(g.i[t + 1]), P(g.i[t + 2])], u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]), f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...f); if (l < 1e-10) continue;
    for (let k = 0; k < 3; k++) {
      const v = g.i[t + k]; if ((f[0] * g.n[v * 3] + f[1] * g.n[v * 3 + 1] + f[2] * g.n[v * 3 + 2]) / l > .2) { o.i.push(v); continue; }
      o.i.push(o.l.length); for (const [q, n] of WIDE) for (let j = 0; j < n; j++) o[q].push(q === 'n' ? f[j] / l : g[q][v * n + j]); o.l.push(g.l[v]);
    }
  }
  return o;
}

// Corners in one place that look nearly the same way with nearly the same tint become one: a seam nobody sees costs a corner.
function close(g) {
  const V = g.l.length, at = new Map(), to = new Int32Array(V), n = g.n.slice(), c = g.c.slice();
  for (let v = 0; v < V; v++) {
    const k = [0, 1, 2].map(q => Math.round(g.p[v * 3 + q] * 2e3)).join() + '|' + Math.round(g.uv[v * 2] * 128) + ',' + Math.round(g.uv[v * 2 + 1] * 128) + '|' + g.l[v]; let list = at.get(k); if (!list) at.set(k, list = []);
    const one = list.find(o => g.n[v * 3] * o.n[0] + g.n[v * 3 + 1] * o.n[1] + g.n[v * 3 + 2] * o.n[2] > .84 * Math.hypot(...o.n) && [0, 1, 2, 3].every(q => Math.abs(g.c[v * 4 + q] - g.c[o.v * 4 + q]) < .07));
    if (one) { to[v] = one.v; one.m++; for (let q = 0; q < 3; q++) one.n[q] += g.n[v * 3 + q]; for (let q = 0; q < 4; q++) one.c[q] += g.c[v * 4 + q]; } else { to[v] = v; list.push({ v, m: 1, n: [0, 1, 2].map(q => g.n[v * 3 + q]), c: [0, 1, 2, 3].map(q => g.c[v * 4 + q]) }); }
  }
  for (const list of at.values()) for (const o of list) { const l = Math.hypot(...o.n) || 1; for (let q = 0; q < 3; q++) n[o.v * 3 + q] = o.n[q] / l; for (let q = 0; q < 4; q++) c[o.v * 4 + q] = o.c[q] / o.m; }
  return { ...g, n, c, i: g.i.map(v => to[v]) };
}

async function slim(name, size, swap) {
  const src = await io().read(path.join(PARTS_DIR, name + '.glb')), doc = new core.Document().setLogger(new core.Logger(core.Verbosity.WARN)), buf = doc.createBuffer(), scene = doc.createScene(), mats = new Map(), tris = []; let first = 0;
  const nodes = src.getRoot().listNodes().map(n => [/@(\d)$/.exec(n.getName()), n]).filter(([m, n]) => m && n.getMesh()).sort((a, b) => a[0][1] - b[0][1]);
  for (const [m, node] of nodes) {
    const lod = +m[1], { g, names } = read(node, swap), had = g.i.length / 3;
    const want = lod === 0 ? MOST(size) * (KEEP[name] || 1) : first * [0, .3, .085][lod], o = close(thin(g, Math.max(want, 24), lod === 0 ? .006 : lod === 1 ? .02 : .06)), n = o.i.length / 3; if (lod === 0) first = n;
    tris.push(had + '>' + n); const id = name + '@' + lod, mesh = doc.createMesh(id);
    for (let k = 0; k < names.length; k++) {
      const map = new Map(), out = { p: [], n: [], uv: [], c: [], w: [] }, idx = []; for (let t = 0; t < o.i.length; t += 3) if (o.l[o.i[t]] === k) for (let q = 0; q < 3; q++) { const v = o.i[t + q]; let j = map.get(v); if (j === undefined) { j = map.size; map.set(v, j); for (const [f, w] of WIDE) for (let e = 0; e < w; e++) out[f].push(o[f][v * w + e]); } idx.push(j); }
      if (!idx.length) continue; const A = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf); if (!mats.has(names[k])) mats.set(names[k], doc.createMaterial(names[k]));
      const pr = doc.createPrimitive().setMaterial(mats.get(names[k])).setIndices(A('SCALAR', Uint32Array.from(idx))).setAttribute('POSITION', A('VEC3', Float32Array.from(out.p))).setAttribute('NORMAL', A('VEC3', Float32Array.from(out.n, v => near(v, 32)))).setAttribute('TEXCOORD_0', A('VEC2', Float32Array.from(out.uv, v => near(v, 256)))).setAttribute('COLOR_0', A('VEC4', Float32Array.from(out.c, v => near(v, 51))));
      if (out.w.some(v => v)) pr.setAttribute('_SWAY', A('SCALAR', Float32Array.from(out.w))); mesh.addPrimitive(pr);
    }
    scene.addChild(doc.createNode(id).setMesh(mesh));
  }
  await io().write(path.join(OUT, name + '.glb'), doc); return tris;
}

const only = process.argv.slice(2).filter(a => !a.startsWith('--')), rows = country().PARTS, all = fs.readdirSync(PARTS_DIR).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)).filter(n => !only.length || only.includes(n));
if (process.send) {
  const swap = {}; for (const [a, b] of Object.entries(LIKE)) { const x = await mean(a), y = await mean(b); swap[a] = { to: b, tint: x.map((v, k) => v / y[k]), laid: TILE[a] / TILE[b] }; }
  process.on('message', async n => { if (!n) process.exit(0); let t; try { t = await slim(n, Math.max(...(rows.get(n)?.size || [3])), swap); } catch (e) { t = ['FAILED ' + e.message]; } process.send([n, t]); }); process.send(null);
} else {
  fs.mkdirSync(OUT, { recursive: true }); let next = 0, done = 0; const log = [];
  await Promise.all([0, 1, 2, 3].map(() => new Promise(ok => { const p = fork(new URL(import.meta.url).pathname, ['--worker'], { stdio: 'inherit' }); p.on('message', m => { if (m) { log.push(m); done++; } p.send(all[next++] || null); }); p.on('exit', ok); })));
  let had = 0, now = 0; for (const [n, t] of log.sort((a, b) => a[0] < b[0] ? -1 : 1)) { if (/FAILED/.test(t[0])) { console.log(n, t[0]); continue; } const [a, b] = t[0].split('>').map(Number); had += a; now += b; if (only.length || b > 3 * MOST(Math.max(...(rows.get(n)?.size || [3])))) console.log(n.padEnd(22), t.join('  ')); }
  console.log(done, 'parts, finest level', had, '->', now, 'triangles in', OUT);
}
