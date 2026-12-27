// The Eclipse for the ruler (measure.mjs): to the altar, the kit, three waves and the Congregation, then two kilometres north to the
// gate with the horde behind. Two in three middling survivors take a pickup, as the game tells them to; the third runs. The main
// fight is the night. The story and every creature's mind are the game's own, on the stand-in of tests/helpers/eclipse-stage.js.
import { createRequire } from 'node:module';
import { D, need } from './game.mjs';
import { party, SKILLS, STORE } from './player.mjs';
import { ways, storyClock } from './ways.mjs';
const E = need('./eclipse.js'), P = need('./plain/world.js'), VEH = need('./vehicles.js'), { stage } = (() => { try { return need('../tests/helpers/eclipse-stage.js'); } catch { return createRequire(import.meta.url)('../../tests/helpers/eclipse-stage.js'); } })();
const DT = 1 / 20, TOO_LONG = 1500, TAU = Math.PI * 2, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), { CENTRE, START, GATE } = E, OUT = { x: GATE.x, z: GATE.z - 11 }, stages = new Map(), plains = new Map();
// Rounds and charges as game.js lays them (buildEclipse): a ring round the altar, the avenue, and further out.
const AMMO = [...Array.from({ length: 10 }, (_, i) => [CENTRE.x + Math.sin((i + .3) / 10 * TAU) * 12.5, CENTRE.z + Math.cos((i + .3) / 10 * TAU) * 12.5]), ...[28, 48, 70, 96].map(d => [CENTRE.x + (d % 3 - 1), CENTRE.z + d]), ...[[-30, 0], [30, 0], [0, -34], [-45, -43], [48, -43], [-45, 47], [45, 47]].map(([x, z]) => [CENTRE.x + x, CENTRE.z + z])];
const LASERS = [[0, 26], [-23, -2], [23, -2]].map(([x, z]) => [CENTRE.x + x, CENTRE.z + z]);
// The armoury on the avenue (vehicles.js ARMORY): a drum-fed shotgun and a minigun do three times what a carbine does on paper;
// with their weight, their spin-up and their long reloads, about this much more.
const ARMS = +(process.env.ARMS || 1.7);
// The part of the plain between the start and the gate: for feet, and for a car.
function plain(seed) {
  let p = plains.get(seed); if (p) return p; if (plains.size > 2) plains.clear(); const w = P.world(seed); w.gateOpen = true; const area = { x0: -90, x1: 90, z0: GATE.z - 24, z1: START.z + 40 };
  plains.set(seed, p = { feet: ways(w, (x, z) => w.clear(x, z, .4) && w.clear(x, z + .5, .4) && w.clear(x, z - .5, .4) && w.clear(x + .5, z, .4) && w.clear(x - .5, z, .4), { ...area, step: 1 }), wheels: ways(w, (x, z) => w.clear(x, z, 1.5), { ...area, step: 2 }) }); return p;
}
export async function run({ tier = D.PLAIN, seed = 1, players = 1, low = false, skill = SKILLS.middling, kit }) {
  const clock = storyClock();
  try {
    const key = players + ' ' + low; let it = stages.get(key); if (!it) stages.set(key, it = await stage({ seed, tier, low, players, E })); it.tier = tier; it.level.build(seed); it.said.length = it.heard.length = it.hurts.length = 0; for (let k = 0; k < 4 && !it.level.loaded; k++) await it.level.load();
    const { feet, wheels } = plain(seed), level = it.level, world = level.world, seen = new Map(), known = new Set(), run = new Map(), foes = [], drives = skill !== SKILLS.middling || players > 1 || seed % 3 !== 2, cars = STORE ? [] : VEH.PARKED.filter(v => v.kind === 'pickup').map(VEH.make);
    const us = party({ tier, seed, players, skill, kit, arms: ARMS, some: (x, z) => dist({ x, z }, CENTRE) < 170 ? 1 : .34, at: i => ({ x: START.x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.6, z: START.z }), supplies: { ammo: AMMO, lasers: LASERS } });
    const caps = E.caps(3, players, low, tier), cap = caps.ground + caps.air, main = () => level.phase === 'night'; let wave = 0, all = null;
    const o = { way: feet, hit: (e, d) => level.hit(e, d, null), blast: (x, z, r) => level.laser(x, z, r), hold: null, race: false,
      sees(a, b) { const d = dist(a, b), n = Math.ceil(d / 1.5); for (let i = 1; i < n; i++) if (world.blocks(a.x + (b.x - a.x) * i / n, 1.4, a.z + (b.z - a.z) * i / n)) return false; return true; },
      walk(p, to, far) { const d = dist(p, to) || 1; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; world.resolve(p, .35); } };
    // At the wheel: after a point some way down the road, off the pedal in a bend, back a little when it has caught on something.
    function drive(v) {
      const at = wheels(v, OUT, 65535, 6 + Math.abs(v.speed) * .7), a = Math.atan2(-(at.x - v.x), -(at.z - v.z)), off = ((a - v.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI; v.jam = Math.abs(v.speed) < 1.5 ? (v.jam || 0) + DT : Math.max(0, (v.jam || 0) - DT); if (v.jam > 1.5) { v.back = 1.6; v.jam = 0; } v.back = Math.max(0, (v.back || 0) - DT);
      const lost = VEH.stepCar(v, v.back ? { throttle: -1, steer: Math.sign(off) } : { throttle: Math.abs(off) > .5 && v.speed > 9 ? -1 : 1, steer: Math.max(-1, Math.min(1, -off * 2.2)) }, DT, (p, r) => world.resolve(p, r)); void lost; v.breath = Math.max(0, (v.breath || 0) - DT);
      for (const e of level.enemies()) {
        if (e.dead || Math.abs(e.pos.y || 0) > 2.2 || (run.get(e) ?? -9) > us.t - .8 || !VEH.touches(v, e.pos.x, e.pos.z, e.K.r)) continue; const knock = VEH.ram(v.speed, { hp: e.K.hp, boss: !!e.K.boss }); if (!knock) break;
        run.set(e, us.t); v.speed = knock.speed; level.hit(e, knock.damage, null); v.hp -= knock.hull; if (!knock.kills) break;
      }
    }
    while (us.t < TOO_LONG && !us.over) {
      const phase = level.phase; clock.tick(DT); foes.length = 0; let up = 0, boss = null;
      for (const e of level.enemies()) { if (e.K.boss) us.chief(e); if (e.dead) continue; if (e.K.boss) boss = e; else up++; if (!known.has(e.id)) { known.add(e.id); if (phase !== 'dawn') us.born(e.K.fly ? 1e6 : e.pos.x, e.pos.z, e.K.boss, main()); } if (e.state !== 'rise') foes.push({ x: e.pos.x, z: e.pos.z, e, boss: !!e.K.boss }); }
      if (main()) { const w = level.status(us.bots[0]).wave; if (w !== wave) { wave = w; if (tier.back) for (const b of us.bots) b.forget(); } }
      if (main() && players < 2 && tier.refill) for (const b of us.boxes) if (b.taken && (b.gone = (b.gone || 0) + DT) > tier.refill) { b.gone = 0; b.taken = false; }
      us.bots.forEach((b, i) => {
        if (!b.stands) { b.act(DT, b, 1, foes, o); return; } if (phase === 'ritual') { b.breath = 2; b.moving = b.running = false; return; }
        let goal = CENTRE, stay = 3.4; o.hold = null; o.race = false; const fallen = us.fallen(b);
        if (b.car) { const v = b.car; if (v.hp <= 0 || v.fuel <= 0) { b.car = null; v.wreck = true; if (v.driver === b) v.driver = null; world.resolve(b, .35); } else { if (!v.driver || !v.driver.stands || v.driver.car !== v) v.driver = b; if (v.driver === b) drive(v); b.x = v.x; b.z = v.z; b.yaw = v.yaw; b.moving = b.running = true; if (level.escaped(b)) b.out = us.t; return; } }
        if (fallen) { goal = fallen; stay = 1.4; us.lift(b, fallen, DT); }
        else if (phase === 'day') { if (i === 0 && level.canTake(b) && us.standing.every(q => dist(q, b) < 14) && level.activate() && !STORE) for (const q of us.bots) { q.health = 100; q.armor = E.ARMOR; } }
        else if (phase === 'night') { stay = 9; if (b.settled) o.hold = { x: CENTRE.x, z: CENTRE.z, r: 26 }; }
        else {
          goal = OUT; stay = .5; o.race = foes.some(f => dist(f, b) < 18); if (level.escaped(b)) { b.out = us.t; return; }
          // (partners go in one car, and it waits for them)
          // (with the store one of them buys it, and it is set down close by)
          if (STORE && drives && !cars.length && b.z > CENTRE.z - 60) { const rich = us.standing.reduce((p, q) => q.purse > p.purse ? q : p); for (const [dx, dz] of [[0, -8], [3, -8], [-3, -8], [6, -5], [-6, -5], [0, -12], [8, 0], [-8, 0], [0, 9]]) if (world.clear(rich.x + dx, rich.z + dz, 1.6)) { if (rich.pays(STORE.ITEMS.pickup.price)) cars.push(VEH.make({ id: 1, kind: 'pickup', x: rich.x + dx, z: rich.z + dz, yaw: 0 })); break; } }
          if (drives && cars.length && b.z > CENTRE.z - 90) { all = all && !all.wreck ? all : cars.filter(v => !v.wreck).sort((p, q) => dist(p, b) - dist(q, b))[0]; if (all) { goal = all; stay = .4; if (dist(b, all) < 3.2 && (us.standing.every(q => q.car || dist(q, all) < 4) || us.t > (all.left ||= us.t + 25))) { for (const q of us.standing) if (dist(q, all) < 4) q.car = all; } } }
        }
        b.act(DT, goal, stay, foes, o);
      });
      it.step(DT, us.targets.filter(b => !b.dead));
      // Blows land as in update(): on whoever is in reach when the arm falls or the dive ends; on the car first.
      for (const e of level.enemies()) { const was = seen.get(e) || 0; if (e.attackN === was) continue; seen.set(e, e.attackN); if (e.dead) continue; for (const b of us.targets) { const flat = dist(b, e.pos); if (!(e.K.fly ? Math.hypot(flat, 1.35 - e.pos.y) < 2.4 : flat < e.K.r + (e.K.boss ? 3 : 1.7) + (e.K.neck || 0))) continue; const v = b.car; if (v) { if (v.breath <= 0) { v.breath = .6; v.hp -= (e.stats?.damage ?? e.K.dmg) * tier.hurt * .6; } } else b.blow(e.dmg ?? e.stats?.damage ?? e.K.dmg, e.type); } }
      if (process.env.DBG && Math.floor(us.t / 10) !== Math.floor((us.t + DT) / 10)) console.log(us.t | 0, us.bots.map(b => [b.x.toFixed(1), b.z.toFixed(1), b.health | 0, b.armor | 0, b.rounds | 0, b.jam.toFixed(1), b.car ? 'car ' + (b.car.hp | 0) + ' ' + b.car.speed.toFixed(0) : '']).join(' '), level.phase, wave, up, boss ? boss.hp | 0 : '', foes.map(f => dist(f, us.bots[0]) | 0).sort((a, b) => a - b).slice(0, 6).join());
      us.step(DT, phase === 'dawn' ? 0 : up, cap, main(), boss); if (phase === 'night' && level.phase === 'dawn') us.book.boss = us.book.bossT;
    }
    const s = level.phase; return us.result(us.bots.some(b => b.out), { got: s === 'night' ? us.book.bossT ? 'the Congregation' : 'wave ' + wave : s === 'dawn' ? drives ? 'the way out, driving' : 'the way out, on foot' : s });
  } finally { clock.end(); }
}
