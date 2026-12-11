/* Touch aim help for The Hollow. A thumb cannot hold a crosshair on a lurching body the way a mouse can, so on touch
   the game gets two light, console-style helps, and nothing else:
   - friction: while the crosshair is on or just beside a creature, dragging turns the view more slowly (slow);
   - pull: while firing or aiming, the view eases toward the nearest creature inside a small cone (cone / aimCone),
     never faster than maxRate, and only until the crosshair is on its body.
   It never fires, never picks a target behind a wall (the game passes only creatures it can see), never snaps.
   The pure part only: HollowAimAssist.pick(view, targets) and .pull(sel, dt, aiming) / .friction(sel).
   view: { x, y, z, yaw, pitch } (the camera; yaw/pitch as the game's YXZ camera, looking down -Z at yaw 0).
   targets: [{ x, y, z, r }] (the point to aim at, and the body's radius). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowAimAssist = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // cone/aimCone: radians beyond the body's own edge in which the pull acts (hip fire / aiming down sights).
  // slowCone: radians beyond the edge in which friction acts. pull: 1/s ease rate. maxRate: rad/s cap on the pull.
  // range/minRange: metres. slow: look multiplier under friction.
  const TUNE = Object.freeze({ cone: .1, aimCone: .16, slowCone: .07, slow: .55, pull: 4.5, maxRate: .75, range: 38, minRange: .5 });

  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // Where target t is from the view: the yaw and pitch it would take to look at it, its angular distance from the
  // crosshair and the angular radius of its body (so a big or close creature catches the crosshair sooner).
  function offset(view, t) {
    const dx = t.x - view.x, dy = t.y - view.y, dz = t.z - view.z, flat = Math.hypot(dx, dz), dist = Math.hypot(flat, dy);
    const pitchTo = Math.atan2(dy, flat), dyaw = wrap(Math.atan2(-dx, -dz) - view.yaw), dpitch = pitchTo - view.pitch;
    return { dyaw, dpitch, dist, ang: Math.hypot(dyaw * Math.cos(pitchTo), dpitch), body: Math.atan2(Math.max(0, t.r || 0), Math.max(dist, .01)) };
  }

  // The creature the help works on, or null: the one nearest the crosshair (counting its size), inside the cone, in
  // range and in front. Distance only breaks near-ties.
  function pick(view, targets, aiming, tune) {
    const T = tune || TUNE, cone = aiming ? T.aimCone : T.cone;
    let best = null, bestScore = Infinity;
    if (!view || !targets) return null;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.y) || !Number.isFinite(t.z)) continue;
      const o = offset(view, t);
      if (o.dist < T.minRange || o.dist > T.range || Math.abs(o.dyaw) > Math.PI / 2) continue;
      const beyond = o.ang - o.body;
      if (beyond > Math.max(cone, T.slowCone)) continue;
      const score = beyond / cone + o.dist / T.range * .25;
      if (score < bestScore) { bestScore = score; best = { index: i, dyaw: o.dyaw, dpitch: o.dpitch, ang: o.ang, body: o.body, dist: o.dist, beyond, inPull: beyond <= cone }; }
    }
    return best;
  }

  // How much one frame turns the view toward sel: { yaw, pitch } to add. Nothing once the crosshair is well inside
  // the body (the player keeps fine control of head or legs), nothing outside the pull cone.
  function pull(sel, dt, tune) {
    const T = tune || TUNE;
    if (!sel || !sel.inPull || !(dt > 0) || sel.ang < sel.body * .35) return { yaw: 0, pitch: 0 };
    const k = 1 - Math.exp(-T.pull * Math.min(dt, .1)), cap = T.maxRate * Math.min(dt, .1);
    let yaw = sel.dyaw * k, pitch = sel.dpitch * k;
    const size = Math.hypot(yaw, pitch);
    if (size > cap) { yaw *= cap / size; pitch *= cap / size; }
    return { yaw, pitch };
  }

  // The look multiplier for a drag this frame: slower while on or beside a body.
  function friction(sel, tune) {
    const T = tune || TUNE;
    return sel && sel.beyond <= T.slowCone ? T.slow : 1;
  }

  return Object.freeze({ TUNE, offset, pick, pull, friction });
});
