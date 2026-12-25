/* The mouse wheel as a gun switch for The Hollow. One notch is one gun, whatever the browser calls a notch:
   - Shift is sprint, and on a Mac Shift+wheel arrives as a sideways scroll (deltaX only): it counts all the same;
   - a notch is 100-120 px on Windows and Linux, a few lines in Firefox, and only about 4 px for a slow turn on a Mac;
   - a trackpad (or a Magic Mouse) has no notches: its many small steps add up to one, at a slower pace.
   Pure: HollowGunWheel.create() returns step(event, now in ms) -> 1 (next gun), -1 (the one before) or 0. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowGunWheel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // notchGap: ms between two notches (a flick of the finger is 40 ms and up; a free-spinning wheel is held to this).
  // padGap/padStep: ms and px of trackpad travel for one gun.
  const TUNE = Object.freeze({ notchGap: 30, padGap: 120, padStep: 50 });
  // A Mac's wheel tick: tenths of 40 px in 16.16 fixed point, so never whole. Trackpads send whole pixels.
  const MAC_TICK = 4.000244140625;

  function isNotch(e, d) {
    if (e.deltaMode) return true;
    const size = Math.abs(d), ticks = size / MAC_TICK;
    if (size >= TUNE.padStep && e.wheelDelta && e.wheelDelta % 120 === 0) return true;
    return size % 1 !== 0 && ticks > .9 && Math.abs(ticks - Math.round(ticks)) < .01;
  }

  function create() {
    let travel = 0, last = -Infinity;
    return function step(e, now) {
      const d = e.deltaY || (e.shiftKey ? e.deltaX : 0) || 0, way = Math.sign(d);
      if (!way) return 0;
      if (isNotch(e, d)) {
        travel = 0;
        if (now - last < TUNE.notchGap) return 0;
        last = now; return way;
      }
      if (way !== Math.sign(travel)) travel = 0;
      travel += d;
      if (Math.abs(travel) < TUNE.padStep || now - last < TUNE.padGap) return 0;
      travel = 0; last = now; return way;
    };
  }

  return Object.freeze({ TUNE, isNotch, create });
});
