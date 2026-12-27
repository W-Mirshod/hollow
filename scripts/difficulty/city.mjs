// The night town for the ruler (measure.mjs): the real town and all ten errands, from the bus to the helicopter, down through
// the hatches and up again, into a lit house whenever the roll is called. The main fight is the mast's call and the flares.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { D, need, ROOT } from './game.mjs';
import { party } from './player.mjs';
import { ways, storyClock } from './ways.mjs';
globalThis.self ??= globalThis; self.HollowCreatureAI = need('./creature-ai.js');
const C = need('./city.js'), P = need('./town/all.js'), three = async f => import(pathToFileURL(path.join(ROOT, 'node_modules/three/build', f)).href);
const DT = 1 / 20, TOO_LONG = 2400, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), under = P.isUnder;
// Nothing to look at and nothing to hear: whatever is asked of it is itself again.
const nothing = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'length' ? 0 : nothing(), apply: () => nothing(), construct: () => nothing(), set: () => true });
const now = { low: false, tier: D.PLAIN, at: { x: 0, y: 0, z: 0, yaw: 0 } }; let level = null;
async function town() {
  if (level) return level; const quiet = [console.warn, console.info]; console.warn = console.info = () => {};
  const THREE = await three('three.webgpu.js'), TSL = await three('three.tsl.js'), scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0, .01);
  globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => nothing(), style: {} }) }; globalThis.location ??= { href: 'http://127.0.0.1/' };
  level = C.create({ THREE, TSL, scene, camera: new THREE.PerspectiveCamera(70, 1.6, .1, 200), renderer: { toneMappingExposure: 1 }, sky: { visible: true }, lights: { hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight() }, lin: c => new THREE.Color(c), untone: c => new THREE.Color(c), physical: l => l, setLight() {},
    label: () => new THREE.Mesh(), quality: () => now.low ? 'low' : 'high', audio: () => null, voice() {}, local: () => now.at, banner() {}, msg() {}, shake() {}, blood() {}, onKill() {}, myId: () => 'me', names: () => ['Ana'], hurt() {}, tier: () => now.tier });
  level.guest(false); level.build(1); level.show(); await level.load(); [console.warn, console.info] = quiet; return level;
}
// The same town with every door open: the ways through it, above and below. (A shut door is opened by whoever comes to it.)
let last = null;
export function map(seed) {
  if (last && last.seed === seed) return last; const w = P.world(seed), S = C.plot(seed, w), all = [S.START || C.START, S.map, S.key, S.breaker, S.mast, S.pad, ...S.fuses, ...S.hatches, ...S.hatches.map(h => h.down)], area = list => ({ x0: Math.floor(Math.min(...list.map(v => v.x)) - 70), x1: Math.ceil(Math.max(...list.map(v => v.x)) + 70), z0: Math.floor(Math.min(...list.map(v => v.z)) - 70), z1: Math.ceil(Math.max(...list.map(v => v.z)) + 70), step: .5, house: (x, z, r) => w.clear(x, z, r) });
  const top = area(all.filter(v => !under(v.z))), low = area(all.filter(v => under(v.z))), open = (x, z) => w.clear(x, z, .32);
  for (const a of [top, low]) for (const d of w.spots('doors', (a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2, Math.hypot(a.x1 - a.x0, a.z1 - a.z0) / 2 + 60, [])) w.setSolid(d.id, false);
  const up = ways(w, open, top), down = ways(w, open, low); return last = { seed, w, way: (p, goal, reach, ahead) => (under(p.z) ? down : up)(p, goal, reach, ahead) };
}
export async function run({ tier = D.PLAIN, seed = 1, players = 1, low = false, skill, kit }) {
  const c = await town(), clock = storyClock();
  try {
    now.low = low; now.tier = tier; now.at.x = C.START.x; now.at.z = C.START.z; const free = map(seed), { way } = free; c.build(seed);
    const S = c.layout(), world = c.world, seen = new Map(), known = new Set(), foes = [], spots = new Map(), errand = b => b.errand ||= { hatch: null, to: null, home: null, hear: 0 };
    const us = party({ tier, seed, players, skill, kit, some: .5, at: i => ({ x: C.START.x + i * .8, z: C.START.z - i * .5 }), supplies: { ammo: S.ammo.slice(0, 10), lasers: S.lasers.slice(0, 2) } }), cap = D.crowd(tier, (low ? 6 : 8) + Math.min(2, players - 1), low, players);
    now.at = us.bots[0]; const main = () => c.state.stage === 'call' || c.state.stage === 'evac';
    // From where a thing can be taken: the open spot nearest to it that is in the same room.
    function by(id, thing, p) {
      const s = spots.get(id); if (s) return s; const st = { ...c.state, breaker: id === 'breaker' ? 0 : 1, map: 0, key: 0, fuses: [0, 0, 0, 0], flares: [0, 0, 0], stage: id.startsWith('flare') ? 'evac' : 'search' }, q = { x: 0, z: 0 };
      if (id === 'mast') return S.mast.use; for (let r = .2; r < 1.75; r += .2) for (let a = 0; a < 16; a++) { q.x = thing.x + Math.sin(a * .3927) * r; q.z = thing.z + Math.cos(a * .3927) * r; if (!free.w.clear(q.x, q.z, .32) || C.usable(S, st, free.w, q, null, id) !== id || way(p, q).left > 6e4) continue; spots.set(id, { x: q.x, z: q.z }); return spots.get(id); }
      return thing;
    }
    // What this one does next: [what to use there, where it is].
    function next(b, i) {
      const st = c.state; if (st.stage === 'evac') { const f = S.flares.filter(f => !st.flares[f.id]); return f.length ? [`flare:${f[i % f.length].id}`, f[i % f.length]] : [null, S.pad]; } if (st.stage !== 'search') return [null, S.mast.use];
      if (!st.map) return ['map', S.map]; if (!st.fuses[0]) return st.key ? ['fuse:0', S.fuses[0]] : ['key', S.key]; if (!st.fuses[1]) return ['fuse:1', S.fuses[1]]; if (!st.breaker) return ['breaker', S.breaker];
      const deep = [2, 3].filter(k => !st.fuses[k]); return deep.length ? [`fuse:${deep[i % deep.length]}`, S.fuses[deep[i % deep.length]]] : ['mast', S.mast.use];
    }
    const o = { way, sees: (a, b) => under(a.z) === under(b.z) && c.nav.sees(a, b), hit: (e, d) => c.hit(e, d, null), blast: (x, z, r) => c.laser(x, z, r), hold: null, race: false,
      walk(p, to, far) {
        const d = dist(p, to) || 1; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; world.resolve(p, .32);
        if (p.jam > .2) for (const v of C.doorsNear(world, p.x, p.z, 3)) if (!c.state.doors.get(v.id) && !C.lockedDoor(S, c.state, v.id) && Math.hypot(C.midX(v) - p.x, C.midZ(v) - p.z) < C.USE_REACH) { c.use('door:' + v.id); p.jam = 0; break; }
      } };
    let won = false, masks = [];
    while (us.t < TOO_LONG && !us.over && !won) {
      const st = c.state; clock.tick(DT); foes.length = 0; let up = 0; for (const e of c.enemies()) { if (!known.has(e.id)) { known.add(e.id); const shed = masks.some(m => dist(m, e.pos) < 1); us.born(shed ? 1e6 : e.pos.x, e.pos.z, e.boss, main()); }   // (out of a Mimic's body: it was there already)
        if (!e.boss) up++; if (e.state !== 'rise') foes.push({ x: e.pos.x, z: e.pos.z, e, boss: e.boss }); }
      masks = c.bodies().filter(e => e.type === 'mimic').map(e => ({ x: e.pos.x, z: e.pos.z }));
      us.bots.forEach((b, i) => {
        const w = errand(b); if (!b.stands) { b.act(DT, b, 1, foes, o); return; } let [id, thing] = next(b, i), goal = id ? by(id, thing, b) : thing, stay = id ? .35 : 2.5; o.hold = null; o.race = false; const fallen = us.fallen(b), mate = fallen && under(fallen.z) === under(b.z);
        if (st.stage === 'call') o.hold = { x: S.mast.x, z: S.mast.z, r: 13 }; else if (st.stage === 'evac' && !id) { stay = 1.5; o.hold = { x: S.pad.x, z: S.pad.z, r: C.PAD_R - .6 }; }
        if (mate) { goal = fallen; stay = 1.4; us.lift(b, fallen, DT); }
        else if (under(goal.z) !== under(b.z)) {       // through the hatch that is nearest to both
          const below = under(b.z); if (!w.hatch || w.below !== below || w.to !== id) { w.below = below; w.to = id; let bd = 1e9; for (const h of S.hatches) { const v = dist(b, below ? h.down : h) + dist(below ? h : h.down, goal); if (v < bd) { bd = v; w.hatch = h; } } }
          const h = w.hatch, here = below ? h.down : h, use = (below ? 'up:' : 'down:') + h.id; goal = here; stay = .5; if (dist(b, here) < C.USE_REACH * .85) { const to = c.use(use); if (to) { b.x = to.x; b.z = to.z; world.resolve(b, .34); to.done(); b.jam = 0; b.mark = null; return; } }
        } else if (id && C.usable(S, st, world, b, null, id) === id) c.use(id);
        // The siren: into the nearest house with a light in it, if there is still the time, and there it waits.
        if (st.roll.open > 0 && !under(b.z)) {
          w.hear += DT; if (w.hear > 2 && !w.home) { let bd = st.roll.open * 5; w.home = 'none'; for (const l of C.litNear(world, b.x, b.z, 90).sort((p, q) => dist({ x: p.house[0], z: p.house[1] }, b) - dist({ x: q.house[0], z: q.house[1] }, b)).slice(0, 4)) { const at = { x: l.house[0], z: l.house[1], l }, v = way(b, at).left; if (v < bd) { bd = v; w.home = at; } } }
          if (w.home && w.home !== 'none') { if (world.strength(w.home.l) <= .3) { w.home = null; } else { const inside = C.inLight(world, b); goal = inside ? b : w.home; stay = .6; o.hold = inside ? { x: w.home.x, z: w.home.z, r: 3 } : null; } }
        } else { w.home = null; w.hear = 0; }
        b.act(DT, goal, stay, foes, o);
      });
      c.nav.settle(); c.update(DT, { viewer: us.bots[0], local: null, authoritative: true, players, targets: us.targets, pace: tier.speed, tier });
      // Blows land as in create(): on whoever is in reach when the arm falls.
      for (const e of c.bodies()) { const was = seen.get(e) || 0; if (e.attackN === was) continue; seen.set(e, e.attackN); if (e.state !== 'attack' || e.type === 'mimic') continue; const K = C.KINDS[e.type]; for (const b of us.targets) if (under(b.z) === under(e.pos.z) && dist(b, e.pos) < K.reach + .55) b.blow(e.stats.damage / ((K.blows || [0, 0]).length - 1), e.type); }
      const boss = c.bodies().find(e => e.boss); us.chief(boss); if (boss && boss.state === 'down' && !us.book.boss) us.book.boss = us.book.bossT;
      if (process.env.DBG && Math.floor(us.t / 10) !== Math.floor((us.t + DT) / 10)) console.log(us.t | 0, us.bots.map(b => [b.x.toFixed(1), b.z.toFixed(1), b.health | 0, b.rounds | 0, b.jam.toFixed(1)]).join(' '), st.stage, next(us.bots[0], 0)[0], st.roll.open | 0, up, foes.map(f => dist(f, us.bots[0]) | 0).join());
      us.step(DT, up, cap, main(), boss && !us.book.boss); if (st.stage === 'gone' && st.aboard.length) { won = true; for (const b of us.bots) if (st.aboard.includes(String(b.id))) b.out = us.t; }
    }
    return us.result(won, { got: c.state.stage === 'search' ? next(us.bots[0], 0)[0] : c.state.stage });
  } finally { clock.end(); }
}
