// The Hollow: a pale mote over whatever is worth walking to in the country of The Hollow Heart (ammunition, medicine, a laser
// charge: the blocks' loot, docs/REALMS.md), so that it is found in the dusk down there. One draw, no light, nothing made in play.
//   P.glint(env) -> { group, use(world), update(eye, dt), collected(x, z), loot (those that still shine, for the map), stats, free() }
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const MOST = 16, FAR = 90, COLOR = { ammo: [1, .78, .36], med: [.42, 1, .66], cells: [1, .42, .3] };

  P.glint = function glint({ THREE, TSL }) {
    const { vec2, vec3, vec4, float, uv, length, attribute, positionGeometry, time, sin, smoothstep, cameraViewMatrix, varying } = TSL;
    const group = new THREE.Group(), g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3), tint = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
    g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.setIndex(quad.index); g.setAttribute('aAt', at); g.setAttribute('aTint', tint); g.instanceCount = 1; at.setUsage(THREE.DynamicDrawUsage); tint.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }), a = attribute('aAt', 'vec3'), own = a.x.mul(1.7).add(a.z.mul(2.3));
    // A mote as wide as a hand hangs over it, breathes and drifts; a faint shaft stands under it. Turned about the upright only.
    const eye = cameraViewMatrix.mul(vec4(a.x, a.y.add(.95), a.z, 1)).xyz, far = varying(length(eye), 'vFar');
    m.setupPositionView = () => eye.add(vec3(positionGeometry.x.mul(.9), positionGeometry.y.mul(1.9), 0)); m.name = 'abyss-glint';
    const q = uv().sub(.5).mul(vec2(.9, 1.9)), up = q.y.sub(sin(time.mul(1.1).add(own)).mul(.1)).sub(.1), d = length(vec2(q.x, up)), beat = sin(time.mul(2.3).add(own)).mul(.25).add(.75);
    const mote = smoothstep(.055, .012, d).add(smoothstep(.34, 0, d).pow(2.2).mul(.34)), shaft = smoothstep(.09, 0, q.x.abs()).mul(smoothstep(-.95, -.4, q.y)).mul(smoothstep(.2, -.3, q.y)).mul(.16);
    m.colorNode = vec4(attribute('aTint', 'vec3').mul(mote.mul(beat).add(shaft)).mul(float(1).sub(smoothstep(FAR * .55, FAR, far))).mul(1.5), 1);
    const mesh = new THREE.Mesh(g, m); mesh.name = 'abyss-glint'; mesh.frustumCulled = false; mesh.renderOrder = 6; group.add(mesh); group.name = 'glint';
    const loot = [], gone = new Set(), key = v => Math.round(v.x * 2) + ' ' + Math.round(v.z * 2); let world = null, due = 0;
    function look(x, z) {
      loot.length = 0; for (const v of world.spots('loot', x, z, FAR)) if ((v.x - x) ** 2 + (v.z - z) ** 2 < FAR * FAR && !gone.has(key(v))) loot.push(v);
      if (loot.length > MOST) { loot.sort((p, q) => (p.x - x) ** 2 + (p.z - z) ** 2 - (q.x - x) ** 2 - (q.z - z) ** 2); loot.length = MOST; }
      loot.forEach((v, i) => { at.setXYZ(i, v.x, 0, v.z); tint.setXYZ(i, ...(COLOR[v.kind] || COLOR.ammo)); }); at.needsUpdate = tint.needsUpdate = true; g.instanceCount = loot.length; mesh.visible = loot.length > 0;
    }
    return {
      group, loot, stats: { draws: 1 },
      use(w) { world = w; gone.clear(); due = 0; },
      update(eye, dt) { if (world && (due -= dt) <= 0) { due = .5; look(eye.x, eye.z); } },
      collected(x, z) { gone.add(key({ x, z })); due = 0; },
      free() { quad.dispose(); g.dispose(); m.dispose(); }
    };
  };
  return P;
});
