// Blood Eclipse for the ruler (measure.mjs): through the real city to the three mirrors, back to the altar, the lens lit and
// held, and out by the gate. The main fight is the burning of the lens.
import { D, need } from './game.mjs';
import { party } from './player.mjs';
import { ways, storyClock } from './ways.mjs';
const B = need('./bloodeclipse.js'), P = need('./helion/map.js');
const DT = 1 / 20, TOO_LONG = 1500, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), PLANS = { 1: [[0, 2, 1]], 2: [[0, 2], [1, 2]], 3: [[0], [1], [2]], 4: [[0, 2], [0, 2], [1, 2], [1, 2]] };
const worlds = new Map(), AREA = { x0: -300, x1: 300, z0: -478, z1: 446 };
export function run({ tier = D.PLAIN, seed = 1, players = 1, low = false, skill, kit }) {
  const clock = storyClock();
  try {
    let world = worlds.get(seed); if (!world) worlds.set(seed, world = P.world(seed));
    const main = () => it.st.lit && !it.st.free;
    const it = B.play({ low: () => low, born: e => { if (us) us.born(e.pos.x, e.pos.z, e.boss, main()); } }); let us = null; it.build(seed, 'start', world);
    us = party({ tier, seed, players, skill, kit, some: .5, supplies: { ...B.SUPPLIES, tins: B.TINS }, at: i => ({ x: i * 1.5, z: B.START.z }) });
    const way = ways(world, (x, z) => it.nav.open(x, z, .4) && (z > -432 || world.clear(x, z, .4)), AREA), plans = (PLANS[players] || PLANS[4]).map(p => p.slice()), seen = new Map(), foes = [];
    const o = { way, sees: (a, b) => it.sees(a.x, a.z, b.x, b.z), hit: (e, d) => it.hit(e, d), blast: (x, z, r) => it.laser(x, z, r), hold: null, race: false,
      walk(p, to, far) { const d = dist(p, to) || 1; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; world.resolve(p, .35); if (it.machines) it.machines.push(p, .35); } };
    while (us.t < TOO_LONG && !us.over) {
      const st = it.st; clock.tick(DT); foes.length = 0; let up = 0; for (const e of it.bodies) if (!e.dead && e.state !== 'descend') { if (!e.boss) up++; if (e.state !== 'rise') foes.push({ x: e.pos.x, z: e.pos.z, e, boss: e.boss }); }
      us.bots.forEach((b, i) => {
        const plan = plans[i % plans.length]; while (plan.length && st.mirrors[plan[0]] >= 1) plan.shift(); let goal = { x: 0, z: 9.4 }, stay = st.lit ? 2.5 : .6; o.hold = null; o.race = false; const fallen = us.fallen(b);
        if (st.free) { goal = { x: 0, z: B.EXIT.z - 2 }; stay = .4; o.race = st.gate >= .5; if (st.gate < .5) goal = { x: 0, z: B.GATE.z + 14 }; }
        else if (fallen) { goal = fallen; stay = 1.4; us.lift(b, fallen, DT); }
        else if (plan.length) { const m = B.MIRRORS[plan[0]]; goal = m.crank; stay = 2.2; if (st.engaged[plan[0]] && dist(b, goal) < B.TURN_REACH) o.hold = { ...goal, r: B.TURN_REACH - .5 }; else if (b.stands && B.canTake(m, b)) it.take(plan[0]); }
        else if (st.lit) o.hold = { x: 0, z: 0, r: B.ALTAR.r }; else if (st.mirrors.every(v => v >= 1) && b.stands && B.atGate(b)) it.light();
        b.act(DT, goal, stay, foes, o); if (b.stands && st.free && B.leaving(b, st) === 'forward') b.out = us.t;
      });
      it.update(DT, { targets: us.targets, players, pace: tier.speed, tier });
      // Blows land as in create(): on whoever is in reach when the arm falls.
      for (const e of it.bodies) { const was = seen.get(e) || 0; if (e.attackN === was) continue; seen.set(e, e.attackN); if (!e.dead) for (const b of us.targets) if (dist(b, e.pos) < (e.boss ? B.ECLIPSED : B.SHADE).reach + .55) b.blow(e.stats.damage, e.type); }
      const boss = it.boss; us.chief(boss); if (boss && boss.state === 'down' && !us.book.boss) us.book.boss = us.book.bossT;
      if (process.env.DBG && Math.floor(us.t / 10) !== Math.floor((us.t + DT) / 10)) console.log(us.t | 0, us.bots.map(b => [b.x.toFixed(1), b.z.toFixed(1), b.health | 0, b.rounds | 0, b.jam.toFixed(1)]).join(' '), it.st.stage, it.st.mirrors.map(v => v.toFixed(2)).join(), it.st.engaged.join(), up, foes.map(f => dist(f, us.bots[0]) | 0).join());
      us.step(DT, up, it.cap(), main(), boss && !us.book.boss);
    }
    const st = it.st; return us.result(us.bots.some(b => b.out), { got: st.free ? 'gate' : st.lit ? 'lens ' + Math.round(st.burn * 100) + ' %' : 'mirror ' + (st.mirrors.filter(v => v >= 1).length + 1) });
  } finally { clock.end(); }
}
