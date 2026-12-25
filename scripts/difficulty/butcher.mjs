// The Butcher alone against the test survivor (player.mjs), at every tier: from the call of the mast through the flares to the
// helicopter, with the town's own ground, walls and creatures, and nobody about but him and whom he calls.
//   node scripts/difficulty/butcher.mjs [--runs 20] [--players 2] [--low] [--expert] [--tier 3] [--json]
// won: somebody got away; fell: how often he was brought down, and how many seconds after his coming the first time.
import { D, need } from './game.mjs';
import { party, SKILLS } from './player.mjs';
import { ways, storyClock } from './ways.mjs';
import { pathToFileURL } from 'node:url';
const C = need('./city.js'), P = need('./town/all.js'), THREE = await import('three/webgpu'), TSL = await import('three/tsl');
const DT = 1 / 20, TOO_LONG = 300, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const nothing = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : nothing(), apply: () => nothing(), set: () => true });

// The town without a picture or a sound.
export async function town({ tier, seed, low = false, at, hurt }) {
  globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => nothing(), style: {} }) }; globalThis.location ??= { href: 'http://127.0.0.1/' };
  const said = [], color = c => new THREE.Color(c), scene = new THREE.Scene(), warn = console.warn, info = console.info; scene.fog = new THREE.FogExp2(0, .01); console.warn = console.info = () => {};
  const c = C.create({ THREE, TSL, scene, camera: new THREE.PerspectiveCamera(70, 1.6, .1, 200), renderer: { toneMappingExposure: 1 }, sky: { visible: true }, lights: { hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight() }, lin: color, untone: color, physical: l => l, setLight() {}, label: () => new THREE.Mesh(),
    quality: () => low ? 'low' : 'high', audio: () => null, voice() {}, local: () => at, banner: t => said.push(t), msg: t => said.push(t), shake() {}, blood() {}, onKill() {}, myId: () => 'me', names: () => ['Ana'], hurt, tier: () => tier });
  c.build(seed); c.show(); await c.load(); console.warn = warn; console.info = info; c.said = said; return c;
}

// Nobody stands and trades blows with him: once he is `near` metres off they run, to the most open spot about that is far from
// everything that hunts, and turn round there. Returns where to, or null while there is no need.
export function giveWay(b, boss, foes, c, home, near = 4, clear = 10) {
  if (!boss || boss.dead || !b.stands || b.spentOut || gap(b, boss.pos) > (b.flees ? clear : near) || b.flees && gap(b, b.flees) < 1.2) { b.flees = null; return null; }
  if (b.flees) return b.flees; let best = null, most = -1e9;
  for (let k = 0; k < 16; k++) for (const r of [9, 14]) {
    const p = { x: b.x + Math.cos(k * .3927) * r, z: b.z + Math.sin(k * .3927) * r }; if (!c.nav.open(p.x, p.z) || !c.nav.sees(b, p)) continue;
    let free = 20; for (const f of foes) { const u = Math.max(0, Math.min(1, ((f.x - b.x) * (p.x - b.x) + (f.z - b.z) * (p.z - b.z)) / (r * r))); free = Math.min(free, gap(f, p), 3 * Math.hypot(b.x + (p.x - b.x) * u - f.x, b.z + (p.z - b.z) * u - f.z)); } const v = free - Math.max(0, gap(p, home) - 16) * .7; if (v > most) { most = v; best = p; }
  }
  return b.flees = best;
}

export async function run({ tier = D.PLAIN, seed = 1, players = 1, low = false, skill } = {}) {
  const at = { x: 0, y: 0, z: 0, yaw: 0 }, blows = [], clock = storyClock();
  try {
    const c = await town({ tier, seed, low, at, hurt: (e, d) => blows.push([e, d]) }), S = c.layout(), M = S.mast.use, seen = new Map();
    const us = party({ tier, seed, players, skill, some: .5, supplies: { ammo: S.ammo, lasers: S.lasers }, at: i => ({ x: M.x + i * 1.2, z: M.z }) }), foes = [];
    const way = ways({}, (x, z) => c.nav.open(x, z), { x0: Math.round(M.x) - 90, x1: Math.round(M.x) + 90, z0: Math.round(M.z) - 90, z1: Math.round(M.z) + 90 });
    const o = { way, sees: (a, b) => c.nav.sees(a, b), hit: (e, d) => c.hit(e, d), blast: (x, z, r) => c.laser(x, z, r), hold: null, race: false,
      walk(p, to, far) { const d = gap(p, to) || 1; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; c.world.resolve(p, .35); } };
    const stand = { x: M.x, z: M.z, r: 16 }; let boss = null, first = 0, own = 0, called = 0, most = 0, fell = 0, falls = 0, was = '', came = 0; const step = () => { clock.tick(DT); c.update(DT, { viewer: at, local: null, authoritative: true, players, targets: us.targets, pace: tier.speed, tier }); };
    c.clearEnemies(); step(); c.cheat('call'); c.cheat('calm'); c.clearEnemies(); while (us.t < TOO_LONG && !us.over) {
      const st = c.state; foes.length = 0; let up = 0;
      for (const e of c.bodies()) { if (e.state === 'dead' || e.state === 'down') continue; if (e.boss) { boss = e; first ||= us.t; } else { up++; if (!seen.has(e)) came++; } if (!seen.has(e)) seen.set(e, 0); if (e.state !== 'rise') foes.push({ x: e.pos.x, z: e.pos.z, e, boss: e.boss }); }
      if (boss) { if (boss.state === 'call' && was !== 'call') called++; if (boss.state === 'down' && was !== 'down') { falls++; fell ||= us.t; } was = boss.state; } most = Math.max(most, up);
      for (const b of us.bots) { const f = us.fallen(b); if (f) us.lift(b, f, DT); 
        const flare = st.stage === 'evac' ? S.flares.filter(q => !st.flares[q.id]).sort((p, q) => gap(p, b) - gap(q, b))[0] : null, goal = f || (st.stage === 'call' ? M : flare || S.pad); o.hold = st.stage === 'call' && !f ? stand : null;
        const away = giveWay(b, boss, foes, c, st.stage === 'call' ? M : goal, b.skill === SKILLS.expert ? 6 : 4); if (away) { o.race = true; o.hold = null; b.act(DT, away, .8, foes, o); o.race = false; continue; }
        b.act(DT, goal, f ? 1.4 : st.stage === 'call' ? 5 : flare ? 1.2 : 2.4, foes, o); if (flare && b.stands && gap(flare, b) < 1.8) c.use('flare:' + flare.id); }
      step(); if (st.stage === 'gone') { for (const b of us.bots) if (b.stands && gap(b, S.pad) < C.PAD_R) b.out = us.t; break; }
      // Blows land as update() has them land: on whoever is in reach when the arm falls.
      for (const e of c.bodies()) { const n = seen.get(e) || 0; if (e.attackN === n) continue; seen.set(e, e.attackN); if (e.state === 'attack') for (const b of us.targets) if (gap(b, e.pos) < C.KINDS[e.type].reach + .55) { const was = b.count.damage; b.blow(e.boss ? C.butcherOf(tier, players).damage / 2 : C.KINDS[e.type].damage, e.type); if (e.boss) own += b.count.damage - was; } }
      us.step(DT, up, 99, true, boss);
    }
    return us.result(us.bots.some(b => b.out), { first, own, took: fell ? fell - first : null, falls, stage: c.state.stage, called, came, crowd: most });
  } finally { clock.end(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), flag = n => args.includes('--' + n), value = (n, or) => { const i = args.indexOf('--' + n); return i < 0 ? or : Number(args[i + 1]); }, runs = value('runs', 20), players = value('players', 1), rows = [];
  for (const tier of [D.PLAIN, ...D.TIERS]) {
    if (value('tier', tier.place) !== tier.place) continue;
    const all = [], random = Math.random; for (let seed = 1; seed <= runs; seed++) { let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; try { all.push(await run({ tier, seed, players, low: flag('low'), skill: flag('expert') ? SKILLS.expert : undefined })); } finally { Math.random = random; } }
    const mean = (f, l = all) => l.length ? l.reduce((n, r) => n + f(r), 0) / l.length : null, r1 = (v, d = 0) => v === null ? null : +v.toFixed(d);
    rows.push({ tier: tier.place, health: C.butcherOf(tier, players).hp, blow: Math.round(C.butcherOf(tier, players).damage * tier.hurt), 'won %': r1(100 * mean(r => r.won ? 1 : 0)), seconds: r1(mean(r => r.seconds)), 'he comes at s': r1(mean(r => r.first, all.filter(r => r.first))), 'falls': r1(mean(r => r.falls), 1),
      'first after s': r1(mean(r => r.took, all.filter(r => r.took))), calls: r1(mean(r => r.called), 1), came: r1(mean(r => r.came), 1), 'most at once': r1(mean(r => r.crowd), 1), 'damage taken': r1(mean(r => r.bots.reduce((n, b) => n + b.count.damage, 0))), 'of it his': r1(mean(r => r.own)), 'lost at the mast': all.filter(r => !r.won && r.stage === 'call').length });
  }
  if (flag('json')) console.log(JSON.stringify(rows)); else console.table(rows);
}
