// Money and items under a player's name: the browser's side (public/wallet.js) against the real server side (players.js), then
// both over HTTP (server.js): whose a name is, one game at a time, what happens when the server is away, and the scoreboard.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const players = require('../players'), W = require('../public/wallet.js'), { createGameServer, boardMark } = require('../server');

const things = (guns = {}, bag = {}, hand = '') => ({ guns, bag, hand });
async function place(t) { const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hollow-players-')); t.after(() => fs.rm(dir, { recursive: true, force: true })); return dir; }
function storage() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; }

// Browsers by one server module, on a clock turned by hand. A browser is its cookie and its storage; tabs of one share both.
async function world(t, options = {}) {
  const dir = await place(t), clock = { at: 1.8e12 }, net = { up: true, lose: false }, said = [];
  const open = () => players.create({ dir, now: () => clock.at, logError: e => said.push(e), ...options });
  let server = open();
  const browser = uid => ({ uid, key: '', store: storage() });
  function tab(b) {
    const queue = [], events = [], ip = b.ip || '10.0.0.1';
    const ask = async body => {
      await null; if (!net.up) throw new Error('offline');
      const key = b.key || players.newKey(), reply = await server[body.do]({ ...JSON.parse(JSON.stringify(body)), key, ip });
      if (reply.status === 200 && !b.noCookies) b.key = key; if (net.lose) { net.lose = false; throw new Error('answer lost'); }
      return reply;
    };
    const w = W.create({ ask, tell: body => { events.push('tell'); ask(body).catch(() => {}); }, storage: b.store, uid: b.uid, later: (work, ms) => { const j = { work, ms }; queue.push(j); return j; }, never: j => { const i = queue.indexOf(j); if (i >= 0) queue.splice(i, 1); },
      onTaken: () => events.push('taken'), onElsewhere: () => events.push('elsewhere'), onReplace: () => events.push('replace') });
    // Lets everything that waits happen.
    const settle = async (rounds = 6) => { for (let i = 0; i < rounds; i++) { for (const j of queue.splice(0)) j.work(); await new Promise(done => setTimeout(done, 6)); } };
    return { w, events, settle, queue };
  }
  return { dir, clock, net, said, browser, tab, restart: () => { server = open(); }, get server() { return server; } };
}

test('money, guns and things stay under the name: another game, a restart of the server, a cleared page', async t => {
  const at = await world(t), home = at.browser('u-home-0001'), one = at.tab(home);
  assert.deepEqual(await one.w.enter('Boss'), { ok: true }); assert.equal(one.w.fresh, true); assert.equal(one.w.money, 0); assert.match(one.w.code, /^[a-z2-9]{8}$/);
  one.w.begin(); await one.settle(); one.w.set(5200, things({ smg: [32, 192], pistol: [15, 0] }, { frag: 2, armor: 61 }, 'smg'), true); await one.settle(); assert.equal(one.w.saved, true); one.w.end();
  at.restart();
  const two = at.tab(home); assert.equal((await two.w.enter('  boss ')).ok, true); assert.equal(two.w.money, 5200); assert.deepEqual(two.w.items, things({ smg: [32, 192], pistol: [15, 0] }, { frag: 2, armor: 61 }, 'smg'));
  home.store.m.clear(); const three = at.tab(home); await three.w.enter('BOSS'); assert.equal(three.w.money, 5200, 'the cookie alone is enough'); assert.deepEqual(at.said, []);
});

test('typing a name is not enough: it takes its code, which lets a second device in and nobody else', async t => {
  const at = await world(t), home = at.tab(at.browser('u-home-0001')); await home.w.enter('Boss'); home.w.begin(); await home.settle(); home.w.set(900, things(), true); await home.settle();
  const thief = at.tab(at.browser('u-thief-001')); assert.deepEqual(await thief.w.enter('bOSs'), { taken: true }); assert.equal(thief.w.money, 0); assert.equal(thief.w.code, '');
  assert.deepEqual(await thief.w.enter('Boss', 'aaaaaaaa'), { wrong: true });
  for (const act of ['look', 'take']) assert.equal((await at.server[act]({ name: 'Boss', key: players.newKey(), ip: 'x', money: 1, items: {}, session: 1, seq: 99 })).body.error, 'taken');
  assert.equal((await at.server.save({ name: 'Boss', key: players.newKey(), ip: 'x', money: 1, items: {}, session: 1, seq: 99 })).status, 403);
  const phone = at.browser('u-phone-001'), there = at.tab(phone); assert.equal((await there.w.enter('Boss', home.w.code.toUpperCase().replace(/(.{4})/, '$1 '))).ok, true); assert.equal(there.w.money, 900);
  assert.equal((await at.tab(phone).w.enter('Boss')).ok, true, 'and from then on by itself');
  // Guessing stops counting long before it gets anywhere, and never locks the owner out.
  for (let i = 0; i < 20; i++) await thief.w.enter('Boss', 'bbbbbbb' + 'abcdefghjkmnpqrstuvw'[i]); assert.deepEqual(await thief.w.enter('Boss', home.w.code), { slow: true }); assert.equal((await home.w.enter('Boss')).ok, true);
  const file = (await fs.readdir(at.dir))[0], raw = await fs.readFile(path.join(at.dir, file), 'utf8'); assert.ok(!raw.includes(phone.key), 'keys are kept as hashes'); assert.equal((await fs.stat(path.join(at.dir, file))).mode & 0o077, 0);
});

test('a browser without cookies gets back in by the code it kept itself', async t => {
  const at = await world(t), b = Object.assign(at.browser('u-strict-01'), { noCookies: true }), tab = at.tab(b); await tab.w.enter('Strict'); tab.w.begin(); await tab.settle(); tab.w.set(70, things(), true); await tab.settle();
  const later = at.tab(b); assert.equal((await later.w.enter('Strict')).ok, true); assert.equal(later.w.money, 70);
});

test('one game at a time: the newest writes, the other is told, nothing is there twice', async t => {
  const at = await world(t), home = at.browser('u-home-0001'), a = at.tab(home), b = at.tab(home);
  await a.w.enter('Boss'); a.w.begin(); await a.settle(); a.w.set(1000, things(), true); await a.settle();
  await b.w.enter('Boss'); await a.w.set(1200, things(), true); await a.settle(); assert.deepEqual(a.events, [], 'a menu open beside it takes nothing away');
  b.w.begin(); await b.settle(); assert.deepEqual(b.events, ['replace'], 'it starts with what the first had by then'); assert.equal(b.w.money, 1200);
  a.w.set(9000, things(), true); await a.settle(); assert.deepEqual(a.events, ['elsewhere']); b.w.set(200, things({ smg: [1, 2] }), true); await b.settle();
  a.w.end(); await a.w.refresh(); assert.equal(a.w.money, 200); assert.deepEqual(a.w.items.guns, { smg: [1, 2] });
  a.w.set(1e6, things(), true); a.w.begin(); a.w.set(1e6 + 50, things(), true); await a.settle(); assert.equal(b.events.length, 1);
});

test('the server is away: play goes on, and what was made meanwhile is there afterwards, once', async t => {
  const at = await world(t), home = at.browser('u-home-0001'), a = at.tab(home); await a.w.enter('Boss'); a.w.begin(); await a.settle(); a.w.set(100, things(), true); await a.settle();
  at.net.up = false; a.w.set(400, things({ smg: [5, 5] }), true); await a.settle(); assert.equal(a.w.saved, false); at.net.up = true; await a.settle(); assert.equal(a.w.saved, true);
  // Closed while it is away: the browser's own copy counts at the next visit.
  at.net.up = false; a.w.set(700, things({ smg: [4, 5] }), true); await a.settle(); a.w.leave(); at.net.up = true;
  const b = at.tab(home); await b.w.enter('Boss'); assert.equal(b.w.money, 700); b.w.begin(); await b.settle(); assert.deepEqual(b.events, []); assert.equal((await at.server.look({ name: 'boss', key: home.key, ip: 'x' })).body.money, 700);
  // A start whose answer is lost is asked for again and stays one start; what was earned meanwhile is added.
  b.w.end(); at.net.lose = true; b.w.begin(); b.w.set(760, things({ smg: [3, 5] })); await b.settle(8); assert.equal(b.w.saved, true); assert.equal((await at.server.look({ name: 'boss', key: home.key, ip: 'x' })).body.money, 760);
  // Away from the first visit on: it is all kept here, and goes there when the name can be asked for.
  at.net.up = false; const far = at.browser('u-far-00001'), c = at.tab(far); assert.deepEqual(await c.w.enter('Far'), { ok: true, offline: true }); c.w.begin(); c.w.set(55, things(), true); await c.settle(); at.net.up = true; await c.settle(); assert.equal((await at.server.look({ name: 'far', key: far.key, ip: 'x' })).body.money, 55);
});

test('a server from before this keeps the game going, with the money in the browser', async () => {
  const store = storage(), make = () => W.create({ ask: async () => ({ status: 405, body: { error: 'method not allowed' } }), storage: store, uid: 'u-old-00001', later: work => { queueMicrotask(work); return 1; }, never: () => {} });
  const a = make(); assert.deepEqual(await a.enter('Old'), { ok: true, offline: true }); a.begin(); await new Promise(done => setTimeout(done, 5)); a.set(321, things(), true); await new Promise(done => setTimeout(done, 5)); a.end();
  const b = make(); await b.enter('old'); assert.equal(b.money, 321);
});

test('a late save changes nothing, numbers and ids are kept in bounds, a broken file is not written over', async t => {
  const at = await world(t), key = players.newKey(), ask = (act, o) => at.server[act]({ name: 'Boss', key, ip: 'x', ...o }); await ask('take', {});
  await ask('save', { session: 1, seq: 5, money: 50, items: things() }); await ask('save', { session: 1, seq: 4, money: 9999, items: things() }); assert.equal((await ask('look')).body.money, 50);
  await ask('save', { session: 1, seq: 6, money: 1e15, items: { guns: { smg: [1e9, -4], 'no way': [1, 1], __proto__: 1 }, bag: { frag: 'x', decoy: 2.9 }, hand: '<b>' } });
  assert.deepEqual((({ money, items }) => ({ money, items }))((await ask('look')).body), { money: 1e9, items: things({ smg: [9999, 0] }, { decoy: 2 }) });
  assert.equal((await ask('save', { session: 1, seq: 7, money: 5 })).status, 400);
  const file = path.join(at.dir, (await fs.readdir(at.dir))[0]); await fs.writeFile(file, '{"half'); at.restart();
  assert.equal((await ask('look')).status, 500); assert.equal((await at.server.take({ name: 'Boss', key: players.newKey(), ip: 'x' })).status, 500); assert.equal(await fs.readFile(file, 'utf8'), '{"half'); assert.equal(at.said.length, 2);
});

test('a name on the board waits for its own browser; one typed and never played with is free again after a week', async t => {
  const runs = { mirshod: [{ uid: 'u-first-001', at: 1.8e12 - 864e5 }], old: [{ uid: 'u-long-gone', at: 1.8e12 - 200 * 864e5 }] }, at = await world(t, { holders: key => runs[key] || [] });
  assert.deepEqual(await at.tab(at.browser('u-other-001')).w.enter('Mirshod'), { taken: true }); assert.equal((await at.tab(at.browser('u-first-001')).w.enter('Mirshod')).ok, true); assert.equal((await at.tab(at.browser('u-other-001')).w.enter('Old')).ok, true);
  await at.tab(at.browser('u-a-0000001')).w.enter('Passer'); const b = at.browser('u-b-0000001'); assert.equal((await at.tab(b).w.enter('Passer')).taken, true); at.clock.at += 8 * 864e5; assert.equal((await at.tab(b).w.enter('Passer')).ok, true);
  const crowd = await world(t, { namesPerHour: 3 }); for (let i = 0; i < 3; i++) assert.equal((await crowd.tab(crowd.browser('u-c-000000' + i)).w.enter('Name ' + i)).ok, true); assert.equal((await crowd.tab(crowd.browser('u-c-0000009')).w.enter('Name 9')).offline, true);
});

test('what makes two names one, and what is shown', () => {
  for (const same of ['BOSS', ' boss ', 'Ｂoss', 'bo\u200bss']) assert.equal(players.nameKey(same), 'boss'); assert.notEqual(players.nameKey('bos'), 'boss'); assert.equal(players.cleanName('\u2800\u3164'), ''); assert.equal(players.cleanName('a'.repeat(17) + '😀'), 'a'.repeat(17));
});

test('over HTTP: the key is a cookie no script reads, the scoreboard stays as it was and takes a name\'s runs from its owner only', async t => {
  const dataDir = await place(t), run = (uid, name, score) => ({ uid, name, mode: 'solo', partner: '', escaped: false, time: 60, kills: 1, score, at: Date.now() - 1000 });
  const before = { 'u-first-001|solo|boss': run('u-first-001', 'Boss', 700), 'u-second-01|solo|boss': run('u-second-01', 'boss', 300), 'u-third-001|solo|ann': run('u-third-001', 'Ann', 10) };
  await fs.writeFile(path.join(dataDir, 'scores.json'), JSON.stringify(before));
  const start = async () => { const app = createGameServer({ dataDir, scoreCooldownMs: 0, trustProxy: true, logError: e => { throw e; } }), { port } = await app.listen(0, '127.0.0.1'); return { app, url: `http://127.0.0.1:${port}` }; };
  let { app, url } = await start(); t.after(() => app.close());
  const post = async (where, body, cookie, headers = {}) => { const r = await fetch(url + where, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie') }; };
  assert.equal((await fetch(url + '/api/player')).status, 405); assert.equal((await post('/api/player', { do: 'owns', name: 'Boss' })).status, 400);
  assert.equal((await post('/api/player', { do: 'look', name: 'Boss', uid: 'u-nobody-01' })).status, 409);
  const mine = await post('/api/player', { do: 'take', name: 'Boss', uid: 'u-first-001' }, '', { 'X-Forwarded-Proto': 'https' }); assert.equal(mine.status, 200); assert.match(mine.cookie, /^hollow_key=[\w-]{43}; Path=\/; Max-Age=34560000; HttpOnly; SameSite=Strict; Secure$/);
  const key = mine.cookie.split(';')[0]; assert.equal((await post('/api/player', { do: 'save', name: 'Boss', session: 1, seq: 1, money: 4321, items: things({ smg: [3, 4] }) }, key)).status, 200);
  // The board: the owner's runs from any browser are one entry, others are refused under this name and free under one nobody claimed.
  const score = (uid, name, points, cookie) => post('/api/scores', { ...run(uid, name, points) }, cookie);
  assert.equal((await score('u-phone-001', 'boss', 900, key)).status, 200); assert.equal((await score('u-nobody-01', 'BOSS', 99999)).status, 403); assert.equal((await score('u-third-001', 'Ann', 20)).status, 200);
  await app.close(); ({ app, url } = await start());
  const board = await (await fetch(url + '/api/scores')).json(); assert.deepEqual(board.map(r => [r.uid, r.score]).sort(), [['u-first-001', 900], ['u-second-01', 300], ['u-third-001', 20]].map(([uid, score]) => [boardMark(uid), score]).sort(),
    'the ids that older names are claimed with are nobody else\'s to read');
  const back = await post('/api/player', { do: 'look', name: 'boss' }, key); assert.equal(back.body.money, 4321); assert.deepEqual(back.body.items.guns, { smg: [3, 4] });
});
