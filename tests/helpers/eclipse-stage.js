// The Eclipse played in node, without a picture: create(env) on a stand-in for the renderer. No landscape kit and no
// bestiary, so bodies are empty groups; the story, the director and every creature's mind are the game's own.
//   const it = await stage({ seed, tier, low, players });   it.level: what create() returns
//   it.step(dt, targets, more)   one frame; targets: [{ x, y, z, yaw }], the first is the local survivor
//   it.said, it.heard, it.hurts  banners, voices { t, kind, cue, x, y, z, type } and blows { e, damage } so far; it.t: seconds played
'use strict';
require('../../public/plain/sky.js');
const D = require('../../public/difficulty.js');
let THREE = null, NodeMaterial = null;

// Whatever is asked of a shader, the answer is another shader.
const node = new Proxy(function () {}, { get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === 'value' ? undefined : node, set: () => true, apply: () => node });
const TSL = new Proxy({}, { get: (_, key) => key === 'uniform' ? value => new Proxy({ value }, { get: (o, k) => k in o ? o[k] : node }) : node });
const pen = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
async function three() {
  if (THREE) return;
  THREE = await import('three'); NodeMaterial = class extends THREE.MeshBasicMaterial { constructor(o = {}) { super(); Object.assign(this, o); } };
}

async function stage({ seed = 1, tier = null, low = false, players = 1, E = require('../../public/eclipse.js') } = {}) {
  await three();
  const it = { said: [], heard: [], hurts: [], t: 0, local: { x: 0, y: 0, z: 0, yaw: 0 }, tier };
  const lamp = () => ({ color: new THREE.Color(), groundColor: new THREE.Color(), position: new THREE.Vector3(), target: new THREE.Object3D(), userData: {}, shadow: {}, visible: true });
  const env = {
    THREE: Object.assign({}, THREE, { MeshBasicNodeMaterial: NodeMaterial, MeshStandardNodeMaterial: NodeMaterial }), TSL, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), sky: { visible: true },
    renderer: { toneMappingExposure: 1 }, lights: { hemi: lamp(), sun: lamp() }, lin: c => new THREE.Color(c), untone: c => new THREE.Color(c), physical: l => l, setLight() {}, label: () => new THREE.Object3D(),
    quality: () => low ? 'low' : 'high', tier: () => it.tier || D.PLAIN, audio: () => null, local: () => it.local, msg() {}, shake() {}, flash() {}, debris() {}, blood() {}, onKit() {}, onKill() {},
    voice: (kind, cue, x, y, z, volume, type) => { it.heard.push({ t: it.t, kind, cue, x, y, z, type }); }, banner: (title, options) => { it.said.push({ title, ...options }); }, hurt: (e, damage) => { it.hurts.push({ e, damage }); }
  };
  env.scene.fog = { color: new THREE.Color(), density: 0 };
  // (only while it is made: the world's rules ask whether there is a document)
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  try { it.level = E.create(env); } finally { delete globalThis.document; }
  it.level.build(seed); await it.level.load(); it.level.show();
  it.step = (dt, targets, more = {}) => {
    it.local = targets[0] || it.local;
    it.t += dt; it.level.update(dt, { viewer: it.local, targets, local: targets[0] || null, authoritative: true, players, pace: it.tier ? it.tier.speed : 1, tier: it.tier || undefined, ...more });
  };
  it.alive = () => [...it.level.enemies()].filter(e => !e.dead);
  return it;
}
module.exports = { stage };
