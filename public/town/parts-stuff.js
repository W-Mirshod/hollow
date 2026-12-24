// The Folded Town: what stands in its rooms, as numbers. ONE list in a house's plan furnishes a room: the rules make it
// solid, the workshop draws it (scripts/town/stuff.mjs, build/stuff.mjs), so what one sees is what stops one.
//
//   insides: {                                               // one list a variant, in the house's own metres
//     a: [ P.stuff('sofa', 4.2, 1.1, Math.PI),               // name, x, z (its middle), yaw (0: its front looks to +z, the
//                                                            //   street; PI: to -z; PI/2: to +x; -PI/2: to -x)
//          P.backto('sideboard', 'x', .36, 4.5, 1),          // its back to a wall's face: the plane z = .36, at x = 4.5, looking
//                                                            //   to +z (-1: to -z). 'z': the plane x = .36, at z = 4.5, to +x / -x
//          P.backto('counter', 'x', -3, 0, 1, { w: 3.4 }),   // w: a width, for what is `wide` in the table below; anything
//                                                            //   takes { tint: [r, g, b], seed, h, d }
//          ...P.with('table', 3, -2, 0, ['kettle', .3, .1], ['bottles', -.3, 0, 1]),     // a thing and what stands on it
//          ...P.dining(3, -2, .1),                           // a set: table laid for four, four chairs, one of them overturned
//          ...P.drapes(OUT) ],                               // curtains inside every window of the plan's `out` walls
//     b: P.mirrored([...]) }                                 // the same room the other way round (x -> -x), for a twin house
//   P.moved(list, x, z, yaw)     a whole list turned, then moved (rooms used twice)
//   P.onto(entry, name, dx, dz, yaw, o)      stands a thing on the top of another (dx, dz: in that one's own metres)
//   P.lightOf(entry)             a lamp for the plan's `lamps`: what a television, gas fire, standard lamp ... throws
//   P.cramped(plan)              says what stands in a wall, in another thing, or within .9 m of a door (build prints it too)
//   The parts 'stuff_<name>' (P.LOOSE lists them) are the same things to throw into yards and streets: b.put('stuff_sofa', ...).
// What it weighs: a big thing 150 to 350 triangles near, 20 to 100 far; a chair 90. Twelve to eighteen things furnish a home's two
// rooms for about 3,000. Dear ones: shelves full of goods and the back of a bar (300 to 500 a metre), table_laid 490, billiard 600.
// An entry is { stuff, x, z, yaw, hx, hz, h, y?, soft?, ... }: soft ones (they hang, lie flat or stand on something) are never
// solid. The shades of lamps are drawn at the plan's `lamps` by themselves ({ bare: true } in a lamp: none).
// Origin of each: the middle of its footprint on the floor; its back is at -z, its front at +z.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const STUFF = {}, PI = Math.PI;
  // name, width, depth, height, and: top (where things on it stand, default h), y (hangs there), soft, wide [least, most], step
  const def = (name, w, d, h, o = {}) => { STUFF[name] = Object.freeze({ hx: w / 2, hz: d / 2, h, top: h, ...o }); };
  const flat = { soft: true }, on = { soft: true, small: true };
  /* ------------------------------------------------ living room, hall */
  def('sofa', 1.85, .85, .84, { top: .43 }); def('armchair', .82, .84, .95, { top: .43 }); def('pouffe', .46, .46, .36);
  def('coffee_table', 1.05, .48, .42);                               // with cups, an ashtray, a paper
  def('lamp_standard', .4, .4, 1.6, { light: { y: 1.45, color: [1, .62, .26], reach: 8, power: .7 } });
  def('tv', .74, .48, 1.02); def('tv_on', .74, .48, 1.02, { light: { y: .8, z: .6, color: [.42, .62, .85], reach: 6, power: .7, live: 1 } });   // tv_on: its screen glows blue-grey
  def('radiogram', 1.15, .44, .82); def('piano', 1.42, .6, 1.24); def('jukebox', .82, .62, 1.46, { light: { y: 1, z: .6, color: [1, .5, .2], reach: 5, power: .5 } });
  def('sideboard', 1.4, .45, .8);                                    // with a clock, and frames whose faces are scratched out
  def('china_cabinet', .92, .36, 1.36); def('bookcase', .9, .28, 1.62, { wide: [.6, 2.4] });
  def('fireplace', 1.32, .34, 1.16, { light: { y: .4, z: .6, color: [1, .34, .1], reach: 5, power: .7, live: 1 } }); def('fireplace_cold', 1.32, .34, 1.16);     // tiled; the first with its gas fire burning
  def('rug', 1.8, 1.15, .02, { ...flat, wide: [.6, 4] });
  def('mirror', .62, .05, .84, { ...flat, y: 1.12, wall: true }); def('pictures', 1.1, .05, .6, { ...flat, y: 1.35, wall: true }); def('clock_wall', .34, .08, .34, { ...flat, y: 1.75, wall: true });
  def('telephone_table', .82, .38, .72); def('coat_hooks', 1.15, .34, 1.6, { ...flat, y: .32, wall: true });    // coats that look like people
  def('umbrella_stand', .28, .28, .62); def('shoes', .8, .32, .14, flat);
  def('stairs', .85, 2.75, 2.1, { wide: [.75, 1.3] });               // their foot at +z, up to a plain wall at -z; side: 1 | -1 the open side with the banister (0: walls both sides)
  def('curtains', 1.7, .14, 1.95, { ...flat, y: .22, wall: true, wide: [.5, 5] }); def('curtains_shut', 1.7, .14, 1.95, { ...flat, y: .22, wall: true, wide: [.5, 5] });
  /* ------------------------------------------------ kitchen, scullery */
  def('table', 1.2, .74, .76); def('table_laid', 1.2, .74, .76); def('table_small', .74, .7, .75);   // table_laid: for four, one plate still full
  def('chair', .42, .46, .9, { top: .46 }); def('chair_down', .5, .92, .45); def('stool', .34, .34, .5);
  def('cooker', .56, .58, 1.42, { top: .92 }); def('sink', 1.2, .54, .92, { top: .9 }); def('unit', 1, .52, .9, { wide: [.4, 3] });
  def('cupboard_wall', 1, .32, .62, { ...flat, y: 1.42, wall: true, wide: [.4, 3] }); def('larder', .82, .42, 1.78);
  def('fridge', .56, .58, 1.22); def('fridge_open', .56, .58, 1.22, { light: { y: .8, z: .5, color: [.75, .95, 1], reach: 4, power: .5 } });
  def('mangle', .78, .52, 1.18); def('ironing_board', 1.25, .36, .86); def('sewing_machine', .86, .44, .76); def('clothes_horse', .82, .5, 1.12);
  /* ------------------------------------------------ bathroom, bedroom */
  def('bath', .72, 1.66, .56); def('bath_full', .72, 1.66, .56); def('basin', .52, .42, .82); def('toilet', .4, .68, .8);       // baths: taps at -z, so that end to a wall
  const bed = { wide: [.85, 1.55], top: .55 }; def('bed', 1.35, 2, .62, bed); def('bed_unmade', 1.35, 2, .62, bed); def('bed_shape', 1.35, 2, .7, bed); def('bed_bare', 1.35, 2, .5, bed);   // the head at -z; bed_shape: somebody under the blanket
  def('wardrobe', 1.1, .54, 1.86); def('drawers', .86, .45, .86); def('dressing_table', 1.05, .42, .74); def('bedside', .4, .36, .6); def('cot', .66, 1.2, .98); def('rocking_horse', .34, .95, .82);
  /* ------------------------------------------------ shops, cafes, pubs */
  def('counter', 2.4, .6, .96, { wide: [.8, 7] }); def('counter_glass', 1.8, .62, 1.16, { wide: [.9, 6] });
  def('shelves_tins', 1.2, .36, 2, { wide: [.6, 5] }); def('shelves_jars', 1.2, .36, 2, { wide: [.6, 5] }); def('shelves_bare', 1.2, .36, 2, { wide: [.6, 5] }); def('shelves_files', 1.2, .36, 2, { wide: [.6, 5] });
  def('cabinet_glass', .92, .42, 1.88); def('butcher_block', .95, .66, .84); def('hooks_rail', 1.8, .3, 1.3, { ...flat, y: 1.05, wide: [1, 5] });     // a rail under the ceiling with hooks, sides of meat in cloth
  def('barber_chair', .66, 1.02, 1.1, { top: .56 }); def('cafe_table', .68, .68, .74); def('washers', 2.04, .7, 1.12, { wide: [.68, 8], step: .68 });
  def('bar', 3, .62, 1.12, { wide: [1.4, 9] }); def('bar_back', 2.4, .36, 2.15, { wide: [1.2, 8] }); def('dartboard', .7, .1, .7, { ...flat, y: 1.38, wall: true }); def('billiard', 1.62, 2.9, .86);
  /* ------------------------------------------------ school, clinic, office, cinema, works */
  def('desk_school', .6, .92, .76); def('desk_office', 1.45, .74, .76); def('chair_office', .5, .52, .92, { top: .47 }); def('blackboard', 2.2, .1, 1.25, { ...flat, y: .85, wall: true, wide: [1.2, 4] });
  def('table_long', 1.85, .74, .74, { wide: [1.2, 4] }); def('bed_hospital', .92, 2.05, .66); def('bed_hospital_shape', .92, 2.05, .86); def('screen', 1.65, .42, 1.72); def('trolley', .74, .46, .86); def('wheelchair', .62, .98, .92);
  def('filing', .48, .62, 1.32, { wide: [.48, 3], step: .48 }); def('safe', .6, .58, .92); def('bench', 1.6, .38, .45, { wide: [.9, 4] }); def('bench_back', 1.6, .58, .84, { wide: [.9, 4], top: .43 });
  def('seats', 2.2, .66, .9, { wide: [.55, 9], step: .55, top: .44 }); def('lockers', 1.2, .46, 1.82, { wide: [.4, 6], step: .4 });
  def('workbench', 1.8, .66, .88, { wide: [1.1, 5] }); def('barrels', 1.9, .82, 1.16, { wide: [1.2, 5] }); def('barrel', .62, .62, .88); def('crate', .62, .46, .42); def('crates', 1.25, .7, 1.26); def('sacks', 1, .68, .5);
  /* ------------------------------------------------ small things: on tables, shelves and floors */
  def('kettle', .24, .2, .22, on); def('teapot', .24, .15, .16, on); def('cups', .4, .28, .09, on); def('plates', .28, .28, .12, on); def('pans', .5, .3, .2, on); def('bottles', .36, .24, .3, on); def('newspapers', .5, .4, .08, on); def('books', .32, .24, .16, on);
  def('radio', .42, .16, .28, on); def('telephone', .22, .2, .14, on); def('clock', .3, .12, .22, on); def('frames', .55, .16, .24, on); def('till', .42, .44, .46, on); def('scales', .36, .32, .4, on); def('typewriter', .36, .34, .18, on); def('desk_lamp', .24, .3, .42, on);
  def('tools', .6, .4, .1, on); def('box', .46, .36, .32, on); def('boxes', .85, .6, .78); def('suitcase', .66, .24, .46); def('bucket', .32, .32, .34, on); def('doll', .22, .3, .34, on); def('mattress', 1.35, 1.95, .2, flat); def('tyre', .62, .62, .18, on);
  Object.freeze(STUFF);

  /* ---------------------------------------------------------------- placing */
  function stuff(name, x, z, yaw = 0, o = {}) {
    const r = STUFF[name]; if (!r) throw new Error('No furniture named ' + name + ' (P.STUFF in parts-stuff.js lists them)');
    let w = o.w ?? r.hx * 2; if (o.w && r.wide) { w = Math.min(r.wide[1], Math.max(r.wide[0], w)); if (r.step) w = Math.max(1, Math.round(w / r.step)) * r.step; } else w = r.hx * 2;
    const e = { ...o, stuff: name, x, z, yaw, hx: w / 2, hz: o.d ? o.d / 2 : r.hz, h: o.h ?? r.h }, y = o.y ?? r.y; delete e.w; delete e.d;
    if (y !== undefined) e.y = y; if (r.soft || o.y !== undefined) e.soft = true;
    return e;
  }
  // The turn of a thing carried along: what lies at (dx, dz) of a thing at yaw.
  const at = (x, z, yaw, dx, dz) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x + dx * c + dz * s, z + dz * c - dx * s]; };
  const backto = (name, axis, plane, u, look = 1, o = {}) => { const e = stuff(name, 0, 0, axis === 'x' ? (look > 0 ? 0 : PI) : look * PI / 2, o), d = plane + look * (e.hz + (STUFF[name].wall ? .005 : .03)); e.x = axis === 'x' ? u : d; e.z = axis === 'x' ? d : u; return e; };
  function onto(e, name, dx = 0, dz = 0, yaw = 0, o = {}) { const [x, z] = at(e.x, e.z, e.yaw, dx, dz); return stuff(name, x, z, e.yaw + yaw, { y: (e.y || 0) + (e.h !== STUFF[e.stuff].h ? e.h : STUFF[e.stuff].top), ...o }); }
  const wit = (name, x, z, yaw, ...things) => { const o = things.length && !Array.isArray(things[0]) ? things.shift() : {}, e = stuff(name, x, z, yaw, o); return [e, ...things.map(t => onto(e, ...t))]; };
  const moved = (list, x, z, yaw = 0) => list.map(e => { const q = at(x, z, yaw, e.x, e.z); return { ...e, x: q[0], z: q[1], yaw: e.yaw + yaw }; });
  const mirrored = list => list.map(e => ({ ...e, x: -e.x, yaw: -e.yaw, side: -(e.side ?? 1) }));
  // Sets: a room's middle in one word.
  const dining = (x, z, yaw = 0, o = {}) => moved([stuff('table_laid', 0, 0, 0, o), stuff('chair', -.3, -.62, 0, o), stuff('chair', .34, .66, PI - .25, o), stuff('chair', -.92, .05, PI / 2 + .1, o), stuff('chair_down', 1.12, .2, -1.9, o)], x, z, yaw);
  // Curtains inside every window of these walls (a plan's `out`), a third of them drawn: which(i, hole) -> true (drawn), false (open), null (none).
  function drapes(out, { which = i => i % 3 === 2, ...o } = {}) {
    const list = []; let i = 0;
    for (const [axis, plane, , , t, holes = []] of out) for (const q of holes) {
      if (q[4] === 'door' || q[4] === 'arch' || q[4] === 'boards') continue; const k = i++, shut = which(k, q); if (shut === null) continue;
      const look = -Math.sign(plane) || 1, low = q[2] > .85 ? q[2] - .12 : .16; list.push(backto(shut ? 'curtains_shut' : 'curtains', axis, plane + look * t / 2, q[0], look, { ...o, w: q[1] + .3, y: low, h: Math.min(2.4, q[3] + .1) - low, seed: k + 1 }));
    }
    return list;
  }
  function lightOf(e) { const l = STUFF[e.stuff].light; if (!l) throw new Error(e.stuff + ' gives no light'); const [x, z] = at(e.x, e.z, e.yaw, 0, l.z || 0); return { x, z, y: l.y, color: l.color, reach: l.reach, power: l.power, live: l.live || 0, size: .01, bare: true, of: e.stuff }; }     // (hardly a spark of its own: the thing itself glows)

  /* ---------------------------------------------------------------- does it fit? */
  const corners = (e, m = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(e.x, e.z, e.yaw || 0, a * (e.hx - m), b * (e.hz - m)));
  // Two boxes seen from above: how deep they stand in each other (0: not at all).
  function depth(a, b) {
    const A = corners(a), B = corners(b); let least = 1e9;
    for (const y of [a.yaw || 0, (a.yaw || 0) + PI / 2, b.yaw || 0, (b.yaw || 0) + PI / 2]) { const c = Math.cos(y), s = -Math.sin(y), of = l => { const v = l.map(p => p[0] * c + p[1] * s); return [Math.min(...v), Math.max(...v)]; }, [a0, a1] = of(A), [b0, b1] = of(B); least = Math.min(least, a1 - b0, b1 - a0); if (least <= 0) return 0; }
    return least;
  }
  function cramped(plan) {
    const out = [], walls = [...plan.out, ...(plan.in || [])], solids = walls.flatMap(w => P.wallSolids(w, plan.h ?? 2.6)).filter(s => !(s.y0 > 1.9)), ways = [];
    for (const [axis, plane, , , t, holes = []] of walls) for (const q of holes) if (q[4] === 'door' || q[4] === 'arch') ways.push(axis === 'x' ? { x: q[0], z: plane, yaw: 0, hx: q[1] / 2 - .02, hz: t / 2 + .85 } : { x: plane, z: q[0], yaw: 0, hx: t / 2 + .85, hz: q[1] / 2 - .02 });
    for (const [v, list] of Object.entries(plan.insides || {})) {
      const hard = list.filter(e => e.stuff && !e.soft), say = (e, what) => out.push(`${v}: ${e.stuff} at ${e.x.toFixed(2)}, ${e.z.toFixed(2)} ${what}`);
      hard.forEach((e, i) => {
        for (const s of solids) { const d = depth(e, s); if (d > .05) { say(e, `stands ${d.toFixed(2)} m in a wall`); break; } }
        for (const w of ways) { const d = depth(e, w); if (d > .08) { say(e, `stands ${d.toFixed(2)} m in the way of the door at ${w.x.toFixed(2)}, ${w.z.toFixed(2)}`); break; } }
        for (let j = 0; j < i; j++) { const d = depth(e, hard[j]); if (d > .12 && !(/^(chair|stool)/.test(e.stuff) || /^(chair|stool)/.test(hard[j].stuff))) say(e, `stands ${d.toFixed(2)} m in the ${hard[j].stuff}`); }
        if (Math.max(...corners(e).map(c => Math.abs(c[0]))) > plan.w / 2 || Math.max(...corners(e).map(c => Math.abs(c[1]))) > plan.d / 2) say(e, 'reaches out of the house');
      });
    }
    return out;
  }

  /* ---------------------------------------------------------------- loose parts, for yards, streets and places */
  const LOOSE = ['sofa', 'armchair', 'chair', 'chair_down', 'stool', 'table', 'tv', 'tv_on', 'wardrobe', 'mattress', 'fridge', 'cooker', 'mangle', 'bath', 'bed_bare', 'piano', 'rocking_horse', 'cafe_table', 'bench', 'bench_back', 'crate', 'crates', 'barrel', 'boxes', 'box', 'sacks', 'suitcase', 'bucket', 'bottles', 'newspapers', 'tools', 'tyre', 'shoes', 'wheelchair', 'trolley', 'screen', 'bed_hospital', 'bed_hospital_shape'];
  for (const name of LOOSE) { const r = STUFF[name], big = Math.max(r.hx, r.hz) > .35; P.part('stuff_' + name, { size: [r.hx * 2, r.h, r.hz * 2], far: r.small ? 38 : big ? 110 : 70, shadow: big && r.h > .4, ...(r.soft ? { keep: Math.max(r.hx, r.hz) } : { solid: { hx: r.hx, hz: r.hz, h: r.h } }) }); }

  return Object.assign(P, { STUFF, LOOSE: Object.freeze(LOOSE), stuff, backto, onto, with: wit, moved, mirrored, dining, drapes, lightOf, cramped });
});
