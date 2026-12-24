// Helion, the city under the standing sea: the world of level 3 (Blood Eclipse), in the order it is put together. server.js
// sends all of these files in place of this one; the workshop, the tests and the worker read the same list.
//= map.js
//= parts-city.js parts-market.js parts-temple.js parts-figures.js parts-dials.js parts-harbour.js parts-reef.js
//= parts-orchard.js parts-tombs.js parts-works.js parts-machines.js parts-giants.js parts-wonders.js parts-remains.js
//= lamps.js aqueducts.js landmarks-giants.js landmarks-wonders.js core.js core-mirrors.js core-altar.js
//= lands-city.js lands-temple.js lands-sea.js lands-dead.js machines.js
//= sky.js ground.js life.js sea.js sound.js stage.js story-figures.js
if (typeof module === 'object') { module.exports = require('./map.js'); for (const [, l] of require('node:fs').readFileSync(__filename, 'utf8').matchAll(/^\/\/= (.+)$/gm)) for (const f of l.trim().split(/\s+/)) require('./' + f); }
