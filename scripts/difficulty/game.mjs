// The game that is measured: this copy of it, or another one (measure.mjs --ref, HOLLOW_ROOT), whose pages of public/ are
// then loaded in place of these. The survivor and the ways through the maps are always the ones beside this file.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
export const ROOT = process.env.HOLLOW_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const need = createRequire(path.join(ROOT, 'public', 'any.js'));
export const D = need('./difficulty.js'), hash = need('./plain/world.js').hash;
