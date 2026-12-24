// The Folded Town: the tunnels. A graph drawn by hand (ROOMS, HALLS, WAYS), made into bores, bends and rooms here: each
// lies truly below what it runs under, z + P.UNDER, for the world is flat. Written in the town's own metres (x, z above).
//
//   P.TUNNELS -> { items, ways, halls, rooms, ports, length, trouble }   the whole of it, laid once and the same in every
//       run; the land 'under' deals it to its blocks and adds what a run changes: which lamps live, what lies about
// A way: [kind of bore (P.BORES), from, to, 'E 16, NE 26, N *, NE *, N 12'], metres from corner to corner, every corner a
// bend of 45 degrees. Two of its lengths may be '*': they are worked out so that it ends at the door it leads to. A length
// may name what stands in its middle: L ladder to a hatch, G grating, N niche, D a door in the river's wall ('E 24:D=name').
// `to` null: it ends where its lengths end, and makes a place there ('>name'). A length
// that ends in '|l' or '|r' has a wall across its far end (the river only), with one mouth, on the left or the right bank
// ('|L', '|R': across its near end):
// footings somebody put down through the old culvert. They keep a look from going far.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { BLOCK, UNDER, BORES, TUN } = P, EIGHTH = Math.PI / 4, HEAD = { E: 0, SE: 1, S: 2, SW: 3, W: 4, NW: 5, N: 6, NE: 7 }, DX = [], DZ = [];
  for (let h = 0; h < 8; h++) { DX.push(Math.round(Math.cos(h * EIGHTH) * 1e9) / 1e9); DZ.push(Math.round(Math.sin(h * EIGHTH) * 1e9) / 1e9); }
  const yawOf = h => Math.atan2(DX[h & 7], DZ[h & 7]);              // (turns a thing's +z that way; its +x is then on the left hand)

  /* ================================================================ the graph */
  // doors: where ways come in: [side, which bay from the west or north].
  const ROOMS = {
    market: { kind: 'vault', x: 0, z: 4, nx: 7, nz: 5, doors: { w: ['w', 4], n: ['n', 4], s: ['s', 2] } },
    hall: { kind: 'cellar', skin: '_p', x: 30, z: -58, nx: 4, nz: 2, doors: { s: ['s', 0], n: ['n', 3] }, walls: { n: 'aca.', s: '.aba', w: 'ac', e: 'ca' } },
    cinema: { kind: 'cellar', skin: '_p', x: 192, z: -34, nx: 3, nz: 3, doors: { w: ['w', 2], e: ['e', 0] }, walls: { n: 'aba', s: 'cab', w: 'ab.', e: '.ca' } },
    clinic: { kind: 'cellar', skin: '_t', x: -192, z: 36, nx: 3, nz: 2, doors: { e: ['e', 0], n: ['n', 1], s: ['s', 2] }, walls: { n: 'b.b', s: 'ca.', w: 'aa', e: '.c' } },
    baths: { kind: 'cellar', skin: '_t', x: -192, z: 170, nx: 3, nz: 3, doors: { n: ['n', 0], e: ['e', 2] }, walls: { n: '.aa', s: 'aca', w: 'caa', e: 'ab.' } },
    arcade: { kind: 'cellar', x: 100, z: 88, nx: 3, nz: 2, doors: { s: ['s', 0], e: ['e', 0] }, walls: { n: 'aab', s: '.ac', w: 'ba', e: '.a' } },
    water: { kind: 'cellar', x: 330, z: -64, nx: 4, nz: 3, doors: { w: ['w', 0], s: ['s', 2] }, walls: { n: 'aaca', s: 'ba.a', w: '.aa', e: 'aba' } },
    school: { kind: 'shelter', x: -192, z: -170, n: 5, doors: { e: ['e'], s: ['s', 1] } },
    station: { kind: 'platform', x: 64, z: -222, n: 5, doors: { w: ['w'], e: ['e'] } }
  };
  // Eight-sided halls: [x, z, skin, what its shut sides are, clockwise from the east (a mouth where a way comes in)].
  const HALLS = {
    drain: [-66, -5, 'a', 'niche pipe brick gate brick door niche brick'],
    boil: [-204, 104, 'b', 'gate brick brick niche brick pipe brick niche'],
    meet: [152, 30, 'b', 'brick niche brick brick gate door brick pipe'],
    deep: [-4, -208, 'a', 'brick pipe niche brick brick gate niche brick'],
    mid: [-12, 66, 'a', 'niche brick brick gate door brick brick pipe'],
    pump: [258, -84, 'a', 'brick niche gate brick brick brick pipe niche'],
    school2: [-206, -70, 'b', 'door brick brick niche gate brick brick pipe']
  };
  const WAYS = [
    ['sew', 'market.w', 'drain.E', 'W 18:G, NW *, W *'],
    ['sew', 'drain.W', 'clinic.e', 'W 16, SW 20, W 28:L=forge, SW 17, W 12, SW *, W *'],
    ['gal', 'clinic.s', 'boil.N', 'S 27, SW *, S *'],
    ['gal', 'boil.S', 'baths.n', 'S 17, SE *, S *'],
    ['sew', 'baths.e', '>source', 'E 12'],
    ['riv', 'source', '>sink', 'E 20, NE 24 |l, E 28:L=bank, SE 14 |r, E 22, NE 30 |l, E 28, NE 28 |R, E 26:D=quay, NE 14 |R, E 24:L=arches, NE 16 |R, E 14'],
    ['sew', 'sink', 'arcade.s', 'E 6.2, NE *, N *'],
    ['sew', 'market.s', 'mid.N', 'S 16:G, SW *, S *'],
    ['sew', 'mid.S', 'quay', 'S 10, SE *, S *'],
    ['gal', 'arcade.e', 'meet.S', 'E 16, NE 26, N *, NE *, N 8'],
    ['sub', 'meet.N', 'cinema.w', 'N 24:L=market, NE 20, N *, NE *, E 10'],
    ['sew', 'cinema.e', 'pump.W', 'E 14, NE 22:G, N 14, NE *, E *'],
    ['sew', 'pump.E', 'water.w', 'E 22, SE *, E *'],
    ['gal', 'water.s', 'meet.E', 'S 16, SW 28, W 26, SW 26, W 28:L=tram, SW 24, W *, SW *, W 18'],
    ['sub', 'market.n', 'hall.s', 'N 10, NE *, N *'],
    ['gal', 'hall.n', 'station.e', 'N 12, NE 28, N 26, NE 28:L=crossing, N 24, NE *, N *, NW 10, W 6'],
    ['sub', 'station.w', 'deep.E', 'W 14, SW *, W *:L=high'],
    ['sew', 'deep.W', 'school.e', 'W 12, SW 22, W 30:G, NW 12, W 22, SW 22, W *:L=lane, SW *, W 12'],
    ['gal', 'school.s', 'school2.N', 'S 14, SE 26, S 18:L=gate, SW *, S *'],
    ['sew', 'school2.S', 'clinic.n', 'S 13:G, SW 14, S 20, SE *, S *']
  ];

  /* ================================================================ laying it */
  function lay() {
    const items = [], ports = new Map(), ways = [], halls = [], rooms = [], trouble = [], ladders = {}; let length = 0;
    // p: a part at (x, z), its +z looking along heading h (or any angle)
    const put = (part, x, z, yaw, more) => { const it = { part, x, z, yaw, ...more }; items.push(it); return it; };
    const port = (name, x, z, h) => { ports.set(name, { name, x, z, h: h & 7, used: false }); };

    /* ---------- rooms ---------- */
    function grid(id, { x, z, nx, nz, doors }, bay, shape) {
      const x0 = x - nx * bay / 2, z0 = z - nz * bay / 2, T = TUN.T, open = new Set();
      for (const [d, [side, i]] of Object.entries(doors)) {
        const v = (i + .5) * bay; open.add(side + i);
        if (side === 'n') port(`${id}.${d}`, x0 + v, z0 - T, 6); else if (side === 's') port(`${id}.${d}`, x0 + v, z0 + nz * bay + T, 2);
        else if (side === 'w') port(`${id}.${d}`, x0 - T, z0 + v, 4); else port(`${id}.${d}`, x0 + nx * bay + T, z0 + v, 0);
      }
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) shape.bay(x0 + (i + .5) * bay, z0 + (j + .5) * bay, i, j);
      // (a wall's face, its +z, looks into the room)
      for (let i = 0; i < nx; i++) { shape.wall('n', i, x0 + (i + .5) * bay, z0 - T / 2, 0, open.has('n' + i)); shape.wall('s', i, x0 + (i + .5) * bay, z0 + nz * bay + T / 2, Math.PI, open.has('s' + i)); }
      for (let j = 0; j < nz; j++) { shape.wall('w', j, x0 - T / 2, z0 + (j + .5) * bay, Math.PI / 2, open.has('w' + j)); shape.wall('e', j, x0 + nx * bay + T / 2, z0 + (j + .5) * bay, -Math.PI / 2, open.has('e' + j)); }
      rooms.push({ id, x, z, hx: nx * bay / 2, hz: nz * bay / 2 });
    }
    for (const [id, r] of Object.entries(ROOMS)) {
      const { x, z } = r;
      if (r.kind === 'cellar') {
        const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        grid(id, r, 4, {
          bay(px, pz, i, j) { put('tun_cel_bay', px, pz, 0); if (i && j && (r.nx > 2 && r.nz > 2)) put('tun_cel_post', px - 2, pz - 2, 0); },
          wall(side, i, px, pz, yaw, open) { put((open ? 'tun_cel_port' : 'tun_cel_' + r.walls[side][i]) + (r.skin || ''), px, pz, yaw); }
        });
        for (const [sx, sz] of corner) put('tun_cel_corner' + (r.skin || ''), x + sx * (r.nx * 2 + .22), z + sz * (r.nz * 2 + .22), 0);
      } else if (r.kind === 'vault') {
        grid(id, r, 5, {
          bay(px, pz, i, j) { put('tun_vlt_bay', px, pz, (i + j & 1) * Math.PI); if (j) put('tun_vlt_arch', px, pz - 2.5, (i & 1) * Math.PI); if (i && j) put('tun_vlt_pier', px - 2.5, pz - 2.5, (i * 3 + j) * Math.PI / 2); },
          wall(side, i, px, pz, yaw, open) { const long = side === 'n' || side === 's'; put(open ? long ? 'tun_vlt_door' : 'tun_vlt_port' : long ? 'tun_vlt_long' : 'tun_vlt_end', px, pz, yaw); }
        });
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put('tun_cel_corner', x + sx * (r.nx * 2.5 + .22), z + sz * (r.nz * 2.5 + .22), 0, { s: 1.4 });
      } else {
        const L = r.n * 8, X0 = x - L / 2, shelter = r.kind === 'shelter', yaw = Math.PI / 2, hz = shelter ? 3.5 : 4.1;   // (they run west to east: +x of a bay is north)
        for (let i = 0; i < r.n; i++) { const door = shelter && r.doors.s[1] === i; put(shelter ? door ? 'tun_shl_p' : 'tun_shl_a' : 'tun_pla_' + 'abcab'[i % 5], X0 + i * 8 + 4, z, door ? -yaw : yaw); }
        if (shelter) {
          put('tun_shl_shut', X0 - .25, z, yaw); put('tun_shl_end', X0 + L + .25, z, -yaw); port(id + '.e', X0 + L + .5, z, 0); port(id + '.s', X0 + r.doors.s[1] * 8 + 4, z + 4, 2);
        } else { put('tun_pla_end', X0 - .25, z, yaw); put('tun_pla_end', X0 + L + .25, z, yaw); port(id + '.w', X0 - .5, z + 1.7, 4); port(id + '.e', X0 + L + .5, z + 1.7, 0); }
        rooms.push({ id, x, z, hx: L / 2, hz });
      }
    }
    for (const [id, [x, z, skin, sides]] of Object.entries(HALLS)) {
      put('tun_oct_' + skin, x, z, 0); const r = TUN.oct + TUN.T; halls.push({ id, x, z, sides: sides.split(' ') });
      for (const [n, h] of Object.entries(HEAD)) port(`${id}.${n}`, x + DX[h] * r, z + DZ[h] * r, h);
    }

    /* ---------- ways ---------- */
    for (const [kind, from, to, text] of WAYS) {
      const B = BORES[kind], tan = B.R * Math.tan(EIGHTH / 2), a = ports.get(from), z = to[0] === '>' ? null : ports.get(to), name = from + '-' + to;
      if (!a || z === undefined) { trouble.push(name + ': no such door'); continue; }
      a.used = true; if (z) z.used = true;
      const legs = text.split(',').map(t => { const m = /^\s*([NESW]+) ([\d.]+|\*)(?::(\w)(?:=(\w+))?)?(?: \|([lrLR]))?\s*$/.exec(t); if (!m) throw new Error(name + ': ' + t); return { h: HEAD[m[1]], l: m[2] === '*' ? null : +m[2], mark: m[3], as: m[4], wall: m[5] }; });
      if (legs[0].h !== a.h) trouble.push(`${name}: leaves the wrong way`); if (z && legs[legs.length - 1].h !== (z.h + 4 & 7)) trouble.push(`${name}: arrives the wrong way`);
      const free = legs.filter(l => l.l === null); let gx = 0, gz = 0; for (const l of legs) if (l.l !== null) { gx += DX[l.h] * l.l; gz += DZ[l.h] * l.l; }
      if (z) {
        if (free.length !== 2) { trouble.push(name + ': two lengths must be free'); continue; }
        const [p, q] = free, ex = z.x - a.x - gx, ez = z.z - a.z - gz, det = DX[p.h] * DZ[q.h] - DZ[p.h] * DX[q.h]; if (Math.abs(det) < .1) { trouble.push(name + ': its free lengths run the same way'); continue; }
        p.l = (ex * DZ[q.h] - ez * DX[q.h]) / det; q.l = (DX[p.h] * ez - DZ[p.h] * ex) / det;
      }
      const way = { kind, from, to, legs, lamps: [], spots: [], length: 0 }; ways.push(way); let x = a.x, y = a.z;
      if (kind === 'riv') put('tun_riv_e', x + DX[a.h] * .25, y + DZ[a.h] * .25, yawOf(a.h));
      legs.forEach((leg, i) => {
        const dx = DX[leg.h], dz = DZ[leg.h], next = legs[i + 1], cut0 = i ? tan : kind === 'riv' ? .5 : 0, cut1 = next ? tan : kind === 'riv' ? .5 : 0, L = leg.l - cut0 - cut1, yaw = yawOf(leg.h);
        if (L < 3.99) trouble.push(`${name}: leg ${i} is ${leg.l.toFixed(2)} m, ${(4 - L).toFixed(2)} too short`);
        if (leg.l > 34.5) trouble.push(`${name}: leg ${i} is ${leg.l.toFixed(2)} m, too long to see the end of`);
        // whole lengths, what stands in the middle, and a ring over the joint that does not come out even
        const mark = { L: ['l', 4], G: ['g', 4], N: ['b', 8], D: ['p', 8] }[leg.mark], rest = L - (mark ? mark[1] : 0), eights = Math.floor((rest + .01) / 8), four = rest - eights * 8 > 3.99, gap = rest - eights * 8 - (four ? 4 : 0), row = [];
        for (let k = 0; k < eights; k++) row.push(['', 8]); if (mark) row.splice(row.length >> 1, 0, [mark[0], mark[1]]); if (four) row.splice(row.length > 1 ? 1 : row.length, 0, ['4', 4]);
        const seam = Math.max(0, row.length - 1); let t = cut0;
        const at = (v, off = 0) => [x + dx * v + dz * off, y + dz * v - dx * off];       // (off: to the left hand, a part's +x)
        row.forEach(([v, l], k) => {
          const c = at(t + l / 2), it = { way, leg: i, t: way.length + t + l / 2 }, turn = P.hash(Math.round(c[0] * 3), Math.round(c[1] * 3), 611, 5) < .5;
          if (v === 'l') { ladders[leg.as] = { x: c[0], z: c[1], yaw, kind, h: leg.h, w: B.w }; put(`tun_${kind}_l`, c[0], c[1], yaw, it); }
          else if (v === 'p') { put('tun_riv_p', c[0], c[1], yaw, it); const o = at(t + 4, B.w + TUN.T); port(leg.as, o[0], o[1], leg.h + 6); }
          else { const w = v || (P.hash(Math.round(c[0] * 3), Math.round(c[1] * 3), 612, 5) < .36 ? 'b' : 'a'); put(`tun_${kind}_${w}`, c[0], c[1], turn ? yaw + Math.PI : yaw, { ...it, niche: w === 'b' && kind !== 'riv', grate: w === 'g' }); }
          t += l; if (k === seam && gap > .02) { const g = Math.min(Math.max(t + gap / 2, cut0 + 2), cut0 + L - 2), q = at(g); put(`tun_${kind}_r`, q[0], q[1], yaw, { ...it, ring: true }); t += gap; }
        });
        if (!row.length && L >= 3.9) { const q = at(cut0 + L / 2); put(`tun_${kind}_r`, q[0], q[1], yaw, { way, leg: i, t: way.length + cut0 + L / 2, ring: true }); }
        if (leg.wall) { const v = /[lr]/.test(leg.wall) ? leg.l - cut1 - .3 : cut0 + .3, q = at(v); put('tun_riv_e', q[0], q[1], yaw + (/l/i.test(leg.wall) ? 0 : Math.PI), { way, leg: i, t: way.length + v, wall: true }); }
        leg.x = x; leg.z = y; leg.from = cut0; leg.to = leg.l - cut1; leg.start = way.length;
        x += dx * leg.l; y += dz * leg.l; way.length += leg.l;
        if (next) {
          const turn = (next.h - leg.h + 12) % 8 - 4; if (Math.abs(turn) !== 1) { trouble.push(`${name}: corner ${i} is no eighth of a turn`); return; }
          // the arc's middle lies on the line that halves the corner, on the side it turns to; the piece turns toward its +x (left)
          const m = yawOf(leg.h) - turn * EIGHTH / 2, off = B.R / Math.cos(EIGHTH / 2) - B.R, left = turn < 0 ? 1 : -1;
          put(`tun_${kind}_k`, x + Math.cos(m) * off * left, y - Math.sin(m) * off * left, turn < 0 ? m : m + Math.PI, { way, leg: i, t: way.length, corner: true });
        }
      });
      if (z && Math.hypot(x - z.x, y - z.z) > .01) trouble.push(name + ': does not meet its door');
      const last = legs[legs.length - 1].h;
      if (!z) {
        // The end of an open way makes the next place: a sewer comes out beside the river, the river ends in a screen.
        const n = to.slice(1);
        if (kind === 'riv') { put('tun_riv_e', x - DX[last] * .25, y - DZ[last] * .25, yawOf(last + 4)); port(n, x + DZ[last + 4 & 7] * 2.85, y - DX[last + 4 & 7] * 2.85, last); }
        else port(n, x - DZ[last] * 2.85, y + DX[last] * 2.85, last);
      }
      length += way.length;
    }
    for (const h of halls) h.sides.forEach((s, i) => { const o = ports.get(h.id + '.' + Object.keys(HEAD)[i]), r = TUN.oct + TUN.T / 2; o.used = [...ways].some(w => w.from === o.name || w.to === o.name); put(o.used ? 'tun_mouth' : 'tun_side_' + s, h.x + DX[i] * r, h.z + DZ[i] * r, yawOf(i + 4), { hall: h, side: o.used ? 'open' : s }); });
    for (const p of ports.values()) if (!p.used && !/\.(N|S|E|W|NE|NW|SE|SW)$/.test(p.name) && !ways.some(w => w.from === p.name || w.to === p.name)) trouble.push(p.name + ' leads nowhere');
    return { items, ways, halls, rooms, ports, ladders, length, trouble };
  }
  const TUNNELS = lay();

  /* ================================================================ what is in it */
  // Everything below is in the town's metres and dealt to the blocks once: [block's key] -> functions of that block's tools.
  const DEALT = new Map(), RUST = [1, .42, .1], GREEN = [.36, 1, .5], BLUE = [.36, .6, 1], NIGHT = [.45, .68, 1], HOME = [1, .6, .24];
  function deal(x, z, fn) { const bx = Math.floor(x / BLOCK), bz = Math.floor((z + UNDER) / BLOCK), k = bx * 1024 + bz; let l = DEALT.get(k); if (!l) DEALT.set(k, l = []); l.push({ fn, x: x - bx * BLOCK, z: z + UNDER - bz * BLOCK }); }
  const thing = (part, x, z, yaw = 0, y = 0, s = 1) => deal(x, z, (b, u, v) => b.add(part, u, v, yaw, s, y));
  const left = yaw => [Math.cos(yaw), -Math.sin(yaw)];
  // A lamp on a wall: its foot's place, the way the wall looks. up: it hangs from a ceiling instead. The mains feed the green
  // ones: they burn when the town's breaker is in. The rust-orange have a battery each, and some of those still hold.
  let lampN = 0;
  function lamp(x, y, z, yaw, { kind = null, up = false, sure = false, reach = 16, power = 1.8 } = {}) {
    const id = 'u' + lampN++, main = kind ? kind === 'green' : lampN % 5 < 2, dx = Math.sin(yaw), dz = Math.cos(yaw);
    deal(x, z, (b, u, v) => {
      const r = b.rnd(), flick = b.rnd(), c = kind || (main ? 'green' : 'rust'), tx = up ? Math.PI / 2 : 0; b.add('tun_lamp', u, v, yaw, 1, y, tx); if (!sure && r < .56) return;
      b.lamp(u + (up ? 0 : dx * .2), up ? y - .25 : y + .2, v + (up ? 0 : dz * .2), c === 'green' ? GREEN : c === 'blue' ? BLUE : RUST, .42, { id, group: main ? 'mains' : 'tunnel', reach, power: power * (c === 'rust' ? 1 : .8), live: flick < .16 ? 1 : 0 });
      b.whileLit(id, 'tun_glow_' + c, u, v, yaw, 1, y, tx);
    });
    return id;
  }
  const moon = (x, z, y = 4, reach = 8, power = 1) => deal(x, z, (b, u, v) => b.lamp(u, y, v, NIGHT, .01, { reach, power }));

  for (const it of TUNNELS.items) thing(it.part, it.x, it.z, it.yaw, 0, it.s || 1);

  /* ---------------------------------------------------------------- along the ways */
  TUNNELS.ways.forEach((way, w) => {
    const { kind } = way, B = BORES[kind];
    for (const leg of way.legs) {
      const dx = DX[leg.h], dz = DZ[leg.h], L = leg.l, mid = [leg.x + dx * L / 2, leg.z + dz * L / 2], wet = kind === 'riv' ? 3.6 : kind === 'sew' ? 1.6 : 0;
      deal(mid[0], mid[1], (b, u, v) => {
        const hx = dx * L / 2, hz = dz * L / 2;
        if (wet) { b.strip('wet', u - hx, v - hz, u + hx, v + hz, wet, 1, .3); b.strip('mud', u - hx, v - hz, u + hx, v + hz, wet, .8, .5); return; }
        // galleries and subways: it stands where the floor has sunk, along one wall or right across
        for (let t = b.rand(0, 5); t < L; t += b.rand(4, 11)) { const o = b.rand(-.8, .8), q = b.rand(1, 3.2); b.strip('wet', u - hx + dx * t + dz * o, v - hz + dz * t - dx * o, u - hx + dx * (t + q) + dz * o, v - hz + dz * (t + q) - dx * o, b.rand(.8, 1.5), b.rand(.5, .8), .7); }
      });
    }
    // Lamps, one wall and then the other; where the night comes in there need be none.
    const moons = TUNNELS.items.filter(i => i.way === way && i.grate).map(i => i.t); let side = w & 1 ? 1 : -1, nth = w;
    for (let t = kind === 'riv' ? 6 : 5; t < way.length - 3; t += kind === 'riv' ? 8.5 : 8) {
      const leg = way.legs.find(l => t >= l.start && t < l.start + l.l), v = Math.min(Math.max(t - leg.start, leg.from + .5), leg.to - .5); if (moons.some(m => Math.abs(m - t) < 5)) continue;
      const x = leg.x + DX[leg.h] * v, z = leg.z + DZ[leg.h] * v, yaw = yawOf(leg.h), l = left(yaw), blocked = TUNNELS.items.some(i => i.way === way && (i.niche || /_[lp]$/.test(i.part)) && Math.abs(i.t - leg.start - v) < 1.2 && i.leg === way.legs.indexOf(leg)); if (blocked) side = -side;
      if (kind === 'gal') lamp(x, 2.43, z, yaw, { up: true, sure: nth++ % 3 === 0 }); else { const o = side * (kind === 'riv' ? 4.42 : 1.47); lamp(x + l[0] * o, kind === 'riv' ? 2 : 1.72, z + l[1] * o, yaw - side * Math.PI / 2, { sure: nth++ % 3 === 0, ...(kind === 'riv' ? { reach: 18, power: 2.4 } : {}) }); }
      side = -side;
    }
  });
  // Niches: whoever comes out of one was standing in it all the time. What somebody left there; gratings and the night in them.
  TUNNELS.items.forEach((it, n) => {
    if (it.niche) {
      const l = left(it.yaw), w = BORES[it.way.kind].w, x = it.x + l[0] * (w + .7), z = it.z + l[1] * (w + .7);
      deal(x, z, (b, u, v) => { b.grave(u - l[0] * .9, v - l[1] * .9); if (b.chance(.3)) b.loot(b.pick(['ammo', 'ammo', 'med', 'cells']), u - l[0] * .35, v - l[1] * .35); }); return;
    }
    if (it.grate) { thing('tun_moon', it.x, it.z, it.yaw); moon(it.x, it.z, 3.9, 10, 3); return; }
    if (it.way && !it.corner && !it.ring && !it.wall && n % 3 === 0) deal(it.x, it.z, (b, u, v) => b.grave(u, v));
    if (it.wall) { const l = left(it.yaw); thing('tun_rubble', it.x - l[0] * 3.55 + Math.sin(it.yaw) * .95, it.z - l[1] * 3.55 + Math.cos(it.yaw) * .95, it.yaw + 1.5, .05); return; }     // (what was left over from it)
    if (it.part === 'tun_riv_b') { const l = left(it.yaw), k = n % 2 ? 1 : -1; if (n % 3 === 1) thing('tun_pram', it.x + l[0] * 3.4 * k + DX[0], it.z + l[1] * 3.4 * k, it.yaw + 2.2); }
  });
  for (const id in TUNNELS.ladders) { const l = TUNNELS.ladders[id], o = left(l.yaw); moon(l.x + o[0] * (l.w - .5), l.z + o[1] * (l.w - .5), 4.1, 9, 2.2); }

  /* ---------------------------------------------------------------- the halls */
  for (const h of TUNNELS.halls) {
    const sides = TUNNELS.items.filter(i => i.hall === h); let lit = 0;
    for (const s of sides) {
      const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw), at = (d, o = 0) => [s.x + dx * d + dz * o, s.z + dz * d - dx * o];
      if (s.side === 'niche') { const [x, z] = at(-.8); deal(x, z, b => { const p = at(.9); b.grave(p[0] - b.x0, p[1] + UNDER - b.z0); }); }
      if (s.side === 'brick' && lit < (h.id === 'mid' ? 1 : 2)) { const [x, z] = at(.27); lamp(x, 2.5, z, s.yaw, h.id === 'mid' ? { kind: 'blue', sure: true, reach: 15, power: 1.9 } : { sure: lit === 0, kind: lit ? 'green' : 'rust', reach: 14, power: 1.7 }); lit++; }
      if (s.side === 'door') {
        const [x, z] = at(.75), id = 'udoor:' + h.id; deal(x, z, (b, u, v) => { b.lamp(u, .35, v, HOME, .01, { id, group: 'tunnel', reach: 3.4, power: .16 }); b.whileLit(id, 'tun_door_glow', s.x - b.x0, s.z + UNDER - b.z0, s.yaw); });
      }
      if (s.side === 'pipe') { const [x, z] = at(1); deal(x, z, (b, u, v) => b.paint('wet', u, v, 2.4, 1, .6)); }
      if (s.side === 'brick' && lit === 2 && h.id !== 'mid') { const [x, z] = at(.8, .7); thing('tun_rubble', x, z, s.yaw, .04); lit++; }
      if (s.side === 'gate') { const [x, z] = at(1.2); deal(x, z, (b, u, v) => b.grave(u, v)); }
    }
    deal(h.x, h.z, (b, u, v) => { b.paint('wet', u, v, 3.2, 1, .3); if (b.chance(.5)) b.loot(b.pick(['ammo', 'med']), u + 2.4, v + 1.2); });
  }

  /* ---------------------------------------------------------------- the rooms */
  const E = Math.PI / 2, W = -Math.PI / 2, N = Math.PI, S = 0;       // the way a thing looks (its +z)
  const loot = (x, z, p = .6) => deal(x, z, (b, u, v) => { if (b.chance(p)) b.loot(b.pick(['ammo', 'ammo', 'med', 'cells']), u, v); }), grave = (x, z) => deal(x, z, (b, u, v) => b.grave(u, v));
  const pool = (x, z, r, v = .6, soft = .6, set) => deal(x, z, (b, p, q) => b.paint('wet', p, q, r, v, soft, set)), floor = (ch, x0, z0, x1, z1, half) => deal((x0 + x1) / 2, (z0 + z1) / 2, (b, p, q) => { const a = (x1 - x0) / 2, c = (z1 - z0) / 2; b.strip(ch, p - a, q - c, p + a, q + c, half, 1, .1); });
  // A wall box with room for a fuse in it: on a wall that looks along yaw.
  function fuse(place, x, z, yaw) { thing('tun_fuse', x, z, yaw); P.spot('fuse', { deep: true, x: x + Math.sin(yaw) * .22, z: z + UNDER + Math.cos(yaw) * .22, y: 1.42, yaw, place }); }

  // Under the market: the old reservoir, knee deep and black, with a window's light in it that nothing gives.
  for (let i = 0; i < 6; i++) floor('mud', -17, -7 + i * 4.6, 17, -7 + i * 4.6, 3);
  for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) pool(i * 5, 4 + j * 5, 4.4, 1, .5);
  for (const [x, z, r] of [[-14, 4, 3.4], [-8.5, 10, 2.8], [5, -6, 3], [9, 1, 2.6], [-5, 14, 3], [13, 12, 3.2]]) pool(x, z, r, .25, .5, true);
  thing('tun_vlt_end', -2.5, 14, E); thing('tun_window', -2.4, 3.6, .5); thing('tun_coats', 17.42, 9, W, 0); thing('tun_tally', 10, -8.48, S, .1); thing('tun_tally', 12.8, -8.48, S, .1); thing('tun_shoes', 13.4, 15.55, N);
  lamp(-17.48, 2.5, 9, E, { kind: 'rust', sure: true, reach: 16, power: 1.8 }); lamp(-7.5 + .41, 1.95, -1, E, { kind: 'green', reach: 17, power: 1.8 }); lamp(2.5, 1.95, 6.5 + .41, S, { kind: 'green', sure: true, reach: 17, power: 1.8 }); lamp(12.5, 1.95, 1.5 - .41, N, { kind: 'rust', sure: true, reach: 17, power: 1.8 }); lamp(7.5 - .41, 1.95, 11.5, W, { kind: 'rust', reach: 16 }); lamp(-12.5, 1.95, 6.5 + .41, S, { kind: 'green', reach: 16 });
  loot(15.6, 14, .8); loot(-15, -6, .5); grave(15, -6); grave(-15.5, 14.5); grave(0, 9); grave(10, 4);

  // Under the town hall: the table is laid for the roll. The names have been scratched out, but for one card that is blank.
  floor('pave', 23, -60, 37, -60, 3); floor('pave', 23, -56.5, 37, -56.5, 3); thing('tun_table', 30, -58, S); thing('tun_chairs', 30, -58, S); thing('tun_coats', 27.8, -61.98, S); thing('tun_tally', 37.98, -56, W, .1); thing('tun_tally', 22.02, -60, E, .1); thing('tun_shoes', 33.9, -54.35, N);
  lamp(30, 2.46, -58, S, { kind: 'rust', up: true, sure: true, reach: 14, power: 1.65 }); lamp(22.02, 1.9, -56.6, E, { kind: 'green' }); loot(23.2, -60.8, .7); grave(36.6, -55.6); pool(24.5, -59, 1.8);

  // Under the cinema: seats that face a wall, as if something were showing there.
  for (const [x, z] of [[189, -36.6], [192.2, -36.4], [189.2, -34.7], [192, -34.9]]) thing('tun_seats', x, z, N); thing('tun_reels', 196.4, -29.4, .3); thing('tun_crates', 187.2, -33.2, E); thing('tun_shoes', 195.2, -39.6, S); thing('tun_tally', 188, -39.98, S, .15);
  lamp(192, 2.46, -38.2, S, { kind: 'rust', up: true, sure: true, power: 2.2 }); lamp(197.98, 1.9, -31.4, W, { kind: 'green', sure: true }); lamp(186.02, 1.9, -34, E, { kind: 'rust' }); pool(195, -32.5, 2.6); pool(188, -31, 1.8); loot(197, -34.4, .7); grave(196.6, -36); floor('cobble', 187, -36.5, 197, -36.5, 3.2); floor('cobble', 187, -31.5, 197, -31.5, 3.2);

  // Under the clinic: three trolleys, straps undone on one.
  thing('tun_gurney', -194.6, 36.8, .12); thing('tun_gurney', -196.4, 36.2, -.05); thing('tun_gurney', -190.4, 38.6, 1.9); thing('tun_shoes', -196.1, 39.65, N, 0, .92); lamp(-193, 2.46, 35.4, S, { up: true, kind: 'green', sure: true }); lamp(-197.98, 1.9, 34.2, E, { kind: 'rust', sure: true }); pool(-191, 35.5, 2.4); loot(-197, 38.9, .75); grave(-187.2, 38.6);

  // Under the baths: the boilers, cold; coal; steps to a yard flap that will not lift.
  thing('tun_boiler', -194.6, 173.6, N); thing('tun_boiler', -191.4, 173.6, N); thing('tun_coal', -187.6, 166.2, .4); thing('tun_steps', -189.2, 165.6, S); moon(-189.2, 166.6, 2.4, 5, .5); thing('tun_crates', -196.9, 168.4, E); lamp(-197.98, 1.95, 171, E, { kind: 'rust', sure: true }); lamp(-190, 2.46, 169, S, { up: true, kind: 'green' }); pool(-190, 170, 2.8); pool(-194, 167.5, 2); loot(-197.2, 175, .7); grave(-187.4, 170.6); fuse('baths', -186.02, 170, W);

  // Under the arcade: its lumber.
  thing('tun_reels', 95.3, 86.6, E); thing('tun_crates', 104.4, 90.8, .2); thing('tun_pram', 98.4, 85.2, .7); thing('tun_shoes', 99.5, 91.62, N); thing('tun_seats', 104.6, 88.6, W); fuse('arcade', 100, 84.02, S); lamp(102.3, 1.9, 84.02, S, { kind: 'rust', sure: true }); lamp(98, 2.46, 89, S, { up: true, kind: 'green' }); pool(100.5, 88.5, 2.6); loot(95, 90.8, .5); grave(103.6, 85.8);

  // Under the waterworks: two pumps, their floor awash.
  thing('tun_pump', 326.6, -61.4, N); thing('tun_pump', 334.8, -65.8, W); thing('tun_reels', 323.6, -59.2, E); thing('tun_crates', 336.8, -59.4, N); fuse('waterworks', 328, -69.98, S); lamp(330.6, 1.9, -69.98, S, { kind: 'rust', sure: true, reach: 16, power: 1.65 }); lamp(330, 2.46, -63, S, { up: true, kind: 'green', sure: true, reach: 16 }); lamp(337.98, 1.9, -61.2, W, { kind: 'rust' }); pool(330, -65, 3.6); pool(334, -61, 3); pool(326, -67, 2.4); loot(337, -69, .7); grave(323.4, -64.2); grave(332, -60);

  // Under the school: the shelter, flooded, its bunks made up. Walls across it keep a blast, and a look, from going far.
  for (let x = -209; x < -172; x += 5) pool(x, -170, 5.2, 1, .2);
  for (let i = 0; i < 16; i++) { const x = -210.6 + i * 2.24, r = P.hash(i, 3, 77, 5); if (Math.abs(x + 200) > 2.6 && Math.abs(x + 187) > 1.6) thing(r < .3 ? 'tun_bunk_b' : 'tun_bunk', x, -167.02, N); if (Math.abs(x + 195) > 1.4 && Math.abs(x + 179) > 1.4 && Math.abs(x + 210) > 1.2 && Math.abs(x + 206) > 1.6) thing(r > .74 ? 'tun_bunk_b' : 'tun_bunk', x, -172.98, S); }
  thing('tun_shl_wall', -195, -171.4, E); thing('tun_shl_wall', -187, -168.6, E); thing('tun_shl_wall', -179, -171.4, E); thing('tun_bench', -206, -173.2, S); fuse('school', -210, -173.48, S);
  lamp(-208, 1.95, -173.46, S, { kind: 'rust', sure: true, reach: 14, power: 1.65 }); lamp(-203.5, 2.55, -170, E, { up: true, kind: 'green' }); lamp(-191, 2.55, -170, E, { up: true, kind: 'rust', sure: true }); lamp(-183, 2.55, -170, E, { up: true, kind: 'green' }); lamp(-174.4, 2.55, -170, E, { up: true, kind: 'rust' }); thing('tun_tally', -211.98, -169.2, E, .1); loot(-193.4, -171.4, .8); grave(-210.6, -170); grave(-190.4, -169); grave(-182.6, -171);

  // Under the station: a platform no train has stood at. The shoes are still in their row along its edge.
  for (let x = 48; x < 84; x += 5) pool(x, -220.4, 3.6, 1, .3); for (const x of [51, 58.4, 73.5]) thing('tun_shoes', x, -223.15, S, .965); thing('tun_shl_wall', 62.6, -221.75, E); thing('tun_shl_wall', 71.6, -219, E); thing('tun_bench', 55.2, -225.6, S, .955); thing('tun_bench', 80.6, -225.6, S, .955); thing('tun_coats', 63.8, -226.02, S, .95, .98); thing('tun_pram', 67.6, -224, 1.1, .955);
  fuse('station', 57, -217.92, N); lamp(59.6, 2, -217.9, N, { kind: 'rust', sure: true, reach: 18, power: 2.4 }); lamp(47, 2.7, -225.98, S, { kind: 'green', sure: true, reach: 18, power: 2.4 }); lamp(65.8, 2.75, -226, S, { kind: 'green', sure: true, reach: 18, power: 2.4 }); lamp(81.4, 2.7, -225.98, S, { kind: 'rust', reach: 17, power: 1.65 }); lamp(74, 2, -217.9, N, { kind: 'green', reach: 16 }); loot(70, -219, .8); loot(46.4, -219.4, .4); grave(50, -220); grave(66, -220); grave(79, -220);

  // Counted on the walls, here and there along the ways, and somebody's coats.
  TUNNELS.items.filter(i => i.way && /_(sew|gal|sub)_a$/.test(i.part)).forEach((it, n) => { if (n % 4 !== 1) return; const k = it.way.kind, l = left(it.yaw), o = k === 'sew' ? 1.56 : k === 'gal' ? 1.29 : 1.485; if (k !== 'gal') thing('tun_tally', it.x - l[0] * o, it.z - l[1] * o, it.yaw + Math.PI / 2, -.35); else thing('tun_shoes', it.x - l[0] * 1.02, it.z - l[1] * 1.02, it.yaw + Math.PI / 2); });

  P.land('under', { name: 'Under the town', ground: { yard: 1, grass: 0, wet: .42 }, make(b) { const l = DEALT.get(b.bx * 1024 + b.bz); if (l) for (const d of l) d.fn(b, d.x, d.z); } });

  /* ================================================================ the ways down */
  // Above: an open manhole behind its barriers, a cellar flap in the pavement, a steel lid on its curb: each in a street, over
  // the ladder it leads to, where nothing else is in any run. yaw, here and at `down`: as a part's, 0 looks south.
  const HATCHES = {
    forge: { kind: 'manhole', x: -117.5, z: 3.5, yaw: S }, tram: { kind: 'manhole', x: 252, z: -3.5, yaw: N }, high: { kind: 'flap', x: 7, z: -208, yaw: W }, market: { kind: 'flap', x: 152, z: 7, yaw: S },
    bank: { kind: 'manhole', on: 'z', side: 1 }, lane: { kind: 'manhole', on: 'z', side: -1 }, arches: { kind: 'manhole', on: 'x', side: -1 }, crossing: { kind: 'trap', on: 'x', side: 1, kerb: true }, gate: { kind: 'trap', on: 'x', side: -1, kerb: true }
  };
  const PART = { manhole: 'tun_hatch_man', flap: 'tun_hatch_flap', trap: 'tun_hatch_trap' }, BULB = { manhole: [.62, 1.2, -1.12], flap: [-.52, .2, -.98], trap: [.74, .28, .74] };   // (where the works' lamp stands on each)
  for (const [id, h] of Object.entries(HATCHES)) {
    const l = TUNNELS.ladders[id]; let { x, z, yaw } = h;
    if (h.on) {
      // (in its lane, or on its pavement: beside the middle of the street it is named after, abreast of the ladder)
      const along = h.on === 'z' ? l.z : l.x, k = Math.round((h.on === 'z' ? l.x : l.z) / BLOCK), s = P.street(h.on, k, Math.floor(along / BLOCK)), half = s ? s.half : 3.5, off = P.line(h.on, k)(along) + h.side * (h.kerb ? half + 1.15 : half - 1.5);
      if (h.on === 'z') { x = off; z = along; yaw = h.side > 0 ? E : W; } else { x = along; z = off; yaw = h.side > 0 ? S : N; }
    }
    const o = left(l.yaw), d = l.w - .85, down = Object.freeze({ x: l.x + o[0] * d, z: l.z + o[1] * d + UNDER, yaw: l.yaw });
    P.spot('hatch', { x, z, yaw, kind: h.kind, down, id }); P.landmark({ id: 'hatch_' + id, x, z, r: 2.5, clear: 2, build(b) { b.add(PART[h.kind], 0, 0, yaw); const [p, y, q] = BULB[h.kind], c = Math.cos(yaw), s = Math.sin(yaw); b.lamp(p * c + q * s, y, q * c - p * s, [1, .46, .1], .16, { id: 'hatch:' + id, group: 'hatch', reach: 7, power: .6, live: 1 }); } });
  }
  return Object.assign(P, { TUNNELS });
});
