/* Players: every name belongs to one player, and what they own is kept under it: money, guns with their rounds, grenades,
   decoys, laser charges, armour. One small file for each name in <DATA_DIR>/players; the scoreboard (scores.json) is not touched.

   Whose name it is. The first browser to type a free name gets it. The server gives that browser a secret key in a cookie no
   script can read (Safari forgets what scripts store after a week, not what a server sets), and keeps only the key's hash.
   Whoever types the name anywhere else is told it is taken, unless they type its code too: eight letters and numbers the
   owner's menu shows. A name on the scoreboard that nobody has claimed yet waits for a browser that played under it.

   Who writes. One game at a time: starting to play (`take`) hands out the next session number and the newest state, and
   `save` counts only from the session given out last. Saves carry a rising number, so one that arrives late changes nothing.
   A save is answered once it is on the disk.

     create({ dir, holders, ... })   { look, take, save, owns, idle }: the first three return { status, body }  */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomBytes, randomInt, timingSafeEqual } = require('node:crypto');

const MAX_MONEY = 1e9, MAX_DEVICES = 12, HOUR = 3600000, DAY = 24 * HOUR;
const FREE_AGAIN = 7 * DAY;    // a name typed once and never played with is free again after this
const HELD_FOR = 90 * DAY;     // how long a name on the scoreboard waits for the browser that played under it
const CODE_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', CODE_LENGTH = 8;   // (none that look alike)
const ID_RE = /^[a-z][a-z0-9-]{0,23}$/, KEY_RE = /^[A-Za-z0-9_-]{43}$/;

const sha = text => createHash('sha256').update(text).digest('hex');
const newKey = () => randomBytes(32).toString('base64url');
const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
const cleanCode = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32);
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const whole = (value, min, max) => { const n = Math.floor(Number(value)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min; };

// What is shown: no control or invisible characters, single spaces, at most 18 long.
function cleanName(value) {
  if (typeof value !== 'string') return '';
  const seen = value.normalize('NFKC').replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}\p{Co}\u115f\u1160\u2800]/gu, '').trim();
  return seen.slice(0, 18).replace(/\p{Cs}/gu, '').trim();   // (the cut may have halved a character)
}
// What makes two names the same one: BOSS, Boss and " boss " are.
const nameKey = value => cleanName(value).toLowerCase();

// What one owns, by the store's ids. The server knows none of them, so a new thing in the store needs no change here; the
// game checks each against what exists.
function cleanItems(value) {
  const from = value && typeof value === 'object' && !Array.isArray(value) ? value : {}, guns = {}, bag = {};
  const entries = o => o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).filter(([id]) => ID_RE.test(id)).slice(0, 64) : [];
  for (const [id, v] of entries(from.guns)) if (Array.isArray(v)) guns[id] = [whole(v[0], 0, 9999), whole(v[1], 0, 99999)];
  for (const [id, v] of entries(from.bag)) { const n = whole(v, 0, 9999); if (n) bag[id] = n; }
  return { guns, bag, hand: typeof from.hand === 'string' && ID_RE.test(from.hand) ? from.hand : '' };
}

// holders(nameKey): { uid, at } of every run on the scoreboard under this name.
function create({ dir, holders = () => [], now = Date.now, logError = () => {}, namesPerHour = 40, callsPerMinute = 240 }) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const known = new Map(), chains = new Map();
  const fileOf = key => path.join(dir, sha(key).slice(0, 40) + '.json');

  // Everything about one name happens one after the other.
  function inTurn(key, work) {
    const turn = (chains.get(key) || Promise.resolve()).then(work, work);
    chains.set(key, turn);
    const done = () => { if (chains.get(key) === turn) chains.delete(key); };
    turn.then(done, done);
    return turn;
  }

  async function read(key) {
    if (known.has(key)) { const player = known.get(key); known.delete(key); known.set(key, player); return player; }
    let text;
    try { text = await fs.promises.readFile(fileOf(key), 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    // A file that cannot be read is never written over: the name answers with an error until somebody has looked at it.
    const p = JSON.parse(text);
    if (!p || p.key !== key || !Array.isArray(p.devices) || typeof p.code !== 'string') throw new Error('A saved player could not be read: ' + path.basename(fileOf(key)));
    return remember({ key, name: p.name, code: p.code, uid: p.uid || '', devices: p.devices, turn: typeof p.turn === 'string' ? p.turn : '', session: whole(p.session, 0, 1e12), seq: whole(p.seq, 0, 1e12),
      money: whole(p.money, 0, MAX_MONEY), items: cleanItems(p.items), made: whole(p.made, 0, 1e15), at: whole(p.at, 0, 1e15) });
  }
  function remember(player) { known.delete(player.key); known.set(player.key, player); if (known.size > 2000) known.delete(known.keys().next().value); return player; }
  async function write(player) {
    const file = fileOf(player.key), temporary = file + '.tmp', handle = await fs.promises.open(temporary, 'w', 0o600);
    try { await handle.writeFile(JSON.stringify(player)); await handle.sync(); } finally { await handle.close(); }
    await fs.promises.rename(temporary, file);
    return remember(player);
  }

  // Counts per hour (or minute) by some key, oldest forgotten first.
  function counter(most, span) {
    const seen = new Map();
    const get = who => { let c = seen.get(who); if (!c || now() - c.from >= span) { seen.delete(who); if (seen.size >= 10000) seen.delete(seen.keys().next().value); seen.set(who, c = { n: 0, from: now() }); } return c; };
    return { over: who => get(who).n >= most, add: who => { get(who).n++; } };
  }
  const calls = counter(callsPerMinute, 60000), names = counter(namesPerHour, HOUR), wrongHere = counter(12, HOUR), wrongName = counter(100, HOUR);

  const no = (status, error) => ({ status, body: { error } });
  const state = player => ({ status: 200, body: { ok: true, name: player.name, code: player.code, uid: player.uid, session: player.session, seq: player.seq, money: player.money, items: player.items } });
  const mine = (player, key) => { if (!KEY_RE.test(key || '')) return false; const hash = sha(key); return player.devices.some(d => typeof d === 'string' && same(d, hash)); };

  // The player of this name, if `key` may have it: known already, by its code, or because the name is free. Else what to answer.
  async function open({ name, code, uid, key, ip }) {
    if (calls.over(ip)) return no(429, 'slow down'); calls.add(ip);
    const id = nameKey(name), shown = cleanName(name); if (shown.length < 2) return no(400, 'invalid name');
    let player = await read(id);
    if (player && mine(player, key)) return { player: player.name === shown ? player : { ...player, name: shown } };
    const typed = cleanCode(code);
    if (player && typed) {
      if (wrongHere.over(ip) || wrongName.over(id)) return no(429, 'slow down');
      if (!same(sha(typed), sha(player.code))) { wrongHere.add(ip); wrongName.add(id); return no(403, 'wrong code'); }
      return { player: { ...player, devices: [...player.devices, sha(key)].slice(-MAX_DEVICES) }, changed: true };
    }
    if (player && (player.session > 0 || player.seq > 0 || now() - player.made < FREE_AGAIN)) return no(409, 'taken');
    const held = holders(id).filter(run => now() - run.at < HELD_FOR);
    if (held.length && !held.some(run => run.uid === uid)) return no(409, 'taken');
    if (names.over(ip)) return no(429, 'slow down'); names.add(ip);
    return { player: { key: id, name: shown, code: newCode(), uid: typeof uid === 'string' ? uid.slice(0, 40) : '', devices: [sha(key)], turn: '', session: 0, seq: 0, money: 0, items: cleanItems(null), made: now(), at: now() }, changed: true };
  }

  const guarded = work => async request => {
    try { return await inTurn(nameKey(request.name), () => work(request)); }
    catch (error) { logError(error); return no(500, 'server error'); }
  };
  const newer = request => ({ money: whole(request.money, 0, MAX_MONEY), items: cleanItems(request.items) });

  return {
    // What a name owns, for the menu. A free name is claimed by this.
    look: guarded(async request => {
      const found = await open(request); if (!found.player) return found;
      return state(found.changed ? await write(found.player) : found.player);
    }),
    // A game starts. What the browser has kept itself (`session`, `seq`, money, items) counts if no other game has run since.
    take: guarded(async request => {
      const found = await open(request); if (!found.player) return found;
      // The same start asked for again, because the answer was lost on the way: the same answer.
      const turn = typeof request.turn === 'string' ? request.turn.slice(0, 40) : '';
      if (turn && turn === found.player.turn) return state(found.changed ? await write(found.player) : found.player);
      const own = request.items && whole(request.session, 0, 1e12) === found.player.session && whole(request.seq, 0, 1e12) > found.player.seq ? newer(request) : null;
      return state(await write({ ...found.player, ...own, turn, session: found.player.session + 1, seq: 0, at: now() }));
    }),
    save: guarded(async request => {
      if (calls.over(request.ip)) return no(429, 'slow down'); calls.add(request.ip);
      const player = await read(nameKey(request.name));
      if (!player || !mine(player, request.key)) return no(403, 'not yours');
      if (whole(request.session, 0, 1e12) !== player.session) return no(409, 'elsewhere');
      if (!request.items) return no(400, 'nothing to save');
      const seq = whole(request.seq, 0, 1e12);
      if (seq > player.seq) await write({ ...player, ...newer(request), seq, at: now() });
      return { status: 200, body: { ok: true, session: player.session, seq: Math.max(seq, player.seq) } };
    }),
    // For the scoreboard: may this browser post under this name (a name nobody has claimed: anybody), and as which identity.
    async owns(name, key) { const player = await inTurn(nameKey(name), () => read(nameKey(name))); return !player || mine(player, key) ? { ok: true, uid: player ? player.uid : '' } : { ok: false, uid: '' }; },
    async idle() { while (chains.size) await Promise.allSettled([...chains.values()]); }
  };
}

module.exports = { create, cleanName, nameKey, cleanItems, newKey, KEY_RE, MAX_MONEY };
