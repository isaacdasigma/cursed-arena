(function () {
  'use strict';
  const KEY = 'cursedArena.tutorial.v1';

  const steps = [
    { key: 'WASD', title: 'MOVE', text: 'Move your fighter around the arena.', codes: ['KeyW', 'KeyA', 'KeyS', 'KeyD'] },
    { key: 'LMB', title: 'LIGHT CHAIN', text: 'Click to swing. Click again to chain three hits.', mouse: 0 },
    { key: 'SPACE', title: 'DASH', text: 'Dash forward. Dash frames dodge a hit.', codes: ['Space'] },
    { key: 'SHIFT', title: 'BLOCK', text: 'Hold Shift to block. A block cuts damage but drains stamina.', codes: ['ShiftLeft', 'ShiftRight'] },
    { key: 'F', title: 'PARRY', text: 'Tap F in the wind-up. A parry stuns and opens a free hit.', codes: ['KeyF'] },
    { key: 'Q E R', title: 'SPECIALS', text: 'Press Q, E or R for your kit\'s special moves.', codes: ['KeyQ', 'KeyE', 'KeyR'] },
    { key: 'T', title: 'ULTIMATE', text: 'When the ultimate meter is full, press T.', codes: ['KeyT'] },
    { key: 'MOUSE · RMB · ESC', title: 'CAMERA AND PAUSE', text: 'The mouse turns, right mouse locks on, Escape pauses.', finish: true }
  ];

  function readDone() {
    try { return localStorage.getItem(KEY) === '1'; } catch (err) { return false; }
  }

  function markDone() {
    try { localStorage.setItem(KEY, '1'); } catch (err) { /* ignore */ }
  }

  const overlay = document.getElementById('tutorial-overlay');
  if (!overlay) return;
  const keyEl = document.getElementById('tutorial-key');
  const titleEl = document.getElementById('tutorial-title');
  const textEl = document.getElementById('tutorial-text');
  const dotsEl = document.getElementById('tutorial-dots');
  const skipBtn = document.getElementById('tutorial-skip');
  const nextBtn = document.getElementById('tutorial-next');
  let index = 0;
  let open = false;

  function render() {
    const step = steps[index];
    keyEl.textContent = step.key;
    titleEl.textContent = step.title;
    textEl.textContent = step.text;
    dotsEl.replaceChildren();
    for (let i = 0; i < steps.length; i++) {
      const dot = document.createElement('i');
      if (i === index) dot.className = 'on';
      if (i < index) dot.className = 'past';
      dotsEl.appendChild(dot);
    }
    nextBtn.classList.toggle('hidden', !step.finish);
  }

  function close() {
    if (!open) return;
    open = false;
    overlay.classList.add('hidden');
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('mousedown', onMouse);
    window.removeEventListener('contextmenu', onContext);
  }

  function finish() {
    markDone();
    close();
  }

  function next() {
    index++;
    if (index >= steps.length) finish();
    else render();
  }

  function onKey(event) {
    if (!open || event.repeat) return;
    const step = steps[index];
    if (!step || !step.codes) return;
    if (step.codes.indexOf(event.code) === -1) return;
    event.preventDefault();
    next();
  }

  function onMouse(event) {
    if (!open) return;
    const step = steps[index];
    if (!step || step.mouse == null) return;
    if (event.target && event.target.closest && event.target.closest('#tutorial-skip')) return;
    if (event.button !== step.mouse) return;
    event.preventDefault();
    next();
  }

  function onContext(event) {
    if (!open) return;
    event.preventDefault();
  }

  function start() {
    if (readDone()) return;
    if (!window.GAME || window.GAME.state !== 'select') return;
    try {
      if (new URLSearchParams(location.search).get('room')) return;
    } catch (err) { /* ignore */ }
    open = true;
    index = 0;
    overlay.classList.remove('hidden');
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onMouse);
    window.addEventListener('contextmenu', onContext);
    render();
  }

  skipBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    finish();
  });
  nextBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    finish();
  });

  window.setTimeout(start, 550);
})();
