// The plain on its own, without the game: for looking at blocks, parts and light while they are being made, and for
// measuring. Served by view.mjs. window.VIEW = { ready, go(shot), frames(n), stats(), ... }.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { create } from '/landscape.mjs';

const Q = new URLSearchParams(location.search), quality = Q.get('q') || 'high', gl = Q.has('gl');
const P = await (async () => {                       // the pure files, in the game's order
  const list = (await (await fetch('/__viewer/list')).json());
  for (const f of list) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/plain/' + f; s.onload = ok; s.onerror = () => no(new Error(f)); document.head.append(s); });
  return window.HollowPlain;
})();
const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: gl, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement);
await renderer.init();
renderer.highPrecision = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = +(Q.get('exposure') || 1.12);
renderer.shadowMap.enabled = quality !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(+(Q.get('fov') || 72), innerWidth / innerHeight, .1, 2600);
scene.fog = new THREE.FogExp2(0x6f6a58, .0042); scene.background = scene.fog.color;
const land = create({ THREE, TSL, renderer, quality });
const VIEW = window.VIEW = { THREE, TSL, scene, camera, renderer, land, P, quality, errors: [], night: 0 };

if (Q.get('parts')) {
  /* ---------- a sheet of parts: ?parts=tomb_a,tomb_b  (&lod=0..2, &kit=1 for the packed kit's textures) ---------- */
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { TILES } = await (await fetch('/__viewer/tiles')).json();
  scene.fog = null; scene.background = new THREE.Color(0x777c80);
  const hemi = new THREE.HemisphereLight(0xb8c4d0, 0x5a5146, 1.6), sun = new THREE.DirectionalLight(0xffe2b8, 4.2); scene.add(hemi, sun, sun.target);
  const names = Q.get('parts').split(','), lod = +(Q.get('lod') || 0), cache = new Map();
  const material = async name => {
    if (cache.has(name)) return cache.get(name);
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), t = await Promise.all(['c', 'n'].map(f => new Promise(ok => new THREE.TextureLoader().load(`/textures/plain/${name}/${f}-${TILES[name] ? 1024 : 512}.webp`, ok, undefined, () => ok(null)))));
    const tint = TSL.attribute('color', 'vec4');
    if (t[0]) { for (const x of t) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; x.flipY = true; } t[0].colorSpace = THREE.SRGBColorSpace;
      const c = TSL.texture(t[0], TSL.uv()), d = TSL.texture(t[1], TSL.uv()), x = d.r.mul(2).sub(1), y = d.g.mul(2).sub(1), z = TSL.sqrt(TSL.max(.02, TSL.float(1).sub(x.mul(x)).sub(y.mul(y))));
      m.colorNode = c.rgb.mul(tint.rgb).mul(2); m.roughnessNode = d.b.mul(.75).add(.25); m.normalNode = TSL.normalMap(TSL.vec3(d.r, d.g, z.mul(.5).add(.5)), TSL.float(1)); m.emissiveNode = c.rgb.mul(tint.rgb).mul(tint.a).mul(8);
    } else { m.colorNode = tint.rgb.mul(2).mul(TSL.vec3(.4, .4, .4)); console.warn('no texture for', name); }
    if (Q.has('clay')) { m.colorNode = tint.rgb.mul(2).mul(TSL.vec3(.42, .4, .38)); m.normalNode = null; m.emissiveNode = TSL.vec3(1, .3, .1).mul(tint.a); }
    cache.set(name, m); return m;
  };
  const holder = new THREE.Group(); scene.add(holder); let x = 0, tall = 0, deep = 0;
  for (const n of names) {
    const g = await new GLTFLoader().loadAsync(`/__viewer/part/${n}.glb`).catch(e => { console.error('no part', n, e.message); return null; }); if (!g) continue;
    const nodes = []; g.scene.traverse(o => { const m = /@(\d)$/.exec(o.userData.name || o.name); if (m) nodes[+m[1]] = o; }); const node = nodes[Math.min(lod, nodes.length - 1)];
    const jobs = []; node.traverse(o => { if (o.isMesh) jobs.push(material(o.material.name).then(m => { const a = o.geometry.attributes.color; if (a && a.itemSize === 4) o.geometry.setAttribute('color', a); o.material = m; o.castShadow = o.receiveShadow = true; })); }); await Promise.all(jobs);
    const b = new THREE.Box3().setFromObject(node), s = b.getSize(new THREE.Vector3()); node.position.x = x - b.min.x; node.position.z = -(b.min.z + b.max.z) / 2; holder.add(node); x += s.x + Math.max(.25, s.x * .12); tall = Math.max(tall, b.max.y); deep = Math.max(deep, s.z);
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: 0x57544c, roughness: 1 })); floor.receiveShadow = true; scene.add(floor);
  const man = new THREE.Mesh(new THREE.CapsuleGeometry(.24, 1.3, 4, 10).translate(0, .89, 0), new THREE.MeshStandardNodeMaterial({ color: 0xb03020 })); man.castShadow = true; man.position.set(-.8, 0, 0); if (!Q.has('noman')) scene.add(man);
  const wide = x + 1.2, span = Math.max(wide, tall * camera.aspect); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: .1, far: span * 8 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03;
  VIEW.go = s => {
    const yaw = (s.yaw ?? 25) * Math.PI / 180, pitch = (s.pitch ?? 14) * Math.PI / 180, d = Math.max(wide / camera.aspect, tall) / 2 / Math.tan(camera.fov * Math.PI / 360) * (s.zoom || 1.12) + deep / 2, c = new THREE.Vector3((x - 1.2) / 2 + (s.dx || 0), s.at ?? tall * .47, 0);
    camera.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d); camera.near = d / 60; camera.far = d * 30; camera.updateProjectionMatrix(); camera.lookAt(c);
    sun.position.set(c.x + Math.sin(yaw - 1) * span * 2, span * 1.7, Math.cos(yaw - 1) * span * 2); sun.target.position.copy(c); sun.target.updateMatrixWorld();
  };
  VIEW.tick = () => {}; VIEW.stats = () => ({ names: names.length, tall: +tall.toFixed(2) });
} else {
  /* ---------- the world ---------- */
  const world = VIEW.world = P.world(+(Q.get('seed') || 7));
  const plain = VIEW.plain = P.stream({ THREE, TSL, renderer, scene, land, quality }); scene.add(plain.group);
  const jobs = [plain.load()];
  const env = { THREE, TSL, renderer, scene, camera, land, quality, plain };
  // The lights are the game's (it owns one sun and one sky light); sky.js says how they stand at any hour: recipe(night).
  const hemi = new THREE.HemisphereLight(0xb8b49c, 0x4a4334, 1.7), sun = new THREE.DirectionalLight(0xffd9a0, 4), dir = new THREE.Vector3(.62, .5, .6).normalize(); scene.add(hemi, sun, sun.target);
  sun.castShadow = quality !== 'low'; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; const shadow = land.sunShadow(sun); shadow.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 62 : 46, 40);
  if (P.sky) { VIEW.sky = P.sky(env); jobs.push(VIEW.sky.load?.()); }
  VIEW.light = () => { const r = VIEW.sky?.recipe?.(VIEW.night); if (r) { hemi.color.setRGB(...r.hemi.sky); hemi.groundColor.setRGB(...r.hemi.ground); hemi.intensity = r.hemi.intensity; sun.color.setRGB(...r.sun.color); sun.intensity = r.sun.intensity; dir.set(...r.sun.dir).normalize(); scene.fog.color.setRGB(...r.fog.color); scene.fog.density = r.fog.density; renderer.toneMappingExposure = r.exposure; } shadow.follow(camera.position.x, 0, camera.position.z, dir); };
  if (P.ground) { VIEW.ground = P.ground(env); jobs.push(VIEW.ground.load?.()); }
  else {
    const size = plain.masks.size, w = TSL.positionWorld.xz.div(size), a = TSL.texture(plain.masks.a, w), b = TSL.texture(plain.masks.b, w), m = new THREE.MeshStandardNodeMaterial({ roughness: 1 });
    m.colorNode = TSL.mix(TSL.mix(TSL.mix(TSL.mix(TSL.vec3(.1, .11, .05), TSL.vec3(.2, .17, .08), b.r), TSL.vec3(.09, .065, .045), a.r.max(a.a)), TSL.vec3(.03, .028, .026), a.g), TSL.vec3(.055, .055, .055), a.b);
    // (rings that widen with distance: one huge triangle under the eye loses its precision when it is clipped)
    const ring = new THREE.RingGeometry(0, 1, 48, 40).rotateX(-Math.PI / 2), rp = ring.attributes.position; for (let i = 0; i < rp.count; i++) { const r = Math.hypot(rp.getX(i), rp.getZ(i)), k = r ? (Math.exp(r * 7.6) - 1) * 1.5 / r : 0; rp.setXYZ(i, rp.getX(i) * k, 0, rp.getZ(i) * k); }
    const g = new THREE.Mesh(ring, m); g.frustumCulled = false; g.receiveShadow = true; scene.add(g); VIEW.flat = g;
  }
  if (P.life) { VIEW.life = P.life(env); jobs.push(VIEW.life.load?.()); }
  await Promise.all(jobs);
  plain.use(world); VIEW.life?.use?.(world); VIEW.ground?.use?.(world); VIEW.sky?.use?.(world);
  const f = new THREE.Vector3();
  VIEW.go = s => { camera.position.set(s.x, s.y ?? 1.68, s.z); camera.rotation.set(s.pitch || 0, s.yaw || 0, 0, 'YXZ'); camera.fov = s.fov || 72; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); if (s.night !== undefined) VIEW.night = s.night; };
  VIEW.tick = dt => {
    camera.getWorldDirection(f); plain.night.value = VIEW.night;
    plain.update(camera.position, f, dt); VIEW.ground?.update?.(camera.position, dt, VIEW.night); VIEW.sky?.update?.(camera.position, dt, VIEW.night);
    VIEW.life?.update?.(camera.position, dt, VIEW.night); VIEW.light();
    if (VIEW.flat) VIEW.flat.position.set(camera.position.x, 0, camera.position.z);
  };
  VIEW.stats = () => ({ ...plain.stats });
}
// Nothing renders on its own: view.mjs asks for frames, so a slow machine never wastes any.
VIEW.frames = async (n = 1, dt = 1 / 60) => { const js = []; for (let i = 0; i < n; i++) { const t = performance.now(); VIEW.tick(dt); const m = performance.now(); renderer.render(scene, camera); await renderer.backend.device?.queue.onSubmittedWorkDone(); js.push([+(m - t).toFixed(2), +(performance.now() - m).toFixed(1)]); } const r = renderer.info.render; return { js, draws: r.drawCalls, triangles: r.triangles, ...VIEW.stats() }; };
VIEW.fps = Q.has('live'); if (VIEW.fps) renderer.setAnimationLoop(() => { VIEW.tick(1 / 60); renderer.render(scene, camera); });
VIEW.ready = true;
