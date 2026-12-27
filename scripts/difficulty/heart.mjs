// The Hollow Heart for the ruler (measure.mjs): through the real country from the key to the four belfries, the ritual at the
// Heart, and the run to the last stair with the Mother behind. On foot. The main fight is the ritual and the run.
import { D, need } from './game.mjs';
import { party } from './player.mjs';
import { ways, storyClock } from './ways.mjs';
import fs from 'node:fs'; import path from 'node:path'; import { ROOT } from './game.mjs';
const H = need('./heart.js'), P = need('./abyss/map.js'), S = H.SITES;
for (const f of fs.readdirSync(path.join(ROOT, 'public/abyss')).sort()) if (f.endsWith('.js')) need('./abyss/' + f);
const DT = 1 / 20, TOO_LONG = 1800, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), PLANS = { 1: [[3, 0, 1, 2]], 2: [[3, 0], [2, 1]], 3: [[3, 0], [2, 1], [1, 2]], 4: [[3, 0], [2, 1], [3, 0], [2, 1]] };
const AREA = { x0: -384, x1: 384, z0: -760, z1: 400, step: .5 }, SHADOW = 1.4;
// Each belfry's own errands: what is to be done next there, and where. None: it hangs on time, or it is done.
const ERRANDS = [
  st => ['bell:0', S.bells[0]],
  st => { const w = S.winches.find(w => st.winches[w.id] < 1); return w ? st.winding[w.id] === null ? ['winch:' + w.id, w] : [null, w] : st.lowered < 1 ? [null, S.bells[1]] : ['bell:1', S.bells[1]]; },
  st => !st.drain ? ['sluice', S.sluice] : st.water > 0 ? [null, S.sluice] : ['bell:2', S.bells[2]],
  st => ['chime:' + st.order[st.chimes.length], S.chimes[st.order[st.chimes.length]]]
];
const worlds = new Map();
export function run({ tier = D.PLAIN, seed = 1, players = 1, low = false, skill, kit }) {
  const clock = storyClock();
  try {
    worlds.clear(); const world = P.world(seed); worlds.set(seed, world);
    const main = () => it.st.stage !== 'towers', events = [];
    const it = H.play({ low: () => low, tier: () => tier, born: e => { if (us) us.born(e.pos.x, e.pos.z, e.boss, main()); }, moment: ev => events.push(ev.type) }); let us = null; it.build(seed, world); it.update(.001, { targets: [], players, tier });
    us = party({ tier, seed, players, skill, kit, some: .5, supplies: { ammo: H.SUPPLIES.ammo.slice(0, 17), lasers: H.SUPPLIES.lasers.slice(0, 5), tins: H.TINS }, at: i => ({ x: H.START.x + i * 1.5, z: H.START.z }) });
    const nav = it.nav, way = ways(world, (x, z) => world.clear(x, z, .36), AREA), plans = PLANS[players] || PLANS[4], seen = new Map(), foes = [], stones = [], buried = new Map(); let piece = 6;
    const o = { way, sees: (a, b) => it.sees(a.x, a.z, b.x, b.z), hit: (e, d) => it.hit(e, d), hold: null, race: false,
      blast(x, z, r) { for (const e of it.bodies.slice()) if (e.state !== 'dead' && e.state !== 'down' && dist(e.pos, { x, z }) < r) it.hit(e, e.boss ? 30 : 99); it.noise(x, z, 60); },
      walk(p, to, far) { const d = dist(p, to) || 1; if (H.inWater?.(p.x, p.z, it.st.water)) far *= .6; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; world.resolve(p, .35); } };
    while (us.t < TOO_LONG && !us.over) {
      const st = it.st; clock.tick(DT); foes.length = 0; let up = 0; for (const e of it.bodies) if (e.state !== 'dead' && e.state !== 'down') { if (!e.boss) up++; if (e.state !== 'rise') foes.push({ x: e.pos.x, z: e.pos.z, e, boss: e.boss }); }
      us.bots.forEach((b, i) => {
        let goal = { x: 0, z: 0 }, stay = 1.2, id = null; o.hold = null; o.race = false; const fallen = us.fallen(b, st.stage === 'escape' ? 25 : 70);
        if (st.stage === 'escape') { goal = { x: H.EXIT.x, z: H.EXIT.z - 1 }; stay = .3; o.race = true; if (fallen && H.ahead(st, b) > 40) { goal = fallen; stay = 1.4; us.lift(b, fallen, DT); } }
        else if (fallen) { goal = fallen; stay = 1.4; us.lift(b, fallen, DT); }
        else if (st.stage === 'rupture') { goal = { x: 0, z: -30 }; stay = 2; }
        else if (st.stage === 'ritual') {
          // The altar that burns lowest or not at all, nearest first; two share them, each keeping to their own side.
          let best = null, bv = Infinity; for (const a of H.ALTARS) { if (st.altars[a.id] > 0 && !(players > 1)) continue; if (st.altars[a.id] > 0) continue; if (us.bots.some(q => q !== b && q.stands && dist(q, a) < 2.4)) continue; const v = dist(a, b); if (v < bv) { bv = v; best = a; } }
          if (best) { goal = best; stay = 1; if (dist(b, best) < 2.2) o.hold = { x: best.x, z: best.z, r: 2.2 }; } else goal = b;
        } else if (!st.door) { [id, goal] = st.key ? ['door', S.door] : ['key', S.key]; stay = 1; }
        else { const k = plans[i % plans.length].find(k => !st.towers[k]) ?? [0, 1, 2, 3].find(k => !st.towers[k]) ?? 0; [id, goal] = ERRANDS[k](st); stay = 1.4; if (k === 1 && !id) o.hold = dist(b, goal) < 2.8 ? { x: goal.x, z: goal.z, r: 2.6 } : null; }
        b.act(DT, goal, stay, foes, o); if (id && b.stands && H.usable(st, b) === id) it.use(id);
        if (b.stands && H.leaving(b, st.stage) === 'forward') b.out = us.t;
        // The country's own dangers, as in create(): the vents of the Belfry of Ash, what falls before the front and behind it.
        if (!b.stands) return; if (H.areaOf(b.x, b.z) === 'ash') for (const v of S.vents) if (dist(b, v) < v.r && H.ventPhase(v, st.clock) === 2 && !(b.burnt > us.t)) { b.burnt = us.t + .85; b.harm(H.VENT.damage, 'fire'); }
        const left = H.ahead(st, b), t = buried.get(b) || 0; if (left < 0) { buried.set(b, t + DT); if (left < -H.RUN.grace || t > 9) b.harm(999, 'buried', true); else if (Math.floor(t / 1.15) !== Math.floor((t + DT) / 1.15)) b.harm(H.RUN.blow, 'rock'); } else buried.set(b, 0);
      });
      if (st.stage === 'escape' && (piece -= DT) <= 0) { piece = 3.4 + Math.random() * 3.6; const b = us.standing[0]; if (b) { const a = Math.atan2(H.EXIT.x - b.x, H.EXIT.z - b.z) + (Math.random() - .5) * 1.4, d = 5 + Math.random() * 11; stones.push({ x: b.x + Math.sin(a) * d, z: b.z + Math.cos(a) * d, r: 2, t: SHADOW }); } }
      for (let i = stones.length - 1; i >= 0; i--) if ((stones[i].t -= DT) <= 0) { const f = stones.splice(i, 1)[0]; for (const b of us.standing) if (dist(b, f) < f.r) b.harm(H.RUN.blow, 'rock'); }
      it.update(DT, { targets: us.targets, players, pace: tier.speed, tier });
      for (const e of it.bodies) { const was = seen.get(e) || 0; if (e.attackN === was) continue; seen.set(e, e.attackN); if (e.state !== 'dead' && e.state !== 'down') for (const b of us.targets) if (dist(b, e.pos) < H.KINDS[e.type].reach + .55) b.blow(e.stats.damage, e.type); }
      const m = it.mother; us.chief(m); if (m && m.state === 'down' && !us.book.boss) us.book.boss = us.book.bossT;
      if (process.env.DBG && Math.floor(us.t / 10) !== Math.floor((us.t + DT) / 10)) console.log(us.t | 0, us.bots.map(b => [b.x.toFixed(1), b.z.toFixed(1), b.health | 0, b.rounds | 0]).join(' '), it.st.stage, it.st.towers.join(), it.st.water, it.st.drain, up, foes.map(f => dist(f, us.bots[0]) | 0).join());
      us.step(DT, up, it.cap(), main(), m && !us.book.boss);
    }
    const st = it.st; return us.result(us.bots.some(b => b.out), { got: st.stage === 'towers' ? 'bell ' + (st.towers.filter(Boolean).length + 1) : st.stage });
  } finally { clock.end(); }
}
