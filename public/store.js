/* The score store. Nothing useful lies about on any map: a run starts with the sidearm, which never runs dry, and every
   creature pays for its death by how hard it is, the bosses by far the most. B opens the store over the running game, see
   through like the map, and those points buy guns and their rounds, grenades, health, armour, cars and helicopters. Health
   also comes back by itself, for nothing, when a boss is on its way.
     BOUNTY, bounty(kind, again)   what a creature pays; again: a boss that had got up once more
     MONSTERS[level], nameOf(kind) who walks a level, [kind, name], the easiest first
     COLUMNS, ITEMS                what is for sale, as it stands in the store
     offer(id, have, out)          what one press on a thing would do now
     create({ ... })               the store on the screen
   Everything up to create() is pure, shared with the tests and scripts/difficulty. ?store=0 brings the old rules back
   (guns, ammunition, medicine and cars lying about). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowStore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  /* ---------- what a creature pays ---------- */
  // By how much it takes, how fast it comes and what its blow costs. A head shot, a distant one and a chain of kills pay
  // more (chaos.js); a boss pays exactly this, to everybody who is there.
  const BOUNTY = Object.freeze({
    // The Eclipse
    zombie: 60, crawler: 70, skull: 70, ghoul: 100, burnt: 120, wraith: 120, stonewing: 140, fiend: 150, maw: 200, colossus: 1500,
    // the night town
    hound: 100, grinner: 140, lurker: 160, mimic: 200, brute: 2000,
    // Blood Eclipse
    shade: 60, eclipsed: 3000,
    // the Hollow Heart
    drowned: 110, ashen: 140, ringer: 160, mother: 5000,
    // the wards, and the one that follows
    shrieker: 100, stalker: 120, warden: 400, gravekeeper: 2500, follower: 1000
  });
  const BOSSES = Object.freeze(['colossus', 'brute', 'eclipsed', 'mother', 'gravekeeper']);
  const AGAIN = .2;    // of its price, when a boss that got up again falls again
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function bounty(kind, again = false) {
    const pays = has(BOUNTY, kind) ? BOUNTY[kind] : 100; return again ? Math.round(pays * AGAIN / 10) * 10 : pays;
  }
  const MONSTERS = Object.freeze({
    eclipse: [['zombie', 'Hollowed'], ['crawler', 'Fetch'], ['skull', 'Severed'], ['ghoul', 'Glutton'], ['burnt', 'Cinder'], ['wraith', 'Shroud'], ['stonewing', 'Mourner'], ['fiend', 'Seraph'], ['maw', 'Choir'], ['colossus', 'Congregation']],
    city: [['hound', 'Sewer Hound'], ['grinner', 'Grinner'], ['lurker', 'Lurker'], ['mimic', 'Mimic'], ['brute', 'Butcher']],
    ossuary: [['shade', 'Shade'], ['eclipsed', 'Eclipsed']],
    heart: [['drowned', 'Drowned'], ['ashen', 'Ashen'], ['ringer', 'Bellringer'], ['mother', 'Hollow Mother']],
    ward: [['crawler', 'Crawler'], ['shrieker', 'Shrieker'], ['stalker', 'Stalker'], ['warden', 'Warden']]
  });
  // What a creature is called: as the level it walks calls it, else as any does.
  function nameOf(kind, level) {
    for (const l of [level, ...Object.keys(MONSTERS)]) for (const [k, name] of MONSTERS[l] || []) if (k === kind) return name;
    return kind ? kind[0].toUpperCase() + kind.slice(1) : '';
  }

  /* ---------- what is for sale ---------- */
  // sort: gun | grenade | health | armor | laser | decoy | ride. most: how many of it one can carry.
  // A gun comes with a full magazine and `rounds` to spare, and from then on its place in the store sells another `rounds`
  // for `ammo`.
  // A price is the same on every level, and it is meant for many runs: money and guns stay with a player for good. So what one
  // keeps is dear (a won run pays about 25,000), the more so the more a gun does in a minute of shooting, and what is used up
  // costs what a few minutes of fighting bring in: a box of rounds a quarter or so of what the creatures it kills will pay.
  const gun = (name, price, rounds, ammo, say) => ({ sort: 'gun', name, price, rounds, ammo, say });
  const thing = (sort, name, price, most, say) => ({ sort, name, price, most, say });
  const ITEMS = Object.freeze({
    flare: gun('Flare pistol', 800, 8, 150, 'Sets one alight and draws the rest to it'),
    magnum: gun('Revolver', 1500, 36, 300, 'Six heavy rounds. Slow and sure'),
    nailgun: gun('Nail gun', 2000, 180, 300, 'Quiet and quick, for close work'),
    smg: gun('Submachine gun', 3000, 192, 400, 'Light and very fast. Fits a driver\'s hand'),
    coach: gun('Coach gun', 3000, 24, 400, 'Two barrels at once, from very near'),
    shotgun: gun('Pump shotgun', 3500, 30, 400, 'Clears whatever stands before you'),
    auto: gun('Auto shotgun', 22000, 48, 800, 'Twelve shells as fast as you hold it'),
    crossbow: gun('Crossbow', 2500, 20, 300, 'Without a sound. Take your bolts back'),
    rifle: gun('Carbine', 4500, 150, 500, 'Good at any distance'),
    marksman: gun('Marksman rifle', 6000, 25, 500, 'One round each, from far away'),
    barrett: gun('Anti-materiel rifle', 20000, 20, 900, 'Goes through three of them in a row'),
    flamer: gun('Flamethrower', 16000, 270, 700, 'Nine metres of burning fuel'),
    lmg: gun('Light machine gun', 20000, 300, 800, 'A hundred rounds before it needs you'),
    launcher: gun('Grenade launcher', 25000, 18, 1000, 'Six shells that burst where they land'),
    rpg: gun('Rocket launcher', 30000, 6, 1200, 'One rocket. Stand well back'),
    minigun: gun('Minigun', 45000, 450, 1200, 'Six barrels. Heavy to carry'),
    smoke: thing('grenade', 'Smoke', 200, 3, 'They lose you inside it'),
    flash: thing('grenade', 'Flashbang', 300, 3, 'Whatever sees it stands blind'),
    frag: thing('grenade', 'Frag grenade', 400, 4, 'Two seconds, then six metres of it'),
    fire: thing('grenade', 'Incendiary', 500, 3, 'The ground burns for nine seconds'),
    sticky: thing('grenade', 'Sticky bomb', 600, 3, 'Holds on to what it hits'),
    holy: thing('grenade', 'Saint\'s light', 1000, 2, 'They cannot stand in it'),
    laser: thing('laser', 'Laser burst', 1500, 5, 'Everything within eight metres, once'),
    health: thing('health', 'Health', 1500, 100, 'Back to a hundred, at once'),
    armor: thing('armor', 'Armour', 2000, 100, 'Takes the next hundred for you'),
    decoy: thing('decoy', 'Decoy', 200, 5, 'Makes a noise somewhere else'),
    pickup: thing('ride', 'Pickup truck', 3000, 0, 'Four seats, set down beside you'),
    scout: thing('ride', 'Scout helicopter', 7000, 0, 'Four seats and a door gun'),
    gunship: thing('ride', 'Gunship', 15000, 0, 'Nose gun and eight rockets')
  });
  for (const id of Object.keys(ITEMS)) { ITEMS[id].id = id; Object.freeze(ITEMS[id]); }
  // Six columns of at most six, the cheapest first, but for the last: what is wanted in a hurry stands on top there. 1 to 6 picks
  // a column, the next number the thing in it.
  const COLUMNS = Object.freeze([
    Object.freeze({ name: 'Small arms', ids: Object.freeze(['flare', 'magnum', 'nailgun', 'smg']) }),
    Object.freeze({ name: 'Shotguns', ids: Object.freeze(['coach', 'shotgun', 'auto']) }),
    Object.freeze({ name: 'Rifles', ids: Object.freeze(['crossbow', 'rifle', 'marksman', 'barrett']) }),
    Object.freeze({ name: 'Heavy', ids: Object.freeze(['laser', 'flamer', 'lmg', 'launcher', 'rpg', 'minigun']) }),
    Object.freeze({ name: 'Grenades', ids: Object.freeze(['smoke', 'flash', 'frag', 'fire', 'sticky', 'holy']) }),
    Object.freeze({ name: 'Kit and rides', ids: Object.freeze(['health', 'armor', 'decoy', 'pickup', 'scout', 'gunship']) })
  ]);
  const FULL = 2;      // boxes of spare rounds from which a gun takes no more

  // have: { purse, owned(id), spare(id) (rounds besides the magazine), count(id) (grenades, charges, decoys; health and
  // armour: how much of a hundred), ride(id): '' or why that one cannot be set down here }.
  // Writes into `out` and returns it:
  //   does   buy | rounds | full | no        price        need   points still missing (0: it can be had)
  function offer(id, have, out = {}) {
    const it = ITEMS[id]; out.id = id; out.does = 'buy'; out.price = 0; out.need = 0; out.why = ''; if (!it) { out.does = 'no'; return out; }
    out.price = it.price;
    if (it.sort === 'gun' && have.owned(id)) { out.price = it.ammo; out.does = have.spare(id) >= it.rounds * FULL ? 'full' : 'rounds'; }
    else if (it.sort === 'ride') { out.why = have.ride(id); if (out.why) out.does = 'no'; }
    else if (it.most && have.count(id) >= it.most) out.does = 'full';
    if (out.does === 'buy' || out.does === 'rounds') out.need = Math.max(0, out.price - have.purse);
    return out;
  }
  const sells = o => (o.does === 'buy' || o.does === 'rounds') && !o.need;
  // The cheapest gun, which is what the first hint waits for.
  const CHEAPEST = Math.min(...Object.values(ITEMS).filter(i => i.sort === 'gun').map(i => i.price));

  /* ---------- on the screen ---------- */
  // Three columns at either side and nothing in the middle, so that whoever comes can be seen coming; the view is neither
  // blurred nor stopped. All of it is made once, before a level is shown; after that only what has changed is written.
  // The mouse stays the game's own (locked to its canvas): while the store is open it moves a pointer of the store's (move,
  // press), and what lies under it is found from places measured when the store opened. A free mouse and a finger press the
  // things themselves. root: an empty element; guns: ids in the order of their pictures (textures/hud/guns.webp).
  const PICTURES = Object.freeze(['smoke', 'flash', 'frag', 'fire', 'sticky', 'holy', 'decoy', 'laser', 'armor', 'pickup', 'scout', 'gunship', 'health']);   // (scripts/hud/things.mjs)
  const count = n => String(Math.floor(n)).replace(/\B(?=(\d{3})+$)/g, ',');
  function create({ root, guns, onBuy, onClose }) {
    const doc = root.ownerDocument, view = doc.defaultView, offerNow = {}, tiles = new Map(), columns = [];
    const make = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; parent.appendChild(e); return e; };
    const button = (cls, parent, text) => { const b = make('button', cls, parent, text); b.type = 'button'; b.tabIndex = -1; return b; };
    const say = make('p', 'store-say', root), purse = make('span', 'store-purse', say), sayName = make('b', '', say), sayText = make('span', '', say);
    make('small', '', purse, 'Money'); const balance = make('b', '', purse, '0');
    const sides = [make('div', 'store-side', root), make('div', 'store-side store-right', root)];
    COLUMNS.forEach((c, i) => {
      const box = make('section', 'store-column', sides[i < COLUMNS.length / 2 ? 0 : 1]), head = make('h3', '', box);
      make('kbd', '', head, String(i + 1)); make('span', '', head, c.name); columns.push(box);
      c.ids.forEach((id, n) => {
        const el = button('store-tile', box), pic = make('i', 'store-pic', el), k = guns.indexOf(id), of = k < 0 ? 3 : 4, at = k < 0 ? PICTURES.indexOf(id) : k;
        el.dataset.id = id; if (k < 0) pic.classList.add('store-thing');
        pic.style.backgroundPosition = `${(at % 4) / 3 * 100}% ${Math.floor(at / 4) / of * 100}%`;
        make('kbd', '', el, String(n + 1)); make('span', 'store-name', el, ITEMS[id].name);
        tiles.set(id, { id, el, price: make('span', 'store-price', el), note: make('span', 'store-note', el), key: '', offer: null, box: null });
      });
    });
    const pays = make('ul', 'store-pays', root), shut = button('store-shut', root, 'Close'); make('kbd', '', shut, 'B');
    const pointer = make('i', 'store-pointer', root); pointer.hidden = true;
    let open = false, level = '', score = NaN, hot = null, column = -1, x = 0, y = 0;

    // What a thing under the pointer (or the last one pressed) is, and what is missing for it; without one, when health costs nothing.
    function tell() {
      const t = hot && tiles.get(hot), it = t && ITEMS[hot], o = t && t.offer;
      const name = t ? it.name : 'Free health', text = !t ? 'when a boss is on its way' : o && o.need ? count(o.need) + ' more needed' : o && o.why || (o && o.does === 'rounds' ? '+' + it.rounds + ' rounds' : it.say);
      if (sayName.textContent !== name) sayName.textContent = name; if (sayText.textContent !== text) sayText.textContent = text;
      say.classList.toggle('is-short', !!(o && (o.need || o.why)));
    }
    function hover(id) { if (id === hot) return; if (hot) tiles.get(hot).el.classList.remove('is-hot'); hot = id; if (hot) tiles.get(hot).el.classList.add('is-hot'); tell(); }
    function pick(i) { if (column >= 0) columns[column].classList.remove('is-picked'); column = i; if (i >= 0) columns[i].classList.add('is-picked'); root.classList.toggle('is-picking', i >= 0); }
    // have: as offer() takes it; where: the level (MONSTERS), whose creatures and what they pay stand along the bottom.
    function sync(have, where) {
      let changed = false;
      if (score !== have.purse) { score = have.purse; balance.textContent = count(Math.max(0, score)); }
      if (level !== where) {
        level = where; pays.textContent = '';
        for (const [kind, name] of MONSTERS[where] || []) { const li = make('li', BOSSES.includes(kind) ? 'is-boss' : '', pays, name); make('b', '', li, count(BOUNTY[kind])); }
      }
      for (const t of tiles.values()) {
        const it = ITEMS[t.id], o = offer(t.id, have, offerNow), carried = it.most ? have.count(t.id) : 0, owned = it.sort === 'gun' && have.owned(t.id);
        const key = o.does + o.price + '/' + o.need + '/' + carried + owned + o.why; if (t.key === key) continue;
        t.key = key; t.offer = { does: o.does, price: o.price, need: o.need, why: o.why }; changed = true;
        t.price.textContent = o.does === 'full' ? 'Full' : count(o.price);
        t.note.textContent = o.does === 'no' ? o.why : owned ? '+' + it.rounds + ' rounds' : carried ? (it.most === 100 ? Math.ceil(carried) + '%' : carried + ' of ' + it.most) : '';
        t.el.classList.toggle('is-off', o.does === 'full' || o.does === 'no'); t.el.classList.toggle('is-dear', o.need > 0); t.el.classList.toggle('is-owned', owned);
      }
      if (changed) tell();
    }
    function measure() { for (const t of tiles.values()) t.box = t.el.getBoundingClientRect(); }
    function under() { for (const t of tiles.values()) { const b = t.box; if (b && x >= b.left && x < b.right && y >= b.top && y < b.bottom) return t.id; } return null; }
    function place() { pointer.style.transform = `translate3d(${x}px,${y}px,0)`; }
    // locked: the mouse is the game's, so the store shows a pointer of its own.
    function toggle(on, locked = false) {
      if (on === open) return; open = on; pick(-1); hover(null); root.classList.toggle('on', on); root.setAttribute('aria-hidden', String(!on));
      pointer.hidden = !(on && locked); if (on) { tell(); measure(); x = Math.round(view.innerWidth / 2); y = Math.round(view.innerHeight / 2); place(); }
    }
    function move(dx, dy) {
      if (!open) return; if (pointer.hidden) pointer.hidden = false;
      x = Math.max(0, Math.min(view.innerWidth - 2, x + dx)); y = Math.max(0, Math.min(view.innerHeight - 2, y + dy)); place(); hover(under());
    }
    // A press where the store's pointer stands. Two numbers do the same: the column, then the thing in it.
    function press() { if (!open) return; const id = under(); if (id) onBuy(id); else { const b = shut.getBoundingClientRect(); if (x >= b.left && x < b.right && y >= b.top && y < b.bottom) onClose(); } }
    function digit(n) {
      if (column < 0) { if (n >= 1 && n <= COLUMNS.length) pick(n - 1); return; }
      const id = COLUMNS[column].ids[n - 1]; pick(-1); if (id) { hover(id); onBuy(id); }
    }
    // The thing answers a press: a warm flash when it was sold, a short shake when it was not.
    function answer(id, sold, motion = true) {
      const t = tiles.get(id); if (!t || !t.el.animate) return;
      if (sold) t.el.animate([{ backgroundColor: 'rgba(229, 176, 113, .8)' }, { backgroundColor: 'rgba(229, 176, 113, 0)' }], { duration: 420, easing: 'ease-out' });
      else if (motion) t.el.animate([{ transform: 'none' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }], { duration: 180 });
    }
    root.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('.store-tile'); hover(el ? el.dataset.id : null); });
    root.addEventListener('click', e => { const el = e.target.closest('.store-tile'); if (!open) return; if (!el) { onClose(); return; } hover(el.dataset.id); onBuy(el.dataset.id); });
    root.addEventListener('contextmenu', e => e.preventDefault());
    view.addEventListener('resize', () => { if (open) measure(); });
    root.setAttribute('aria-hidden', 'true');
    return Object.freeze({ toggle, sync, move, press, digit, answer, hover, get open() { return open; }, get hot() { return hot; }, get column() { return column; } });
  }

  return Object.freeze({ BOUNTY, BOSSES, AGAIN, MONSTERS, ITEMS, COLUMNS, PICTURES, FULL, CHEAPEST, bounty, nameOf, offer, sells, create });
});
