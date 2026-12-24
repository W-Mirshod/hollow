// The Hollow Heart's world, in the order it is put together (docs/ABYSS.md, docs/REALMS.md). The server sends all of these
// as this one file; the worker that makes blocks runs it too, so nothing in them touches the page while it loads.
//= map.js skulls.js wax.js roots.js churches.js silk.js chains.js marsh.js teeth.js broods.js organ.js
//= climb.js nave.js core.js belfry-fire.js belfry-water.js narthex.js places-a.js places-b.js
//= vault.js floor.js air.js glint.js sound.js stage.js
if (typeof module === 'object') { module.exports = require('./map.js'); for (const [, l] of require('node:fs').readFileSync(__filename, 'utf8').matchAll(/^\/\/= (.+)$/gm)) for (const f of l.trim().split(/\s+/)) require('./' + f); }
