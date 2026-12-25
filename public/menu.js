'use strict';
// Opening screens. The scene behind them is menuscene.js; here are the few things the page itself needs to do.

// Play and Multiplay are on screen before game.js has wired them. A click meanwhile is remembered and replayed once
// the game is ready (within a few seconds the browser still counts it as the player's gesture, so the pointer
// lock and audio start as usual); a first visit, which opens the name screen instead, drops it.
(() => {
  let queued = null;
  if (!window.HollowReady) {
    document.addEventListener('click', event => {
      if (window.HollowReady) return;
      const button = event.target instanceof Element && event.target.closest('#startDarkBtn, #coopBtn');
      if (!button) return;
      if (queued) queued.removeAttribute('aria-busy');
      queued = button;
      button.setAttribute('aria-busy', 'true');
    }, true);
    addEventListener('hollow:ready', () => {
      const button = queued;
      queued = null;
      if (!button) return;
      button.removeAttribute('aria-busy');
      const menu = document.getElementById('menu');
      if (menu && !menu.hidden && !button.hidden && !button.disabled) button.click();
    }, { once: true });
  }
})();

// iPhone Safari cannot hide its bars for a page; opened from the Home Screen the game has the whole screen.
(() => {
  if (!/iPhone|iPod/.test(navigator.userAgent) || navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return;
  const tip = document.createElement('button');
  tip.type = 'button'; tip.id = 'iosFull';
  tip.textContent = 'Share → Add to Home Screen  ×';
  tip.addEventListener('click', () => tip.remove());
  document.body.appendChild(tip);
})();

// Settings controls (pause menu). The real select, sliders and boxes stay in charge: game.js reads and writes them.
// The quality list gets a row of buttons, so every choice is on screen and one tap away; sliders fill up to their knob.
(() => {
  const quality = document.getElementById('settingsQuality'), pause = document.getElementById('pause');
  if (!quality || !pause) return;
  const row = document.createElement('span');
  row.className = 'choice'; row.setAttribute('aria-hidden', 'true');
  const buttons = Array.from(quality.options, option => {
    const button = document.createElement('span');
    button.textContent = option.textContent; button.dataset.value = option.value;
    row.appendChild(button);
    return button;
  });
  quality.classList.add('choice-source');
  quality.after(row);
  row.addEventListener('click', event => {
    const picked = event.target.closest('[data-value]');
    event.preventDefault();
    if (!picked || picked.dataset.value === quality.value) return;
    quality.value = picked.dataset.value;
    quality.dispatchEvent(new Event('input', { bubbles: true }));
    quality.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const sliders = Array.from(pause.querySelectorAll('input[type="range"]'));
  const sync = () => {
    for (const button of buttons) button.classList.toggle('on', button.dataset.value === quality.value);
    for (const slider of sliders) slider.style.setProperty('--at', (slider.value - slider.min) / (slider.max - slider.min));
  };
  pause.addEventListener('input', sync);
  new MutationObserver(sync).observe(pause, { attributes: true, attributeFilter: ['hidden'] });
  sync();
})();


// Levels: a strip of pictures over each level list. The real lists stay in charge (game.js fills and reads them, the
// keyboard and screen readers use them); a picture only picks from its list. game.js keeps the two lists the same.
(() => {
  const PICTURES = { 'The Eclipse': 'eclipse', 'Who is alive?': 'town', 'Blood Eclipse': 'blood', 'The Hollow Heart': 'heart' };
  const stamp = url => window.HollowStamp ? window.HollowStamp(url) : url;
  const strips = [];
  function build(select) {
    const row = document.createElement('span');
    row.className = 'levels'; row.setAttribute('aria-hidden', 'true');
    const cards = Array.from(select.options, option => {
      const card = document.createElement('span'), art = document.createElement('i'), small = document.createElement('small'), name = document.createElement('b');
      const alone = option.textContent === option.title;
      card.className = 'level'; card.dataset.value = option.value;
      small.textContent = alone ? 'One night' : option.textContent; name.textContent = option.title;
      const picture = alone ? 'night' : PICTURES[option.title];
      if (picture) art.style.backgroundImage = `url("${stamp('textures/menu/level-' + picture + '.webp')}")`;
      card.append(art, small, name); row.appendChild(card);
      return card;
    });
    select.classList.add('choice-source');
    select.after(row);
    row.addEventListener('click', event => {
      const card = event.target.closest('.level');
      event.preventDefault();
      if (!card || card.dataset.value === select.value) return;
      select.value = card.dataset.value;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    strips.push({ select, row, cards });
  }
  function sync() {
    for (const { select, row, cards } of strips) for (const card of cards) {
      const on = card.dataset.value === select.value;
      if (on === card.classList.contains('on')) continue;
      card.classList.toggle('on', on);
      if (on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: card.offsetLeft - (row.clientWidth - card.offsetWidth) / 2, behavior: 'smooth' });
    }
  }
  for (const select of document.querySelectorAll('.floor-pick select')) {
    const fill = () => { if (select.options.length && !select.classList.contains('choice-source')) { build(select); sync(); } };
    new MutationObserver(fill).observe(select, { childList: true });
    fill();
  }
  document.addEventListener('change', event => { if (event.target.matches('.floor-pick select')) sync(); });
  // A new host in a room gets the level the last one had picked, without a change event.
  const seen = new MutationObserver(sync);
  for (const id of ['menu', 'coop', 'coopStartRow']) { const node = document.getElementById(id); if (node) seen.observe(node, { attributes: true, attributeFilter: ['hidden'] }); }
})();
