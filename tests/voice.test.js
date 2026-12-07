const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const voice = require('../public/voice.js');

const tone = (amplitude, from = 0, length = voice.FRAME) =>
  Float32Array.from({ length }, (_, i) => amplitude * Math.sin(2 * Math.PI * 440 * (i + from) / voice.RATE));

test('speech survives the codec, frame after frame, and each frame decodes on its own', () => {
  const state = { value: 0, index: 0 };
  for (let n = 0; n < 5; n++) {
    const input = tone(.5, n * voice.FRAME);
    const output = voice.decode(voice.encode(input, state));
    assert.equal(output.length, voice.FRAME);
    let signal = 0, noise = 0;
    for (let i = 0; i < input.length; i++) { signal += input[i] ** 2; noise += (input[i] - output[i]) ** 2; }
    // The first frame starts with the coder's step still small; from then on it tracks closely.
    if (n) assert.ok(10 * Math.log10(signal / noise) > 20, 'signal to noise above 20 dB');
  }
});

test('a frame fits the server’s limit for a passing event', () => {
  const data = voice.encode(tone(1), { value: 0, index: 0 });
  assert.ok(JSON.stringify({ t: 'emit', room: 'hollow-abcd', e: 'v', d: data }).length < 1000);
});

test('anything that is not a frame is refused', () => {
  for (const bad of [null, 7, {}, [], '', 'abc', '!!!!!!!!!!!!', 'A'.repeat(4000), Buffer.from([0, 0, 200, 0, 1, 2, 3, 4]).toString('base64')]) {
    assert.equal(voice.decode(bad), null);
  }
});

test('silence is not sent; speech goes with the frame before it and a short tail', () => {
  const gate = voice.createGate();
  const quiet = tone(.001), loud = tone(.3);
  for (let i = 0; i < 20; i++) assert.equal(gate(quiet).length, 0);
  assert.deepEqual(gate(loud), [quiet, loud]);
  assert.deepEqual(gate(loud), [loud]);
  let tail = 0;
  for (let i = 0; i < 20; i++) tail += gate(quiet).length;
  assert.equal(tail, 5);
});

test('saved volumes are kept within 0–200% and bad storage falls back to the defaults', () => {
  const store = value => ({ getItem: () => value });
  const saved = voice.loadSettings(store(JSON.stringify({ speaker: false, players: { '#a': { volume: 9, muted: 1 }, '#b': { volume: 'x' } } })));
  assert.equal(saved.speaker, false);
  assert.deepEqual({ ...saved.players['#a'] }, { volume: 2, muted: true });
  assert.deepEqual({ ...saved.players['#b'] }, { volume: 1, muted: false });
  for (const bad of [null, 'not json', '5']) assert.equal(voice.loadSettings(store(bad)).speaker, true);
});

test('the worklet turns the device’s rate into 80 ms frames at 16 kHz without gaps between blocks', () => {
  for (const sampleRate of [48000, 44100, 16000]) {
    const frames = [];
    let Capture;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/voice-worklet.js'), 'utf8'), {
      sampleRate,
      AudioWorkletProcessor: class { constructor() { this.port = { postMessage: frame => frames.push(frame) }; } },
      registerProcessor: (name, processor) => { Capture = processor; }
    });
    const capture = new Capture();
    let at = 0;
    for (let block = 0; block < Math.ceil(sampleRate / 128); block++) {
      const input = Float32Array.from({ length: 128 }, () => Math.sin(2 * Math.PI * 200 * at++ / sampleRate));
      assert.equal(capture.process([[input]]), true);
    }
    assert.ok(frames.length >= 12 && frames.length <= 13, `${frames.length} frames in a second at ${sampleRate} Hz`);
    const all = frames.flatMap(frame => Array.from(frame));
    // A 200 Hz tone moves at most 0.079 per 16 kHz sample: a bigger jump would be a seam.
    for (let i = 1; i < all.length; i++) assert.ok(Math.abs(all[i] - all[i - 1]) < .09, `smooth at sample ${i}`);
    assert.equal(capture.process([[]]), true);
  }
});

// The controller with a stand-in page, audio engine and room: two players, no browser.
function fakeElement() {
  const found = new Map(), element = {
    handlers: {}, dataset: {}, hidden: false, textContent: '', value: '',
    classList: { toggle() {} }, setAttribute() {}, appendChild() {}, contains: () => false, blur() {},
    addEventListener(type, handler) { element.handlers[type] = handler; },
    querySelector(selector) { if (!found.has(selector)) found.set(selector, fakeElement()); return found.get(selector); },
    fire(type, event) { element.handlers[type]({ timeStamp: 0, detail: 0, pointerType: 'mouse', ...event }); }
  };
  return element;
}
function fakePlayer(rooms, id) {
  const gains = [], played = [], tracks = [], timers = [], elements = [];
  const node = () => ({ connect() {}, disconnect() {}, gain: { value: 1 }, frequency: {}, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, port: {},
    getFloatTimeDomainData() {} });
  let capture;
  const window = {
    Float32Array, Date, atob, btoa, URL,
    setInterval: handler => timers.push(handler), clearInterval() {},
    localStorage: { items: {}, getItem(key) { return this.items[key] || null; }, setItem(key, value) { this.items[key] = value; } },
    document: { createElement() { const element = fakeElement(); elements.push(element); return element; }, createTextNode: String, body: fakeElement(), addEventListener() {} },
    navigator: { mediaDevices: { async getUserMedia() { const track = { stopped: false, stop() { this.stopped = true; } }; tracks.push(track); return { getTracks: () => [track], getAudioTracks: () => [track] }; } } },
    AudioWorkletNode: class { constructor() { capture = node(); return capture; } },
    AudioContext: class {
      constructor() { this.state = 'running'; this.sampleRate = 48000; this.currentTime = 0; this.destination = {}; this.audioWorklet = { async addModule() {} }; }
      createGain() { const gain = node(); gains.push(gain); return gain; }
      createAnalyser() { return node(); }
      createDynamicsCompressor() { return node(); }
      createBiquadFilter() { return node(); }
      createMediaStreamSource() { return node(); }
      createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data, duration: length / 48000 }; }
      createBufferSource() { const source = node(); source.start = () => played.push(source.buffer); return source; }
      async resume() {} async suspend() {}
    }
  };
  window.window = window;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/voice.js'), 'utf8'), window);
  const handlers = {};
  rooms.set(id, handlers);
  const room = {
    on(event, handler) { handlers[event] = handler; return () => { delete handlers[event]; }; },
    emit(event, data) { for (const [other, theirs] of rooms) if (other !== id && theirs[event]) theirs[event](JSON.parse(JSON.stringify(data)), id); return true; }
  };
  const control = window.HollowVoice.create({ notify() {} });
  const root = elements[0];
  return {
    control, room, played, tracks, root, storage: window.localStorage,
    button: selector => root.querySelector(selector),
    speak: () => capture.port.onmessage({ data: tone(.3) }),
    // The partner's volume node: the only gain a player who never opened the mic has made.
    volume: () => gains[0]
  };
}

test('one player talks and the other hears, at the volume the listener chose', async () => {
  const rooms = new Map(), talker = fakePlayer(rooms, 'a'), listener = fakePlayer(rooms, 'b');
  talker.control.attach(talker.room);
  listener.control.attach(listener.room);
  talker.control.roster([{ peer: 'b', name: 'Bravo' }]);
  listener.control.roster([{ peer: 'a', name: 'Alpha' }]);
  assert.equal(talker.control.snapshot().mic, false, 'the mic is off until asked for');
  assert.equal(await talker.control.toggleMic(), true);
  talker.speak();
  assert.equal(listener.played.length, 1);
  assert.ok(Math.max(...listener.played[0].getChannelData(0)) > .25, 'the tone arrives at its own level');
  assert.equal(listener.control.snapshot().players[0].mic, true);
  assert.equal(listener.volume().gain.value, 1);

  // Mute and speaker off: nothing is queued, and only on this side.
  listener.control.toggleSpeaker();
  assert.equal(listener.volume().gain.value, 0);
  talker.speak();
  assert.equal(listener.played.length, 1);
  listener.control.toggleSpeaker();
  assert.equal(listener.volume().gain.value, 1);
  assert.equal(talker.control.snapshot().players[0].volume, 1);

  // A phone tap acts once, as the finger lifts, and the click that may follow is ignored.
  const speaker = listener.button('.voice-speaker');
  speaker.fire('pointerup', { pointerType: 'touch', timeStamp: 1000 });
  speaker.fire('click', { timeStamp: 1010 });
  assert.equal(listener.control.snapshot().speaker, false);
  speaker.fire('click', { timeStamp: 5000 });
  assert.equal(listener.control.snapshot().speaker, true);

  // Mic off releases the microphone and is announced; leaving closes everything.
  await talker.control.toggleMic();
  assert.equal(talker.tracks[0].stopped, true);
  assert.equal(listener.control.snapshot().players[0].mic, false);
  await talker.control.toggleMic();
  talker.control.detach();
  assert.equal(talker.tracks[1].stopped, true);
  assert.equal(talker.control.snapshot().active, false);
  assert.equal(listener.control.snapshot().players[0].mic, false);
});

test('each player’s volume and mute are applied, saved by name and restored', () => {
  const rooms = new Map(), listener = fakePlayer(rooms, 'b'), talker = fakePlayer(rooms, 'a');
  const rows = [];
  listener.control.attach(listener.room);
  talker.control.attach(talker.room);
  const created = listener.root.querySelector('.voice-players');
  created.appendChild = row => rows.push(row);
  listener.control.roster([{ peer: 'a', name: 'Alpha' }]);
  const slider = rows[0].querySelector('input'), mute = rows[0].querySelector('button');
  talker.room.emit('v', voice.encode(tone(.3), { value: 0, index: 0 }));
  slider.value = '25';
  slider.fire('input');
  assert.equal(listener.volume().gain.value, .25);
  mute.fire('click');
  assert.equal(listener.volume().gain.value, 0);
  mute.fire('click');
  assert.equal(listener.volume().gain.value, .25);
  assert.equal(JSON.parse(listener.storage.items['hollow.voice']).players['#alpha'].volume, .25);
  // The same player back with a new peer id keeps the choice.
  listener.control.roster([]);
  listener.control.roster([{ peer: 'z', name: 'Alpha' }]);
  assert.equal(listener.control.snapshot().players[0].volume, .25);
});

test('voice from someone who is not in the game is ignored', () => {
  const rooms = new Map(), listener = fakePlayer(rooms, 'b'), stranger = fakePlayer(rooms, 'x');
  listener.control.attach(listener.room);
  stranger.control.attach(stranger.room);
  stranger.room.emit('v', voice.encode(tone(.3), { value: 0, index: 0 }));
  assert.equal(listener.played.length, 0);
});

for (const count of [2, 3, 4]) {
  test(`${count} players all talking at once: everyone hears everyone else, each at their own volume`, async () => {
    const rooms = new Map(), ids = ['a', 'b', 'c', 'd'].slice(0, count);
    const players = ids.map(id => fakePlayer(rooms, id));
    for (const [i, player] of players.entries()) {
      player.rows = [];
      player.control.attach(player.room);
      player.root.querySelector('.voice-players').appendChild = row => player.rows.push(row);
      player.control.roster(ids.filter(id => id !== ids[i]).map(peer => ({ peer, name: 'Player ' + peer })));
    }
    for (const player of players) assert.equal(await player.control.toggleMic(), true);
    for (const player of players) player.speak();
    for (const player of players) {
      assert.equal(player.played.length, count - 1);
      const others = player.control.snapshot().players;
      assert.equal(others.length, count - 1);
      assert.ok(others.every(other => other.mic && other.speaking));
    }
    // One listener turns one partner down: only that row, only on that side.
    const slider = players[0].rows[0].querySelector('input');
    slider.value = '40';
    slider.fire('input');
    assert.deepEqual(Array.from(players[0].control.snapshot().players, p => p.volume), [.4, 1, 1].slice(0, count - 1));
    for (const other of players.slice(1)) assert.ok(other.control.snapshot().players.every(p => p.volume === 1));
  });
}

test('two partners who picked the same name are still set separately', () => {
  const rooms = new Map(), listener = fakePlayer(rooms, 'a'), rows = [];
  listener.control.attach(listener.room);
  listener.root.querySelector('.voice-players').appendChild = row => rows.push(row);
  listener.control.roster([{ peer: 'b', name: 'Sam' }, { peer: 'c', name: 'Sam' }]);
  const slider = rows[0].querySelector('input');
  slider.value = '20';
  slider.fire('input');
  rows[1].querySelector('button').fire('click');
  const [first, second] = listener.control.snapshot().players;
  assert.deepEqual([first.volume, first.muted], [.2, false]);
  assert.deepEqual([second.volume, second.muted], [1, true]);
});
