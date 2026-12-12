/* Multi-touch input for The Hollow. The game remains the single owner of gameplay state.
   Phone comforts (all optional, see setOptions):
   - floating move stick: it centres wherever the left thumb lands in the lower left, and goes home on release;
   - auto sprint: pushing the stick past its ring, forwards, sprints until the thumb comes back in;
   - drag to look from FIRE and AIM: the right thumb can keep firing while it turns the view;
   - weapon wheel: a long press on WEAPON shows every gun carried; slide onto one and let go (a tap still cycles);
   - vibration on supporting phones (haptic()), fullscreen and a landscape lock on Play (immersive()),
     a dismissible "turn sideways" hint in portrait, and no pinch, double-tap zoom or page scroll while playing. */
(function (global) {
  'use strict';

  const ICONS = {
    fire: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1.5"/>',
    jump: '<path d="m5 11 7-7 7 7M12 4v14M5 21h14"/>',
    crouch: '<circle cx="13" cy="4" r="2"/><path d="m12 8-4 5 5 2 3 6m-3-6H6l-3 6m9-13 4 4h5"/>',
    interact: '<path d="M8 12V6a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v9-5a2 2 0 0 1 4 0v7c0 5-3 7-7 7-3 0-5-2-7-5l-3-5a2 2 0 0 1 3-2l2 2"/>',
    reload: '<path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/>',
    sprint: '<circle cx="15" cy="4" r="2"/><path d="m12 8 4 4h5m-9-4-4 5-5 1m9-2 1 5 5 4m-7-8-3 6-5 2"/>',
    torch: '<path d="m8 9 3-3 7 7-3 3-7-7Zm1 1-5 5a2 2 0 0 0 3 3l5-5m2-11 2 3m5 1-3 2m4 4-3 1"/>',
    weapon: '<path d="M3 9h14l4 3h-5l-2 3H8l-2 5H3l2-7H3V9Zm9 6v4h3l1-5M1 9h2m14 0V7"/>',
    aim: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/><circle cx="12" cy="12" r="4"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
    decoy: '<path d="m9 9 2-4h4l1 5 4 8c1 2-1 3-3 3H9c-2 0-4-1-3-3l3-9Zm2-4V2h4v3M9 13h9"/>',
    map: '<path d="m3 5 6-3 6 3 6-3v17l-6 3-6-3-6 3V5Zm6-3v17m6-14v17"/>',
    laser: '<circle cx="12" cy="12" r="2.6"/><path d="M12 1.5v5.5m0 10v5.5M1.5 12H7m10 0h5.5M4.6 4.6l3.6 3.6m7.6 7.6 3.6 3.6m0-14.8-3.6 3.6m-7.6 7.6-3.6 3.6"/>',
    melee: '<path d="M4 20 15 9m-3-3 6-3 3 3-3 6m-6-6 6 6M3 17l4 4"/>',
    grenade: '<circle cx="11" cy="14" r="6.5"/><path d="M9 7.5V5h5v2.5M14 5l4-2.5M17 6.5l3 1"/>',
    seat: '<path d="M7 3v10h9l2 8M7 13l-2 8M7 9h6"/><circle cx="17" cy="5" r="2"/>'
  };
  const HOLD_ACTIONS = new Set(['fire', 'aim', 'sprint', 'crouch']);
  // Dragging a finger that holds one of these also turns the view.
  const LOOK_DRAG = new Set(['fire', 'aim']);
  // A pointer id no real pointer uses: auto sprint holds sprint under it.
  const AUTO_SPRINT_ID = -50;
  const WHEEL_DELAY = 320;
  // Vibration patterns (ms). A shot is a tick; a blow is a thump; a kill a firm knock.
  const HAPTICS = { fire: 9, heavy: 22, hit: 12, kill: [18, 30, 26], hurt: [55, 35, 70], pickup: 14, warn: [30, 60, 30] };

  function create(options) {
    options = options || {};
    const canvas = options.canvas || document.getElementById('game');
    const onAction = typeof options.onAction === 'function' ? options.onAction : function () {};
    const onLook = typeof options.onLook === 'function' ? options.onLook : function () {};
    const onMove = typeof options.onMove === 'function' ? options.onMove : function () {};
    const onSelectWeapon = typeof options.onSelectWeapon === 'function' ? options.onSelectWeapon : function () {};
    const settings = { floatingStick: true, autoSprint: true, dragLook: true, haptics: true, fullscreen: true };
    applySettings(options);
    const coarseMedia = global.matchMedia ? global.matchMedia('(pointer: coarse)') : null;
    const fineMedia = global.matchMedia ? global.matchMedia('(any-pointer: fine)') : null;
    const portraitMedia = global.matchMedia ? global.matchMedia('(orientation: portrait)') : null;
    let touch = !!((coarseMedia && coarseMedia.matches) || (navigator.maxTouchPoints > 0 && !(fineMedia && fineMedia.matches)));
    let active = false;
    let destroyed = false;
    let movePointer = null;
    let lookPointer = null;
    let moveCenter = { x: 0, y: 0, radius: 45 };
    let lookLast = { x: 0, y: 0 };
    let moveX = 0;
    let moveY = 0;
    let autoSprinting = false;
    let lasersShown = null, grenadeShown = null;
    let rotateDismissed = false;
    let rotateTimer = 0;
    let lastBuzz = 0;
    let arsenalKey = '';
    let arsenal = { names: [], owned: [], current: 0 };
    const wheel = { pointer: null, timer: 0, open: false, picked: -1 };
    const pressed = new Map();
    const actionPointers = new Map();
    const dragFrom = new Map();
    const toggled = new Map();
    const listeners = [];
    const buttons = {};
    const overlay = document.createElement('div');
    overlay.id = 'touchControls';
    overlay.hidden = true;
    overlay.setAttribute('aria-label', 'Touch game controls');
    overlay.innerHTML = '<div id="touchLook" aria-label="Drag to look around"><span class="touch-look-caption">Drag to look</span></div>' +
      '<div id="touchMove" role="group" aria-label="Movement joystick"><div class="joystick-base"><div class="joystick-ring"><div class="joystick-thumb"></div></div><span class="joystick-label">MOVE</span></div></div>' +
      '<div id="touchWheel" role="listbox" aria-label="Choose a weapon" hidden></div>' +
      '<button type="button" id="touchRotate" hidden>Turn your phone sideways for more room <span aria-hidden="true">×</span></button>';
    const lookZone = overlay.querySelector('#touchLook');
    const moveZone = overlay.querySelector('#touchMove');
    const base = overlay.querySelector('.joystick-base');
    const ring = overlay.querySelector('.joystick-ring');
    const thumb = overlay.querySelector('.joystick-thumb');
    const wheelEl = overlay.querySelector('#touchWheel');
    const rotateEl = overlay.querySelector('#touchRotate');

    const specs = [
      ['fire', 'Fire', 'Hold to fire, drag to aim'], ['jump', 'Jump', 'Jump'], ['crouch', 'Crouch', 'Hold to crouch'],
      ['interact', 'Use', 'Interact, close or lock a shelter'], ['reload', 'Reload', 'Reload weapon'],
      ['sprint', 'Sprint', 'Hold while moving to sprint'], ['torch', 'Torch', 'Toggle torch'],
      ['weapon', 'Weapon', 'Change weapon. Hold for every gun carried'], ['aim', 'Aim', 'Hold to aim'], ['pause', 'Pause', 'Pause and settings'],
      ['decoy', 'Decoy', 'Throw a noise decoy'], ['map', 'Map', 'Expand map'], ['laser', 'Laser', 'Fire a laser burst'],
      ['melee', 'Bash', 'Gun-butt bash'], ['grenade', 'Frag 2', 'Throw a grenade. Hold to change kind'],
      ['seat', 'Seat', 'Move to the next free seat']
    ];
    for (const [action, label, accessible] of specs) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'touch-button touch-' + action;
      button.setAttribute('aria-label', accessible);
      button.setAttribute('aria-pressed', 'false');
      if (HOLD_ACTIONS.has(action)) button.setAttribute('aria-description', 'Touch: hold. Keyboard or screen reader: activate to toggle.');
      button.dataset.action = action;
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[action] + '</svg><span>' + label + '</span>';
      overlay.appendChild(button);
      buttons[action] = button;
    }
    buttons.seat.hidden = true;
    document.body.appendChild(overlay);

    function applySettings(values) {
      for (const key of Object.keys(settings)) if (values && typeof values[key] === 'boolean') settings[key] = values[key];
    }

    function listen(target, name, callback, opts) {
      target.addEventListener(name, callback, opts);
      listeners.push([target, name, callback, opts]);
    }

    function setTouch(value) {
      touch = !!value;
      api.touch = touch;
      document.body.classList.toggle('touch-mode', touch);
      overlay.hidden = !touch || !active;
      document.documentElement.classList.toggle('touch-playing', touch && active);
      showRotateHint();
    }

    function reflectAction(action) {
      const held = !!(actionPointers.get(action) && actionPointers.get(action).size);
      if (!buttons[action]) return;
      buttons[action].classList.toggle('pressed', held);
      buttons[action].setAttribute('aria-pressed', String(toggled.has(action) ? toggled.get(action) : held));
    }

    function reflectToggle(action, value) {
      toggled.set(action, !!value);
      buttons[action].classList.toggle('is-on', !!value);
      reflectAction(action);
    }

    function setAction(action, isDown, pointerId) {
      let ids = actionPointers.get(action);
      if (!ids) { ids = new Set(); actionPointers.set(action, ids); }
      const wasDown = ids.size > 0;
      if (isDown) ids.add(pointerId);
      else ids.delete(pointerId);
      const isNowDown = ids.size > 0;
      reflectAction(action);
      if (wasDown !== isNowDown) onAction(action, isNowDown);
    }

    function capture(target, id) {
      try { target.setPointerCapture(id); } catch (_) { /* Cancellation may race capture. */ }
    }

    function release(target, id) {
      try { if (target.hasPointerCapture(id)) target.releasePointerCapture(id); } catch (_) {}
    }

    function emitMove(x, y) {
      if (x === moveX && y === moveY) return;
      moveX = x; moveY = y;
      onMove(x, y);
    }

    function setAutoSprint(on) {
      if (on === autoSprinting) return;
      autoSprinting = on;
      setAction('sprint', on, AUTO_SPRINT_ID);
    }

    function updateStick(event) {
      let x = (event.clientX - moveCenter.x) / moveCenter.radius;
      let y = (moveCenter.y - event.clientY) / moveCenter.radius;
      const length = Math.hypot(x, y);
      // Auto sprint: the thumb pushed out past the ring, within about 45 degrees of straight ahead. It lets go a little
      // further in, so the edge does not flicker.
      if (settings.autoSprint) {
        const ahead = length > 0 ? y / length : 0;
        if (!autoSprinting && length > 1.12 && ahead > .72) setAutoSprint(true);
        else if (autoSprinting && (length < .92 || ahead < .55)) setAutoSprint(false);
      }
      if (length > 1) { x /= length; y /= length; }
      thumb.style.transform = 'translate(' + (x * moveCenter.radius * .76).toFixed(1) + 'px,' + (-y * moveCenter.radius * .76).toFixed(1) + 'px)';
      // Soft dead zone, but retain analog speed outside it.
      const clamped = Math.min(length, 1);
      if (clamped < .1) emitMove(0, 0);
      else { const scale = (clamped - .1) / .9 / clamped; emitMove(x * scale, y * scale); }
    }

    function stopMove() {
      const id = movePointer;
      movePointer = null;
      thumb.style.transform = 'translate(0px,0px)';
      base.style.transform = '';
      moveZone.classList.remove('is-moving');
      setAutoSprint(false);
      emitMove(0, 0);
      if (id !== null) release(moveZone, id);
    }

    function closeWheel() {
      clearTimeout(wheel.timer);
      wheel.timer = 0; wheel.open = false; wheel.picked = -1;
      wheelEl.hidden = true;
      buttons.weapon.classList.remove('wheel-open');
    }

    function releaseAll() {
      stopMove();
      const id = lookPointer;
      lookPointer = null;
      if (id !== null) release(lookZone, id);
      if (wheel.pointer !== null) { const w = wheel.pointer; wheel.pointer = null; release(buttons.weapon, w); buttons.weapon.classList.remove('pressed'); }
      closeWheel();
      dragFrom.clear();
      // Empty before releasing capture: lostpointercapture may fire synchronously.
      const items = Array.from(pressed.entries());
      pressed.clear();
      for (const [pointerId, action] of items) { setAction(action, false, pointerId); if (buttons[action]) release(buttons[action], pointerId); }
    }

    function accept(event) {
      if (!active || destroyed || (event.pointerType === 'mouse' && !touch)) return false;
      if (!touch && event.pointerType !== 'mouse') setTouch(true);
      event.preventDefault();
      event.stopPropagation();
      return true;
    }

    /* ---- move stick ---- */
    listen(moveZone, 'pointerdown', function (event) {
      if (!accept(event) || movePointer !== null) return;
      const home = ring.getBoundingClientRect();
      const radius = Math.max(30, home.width * .5);
      let cx = home.left + home.width / 2, cy = home.top + home.height / 2;
      if (settings.floatingStick) {
        // The ring comes to the thumb, kept whole inside the stick's area.
        const zone = moveZone.getBoundingClientRect(), r = home.width / 2;
        const tx = Math.min(Math.max(event.clientX, zone.left + r), Math.max(zone.left + r, zone.right - r));
        const ty = Math.min(Math.max(event.clientY, zone.top + r), Math.max(zone.top + r, zone.bottom - r));
        base.style.transform = 'translate(' + (tx - cx).toFixed(1) + 'px,' + (ty - cy).toFixed(1) + 'px)';
        cx = tx; cy = ty;
      }
      moveCenter = { x: cx, y: cy, radius };
      movePointer = event.pointerId;
      moveZone.classList.add('is-moving');
      capture(moveZone, movePointer);
      updateStick(event);
    });
    listen(moveZone, 'pointermove', function (event) {
      if (event.pointerId !== movePointer || !active) return;
      event.preventDefault(); updateStick(event);
    });
    function endMove(event) { if (event.pointerId === movePointer) stopMove(); }
    listen(moveZone, 'pointerup', endMove);
    listen(moveZone, 'pointercancel', endMove);
    listen(moveZone, 'lostpointercapture', endMove);

    /* ---- look ---- */
    listen(lookZone, 'pointerdown', function (event) {
      if (!accept(event) || lookPointer !== null) return;
      lookPointer = event.pointerId;
      lookLast = { x: event.clientX, y: event.clientY };
      capture(lookZone, lookPointer);
    });
    listen(lookZone, 'pointermove', function (event) {
      if (event.pointerId !== lookPointer || !active) return;
      event.preventDefault();
      const dx = event.clientX - lookLast.x;
      const dy = event.clientY - lookLast.y;
      lookLast = { x: event.clientX, y: event.clientY };
      if (Math.abs(dx) + Math.abs(dy) > 0) { onLook(dx, dy); overlay.classList.add('has-looked'); }
    });
    function endLook(event) {
      if (event.pointerId !== lookPointer) return;
      lookPointer = null;
      release(lookZone, event.pointerId);
    }
    listen(lookZone, 'pointerup', endLook);
    listen(lookZone, 'pointercancel', endLook);
    listen(lookZone, 'lostpointercapture', endLook);

    /* ---- weapon wheel ---- */
    function renderWheel() {
      const items = [];
      arsenal.names.forEach(function (name, i) { if (arsenal.owned[i]) items.push(i); });
      wheelEl.innerHTML = '';
      items.forEach(function (i, n) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'wheel-item' + (i === arsenal.current ? ' is-current' : '');
        item.dataset.weapon = String(i);
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(i === arsenal.current));
        item.innerHTML = '<b>' + (i + 1) + '</b><span></span>';
        item.querySelector('span').textContent = arsenal.names[i];
        item.style.setProperty('--n', String(n));
        wheelEl.appendChild(item);
      });
      wheelEl.style.setProperty('--count', String(items.length));
      return items.length;
    }
    function openWheel() {
      wheel.timer = 0;
      if (!active || renderWheel() < 2) return;
      wheel.open = true; wheel.picked = -1;
      wheelEl.hidden = false;
      buttons.weapon.classList.add('wheel-open');
      haptic('pickup');
    }
    function wheelPick(event) {
      const el = document.elementFromPoint(event.clientX, event.clientY);
      const item = el && el.closest ? el.closest('.wheel-item') : null;
      const index = item ? Number(item.dataset.weapon) : -1;
      if (index !== wheel.picked) {
        wheel.picked = index;
        for (const node of wheelEl.children) node.classList.toggle('is-picked', Number(node.dataset.weapon) === index);
      }
    }
    listen(buttons.weapon, 'pointerdown', function (event) {
      if (!accept(event) || wheel.pointer !== null) return;
      wheel.pointer = event.pointerId;
      capture(buttons.weapon, event.pointerId);
      buttons.weapon.classList.add('pressed');
      wheel.timer = setTimeout(openWheel, WHEEL_DELAY);
    });
    listen(buttons.weapon, 'pointermove', function (event) {
      if (event.pointerId !== wheel.pointer || !wheel.open) return;
      event.preventDefault(); wheelPick(event);
    });
    function endWeapon(event) {
      if (event.pointerId !== wheel.pointer) return;
      wheel.pointer = null;
      buttons.weapon.classList.remove('pressed');
      release(buttons.weapon, event.pointerId);
      if (event.type !== 'pointerup') { closeWheel(); return; }
      if (wheel.open) { wheelPick(event); const picked = wheel.picked; closeWheel(); if (picked >= 0 && picked !== arsenal.current) onSelectWeapon(picked); return; }
      closeWheel();
      // A tap: the next gun carried.
      onAction('weapon', true); onAction('weapon', false);
    }
    listen(buttons.weapon, 'pointerup', endWeapon);
    listen(buttons.weapon, 'pointercancel', endWeapon);
    listen(buttons.weapon, 'lostpointercapture', endWeapon);

    /* ---- buttons ---- */
    for (const [index, [action, button]] of Object.entries(buttons).entries()) {
      const assistivePointer = -100 - index;
      if (action !== 'weapon') {
        listen(button, 'pointerdown', function (event) {
          if (!accept(event)) return;
          pressed.set(event.pointerId, action);
          if (LOOK_DRAG.has(action)) dragFrom.set(event.pointerId, { x: event.clientX, y: event.clientY, moving: false });
          capture(button, event.pointerId);
          setAction(action, true, event.pointerId);
        });
        if (LOOK_DRAG.has(action)) listen(button, 'pointermove', function (event) {
          const from = dragFrom.get(event.pointerId);
          if (!from || pressed.get(event.pointerId) !== action || !active || !settings.dragLook) return;
          event.preventDefault();
          const dx = event.clientX - from.x, dy = event.clientY - from.y;
          // A few pixels of slack so a thumb resting on FIRE does not shake the view.
          if (!from.moving && Math.abs(dx) + Math.abs(dy) < 5) return;
          from.moving = true; from.x = event.clientX; from.y = event.clientY;
          onLook(dx, dy);
        });
        const endButton = function (event) {
          if (pressed.get(event.pointerId) !== action) return;
          pressed.delete(event.pointerId);
          dragFrom.delete(event.pointerId);
          setAction(action, false, event.pointerId);
          release(button, event.pointerId);
        };
        listen(button, 'pointerup', endButton);
        listen(button, 'pointercancel', endButton);
        listen(button, 'lostpointercapture', endButton);
      }
      // Screen readers activate via click, without a preceding pointer event.
      listen(button, 'click', function (event) {
        event.preventDefault(); event.stopPropagation();
        if (!active || event.detail !== 0) return;
        // A same-task true/false pulse is never observed by a frame-based game.
        // Accessible activation toggles sustained actions until activated again.
        if (HOLD_ACTIONS.has(action)) {
          const down = !pressed.has(assistivePointer);
          if (down) pressed.set(assistivePointer, action);
          else pressed.delete(assistivePointer);
          setAction(action, down, assistivePointer);
        } else { onAction(action, true); onAction(action, false); }
      });
      listen(button, 'keydown', function (event) {
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      });
    }
    // A second finger can also simply tap a gun on the open wheel.
    listen(wheelEl, 'pointerdown', function (event) {
      const item = event.target.closest('.wheel-item');
      if (!item || !active) return;
      event.preventDefault(); event.stopPropagation();
      const index = Number(item.dataset.weapon);
      closeWheel();
      if (index !== arsenal.current) onSelectWeapon(index);
    });

    /* ---- turn sideways hint ---- */
    function showRotateHint() {
      const want = touch && active && !rotateDismissed && !!(portraitMedia && portraitMedia.matches);
      if (want === !rotateEl.hidden) return;
      rotateEl.hidden = !want;
      clearTimeout(rotateTimer);
      if (want) rotateTimer = setTimeout(function () { rotateEl.hidden = true; }, 7000);
    }
    listen(rotateEl, 'pointerdown', function (event) {
      event.preventDefault(); event.stopPropagation();
      rotateDismissed = true; rotateEl.hidden = true; clearTimeout(rotateTimer);
    });
    if (portraitMedia && portraitMedia.addEventListener) listen(portraitMedia, 'change', showRotateHint);

    /* ---- haptics, fullscreen ---- */
    function haptic(kind) {
      if (!settings.haptics || !touch || destroyed || typeof navigator.vibrate !== 'function') return false;
      const pattern = HAPTICS[kind] !== undefined ? HAPTICS[kind] : kind;
      if (!(typeof pattern === 'number' || Array.isArray(pattern))) return false;
      const now = Date.now();
      // Automatic fire should tick, not buzz continuously.
      if (kind === 'fire' && now - lastBuzz < 70) return false;
      lastBuzz = now;
      try { return navigator.vibrate(pattern) !== false; } catch (_) { return false; }
    }
    // Called from a tap (Play, Continue, Resume): fullscreen hides the browser bars; Android can then lock landscape.
    // iPhone Safari has neither for a page: there, Add to Home Screen gives the full screen.
    function immersive() {
      if (!touch || !settings.fullscreen || destroyed) return false;
      const root = document.documentElement;
      const full = document.fullscreenElement || document.webkitFullscreenElement;
      const request = root.requestFullscreen || root.webkitRequestFullscreen;
      const lock = function () {
        try { const o = global.screen && global.screen.orientation; if (o && o.lock) { const p = o.lock('landscape'); if (p && p.catch) p.catch(function () {}); } } catch (_) {}
      };
      if (full || !request) { if (full) lock(); return !!full; }
      try {
        const p = request.call(root, { navigationUI: 'hide' });
        if (p && p.then) p.then(lock, function () {});
        else lock();
      } catch (_) { return false; }
      return true;
    }

    /* ---- page guards while playing ---- */
    listen(overlay, 'contextmenu', function (event) { event.preventDefault(); });
    listen(overlay, 'touchstart', function (event) { if (active) event.preventDefault(); }, { passive: false });
    // No page scroll, pull-to-refresh, pinch or double-tap zoom while the game is under the fingers.
    listen(document, 'touchmove', function (event) {
      if (active && touch && event.cancelable && !(event.target.closest && event.target.closest('.screen, #voice'))) event.preventDefault();
    }, { passive: false });
    for (const name of ['gesturestart', 'gesturechange', 'gestureend']) listen(document, name, function (event) { if (active && touch) event.preventDefault(); }, { passive: false });
    listen(document, 'dblclick', function (event) { if (active && touch) event.preventDefault(); }, { passive: false });
    listen(global, 'blur', releaseAll);
    listen(global, 'pagehide', releaseAll);
    listen(document, 'visibilitychange', function () { if (document.hidden) releaseAll(); });
    listen(global, 'resize', function () { releaseAll(); showRotateHint(); });
    // A hybrid laptop becomes touch-first only after a real touch on the game surface.
    if (canvas) listen(canvas, 'pointerdown', function (event) {
      if (event.pointerType === 'touch' && !touch) setTouch(true);
    });

    const api = {
      touch: touch,
      haptic: haptic,
      immersive: immersive,
      setOptions: function (values) { applySettings(values); if (!settings.autoSprint) setAutoSprint(false); },
      get options() { return Object.assign({}, settings); },
      get wheelOpen() { return wheel.open; },
      update: function (data) {
        if (destroyed) return;
        data = data || {};
        if (typeof data.active === 'boolean' && data.active !== active) {
          active = data.active;
          if (!active) releaseAll();
          overlay.hidden = !touch || !active;
          document.documentElement.classList.toggle('touch-playing', touch && active);
          showRotateHint();
        }
        if (typeof data.touch === 'boolean' && data.touch !== touch) { releaseAll(); setTouch(data.touch); }
        if ('torch' in data) reflectToggle('torch', data.torch);
        if ('torchOn' in data) reflectToggle('torch', data.torchOn);
        if ('mapExpanded' in data) reflectToggle('map', data.mapExpanded);
        if ('interact' in data) buttons.interact.classList.toggle('is-on', !!data.interact);
        if ('canInteract' in data) buttons.interact.classList.toggle('is-on', !!data.canInteract);
        if ('decoys' in data) buttons.decoy.setAttribute('aria-label', 'Throw a noise decoy, ' + data.decoys + ' remaining');
        if ('lasers' in data && data.lasers !== lasersShown) {
          lasersShown = data.lasers;
          buttons.laser.setAttribute('aria-label', 'Fire a laser burst, ' + data.lasers + ' remaining');
          buttons.laser.querySelector('span').textContent = 'Laser ' + data.lasers;
          buttons.laser.classList.toggle('is-empty', !data.lasers);
        }
        // seat: the seat held in a vehicle ('Seat 2/4'), or null when on foot (the button shows only in a vehicle).
        if ('seat' in data) {
          const hide = !data.seat;
          if (buttons.seat.hidden !== hide) buttons.seat.hidden = hide;
          if (data.seat && buttons.seat.dataset.shown !== data.seat) { buttons.seat.dataset.shown = data.seat; buttons.seat.querySelector('span').textContent = data.seat; buttons.seat.setAttribute('aria-label', data.seat + '. Move to the next free seat'); }
        }
        if ('melee' in data && buttons.melee.hidden !== !data.melee) buttons.melee.hidden = !data.melee;
        // grenade: { label: the kind in hand and how many, count: all carried } (null: no grenades in this build).
        if ('grenade' in data) {
          const g = data.grenade, hide = !g;
          if (buttons.grenade.hidden !== hide) buttons.grenade.hidden = hide;
          if (g && g.label !== grenadeShown) {
            grenadeShown = g.label;
            buttons.grenade.querySelector('span').textContent = g.label;
            buttons.grenade.setAttribute('aria-label', 'Throw a grenade, ' + g.label + '. Hold to change kind');
          }
          if (g) buttons.grenade.classList.toggle('is-empty', !g.count);
        }
        // weapons: { names: [short name per slot], owned: [bool per slot], current: index }
        if (data.weapons && Array.isArray(data.weapons.names)) {
          const w = data.weapons, key = w.current + '|' + w.names.length + '|' + (w.owned || []).map(Number).join('');
          if (key !== arsenalKey) {
            arsenalKey = key;
            arsenal = { names: w.names.slice(), owned: (w.owned || []).slice(), current: w.current | 0 };
            if (wheel.open) renderWheel();
          }
        }
        if (data.state && overlay.dataset.state !== data.state) {
          releaseAll();
          overlay.dataset.state = data.state;
        }
      },
      destroy: function () {
        if (destroyed) return;
        releaseAll(); destroyed = true; clearTimeout(rotateTimer);
        for (const [target, name, callback, opts] of listeners) target.removeEventListener(name, callback, opts);
        overlay.remove(); document.body.classList.remove('touch-mode'); document.documentElement.classList.remove('touch-playing');
      }
    };
    setTouch(touch);
    return api;
  }

  global.HollowControls = { create: create, HAPTICS: HAPTICS };
})(window);
