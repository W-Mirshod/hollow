// The Folded Town: how a house is put together, as numbers. One plan is read three times: by the workshop, which cuts its
// walls, windows and rooms from it (scripts/town/house.mjs), by the rules, which make its walls solid (here), and by the
// block, which hangs its doors, lights its lamps and leaves things in its rooms (street.js). So what one sees is what
// stops one.
//
//   P.house(id, plan)      registers the parts '<id>' (its shell), '<id>_in_<v>' (all of its rooms, furnished: one a variant),
//                          '<id>_lit_<v>' (what glows in its windows while its lamp burns) and its door leaves
// A plan, in metres, seen from above: x to the right, z to the street (its front looks to +z), (0, 0) the middle, floor at 0:
//   w, d            the outside of the shell; h: from floor to ceiling downstairs (2.6); storeys; tall: how high the shell is
//                   solid (default h x storeys), size: [w, h, d] with roof and chimneys
//   out, in         walls: ['x', z, from, to, thick, holes] runs along x at that z; ['z', x, from, to, thick, holes] along z.
//                   out: the shell's, in: between the rooms. holes: [middle (along the wall), width, sill, head, kind]
//                   kind 'door' and 'arch' let one through (a door has a leaf, an arch has none), 'open' is a window without
//                   its glass (light and shots pass), 'pane' and 'boards' are shut. Windows upstairs are only for show: they
//                   go into `up` ([wall's number in out, middle, width, sill, head]) and are not solid at all.
//   doors           [{ x, z, yaw, leaf, open, side }]: hinge's foot, the way a shut leaf's outside looks, the part that is its leaf
//                   (default 'leaf_house'); open: how far it turns (default 1.9)
//   lamps           [{ x, y, z, color, reach, power }]: the first is the living room's
//   rooms           [{ id, x, z, hx, hz }]: for whoever stands in one, and for what is left lying there
//   insides         { a: [solids of its furniture], b: [...] }: { x, z, r, h } or { x, z, hx, hz, h, yaw }
//                   (P.stuff('sofa', x, z, yaw) makes one that is drawn too: parts-stuff.js; what is `soft` is not solid)
//   lits            how many '<id>_lit_*' there are (default ['a', 'b'])
//   finds           [[x, z], ...]: where something may lie (a table, a shelf's foot)
//   far, farIn      metres at which shell and rooms are given up (420, 70)
//   cell            metres between the corners its walls are cut into for their paint (default 1.4 and 1.25; a great building: 3)
//   like            the id of a house of the same plan whose rooms this one shares (the same house in other colours: only its
//                   shell and its lit windows are parts of its own)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const HOUSES = new Map(), CLOSED = { pane: 1, boards: 1 }, WAY = { door: 1, arch: 1 };

  // The solids of a wall: whole pieces between its holes, sills under its windows, what is left over doors.
  function wallSolids([axis, at, a, b, t, holes = []], top) {
    const out = [], box = (u0, u1, y0, h) => { if (u1 - u0 < .02 || h - y0 < .02) return; const m = (u0 + u1) / 2, s = { x: axis === 'x' ? m : at, z: axis === 'x' ? at : m, hx: axis === 'x' ? (u1 - u0) / 2 : t / 2, hz: axis === 'x' ? t / 2 : (u1 - u0) / 2, h }; if (y0) s.y0 = y0; out.push(s); };
    let u = a;
    for (const [m, w, sill, head, kind] of holes.slice().sort((p, q) => p[0] - q[0])) {
      if (CLOSED[kind]) continue;
      box(u, m - w / 2, 0, top); u = m + w / 2;
      if (!WAY[kind] && sill > .1) box(m - w / 2, u, 0, sill);
      if (head < top - .3) box(m - w / 2, u, head, top);
    }
    box(u, b, 0, top); return out;
  }
  // Does a thing lower than a man's shoulder stand along a wall? It throws no lamp shadow then (light.js passes over what is
  // under .4 m high): that map is flat, and the shadow of a sofa blackened the wall over it up to the ceiling. For the rules
  // nothing changes: they look over such things anyhow.
  const along = (plan, e) => (e.h ?? 3) < 1.5 && (e.h ?? 3) > .39 && [...plan.out, ...(plan.in || [])].some(([axis, at, a, b]) => { const u = axis === 'x' ? e.x : e.z, v = axis === 'x' ? e.z : e.x; return u > a && u < b && Math.abs(v - at) < (e.r || Math.max(e.hx, e.hz)) + .7; });
  function house(id, plan) {
    if (HOUSES.has(id)) throw new Error('Two houses named ' + id);
    const { w, d, h = 2.6, storeys = 2 } = plan, tall = plan.tall ?? h * storeys, size = plan.size || [w, tall + 3, d], far = plan.far ?? 420, farIn = plan.farIn ?? 70;
    const shell = plan.out.flatMap(o => wallSolids(o, tall)), rooms = (plan.in || []).flatMap(o => wallSolids(o, h)), insides = plan.insides || { a: [] }, lits = plan.lits || ['a', 'b'];
    P.part(id, { size, far, keep: Math.hypot(w, d) / 2, solid: [...shell, ...(plan.extra || [])], roof: plan.roof || { hx: w / 2 - .06, hz: d / 2 - .06, h: storeys > 1 ? Math.max(h, tall - .5) : h } });      // (higher than the ceiling: the map of roofs fades over half a metre, and a pale wedge of sky stood in every corner of a room)
    if (!plan.like) for (const [v, list] of Object.entries(insides)) P.part(`${id}_in_${v}`, { size: [w - .3, h, d - .3], far: farIn, shadow: false, keep: 0, solid: [...rooms, ...list.filter(e => !e.soft).map(e => along(plan, e) ? { ...e, h: .39 } : e)] });
    for (const v of lits) P.part(`${id}_lit_${v}`, { size: [w, tall, d], far, shadow: false, keep: 0 });
    const it = Object.freeze({ far, id, h, storeys, tall, doors: [], lamps: [], rooms: [], finds: [], ...plan, size, variants: Object.freeze(Object.keys(insides)), lits });
    HOUSES.set(id, it); return it;
  }
  // The usual leaves. x runs from the hinge to the handle, the outside looks to +z.
  const leaf = (name, w, h, far = 60) => P.part(name, { size: [w * 2, h, .09], far, keep: 0, shadow: false, solid: { x: w / 2, hx: w / 2, hz: .05, h } });
  leaf('leaf_house', .9, 2.05); leaf('leaf_glazed', .9, 2.05); leaf('leaf_plank', .95, 2.1); leaf('leaf_shop', 1, 2.2); leaf('leaf_steel', 1.1, 2.15); leaf('leaf_double', 1.2, 2.3);
  return Object.assign(P, { HOUSES, house, wallSolids });
});
