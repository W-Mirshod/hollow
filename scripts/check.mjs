// npm run check: every script the game ships must at least parse. Files are found, not listed, so a new one is never missed.
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const inside = dir => readdirSync(join(root, dir), { withFileTypes: true }).flatMap(e => {
  const at = join(dir, e.name);
  if (e.isDirectory()) return e.name === 'models' || e.name === 'textures' || e.name === 'vendor' ? [] : inside(at);
  return /\.m?js$/.test(e.name) ? [at] : [];
});
const files = ['server.js', ...inside('public'), ...inside('scripts/plain')];
if (process.argv.includes('--list')) { console.log(files.join('\n')); process.exit(); }
let bad = 0, next = 0;
const one = file => new Promise(done => execFile(process.execPath, ['--check', join(root, file)], (error, _, said) => { if (error) { bad++; console.error(said); } done(); }));
await Promise.all(Array.from({ length: availableParallelism() }, async () => { while (next < files.length) await one(files[next++]); }));
console.log(`${files.length - bad} of ${files.length} scripts parse`);
process.exitCode = bad ? 1 : 0;
