/* Local implementations of the game's room, database and user hooks. */
(function () {
  'use strict';

  function lsGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function lsSet(key, value) { try { localStorage.setItem(key, value); } catch (_) {} }
  function error(code, message, status) {
    var result = new Error(message);
    result.code = code;
    if (status) result.status = status;
    return result;
  }
  function safely(callback, value) { try { callback(value); } catch (_) {} }
  function object(value) { return value && typeof value === 'object' && !Array.isArray(value); }
  function byteLength(value) {
    return typeof TextEncoder === 'function' ? new TextEncoder().encode(value).length : unescape(encodeURIComponent(value)).length;
  }
  var uid = lsGet('hollow.uid');
  if (!uid || !/^[A-Za-z0-9_-]{8,40}$/.test(uid)) {
    uid = 'u' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    lsSet('hollow.uid', uid);
  }
  var base = new URL('.', location.href);
  var apiURL = new URL('api/scores', base).href;
  function wsURL() { var url = new URL('ws', base); url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; return url.href; }
  var user = Object.freeze({
    id: async function () { return uid; }, can: async function () { return true; },
    isOwner: async function () { return false; }, canEdit: async function () { return false; }
  });

  /* Scoreboard: one non-overlapping poll shared by all subscribers. */
  var listeners = new Set(), pollTimer = null, pollPromise = null, pollController = null;
  var pollEpoch = 0, pollAgain = false, cachedSnapshot = null, lastPollError = null, pageHidden = false;

  // The 8 s request limit is counted in 250 ms timer steps, not wall time. A step that runs late because the page
  // was busy (shader compiles on a slow phone) still counts 250 ms, so a reply that arrived meanwhile is read, not
  // aborted: an abort there would report a score the server already saved as not posted.
  function deadline(controller, ms) {
    var left = ms, timer = null;
    function step() { timer = setTimeout(function () { left -= 250; if (left > 0) step(); else controller.abort(); }, 250); }
    step();
    return function () { clearTimeout(timer); };
  }
  async function requestJSON(options, controller) {
    controller = controller || new AbortController();
    var stop = deadline(controller, 8000);
    try {
      var response = await fetch(apiURL, Object.assign({ cache: 'no-store' }, options, { signal: controller.signal }));
      if (!response.ok) {
        var failure = error(response.status === 429 ? 'rate_limited' : response.status === 401 || response.status === 403 ? 'not_permitted' : 'upstream_error', 'Scoreboard request failed (' + response.status + ')', response.status);
        failure.retryAfter = Number(response.headers && response.headers.get('Retry-After')) || 0;
        throw failure;
      }
      return await response.json();
    } finally { stop(); }
  }

  function schedulePoll(delay) {
    clearTimeout(pollTimer);
    pollTimer = null;
    if (!listeners.size || pageHidden) return;
    pollTimer = setTimeout(function () { pollTimer = null; poll(); }, delay);
  }
  function deliverSnapshot(listener, snapshot) {
    var view = snapshot.docs.length > listener.limit ? Object.freeze({ docs: Object.freeze(snapshot.docs.slice(0, listener.limit)) }) : snapshot;
    safely(listener.cb, view);
  }
  function poll() {
    if (!listeners.size || pageHidden) return Promise.resolve();
    if (pollPromise) return pollPromise;
    var epoch = pollEpoch, controller = new AbortController();
    pollController = controller;
    var promise = (async function () {
      try {
        // Revalidated with the board's ETag: an unchanged board costs the server a bodiless 304.
        var rows = await requestJSON({ cache: 'no-cache' }, controller);
        if (!Array.isArray(rows)) throw error('upstream_error', 'Invalid scoreboard response');
        var docs = rows.slice(0, 100).filter(object).map(function (row) {
          var data = Object.freeze(Object.assign({}, row));
          return Object.freeze({ id: row.uid, data: function () { return data; } });
        });
        if (epoch !== pollEpoch) return;
        cachedSnapshot = Object.freeze({ docs: Object.freeze(docs) });
        lastPollError = null;
        listeners.forEach(function (listener) { deliverSnapshot(listener, cachedSnapshot); });
      } catch (failure) {
        if (epoch !== pollEpoch) return;
        lastPollError = failure;
        listeners.forEach(function (listener) { if (listener.err) safely(listener.err, failure); });
      } finally {
        if (pollPromise === promise) { pollPromise = null; pollController = null; }
        if (epoch === pollEpoch) {
          var delay = pollAgain ? 200 : 8000;
          pollAgain = false;
          schedulePoll(delay);
        }
      }
    })();
    pollPromise = promise;
    return promise;
  }
  function stopPolling() {
    clearTimeout(pollTimer);
    pollTimer = null;
    pollEpoch++;
    if (pollController) pollController.abort();
    pollController = null;
    pollPromise = null;
    pollAgain = false;
  }
  function refreshSoon() { if (pollPromise) pollAgain = true; else schedulePoll(200); }
  function query(limit) {
    var value = {
      orderBy: function () { return value; },
      limit: function (count) { return query(Math.max(1, Math.min(100, Math.floor(Number(count) || 100)))); },
      onSnapshot: function (cb, onError) {
        var listener = { cb: cb, err: onError, limit: limit };
        listeners.add(listener);
        var initial = null;
        if (cachedSnapshot || lastPollError) initial = setTimeout(function () {
          if (!listeners.has(listener)) return;
          if (cachedSnapshot) deliverSnapshot(listener, cachedSnapshot);
          if (lastPollError && listener.err) safely(listener.err, lastPollError);
        }, 0);
        if (!pollTimer && !pollPromise) poll();
        return function () {
          clearTimeout(initial);
          listeners.delete(listener);
          if (!listeners.size) stopPolling();
        };
      },
      doc: function () { return {
        set: async function (data) {
          if (!object(data)) throw error('invalid_score', 'A score must be an object');
          var result = await requestJSON({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
            uid: uid, name: data.name, time: data.time, kills: data.kills,
            score: data.score, mode: data.mode, escaped: data.escaped, partner: data.partner
          }) });
          refreshSoon();
          return result;
        }
      }; }
    };
    return Object.freeze(value);
  }
  var db = Object.freeze({ collection: function () { return query(100); } });

  /* Rooms: retries are bounded while opening a connection. A lost live round is
     reported, never silently resumed with a different peer/authority identity. */
  var transport = null, connectPromise = null, rooms = Object.create(null);
  var roomPattern = /^[a-z0-9][a-z0-9_.-]{0,47}$/;

  function isConnected(connection) { return !!(connection && !connection.closed && connection.ws.readyState === 1 && transport === connection); }
  function notifyConnections(record) {
    var connected = record.state === 'joined' && isConnected(record.transport);
    record.connections.forEach(function (listener) {
      if (listener.last === connected) return;
      listener.last = connected;
      safely(listener.cb, connected);
    });
  }
  function roomError(record, failure) {
    record.lastError = failure;
    record.subscribers.forEach(function (listener) { if (listener.err) safely(listener.err, failure); });
  }
  // The fast lane: the streams that are replaced a moment later (poses, creatures, voice) go straight from player to
  // player over an unordered, never-resent WebRTC data channel. Through the server they cross to it and back, and one
  // lost packet holds up all that follow. The server still carries the handshake and everything that must arrive, and
  // the fast streams too whenever any partner has no live direct link (a strict network, an older page).
  var FAST = { s: true, e: true, o: true, h: true, oh: true, v: true };
  // Streams whose receivers keep only what is newer by the sender's clock (or a running total): a copy through the
  // server as well as the direct one is harmless. Voice is not one of them: a second copy would be heard twice.
  var HEDGE = { s: true, e: true, o: true, h: true, oh: true };
  var ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }];
  // The game server's own relay (TURN over UDP), for networks where the two players cannot reach each other: GET ice
  // hands out short-lived credentials. Until they arrive, or without one, the public STUN servers alone.
  var iceServers = ICE, iceUntil = 0, iceLoading = false;
  function loadIce() {
    if (iceLoading || Date.now() < iceUntil || typeof fetch !== 'function') return;
    iceLoading = true;
    fetch(new URL('ice', base).href, { cache: 'no-store' }).then(function (response) { return response.ok ? response.json() : null; }).then(function (data) {
      if (data && Array.isArray(data.iceServers) && data.iceServers.length) {
        iceServers = data.iceServers;
        iceUntil = Date.now() + Math.max(60, Math.min(86400, Number(data.ttl) || 3600)) * 800;
      }
    }).catch(function () {}).then(function () { iceLoading = false; });
  }
  // Whether a working link goes through the relay (a candidate of type 'relay' in the pair in use).
  function checkRelay(link) {
    if (!link.pc.getStats) return;
    link.pc.getStats().then(function (stats) {
      var pair = null, kinds = {};
      stats.forEach(function (r) {
        if (r.type === 'transport' && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId) || pair;
        if (r.type === 'local-candidate' || r.type === 'remote-candidate') kinds[r.id] = r.candidateType;
      });
      if (!pair) stats.forEach(function (r) { if (!pair && r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
      if (pair) link.relay = kinds[pair.localCandidateId] === 'relay' || kinds[pair.remoteCandidateId] === 'relay';
    }).catch(function () {});
  }
  function makeFastLane(record) {
    var Peer = window.RTCPeerConnection;
    var links = new Map(), tries = new Map(), nextAt = new Map(), timer = null, serial = 0;
    // Its candidates gathered (or 1.2 s gone): the description then says everything the other side needs in one
    // message, which can be sent again if it is lost. The server may drop a passing event on a backed-up connection.
    function gathered(pc) {
      return new Promise(function (resolve) {
        if (pc.iceGatheringState === 'complete') { resolve(); return; }
        var wait = setTimeout(done, 1200);
        function done() { clearTimeout(wait); pc.onicegatheringstatechange = null; resolve(); }
        pc.onicegatheringstatechange = function () { if (pc.iceGatheringState === 'complete') done(); };
      });
    }
    function describe(peer, link) { link.sentAt = Date.now(); signal(peer, { id: link.id, sdp: link.pc.localDescription }); }
    function signal(to, data) {
      data.to = to;
      try { send(record.transport, { t: 'emit', room: record.name, e: 'rtc', d: data }); } catch (_) {}
    }
    function drop(peer) {
      var link = links.get(peer);
      if (!link) return;
      links.delete(peer);
      try { if (link.channel) link.channel.close(); } catch (_) {}
      try { link.pc.close(); } catch (_) {}
    }
    function put(link, message) {
      try { if (link.channel && link.channel.readyState === 'open') { link.channel.send(message); return true; } } catch (_) {}
      return false;
    }
    // Live: the other side has answered a ping lately (pings go four times a second). An open channel alone can be a
    // dead path for many seconds. Shaky: live, but the last answer is late, so the path may just have died: a stream
    // that can be told apart by its own clock goes both ways until the answers are prompt again.
    function live(link) { return !!(link && link.channel && link.channel.readyState === 'open' && link.heard > 0 && Date.now() - link.heard < 900); }
    function shaky(link) { return Date.now() - link.heard > 400; }
    function attach(peer, link, channel) {
      link.channel = channel;
      channel.onopen = function () { put(link, '{"k":"p"}'); };
      channel.onmessage = function (event) {
        if (links.get(peer) !== link || typeof event.data !== 'string' || event.data.length > 16384) return;
        var message;
        try { message = JSON.parse(event.data); } catch (_) { return; }
        if (!object(message)) return;
        if (message.k === 'p') put(link, '{"k":"q"}');
        else if (message.k === 'q') { if (!link.heard) checkRelay(link); link.heard = Date.now(); tries.delete(peer); nextAt.delete(peer); }
        else if (message.k === 'm' && FAST[message.e] === true && message.n > (link.last[message.e] || 0)) {
          // Unordered: one that arrives after a newer one of its kind is out of date.
          link.last[message.e] = message.n;
          link.at[message.e] = Date.now();
          deliver(record, message.e, message.d, peer);
        }
      };
    }
    function open(peer, id) {
      drop(peer);
      var pc;
      try { pc = new Peer({ iceServers: iceServers }); } catch (_) { return null; }
      var link = { id: id, pc: pc, channel: null, heard: 0, born: Date.now(), last: {}, at: {}, chain: Promise.resolve(), caller: false, ready: false, answered: false, sentAt: 0, relay: false };
      links.set(peer, link);
      pc.onicecandidate = function (event) { if (event.candidate && links.get(peer) === link) signal(peer, { id: id, ice: event.candidate }); };
      pc.ondatachannel = function (event) { attach(peer, link, event.channel); };
      return link;
    }
    function step(link, work) { link.chain = link.chain.then(work).catch(function () {}); }
    // The one with the lower id calls, so two players never call each other at once.
    function call(peer) {
      var link = open(peer, record.me + '.' + (++serial));
      if (!link) return;
      // A link that never answers is tried again, at longer intervals: networks change (Wi-Fi, a hotspot) mid-game.
      var count = (tries.get(peer) || 0) + 1;
      tries.set(peer, count);
      nextAt.set(peer, Date.now() + Math.min(60000, 4000 * Math.pow(2, count - 1)));
      link.caller = true;
      attach(peer, link, link.pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }));
      step(link, async function () {
        await link.pc.setLocalDescription(await link.pc.createOffer());
        await gathered(link.pc);
        if (links.get(peer) !== link) return;
        link.ready = true;
        describe(peer, link);
      });
    }
    function tick() {
      var now = Date.now();
      record.others.forEach(function (_, peer) {
        var link = links.get(peer);
        if (link) {
          put(link, '{"k":"p"}');
          var failed = link.pc.connectionState === 'failed' || link.pc.connectionState === 'closed';
          if (failed || now - Math.max(link.born, link.heard) > 12000) drop(peer);
          // No answer yet: the offer, or the answer to it, may have been lost on the way.
          else if (link.caller && link.ready && !link.answered && now - link.sentAt >= 2000) describe(peer, link);
        } else if (record.me < peer && now >= (nextAt.get(peer) || 0)) call(peer);
      });
    }
    return {
      // Follows the room's membership: links to those who left are closed, newcomers are called.
      sync: function () {
        if (!Peer || !record.me) return;
        if (record.others.size) loadIce();
        links.forEach(function (_, peer) { if (!record.others.has(peer)) drop(peer); });
        tries.forEach(function (_, peer) { if (!record.others.has(peer)) { tries.delete(peer); nextAt.delete(peer); } });
        record.others.forEach(function (_, peer) { if (record.me < peer && !links.has(peer) && !tries.has(peer)) call(peer); });
        if (!timer && record.others.size) timer = setInterval(tick, 250);
        else if (timer && !record.others.size) { clearInterval(timer); timer = null; }
      },
      signal: function (data, peer) {
        if (!Peer || !object(data) || data.to !== record.me || typeof data.id !== 'string' || !record.others.has(peer)) return;
        var link = links.get(peer);
        if (data.sdp && data.sdp.type === 'offer') {
          if (!(peer < record.me)) return;
          // The same offer again: the answer to it was lost, so it goes once more.
          if (link && link.id === data.id) { if (link.ready) describe(peer, link); return; }
          link = open(peer, data.id);
          if (!link) return;
          var answering = link;
          step(answering, async function () {
            await answering.pc.setRemoteDescription(data.sdp);
            await answering.pc.setLocalDescription(await answering.pc.createAnswer());
            await gathered(answering.pc);
            if (links.get(peer) !== answering) return;
            answering.ready = true;
            describe(peer, answering);
          });
        } else if (link && link.id === data.id) {
          if (data.sdp) { if (link.caller && !link.answered) { link.answered = true; step(link, function () { return link.pc.setRemoteDescription(data.sdp); }); } }
          else if (data.ice) step(link, function () { return link.pc.addIceCandidate(data.ice); });
        }
      },
      // True when the message went to everyone directly; false sends it through the server instead (as well, for a
      // hedged stream on a shaky link). A backed-up channel is a slow path: the server carries the stream meanwhile.
      send: function (event, data) {
        if (FAST[event] !== true || !record.others.size) return false;
        var all = true, steady = true;
        record.others.forEach(function (_, peer) {
          var link = links.get(peer);
          if (!live(link) || link.channel.bufferedAmount > 32 * 1024) all = false;
          else if (shaky(link)) steady = false;
        });
        if (!all) return false;
        var message = JSON.stringify({ k: 'm', e: event, d: data, n: ++serial });
        links.forEach(function (link) { put(link, message); });
        return steady || HEDGE[event] !== true;
      },
      // A voice frame still on its way through the server after the direct link took over is older than what has
      // arrived. The hedged streams are told apart by their own clocks, so every copy is handed over.
      stale: function (event, peer) { var link = links.get(peer); return HEDGE[event] !== true && !!link && Date.now() - (link.at[event] || 0) < 500; },
      count: function () { var n = 0; links.forEach(function (link) { if (live(link)) n++; }); return n; },
      relayed: function () { var n = 0; links.forEach(function (link) { if (live(link) && link.relay) n++; }); return n; },
      close: function () {
        if (timer) clearInterval(timer);
        timer = null;
        Array.from(links.keys()).forEach(drop);
        tries.clear();
        nextAt.clear();
      }
    };
  }
  function deliver(record, event, data, peer) {
    var handlers = record.events[event];
    if (handlers && peer !== record.me) handlers.forEach(function (handler) { try { handler(data, peer); } catch (_) {} });
  }
  function closeRoom(record, failure) {
    if (record.state === 'closed') return;
    record.state = 'closed';
    record.fast.close();
    clearTimeout(record.joinTimer);
    record.joinTimer = null;
    if (rooms[record.name] === record) delete rooms[record.name];
    if (record.reject) record.reject(failure);
    record.resolve = record.reject = null;
    record.others.clear();
    record.cache = null;
    notifyConnections(record);
    record.fire();
    roomError(record, failure);
  }
  function endTransport(connection, failure) {
    if (connection.closed) return;
    connection.closed = true;
    clearTimeout(connection.timer);
    if (transport === connection) transport = null;
    if (connection.reject) connection.reject(failure);
    connection.resolve = connection.reject = null;
    Object.keys(rooms).forEach(function (name) {
      var record = rooms[name];
      if (record.transport === connection) closeRoom(record, failure);
    });
    try { connection.ws.close(); } catch (_) {}
  }
  function send(connection, message) {
    if (!isConnected(connection)) throw error('upstream_error', 'Connection lost');
    if (connection.ws.bufferedAmount > 256 * 1024) {
      var busy = error('upstream_error', 'Connection is too slow; please reconnect');
      endTransport(connection, busy);
      throw busy;
    }
    try { connection.ws.send(typeof message === 'string' ? message : JSON.stringify(message)); }
    catch (_) { var failure = error('upstream_error', 'Connection lost'); endTransport(connection, failure); throw failure; }
  }
  function receive(connection, raw) {
    if (!isConnected(connection)) return;
    var message;
    try { message = JSON.parse(raw); } catch (_) { return; }
    if (!object(message) || typeof message.room !== 'string') return;
    var record = rooms[message.room];
    if (!record || record.transport !== connection) {
      if (message.t === 'joined' && roomPattern.test(message.room)) try { send(connection, { t: 'leave', room: message.room }); } catch (_) {}
      return;
    }
    if (message.t === 'joined' && typeof message.peer === 'string' && Array.isArray(message.peers)) {
      record.me = message.peer;
      record.state = 'joined';
      record.lastError = null;
      record.others.clear();
      message.peers.forEach(function (peer) {
        if (object(peer) && typeof peer.peer === 'string' && peer.peer !== record.me && object(peer.pr)) record.others.set(peer.peer, Object.freeze(peer.pr));
      });
      clearTimeout(record.joinTimer);
      record.joinTimer = null;
      if (record.resolve) record.resolve(record.api);
      record.resolve = record.reject = null;
      notifyConnections(record);
      record.fire();
      record.fast.sync();
    } else if (message.t === 'peer' && typeof message.peer === 'string' && message.peer !== record.me && object(message.pr)) {
      record.others.set(message.peer, Object.freeze(message.pr));
      record.fire();
      record.fast.sync();
    } else if (message.t === 'left' && typeof message.peer === 'string') {
      record.others.delete(message.peer);
      record.fire();
      record.fast.sync();
    } else if (message.t === 'event' && typeof message.peer === 'string' && typeof message.e === 'string') {
      // Passing events are handed over as they arrive, not batched with the peer list: their timing is the point.
      if (message.e === 'rtc') record.fast.signal(message.d, message.peer);
      else if (!record.fast.stale(message.e, message.peer)) deliver(record, message.e, message.d, message.peer);
    } else if (message.t === 'full') closeRoom(record, error('limit_reached', message.code === 'room_limit' ? 'Too many open rooms' : message.code === 'server_busy' ? 'The server is busy' : 'Room full'));
    else if (message.t === 'error') closeRoom(record, error(message.code || 'upstream_error', 'The server rejected the room request'));
  }
  function openTransport() {
    var connection = { ws: null, closed: false, timer: null, resolve: null, reject: null };
    return new Promise(function (resolve, reject) {
      connection.resolve = resolve;
      connection.reject = reject;
      try { connection.ws = new WebSocket(wsURL()); }
      catch (_) { reject(error('upstream_error', 'Cannot open a game connection')); return; }
      transport = connection;
      connection.timer = setTimeout(function () { endTransport(connection, error('upstream_error', 'Connection timed out')); }, 6000);
      connection.ws.onopen = function () {
        if (connection.closed || transport !== connection) return;
        clearTimeout(connection.timer);
        connection.resolve(connection);
        connection.resolve = connection.reject = null;
      };
      connection.ws.onerror = function () { endTransport(connection, error('upstream_error', 'Cannot reach the game server')); };
      connection.ws.onclose = function () { endTransport(connection, error('upstream_error', 'Connection lost')); };
      connection.ws.onmessage = function (event) { receive(connection, event.data); };
    });
  }
  function connect() {
    if (isConnected(transport)) return Promise.resolve(transport);
    if (connectPromise) return connectPromise;
    var promise = (async function () {
      var failure;
      for (var attempt = 0; attempt < 2; attempt++) {
        if (pageHidden) throw error('upstream_error', 'The page is not active');
        try { return await openTransport(); } catch (caught) { failure = caught; }
        if (attempt === 0) await new Promise(function (resolve) { setTimeout(resolve, 350); });
      }
      throw failure;
    })();
    connectPromise = promise;
    function clear() { if (connectPromise === promise) connectPromise = null; }
    promise.then(clear, clear);
    return promise;
  }
  function makeRoom(name, connection) {
    var record = {
      name: name, transport: connection, state: 'joining', me: null, mine: Object.create(null), others: new Map(),
      subscribers: new Set(), connections: new Set(), events: Object.create(null), cache: null, notifyTimer: null,
      joinTimer: null, resolve: null, reject: null, lastError: null, promise: null
    };
    record.snapshot = function () {
      var now = Date.now();
      var peers = [Object.freeze({ peer: record.me || 'me', by: uid, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(Object.assign({}, record.mine)), updatedAt: now })];
      record.others.forEach(function (presence, peer) { peers.push(Object.freeze({ peer: peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: presence, updatedAt: now })); });
      return Object.freeze(peers);
    };
    record.fire = function () {
      record.cache = null;
      if (record.notifyTimer !== null) return;
      record.notifyTimer = setTimeout(function () {
        record.notifyTimer = null;
        record.cache = record.snapshot();
        var change = Object.freeze({ peers: record.cache, joined: [], left: [], updated: [] });
        record.subscribers.forEach(function (listener) { safely(listener.cb, change); });
      }, 0);
    };
    record.fast = makeFastLane(record);
    record.api = Object.freeze({
      name: name,
      // How many partners are reached directly rather than through the server.
      direct: function () { return record.fast.count(); },
      // How many of those direct links go through the game server's UDP relay.
      relayed: function () { return record.fast.relayed(); },
      presence: async function (patch) {
        if (record.state !== 'joined' || !isConnected(connection)) throw error('upstream_error', 'Room is disconnected');
        if (!object(patch)) throw error('invalid_presence', 'Presence must be an object');
        var next = Object.assign(Object.create(null), record.mine);
        Object.keys(patch).forEach(function (key) { if (patch[key] === null) delete next[key]; else next[key] = patch[key]; });
        var serialized;
        try { serialized = JSON.stringify(next); }
        catch (_) { throw error('invalid_presence', 'Presence must be serializable'); }
        if (byteLength(serialized) > 4096) throw error('invalid_presence', 'Presence exceeds 4096 bytes');
        next = JSON.parse(serialized);
        send(connection, '{"t":"presence","room":' + JSON.stringify(name) + ',"pr":' + serialized + '}');
        record.mine = next;
        record.cache = null;
      },
      peers: function () { return record.cache || record.snapshot(); },
      onPeers: function (handler, onError) {
        var listener = { cb: handler, err: onError };
        record.subscribers.add(listener);
        record.fire();
        var initial = record.lastError && onError ? setTimeout(function () { if (record.subscribers.has(listener)) safely(onError, record.lastError); }, 0) : null;
        return function () { clearTimeout(initial); record.subscribers.delete(listener); };
      },
      connected: function () { return record.state === 'joined' && isConnected(connection); },
      onConnection: function (handler) {
        var listener = { cb: handler, last: null };
        record.connections.add(listener);
        var initial = setTimeout(function () { if (record.connections.has(listener)) notifyConnections(record); }, 0);
        return function () { clearTimeout(initial); record.connections.delete(listener); };
      },
      // A passing event to everyone else in the room: not kept by the server, not replayed to late joiners.
      // Returns whether it was sent. One that would queue behind a backed-up connection is dropped instead: these
      // are pose frames, and the next one replaces it.
      emit: function (event, data) {
        if (record.state !== 'joined' || !isConnected(connection) || typeof event !== 'string' || data === undefined) return false;
        if (record.fast.send(event, data)) return true;
        if (connection.ws.bufferedAmount > 16 * 1024) return false;
        try { send(connection, { t: 'emit', room: name, e: event, d: data }); return true; } catch (_) { return false; }
      },
      on: function (event, handler) {
        var handlers = record.events[event] || (record.events[event] = new Set());
        handlers.add(handler);
        return function () { handlers.delete(handler); };
      },
      leave: async function () {
        if (record.state !== 'closed' && isConnected(connection)) try { send(connection, { t: 'leave', room: name }); } catch (_) {}
        record.state = 'closed';
        record.fast.close();
        clearTimeout(record.joinTimer);
        clearTimeout(record.notifyTimer);
        record.joinTimer = record.notifyTimer = null;
        if (record.reject) record.reject(error('cancelled', 'Room was left before joining'));
        record.resolve = record.reject = null;
        if (rooms[name] === record) delete rooms[name];
        record.others.clear();
        record.cache = null;
        notifyConnections(record);
        record.subscribers.clear();
        record.connections.clear();
        record.events = Object.create(null);
      }
    });
    return record;
  }
  var room = Object.freeze({
    join: async function (name) {
      if (typeof name !== 'string' || !roomPattern.test(name)) throw error('invalid_room', 'Invalid room name');
      if (rooms[name]) return rooms[name].promise;
      var connection = await connect();
      if (rooms[name]) return rooms[name].promise;
      var record = makeRoom(name, connection);
      rooms[name] = record;
      record.promise = new Promise(function (resolve, reject) { record.resolve = resolve; record.reject = reject; });
      record.joinTimer = setTimeout(function () {
        if (record.state !== 'joining') return;
        try { send(connection, { t: 'leave', room: name }); } catch (_) {}
        closeRoom(record, error('upstream_error', 'The room did not answer'));
      }, 10000);
      try { send(connection, { t: 'join', room: name }); }
      catch (failure) { closeRoom(record, failure); }
      return record.promise;
    },
    peers: function () { return []; }, onPeers: function () { return function () {}; },
    connected: function () { return isConnected(transport); }
  });

  window.addEventListener('pagehide', function () {
    pageHidden = true;
    stopPolling();
    if (transport) endTransport(transport, error('upstream_error', 'The page was closed'));
  });
  window.addEventListener('pageshow', function () { pageHidden = false; if (listeners.size) poll(); });
  window.addEventListener('online', refreshSoon);
  var capabilities = { room: room, db: db, user: user };
  window.claude = Object.freeze({ use: async function (name) { return capabilities[name] || null; } });
})();
