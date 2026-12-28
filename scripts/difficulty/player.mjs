// The test survivors, the same for every map, without a picture: the ruler that all four levels are measured with
// (docs/DIFFICULTY.md). A map's own file beside this one says where the story sends them; how they walk, shoot, heal, what they
// run out of and how they help each other up is here, so that one level's numbers can be held against another's.
//   player({ tier, seed, ... })   one survivor         party({ ... })   all of them, and what the fight did to them
import { D, hash as HASH, need } from './game.mjs';
const DOWNED = need('./downed.js'), { PLAYER, LASER, WEAPONS } = need('./systems.js'), TAU = Math.PI * 2;
// The score store (store.js): everybody begins with the sidearm, is paid for what falls, and buys. Without it (measure.mjs --old,
// or a copy of the game from before it) guns, rounds and medicine lie about, and one arrives with some.
// (HOLLOW_WHATIF, measure.mjs --what-if: other prices and bounties for a moment, { "armor": 1500, "shade": 80 })
const WHATIF = JSON.parse(process.env.HOLLOW_WHATIF || '{}');
export const STORE = (() => {
  if (process.env.HOLLOW_OLD) return null; let S; try { S = need('./store.js'); } catch { return null; } const other = WHATIF;
  const ITEMS = Object.fromEntries(Object.entries(S.ITEMS).map(([k, it]) => [k, k in other ? { ...it, price: other[k] } : it])); return { ...S, ITEMS, bounty: (k, again) => k in other ? Math.round(other[k] * (again ? S.AGAIN : 1)) : S.bounty(k, again) };
})();
const streaks = STORE && need('./chaos.js').createStreak;
// What a gun does in a second of holding it on something that stands still, its reloads counted, and what one round is worth.
const GUNS = new Map(WEAPONS.map(w => [w.id, { id: w.id, power: w.capacity * w.damage * w.pellets / (w.capacity * w.interval + w.reload), round: w.damage * w.pellets, mag: w.capacity, move: w.move || 1 }]));
// What people buy, one after the other: the quick one, the one that clears a doorway, whatever can be had soonest, the one they know.
const PLANS = [['smg', 'lmg', 'minigun'], ['shotgun', 'auto', 'minigun'], ['magnum', 'rifle', 'lmg'], ['rifle', 'auto', 'minigun']];
const turn = (a, b) => Math.abs(((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI), gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const toward = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));

// Somebody who has played a few evenings. Speeds and breath are the game's own (systems.js PLAYER).
const MIDDLING = Object.freeze({
  hit: .72,            // part of the shots that land
  dps: 3.4,            // what a found gun does in a second of shooting, and what the sidearm does (it never runs dry)
  sidearm: 1.9,
  load: 150, box: 34,  // damage worth of rounds on arrival (guns from the levels before), and in one box
  dodge: .3,           // part of the blows it steps out of
  hurry: 55,           // health under which it goes for a tin
  aim: 20, ears: 7,    // metres: how far off it shoots; how near something behind it must be to be noticed
  turn: .5,            // seconds to turn right round and aim
  room: 2.6,           // how near it lets them come before it gives ground
  runs: 4,             // how many must be near before it stops shooting and runs clear
  wary: 6,             // how near a boss may come before it runs clear of it, and shoots again from five metres further
  burst: 5,            // and before it spends a laser burst
  yields: .6,          // with the store: the part of a gun's own power it gets out of it, in a fight
  head: .25,           // part of its kills that are head shots
  poor: 35,            // and under which it pays for health while it still saves for its first gun
  shop: 2.5,           // seconds a purchase takes it, in which it does not shoot
  aware: .75           // part of the dangers of the place itself (fire, falling stone) that it steps round
});
// Somebody who knows the game: aims at heads, hears them behind it, keeps its distance.
const EXPERT = Object.freeze({ ...MIDDLING, hit: .85, dps: 4.9, sidearm: 2.7, load: 190, box: 43, dodge: .5, hurry: 70, aim: 26, ears: 13, turn: .3, room: 4.2, runs: 2, wary: 9, burst: 3, yields: .85, head: .5, shop: 1.2, aware: .95 });
export const SKILLS = Object.freeze({ middling: MIDDLING, expert: EXPERT }), SKILL = MIDDLING;

export function player({ tier = D.PLAIN, seed = 1, hash = HASH, some = .5, id = 'me', x = 0, z = 0, armor = 0, skill = SKILL, boxes = [], lasers = [], tins = [], arms = 1, kit = null, many = 1 } = {}) {
  let s = (seed * 2654435761 + 97 * id.length + 7919 * (id.charCodeAt(1) || 0)) >>> 0; const rnd = () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((s ^ s >>> 13) >>> 0) / 4294967296; };
  const hurt = D.hurt ? D.hurt(tier, many) : tier.hurt, taken = new Map(), count = { blows: 0, damage: 0, healed: 0, tins: 0, boxes: 0, shots: 0, dry: 0, spent: 0, downs: 0, burst: 0, bursts: 0, stuck: 0, kills: 0, plates: 0, cures: 0, earned: 0, paid: 0, worth: 0 }, late = [];
  // kit: what it has from the levels and the tries before (p.kit); without one it begins with nothing.
  const streak = STORE && streaks(), guns = new Map(kit?.guns), plan = PLANS[(seed + (id.charCodeAt(1) || 0)) % PLANS.length], best = () => { let g = null; for (const [k, r] of guns) if (r > 0 && (!g || GUNS.get(k).power > g.power)) g = GUNS.get(k); return g; };
  const gone = e => !!e.dead || e.state === 'dead' || e.state === 'down' || e.hp <= 0;
  const p = {
    id, local: id === 'me', x, z, y: 0, yaw: 0, moving: false, running: false, crouching: false, hidden: false, shots: 0,
    health: 100, armor: kit ? kit.armor : armor, rounds: STORE ? 0 : skill.load * arms, lasers: STORE ? kit?.lasers || 0 : LASER.start, stamina: 1, jam: 0, mark: null, t: 0, breath: 0, fire: 0, aimed: null, count, rec: DOWNED.create(), out: 0, dead: false, by: '', skill,
    get down() { return p.rec.down; }, get stands() { return !p.dead && !p.rec.down && !p.out; },
    // Whether it stays where the fight is, or has to go and look for something first.
    get settled() { return !!STORE || p.rounds > 20 && !p.wants(); },
    get kit() { return { guns: [...guns], purse: p.purse, armor: p.armor, lasers: p.lasers }; },
    get purse() { return (kit ? kit.purse : WHATIF.purse ?? tier.purse ?? 0) + streak.snapshot().points - count.paid; },
    // Whatever it was that it has just killed pays (game.js dopaKill); a boss pays everybody (party's chief).
    earn(kind, away = 0) { count.kills++; if (STORE && !STORE.BOSSES.includes(kind)) count.earned += streak.kill(p.t, { headshot: rnd() < skill.head, worth: STORE.bounty(kind), distance: away }).points; },
    paid(points) { streak.add(points); count.earned += points; },
    pays(price) { if (p.purse < price) return false; count.paid += price; p.fire = Math.max(p.fire, skill.shop); return true; },
    // One thing at a time, what is needed most first: rounds for the gun in hand, health or armour once it is hurt (whichever gives
    // more for the money), armour when that is little against what it has, the next gun of its plan, and at last a laser charge.
    shop() {
      const it = STORE.ITEMS, plate = tier.armor ?? it.armor.price, cure = it.health?.price ?? Infinity, g = best(), low = k => (guns.get(k) || 0) < it[k].rounds * GUNS.get(k).round * .35, next = plan.find(k => !guns.has(k)), top = [...guns.keys()].sort((a, b) => GUNS.get(b).power - GUNS.get(a).power)[0];
      if (top && low(top) && p.pays(it[top].ammo)) { guns.set(top, (guns.get(top) || 0) + it[top].rounds * GUNS.get(top).round); count.boxes++; return; }
      const heal = () => p.pays(cure) && (p.health = 100, count.cures++, DOWNED.heal?.(p.rec), true), dress = () => p.pays(plate) && (p.armor = 100, count.plates++, true);
      if (!g) { if (p.health < skill.poor && heal()) return; } else if (p.health < skill.hurry || p.health + p.armor < 75) { const first = (100 - p.health) / cure > (100 - p.armor) / plate ? heal : dress; if (first() || p.health < skill.hurry && heal() || p.armor < 30 && dress()) return; }
      if (g && p.armor < 30 && p.purse > plate * 4 && dress()) return;
      if (next && p.purse >= it[next].price + (g ? it[next].ammo : 0) && p.pays(it[next].price)) { guns.set(next, (it[next].rounds + GUNS.get(next).mag) * GUNS.get(next).round); count.worth += it[next].price; return; }
      if (!next && p.armor < 30 && dress()) return; if ((!next || p.purse > it.laser.price * 6) && !p.lasers && p.pays(it.laser.price)) p.lasers++;
    },
    // Once a frame, before anything else.
    step(dt) { p.t += dt; p.breath = Math.max(0, p.breath - dt); p.fire = Math.max(0, p.fire - dt); p.blast = Math.max(0, (p.blast || 0) - dt); while (late.length && late[0][0] < p.t - 3) late.shift(); },
    // A creature's arm landed on it (the map says when): the damage the creature deals before the tier's.
    blow(damage, by = '') {
      if (p.breath > 0 || p.t < tier.grace || p.dead || p.out || !p.down && rnd() < skill.dodge) return false;
      const d = damage * hurt; p.breath = tier.breath; count.blows++; count.damage += d; p.lifting = Math.max(0, (p.lifting || 0) - DOWNED.RULES.reviveKnock);
      if (p.down) { DOWNED.hit(p.rec, d); return true; }
      const off = Math.min(p.armor, d); p.armor -= off; p.health = Math.max(0, p.health - (d - off)); late.push([p.t, d]); count.burst = Math.max(count.burst, late.reduce((n, l) => n + l[1], 0)); if (p.health <= 0) p.by = by; return true;
    },
    // Fire, a falling stone (sure: nothing helps): a danger of the place, which waits for its own pause.
    harm(damage, by, sure = false) {
      if (sure) { p.health = 0; p.by = by; p.rec.downs = 9; return true; } if (p.breath > 0 || p.t < tier.grace || !p.stands || rnd() < skill.aware) return false;
      const d = damage * hurt; p.breath = .8; count.damage += d; p.health = Math.max(0, p.health - d); if (p.health <= 0) p.by = by; return true;
    },
    // Shoots at something it sees, twice a second. Returns the damage done (0: missed or not yet).
    shoot(yaw, at = null) {
      if (at !== p.aimed) { p.aimed = at; p.fire += skill.turn * turn(p.yaw, yaw) / Math.PI; } p.yaw = yaw;
      if (p.fire > 0 || p.dead) return 0; p.fire = .5; p.shots++; count.shots++; const g = STORE && !p.down ? best() : null, full = STORE ? !!g : p.rounds > 0 && !p.down, d = (g ? g.power * skill.yields : full ? skill.dps * arms : skill.sidearm) * .5 / skill.hit;
      if (g) guns.set(g.id, guns.get(g.id) - d); else if (full) p.rounds -= d; if (full) count.spent += d; else count.dry++; return rnd() < skill.hit ? d : 0;
    },
    box() { p.rounds += skill.box * arms * tier.rounds; count.boxes++; },
    // The nearest tin it would go for now, or null; take it with tin(t) once within a metre.
    wants(reach = 24, below = skill.hurry) {
      if (STORE || p.health >= below || p.dead) return null; let best = null, bd = reach; const gx = Math.floor(p.x / D.GRID), gz = Math.floor(p.z / D.GRID), look = t => { if ((taken.get(t.id) ?? -1) > p.t) return; const d = gap(t, p); if (d < bd) { bd = d; best = t; } };
      for (let ix = gx - 2; ix <= gx + 2; ix++) for (let iz = gz - 2; iz <= gz + 2; iz++) { const t = D.pack(ix, iz, seed, { hash, some: typeof some === 'function' ? some((ix + .5) * D.GRID, (iz + .5) * D.GRID) : some, tier }); if (t) look(t); }
      for (let i = 0; i < tins.length; i++) look({ id: 'own' + i, x: tins[i].x, z: tins[i].z });
      return best;
    },
    tin(t) { taken.set(t.id, p.t + (tier.back || Infinity)); const was = p.health; p.health = Math.min(100, was + tier.heal); count.healed += p.health - was; count.tins++; DOWNED.heal?.(p.rec); },
    forget() { taken.clear(); },

    /* ---------- how it plays ---------- */
    // One frame of it. goal: { x, z } it is on its way to, and stay: how near is near enough. foes: [{ x, z, e, boss }] it could
    // shoot at. o: sees(a, b), hit(e, damage), walk(p, to, metres) (a step, out of whatever is solid), way(p, goal, reach) (ways.mjs),
    // blast(x, z, range); hold: { x, z, r } ground it must not leave; race: it only runs.
    act(dt, goal, stay, foes, o) {
      p.moving = p.running = false; if (!p.stands) { if (p.down && !p.dead) near2(foes, o, dt); return; }
      let close = 0, chief = null, ax = 0, az = 0, target = null, td = skill.aim, nd = 99, big = false;
      for (const f of foes) {
        const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || .01; if (d > skill.aim) continue;
        const seen = turn(p.yaw, toward(p, f)) < 1; if (!seen && d > skill.ears) continue;
        if (d < skill.room + 2.5) { close++; ax += dx / d / d; az += dz / d / d; } nd = Math.min(nd, d);
        if (f.boss && d < skill.wary + (p.clear ? 5 : 0)) { big = true; ax += dx / d * .6; az += dz / d * .6; }
        if (f.boss && o.sees(p, f)) chief = f;
        const v = d * (f.e === p.aimed ? .75 : 1) * (f.boss ? 1.25 : 1); if (v < td && o.sees(p, f)) { td = v; target = f; }
      }
      // (nothing else within its reach: then the boss, or it would never fall)
      if (chief && target && td > 5) { target = chief; td = gap(p, chief); }
      p.clear = big; if (o.blast && p.lasers > 0 && !p.blast && close >= skill.burst) { p.lasers--; p.blast = LASER.cooldown; count.bursts++; const up = foes.filter(f => !gone(f.e)); o.blast(p.x, p.z, LASER.range); for (const f of up) if (gone(f.e)) p.earn(f.e.type, gap(f, p)); }
      if (STORE && (p.look = (p.look || 0) - dt) <= 0) { p.look = .5; if (nd > 7) p.shop(); }
      // What it needs before it goes on: medicine, then rounds.
      const near = p.wants(1.1, 100); if (near) p.tin(near);
      for (const b of boxes) if (!b.taken && gap(b, p) < 1.2) { b.taken = true; p.box(); }
      for (const l of lasers) if (!l.taken && p.lasers < LASER.max && gap(l, p) < 1.2) { l.taken = true; p.lasers++; }
      let to = goal, enough = stay; const tin = !o.race && p.wants();
      if (tin) { to = tin; enough = .5; } else if (!o.race && !o.hold && p.rounds < 20) { let bd = 45; for (const b of boxes) if (!b.taken && gap(b, p) < bd) { bd = gap(b, p); to = b; enough = .5; } }
      // (one it cannot get to it forgets)
      if (to !== goal) { p.after = p.after && p.after.id === (to.id || to) ? { id: p.after.id, t: p.after.t + dt } : { id: to.id || to, t: 0 }; if (p.after.t > 20) { if (tin) taken.set(tin.id, Infinity); else to.taken = true; } }
      const off = gap(to, p), there = off <= enough, at = there || !o.way ? to : o.way(p, to, to === goal ? undefined : 90, p.jam > 1 ? .5 : 3); let dx = at.x - p.x, dz = at.z - p.z; const d = Math.hypot(dx, dz) || .01; dx /= d; dz /= d;
      // Pressed: it gives ground, shooting; by too many, it runs clear. In a race it goes on.
      const pressed = (nd < skill.room && close > 0 || big) && !o.race, flees = pressed && (big || close >= skill.runs) && p.stamina > .1 && !p.spentOut; let shoots = !!target, speed = 0;
      if (pressed) {
        const a = Math.hypot(ax, az) || 1; dx = ax / a + (there ? 0 : dx * .5); dz = az / a + (there ? 0 : dz * .5);
        if (o.hold) { const hx = o.hold.x - p.x, hz = o.hold.z - p.z, h = Math.hypot(hx, hz); if (h > o.hold.r * .6) { const k = 1.6 * (h / o.hold.r); dx = dx * .6 + hx / h * k - hz / h * .7; dz = dz * .6 + hz / h * k + hx / h * .7; } }
        speed = flees ? PLAYER.run : PLAYER.walk * .75 * (STORE && best()?.move || 1); shoots = shoots && !flees;
      } else if (!there) {
        const fights = target && !o.race && !(tin && nd > 5) && td < 14; speed = fights ? PLAYER.walk : PLAYER.run; if (!fights) shoots = false;
      }
      const runs = speed === PLAYER.run && !p.spentOut; if (speed === PLAYER.run && !runs) { speed = PLAYER.walk; shoots = !!target; }
      if (runs) { p.stamina -= dt * PLAYER.staminaDrain; if (p.stamina <= 0) { p.stamina = 0; p.spentOut = true; } } else { p.stamina = Math.min(1, p.stamina + dt * (speed ? PLAYER.staminaRegenMove : PLAYER.staminaRegenIdle)); if (p.stamina > (o.race ? PLAYER.exhaustedRecover : .5)) p.spentOut = false; }
      if (!speed) p.jam = 0; else { const l = Math.hypot(dx, dz) || 1, far = pressed ? 4 : d, x0 = p.x, z0 = p.z; o.walk(p, { x: p.x + dx / l * far, z: p.z + dz / l * far }, Math.min(far, speed * dt)); p.moving = true; p.running = runs;
        // Caught on a corner it feels its way, and at last steps aside.
        if (!p.mark || Math.hypot(p.x - p.mark.x, p.z - p.mark.z) > 1.5) { p.mark = { x: p.x, z: p.z }; p.jam = 0; } else if ((p.jam += dt) > 1.5 && (count.stuck += dt, p.jam > 3)) { const a = rnd() * TAU; for (let i = 0; i < 8; i++) o.walk(p, { x: p.x + Math.sin(a), z: p.z + Math.cos(a) }, .15); if (p.jam > 5) p.jam = 1; }
        if (!shoots) p.yaw = toward({ x: x0, z: z0 }, { x: x0 + dx, z: z0 + dz }); }
      if (shoots) strikes(target, p.shoot(toward(p, target), target.e), o);
    }
  };
  function strikes(f, dmg, o) { if (!dmg) return; const up = !gone(f.e); o.hit(f.e, dmg); if (up && gone(f.e)) p.earn(f.e.type, gap(f, p)); }
  // On the ground it only has the sidearm.
  function near2(foes, o) { let t = null, td = 14; for (const f of foes) { const d = gap(f, p); if (d < td && o.sees(p, f)) { td = d; t = f; } } if (t) strikes(t, p.shoot(toward(p, t), t.e), o); }
  return p;
}

// Everybody who plays, and the book that is kept: whoever falls while a partner stands is down, bleeds, and is lifted
// (public/downed.js has the rules).
//   at(i)              where the i-th one starts      supplies: { ammo, lasers, tins } as the level lays them out
//   arms               how much better than an ordinary found gun the ones are that lie about there (The Eclipse's armoury)
//   born(e), alive(n)  the map says so when a creature came, and once a frame how many are about; fight: true while the main fight is on
export function party({ tier, seed, players = 1, skill = SKILL, some, armor = 0, arms = 1, at, supplies = {}, kit = null }) {
  if (STORE) supplies = {}; const chiefs = new Map();
  const lay = (list, part) => D.share(list || [], part).map(v => ({ x: v[0], z: v[1], taken: false })), boxes = lay(supplies.ammo, tier.ammo), lasers = lay(supplies.lasers, tier.lasers);
  const bots = Array.from({ length: players }, (_, i) => player({ tier, seed, skill, some, armor, arms, kit, many: players, id: i ? 'p' + i : 'me', boxes, lasers, tins: supplies.tins || [], ...at(i) }));
  const book = { met: 0, most: 0, waves: 0, near: Infinity, fightT: 0, fightMet: 0, boss: 0, bossT: 0, low: 100 }; let full = false, t = 0;
  return {
    bots, boxes, lasers, book, get t() { return t; },
    get over() { return bots.every(b => b.dead || b.out); }, get standing() { return bots.filter(b => b.stands); }, get targets() { return bots.filter(b => !b.dead && !b.out); },
    // Creatures come on tiptoe: how near the nearest of them came up.
    born(x, z, boss, fight) { if (boss) return; book.met++; if (fight) book.fightMet++; for (const b of bots) if (b.stands) book.near = Math.min(book.near, gap(b, { x, z })); },
    step(dt, alive, cap, fight, boss) {
      t += dt; book.most = Math.max(book.most, alive); if (fight) book.fightT += dt; if (boss) book.bossT += dt;
      if (alive >= cap * .8) { if (!full) { full = true; book.waves++; } } else if (alive <= cap * .35) full = false;
      const stand = bots.filter(b => b.stands).length;
      for (const b of bots) {
        b.step(dt); if (b.dead || b.out) continue; book.low = Math.min(book.low, b.health);
        if (!b.down && b.health <= 0) { if (DOWNED.canGoDown(b.rec, stand - 1)) { DOWNED.goDown(b.rec, b.by); b.count.downs++; } else b.dead = true; }
        else if (b.down) { const up = b.lifted >= DOWNED.RULES.reviveTime; b.lifted = Math.max(0, (b.lifted || 0) - dt * .5); if (up) { b.rec.down = false; b.lifted = 0; b.health = b.whole ? 100 : DOWNED.RULES.reviveHealth; b.whole = false; b.breath = 2; } else if (DOWNED.step(b.rec, dt, { alone: !stand }) === 'dead') b.dead = true; }
      }
    },
    // The level's boss, once a frame as long as there is one: everybody is whole again as it comes, and paid as it falls (game.js
    // bossComes, bossFalls).
    chief(e) {
      if (!STORE || !e) return; const down = !!e.dead || e.state === 'down' || e.state === 'dead'; let c = chiefs.get(e.type);
      if (!c) { chiefs.set(e.type, c = { up: false, falls: 0 }); for (const b of bots) if (!b.dead && !b.out) { DOWNED.heal(b.rec); if (b.down) b.whole = true; else { b.count.healed += 100 - b.health; b.health = 100; } } }
      if (down && c.up) { const pays = STORE.bounty(e.type, c.falls++ > 0); for (const b of bots) if (!b.out) b.paid(pays); } c.up = !down;
    },
    // Whom b should lift now, if anybody: the nearest one down that nobody nearer goes to. lift() while beside them.
    fallen(b, reach = 70) { let best = null, bd = reach; for (const q of bots) if (q !== b && q.down && !q.dead) { const d = gap(q, b); if (d < bd && !bots.some(r => r !== b && r.stands && gap(r, q) < d)) { bd = d; best = q; } } return best; },
    lift(b, q, dt) { if (gap(b, q) > DOWNED.RULES.reach) return false; q.lifted = (q.lifted || 0) + dt * 1.5; return true; },
    result(won, more) { return { won, seconds: t, ...book, near: book.near, bots, ...more }; }
  };
}
