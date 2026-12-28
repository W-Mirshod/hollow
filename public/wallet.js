/* What a player owns, kept under their name on the server (players.js there): money, guns with their rounds, grenades, decoys,
   laser charges, armour. It is the same in every room, on every level, and the next time they come.

     create({ ask, storage, uid, onTaken, onElsewhere, onReplace, onChange, ... })
       enter(name, code)   who is playing: { ok } | { ok, offline } | { taken } | { wrong } | { slow } | { failed }
       begin()             a game starts: this one writes from now on, and another one running under the name stops writing
       set(money, items, urgent)   what the player owns now; saved a few seconds later, at once when urgent
       end()               the game is over: what is not saved yet goes now
       leave()             the page goes away or out of sight: the same, in a way the browser finishes without the page
       refresh()           back at the menu: what other games have made of it since
       money, items, code, uid, status, fresh, saved
     web(url)              `ask` and `tell` for a browser

   The browser keeps a copy of its own, so nothing waits for the server and nothing is lost while it cannot be reached: every
   change gets the next number (`seq`), and a copy with a higher number than the server's, from the same game (`session`),
   counts when they meet again. Pure but for what it is handed; tests/wallet.test.js runs it against the real server module. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowWallet = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SLOT = 'hollow.wallet', SAVE_MS = 6000, KEEP_MS = 1500, URGENT_MS = 200, AGAIN_MS = [3000, 6000, 12000, 25000];
  const keyOf = name => String(name || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
  const none = () => ({ guns: {}, bag: {}, hand: '' });
  const alike = (a, b) => a.money === b.money && text(a.items) === text(b.items);
  // The same things in another order are the same things.
  function text(items) { const part = o => Object.keys(o || {}).sort().map(k => k + ':' + o[k]).join(); return part(items.guns) + '|' + part(items.bag) + '|' + (items.hand || ''); }

  function create({ ask, tell = null, storage = null, uid = '', onTaken = () => {}, onElsewhere = () => {}, onReplace = () => {}, onChange = () => {},
    later = (work, ms) => setTimeout(work, ms), never = id => clearTimeout(id), random = Math.random }) {
    let name = '', code = '', board = '', status = 'none', money = 0, items = none(), session = 0, seq = 0, saved = 0, fresh = false;
    let playing = false, turn = '', base = null, sent = null, asking = null, tries = 0, saveT = null, saveAt = 0, keepT = null, visit = 0;
    const now = () => ({ money, items });

    /* ---------- the browser's own copy ---------- */
    function keep() {
      never(keepT); keepT = null; if (!name || status === 'taken' || status === 'elsewhere') return;
      if (!playing) { const s = kept(name); if (s && s.session === session && s.seq > seq) return; }   // (a game in another tab is ahead of this one's menu)
      try { storage?.setItem(SLOT, JSON.stringify({ name, code, uid: board, session, seq, saved, money, items })); } catch (e) { /* private mode, full */ }
    }
    function kept(of) {
      try { const s = JSON.parse(storage?.getItem(SLOT) || 'null'); return s && keyOf(s.name) === keyOf(of) && Number.isFinite(s.money) && s.items ? s : null; } catch (e) { return null; }
    }
    function adopt(from) {
      name = from.name; code = from.code; board = from.uid || ''; session = from.session; seq = saved = from.seq; money = from.money; items = { ...none(), ...from.items };
    }

    /* ---------- the server ---------- */
    async function call(body) {
      let reply; try { reply = await ask({ name, uid, ...body }); } catch (e) { return { gone: true }; }
      // (404, 405: a server from before names were kept; what one owns then stays in this browser)
      return reply.status === 200 && reply.body?.ok ? { ok: reply.body } : { status: reply.status, gone: reply.status >= 500 || reply.status === 404 || reply.status === 405, error: reply.body?.error };
    }
    async function reach(body) {
      const r = await call(body), own = !body.code && (r.error === 'taken' || r.error === 'not yours') && kept(name)?.code;
      return own ? call({ ...body, code: own }) : r;   // (the browser forgot the key but not the code: cookies cleared, or not allowed)
    }
    const look = typed => reach({ do: 'look', code: typed });
    async function enter(as, typed = '') {
      if (playing) end();
      const mine = ++visit, was = { name, code, board, status, money, items, session, seq, saved, fresh }, copy = kept(as);
      name = as; status = 'asking'; never(saveT); saveT = null; sent = base = null; fresh = false;
      if (copy) { code = copy.code || ''; board = copy.uid || ''; session = copy.session || 0; seq = copy.seq || 0; saved = copy.saved || 0; money = copy.money; items = { ...none(), ...copy.items }; }
      else { code = board = ''; session = seq = saved = money = 0; items = none(); }
      const r = await look(typed); if (mine !== visit) return { failed: true };
      if (r.ok) {
        const ours = seq > r.ok.seq && session === r.ok.session;
        if (ours) { name = r.ok.name; code = r.ok.code; board = r.ok.uid; saved = r.ok.seq; } else adopt(r.ok);
        status = 'mine'; fresh = !ours && r.ok.session === 0; keep(); onChange(); return { ok: true };
      }
      if (r.gone) { status = 'local'; onChange(); return { ok: true, offline: true }; }
      if (typed) { ({ name, code, board, status, money, items, session, seq, saved, fresh } = was); return r.error === 'wrong code' ? { wrong: true } : r.status === 429 ? { slow: true } : { failed: true }; }
      if (r.error === 'taken') { status = 'taken'; money = session = seq = saved = 0; items = none(); code = board = ''; onChange(); return { taken: true }; }
      if (r.status === 429) { status = 'local'; onChange(); return { ok: true, offline: true }; }
      status = 'none'; onChange(); return { failed: true };
    }

    function begin() {
      if (playing || !name || status === 'none' || status === 'taken') return;
      playing = true; if (base) return;   // (the last start is still waiting for its answer, which will do for this one)
      visit++;            // (and whoever is still asking what the name owns is told by this)
      turn = Math.floor(random() * 2 ** 48).toString(36) + Math.floor(random() * 2 ** 48).toString(36); base = now(); sent = null; tries = 0; if (status === 'elsewhere') { status = 'mine'; seq = saved = 0; session = -1; }
      take();
    }
    async function take() {
      const mine = visit, of = turn; sent = now();
      const r = await reach({ do: 'take', turn, session, seq, ...(seq > saved ? sent : {}) });
      if (mine !== visit || of !== turn) return;
      if (r.ok) {
        const live = now(), got = { money: r.ok.money, items: { ...none(), ...r.ok.items } }, ours = alike(got, sent) || alike(got, base), start = base;
        adopt(r.ok); status = 'mine'; base = null; tries = 0; fresh = false;
        if (ours) ({ money, items } = live);
        else { money = Math.max(0, got.money + live.money - start.money); if (playing) onReplace(); }   // (another game has played on since this page asked; what this one earned meanwhile is added)
        if (!alike(now(), got)) { seq = 1; plan(SAVE_MS); }
        keep(); onChange(); return;
      }
      if (r.error === 'taken') { status = 'taken'; playing = false; onChange(); onTaken(); return; }
      if (r.status === 404 || r.status === 405) { status = 'local'; base = null; return; }
      never(saveT); saveT = later(take, AGAIN_MS[Math.min(tries++, AGAIN_MS.length - 1)]); saveAt = Infinity;
    }

    function set(coins, things, urgent = false) {
      const next = { money: Math.max(0, Math.floor(coins) || 0), items: { ...none(), ...things } };
      if (!alike(next, now())) { ({ money, items } = next); seq++; onChange(); }
      if (seq > saved && playing) { if (!keepT) keepT = later(keep, urgent ? 0 : KEEP_MS); plan(urgent ? URGENT_MS : SAVE_MS); }
    }
    // One save is on its way at a time; an earlier one takes the place of a later one.
    function plan(ms) {
      if (base || status !== 'mine') return;   // (not begun on the server yet: take() goes first)
      const at = Date.now() + ms; if (saveT && saveAt <= at) return;
      never(saveT); saveAt = at; saveT = later(save, ms);
    }
    async function save() {
      never(saveT); saveT = null; if (base || status !== 'mine' || seq <= saved) return; if (asking) { plan(URGENT_MS); return; }
      const mine = visit, of = session, number = seq; asking = call({ do: 'save', session, seq, ...now() });
      const r = await asking; asking = null; if (mine !== visit || of !== session || status !== 'mine') return;
      if (r.ok) { saved = Math.max(saved, number); tries = 0; if (seq > saved) plan(SAVE_MS); keep(); return; }
      if (r.error === 'elsewhere') { status = 'elsewhere'; never(keepT); keepT = null; onChange(); if (playing) onElsewhere(); return; }
      if (r.error === 'not yours') await look('');   // (the key went missing while playing: the code brings it back)
      if (mine === visit && status === 'mine') plan(AGAIN_MS[Math.min(tries++, AGAIN_MS.length - 1)]);
    }
    function end() { if (!playing) return; playing = false; if (status === 'elsewhere') return; keep(); if (!base) save(); }
    function leave() {
      if (playing || seq > saved) keep(); if (!tell || base || status !== 'mine' || seq <= saved) return;
      tell({ do: 'save', name, uid, session, seq, money, items });   // (no answer comes: `saved` stays, and the next save says it again)
    }
    async function refresh() {
      if (playing || !name || !['mine', 'local', 'elsewhere'].includes(status) || asking || base) return;
      const mine = visit, r = await look(''); if (mine !== visit || playing) return;
      if (r.ok) {
        if (seq > r.ok.seq && session === r.ok.session) { status = 'mine'; code = r.ok.code; board = r.ok.uid; save(); } else { adopt(r.ok); status = 'mine'; fresh = r.ok.session === 0; }
        keep(); onChange();
      } else if (r.error === 'taken') { status = 'taken'; onChange(); onTaken(); }
    }

    return Object.freeze({ enter, begin, set, end, leave, refresh,
      get name() { return name; }, get money() { return money; }, get items() { return items; }, get code() { return code; }, get uid() { return board; }, get status() { return status; },
      get fresh() { return fresh; }, get playing() { return playing; }, get saved() { return !base && seq <= saved; } });
  }

  // Eight seconds for an answer; `tell` hands the last word to the browser, which sends it after the page is gone.
  function web(url) {
    return {
      ask: async body => {
        const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000);
        try {
          const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', credentials: 'same-origin', signal: stop.signal });
          return { status: r.status, body: await r.json().catch(() => null) };
        } finally { clearTimeout(t); }
      },
      tell: body => {
        const words = JSON.stringify(body);
        try { if (navigator.sendBeacon?.(url, new Blob([words], { type: 'application/json' }))) return; } catch (e) { /* the other way */ }
        try { fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: words, credentials: 'same-origin', keepalive: true }).catch(() => {}); } catch (e) { /* the copy here is kept */ }
      }
    };
  }

  return Object.freeze({ create, web, keyOf, alike });
});
