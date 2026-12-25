// How a test survivor finds its way: a grid of `step` metres over the part of a map the story plays in, and for each goal how many
// steps are left from every place. The ground is the map's own (its nav.open, its doors and gates).
//   const way = ways(world, open, { x0, x1, z0, z1, step }); way(p, goal, reach, ahead) -> { x, z, left }: where to walk next; left: steps to
//   go, 65535 when there is no way. reach: how far round the goal it is worked out (a tin close by needs no map of the town); ahead: metres it looks ahead.
// open(x, z): can one stand there.
export function ways(world, open, { x0, x1, z0, z1, step = 1, house = null }) {
  const W = Math.round((x1 - x0) / step) + 1, H = Math.round((z1 - z0) / step) + 1, STEPS = [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W], fields = new Map(), out = { x: 0, z: 0, left: 0 };
  const cell = (x, z) => Math.max(1, Math.min(H - 2, Math.round((z - z0) / step))) * W + Math.max(1, Math.min(W - 2, Math.round((x - x0) / step)));
  let ground = null, stamp = null;
  // house(x, z, r): is there room for r metres round (x, z)? For ways indoors, which are hardly wider than who walks there: a cell is
  // open where any of nine places in it is (that one is then where one walks), and from one cell to the next nothing may stand.
  const NINE = house ? [0, -1, 1, -3, 3, -4, -2, 2, 4] : [0], S3 = step / 3, X = c => (c % W) * step + x0 + (house ? ((ground[c] - 1) % 3 - 1) * S3 : 0), Z = c => Math.floor(c / W) * step + z0 + (house ? (Math.floor((ground[c] - 1) / 3) - 1) * S3 : 0);
  const is = c => { if (!ground[c]) { const x = (c % W) * step + x0, z = Math.floor(c / W) * step + z0; ground[c] = 99; for (const k of NINE) if (open(x + ((k + 4) % 3 - 1) * S3, z + (Math.floor((k + 4) / 3) - 1) * S3)) { ground[c] = k + 5; break; } } return ground[c] !== 99; };
  const meet = (c, q) => !house || ground[c] === 5 && ground[q] === 5 || house((X(c) + X(q)) / 2, (Z(c) + Z(q)) / 2, .2);
  function field(goal) {
    const f = new Uint16Array(W * H).fill(65535), start = cell(goal.x, goal.z); let list = [start]; f[start] = 0;
    // (what is asked for stands in something solid, a shut door or a crank: then all the open ground nearest to it)
    if (!is(start)) for (let r = 1; r * step <= 4 && list.length < 2; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = start + j * W + i; if (Math.max(Math.abs(i), Math.abs(j)) === r && q > W && q < W * (H - 1) && is(q)) { f[q] = r; list.push(q); } }
    return { f, list, n: 1 };
  }
  // It is worked out only as far as whoever asks stands, and later on from there.
  function spread(o, c, reach) {
    const { f } = o; while (f[c] === 65535 && o.list.length && o.n < reach / step) { const next = [], n = o.n++; for (const c of o.list) for (let k = 0; k < 4; k++) { const q = c + STEPS[k], i = q % W; if (f[q] !== 65535 || q < W || q >= W * (H - 1) || i === 0 || i === W - 1 || !is(q) || !meet(c, q)) continue; f[q] = n; next.push(q); } o.list = next; }
    return f;
  }
  // (and it looks no further ahead there than it could walk straight)
  const straight = (p, c) => { const x = X(c) - p.x, z = Z(c) - p.z, n = Math.ceil(Math.hypot(x, z) / .3); for (let i = 1; i < n; i++) if (!house(p.x + x * i / n, p.z + z * i / n, .3)) return false; return true; };
  return (p, goal, reach = 65535, ahead = 3) => {
    const now = (world.hinges ? world.hinges.length : 0) + ' ' + world.gateOpen;
    if (now !== stamp) { stamp = now; fields.clear(); ground = new Uint8Array(W * H); }
    const key = Math.round(goal.x) + ' ' + Math.round(goal.z); let o = fields.get(key);
    if (!o) { if (fields.size > (W * H > 1e6 ? 14 : 40)) fields.delete(fields.keys().next().value); fields.set(key, o = field(goal)); }
    let c = cell(p.x, p.z), on = c; if (!is(c)) for (const s of STEPS) if (is(c + s)) { on = c + s; break; } const f = spread(o, on, reach); if (f[c] === 65535) { let best = c; for (const s of STEPS) if (f[c + s] < f[best]) best = c + s; c = best; }
    out.left = f[c] === 65535 ? 65535 : f[c] * step; if (f[c] === 65535 || f[c] * step < 2) { out.x = goal.x; out.z = goal.z; return out; }
    // a few steps down the field, so that the way bends softly
    for (let i = 0; i < ahead / step; i++) { let best = c; for (let k = 0; k < 8; k++) { const q = c + STEPS[k]; if (f[q] < f[best] && (k < 4 ? meet(c, q) : is(c + (STEPS[k] > 0 ? W : -W)) && is(q - (STEPS[k] > 0 ? W : -W)) && meet(c, q))) best = q; } if (house && i && !straight(p, best)) break; c = best; }
    out.x = X(c); out.z = Z(c); return out;
  };
}
// The clock that the creatures' own way-finding goes by (plain/nav.js spreads its fields by performance.now) is the story's
// during a run, not the machine's: so a run is the same every time, however fast it goes. tick(dt) moves it on; end() gives the
// real one back.
export function storyClock() { const real = performance.now, t = { now: 0 }; performance.now = () => t.now += .02; return { tick(dt) { t.now += dt * 1000; }, end() { performance.now = real; } }; }
