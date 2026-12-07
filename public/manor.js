/* The Hollow: the dark manor and the night skyline. All painted and built here, no downloads.
   - surfaces(): B1's walls (oxblood damask over walnut panelling), herringbone parquet and a beamed ceiling.
   - portraits(): framed pictures along the walls, instanced (a few draws), placed from their own seeded stream so the
     floor's layout draws stay as they were.
   - skyline(): above ground, a ruined city all round the grounds and a great Victorian house beyond the gate, as
     silhouettes with a few lit windows, drawn through the fog. */
(function (root) {
  'use strict';

  function stream(seed) {
    let a = seed | 0;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d', { willReadFrequently: true })]; };

  // Wood: a base tone, fine grain lines running along `vertical`, a few darker knots.
  function wood(x, r, left, top, w, h, tone, vertical) {
    x.save(); x.beginPath(); x.rect(left, top, w, h); x.clip();
    x.fillStyle = tone; x.fillRect(left, top, w, h);
    const span = vertical ? w : h;
    for (let i = 0; i < span / 3; i++) {
      x.strokeStyle = r() < .5 ? 'rgba(0,0,0,.28)' : 'rgba(190,130,80,.12)'; x.lineWidth = .6 + r() * 1.4; x.beginPath();
      const at = r() * span, wave = r() * 4;
      if (vertical) { x.moveTo(left + at, top); x.bezierCurveTo(left + at + wave, top + h * .3, left + at - wave, top + h * .7, left + at, top + h); }
      else { x.moveTo(left, top + at); x.bezierCurveTo(left + w * .3, top + at + wave, left + w * .7, top + at - wave, left + w, top + at); }
      x.stroke();
    }
    x.restore();
  }
  function grime(x, r, n, count, colour) {
    for (let i = 0; i < count; i++) {
      const cx = r() * n, cy = r() * n, rad = n * (.04 + r() * .16), g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
  }
  function bevel(x, left, top, w, h, depth) {
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(left, top, w, depth); x.fillRect(left, top, depth, h);
    x.fillStyle = 'rgba(205,150,95,.28)'; x.fillRect(left, top + h - depth, w, depth); x.fillRect(left + w - depth, top, depth, h);
  }

  function wall(n) {
    const [c, x] = canvas(n), r = stream(41), k = n / 512;
    x.scale(k, k);
    // damask wallpaper: faint stripes and a repeated flower of leaves on a half-drop
    x.fillStyle = '#3a1317'; x.fillRect(0, 0, 512, 332);
    for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,.14)' : 'rgba(140,60,50,.08)'; x.fillRect(i * 512 / 12, 0, 512 / 12, 332); }
    const flower = (cx, cy) => {
      x.save(); x.translate(cx, cy); x.scale(.56, .56); x.fillStyle = 'rgba(150,92,62,.3)';
      for (const flip of [1, -1]) {
        x.save(); x.scale(flip, 1);
        x.beginPath(); x.moveTo(0, 26); x.bezierCurveTo(22, 20, 30, 0, 20, -10); x.bezierCurveTo(18, 4, 8, 8, 0, 12); x.fill();
        x.beginPath(); x.moveTo(0, 2); x.bezierCurveTo(18, -6, 18, -24, 8, -30); x.bezierCurveTo(10, -18, 2, -14, 0, -8); x.fill();
        x.restore();
      }
      x.beginPath(); x.moveTo(0, -42); x.bezierCurveTo(9, -28, 9, -18, 0, -6); x.bezierCurveTo(-9, -18, -9, -28, 0, -42); x.fill();
      x.beginPath(); x.arc(0, 36, 4, 0, 7); x.fill();
      x.restore();
    };
    for (let row = 0; row < 6; row++) for (let col = -1; col < 11; col++) flower(col * 51.2 + (row % 2) * 25.6 + 13, 64 + row * 50);
    grime(x, r, 512, 26, 'rgba(6,2,2,.5)');
    // torn strips down to the plaster
    for (let i = 0; i < 3; i++) {
      const at = r() * 470, len = 50 + r() * 120, wide = 8 + r() * 18;
      x.fillStyle = '#332a22'; x.beginPath(); x.moveTo(at, 34); x.lineTo(at + wide, 34); x.lineTo(at + wide * .6, 34 + len); x.lineTo(at + wide * .2, 34 + len * .7); x.fill();
    }
    // crown moulding, chair rail, panelled wainscot and skirting
    wood(x, r, 0, 0, 512, 34, '#241209', false); bevel(x, 0, 4, 512, 12, 3); bevel(x, 0, 20, 512, 12, 3);
    wood(x, r, 0, 332, 512, 154, '#2b160b', true);
    for (const left of [18, 188, 358]) { bevel(x, left, 362, 136, 108, 7); wood(x, r, left + 14, 376, 108, 80, '#341b0d', true); bevel(x, left + 14, 376, 108, 80, 4); }
    wood(x, r, 0, 330, 512, 24, '#3b1f0f', false); bevel(x, 0, 330, 512, 24, 4);
    wood(x, r, 0, 486, 512, 26, '#1c0e07', false); bevel(x, 0, 486, 512, 26, 3);
    grime(x, r, 512, 14, 'rgba(0,0,0,.4)');
    return c;
  }
  function floor(n) {
    const [c, x] = canvas(n), r = stream(97), k = n / 512;
    x.scale(k, k);
    x.fillStyle = '#180d07'; x.fillRect(0, 0, 512, 512);
    // herringbone: columns of slanted planks, mirrored on alternate columns; tiles on both axes
    const column = 128, plank = 32, tones = ['#3a2112', '#2f1a0e', '#442717', '#29170c'];
    for (let col = 0; col < 4; col++) {
      const slope = col % 2 ? -1 : 1;
      x.save(); x.beginPath(); x.rect(col * column, 0, column, 512); x.clip();
      for (let i = -6; i < 22; i++) {
        const tone = tones[((i % 16) + 16 + col * 3) % 4], y = i * plank;
        x.save(); x.beginPath();
        const a = slope > 0 ? y : y + column, b = slope > 0 ? y + column : y;
        x.moveTo(col * column, a); x.lineTo((col + 1) * column, b); x.lineTo((col + 1) * column, b + plank - 2); x.lineTo(col * column, a + plank - 2); x.closePath(); x.clip();
        wood(x, r, col * column, y - 4, column, column + plank + 8, tone, false);
        x.restore();
      }
      x.restore();
      x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(col * column, 0, 2, 512);
    }
    grime(x, r, 512, 22, 'rgba(0,0,0,.45)');
    grime(x, r, 512, 5, 'rgba(60,6,6,.45)');
    return c;
  }
  function ceiling(n) {
    const [c, x] = canvas(n), r = stream(13), k = n / 512;
    x.scale(k, k);
    x.fillStyle = '#2a211c'; x.fillRect(0, 0, 512, 512);
    grime(x, r, 512, 24, 'rgba(0,0,0,.4)'); grime(x, r, 512, 8, 'rgba(92,64,30,.3)');
    // dark beams around each bay
    for (const [l, t, w, h, v] of [[0, 0, 512, 40, false], [0, 472, 512, 40, false], [0, 0, 40, 512, true], [472, 0, 40, 512, true]]) { wood(x, r, l, t, w, h, '#1d0f08', v); bevel(x, l, t, w, h, 4); }
    bevel(x, 70, 70, 372, 372, 6);
    return c;
  }
  // The three canvases, with the relief and roughness settings painted() wants.
  function surfaces(size) {
    const n = size || 512;
    return {
      wall: { canvas: wall(n), depth: 2.6, rough: (red, g, b, l) => l < .13 ? .5 : .88 },
      floor: { canvas: floor(n), depth: 2.2, rough: (red, g, b, l) => .34 + l * .5 },
      ceiling: { canvas: ceiling(n), depth: 2, rough: () => .92 }
    };
  }

  // A sitter in the dark: pale face, black eyes, high collar. Some have had their eyes painted over in red.
  function sitter(seed) {
    const [c, x] = canvas(256), r = stream(seed);
    const bg = x.createRadialGradient(128, 100, 10, 128, 120, 170);
    bg.addColorStop(0, ['#4a3a24', '#2c3a30', '#3a2430', '#2a2c3a'][seed % 4]); bg.addColorStop(1, '#080605');
    x.fillStyle = bg; x.fillRect(0, 0, 256, 256);
    x.fillStyle = '#120d0b'; x.beginPath(); x.moveTo(34, 256); x.quadraticCurveTo(60, 168, 128, 162); x.quadraticCurveTo(196, 168, 222, 256); x.fill();
    x.fillStyle = '#b9ac97'; x.beginPath(); x.moveTo(104, 168); x.lineTo(128, 206); x.lineTo(152, 168); x.fill();
    x.fillStyle = '#1a100a'; x.beginPath(); x.ellipse(128, 96, 50, 62, 0, 0, 7); x.fill();
    x.fillStyle = '#c9bba2'; x.beginPath(); x.ellipse(128, 108, 34, 48, (r() - .5) * .18, 0, 7); x.fill();
    const bleeding = seed % 3 === 2;
    for (const side of [-1, 1]) {
      x.fillStyle = bleeding ? '#7a0905' : '#0b0706'; x.beginPath(); x.ellipse(128 + side * 13, 100, 7, bleeding ? 7 : 5, 0, 0, 7); x.fill();
      if (bleeding) x.fillRect(126 + side * 13, 102, 3, 24 + r() * 40);
    }
    x.strokeStyle = 'rgba(60,30,20,.7)'; x.lineWidth = 2; x.beginPath(); x.moveTo(128, 104); x.lineTo(125, 125); x.lineTo(131, 126); x.stroke();
    x.beginPath(); x.moveTo(115, 140); x.quadraticCurveTo(128, bleeding ? 150 : 136, 141, 140); x.stroke();
    for (let i = 0; i < 40; i++) { x.strokeStyle = 'rgba(0,0,0,' + (.1 + r() * .25) + ')'; x.lineWidth = .5 + r(); x.beginPath(); const a = r() * 256, b = r() * 256; x.moveTo(a, b); x.lineTo(a + (r() - .5) * 60, b + r() * 50); x.stroke(); }
    return c;
  }
  // options: {grid, cellSize, seed, count}. Hung on wall faces that look onto an open cell.
  function portraits(THREE, options) {
    const { grid, cellSize: s, seed } = options, size = grid.length, r = stream((seed | 0) ^ 0x51a7);
    const faces = [];
    for (let z = 1; z < size - 1; z++) for (let x = 1; x < size - 1; x++) {
      if (grid[z][x] === 1) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grid[z + dz] && grid[z + dz][x + dx] === 1) faces.push([x, z, dx, dz]);
    }
    for (let i = faces.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = faces[i]; faces[i] = faces[j]; faces[j] = t; }
    const chosen = faces.slice(0, options.count || 28), kinds = 6;
    const group = new THREE.Group();
    const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(.92, 1.16, .06), new THREE.MeshStandardMaterial({ color: 0x5c4318, metalness: .75, roughness: .42 }), chosen.length);
    const pictures = [];
    for (let k = 0; k < kinds; k++) {
      const map = new THREE.CanvasTexture(sitter(k + 1)); map.colorSpace = THREE.SRGBColorSpace;
      const count = chosen.filter((f, i) => i % kinds === k).length;
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.74, .98), new THREE.MeshStandardMaterial({ map, roughness: .62 }), Math.max(1, count));
      mesh.count = count; mesh.userData.own = true; pictures.push(mesh); group.add(mesh);
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), used = new Array(kinds).fill(0);
    chosen.forEach(([x, z, dx, dz], i) => {
      const cx = (x + .5) * s + dx * (s / 2 - .035), cz = (z + .5) * s + dz * (s / 2 - .035), y = 1.9, tilt = r() < .2 ? (r() - .5) * .22 : 0;
      q.setFromAxisAngle(up, Math.atan2(-dx, -dz));
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt));
      frame.setMatrixAt(i, m.compose(at.set(cx, y, cz), q, one));
      const k = i % kinds;
      pictures[k].setMatrixAt(used[k]++, m.compose(at.set(cx - dx * .033, y, cz - dz * .033), q, one));
    });
    frame.userData.own = true; group.add(frame);
    return group;
  }

  // options: {size (the grounds' side in metres), seed, gate: [x, z]}. Silhouettes only: unlit, drawn through fog.
  function skyline(THREE, options) {
    const L = options.size, r = stream((options.seed | 0) ^ 0xc17), group = new THREE.Group();
    const dark = new THREE.MeshBasicMaterial({ color: 0x010203, fog: false });
    const far = new THREE.MeshBasicMaterial({ color: 0x04070b, fog: false });
    const lit = new THREE.MeshBasicMaterial({ color: 0xffa94a, fog: false });
    const red = new THREE.MeshBasicMaterial({ color: 0xc81e12, fog: false });
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
    const blocks = [], stumps = [], windows = [];
    const mid = L / 2;
    const [gx, gz] = options.gate || [L, L - 5], hx = gx + 22, hz = gz - 12, houseAt = Math.atan2(hz - mid, hx - mid);
    // the ruined city: two rings of towers, some broken off in jagged stumps
    for (const [count, radius, tall, list] of [[46, L * .78, 34, blocks], [60, L * 1.12, 56, stumps]]) {
      for (let i = 0; i < count; i++) {
        const a = (i + r() * .7) / count * Math.PI * 2, d = radius + r() * 14;
        const w = 6 + r() * 9, h = tall * (.3 + r() * .7), x = mid + Math.cos(a) * d, z = mid + Math.sin(a) * d, turn = -a;
        // nothing tall stands in front of the house
        if (list === blocks && Math.abs(Math.atan2(Math.sin(a - houseAt), Math.cos(a - houseAt))) < .36) continue;
        list.push({ x, y: 0, z, w, h, d: w * .8, turn, tilt: 0 });
        for (let j = 0; j < 3; j++) if (r() < .7) list.push({ x: x + (r() - .5) * w * .8, y: h - .5, z: z + (r() - .5) * w * .4, w: 1 + r() * 2.5, h: 1 + r() * 7, d: 1.4, turn, tilt: (r() - .5) * .5 });
        // windows on the face turned to the grounds
        if (list === blocks) for (let j = 0; j < 4; j++) if (r() < .3) {
          const off = (r() - .5) * w * .7, inward = w * .41;
          windows.push({ x: x - Math.cos(a) * inward - Math.sin(a) * off, y: 4 + r() * (h - 6), z: z - Math.sin(a) * inward + Math.cos(a) * off, w: .55, h: .85, d: .55, turn, tilt: 0 });
        }
      }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const [list, material] of [[blocks, dark], [stumps, far], [windows, lit]]) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(box, material, list.length);
      list.forEach((b, i) => { q.setFromEuler(e.set(0, b.turn, b.tilt, 'YXZ')); mesh.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q, sc.set(b.w, b.h, b.d))); });
      mesh.frustumCulled = false; mesh.userData.own = true; group.add(mesh);
    }
    // the house on the hill, beyond the gate and facing back at the grounds
    const house = new THREE.Group();
    const part = (geometry, material, x, y, z) => { const o = new THREE.Mesh(geometry, material); o.position.set(x, y, z); o.userData.own = true; house.add(o); return o; };
    const body = (w, h, d, x, z) => part(new THREE.BoxGeometry(w, h, d), dark, x, h / 2, z);
    const roof = (radius, h, x, y, z, sides) => { const o = part(new THREE.ConeGeometry(radius, h, sides || 4), dark, x, y + h / 2, z); o.rotation.y = Math.PI / 4; };
    body(24, 17, 12, 0, 0); roof(17, 9, 0, 17, 0);
    body(9, 20, 10, -15, 1); roof(7.4, 10, -15, 20, 1);
    body(9, 15, 10, 15, 1); roof(7.4, 8, 15, 15, 1);
    body(6, 32, 6, 4, 2); roof(5, 13, 4, 32, 2);
    for (const x of [-9, -2, 11]) body(1.4, 24, 1.4, x, -2);
    for (const x of [-10.5, -5, 5, 10.5]) { roof(2.8, 4.5, x, 16, 5); }
    const pane = new THREE.PlaneGeometry(1.1, 2);
    for (const [x, y, z] of [[-17, 6, 6.1], [-13, 12, 6.1], [-8, 5, 6.1], [-4, 11, 6.1], [0, 5, 6.1], [4, 11, 6.1], [8, 5, 6.1], [13, 9, 6.1], [17, 5, 6.1], [-8, 11, 6.1], [8, 11, 6.1]]) if (r() < .72) part(pane, lit, x, y, z);
    part(new THREE.CircleGeometry(1.5, 20), red, 4, 27, 5.1);
    house.position.set(hx, 0, hz);
    house.rotation.y = Math.atan2(mid - house.position.x, mid - house.position.z);
    group.add(house);
    return group;
  }

  root.HollowManor = Object.freeze({ surfaces, portraits, skyline });
})(typeof globalThis !== 'undefined' ? globalThis : this);
