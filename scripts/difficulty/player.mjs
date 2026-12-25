// The same middling survivor for every map, without a picture: the ruler that all four levels are measured with
// (docs/DIFFICULTY.md). A map's own file beside this one walks it through the story; what it can take, how it heals, how
// it shoots and what it runs out of are here, so that one level's numbers can be held against another's.
import { createRequire } from 'node:module';
const D = createRequire(import.meta.url)('../../public/difficulty.js');

export const SKILL = Object.freeze({
  hit: .72,            // part of the shots that land
  dps: 3.4,            // what a found gun does in a second of shooting, and what the sidearm does (it never runs dry)
  sidearm: 1.9,
  load: 150, box: 34,  // damage worth of rounds on arrival (guns from the levels before), and in one box
  walk: 3, run: 6.8,
  dodge: .3,           // part of the blows it steps out of
  hurry: 55            // health under which it goes for a tin
});

export function player({ tier = D.PLAIN, seed = 1, hash, some = .5, id = 'me', x = 0, z = 0, armor = 0, skill = SKILL } = {}) {
  let s = (seed * 2654435761) >>> 0; const rnd = () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((s ^ s >>> 13) >>> 0) / 4294967296; };
  const taken = new Map(), count = { blows: 0, damage: 0, healed: 0, tins: 0, boxes: 0, shots: 0, dry: 0, spent: 0 };
  const p = {
    id, local: id === 'me', x, z, yaw: 0, moving: false, running: false, crouching: false, hidden: false, shots: 0,
    health: 100, armor, rounds: skill.load, t: 0, breath: 0, count, get dead() { return p.health <= 0; },
    // Once a frame, before anything else.
    step(dt) { p.t += dt; p.breath = Math.max(0, p.breath - dt); p.fire = Math.max(0, (p.fire || 0) - dt); },
    // A creature's arm landed on it (the map says when): the damage the creature deals before the tier's.
    blow(damage) {
      if (p.breath > 0 || p.t < tier.grace || p.dead || rnd() < skill.dodge) return false;
      const d = damage * tier.hurt, off = Math.min(p.armor, d); p.armor -= off; p.health = Math.max(0, p.health - (d - off)); p.breath = tier.breath; count.blows++; count.damage += d; return true;
    },
    // Shoots at something it sees, twice a second. Returns the damage done (0: missed or not yet).
    shoot(yaw) {
      if (p.fire > 0 || p.dead) return 0; p.fire = .5; p.shots++; count.shots++; p.yaw = yaw; const full = p.rounds > 0, d = (full ? skill.dps : skill.sidearm) * .5 / skill.hit;
      if (full) { p.rounds -= d; count.spent += d; } else count.dry++; return rnd() < skill.hit ? d : 0;
    },
    // One box of ammunition, laid out by the level (D.share(list, tier.ammo) of them).
    box() { p.rounds += skill.box * tier.rounds; count.boxes++; },
    // The nearest tin it would go for now, or null; take it with tin(t) once within a metre.
    wants(reach = 24) {
      if (p.health >= skill.hurry || p.dead) return null; let best = null, bd = reach; const gx = Math.floor(p.x / D.GRID), gz = Math.floor(p.z / D.GRID);
      for (let ix = gx - 2; ix <= gx + 2; ix++) for (let iz = gz - 2; iz <= gz + 2; iz++) {
        const t = D.pack(ix, iz, seed, { hash, some, tier }); if (!t || (taken.get(t.id) ?? -1) > p.t) continue;
        const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = t; }
      }
      return best;
    },
    tin(t) { taken.set(t.id, p.t + (tier.back || Infinity)); const was = p.health; p.health = Math.min(100, was + tier.heal); count.healed += p.health - was; count.tins++; }
  };
  return p;
}
