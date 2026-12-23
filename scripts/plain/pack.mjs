// The Hollow: packs the plain's parts (one GLB each, from build/*.mjs and scans.mjs) into what the game loads:
//   public/models/plain/kit.glb    every shape, node '<part>@<lod>#<tile|atlas>', meshopt-compressed
//   public/models/plain/kit.json   { layers: { tile: [names], atlas: [names] }, parts: { name: [triangles a lod] } }
// A part file's nodes are '<part>@<lod>'; levels of detail it does not bring are thinned from its finest. Its materials name
// their surface: a tileable one (kit.mjs TILE) or an atlas skin (textures/plain/<skin>/).
//
// usage: node scripts/plain/pack.mjs [part ...]     (PLAIN_OUT: where to, default public/models/plain; PLAIN_PARTS: from where)
import fs from 'node:fs';
import path from 'node:path';
import { core, functions, io, MeshoptSimplifier, MeshoptEncoder, PARTS_DIR, REPO } from './tools.mjs';
import { TILE } from './kit.mjs';

const OUT = process.env.PLAIN_OUT || path.join(REPO, 'public/models/plain'), only = process.argv.slice(2);
const LODS = [[.26, .03, 40], [.06, .12, 12]];      // the second and third level: share of the triangles, error allowed, at least so many
const tile = Object.keys(TILE), atlas = [], files = fs.readdirSync(PARTS_DIR).filter(f => f.endsWith('.glb') && (!only.length || only.includes(f.slice(0, -4)))).sort();

const doc = new core.Document(), buf = doc.createBuffer(), scene = doc.createScene(), report = {};
const blank = () => ({ p: [], n: [], uv: [], c: [], l: [], i: [] });
// One level of detail read into two piles: tileable surfaces and atlas skins.
function read(node) {
  const out = { tile: blank(), atlas: blank() };
  for (const pr of node.getMesh().listPrimitives()) {
    const name = pr.getMaterial()?.getName() || 'stone', set = name in TILE ? 'tile' : 'atlas', list = set === 'tile' ? tile : atlas; if (!list.includes(name)) list.push(name);
    const layer = list.indexOf(name), g = out[set], base = g.p.length / 3, A = k => pr.getAttribute(k), P = A('POSITION').getArray(), N = A('NORMAL').getArray(), U = A('TEXCOORD_0').getArray(), C = A('COLOR_0')?.getArray(), W = A('_SWAY')?.getArray();
    for (let v = 0; v < P.length / 3; v++) { g.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); g.n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); g.uv.push(U[v * 2], U[v * 2 + 1]); C ? g.c.push(C[v * 4], C[v * 4 + 1], C[v * 4 + 2], C[v * 4 + 3]) : g.c.push(.5, .5, .5, 0); g.l.push(layer, W ? W[v] : 0); }
    for (const v of pr.getIndices().getArray()) g.i.push(v + base);
  }
  return out;
}
function thin(g, share, error, least) {
  const n = g.i.length / 3, want = Math.max(least, Math.round(n * share)); if (n <= want * 1.2) return null;
  const p = Float32Array.from(g.p), V = p.length / 3, at = new Float32Array(V * 6);
  for (let v = 0; v < V; v++) { for (let k = 0; k < 3; k++) { at[v * 6 + k] = g.n[v * 3 + k]; at[v * 6 + 3 + k] = g.c[v * 4 + k]; } }
  let [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(g.i), p, 3, at, 6, [.25, .25, .25, .15, .15, .15], null, want * 3, error, ['Prune']);
  if (idx.length / 3 > want * 1.8) { const [rough] = MeshoptSimplifier.simplifySloppy(Uint32Array.from(g.i), p, 3, null, want * 3, error * 2.5); if (rough.length >= 12 && rough.length < idx.length) idx = rough; }
  if (idx.length < 6) return null;
  return { ...g, i: Array.from(idx) };
}
function weld(g) {                                    // drops unused vertices, joins equal ones, orders for the GPU's cache
  const map = new Map(), o = blank();
  for (const v of g.i) {
    const key = [g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]].map(x => Math.round(x * 2e3)) + '|' + [g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2]].map(x => Math.round(x * 60)) + '|' + [g.uv[v * 2], g.uv[v * 2 + 1]].map(x => Math.round(x * 1e3)) + '|' + g.l[v * 2] + '|' + g.c.slice(v * 4, v * 4 + 4).map(x => Math.round(x * 60));
    let j = map.get(key); if (j === undefined) { j = o.p.length / 3; map.set(key, j); for (const [k, n] of [['p', 3], ['n', 3], ['uv', 2], ['c', 4], ['l', 2]]) for (let q = 0; q < n; q++) o[k].push(g[k][v * n + q]); } o.i.push(j);
  }
  const [remap, unique] = MeshoptEncoder.reorderMesh(Uint32Array.from(o.i), true, false), r = blank(); r.i = o.i.map(v => remap[v]);
  for (const [k, n] of [['p', 3], ['n', 3], ['uv', 2], ['c', 4], ['l', 2]]) { r[k] = new Array(unique * n); for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) for (let q = 0; q < n; q++) r[k][remap[v] * n + q] = o[k][v * n + q]; }
  return r;
}
for (const f of files) {
  const name = f.slice(0, -4), src = await io().read(path.join(PARTS_DIR, f)), lods = [];
  for (const n of src.getRoot().listNodes()) { const m = /@(\d)$/.exec(n.getName()); if (m && n.getMesh()) lods[+m[1]] = read(n); }
  if (!lods[0]) { console.warn(name, 'has no @0: skipped'); continue; }
  report[name] = [];
  let last = lods[0];
  for (let lod = 0; lod < 3; lod++) {
    let now = lods[lod];
    if (!now) {
      const [share, error, least] = LODS[lod - 1], t = thin(lods[0].tile, share, error, least), a = thin(lods[0].atlas, share, error, least);
      if (!t && !a) continue;                         // already as light as can be: the level before serves
      now = { tile: t || last.tile, atlas: a || last.atlas };
    }
    last = now; let tris = 0;
    for (const set of ['tile', 'atlas']) {
      if (!now[set].i.length) continue;
      const g = weld(now[set]), V = g.p.length / 3, A = (type, arr, unit = false) => doc.createAccessor().setType(type).setArray(arr).setNormalized(unit).setBuffer(buf); tris += g.i.length / 3;
      const pr = doc.createPrimitive().setIndices(A('SCALAR', V > 65535 ? Uint32Array.from(g.i) : Uint16Array.from(g.i)))
        .setAttribute('POSITION', A('VEC3', Float32Array.from(g.p))).setAttribute('NORMAL', A('VEC3', Int8Array.from(g.n, v => Math.round(v * 127)), true)).setAttribute('TEXCOORD_0', A('VEC2', Float32Array.from(g.uv)))
        .setAttribute('COLOR_0', A('VEC4', Uint8Array.from(g.c, v => Math.round(Math.min(1, Math.max(0, v)) * 255)), true)).setAttribute('_LAYER', A('VEC2', Float32Array.from(g.l, (v, k) => k & 1 ? Math.round(v * 16) / 16 : v)));
      const id = `${name}@${lod}#${set}`; scene.addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(pr)));
    }
    report[name][lod] = tris;
  }
  report[name] = report[name].filter(v => v);
}
await doc.transform(functions.reorder({ encoder: MeshoptEncoder, target: 'size' }));
doc.createExtension((await import('./tools.mjs')).ALL_EXTENSIONS.find(e => e.EXTENSION_NAME === 'EXT_meshopt_compression')).setRequired(true).setEncoderOptions({ method: 'quantize' });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'kit.glb'), await io().writeBinary(doc));
fs.writeFileSync(path.join(OUT, 'kit.json'), JSON.stringify({ layers: { tile, atlas }, parts: report }) + '\n');
console.log(files.length, 'parts', (fs.statSync(path.join(OUT, 'kit.glb')).size / 1024).toFixed(0) + ' KB', 'atlas', atlas.join(' ') || 'none');
for (const [n, t] of Object.entries(report)) console.log(' ', n.padEnd(22), t.join(' / '));
