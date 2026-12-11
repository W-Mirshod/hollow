/* Live updates for open tabs, without ever interrupting a game.

   The server stamps every local file in index.html with ?v=<its own content stamp> and writes window.HollowAssets:
   the version of the whole set (v) and every file's stamp (f). Once a minute (and when the tab comes back into view)
   this asks for index.html and compares that version with the one this tab loaded. When it moved on, the new page's
   stamps say which files changed (a page without them: each local stylesheet and script is checked by its ETag):
   - a changed stylesheet is swapped in place: the new one loads beside the old, then the old is removed, so the look
     changes mid-game with no flash and nothing else touched;
   - changed page markup or a changed script cannot be swapped into a running game. The tab reloads by itself only at
     a moment that interrupts nothing: on the main menu, outside a co-op game, after 30 s without input or while the
     tab is in the background. Never in play, paused, dead, between floors or in a co-op lobby or round. */
(function () {
  'use strict';
  var POLL_MS = 60000, IDLE_MS = 30000, FIRST_CHECK_MS = 15000;
  var STAMP_RE = /\?v=[\w-]+/g, THREE_RE = /vendor\/three@[^/"]+\//g;
  var loaded = currentVersion(), baseline = null, pending = false, busy = false, lastInput = Date.now();

  var ASSETS_RE = /<script>window\.HollowAssets=(\{.*?\});<\/script>/;
  function currentVersion() {
    if (window.HollowAssets && window.HollowAssets.v) return window.HollowAssets.v;
    var el = document.querySelector('link[rel="stylesheet"][href*="?v="], script[src*="?v="]');
    var m = el && /\?v=([\w-]+)/.exec(el.getAttribute('href') || el.getAttribute('src'));
    return m ? m[1] : null;
  }
  // Local stylesheets and scripts this page loads, without their stamps.
  function assets() {
    var seen = {}, out = [];
    document.querySelectorAll('link[href], script[src]').forEach(function (el) {
      var ref = el.getAttribute('href') || el.getAttribute('src') || '';
      if (/^[a-z][\w+.-]*:|^\/\/|^vendor\//i.test(ref)) return;
      var file = ref.split('?')[0];
      if (!/\.(m?js|css)$/.test(file) || seen[file]) return;
      seen[file] = true; out.push(file);
    });
    if (!seen['texture-worker.js']) out.push('texture-worker.js');
    return out;
  }
  function hash(text) { var h = 0; for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0; return h; }
  function fetchIndex() {
    return fetch('./', { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : Promise.reject(); })
      .then(function (html) {
        var a = ASSETS_RE.exec(html), stamps = null;
        try { stamps = a ? JSON.parse(a[1]) : null; } catch (e) { stamps = null; }
        var m = /\?v=([\w-]+)/.exec(html);
        return { version: stamps ? stamps.v : m ? m[1] : null, stamps: stamps && stamps.f, markup: hash(html.replace(ASSETS_RE, '').replace(STAMP_RE, '').replace(THREE_RE, '')) };
      });
  }
  // CSS is served with its fonts stamped, so a stylesheet's tag moves with every version: compare scripts by tag, and
  // stylesheets by their text with the stamps taken out.
  function signature(file, version) {
    var url = file + '?v=' + version;
    if (/\.css$/.test(file)) return fetch(url, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : Promise.reject(); }).then(function (t) { return hash(t.replace(STAMP_RE, '')); });
    return fetch(url, { method: 'HEAD', cache: 'no-store' }).then(function (r) { return r.ok ? r.headers.get('ETag') || '' : Promise.reject(); });
  }
  function signatures(version) {
    var files = assets();
    return Promise.all(files.map(function (f) { return signature(f, version).catch(function () { return null; }); }))
      .then(function (list) { var o = {}; files.forEach(function (f, i) { o[f] = list[i]; }); return o; });
  }
  function swapStylesheet(file, version) {
    var old = document.querySelector('link[rel="stylesheet"][href^="' + file + '"]');
    if (!old) return;
    var next = old.cloneNode();
    next.href = file + '?v=' + version;
    next.onload = function () { if (old.parentNode) old.parentNode.removeChild(old); };
    next.onerror = function () { if (next.parentNode) next.parentNode.removeChild(next); };
    old.parentNode.insertBefore(next, old.nextSibling);
  }

  function check() {
    if (busy || !loaded) return;
    busy = true;
    fetchIndex().then(function (now) {
      if (!baseline) {
        // The first look: if the server already moved on since this page loaded, nothing says which file changed,
        // so the safe reload waits for an idle menu; otherwise record what this tab is running.
        if (now.version !== loaded) { pending = true; return; }
        var mine = window.HollowAssets && window.HollowAssets.f;
        if (mine && now.stamps) { baseline = { markup: now.markup, stamps: Object.assign({}, mine) }; return; }
        return signatures(loaded).then(function (sig) { baseline = { markup: now.markup, files: sig }; });
      }
      if (!now.version || now.version === loaded) return;
      if (baseline.stamps && now.stamps) {
        if (now.markup !== baseline.markup) pending = true;
        assets().forEach(function (file) {
          var next = now.stamps[file];
          if (!next || next === baseline.stamps[file]) return;
          if (/\.css$/.test(file)) swapStylesheet(file, next);
          else pending = true;
          baseline.stamps[file] = next;
        });
        loaded = now.version;
        return;
      }
      return signatures(now.version).then(function (sig) {
        if (now.markup !== baseline.markup) pending = true;
        Object.keys(sig).forEach(function (file) {
          if (sig[file] === null || sig[file] === baseline.files[file]) return;
          if (/\.css$/.test(file)) { swapStylesheet(file, now.version); baseline.files[file] = sig[file]; }
          else pending = true;
        });
        loaded = now.version;
      });
    }).catch(function () {}).then(function () { busy = false; maybeReload(); });
  }

  // Only on the main menu with no co-op room open: idle for a while, or with the tab out of sight.
  function safeToReload() {
    var live = window.HollowLive;
    if (!live || live.state() !== 'menu' || live.inRoom()) return false;
    var menu = document.getElementById('menu');
    if (!menu || menu.hidden) return false;
    var typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    return !typing && (document.hidden || Date.now() - lastInput > IDLE_MS);
  }
  function maybeReload() { if (pending && safeToReload()) location.reload(); }

  ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'].forEach(function (type) {
    addEventListener(type, function () { lastInput = Date.now(); }, { passive: true, capture: true });
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) maybeReload(); else check(); });
  setTimeout(check, FIRST_CHECK_MS);
  setInterval(check, POLL_MS);
  setInterval(maybeReload, 5000);
})();
