// The Folded Town's loose things: what stands in rooms, thrown out into yards and streets. Rows: public/town/parts-stuff.js
// (P.LOOSE); shapes: ../stuff.mjs.   node scripts/town/build/stuff.mjs [stuff_sofa ...]
import { Shape, build } from '../../plain/kit.mjs';
import { Town, done } from '../house.mjs';
import { place } from '../stuff.mjs';
const P = Town(), parts = {}, AIRY = new Set(['chair', 'chair_down', 'stool', 'table', 'cafe_table', 'trolley']);     // (a box in their place would be seen for one)
for (const name of P.LOOSE) parts['stuff_' + name] = () => done((AIRY.has(name) ? [0, 1, 1] : [0, 1, 2]).map(q => { const s = new Shape(); place(s, { ...P.stuff(name, 0, 0), y: 0 }, q, { always: true }); return s; }), { reach: .7, dark: .42, rays: 24 });
await build(parts);
