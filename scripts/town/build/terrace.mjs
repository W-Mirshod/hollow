// The Folded Town's terraces. Plans: public/town/parts-terrace.js. Tools: ../house.mjs.
import { build } from '../../plain/kit.mjs';
import { Town, shell, rooms, lit, done } from '../house.mjs';
import { createRequire } from 'node:module';
const P = Town(); createRequire(import.meta.url)('../../../public/town/parts-terrace.js');
const plan = P.HOUSES.get('terr_a'), look = { wall: { layer: 'brick', tint: [.82, .6, .52] }, lintel: { layer: 'stone', tint: [.6, .58, .54] }, chimneys: [{ x: 0, z: 0, w: 1.9, d: .6, pots: 4 }], door: { layer: 'paint', tint: [.16, .24, .2] } };
const parts = { terr_a: () => done(shell(plan, look)), terr_a_in_a: () => done(rooms(plan, look), { reach: 1, dark: .45 }), terr_a_in_b: () => done(rooms(plan, { ...look, lining: { layer: 'paper', tint: [.4, .5, .42] } }), { reach: 1, dark: .45 }), terr_a_lit_a: () => lit(plan, look, { seed: 1 }), terr_a_lit_b: () => lit(plan, look, { seed: 2, stands: .5 }) };
await build(parts);
