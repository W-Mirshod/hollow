// The Folded Town, in the order it is put together (docs/REALMS.md, "A world of many files").
//= map.js plans.js screens.js parts-street.js street.js
//= parts-cars.js parts-green.js parts-stuff.js parts-terrace.js parts-closes.js parts-court.js parts-high.js parts-market.js parts-estate.js parts-works.js
//= parts-rail.js parts-park.js parts-flood.js parts-civic.js parts-under.js parts-fold.js
//= clutter.js lines.js fold.js lands-core.js
//= lands-terrace.js lands-closes.js lands-court.js lands-high.js lands-estate.js lands-works.js lands-park.js lands-flood.js
//= places-market.js places-civic.js places-care.js places-rail.js under.js
//= ground.js sky.js life.js sound.js
if (typeof module === 'object') { for (const [, l] of require('node:fs').readFileSync(__filename, 'utf8').matchAll(/^\/\/= (.+)$/gm)) for (const f of l.trim().split(/\s+/)) require('./' + f); module.exports = require('./map.js'); }
