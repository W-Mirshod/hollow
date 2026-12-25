/* The survivor's guns: layered gunshots that ring down a shared corridor reverb, reload and equip foley,
   hit-marker ticks, bullet impacts and brass. The caller owns the context, its master gain, the listener and
   all game timing; every call schedules finite one-shots on the audio clock and returns a voice id or null. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.HollowWeaponAudio = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_VOICES = 16, LEAD = .005, FADE = .02, STEAL = .012, MERGE = .025, UNMASK = .02, CASING_GAP = .2, CLUSTER = .03;
  const RELOAD_RANGE = [.1, 20];
  // A full mix retires the oldest voice of the lowest tier; the hit marker outranks everything, so it is never dropped.
  const PRIORITY = Object.freeze({ casing: 0, impact: 1, remoteShot: 2, dry: 3, equip: 3, reload: 4, shot: 5, hitMarker: 6 });
  // Gunshot layers. crack [shelf Hz, boost dB, length s, peak]: the broadband snap. body [band Hz from, to, Q, decay s,
  // peak]: the blast. thump [Hz from, to, glide s, decay s, peak]: the punch. All three are saturated together by `drive`.
  // mech [delay s, band Hz, decay s, peak, attack s]: bolt, slide or pump strikes. level = voice gain, send = corridor tail.
  const GUNS = {
    rifle: { level: .31, drive: 2.4, send: .5, ping: 2650, mechQ: 3.2,
      crack: [3400, 8, .0035, .85], body: [1150, 380, .7, .09, 3.1], thump: [165, 56, .07, .13, .56],
      mech: [[.019, 2300, .022, .45], [.033, 3300, .018, .34]] },
    pistol: { level: .36, drive: 2.2, send: .42, ping: 3100, mechQ: 3.6,
      crack: [3900, 9, .0025, .95], body: [1450, 450, .75, .06, 2.8], thump: [220, 84, .045, .085, .52],
      mech: [[.018, 2900, .016, .42], [.03, 3800, .014, .32]] },
    shotgun: { level: .33, drive: 2.9, send: .8, ping: 2100, mechQ: 2.2,
      crack: [2900, 7, .0055, .85], body: [700, 170, .55, .18, 3.2], thump: [130, 53, .12, .28, .72],
      // A light rattle with the blast, then the pump racked back and slammed home from ~.35 s.
      mech: [[.026, 1900, .02, .18], [.35, 1350, .05, .45, .007], [.47, 2500, .045, .55]],
      thunks: [[.352, 190, .05, .3], [.472, 240, .045, .38]] },
    // A quick, bright 9 mm crack with little body: built to be fired fifteen times a second.
    smg: { level: .27, drive: 2, send: .38, ping: 3350, mechQ: 3.4,
      crack: [4200, 8, .0024, .82], body: [1650, 540, .8, .045, 2.5], thump: [240, 90, .032, .065, .42],
      mech: [[.019, 3200, .012, .36], [.029, 4300, .01, .24]] },
    // The .44: a huge flat slap and boom that rings down the corridor, then the cylinder's loose rattle.
    magnum: { level: .4, drive: 3.2, send: .85, ping: 2350, mechQ: 2.6,
      crack: [3000, 10, .005, 1], body: [880, 200, .6, .16, 3.3], thump: [150, 52, .09, .22, .8],
      mech: [[.022, 1650, .03, .2], [.05, 2600, .02, .16]] },
    // The marksman rifle: the hardest crack of all, then the bolt worked up, back, forward and down from ~.4 s.
    marksman: { level: .42, drive: 3.4, send: .95, ping: 2200, mechQ: 2.8,
      crack: [3600, 11, .0045, 1], body: [1050, 230, .6, .15, 3.4], thump: [140, 50, .1, .24, .78],
      mech: [[.022, 2100, .02, .14], [.4, 2900, .025, .45], [.47, 1500, .035, .5, .004], [.64, 2300, .03, .5], [.73, 1300, .04, .45, .003]],
      thunks: [[.472, 210, .04, .22], [.732, 230, .04, .3]] },
    // The belt-fed gun: heavier than the carbine, with the feed pawl and links chattering after every round.
    lmg: { level: .34, drive: 2.7, send: .6, ping: 2500, mechQ: 2.8,
      crack: [3300, 8, .004, .9], body: [1000, 300, .65, .11, 3.2], thump: [150, 54, .08, .16, .62],
      mech: [[.018, 1900, .02, .38], [.03, 2700, .016, .3], [.043, 3700, .012, .22]] },
    // The crossbow: no blast at all, a dry string slap and the limbs humming; almost nothing reaches the corridor.
    crossbow: { level: .2, drive: 1.3, send: .22, ping: 0, mechQ: 4,
      crack: [2600, 6, .0022, .22], body: [900, 280, .9, .045, 1.1], thump: [160, 60, .04, .07, .55],
      mech: [[.022, 620, .14, .55, .002], [.034, 2300, .03, .3], [.05, 410, .09, .25, .004]] },
    // The coach gun: both barrels' worth of the shotgun's boom, deeper and longer, and nothing to rack.
    coach: { level: .37, drive: 3.1, send: .9, ping: 1900, mechQ: 2,
      crack: [2800, 8, .0055, .9], body: [640, 150, .5, .2, 3.4], thump: [120, 50, .13, .3, .82],
      mech: [[.024, 1700, .02, .15]] },
    // The flare pistol: a hollow thoomp, then the flare hissing away from the muzzle.
    flare: { level: .3, drive: 1.9, send: .6, ping: 0, mechQ: .8,
      crack: [2300, 6, .0045, .5], body: [520, 180, .6, .14, 2.4], thump: [140, 52, .09, .22, .75],
      mech: [[.03, 5200, .32, .3, .01], [.05, 3600, .25, .2, .02]] },
    // The nail gun: a pneumatic punch and the driver blowing back, a short hiss of air, no corridor-filling crack.
    nailgun: { level: .24, drive: 1.6, send: .28, ping: 3600, mechQ: 2.4,
      crack: [3200, 6, .002, .55], body: [2200, 900, 1.2, .03, 1.6], thump: [180, 64, .03, .05, .42],
      mech: [[.022, 4600, .06, .35, .004], [.03, 1600, .02, .3]] },
    // The AA-12: the shotgun's boom on a fast open bolt, the drum rattling after every shell.
    auto: { level: .32, drive: 2.9, send: .75, ping: 2000, mechQ: 2.3,
      crack: [2850, 7, .005, .85], body: [680, 170, .55, .15, 3.1], thump: [125, 52, .1, .22, .7],
      mech: [[.02, 1700, .02, .3], [.034, 2400, .016, .22]] },
    // The minigun: a tight snarl of rounds built to run at twenty a second, light on each, heavy all together.
    minigun: { level: .25, drive: 2.6, send: .45, ping: 2800, mechQ: 3,
      crack: [3600, 8, .0022, .8], body: [1300, 420, .8, .04, 2.7], thump: [170, 70, .03, .05, .5],
      mech: [[.02, 2600, .01, .28]] },
    // The .50: a huge concussive blast and a long ringing tail, the brake spitting sideways.
    barrett: { level: .46, drive: 3.4, send: .95, ping: 1800, mechQ: 2.4,
      crack: [3200, 12, .0055, 1], body: [760, 150, .5, .24, 3.4], thump: [140, 52, .14, .34, .95],
      mech: [[.03, 1500, .04, .3], [.16, 2600, .02, .3]] },
    // The grenade launcher: a deep hollow thoonk, the cylinder clicking round.
    launcher: { level: .34, drive: 2, send: .55, ping: 0, mechQ: 1,
      crack: [2100, 6, .004, .4], body: [420, 140, .55, .16, 2.6], thump: [130, 52, .1, .24, .9],
      mech: [[.025, 900, .03, .25], [.12, 2200, .02, .35]] },
    // The rocket: the launch cough and the motor tearing away.
    rpg: { level: .44, drive: 3, send: .95, ping: 0, mechQ: .7,
      crack: [2400, 8, .0055, .8], body: [380, 120, .4, .3, 3.2], thump: [140, 52, .16, .3, .9],
      mech: [[.03, 4800, .5, .45, .02], [.08, 3200, .4, .3, .03]] },
    // The flamethrower: a roaring breath of fuel, no crack at all.
    flamer: { level: .26, drive: 1.6, send: .3, ping: 0, mechQ: .6,
      crack: [2000, 6, .002, .12], body: [700, 250, .5, .09, 1.6], thump: [150, 58, .06, .1, .35],
      mech: [[.02, 3000, .05, .25, .01], [.03, 900, .12, .4, .01]] }
  };
  const IMPACTS = { flesh: { level: .34, send: .1 }, metal: { level: .34, send: .3 }, concrete: { level: .32, send: .2 },
    wood: { level: .6, send: .15 } };
  // Flesh impacts by where the round went (impact('flesh', { variant, weight })): the default wet thwack, a skull or
  // spine cracking, a heavy round thumping into a torso, and a wet squelch through a gut or a limb.
  const FLESH = Object.freeze(['thwack', 'bone', 'meaty', 'squelch']);
  // Spent brass: partials [Hz, second partial ratio, its level], ring decay s, bounces; the shotgun hull is a dull plastic tok.
  const CASINGS = {
    rifle: { level: .045, delay: [.42, .75], partials: [4300, 2.32, .5], ring: .08, bounces: 3, click: 5200 },
    pistol: { level: .04, delay: [.35, .6], partials: [6100, 1.93, .45], ring: .055, bounces: 3, click: 6500 },
    shotgun: { level: .055, delay: [.45, .8], partials: [760, 2.95, .3], ring: .03, bounces: 2, click: 1400 },
    // A revolver keeps its brass until the reload, so the .44 has none here; the marksman case flies when the bolt opens.
    smg: { level: .035, delay: [.35, .6], partials: [6400, 1.9, .45], ring: .05, bounces: 3, click: 6800 },
    marksman: { level: .055, delay: [.58, .79], partials: [3500, 2.4, .5], ring: .11, bounces: 3, click: 4600 },
    lmg: { level: .05, delay: [.4, .7], partials: [4100, 2.3, .5], ring: .085, bounces: 3, click: 5000 },
    auto: { level: .05, delay: [.42, .74], partials: [760, 2.95, .3], ring: .03, bounces: 2, click: 1400 },
    minigun: { level: .03, delay: [.36, .6], partials: [4000, 2.3, .5], ring: .07, bounces: 2, click: 5000 },
    barrett: { level: .045, delay: [.45, .72], partials: [2600, 2.4, .5], ring: .16, bounces: 3, click: 3800 }
  };
  const FLOORS = {
    concrete: { ring: 1, level: 1, tone: 1, click: 1 }, tile: { ring: 1.15, level: 1.05, tone: 1.04, click: 1.1 },
    metal: { ring: 1.45, level: 1.08, tone: .97, click: 1 }, wood: { ring: .45, level: .8, tone: .9, click: .7 },
    carpet: { ring: .2, level: .4, tone: .85, click: .35 }, grass: { ring: .15, level: .3, tone: .85, click: .3 }
  };
  // Foley strikes on three lanes: a = handling/thunk noise band, b = bright click band, c = metal ring.
  // [time, lane, Hz, attack s, decay s, peak]. Dry and equip times are seconds; reload times are fractions of the reload.
  const DRY = {
    rifle: [[0, 'b', 3400, .0003, .014, 1], [.001, 'c', 1350, .001, .035, .25], [.03, 'b', 2500, .0004, .01, .25]],
    pistol: [[0, 'b', 4200, .0003, .011, 1], [.001, 'c', 1800, .001, .03, .22]],
    shotgun: [[0, 'b', 2300, .0004, .016, 1], [.001, 'c', 900, .001, .04, .3], [.04, 'b', 1800, .0005, .012, .2]],
    smg: [[0, 'b', 3800, .0003, .012, 1], [.001, 'c', 1500, .001, .03, .22]],
    // The hammer falls on a spent chamber, and the cylinder indexes on.
    magnum: [[0, 'b', 2600, .0004, .015, 1], [.001, 'c', 1100, .001, .05, .3], [.035, 'b', 3300, .0004, .01, .3]],
    marksman: [[0, 'b', 3000, .0004, .014, 1], [.001, 'c', 1250, .001, .04, .26]],
    lmg: [[0, 'b', 2900, .0004, .016, 1], [.001, 'c', 1000, .001, .045, .3], [.03, 'b', 2200, .0005, .012, .25]],
    // The trigger falls on an empty rail; both hammers on spent shells; the flare hammer; the nail gun's driver.
    crossbow: [[0, 'b', 2100, .0004, .016, .8], [.002, 'a', 700, .003, .04, .4]],
    coach: [[0, 'b', 2400, .0004, .015, 1], [.001, 'c', 950, .001, .045, .3], [.05, 'b', 2300, .0004, .015, .8]],
    flare: [[0, 'b', 2200, .0004, .016, 1], [.001, 'c', 800, .001, .04, .25]],
    nailgun: [[0, 'a', 3800, .003, .05, .6], [.004, 'b', 2900, .0004, .012, .5]],
    auto: [[0, 'b', 2300, .0004, .016, 1], [.001, 'c', 900, .001, .04, .3]],
    minigun: [[0, 'b', 2600, .0004, .014, 1], [.002, 'c', 1200, .001, .04, .3]],
    barrett: [[0, 'b', 2800, .0004, .016, 1], [.001, 'c', 1000, .001, .05, .3]],
    launcher: [[0, 'b', 2100, .0004, .016, 1], [.03, 'c', 700, .001, .05, .3]],
    rpg: [[0, 'b', 2300, .0004, .02, .9], [.002, 'a', 500, .003, .05, .4]],
    flamer: [[0, 'b', 2200, .0004, .014, .6], [.004, 'a', 2600, .005, .06, .4]]
  };
  const EQUIP = {
    rifle: [[0, 'a', 1100, .05, .1, .5], [.05, 'b', 3800, .0005, .012, .32], [.085, 'b', 4300, .0005, .01, .24],
      [.13, 'b', 3500, .0005, .012, .2], [.2, 'b', 2600, .0006, .03, .85], [.2, 'a', 640, .002, .05, .55], [.202, 'c', 520, .001, .045, .3]],
    pistol: [[0, 'a', 1500, .02, .03, .4], [.035, 'a', 2900, .012, .03, .45], [.11, 'b', 4200, .0004, .014, .7],
      [.112, 'c', 900, .001, .03, .2]],
    shotgun: [[0, 'a', 800, .07, .12, .5], [.06, 'b', 2100, .0006, .02, .3], [.09, 'b', 1900, .0006, .018, .26],
      [.12, 'b', 2200, .0006, .02, .22], [.24, 'b', 1800, .0008, .04, .9], [.24, 'a', 420, .003, .07, .6], [.242, 'c', 330, .001, .06, .35]],
    // Brought up, then the cocking handle slapped down.
    smg: [[0, 'a', 1300, .04, .08, .5], [.05, 'b', 4000, .0005, .012, .3], [.09, 'b', 3600, .0005, .01, .25],
      [.17, 'b', 3000, .0006, .025, .8], [.17, 'a', 700, .002, .045, .5], [.172, 'c', 600, .001, .04, .25]],
    // Drawn, and the hammer thumbed back: two clicks.
    magnum: [[0, 'a', 1200, .03, .06, .45], [.06, 'b', 3400, .0004, .012, .4], [.14, 'b', 2800, .0005, .02, .85],
      [.142, 'c', 1300, .001, .05, .3], [.2, 'a', 900, .01, .04, .3]],
    // Shouldered, and the bolt checked: up, back, home.
    marksman: [[0, 'a', 900, .06, .1, .5], [.07, 'b', 2400, .0006, .02, .35], [.16, 'b', 2000, .0008, .03, .7],
      [.16, 'a', 500, .003, .06, .55], [.24, 'b', 2900, .0006, .025, .8], [.242, 'c', 700, .001, .05, .3]],
    // A heavy lift with the belt rattling, and the charging handle.
    lmg: [[0, 'a', 700, .08, .14, .6], [.07, 'b', 1900, .0006, .02, .3], [.12, 'a', 480, .004, .06, .5], [.2, 'b', 1700, .0008, .04, .9],
      [.2, 'a', 380, .003, .08, .65], [.203, 'c', 300, .001, .07, .35], [.3, 'b', 2600, .0006, .02, .4]],
    // Lifted, and the string checked: a soft creak and the safety clicked off.
    crossbow: [[0, 'a', 800, .06, .1, .45], [.1, 'a', 420, .02, .09, .3], [.14, 'a', 2600, .01, .03, .2], [.18, 'b', 3000, .0005, .015, .55]],
    // Snapped shut with a heavy clack, both hammers thumbed back.
    coach: [[0, 'a', 750, .07, .12, .5], [.16, 'b', 2300, .0008, .035, .9], [.16, 'a', 450, .003, .07, .6], [.162, 'c', 350, .001, .06, .3],
      [.26, 'b', 3200, .0005, .012, .5], [.31, 'b', 3000, .0005, .012, .5]],
    // A hollow plastic draw and the hammer cocked.
    flare: [[0, 'a', 1400, .03, .05, .4], [.06, 'a', 700, .02, .06, .3], [.12, 'b', 2500, .0005, .02, .7], [.122, 'a', 900, .004, .04, .3]],
    // Picked up by the handle, the air line knocked against it, the safety trip pressed.
    nailgun: [[0, 'a', 900, .05, .1, .5], [.08, 'c', 420, .002, .08, .25], [.2, 'a', 3600, .004, .06, .4], [.24, 'b', 2400, .0006, .02, .6]],
    auto: [[0, 'a', 750, .07, .12, .5], [.08, 'b', 2100, .0006, .02, .4], [.2, 'b', 1800, .0008, .04, .9], [.2, 'a', 420, .003, .07, .6]],
    minigun: [[0, 'a', 600, .1, .2, .7], [.1, 'b', 1700, .0008, .03, .4], [.2, 'a', 380, .004, .08, .6], [.26, 'c', 300, .001, .07, .35]],
    barrett: [[0, 'a', 700, .09, .14, .6], [.12, 'b', 2200, .0008, .03, .7], [.24, 'b', 2900, .0006, .025, .85], [.242, 'c', 600, .001, .06, .3]],
    launcher: [[0, 'a', 750, .07, .12, .5], [.08, 'b', 2600, .0006, .015, .4], [.14, 'b', 2200, .0008, .03, .8], [.142, 'c', 500, .001, .07, .3]],
    rpg: [[0, 'a', 600, .09, .14, .6], [.16, 'a', 400, .005, .08, .5], [.22, 'b', 2400, .0008, .02, .6], [.222, 'c', 700, .001, .05, .25]],
    flamer: [[0, 'a', 800, .07, .12, .5], [.12, 'a', 3000, .02, .14, .35], [.22, 'b', 2600, .0006, .02, .6], [.27, 'c', 500, .001, .05, .3]]
  };
  const RELOADS = {
    // Mag release click, mag out, pouch rustle, mag in and seat; an empty rifle also slams its bolt home.
    rifle: { nominal: 2.15, level: .38, steps: [
      [.06, 'b', 3600, .0005, .012, .55], [.064, 'c', 2250, .001, .03, .14],
      [.12, 'a', 1150, .018, .07, .45], [.168, 'a', 520, .002, .05, .5], [.17, 'b', 1900, .001, .02, .3],
      [.33, 'a', 1000, .03, .06, .22], [.38, 'a', 1350, .022, .05, .17], [.44, 'a', 880, .03, .07, .2],
      [.58, 'a', 1500, .014, .04, .4], [.645, 'b', 2800, .0008, .03, .95], [.646, 'a', 620, .002, .06, .7], [.65, 'c', 1650, .001, .05, .2]],
      empty: [[.83, 'b', 3200, .0006, .035, 1], [.831, 'a', 480, .002, .07, .8], [.835, 'c', 1100, .001, .07, .26]],
      full: [[.8, 'a', 700, .01, .05, .25]] },
    // Mag release, the mag dropping and clattering on the floor, a fresh mag seated, the slide snapping forward.
    pistol: { nominal: 1.45, level: .38, steps: [
      [.06, 'b', 4200, .0004, .01, .5], [.1, 'a', 1700, .01, .04, .32],
      [.31, 'a', 380, .002, .06, .55], [.311, 'b', 2600, .0008, .025, .42], [.313, 'c', 3150, .001, .06, .12],
      [.37, 'a', 420, .002, .04, .25], [.372, 'b', 3000, .0008, .018, .2],
      [.55, 'a', 1900, .012, .03, .35], [.6, 'b', 3400, .0006, .025, .85], [.601, 'a', 760, .002, .05, .55],
      [.82, 'b', 3800, .0005, .03, 1], [.821, 'a', 950, .002, .055, .7], [.825, 'c', 1950, .001, .06, .24]] },
    // Shells thumbed in one by one (four when empty), then the pump.
    shotgun: { nominal: 2.85, level: .38, shells: { empty: [.1, .27, .44, .61], full: [.12, .32, .52] },
      shell: [[0, 'a', 1450, .012, .03, .3], [.012, 'b', 2400, .0006, .016, .7], [.013, 'c', 270, .002, .05, .28]],
      pump: [[.8, 'a', 1300, .008, .05, .6], [.801, 'b', 1850, .002, .03, .4], [.84, 'a', 620, .003, .05, .7],
        [.841, 'b', 2600, .0008, .035, 1], [.843, 'c', 900, .001, .05, .2]] },
    // Like the carbine, quicker and lighter; an empty KV-9 has its cocking handle slapped down.
    smg: { nominal: 1.75, level: .36, steps: [
      [.07, 'b', 4000, .0005, .01, .5], [.11, 'a', 1300, .015, .06, .42], [.16, 'a', 560, .002, .045, .45],
      [.3, 'a', 1100, .03, .06, .2], [.4, 'a', 1400, .02, .05, .16],
      [.56, 'a', 1600, .012, .035, .4], [.62, 'b', 3000, .0008, .025, .9], [.621, 'a', 700, .002, .05, .6], [.625, 'c', 1800, .001, .045, .18]],
      empty: [[.82, 'b', 3500, .0006, .03, 1], [.821, 'a', 520, .002, .06, .75], [.825, 'c', 1300, .001, .06, .24]],
      full: [[.8, 'a', 750, .01, .05, .25]] },
    // Latch, the crane swung out with a ring, the ejector rod and six cases tinkling on the floor, a speedloader in and
    // twisted free, the cylinder snapped shut; an empty revolver has its hammer thumbed back too.
    magnum: { nominal: 3.1, level: .38, steps: [
      [.04, 'b', 3600, .0005, .012, .55], [.09, 'a', 1400, .01, .05, .45], [.092, 'c', 1900, .001, .08, .22],
      [.22, 'a', 900, .012, .05, .5], [.225, 'b', 2400, .0008, .02, .5],
      [.28, 'c', 5200, .0005, .05, .3], [.3, 'c', 4700, .0005, .045, .26], [.325, 'c', 5600, .0005, .04, .24],
      [.35, 'c', 4900, .0005, .04, .2], [.38, 'c', 5300, .0005, .035, .18], [.41, 'c', 4500, .0005, .035, .15],
      [.48, 'a', 1500, .03, .06, .25], [.58, 'a', 1100, .01, .04, .45], [.6, 'b', 2500, .0008, .02, .6],
      [.67, 'b', 3000, .0006, .015, .55], [.72, 'a', 620, .004, .05, .3],
      [.82, 'b', 2700, .0008, .03, 1], [.821, 'a', 650, .002, .06, .65], [.823, 'c', 1500, .001, .06, .22]],
      empty: [[.92, 'b', 3800, .0005, .02, .75]],
      full: [[.9, 'a', 800, .01, .04, .2]] },
    // The bolt opened, five rounds (four with one left) thumbed through the action, and the bolt closed.
    marksman: { nominal: 3.4, level: .38, shells: { empty: [.18, .3, .42, .54, .66], full: [.24, .38, .52, .66] },
      open: [[.04, 'b', 3000, .0006, .02, .6], [.045, 'c', 1100, .001, .04, .18], [.09, 'a', 1400, .01, .04, .5], [.1, 'b', 2200, .0008, .03, .55]],
      shell: [[0, 'a', 1600, .01, .025, .3], [.01, 'b', 2700, .0006, .014, .65], [.011, 'c', 2900, .001, .03, .18]],
      pump: [[.84, 'a', 1500, .008, .04, .55], [.85, 'b', 2300, .0008, .03, .7], [.91, 'b', 3100, .0006, .025, 1], [.912, 'c', 1100, .001, .05, .22]] },
    // Feed cover up, the empty box unhooked, a full one hung, the belt laid link by link in the tray and the cover
    // slammed; an empty gun is also charged.
    lmg: { nominal: 4.6, level: .4, steps: [
      [.04, 'b', 3000, .0006, .015, .55], [.08, 'a', 900, .01, .05, .45], [.082, 'c', 800, .001, .07, .2],
      [.17, 'a', 700, .02, .06, .4], [.22, 'b', 2000, .0008, .02, .4], [.3, 'a', 420, .004, .07, .6],
      [.4, 'a', 900, .04, .08, .25], [.46, 'a', 380, .004, .08, .7], [.462, 'b', 1600, .001, .03, .5],
      [.55, 'b', 3400, .0005, .01, .3], [.58, 'b', 3200, .0005, .01, .28], [.61, 'b', 3500, .0005, .01, .26], [.64, 'a', 1200, .015, .04, .3],
      [.74, 'b', 2400, .0008, .035, 1], [.741, 'a', 500, .003, .07, .75], [.745, 'c', 700, .001, .07, .25]],
      empty: [[.88, 'b', 3000, .0006, .03, .9], [.881, 'a', 600, .002, .06, .65], [.885, 'c', 1200, .001, .06, .22]],
      full: [[.86, 'a', 700, .01, .05, .25]] },
    // The cocking lever folded out and ratcheted back, the string catching on the latch, a bolt drawn from the quiver,
    // laid on the rail and pushed home under the retainer.
    crossbow: { nominal: 1.9, level: .36, steps: [
      [.05, 'b', 2600, .0006, .015, .5], [.08, 'a', 900, .012, .05, .4],
      [.18, 'b', 3100, .0004, .008, .35], [.24, 'b', 3000, .0004, .008, .36], [.3, 'b', 3200, .0004, .008, .38], [.36, 'b', 3050, .0004, .008, .4],
      [.42, 'b', 3150, .0004, .008, .42], [.2, 'a', 380, .05, .25, .25],
      [.55, 'b', 2800, .0006, .03, 1], [.551, 'a', 520, .002, .06, .7], [.553, 'c', 1500, .001, .08, .25],
      [.64, 'a', 1700, .02, .05, .3], [.72, 'a', 2400, .03, .06, .25], [.84, 'b', 2200, .0006, .02, .7], [.842, 'c', 2600, .001, .04, .15]],
      // Shot dry, the safety has dropped on: thumb it back off.
      empty: [[.92, 'b', 3000, .0005, .015, .55]],
      full: [[.9, 'a', 900, .01, .04, .2]] },
    // Top lever over, the barrels dropped, both hulls flung out by the ejectors, two fresh shells in and the gun slammed shut.
    coach: { nominal: 2.4, level: .38, steps: [
      [.03, 'b', 2900, .0005, .012, .6], [.12, 'a', 700, .006, .06, .55], [.122, 'c', 620, .001, .07, .25],
      [.25, 'a', 1100, .002, .03, .5], [.252, 'b', 1700, .0006, .015, .35], [.33, 'a', 330, .002, .05, .35], [.36, 'a', 300, .002, .05, .3],
      [.5, 'a', 1400, .012, .03, .3], [.512, 'b', 2400, .0006, .016, .6], [.62, 'a', 1450, .012, .03, .3], [.632, 'b', 2300, .0006, .016, .6],
      [.86, 'b', 2400, .0008, .035, 1], [.861, 'a', 480, .003, .07, .75], [.864, 'c', 880, .001, .06, .3]],
      // Both fired: both hammers thumbed back. With a shell still in, only the empty side is cocked.
      empty: [[.92, 'b', 3100, .0005, .012, .55], [.95, 'b', 3000, .0005, .012, .55]],
      full: [[.93, 'b', 3100, .0005, .012, .55]] },
    // The latch, the barrel tipped down, the spent case pulled and dropped, a fresh flare in and the barrel closed.
    flare: { nominal: 1.6, level: .36, steps: [
      [.05, 'b', 2600, .0006, .014, .55], [.15, 'a', 1000, .008, .05, .5],
      [.3, 'a', 1500, .01, .03, .35], [.36, 'c', 2100, .001, .05, .2], [.4, 'a', 520, .002, .05, .35],
      [.56, 'a', 1300, .02, .04, .35], [.6, 'b', 1900, .0008, .02, .45],
      [.83, 'b', 2600, .0008, .03, .95], [.831, 'a', 620, .002, .06, .6]],
      empty: [[.92, 'b', 2900, .0005, .015, .6]],
      full: [[.9, 'a', 800, .01, .04, .2]] },
    // The follower pulled back and latched, the empty strip out, a new strip of nails in and the follower let go.
    nailgun: { nominal: 2.05, level: .36, steps: [
      [.06, 'b', 3300, .0005, .012, .5], [.12, 'a', 1500, .02, .06, .4], [.2, 'b', 2700, .0006, .015, .55],
      [.3, 'a', 650, .006, .05, .4], [.34, 'c', 3800, .001, .04, .15],
      [.5, 'a', 900, .01, .05, .4], [.56, 'b', 2200, .0006, .02, .6], [.6, 'c', 4100, .001, .05, .18],
      [.76, 'b', 3000, .0006, .025, .9], [.761, 'c', 1400, .001, .06, .25], [.77, 'a', 4200, .004, .08, .3]],
      // Run dry, the lockout trips: the nose is pressed to reset it.
      empty: [[.88, 'b', 3400, .0005, .012, .6]],
      full: [[.86, 'a', 1200, .01, .04, .2]] },
    // The drum unlatched and dropped, a full one swung up and seated, the bolt racked.
    auto: { nominal: 3.2, level: .38, steps: [
      [.06, 'b', 2600, .0006, .015, .55], [.14, 'a', 900, .012, .06, .5], [.2, 'a', 420, .003, .07, .6],
      [.45, 'a', 1100, .02, .06, .35], [.6, 'b', 2300, .0008, .03, .95], [.601, 'a', 520, .002, .07, .7], [.605, 'c', 900, .001, .06, .25]],
      empty: [[.84, 'b', 2800, .0006, .03, 1], [.841, 'a', 500, .002, .06, .7]],
      full: [[.82, 'a', 700, .01, .05, .25]] },
    // The ammunition box unhooked and a new one hung, the belt fed into the gun, the cover slammed.
    minigun: { nominal: 5.6, level: .4, steps: [
      [.05, 'b', 2800, .0006, .015, .5], [.12, 'a', 700, .02, .07, .45], [.2, 'a', 380, .004, .08, .7],
      [.4, 'a', 600, .03, .08, .5], [.48, 'a', 360, .004, .08, .7], [.55, 'b', 3300, .0005, .01, .3], [.6, 'b', 3100, .0005, .01, .3],
      [.65, 'b', 3400, .0005, .01, .3], [.78, 'b', 2400, .0008, .035, 1], [.781, 'a', 480, .003, .07, .75], [.785, 'c', 650, .001, .07, .25]],
      empty: [[.9, 'b', 2900, .0006, .03, .9], [.901, 'a', 550, .002, .06, .6]],
      full: [[.88, 'a', 700, .01, .05, .25]] },
    // The heavy magazine out and in, the charging handle hauled back.
    barrett: { nominal: 3.9, level: .4, steps: [
      [.06, 'b', 3000, .0006, .015, .55], [.12, 'a', 800, .02, .07, .5], [.2, 'a', 380, .003, .07, .6],
      [.5, 'a', 1200, .02, .05, .4], [.58, 'b', 2600, .0008, .03, .95], [.581, 'a', 560, .002, .06, .7], [.585, 'c', 1100, .001, .06, .2]],
      empty: [[.82, 'b', 3000, .0006, .035, 1], [.821, 'a', 450, .002, .07, .8], [.825, 'c', 900, .001, .07, .26]],
      full: [[.8, 'a', 700, .01, .05, .25]] },
    // The frame swung open, six fat shells pushed into the cylinder, wound and closed.
    launcher: { nominal: 4.2, level: .38, steps: [
      [.05, 'b', 2600, .0006, .015, .5], [.1, 'a', 900, .02, .08, .45],
      [.25, 'a', 1100, .012, .04, .35], [.26, 'b', 1900, .0006, .02, .6], [.36, 'a', 1100, .012, .04, .35], [.37, 'b', 1900, .0006, .02, .6],
      [.47, 'a', 1100, .012, .04, .35], [.48, 'b', 1900, .0006, .02, .6], [.58, 'a', 1100, .012, .04, .35], [.59, 'b', 1900, .0006, .02, .6],
      [.8, 'a', 900, .02, .1, .5], [.84, 'b', 2400, .0008, .03, 1], [.842, 'c', 800, .001, .05, .25]],
      empty: [[.92, 'b', 2900, .0005, .015, .6]],
      full: [[.9, 'a', 800, .01, .04, .2]] },
    // A new rocket slid into the tube and seated with a clack.
    rpg: { nominal: 3.3, level: .38, steps: [
      [.1, 'a', 700, .03, .08, .45], [.3, 'a', 500, .05, .1, .4], [.55, 'a', 900, .03, .07, .45],
      [.7, 'b', 2200, .0008, .03, .95], [.701, 'a', 420, .003, .07, .7], [.705, 'c', 800, .001, .06, .25]],
      empty: [[.88, 'b', 2800, .0005, .015, .6]],
      full: [[.86, 'a', 800, .01, .04, .2]] },
    // The tank valve shut, the spent bottle off, a fresh one on, the valve opened with a hiss.
    flamer: { nominal: 3.6, level: .38, steps: [
      [.05, 'b', 2600, .0006, .015, .55], [.12, 'c', 900, .001, .1, .25], [.25, 'a', 600, .02, .08, .5],
      [.45, 'a', 500, .02, .08, .5], [.6, 'b', 2200, .0008, .03, .8], [.62, 'c', 700, .001, .08, .3],
      [.8, 'a', 3600, .05, .3, .4]],
      empty: [[.92, 'b', 2900, .0005, .015, .55]],
      full: [[.9, 'a', 800, .01, .04, .2]] }
  };
  // Recorded takes (samples.js) stand in for the crack and body of a shot, the clicks and thunks of handling, brass and
  // hits, at these levels; the timing, the pumps, the low-ammo ping and the room stay the ones above.
  const RECORDED = Object.freeze({ shot: 1.5, action: 1.5, foley: 2.2, brass: 9, flesh: 1.6, metal: 1.5, concrete: 1.7, wood: .9 });
  const MARKER = { level: .31, headshot: .8, armored: .92, heavy: 1.12 };
  const DRY_LEVEL = .3, EQUIP_LEVEL = .3;
  // The shared corridor: a ~1.45 s stereo impulse with sparse early reflections and a darkening diffuse tail, plus a slapback.
  const ROOM = { length: 1.45, rt60: 1.25, early: 2.6, wet: .9, slap: .092, slapLevel: .2, slapTone: 2300, lowCut: 160 };
  // [seconds, level]: floor and ceiling first, then side walls bouncing back and forth, then the far corridor ends.
  const REFLECTIONS = [[.0042, .9], [.0071, -.7], [.0093, .8], [.0131, -.55], [.0178, .6], [.0226, -.45], [.0264, .42],
    [.0318, -.36], [.0365, .33], [.0442, -.28], [.0521, .25], [.0613, -.2], [.0705, .18], [.0864, -.14]];

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const owns = (table, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key);
  const numeric = value => typeof value === 'number' && Number.isFinite(value) ? value : NaN;
  const decibels = value => Math.pow(10, value / 20);
  const EMPTY = Object.freeze({});
  const settings = value => value === undefined || value === null ? EMPTY : typeof value === 'object' ? value : null;
  const curves = new Map();
  // Odd tanh saturation normalised to ±1: silent at rest, denser and punchier as the drive rises.
  function saturation(drive) {
    const key = Math.round(drive * 100) / 100;
    if (!curves.has(key)) {
      const curve = new Float32Array(1025), norm = Math.tanh(key);
      for (let index = 0; index < curve.length; index++) curve[index] = Math.tanh(key * (index * 2 / (curve.length - 1) - 1)) / norm;
      curves.set(key, curve);
    }
    return curves.get(key);
  }
  let limiter = null;
  // Fed at half level: unity gain near silence, a soft knee above, never past ±.95.
  function limiterCurve() {
    if (!limiter) {
      limiter = new Float32Array(1025);
      for (let index = 0; index < limiter.length; index++) limiter[index] = .95 * Math.tanh(2 * (index * 2 / (limiter.length - 1) - 1) / .95);
    }
    return limiter;
  }
  // The corridor impulse depends only on the sample rate, so it is computed once per rate and copied into each
  // context's buffer. A fixed generator: the room never depends on, or consumes, the injected random source.
  const impulses = new Map();
  function corridor(rate) {
    if (impulses.has(rate)) return impulses.get(rate);
    const length = Math.max(2, Math.round(rate * ROOM.length)), early = ROOM.early * Math.sqrt(rate / 48000);
    const fall = Math.exp(-6.9078 / (ROOM.rt60 * rate)), darken = Math.exp(-2.4 / rate);
    let seed = 0x1f2e3d4c;
    const white = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 2147483648 - 1; };
    const channels = [0, 1].map(channel => {
      const data = new Float32Array(length);
      let smooth = 0, pole = 0, level = 1, bright = 9000, energy = 0;
      for (let index = 0; index < length; index++) {
        // The diffuse tail darkens as it decays; its lowpass only needs updating every 32 samples.
        if (!(index & 31)) pole = 1 - Math.exp(-2 * Math.PI * Math.min(rate * .45, 700 + bright) / rate);
        smooth += pole * (white() - smooth);
        data[index] = smooth * clamp((index / rate - .006) / .06, 0, 1) * level;
        level *= fall; bright *= darken;
      }
      // Each ear hears the reflections at slightly different times, which widens the corridor.
      for (const [time, gain] of REFLECTIONS) {
        const at = Math.round(time * (1 + (channel ? .04 : -.03) + .03 * white()) * rate);
        for (let offset = -1; offset <= 1; offset++) {
          if (at + offset >= 0 && at + offset < length) data[at + offset] += gain * early * (offset ? .45 : 1);
        }
      }
      for (let index = 0; index < length; index++) energy += data[index] * data[index];
      // Unit energy per ear, so ROOM.wet and each voice's send alone set the tail level.
      const scale = energy > 0 ? 1 / Math.sqrt(energy) : 0;
      for (let index = 0; index < length; index++) data[index] *= scale;
      return data;
    });
    impulses.set(rate, channels);
    return channels;
  }

  function create({ context, output, noiseBuffer, random, samples = null } = {}) {
    const methods = ['createGain', 'createBufferSource', 'createOscillator', 'createBiquadFilter', 'createWaveShaper',
      'createDynamicsCompressor', 'createPanner', 'createConvolver', 'createDelay', 'createBuffer'];
    if (!context || methods.some(method => typeof context[method] !== 'function') ||
        !Number.isFinite(context.currentTime) || !Number.isFinite(context.sampleRate) || context.sampleRate <= 0 ||
        !output || !output.gain || typeof output.connect !== 'function' ||
        (output.context && output.context !== context) ||
        !noiseBuffer || !Number.isFinite(noiseBuffer.duration) || noiseBuffer.duration <= 0 ||
        (random !== undefined && random !== null && typeof random !== 'function')) {
      throw new TypeError('HollowWeaponAudio needs an AudioContext, its master GainNode and a nonempty noise AudioBuffer');
    }
    // Pure math, no audio nodes: computing the impulse at audio init keeps it from hitching the first gunshot.
    corridor(context.sampleRate);
    const draw = typeof random === 'function' ? random : Math.random;
    const chance = () => { const value = Number(draw()); return Number.isFinite(value) ? clamp(value, 0, .999999) : .5; };
    const rand = (min, max) => min + chance() * (max - min);
    const hz = value => clamp(value, 20, context.sampleRate * .45);
    const inactive = () => context.state === 'closed' || context.state === 'interrupted' ||
      (context.state === 'suspended' && typeof context.startRendering !== 'function');

    const voices = new Map(), retiring = new Set(), dropped = new Set(), recent = [];
    let nextId = 1, bus = null, impulse = null, reloading = null, marker = null, lastCasing = -Infinity, lastShot = -Infinity;

    /* ---------- shared bus: corridor reverb, slapback, glue compressor and limiter ---------- */
    function corridorBuffer() {
      if (impulse) return impulse;
      const channels = corridor(context.sampleRate), buffer = context.createBuffer(2, channels[0].length, context.sampleRate);
      channels.forEach((data, channel) => buffer.getChannelData(channel).set(data));
      return (impulse = buffer);
    }
    function connectBus() {
      if (bus) return bus;
      const nodes = [], make = node => { nodes.push(node); return node; };
      try {
        const mix = make(context.createGain()), compressor = make(context.createDynamicsCompressor());
        const post = make(context.createGain()), ceiling = make(context.createWaveShaper());
        const verb = make(context.createGain()), lowCut = make(context.createBiquadFilter());
        const room = make(context.createConvolver()), wet = make(context.createGain());
        const slap = make(context.createDelay(.5)), dull = make(context.createBiquadFilter()), echo = make(context.createGain());
        compressor.threshold.value = -12; compressor.knee.value = 8; compressor.ratio.value = 4;
        compressor.attack.value = .002; compressor.release.value = .16;
        post.gain.value = .5; ceiling.curve = limiterCurve(); ceiling.oversample = '2x';
        lowCut.type = 'highpass'; lowCut.frequency.value = hz(ROOM.lowCut); lowCut.Q.value = .7;
        room.normalize = false; room.buffer = corridorBuffer();
        wet.gain.value = ROOM.wet;
        slap.delayTime.value = ROOM.slap; dull.type = 'lowpass'; dull.frequency.value = hz(ROOM.slapTone); dull.Q.value = .5;
        echo.gain.value = ROOM.slapLevel;
        mix.connect(compressor); compressor.connect(post); post.connect(ceiling); ceiling.connect(output);
        verb.connect(lowCut); lowCut.connect(room); room.connect(wet); wet.connect(mix);
        lowCut.connect(slap); slap.connect(dull); dull.connect(echo); echo.connect(mix);
        bus = { mix, post, verb, nodes };
        return bus;
      } catch (error) {
        for (const node of nodes) node.disconnect();
        throw error;
      }
    }
    // stop() fades the whole bus, then the next sound builds a fresh one, so no old tail can return.
    function dropBus(now, closed) {
      if (!bus) return;
      const old = bus;
      bus = null;
      if (closed) { for (const node of old.nodes) node.disconnect(); return; }
      for (const param of [old.mix.gain, old.post.gain]) {
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(0, now + FADE);
      }
      dropped.add({ nodes: old.nodes, end: now + FADE });
    }

    /* ---------- voices ---------- */
    const add = (voice, node) => { voice.nodes.add(node); return node; };
    function release(voice, cancel) {
      if (voice.closed) return;
      voice.closed = true;
      const now = context.currentTime;
      for (const [source, end] of voice.sources) {
        source.onended = null;
        if (cancel && end > now) {
          try { source.stop(now); } catch (error) { /* Already stopped. */ }
        }
      }
      for (const node of voice.nodes) node.disconnect();
      voice.sources.clear(); voice.nodes.clear();
      if (voices.get(voice.id) === voice) voices.delete(voice.id);
      retiring.delete(voice);
      if (reloading === voice) reloading = null;
      if (marker === voice) marker = null;
    }
    // Stolen, cancelled or stopped voices fade on the audio clock instead of clicking off.
    function retire(voice, fade) {
      const now = context.currentTime, end = now + fade, gain = voice.out.gain;
      if (voices.get(voice.id) === voice) voices.delete(voice.id);
      if (reloading === voice) reloading = null;
      if (marker === voice) marker = null;
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, end);
      for (const [source, stopAt] of voice.sources) {
        if (stopAt <= end) continue;
        try { source.stop(end); } catch (error) { /* Already stopped. */ }
        voice.sources.set(source, end);
      }
      voice.end = Math.min(voice.end, end);
      retiring.add(voice);
      if (!voice.sources.size) release(voice, false);
    }
    function prune() {
      const now = context.currentTime;
      for (const voice of Array.from(voices.values())) if (voice.end <= now) release(voice, false);
      for (const voice of Array.from(retiring)) if (voice.end <= now) release(voice, false);
      for (const old of Array.from(dropped)) {
        if (old.end > now) continue;
        for (const node of old.nodes) node.disconnect();
        dropped.delete(old);
      }
    }
    function allocate(kind) {
      const priority = PRIORITY[kind];
      if (voices.size >= MAX_VOICES) {
        let victim = null;
        for (const candidate of voices.values()) if (!victim || candidate.priority < victim.priority) victim = candidate;
        // Brass and impacts never cut a shot; ties retire the oldest.
        if (victim.priority > priority) return null;
        retire(victim, STEAL);
      }
      const voice = { id: nextId++, kind, priority, start: Infinity, end: -Infinity, sources: new Map(), nodes: new Set(),
        closed: false, bus, out: null };
      voices.set(voice.id, voice);
      voice.out = add(voice, context.createGain());
      return voice;
    }
    function oneShot(kind, build) {
      if (inactive()) return null;
      let voice = null;
      try {
        prune();
        connectBus();
        voice = allocate(kind);
        if (!voice) return null;
        build(voice, context.currentTime + LEAD);
        if (!voice.sources.size) throw new Error('Silent voice');
        return voice;
      } catch (error) {
        // A failing or closing context must not take the frame loop down with it.
        if (voice) release(voice, true);
        return null;
      }
    }

    /* ---------- synthesis kit ---------- */
    function gainNode(voice, value, destination) {
      const node = add(voice, context.createGain());
      node.gain.value = value;
      if (destination) node.connect(destination);
      return node;
    }
    function filterNode(voice, type, frequency, q, destination) {
      const node = add(voice, context.createBiquadFilter());
      node.type = type; node.frequency.value = hz(frequency); node.Q.value = q;
      if (destination) node.connect(destination);
      return node;
    }
    // Silent start, fast linear attack, exponential decay to -60 dB, then true zero.
    function strike(param, at, attack, decay, peak) {
      param.setValueAtTime(0, at);
      param.linearRampToValueAtTime(peak, at + attack);
      param.exponentialRampToValueAtTime(Math.max(peak * 1e-3, 1e-6), at + attack + decay);
      param.linearRampToValueAtTime(0, at + attack + decay + .0015);
      return at + attack + decay + .0015;
    }
    // Several strikes on one gain, each shortened so it is silent again before the next one.
    function strikes(param, hits) {
      let end = -Infinity;
      hits.forEach((hit, index) => {
        const next = hits[index + 1], at = Math.max(hit.at, end), room = next ? next.at - at : Infinity;
        if (room < .003 || !(hit.peak > 0)) return;
        const attack = Math.min(hit.attack, room * .3), decay = Math.max(.0005, Math.min(hit.decay, room - attack - .0015));
        end = strike(param, at, attack, decay, hit.peak);
      });
      return end;
    }
    function play(voice, source, start, end, offset) {
      if (offset === undefined) source.start(start);
      else source.start(start, offset);
      voice.sources.set(source, end);
      voice.start = Math.min(voice.start, start); voice.end = Math.max(voice.end, end);
      source.onended = () => {
        if (voice.closed) return;
        source.onended = null; source.disconnect();
        voice.sources.delete(source); voice.nodes.delete(source);
        if (!voice.sources.size) release(voice, false);
      };
      source.stop(end);
    }
    // Reuses the supplied noise: a random window when it fits, otherwise a loop with a finite stop.
    function noiseSource(voice, start, end, rate = 1) {
      const source = add(voice, context.createBufferSource()), span = (end - start) * rate;
      const fits = span <= noiseBuffer.duration * .95;
      source.buffer = noiseBuffer; source.loop = !fits; source.playbackRate.value = rate;
      play(voice, source, start, end, fits ? rand(0, noiseBuffer.duration - span) : rand(0, noiseBuffer.duration * .9));
      return source;
    }
    // An oscillator gliding through [seconds after start, Hz] points into its own struck gain.
    function tone(voice, destination, type, start, glide, hits) {
      const source = add(voice, context.createOscillator()), level = gainNode(voice, 0, destination);
      source.type = type;
      source.frequency.setValueAtTime(hz(glide[0][1]), start);
      for (let index = 1; index < glide.length; index++) source.frequency.exponentialRampToValueAtTime(hz(glide[index][1]), start + glide[index][0]);
      source.connect(level);
      play(voice, source, start, strikes(level.gain, hits) + .004);
    }
    // Finite foley on three lanes sharing one noise source: a = handling band, b = click band, c = metal ring.
    function foley(voice, start, events, destination) {
      events = handling(voice, start, events, destination);
      const lanes = { a: [], b: [], c: [] };
      for (const [at, lane, frequency, attack, decay, peak] of events) lanes[lane].push({ at: start + at, frequency, attack, decay, peak });
      for (const lane of Object.values(lanes)) lane.sort((first, second) => first.at - second.at);
      const sinks = [];
      let from = Infinity, until = -Infinity;
      for (const [lane, q] of [['a', 1.2], ['b', 3]]) {
        const hits = lanes[lane];
        if (!hits.length) continue;
        const level = gainNode(voice, 0, destination), band = filterNode(voice, 'bandpass', hits[0].frequency, q, level);
        for (const hit of hits) band.frequency.setValueAtTime(hz(hit.frequency), hit.at);
        until = Math.max(until, strikes(level.gain, hits));
        from = Math.min(from, hits[0].at);
        sinks.push(band);
      }
      if (sinks.length) {
        const source = noiseSource(voice, from, until + .004);
        for (const sink of sinks) source.connect(sink);
      }
      if (lanes.c.length) {
        const hits = lanes.c, ring = gainNode(voice, 0, destination), source = add(voice, context.createOscillator());
        source.type = 'triangle';
        for (const hit of hits) source.frequency.setValueAtTime(hz(hit.frequency), hit.at);
        source.connect(ring);
        play(voice, source, hits[0].at, strikes(ring.gain, hits) + .004);
      }
    }
    function spatial(voice, place, model, distanceModel, ref, rolloff) {
      const panner = add(voice, context.createPanner()), now = context.currentTime;
      panner.panningModel = model; panner.distanceModel = distanceModel;
      panner.refDistance = ref; panner.rolloffFactor = rolloff; panner.maxDistance = 80;
      // Positioned before the sound starts, so HRTF never glides in from the origin.
      if (panner.positionX) {
        panner.positionX.setValueAtTime(place.x, now);
        panner.positionY.setValueAtTime(place.y, now);
        panner.positionZ.setValueAtTime(place.z, now);
      } else panner.setPosition(place.x, place.y, place.z);
      return panner;
    }
    function position(options) {
      const input = settings(options);
      if (!input) return null;
      const { x = 0, y = 1.5, z = 0, occluded = false, distance } = input;
      if (![x, y, z].every(value => typeof value === 'number' && Number.isFinite(value)) ||
          !(typeof occluded === 'boolean' || (typeof occluded === 'number' && Number.isFinite(occluded))) ||
          (distance !== undefined && !(numeric(distance) >= 0))) return null;
      return { x, y, z, occluded: clamp(Number(occluded), 0, 1), distance };
    }
    // Metres to the listener: an explicit distance wins, then the live listener position, then a mid-corridor guess.
    function range(place) {
      if (place.distance !== undefined) return place.distance;
      const listener = context.listener, read = param => param && typeof param === 'object' ? numeric(param.value) : NaN;
      const at = listener ? [read(listener.positionX), read(listener.positionY), read(listener.positionZ)] : [];
      return at.length && at.every(Number.isFinite) ? Math.hypot(place.x - at[0], place.y - at[1], place.z - at[2]) : 8;
    }
    // Air absorbs the highs over distance; a wall leaves only the low boom.
    const muffle = (distance, occluded) => hz(clamp(16000 * Math.exp(-distance / 24), 1300, 16000) * Math.pow(.07, occluded));

    /* ---------- recorded takes ---------- */
    // One recorded take inside a voice; false while its pack is not there, and the caller goes on synthesizing.
    function recorded(voice, pack, name, at, gain, destination, { rate = 1, length = Infinity, lowpass = 0 } = {}) {
      const take = samples ? samples.take(pack, name) : null;
      if (!take) return false;
      const source = add(voice, context.createBufferSource()), speed = clamp(rate * take.rate, .3, 3);
      const span = Math.min(take.length / speed, length), level = gainNode(voice, gain, lowpass ? filterNode(voice, 'lowpass', lowpass, .6, destination) : destination);
      source.buffer = take.buffer; source.playbackRate.value = speed; source.connect(level);
      if (span < take.length / speed) { level.gain.setValueAtTime(gain, at + span * .7); level.gain.linearRampToValueAtTime(0, at + span); }
      play(voice, source, at, at + span, take.at);
      return true;
    }
    // Handling strikes as real metal: hard clicks and slams, and the dull knocks under them. Cloth and rings stay synthesized.
    function handling(voice, start, events, destination) {
      if (!samples || !samples.has('foley')) return events;
      return events.filter(([at, lane, frequency, , decay, peak]) => {
        const loud = peak * RECORDED.foley;
        if (lane === 'b') {
          const hard = peak >= .6;
          return !recorded(voice, 'foley', hard ? 'clack' : 'click', start + at, loud, destination, { rate: Math.pow(frequency / (hard ? 2600 : 3200), .4) * rand(.96, 1.04) });
        }
        return !(lane === 'a' && frequency < 1000 && decay >= .04 && peak >= .3 &&
          recorded(voice, 'foley', 'thunk', start + at, loud * .8, destination, { rate: Math.pow(frequency / 560, .35) * rand(.95, 1.05) }));
      }).map(event => event[1] === 'c' ? [...event.slice(0, 5), event[5] * .5] : event);
    }
    // The place's own echo (samples.space()) for a shot under open sky, where the corridor has no business.
    function answer(voice, from, amount) {
      const air = samples && amount > .01 ? samples.space() : null;
      if (air) from.connect(gainNode(voice, amount, air.input));
    }

    /* ---------- gunshots ---------- */
    // The recorded shot, then the pump or bolt worked with real metal. False: no recording, blast() synthesizes it.
    function crackOff(voice, id, gun, start, { effects, remote }) {
      if (!samples || !samples.has('guns') || !recorded(voice, 'guns', id, start, RECORDED.shot * (effects ? 1 : .7), voice.out, { rate: rand(.965, 1.035), lowpass: effects ? 0 : 5200 })) return false;
      if (!remote) for (const [delay, frequency, , peak] of gun.mech) {
        if (delay > .1) recorded(voice, 'foley', 'clack', start + delay + rand(-.004, .004), peak * RECORDED.action, voice.out, { rate: Math.pow(frequency / 2300, .4) * rand(.97, 1.03) });
      }
      return true;
    }
    function blast(voice, id, gun, start, { aim = false, effects = true, remote = false, ratio = NaN, last = false }) {
      if (crackOff(voice, id, gun, start, { effects, remote })) {
        if (!remote) lowAmmo(voice, gun, start, ratio, last);
        return;
      }
      const pitch = 1 + rand(-.04, .04), color = rand(.95, 1.05), stretch = rand(.92, 1.08), out = voice.out;
      const [shelfHz, boost, crackLength, crackPeak] = gun.crack, [from, to, q, decay, bodyPeak] = gun.body;
      const [punch, sub, glide, boom, thumpPeak] = gun.thump;
      const shaper = add(voice, context.createWaveShaper());
      shaper.curve = saturation(effects ? gun.drive : gun.drive * .7); shaper.oversample = '2x';
      shaper.connect(out);
      // 1. Crack: a few milliseconds of noise with a high-shelf bite.
      const crack = gainNode(voice, 0, shaper), shelf = filterNode(voice, 'highshelf', shelfHz * color, .7, crack);
      shelf.gain.value = effects ? boost : boost - 4;
      let noiseEnd = strike(crack.gain, start, .0004, crackLength * stretch, crackPeak * (remote ? .45 : 1) * (effects ? 1 : .6));
      // 2. Body: a band-passed burst sweeping down, tighter when aiming.
      const body = gainNode(voice, 0, shaper), band = filterNode(voice, 'bandpass', from * color * pitch, aim ? q * 1.3 : q, body);
      const length = decay * stretch * (aim ? .88 : 1);
      band.frequency.setValueAtTime(hz(from * color * pitch), start);
      band.frequency.exponentialRampToValueAtTime(hz(to * color * pitch), start + length * 1.3);
      noiseEnd = Math.max(noiseEnd, strike(body.gain, start, .0012, length, bodyPeak));
      // ... and its pitch-dropping thump, with more low end when aiming. The shotgun pump reuses it for weight.
      const thump = gainNode(voice, 0, shaper), kick = add(voice, context.createOscillator());
      kick.type = 'sine';
      kick.frequency.setValueAtTime(hz(punch * pitch), start);
      kick.frequency.exponentialRampToValueAtTime(hz(sub * pitch), start + glide * stretch);
      const hits = [{ at: start, attack: .0015, decay: boom * stretch, peak: thumpPeak * (aim ? 1.2 : 1) }];
      if (!remote && gun.thunks) for (const [delay, frequency, span, peak] of gun.thunks) {
        const at = start + delay + rand(-.004, .004);
        kick.frequency.setValueAtTime(hz(frequency * pitch), at);
        hits.push({ at, attack: .002, decay: span, peak });
      }
      kick.connect(thump);
      play(voice, kick, start, strikes(thump.gain, hits) + .004);
      const sinks = [shelf, band];
      // 3. Mechanical action after the blast: bolt, slide or pump.
      if (!remote) {
        const clack = gainNode(voice, 0, out), action = filterNode(voice, 'bandpass', gun.mech[0][1] * color, gun.mechQ, clack);
        const list = gun.mech.map(([delay, frequency, span, peak, attack = .0006]) => {
          const at = start + delay + rand(-.003, .003);
          action.frequency.setValueAtTime(hz(frequency * color), at);
          return { at, attack, decay: span * stretch, peak: peak * rand(.85, 1.05) };
        });
        noiseEnd = Math.max(noiseEnd, strikes(clack.gain, list));
        sinks.push(action);
      }
      const source = noiseSource(voice, start, noiseEnd + .004, pitch);
      for (const sink of sinks) source.connect(sink);
      if (!remote) lowAmmo(voice, gun, start, ratio, last);
    }
    function lowAmmo(voice, gun, start, ratio, last) {
      // Low ammo: a mechanical ping rising as the magazine empties; the last round rings twice, higher and longer.
      // Single-shot guns (crossbow, flare pistol) have no magazine to ring, so their ping is 0.
      if (gun.ping && ratio <= .25) {
        const rise = clamp(1 - ratio / .25, 0, 1), at = start + rand(.014, .02), ring = .05 + .03 * rise;
        const ping = gun.ping * (last ? 1.42 : 1 + .4 * rise) * rand(.985, 1.015);
        const glide = last ? [[0, ping], [.049, ping * 1.01], [.05, ping * 1.335], [.2, ping * 1.32]] : [[0, ping], [ring, ping * .99]];
        const rings = last ? [{ at, attack: .0006, decay: .045, peak: .13 }, { at: at + .05, attack: .0006, decay: .16, peak: .15 }]
          : [{ at, attack: .0006, decay: ring, peak: .05 + .06 * rise }];
        tone(voice, voice.out, 'triangle', at, glide, rings);
      }
    }
    function shot(id, options) {
      const gun = owns(GUNS, id) ? GUNS[id] : null, input = settings(options);
      if (!gun || !input) return null;
      const ammo = numeric(input.ammo), capacity = numeric(input.capacity);
      const ratio = capacity > 0 && ammo >= 0 ? Math.min(1, ammo / capacity) : NaN;
      const indoor = Number.isFinite(numeric(input.indoor)) ? clamp(input.indoor, 0, 1) : 1;
      const aim = !!input.aiming, effects = input.effects !== false;
      const voice = oneShot('shot', (voice, start) => {
        voice.out.gain.value = gun.level * decibels(rand(-1.5, 1.5) - (effects ? 0 : 1));
        voice.out.connect(voice.bus.mix);
        // The tail lives in the shared corridor bus; the voice itself stays short.
        if (indoor > 0) voice.out.connect(gainNode(voice, gun.send * indoor * (aim ? .85 : 1), voice.bus.verb));
        answer(voice, voice.out, (1 - indoor) * gun.send);
        blast(voice, id, gun, start, { aim, effects, ratio, last: ammo <= 0 });
      });
      if (voice) lastShot = voice.start;
      return voice ? voice.id : null;
    }
    function remoteShot(id, options) {
      const gun = owns(GUNS, id) ? GUNS[id] : null, place = position(options);
      if (!gun || !place) return null;
      const voice = oneShot('remoteShot', (voice, start) => {
        const distance = range(place), far = clamp(distance / 25, 0, 1);
        const wall = filterNode(voice, 'lowpass', muffle(distance, place.occluded), .7, null);
        const panner = spatial(voice, place, 'HRTF', 'exponential', 3, .8);
        voice.out.gain.value = gun.level * .9 * decibels(rand(-1.5, 1.5)) * (1 - .45 * place.occluded);
        voice.out.connect(wall); wall.connect(panner); panner.connect(voice.bus.mix);
        // Far or walled-off shots arrive mostly as corridor reverb.
        const echo = gun.send * (.7 + .6 * far) / (1 + distance / 35) * (1 + .2 * place.occluded), air = samples && samples.space();
        wall.connect(gainNode(voice, echo, air ? air.input : voice.bus.verb));
        blast(voice, id, gun, start, { remote: true });
      });
      return voice ? voice.id : null;
    }

    /* ---------- foley: dry trigger, equip, reload ---------- */
    function dry(id) {
      if (!owns(DRY, id)) return null;
      const voice = oneShot('dry', (voice, start) => {
        voice.out.gain.value = DRY_LEVEL * decibels(rand(-1, 1));
        voice.out.connect(voice.bus.mix);
        foley(voice, start, DRY[id].map(([at, lane, frequency, attack, decay, peak]) =>
          [at, lane, frequency * rand(.97, 1.03), attack, decay, peak]), voice.out);
      });
      return voice ? voice.id : null;
    }
    function equip(id) {
      if (!owns(EQUIP, id)) return null;
      // A weapon switch always voids a reload in progress.
      cancelReload();
      const voice = oneShot('equip', (voice, start) => {
        voice.out.gain.value = EQUIP_LEVEL * decibels(rand(-1, 1));
        voice.out.connect(voice.bus.mix);
        voice.out.connect(gainNode(voice, .12, voice.bus.verb));
        foley(voice, start, EQUIP[id].map(([at, lane, frequency, attack, decay, peak]) =>
          [at + (at ? rand(-.004, .004) : 0), lane, frequency * rand(.96, 1.04), attack, decay, peak * rand(.85, 1.05)]), voice.out);
      });
      return voice ? voice.id : null;
    }
    function sequence(id, empty) {
      const plan = RELOADS[id];
      if (!plan.shells) return plan.steps.concat((empty ? plan.empty : plan.full) || []);
      const shells = plan.shells[empty ? 'empty' : 'full'];
      return (plan.open || []).concat(shells.flatMap(phase => plan.shell.map(([offset, ...rest]) => [phase + offset, ...rest])), plan.pump);
    }
    function cancelReload() {
      const voice = reloading;
      reloading = null;
      if (!voice || voice.closed) return false;
      if (voice.end <= context.currentTime) { release(voice, false); return false; }
      if (inactive()) release(voice, true);
      else retire(voice, FADE);
      return true;
    }
    // `progress` (0..1) resumes a paused reload: events already heard are skipped, the rest keep their places.
    function reload(id, duration, options) {
      const length = numeric(duration), input = settings(options);
      if (!owns(RELOADS, id) || !input || !(length >= RELOAD_RANGE[0] && length <= RELOAD_RANGE[1])) return null;
      const plan = RELOADS[id], empty = !!input.empty;
      const progress = Number.isFinite(numeric(input.progress)) ? clamp(input.progress, 0, .98) : 0;
      cancelReload();
      const voice = oneShot('reload', (voice, start) => {
        const scale = Math.min(1, length / plan.nominal), skip = progress * length;
        // Every strike, including its source's stop, ends inside the reload window measured from now.
        const room = length - skip - (start - context.currentTime) - .006, events = [];
        for (const [phase, lane, frequency, attack, decay, peak] of sequence(id, empty)) {
          if (phase * length < skip) continue;
          const span = (attack + decay) * scale, at = Math.min(phase * length - skip + rand(-.004, .004) * scale, room - span - .0015);
          if (at < 0) continue;
          events.push([at, lane, frequency * rand(.96, 1.04), attack * scale, decay * scale, peak * rand(.85, 1.05)]);
        }
        voice.out.gain.value = plan.level * decibels(rand(-1, 1));
        voice.out.connect(voice.bus.mix);
        voice.out.connect(gainNode(voice, .1, voice.bus.verb));
        foley(voice, start, events, voice.out);
      });
      if (voice) reloading = voice;
      return voice ? voice.id : null;
    }

    /* ---------- hit marker ---------- */
    function hitMarker(options) {
      const input = settings(options);
      if (!input) return null;
      const headshot = !!input.headshot, armored = !!input.armored, heavy = !!input.heavy, now = context.currentTime;
      // Hits reported within a few milliseconds share one tick (a headshot or a heavy hit still upgrades a body hit).
      if (marker && !marker.closed && !inactive() && now - marker.called < MERGE && (marker.headshot || !headshot) &&
        (marker.heavy || marker.headshot || !heavy)) return marker.id;
      const voice = oneShot('hitMarker', (voice, soon) => {
        // A hit landed by this frame's shot ticks just after its crack instead of under it.
        const start = Math.max(soon, lastShot + UNMASK), pitch = 1 + rand(-.025, .025), dull = armored ? .52 : 1;
        voice.out.gain.value = MARKER.level * (headshot ? MARKER.headshot : armored ? MARKER.armored : 1) * (heavy ? MARKER.heavy : 1) * decibels(rand(-1, 1));
        // Dry, and after the glue compressor so sustained fire never ducks it.
        voice.out.connect(voice.bus.post);
        const tick = gainNode(voice, 0, voice.out), band = filterNode(voice, 'bandpass', 4300 * dull * pitch, armored ? 1.1 : 1.6, tick);
        let end = strike(tick.gain, start, .0003, armored ? .012 : .008, 2.6);
        const sinks = [band];
        if (headshot) {
          // A bony crunch under the bright tink.
          const crunch = gainNode(voice, 0, voice.out), bone = filterNode(voice, 'bandpass', 1150 * pitch, 2, crunch);
          end = Math.max(end, strikes(crunch.gain, [{ at: start, attack: .0004, decay: .006, peak: 2.2 },
            { at: start + rand(.006, .008), attack: .0004, decay: .005, peak: 1.6 }, { at: start + rand(.013, .016), attack: .0004, decay: .006, peak: 1.1 }]));
          sinks.push(bone);
        }
        const source = noiseSource(voice, start, end + .003, 1);
        for (const sink of sinks) source.connect(sink);
        const ring = 2350 * dull * pitch, decay = armored ? .018 : .028;
        tone(voice, voice.out, 'sine', start, [[0, ring], [decay, ring * .97]], [{ at: start + .0005, attack: .0007, decay, peak: .55 }]);
        if (headshot) {
          const tink = 3520 * dull * pitch;
          tone(voice, voice.out, 'sine', start + .002, [[0, tink], [.045, tink * .99]], [{ at: start + .002, attack: .0006, decay: .042, peak: .45 }]);
        }
        // Armour: a duller thud under the tick. A heavy hit (a magnum, a point-blank blast, a gib) punches under it.
        if (armored) tone(voice, voice.out, 'sine', start, [[0, 175], [.022, 118]], [{ at: start, attack: .001, decay: .022, peak: heavy ? 1.1 : .75 }]);
        else if (heavy) tone(voice, voice.out, 'sine', start, [[0, 230], [.03, 92]], [{ at: start, attack: .0008, decay: .03, peak: .95 }]);
      });
      if (!voice) return null;
      voice.called = now; voice.headshot = headshot; voice.heavy = heavy; marker = voice;
      return voice.id;
    }

    /* ---------- impacts and brass ---------- */
    const HITS = {
      // Wet thwack: a slap sweeping down, a squelchy resonant sweep and a body thump. `bone` adds a skull or spine
      // cracking (a bright snap and a falling knock), `meaty` a deeper slap and a heavier, longer thump, `squelch` a
      // narrower, double wet suck. weight (.3-2, 1 = a rifle round) leans on the slap and the thump.
      flesh(voice, start, out, variant, weight) {
        const p = rand(.94, 1.06), w = .8 + .2 * weight, meaty = variant === 'meaty', bone = variant === 'bone', wetter = variant === 'squelch';
        const top = (meaty ? 700 : 950) * p;
        const slap = gainNode(voice, 0, out), band = filterNode(voice, 'bandpass', top, meaty ? .8 : .9, slap);
        band.frequency.setValueAtTime(hz(top), start);
        band.frequency.exponentialRampToValueAtTime(hz((meaty ? 210 : 360) * p), start + (meaty ? .08 : .055));
        let end = strike(slap.gain, start, .0015, (meaty ? .085 : .06) * rand(.9, 1.1), (wetter ? 1.6 : 2.6) * (.85 + .15 * weight));
        const wet = gainNode(voice, 0, out), squelch = filterNode(voice, 'bandpass', 2300 * p, wetter ? 6 : 4.5, wet), at = start + rand(.006, .011);
        squelch.frequency.setValueAtTime(hz(2300 * p), at);
        squelch.frequency.exponentialRampToValueAtTime(hz((wetter ? 600 : 820) * p), at + (wetter ? .065 : .045));
        if (wetter) {
          const again = at + rand(.075, .09);
          squelch.frequency.setValueAtTime(hz(1700 * p), again);
          squelch.frequency.exponentialRampToValueAtTime(hz(480 * p), again + .06);
          end = Math.max(end, strikes(wet.gain, [{ at, attack: .004, decay: .06, peak: 2.6 }, { at: again, attack: .007, decay: .06, peak: 1.5 }]));
        } else end = Math.max(end, strike(wet.gain, at, .004, .04, 2.2));
        let crack = null;
        if (bone) {
          const snap = gainNode(voice, 0, out);
          crack = filterNode(voice, 'highpass', 2400, .7, snap);
          end = Math.max(end, strikes(snap.gain, [{ at: start + .001, attack: .0003, decay: .01, peak: 2.4 },
            { at: start + rand(.012, .018), attack: .0003, decay: .008, peak: 1.3 }]));
          tone(voice, out, 'triangle', start, [[0, 1650 * p], [.03, 820 * p]], [{ at: start, attack: .0005, decay: .03, peak: .5 }]);
        }
        const source = noiseSource(voice, start, end + .004, rand(.9, 1.05));
        source.connect(band); source.connect(squelch);
        if (crack) source.connect(crack);
        tone(voice, out, 'sine', start, meaty ? [[0, 120 * p], [.09, 46 * p]] : [[0, 150 * p], [.05, 68 * p]],
          [{ at: start, attack: .001, decay: (meaty ? .11 : .06) * w, peak: (meaty ? 1.05 : .7) * w }]);
      },
      // Ricochet: a bright tick, a ringing ping and, usually, a short falling whine.
      metal(voice, start, out) {
        const p = rand(.93, 1.07);
        const tick = gainNode(voice, 0, out), high = filterNode(voice, 'highpass', 2600, .7, tick);
        noiseSource(voice, start, strike(tick.gain, start, .0003, .007, 1.3) + .003).connect(high);
        const ping = 2900 * p;
        tone(voice, out, 'triangle', start, [[0, ping], [.16, ping * .985]], [{ at: start, attack: .0008, decay: .17, peak: .4 }]);
        if (chance() < .65) {
          const at = start + rand(.012, .03), top = rand(4200, 5600);
          tone(voice, out, 'sine', at, [[0, top * .86], [.03, top], [rand(.2, .26), top * rand(.3, .4)]],
            [{ at, attack: .025, decay: .24, peak: .26 }]);
        }
      },
      // Crack and chips sweeping down, then a trickle of dust grains.
      concrete(voice, start, out) {
        const p = rand(.94, 1.06);
        const chip = gainNode(voice, 0, out), band = filterNode(voice, 'bandpass', 4200 * p, .8, chip);
        band.frequency.setValueAtTime(hz(4200 * p), start);
        band.frequency.exponentialRampToValueAtTime(hz(1250 * p), start + .02);
        let end = strike(chip.gain, start, .0003, .035, 2.4);
        const dust = gainNode(voice, 0, out), grit = filterNode(voice, 'highpass', 3200, .7, dust), grains = [];
        for (let index = 0, count = 5 + Math.floor(chance() * 4), at = start + rand(.04, .07); index < count; index++, at += rand(.02, .055)) {
          grains.push({ at, attack: .0004, decay: rand(.004, .012), peak: rand(.1, .3) * (1 - index / (count + 2)) });
        }
        end = Math.max(end, strikes(dust.gain, grains));
        const source = noiseSource(voice, start, end + .004, rand(.95, 1.05));
        source.connect(band); source.connect(grit);
        tone(voice, out, 'sine', start, [[0, 190 * p], [.03, 95 * p]], [{ at: start, attack: .001, decay: .035, peak: .35 }]);
      },
      // Dull knock: a resonant low-mid band and a hollow tone, with a few splinters.
      wood(voice, start, out) {
        const p = rand(.94, 1.06);
        const knock = gainNode(voice, 0, out), band = filterNode(voice, 'bandpass', 560 * p, 2.6, knock);
        let end = strike(knock.gain, start, .001, .05, 3);
        const splinter = gainNode(voice, 0, out), high = filterNode(voice, 'highpass', 2800, .7, splinter);
        end = Math.max(end, strikes(splinter.gain, [{ at: start + rand(.003, .008), attack: .0003, decay: .004, peak: .3 },
          { at: start + rand(.014, .022), attack: .0003, decay: .003, peak: .2 }, { at: start + rand(.03, .04), attack: .0003, decay: .003, peak: .12 }]));
        const source = noiseSource(voice, start, end + .004, rand(.95, 1.05));
        source.connect(band); source.connect(high);
        tone(voice, out, 'triangle', start, [[0, 215 * p], [.07, 178 * p]], [{ at: start, attack: .001, decay: .075, peak: .55 }]);
      }
    };
    // Shotgun pellets arrive together: at most four impacts per ~30 ms, two per surface, each a little quieter.
    function cluster(surface, now) {
      while (recent.length && recent[0].at <= now - CLUSTER) recent.shift();
      if (recent.length >= 4 || recent.filter(entry => entry.surface === surface).length >= 2) return 0;
      return [1, .8, .68, .58][recent.length];
    }
    // What the round hit, recorded: wet meat, a skull going, steel, stone, planks.
    function strikeRecorded(voice, surface, start, variant, weight) {
      if (!samples || !samples.has('foley')) return false;
      const name = surface === 'flesh' ? variant === 'bone' ? 'bone' : 'flesh' : surface === 'concrete' ? 'stone' : surface;
      const rate = (surface === 'flesh' ? variant === 'meaty' ? .84 : variant === 'squelch' ? .92 : 1 : 1) * Math.pow(weight, -.12) * rand(.93, 1.07);
      return recorded(voice, 'foley', name, start, RECORDED[surface] * (surface === 'flesh' ? .8 + .2 * weight : 1), voice.out, { rate });
    }
    function impact(surface, options) {
      const place = position(options);
      if (!owns(IMPACTS, surface) || !place || inactive()) return null;
      const input = settings(options), variant = FLESH.includes(input.variant) ? input.variant : 'thwack';
      const weight = numeric(input.weight) > 0 ? clamp(Number(input.weight), .3, 2) : 1;
      const now = context.currentTime, thin = cluster(surface, now);
      if (!thin) return null;
      const voice = oneShot('impact', (voice, start) => {
        const distance = range(place), setting = IMPACTS[surface];
        const wall = filterNode(voice, 'lowpass', muffle(distance, place.occluded), .7, null);
        const panner = spatial(voice, place, 'equalpower', 'inverse', 2, 1.1);
        voice.out.gain.value = setting.level * thin * decibels(rand(-1.5, 1.5)) * (1 - .5 * place.occluded) * (.75 + .25 * weight);
        voice.out.connect(wall); wall.connect(panner); panner.connect(voice.bus.mix);
        wall.connect(gainNode(voice, setting.send / (1 + distance / 30), voice.bus.verb));
        if (!strikeRecorded(voice, surface, start, variant, weight)) HITS[surface](voice, start, voice.out, variant, weight);
      });
      if (voice) recent.push({ at: now, surface });
      return voice ? voice.id : null;
    }
    function casing(id, options) {
      const brass = owns(CASINGS, id) ? CASINGS[id] : null, input = settings(options);
      if (!brass || !input) return null;
      const surface = input.surface === undefined ? 'concrete' : input.surface;
      // Automatic fire drops most of its brass: one casing voice per CASING_GAP is plenty.
      if (!owns(FLOORS, surface) || inactive() || context.currentTime - lastCasing < CASING_GAP) return null;
      const floor = FLOORS[surface], now = context.currentTime;
      const voice = oneShot('casing', (voice, start) => {
        voice.out.gain.value = brass.level * floor.level * decibels(rand(-1.5, 1.5));
        // Brass lands near the player, a little to the right of the ejection port.
        if (typeof context.createStereoPanner === 'function') {
          const pan = add(voice, context.createStereoPanner());
          pan.pan.value = rand(.15, .45);
          voice.out.connect(pan); pan.connect(voice.bus.mix);
        } else voice.out.connect(voice.bus.mix);
        // Real brass, but not for the plastic hulls. On earth and carpet it only lands once.
        if (samples && samples.has('foley') && brass.partials[0] > 1000 && recorded(voice, 'foley', 'brass', start + rand(...brass.delay), RECORDED.brass, voice.out,
          { rate: Math.pow(brass.partials[0] / 4600, .5) * floor.tone * rand(.94, 1.06), length: floor.ring < .5 ? .14 : Infinity, lowpass: floor.ring < .5 ? 3200 : 0 })) return;
        const [base, ratio, second] = brass.partials, f = base * floor.tone * rand(.96, 1.04), rings = [], clicks = [];
        let at = start + rand(...brass.delay), gap = rand(.085, .13), level = 1;
        for (let index = 0; index < brass.bounces; index++) {
          rings.push({ at, attack: .0004, decay: brass.ring * floor.ring * rand(.8, 1.2), peak: level });
          clicks.push({ at, attack: .0002, decay: .004, peak: level * floor.click });
          at += gap; gap *= rand(.5, .68); level *= rand(.42, .6);
        }
        const ring = gainNode(voice, 0, voice.out), overtone = gainNode(voice, second, ring);
        const low = add(voice, context.createOscillator()), high = add(voice, context.createOscillator());
        low.type = high.type = 'sine';
        for (const hit of rings) {
          const shift = rand(.99, 1.01);
          low.frequency.setValueAtTime(hz(f * shift), hit.at); high.frequency.setValueAtTime(hz(f * ratio * shift), hit.at);
        }
        low.connect(ring); high.connect(overtone);
        const end = strikes(ring.gain, rings) + .004;
        play(voice, low, rings[0].at, end); play(voice, high, rings[0].at, end);
        const tap = gainNode(voice, 0, voice.out), contact = filterNode(voice, 'highpass', brass.click, .7, tap);
        noiseSource(voice, clicks[0].at, strikes(tap.gain, clicks) + .003).connect(contact);
      });
      if (voice) lastCasing = now;
      return voice ? voice.id : null;
    }

    /* ---------- public API ---------- */
    function stop() {
      const closed = inactive(), now = context.currentTime;
      recent.length = 0; lastCasing = lastShot = -Infinity; marker = null; reloading = null;
      for (const voice of Array.from(voices.values())) {
        if (closed) release(voice, true);
        else retire(voice, FADE);
      }
      if (closed) {
        for (const voice of Array.from(retiring)) release(voice, true);
        for (const old of dropped) for (const node of old.nodes) node.disconnect();
        dropped.clear();
      }
      dropBus(now, closed);
    }
    function snapshot() {
      prune();
      const now = context.currentTime;
      return {
        activeVoices: voices.size, maxVoices: MAX_VOICES,
        reloading: !!reloading && !reloading.closed && reloading.end > now,
        voices: Array.from(voices.values(), voice => ({ id: voice.id, kind: voice.kind, priority: voice.priority,
          start: voice.start, end: voice.end }))
      };
    }
    return Object.freeze({ shot, remoteShot, dry, reload, cancelReload, equip, hitMarker, impact, casing, stop, snapshot });
  }
  return Object.freeze({
    create, PRIORITIES: PRIORITY, MAX_VOICES,
    WEAPON_IDS: Object.freeze(Object.keys(GUNS)),
    IMPACT_SURFACES: Object.freeze(Object.keys(IMPACTS)),
    CASING_SURFACES: Object.freeze(Object.keys(FLOORS))
  });
});
