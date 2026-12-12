/* Downed, revive and carry for co-op survivors.
   A survivor who would die while a partner still stands goes down instead: on the floor, bleeding out, crawling,
   with the sidearm alone. A partner holds USE beside them to pick them up again, taps USE to throw them over a
   shoulder, carries them (slowly, gun away) and can lay them in a vehicle's back seat. A downed survivor who reaches a
   safe zone (the level's start, or the open bed of a pickup) stops bleeding and steadies on their own.
   Shaped after Left 4 Dead's incapacitation (a bleed-out pool that drains with time and faster under attack, the third
   fall in a row is fatal, a first-aid kit clears the count) and the common co-op rule that a revive costs the reviver
   their safety: a hit on the reviver sets the revive back.

   The pure part lives here (rules, the bleed-out clock, safe zones, who carries whom) so that it can be tested in
   Node; game.js owns the bodies, the wire and the HUD.

   Networking: every survivor stays the authority over their own body. A carrier asks (`cr`: the peer carried, `cv`: the
   vehicle loaded into); the downed survivor decides (`cb`: carried by, `iv`: in vehicle), and draws itself where
   its carrier or seat is. Two partners grabbing at once: the one already carrying keeps them, else the lowest peer id. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowDowned = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const finite = (v, d) => Number.isFinite(v) ? v : d;

  const RULES = Object.freeze({
    // Seconds of bleed-out for the first and second fall on a floor; a third fall kills outright.
    bleed: Object.freeze([45, 30]),
    maxDowns: 2,
    // Each point of damage taken while down costs this many seconds of bleed-out.
    hitBleed: .35,
    // Crawling speed (m/s) and the eye height on the floor.
    crawl: .95, eye: .42,
    // A carrier moves at this share of their speed and cannot sprint, jump or shoot.
    carrySpeed: .62,
    // Holding USE this long beside a downed partner gets them up with reviveHealth.
    reviveTime: 3.5, reviveHealth: 30,
    // A tap shorter than this beside a downed partner picks them up instead of reviving.
    tap: .3,
    // A hit on the reviver costs this many seconds of revive progress.
    reviveKnock: 1.2,
    // A safe zone stops the bleeding; this long in it and the survivor gets up with safeHealth.
    safeTime: 7, safeHealth: 45, safeRadius: 6.5,
    // The pickup's open bed is the stretcher: a downed survivor laid in it is in a safe zone wherever it goes.
    safeVehicles: Object.freeze(['pickup']),
    // How close a carrier must be to grab someone (m).
    reach: 1.8
  });

  // A fresh record for the local survivor: how many falls this floor, and the current one if down.
  function create() {
    return { down: false, bleed: 0, max: 0, downs: 0, safe: 0, carrier: null, vehicle: 0, cause: '' };
  }

  // Can this survivor go down instead of dying? Only in co-op, while a partner still stands, and not on the third fall.
  function canGoDown(rec, standing) {
    return !!rec && !rec.down && standing > 0 && rec.downs < RULES.maxDowns;
  }

  // Into the downed state. Returns the bleed-out time given.
  function goDown(rec, cause) {
    const t = RULES.bleed[clamp(rec.downs, 0, RULES.bleed.length - 1)];
    rec.down = true; rec.bleed = t; rec.max = t; rec.downs++; rec.safe = 0; rec.carrier = null; rec.vehicle = 0;
    rec.cause = typeof cause === 'string' ? cause : '';
    return t;
  }

  // A blow taken while down drains the bleed-out pool faster.
  function hit(rec, damage) {
    if (!rec.down) return 0;
    const cost = Math.max(0, finite(damage, 0)) * RULES.hitBleed;
    rec.bleed = Math.max(0, rec.bleed - cost);
    return cost;
  }

  // One step of the downed clock. o: { safe: in a safe zone, alone: no partner left standing }.
  // Returns 'dead' when the pool runs dry, 'up' when a safe zone has steadied them, else null.
  function step(rec, dt, o) {
    if (!rec.down) return null;
    o = o || {};
    dt = Math.max(0, finite(dt, 0));
    if (o.alone && !o.safe) { rec.bleed = 0; return 'dead'; }
    if (o.safe) {
      rec.safe = Math.min(RULES.safeTime, rec.safe + dt);
      if (rec.safe >= RULES.safeTime) return 'up';
      return null;
    }
    rec.safe = Math.max(0, rec.safe - dt * 2);
    rec.bleed = Math.max(0, rec.bleed - dt);
    return rec.bleed <= 0 ? 'dead' : null;
  }

  // Back on their feet (revived by a partner or steadied in a safe zone): the fall still counts.
  function getUp(rec) { rec.down = false; rec.bleed = 0; rec.safe = 0; rec.carrier = null; rec.vehicle = 0; rec.cause = ''; }
  // A first-aid kit (or a new floor) clears the count of falls.
  function heal(rec) { rec.downs = 0; }
  // The last fall before the next one kills: drawn as "last chance".
  function lastChance(rec) { return rec.downs >= RULES.maxDowns; }

  // Share of the bleed-out pool left (0..1), and of the safe-zone steadying done.
  function bleedShare(rec) { return rec.max > 0 ? clamp(rec.bleed / rec.max, 0, 1) : 0; }
  function safeShare(rec) { return clamp(rec.safe / RULES.safeTime, 0, 1); }

  // Is (x, z) inside one of `zones` ([{x, z, r?}])?
  function inSafeZone(x, z, zones) {
    if (!Array.isArray(zones)) return false;
    for (const s of zones) if (s && Math.hypot(x - s.x, z - s.z) <= (s.r || RULES.safeRadius)) return true;
    return false;
  }
  function safeVehicle(kind) { return RULES.safeVehicles.includes(kind); }

  // The downed survivor's choice of carrier. claims: peer ids asking to carry them (their `cr` names this survivor);
  // current: who carries them now. The current carrier keeps them while still asking; else the lowest id.
  function chooseCarrier(claims, current) {
    const list = (Array.isArray(claims) ? claims : []).filter(p => typeof p === 'string' && p);
    if (!list.length) return null;
    if (current && list.includes(current)) return current;
    return list.slice().sort()[0];
  }

  // Revive progress for the reviver: dt held adds, a hit (damage > 0) knocks it back. Returns the new progress (s).
  function reviveStep(progress, dt, damage) {
    let p = Math.max(0, finite(progress, 0) + Math.max(0, finite(dt, 0)));
    if (damage > 0) p = Math.max(0, p - RULES.reviveKnock);
    return p;
  }

  // Where a carried body hangs: over the carrier's right shoulder, lying across it, a little behind.
  // Returns {x, y, z, yaw} for the body's feet-to-head line drawn across the carrier.
  function shoulder(c) {
    const yaw = finite(c && c.yaw, 0), x = finite(c && c.x, 0), z = finite(c && c.z, 0), y = finite(c && c.y, 0);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), bx = Math.sin(yaw), bz = Math.cos(yaw);
    return { x: x + rx * .12 + bx * .18, y: y + 1.32, z: z + rz * .12 + bz * .18, yaw: yaw + Math.PI / 2 };
  }

  // The back seat a downed survivor is laid on: the last seat of the vehicle.
  function stretcherSeat(seats) { return Array.isArray(seats) && seats.length > 1 ? seats.length - 1 : -1; }

  // Seconds as m:ss for the HUD.
  function clock(s) { s = Math.max(0, Math.ceil(finite(s, 0))); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  return Object.freeze({ RULES, create, canGoDown, goDown, hit, step, getUp, heal, lastChance, bleedShare, safeShare,
    inSafeZone, safeVehicle, chooseCarrier, reviveStep, shoulder, stretcherSeat, clock });
});
