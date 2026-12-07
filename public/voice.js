/* Co-op voice chat. The mic is cut into 80 ms frames of 16 kHz IMA ADPCM and sent as passing room events ('v'), so it
   goes wherever the game connection goes: no peer-to-peer setup and nothing for a phone network to block. Each frame
   decodes on its own, so a dropped one is only a gap. How loud each partner is, and whether they are heard at all, is
   this listener's own choice and never leaves the device. */
(function (global) {
  'use strict';

  const RATE = 16000, FRAME = 1280, MAX_VOLUME = 2, STORE = 'hollow.voice';
  const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
  const SHIFT = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8];
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  // The ?v= stamp this script was loaded with (see boot.mjs), carried on to the worklet.
  const script = global.document && global.document.currentScript;
  const VERSION = script && script.src ? new URL(script.src).search : '';

  // One 4-bit code applied to the coder's state; encoder and decoder share it so they cannot drift apart.
  function apply(state, code) {
    const step = STEPS[state.index];
    let delta = step >> 3;
    if (code & 4) delta += step;
    if (code & 2) delta += step >> 1;
    if (code & 1) delta += step >> 2;
    state.value = clamp(state.value + (code & 8 ? -delta : delta), -32768, 32767);
    state.index = clamp(state.index + SHIFT[code], 0, 88);
  }

  // Float samples (-1..1) to base64: 4 header bytes (predictor, step index, 0), then two samples a byte.
  function encode(samples, state) {
    const out = new Uint8Array(4 + (samples.length >> 1));
    out[0] = state.value & 255; out[1] = (state.value >> 8) & 255; out[2] = state.index;
    for (let i = 0; i < (samples.length & ~1); i++) {
      let diff = Math.round(clamp(samples[i], -1, 1) * 32767) - state.value, code = 0, step = STEPS[state.index];
      if (diff < 0) { code = 8; diff = -diff; }
      if (diff >= step) { code |= 4; diff -= step; }
      if (diff >= step >> 1) { code |= 2; diff -= step >> 1; }
      if (diff >= step >> 2) code |= 1;
      apply(state, code);
      out[4 + (i >> 1)] |= i & 1 ? code << 4 : code;
    }
    let text = '';
    for (let i = 0; i < out.length; i++) text += String.fromCharCode(out[i]);
    return btoa(text);
  }

  // Null for anything that is not a frame.
  function decode(data) {
    if (typeof data !== 'string' || data.length < 8 || data.length > 2000) return null;
    let text;
    try { text = atob(data); } catch (_) { return null; }
    if (text.length < 5 || text.charCodeAt(2) > 88) return null;
    let value = text.charCodeAt(0) | (text.charCodeAt(1) << 8);
    if (value > 32767) value -= 65536;
    const state = { value: value, index: text.charCodeAt(2) };
    const out = new Float32Array((text.length - 4) * 2);
    for (let i = 4, n = 0; i < text.length; i++) {
      const byte = text.charCodeAt(i);
      apply(state, byte & 15); out[n++] = state.value / 32768;
      apply(state, byte >> 4); out[n++] = state.value / 32768;
    }
    return out;
  }

  // Voice activity: silence is not sent. The threshold follows the room's own noise; the frame before speech goes too,
  // so a first syllable is not clipped, and the gate stays open 400 ms so pauses between words are not chopped.
  function createGate() {
    let floor = .003, open = 0, previous = null;
    return function (frame) {
      let sum = 0;
      for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
      const level = Math.sqrt(sum / (frame.length || 1));
      floor = level < floor ? level : floor + (Math.min(level, .05) - floor) * .01;
      const loud = level > Math.max(.008, floor * 2.5);
      let send = [];
      if (loud) { send = open || !previous ? [frame] : [previous, frame]; open = 5; }
      else if (open) { open--; send = [frame]; }
      previous = send.length ? null : frame;
      return send;
    };
  }

  function loadSettings(storage) {
    let saved = null;
    try { saved = JSON.parse(storage.getItem(STORE) || 'null'); } catch (_) {}
    const players = Object.create(null);
    if (saved && saved.players && typeof saved.players === 'object') {
      for (const key of Object.keys(saved.players).slice(-40)) {
        const entry = saved.players[key];
        if (!entry) continue;
        const volume = Number(entry.volume);
        players[key] = { volume: Number.isFinite(volume) ? clamp(volume, 0, MAX_VOLUME) : 1, muted: !!entry.muted };
      }
    }
    return { speaker: !saved || saved.speaker !== false, players: players };
  }

  const ICONS = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    speaker: '<path d="M4 9.5v5h4l5 4v-13l-5 4H4Z"/><path d="M16 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11"/>',
    players: '<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
  };
  const SLASH = '<path class="voice-slash" d="M4 4l16 16"/>';
  const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + (name === 'players' ? '' : SLASH) + '</svg>';

  function create(options) {
    options = options || {};
    const doc = global.document;
    const notify = typeof options.notify === 'function' ? options.notify : function () {};
    const workletURL = options.workletURL || 'voice-worklet.js' + VERSION;
    let storage;
    try { storage = global.localStorage; } catch (_) {}
    storage = storage || { getItem: () => null, setItem: () => {} };
    const settings = loadSettings(storage);
    const players = new Map(); // peer id -> {name, key, mic, heard, next, tail, gain, meter, row}
    let room = null, unsubs = [], timers = [], ctx = null, bus = null;
    let mic = null, micWanted = false, micToken = 0, talkingUntil = 0, sent = 0, received = 0, rosterKey = '';

    const root = doc.createElement('div');
    root.id = 'voice';
    root.hidden = true;
    root.innerHTML = '<div class="voice-bar" role="group" aria-label="Voice chat">' +
      '<button type="button" class="voice-mic" aria-pressed="false">' + icon('mic') + '</button>' +
      '<button type="button" class="voice-speaker" aria-pressed="true">' + icon('speaker') + '</button>' +
      '<button type="button" class="voice-open" aria-expanded="false" aria-label="Voice volume for each player" title="Players’ volume">' + icon('players') + '</button></div>' +
      '<ul class="voice-talking" aria-live="polite"></ul>' +
      '<div class="voice-panel" role="dialog" aria-label="Voice volume" hidden><div class="voice-head"><h2>Voice</h2><button type="button" class="voice-close" aria-label="Close voice panel">×</button></div>' +
      '<ul class="voice-players"></ul><p class="voice-note">Volume and mute change only what you hear.</p></div>';
    doc.body.appendChild(root);
    const $ = selector => root.querySelector(selector);
    const micButton = $('.voice-mic'), speakerButton = $('.voice-speaker'), openButton = $('.voice-open');
    const panel = $('.voice-panel'), list = $('.voice-players'), talkingList = $('.voice-talking');

    function save() { try { storage.setItem(STORE, JSON.stringify(settings)); } catch (_) {} }
    // Held per player, so two who share a name are still set apart; saved by name for the next game.
    const choice = player => player.choice;
    const loudness = player => !settings.speaker || choice(player).muted ? 0 : choice(player).volume;

    function audio() {
      if (ctx) return ctx;
      const Context = global.AudioContext || global.webkitAudioContext;
      if (!Context) return null;
      try { ctx = new Context({ latencyHint: 'interactive' }); } catch (_) { return null; }
      // A limiter, so a partner turned up to 200% does not clip.
      bus = ctx.createDynamicsCompressor();
      bus.threshold.value = -8; bus.knee.value = 6; bus.ratio.value = 12; bus.attack.value = .003; bus.release.value = .2;
      bus.connect(ctx.destination);
      return ctx;
    }
    // Browsers (Safari above all) start audio only from a touch or a key press.
    function unlock() { if (room && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }

    function connectPlayer(player) {
      if (player.gain || !audio()) return;
      player.gain = ctx.createGain();
      player.gain.gain.value = loudness(player);
      player.meter = ctx.createAnalyser();
      player.meter.fftSize = 1024;
      player.gain.connect(player.meter);
      player.meter.connect(bus);
    }
    function disconnectPlayer(player) {
      if (player.gain) { player.gain.disconnect(); player.meter.disconnect(); }
      player.gain = player.meter = null;
    }
    function applyLoudness(player) { if (player.gain) player.gain.gain.value = loudness(player); }

    function onVoice(data, peer) {
      const player = players.get(peer);
      if (!player) return;
      const samples = decode(data);
      if (!samples) return;
      received++;
      player.mic = true;
      player.heard = Date.now();
      if (!loudness(player)) return;
      connectPlayer(player);
      if (!player.gain || ctx.state !== 'running') return;
      // Resampled here, carrying the last sample over, so frames join without a click.
      const ratio = RATE / ctx.sampleRate, length = Math.round(samples.length / ratio);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate), out = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const at = i * ratio - 1, j = Math.floor(at), a = j < 0 ? player.tail : samples[j];
        out[i] = a + (samples[Math.min(j + 1, samples.length - 1)] - a) * (at - j);
      }
      player.tail = samples[samples.length - 1];
      const now = ctx.currentTime;
      // Out of audio: wait 120 ms again to ride out jitter. More than 600 ms behind: skip, to catch up.
      if (player.next < now + .01) player.next = now + .12;
      else if (player.next > now + .6) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(player.gain);
      source.start(player.next);
      player.next += buffer.duration;
    }
    function onState(data, peer) {
      const player = players.get(peer);
      if (player && Array.isArray(data)) { player.mic = data[0] === 1; if (!player.mic) player.heard = 0; refresh(); }
    }
    function announce() { if (room) room.emit('vs', [mic ? 1 : 0]); }

    function stopMic() {
      micToken++;
      micWanted = false;
      talkingUntil = 0;
      if (mic) {
        mic.node.port.onmessage = null;
        mic.stream.getTracks().forEach(track => { track.onended = null; track.stop(); });
        [mic.source, mic.filter, mic.node, mic.sink].forEach(node => node.disconnect());
        mic = null;
      }
    }
    async function setMic(on) {
      if (!room) return false;
      if (!on) { stopMic(); announce(); refresh(); return false; }
      if (micWanted) return !!mic;
      const media = global.navigator.mediaDevices;
      if (!media || !media.getUserMedia || !audio() || !ctx.audioWorklet) {
        notify('This browser cannot use the microphone here. Voice needs a current browser over https.');
        return false;
      }
      micWanted = true;
      const token = ++micToken;
      ctx.resume().catch(() => {});
      refresh();
      let stream = null;
      try {
        stream = await media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
        if (!ctx.voiceModule) ctx.voiceModule = ctx.audioWorklet.addModule(workletURL).catch(error => { ctx.voiceModule = null; throw error; });
        await ctx.voiceModule;
        if (token !== micToken) { stream.getTracks().forEach(track => track.stop()); return !!mic; }
        const source = ctx.createMediaStreamSource(stream), filter = ctx.createBiquadFilter(), sink = ctx.createGain();
        filter.type = 'lowpass'; filter.frequency.value = 7000;
        sink.gain.value = 0; // the node must reach the output to run; the mic is never played back
        const node = new global.AudioWorkletNode(ctx, 'hollow-voice');
        source.connect(filter); filter.connect(node); node.connect(sink); sink.connect(ctx.destination);
        const gate = createGate(), state = { value: 0, index: 0 };
        node.port.onmessage = event => {
          const frames = gate(event.data);
          for (const frame of frames) if (room && room.emit('v', encode(frame, state))) sent++;
          if (frames.length) talkingUntil = Date.now() + 250;
        };
        stream.getAudioTracks()[0].onended = () => { setMic(false); notify('The microphone was disconnected.'); };
        mic = { stream: stream, source: source, filter: filter, node: node, sink: sink };
        announce();
        refresh();
        return true;
      } catch (error) {
        if (stream) stream.getTracks().forEach(track => track.stop());
        if (token !== micToken) return false;
        micWanted = false;
        refresh();
        notify(error && (error.name === 'NotAllowedError' || error.name === 'SecurityError')
          ? 'Microphone blocked. Allow it for this site in your browser settings, then tap the mic again.'
          : error && error.name === 'NotFoundError' ? 'No microphone found.' : 'The microphone could not start.');
        return false;
      }
    }
    function setSpeaker(on) {
      settings.speaker = !!on;
      save();
      players.forEach(applyLoudness);
      unlock();
      refresh();
    }
    function setChoice(peer, patch) {
      const player = players.get(peer);
      if (!player) return;
      const next = Object.assign({}, choice(player), patch);
      next.volume = clamp(Number(next.volume) || 0, 0, MAX_VOLUME);
      player.choice = next;
      delete settings.players[player.key]; // re-added last: the oldest choices are the ones forgotten
      settings.players[player.key] = next;
      save();
      applyLoudness(player);
      refresh();
    }

    // Rows are built when the people change and updated in place otherwise, so a slider being dragged stays put.
    function buildRows() {
      list.textContent = '';
      players.forEach((player, peer) => {
        const row = doc.createElement('li');
        row.innerHTML = '<div class="voice-who"><b></b><small></small></div><div class="voice-set">' +
          '<input type="range" min="0" max="200" step="5"><output></output><button type="button" class="voice-mute"></button></div>';
        row.querySelector('b').textContent = player.name;
        const slider = row.querySelector('input'), mute = row.querySelector('button');
        slider.setAttribute('aria-label', player.name + ' voice volume');
        slider.value = Math.round(choice(player).volume * 100);
        slider.addEventListener('input', () => setChoice(peer, { volume: slider.value / 100, muted: false }));
        mute.addEventListener('click', () => setChoice(peer, { muted: !choice(player).muted }));
        player.row = row;
        list.appendChild(row);
      });
      if (!players.size) {
        const empty = doc.createElement('li');
        empty.className = 'voice-empty';
        empty.textContent = 'No one else is here yet.';
        list.appendChild(empty);
      }
    }
    function refresh() {
      const now = Date.now(), talking = [];
      const micOn = !!mic, micState = micOn ? 'Mic on' : micWanted ? 'Mic starting' : 'Mic off';
      micButton.setAttribute('aria-pressed', String(micOn));
      micButton.setAttribute('aria-label', micState + ': tap to ' + (micOn ? 'mute yourself' : 'talk'));
      micButton.title = micState + ' (T)';
      micButton.classList.toggle('talking', micOn && now < talkingUntil);
      speakerButton.setAttribute('aria-pressed', String(settings.speaker));
      speakerButton.setAttribute('aria-label', settings.speaker ? 'Voices on: tap to silence everyone' : 'Voices off: tap to hear your partners');
      speakerButton.title = (settings.speaker ? 'Voices on' : 'Voices off') + ' (Y)';
      players.forEach(player => {
        const speaking = now - player.heard < 350, set = choice(player);
        if (speaking) talking.push(player.name + (settings.speaker && !set.muted && set.volume > 0 ? '' : ' (muted)'));
        if (!player.row) return;
        player.row.classList.toggle('speaking', speaking);
        player.row.classList.toggle('muted', set.muted);
        const status = speaking ? 'talking' : player.mic ? 'mic on' : 'mic off';
        const small = player.row.querySelector('small'), mute = player.row.querySelector('button'), output = player.row.querySelector('output');
        if (small.textContent !== status) small.textContent = status;
        const label = set.muted ? 'Unmute' : 'Mute';
        if (mute.textContent !== label) { mute.textContent = label; mute.setAttribute('aria-label', label + ' ' + player.name); }
        mute.setAttribute('aria-pressed', String(set.muted));
        const percent = Math.round(set.volume * 100) + '%';
        if (output.textContent !== percent) output.textContent = percent;
      });
      const text = talking.join('\n');
      if (talkingList.dataset.names !== text) {
        talkingList.dataset.names = text;
        talkingList.textContent = '';
        for (const name of talking) {
          const item = doc.createElement('li');
          item.innerHTML = icon('speaker');
          item.appendChild(doc.createTextNode(name));
          talkingList.appendChild(item);
        }
      }
    }

    function roster(others) {
      if (!room) return;
      const key = others.map(o => o.peer + '=' + o.name).join('\n');
      if (key === rosterKey) return;
      rosterKey = key;
      const ids = new Set(others.map(o => o.peer));
      players.forEach((player, peer) => { if (!ids.has(peer)) { disconnectPlayer(player); players.delete(peer); } });
      for (const other of others) {
        let player = players.get(other.peer);
        if (!player) { player = { mic: false, heard: 0, next: 0, tail: 0, gain: null, meter: null, row: null }; players.set(other.peer, player); }
        player.name = other.name;
        const saved = '#' + other.name.toLowerCase();
        if (player.key !== saved) { player.key = saved; player.choice = Object.assign({ volume: 1, muted: false }, settings.players[saved]); }
        applyLoudness(player);
      }
      buildRows();
      announce();
      refresh();
    }
    function openPanel(open) {
      panel.hidden = !open;
      openButton.setAttribute('aria-expanded', String(open));
    }
    function detach() {
      if (!room) return;
      stopMic();
      announce();
      room = null;
      unsubs.forEach(off => { try { off(); } catch (_) {} });
      timers.forEach(clearInterval);
      unsubs = []; timers = []; rosterKey = '';
      players.forEach(disconnectPlayer);
      players.clear();
      openPanel(false);
      root.hidden = true;
      if (ctx) ctx.suspend().catch(() => {});
    }
    function attach(joined) {
      detach();
      room = joined;
      audio();
      unsubs.push(room.on('v', onVoice), room.on('vs', onState));
      // A lost connection closes the mic: nobody should believe they are still being heard.
      if (room.onConnection) unsubs.push(room.onConnection(connected => { if (!connected && micWanted) setMic(false); }));
      timers.push(setInterval(refresh, 150), setInterval(announce, 2000));
      buildRows();
      root.hidden = false;
      unlock();
      refresh();
    }

    // A tap leaves a button focused, and the game ignores keys while a button has focus: give focus back.
    root.addEventListener('click', event => {
      const button = event.target.closest && event.target.closest('button');
      if (button && event.detail > 0) button.blur();
    });
    // A second finger (the first is on the joystick) makes no click: touches act as the finger lifts.
    function press(button, action) {
      let touched = -Infinity;
      button.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') { touched = event.timeStamp; action(); } });
      button.addEventListener('click', event => { if (!(event.timeStamp - touched < 700)) action(); });
    }
    press(micButton, () => setMic(!micWanted));
    press(speakerButton, () => setSpeaker(!settings.speaker));
    press(openButton, () => openPanel(panel.hidden));
    press($('.voice-close'), () => openPanel(false));
    doc.addEventListener('pointerdown', event => { if (!panel.hidden && !root.contains(event.target)) openPanel(false); }, true);
    doc.addEventListener('pointerlockchange', () => { if (doc.pointerLockElement) openPanel(false); });
    for (const type of ['pointerdown', 'touchend', 'keydown']) doc.addEventListener(type, unlock, true);

    // The loudest sample now leaving a partner's volume control (tests read it).
    function level(player) {
      if (!player.meter) return 0;
      const data = new Float32Array(player.meter.fftSize);
      player.meter.getFloatTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
      return peak;
    }
    return {
      attach: attach,
      detach: detach,
      roster: roster,
      toggleMic: () => setMic(!micWanted),
      toggleSpeaker: () => { if (!room) return; setSpeaker(!settings.speaker); notify(settings.speaker ? 'Voices on.' : 'Voices off.'); },
      snapshot: () => ({
        active: !!room, mic: !!mic, speaker: settings.speaker, sent: sent, received: received, audio: ctx ? ctx.state : 'none',
        players: [...players].map(([peer, player]) => ({ peer: peer, name: player.name, volume: choice(player).volume,
          muted: choice(player).muted, mic: player.mic, speaking: Date.now() - player.heard < 350, level: level(player) }))
      })
    };
  }

  const api = { RATE: RATE, FRAME: FRAME, encode: encode, decode: decode, createGate: createGate, loadSettings: loadSettings, create: create };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else global.HollowVoice = api;
})(typeof window === 'object' ? window : globalThis);
