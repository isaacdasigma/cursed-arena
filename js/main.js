(function () {
  'use strict';
  const G = window.G;
  const CFG = G.CONFIG;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const canvas = document.getElementById('scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    const startBtn = document.getElementById('start-btn');
    if (startBtn) startBtn.disabled = true;
    const note = document.getElementById('select-note');
    if (note) note.textContent = 'This browser could not start WebGL. Turn on hardware acceleration in Chrome and reload.';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x070b16, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x152037, 30, 80);

  const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.1, 220);
  const arena = G.Arena.build(scene);
  const fx = new G.FX(scene);
  const ui = new G.UI();
  const audio = G.Audio;
  const portraits = G.Avatar.makePortraits(G.FIGHTERS);

  let player = null;
  let dummy = null;
  let ai = null;

  let pickId = null;
  let oppDef = null;

  let camYaw = 0;
  let camPitch = 0.42;
  let titleAngle = Math.PI * 0.18;

  const game = {
    state: 'select',
    time: 0,
    hitStop: 0,
    shake: 0,
    fovKick: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    parries: 0,
    damageDealt: 0,
    damageTaken: 0,
    lockOn: true,
    pointerLocked: false,
    everLocked: false,
    lockUnavailable: false,
    camSnap: true,
    aiEnabled: true,
    projectiles: [],
    koTimer: 0,
    winner: null,
    ultReadyAnnounced: false,
    arena, fx, ui, camera, scene, renderer,
    player: null,
    dummy: null,
    ai: null,
    projectileSeq: 0,
    remoteCombo: 0,
    remoteComboTimer: 0,
    remoteBest: 0,
    guestParries: 0,
    round: 1,
    roundsNeeded: 2,
    roundWins: { player: 0, dummy: 0 },
    matchOver: false,
    matchStats: { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 },
    matchGuestStats: { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 },
    hitsLanded: 0,
    biggestHit: 0,
    remoteHitsLanded: 0,
    remoteBiggestHit: 0,
    slowmo: 0,
    roundCardTimer: null
  };
  window.GAME = game;

  const net = G.Net;
  const online = {
    mode: 'ai',
    active: false,
    role: null,
    code: '',
    peer: false,
    left: false,
    started: false,
    halted: false,
    localReady: false,
    remoteReady: false,
    localPick: null,
    remotePick: null,
    localFighter: null,
    remoteFighter: null,
    phase: 'select',
    endSent: false,
    lastStateSent: 0,
    lastInputSent: 0,
    inputSeq: 0,
    actions: [],
    remoteInput: { dir: new THREE.Vector3(), block: false, at: 0 },
    lastRemoteSeq: -1,
    remoteCombo: 0,
    shownCombo: 0,
    projMeshes: new Map(),
    snapAt: 0,
    rematchLocal: false,
    rematchRemote: false,
    lastNote: ''
  };
  game.online = online;

  const input = new G.Input(canvas, game);

  /* ---------- selection ---------- */

  const PICK_KEY = 'cursedArena.fighter.v1';

  function readSavedPick() {
    try {
      const id = localStorage.getItem(PICK_KEY);
      return G.FIGHTER_BY_ID[id] ? id : null;
    } catch (e) {
      return null;
    }
  }

  function savePick(id) {
    try {
      localStorage.setItem(PICK_KEY, id);
    } catch (e) { /* file:// or private mode: keep playing without a saved pick */ }
  }

  function pickOpponent(id) {
    const others = G.FIGHTERS.filter((f) => f.id !== id);
    return others[Math.floor(Math.random() * others.length)];
  }

  function selectFighter(id) {
    if (!G.FIGHTER_BY_ID[id]) return false;
    if (online.mode === 'friend') {
      if (!online.peer) {
        ui.showHint('Wait for your friend to join first.', 'info');
        return false;
      }
      if (online.localReady) {
        ui.showHint('You are ready. Wait for the fight to start.', 'info');
        return false;
      }
      pickId = id;
      savePick(id);
      online.localPick = id;
      if (net.active) net.sendPick(id);
      oppDef = online.remotePick ? G.FIGHTER_BY_ID[online.remotePick] : null;
      refreshFriendSelect();
      return true;
    }

    pickId = id;
    savePick(id);
    oppDef = pickOpponent(id);
    ui.setSelectState(pickId, oppDef.id, true);
    ui.setFighters(G.FIGHTER_BY_ID[pickId], oppDef);
    return true;
  }

  function rerollOpponent() {
    if (online.mode === 'friend' || !pickId) return;
    oppDef = pickOpponent(pickId);
    ui.setSelectState(pickId, oppDef.id, true);
    ui.setFighters(G.FIGHTER_BY_ID[pickId], oppDef);
  }

  function readRoomParam() {
    try {
      const code = (new URLSearchParams(location.search).get('room') || '').trim();
      return /^\d{4}$/.test(code) ? code : '';
    } catch (err) {
      return '';
    }
  }

  function friendNote() {
    const own = G.FIGHTER_BY_ID[pickId];
    const other = online.remotePick ? G.FIGHTER_BY_ID[online.remotePick] : null;
    if (!online.peer) return 'Create or join a room. Both players pick and ready up.';
    if (online.localReady && online.remoteReady) return 'Both players are ready. Starting the fight...';
    if (online.localReady) return 'You are ready. Waiting for your friend...';
    if (online.remoteReady) return 'Your friend is ready. Pick a fighter, then press READY.';
    if (own && other) return 'Your pick: ' + own.name + '. Friend: ' + other.name + '. Press READY when you are set.';
    if (own) return 'Your pick: ' + own.name + '. Waiting for your friend to pick.';
    return 'Pick a fighter, then press READY.';
  }

  function refreshFriendSelect() {
    oppDef = online.remotePick ? G.FIGHTER_BY_ID[online.remotePick] : null;
    ui.setSelectState(pickId, online.remotePick, false, {
      online: true,
      localReady: online.localReady,
      disableStart: !online.peer,
      note: friendNote()
    });
    const cards = document.getElementById('fighter-cards');
    const showCards = online.peer;
    cards.classList.toggle('hidden', !showCards);
    ui.startBtn.classList.toggle('hidden', !showCards);
    ui.setReadyUI(online.localReady, online.remoteReady, true);
  }

  function clearOnlineSession() {
    online.active = false;
    online.peer = false;
    online.started = false;
    online.halted = false;
    online.localReady = false;
    online.remoteReady = false;
    online.remotePick = null;
    online.localFighter = null;
    online.remoteFighter = null;
    online.phase = 'select';
    online.endSent = false;
    online.lastStateSent = 0;
    online.lastInputSent = 0;
    online.inputSeq = 0;
    online.actions.length = 0;
    online.remoteInput.dir.set(0, 0, 0);
    online.remoteInput.at = 0;
    online.lastRemoteSeq = -1;
    online.remoteCombo = 0;
    online.shownCombo = 0;
    online.snapAt = 0;
    online.rematchLocal = false;
    online.rematchRemote = false;
    clearGuestProjectiles();
  }

  function leaveRoomLocal() {
    net.leaveRoom();
    clearOnlineSession();
    online.left = false;
    ui.setOnlineStrip(false);
    ui.setOnlineHud(false);
    ui.hideLeft();
    ui.hideKo();
    ui.hidePause();
    ui.hideCombo();
    ui.setLobby(false);
  }

  function setMode(mode) {
    if (online.active || net.connecting) leaveRoomLocal();
    else clearOnlineSession();
    online.mode = mode;
    online.left = false;
    ui.hideLeft();
    ui.hideKo();
    ui.hidePause();
    ui.hideCombo();
    ui.setOnlineHud(false);
    ui.setOnlineStrip(false);
    game.state = 'select';
    ui.showSelect();

    if (mode === 'ai') {
      ui.setMode('ai');
      ui.setOnlineTags(false);
      ui.setLobby(false);
      ui.startBtn.classList.remove('hidden');
      ui.rerollBtn.classList.remove('hidden');
      document.getElementById('fighter-cards').classList.remove('hidden');
      oppDef = pickOpponent(pickId);
      ui.setSelectState(pickId, oppDef.id, true);
      ui.setFighters(G.FIGHTER_BY_ID[pickId], oppDef);
      ui.showHint('Pick a fighter, then press ENTER THE ARENA.', 'info');
    } else {
      ui.setMode('friend');
      ui.setOnlineTags(true);
      ui.setOnlineStrip(false);
      ui.setLobby(true, 'create');
      ui.setLobbyError('');
      ui.startBtn.classList.add('hidden');
      ui.rerollBtn.classList.add('hidden');
      document.getElementById('fighter-cards').classList.add('hidden');
      ui.setSelectState(pickId, null, false, {
        online: true,
        disableStart: true,
        note: friendNote()
      });
      ui.showHint('Create a room or join one. Both players pick and ready up.', 'info');
    }
  }

  function copyText(text, button) {
    const done = () => {
      if (!button) return;
      const old = button.textContent;
      button.textContent = 'COPIED';
      setTimeout(() => { button.textContent = old; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => {
        ui.shareLink.select();
        try { document.execCommand('copy'); done(); } catch (err) { /* ignore */ }
      });
    } else {
      ui.shareLink.select();
      try { document.execCommand('copy'); done(); } catch (err) { /* ignore */ }
    }
  }

  function whenMqtt(callback) {
    let tries = 0;
    const check = () => {
      if (window.mqtt) { callback(); return; }
      tries++;
      if (tries > 40) {
        ui.setLobbyError('Online is unavailable. Check your connection.');
        ui.createRoomBtn.disabled = false;
        ui.joinRoomBtn.disabled = false;
        ui.createRoomBtn.textContent = 'CREATE ROOM';
        return;
      }
      setTimeout(check, 150);
    };
    check();
  }

  function friendCreate() {
    if (online.mode !== 'friend') return;
    if (online.active) leaveRoomLocal();
    clearOnlineSession();
    online.left = false;
    ui.setLobby(true, 'create');
    ui.setLobbyError('');
    ui.createRoomBtn.disabled = true;
    ui.joinRoomBtn.disabled = true;
    ui.createRoomBtn.textContent = 'CONNECTING...';
    whenMqtt(() => net.createRoom());
  }

  function friendJoin(code) {
    if (online.mode !== 'friend') return;
    const clean = String(code == null ? '' : code).trim();
    if (!/^\d{4}$/.test(clean)) {
      ui.setLobby(true, 'create');
      ui.setLobbyError('Enter a 4-digit room code.');
      ui.roomCodeInput.focus();
      return;
    }
    if (online.active) leaveRoomLocal();
    clearOnlineSession();
    online.mode = 'friend';
    online.left = false;
    ui.roomCodeInput.value = clean;
    ui.setOnlineTags(true);
    ui.setLobby(true, 'room', {
      code: clean,
      link: net.roomLink(clean),
      role: 'guest',
      status: 'Joining room...'
    });
    ui.createRoomBtn.disabled = true;
    ui.joinRoomBtn.disabled = true;
    whenMqtt(() => net.joinRoom(clean));
  }

  function onLobbyFailure(message) {
    online.active = false;
    online.peer = false;
    online.started = false;
    ui.setOnlineStrip(false);
    ui.setOnlineHud(false);
    ui.startBtn.classList.add('hidden');
    document.getElementById('fighter-cards').classList.add('hidden');
    ui.setLobby(true, 'create', { error: message });
    ui.roomCodeInput.value = online.code || ui.roomCodeInput.value;
    ui.createRoomBtn.disabled = false;
    ui.joinRoomBtn.disabled = false;
    ui.createRoomBtn.textContent = 'CREATE ROOM';
  }

  function onNetRoom(info) {
    online.active = true;
    online.role = info.role;
    online.code = info.code;
    online.peer = false;
    online.started = false;
    online.localReady = false;
    online.remoteReady = false;
    online.remotePick = null;
    online.lastRemoteSeq = -1;
    ui.roomCodeInput.value = info.code;
    ui.setOnlineTags(true);
    ui.setOnlineStrip(false);
    ui.setOnlineHud(false);
    ui.startBtn.classList.add('hidden');
    document.getElementById('fighter-cards').classList.add('hidden');
    ui.setLobby(true, 'room', {
      code: info.code,
      link: info.link,
      role: info.role,
      status: info.role === 'host' ? 'Waiting for a friend...' : 'Waiting for the host...'
    });
    ui.createRoomBtn.disabled = false;
    ui.joinRoomBtn.disabled = false;
    ui.createRoomBtn.textContent = 'CREATE ROOM';
    ui.showHint(
      info.role === 'host'
        ? 'Room ' + info.code + ' is open. Send the link to your friend.'
        : 'Joining room ' + info.code + '...',
      'info'
    );
  }

  function onPeerJoined() {
    if (!online.active) return;
    online.peer = true;
    online.started = false;
    online.localReady = false;
    online.remoteReady = false;
    online.remotePick = null;
    online.phase = 'select';
    online.localPick = pickId;
    ui.setLobby(false);
    ui.setOnlineTags(true);
    ui.setOnlineStrip(
      true,
      'ROOM ' + online.code + ' · YOU ARE ' + (online.role === 'host' ? 'HOST' : 'GUEST'),
      'FRIEND CONNECTED'
    );
    ui.setOnlineHud(false);
    net.sendPick(pickId);
    refreshFriendSelect();
    ui.showHint('Friend connected. Both pick a fighter, then press READY.', 'good');
  }

  function onRemotePick(fighter) {
    if (!G.FIGHTER_BY_ID[fighter]) return;
    online.remotePick = fighter;
    oppDef = G.FIGHTER_BY_ID[fighter];
    if (online.peer) refreshFriendSelect();
  }

  function onRemoteReady(fighter) {
    if (!online.active || !online.peer) return;
    if (G.FIGHTER_BY_ID[fighter]) {
      online.remotePick = fighter;
      oppDef = G.FIGHTER_BY_ID[fighter];
    }
    online.remoteReady = true;
    refreshFriendSelect();
    if (online.role === 'host') tryStartHost();
  }

  function onRemoteRematch() {
    if (!online.active || !online.peer) return;
    online.rematchRemote = true;
    ui.setRematchUI(online.rematchLocal, true, true);
    if (online.role === 'host' && online.rematchLocal) startOnlineNext();
  }

  function onRematchStart(msg) {
    if (online.role !== 'guest' || !online.active) return;
    const meta = msg || {};
    if (meta.reset) {
      game.round = 1;
      game.roundWins = { player: 0, dummy: 0 };
      game.matchStats = { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 };
      game.matchGuestStats = { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 };
      game.matchOver = false;
    } else if (meta.wins) {
      game.roundWins = { player: Number(meta.wins.guest) || 0, dummy: Number(meta.wins.host) || 0 };
      game.matchOver = false;
    }
    if (meta.round) game.round = Number(meta.round) || game.round;
    online.rematchLocal = false;
    online.rematchRemote = false;
    resetOnlineFight(true);
  }

  function onRemotePause() {
    if (game.state !== 'playing') return;
    game.pause(true);
    ui.showHint('Friend paused. Press Escape or Resume to continue.', 'info');
  }

  function onRemoteResume() {
    if (game.state !== 'paused') return;
    game.resume(true);
    ui.showHint('Friend resumed the fight.', 'info');
  }

  function onNetStatus(text) {
    if (ui.friendLobby && !ui.friendLobby.classList.contains('hidden')) {
      ui.setLobbyError(text);
    } else {
      ui.showHint(text, 'info');
    }
  }

  function onNetError(text) {
    if (online.started) {
      onOpponentLeft('Connection lost. Press Escape to go back.');
      return;
    }
    onLobbyFailure(text || 'Online connection failed. Try again.');
  }

  function onRoomFull() {
    onLobbyFailure('That room is full. Try another code.');
  }

  function onRoomNotFound() {
    onLobbyFailure('Room not found or closed. Check the code.');
  }

  function onOpponentLeft(reason) {
    if (online.left) return;
    const inFight = ['playing', 'ko', 'end', 'paused'].indexOf(game.state) !== -1;
    online.left = true;
    online.peer = false;
    online.halted = true;
    online.remoteReady = false;
    online.rematchLocal = false;
    online.rematchRemote = false;
    online.actions.length = 0;
    ui.hideKo();
    ui.hidePause();
    ui.hideCombo();
    ui.setOnlineHud(false);
    ui.setOnlineStrip(false);
    ui.showLeft(reason || 'Opponent left. Press Escape to go back.');
    if (inFight) game.state = 'left';
  }

  function backToFriendStart(message) {
    net.leaveRoom();
    clearOnlineSession();
    online.left = false;
    online.mode = 'friend';
    clearProjectiles();
    clearGuestProjectiles();
    clearFighters();
    fx.clear();
    game.state = 'select';
    ui.hideLeft();
    ui.hideKo();
    ui.hidePause();
    ui.hideCombo();
    ui.setOnlineHud(false);
    ui.setOnlineStrip(false);
    ui.showSelect();
    ui.setMode('friend');
    ui.setOnlineTags(true);
    ui.startBtn.classList.add('hidden');
    ui.rerollBtn.classList.add('hidden');
    document.getElementById('fighter-cards').classList.add('hidden');
    ui.setLobby(true, 'create', { error: message || 'Room closed. Create a new room or join another.' });
    ui.setSelectState(pickId, null, false, {
      online: true,
      disableStart: true,
      note: 'Create or join a new room. Your last fighter is still saved.'
    });
    ui.showHint('Create a room or join one. Both players pick and ready up.', 'info');
  }

  function leaveOnlineMatch(message) {
    backToFriendStart(message || 'You left the room. Create a new room or join another.');
  }

  ui.buildSelect(G.FIGHTERS, portraits, {
    onPick: selectFighter,
    onReroll: rerollOpponent,
    onStart: () => beginMatch()
  });

  pickId = readSavedPick() || G.FIGHTERS[0].id;
  oppDef = pickOpponent(pickId);
  ui.setSelectState(pickId, oppDef.id, true);
  ui.setFighters(G.FIGHTER_BY_ID[pickId], oppDef);
  ui.setOnlineTags(false);
  ui.setMode('ai');
  ui.setLobby(false);
  ui.setOnlineStrip(false);
  ui.setOnlineHud(false);
  ui.hideLeft();
  ui.setKoOnline(false);
  ui.showHint('Pick a fighter, then press ENTER THE ARENA.', 'info');

  net.init({
    room: onNetRoom,
    peer: onPeerJoined,
    full: onRoomFull,
    notfound: onRoomNotFound,
    error: onNetError,
    status: onNetStatus,
    left: onOpponentLeft,
    pick: onRemotePick,
    ready: onRemoteReady,
    start: onNetStart,
    input: onNetInput,
    state: onNetState,
    end: onNetEnd,
    rematch: onRemoteRematch,
    rematchStart: onRematchStart,
    pause: onRemotePause,
    resume: onRemoteResume
  });

  ui.modeAi.addEventListener('click', () => setMode('ai'));
  ui.modeFriend.addEventListener('click', () => setMode('friend'));
  ui.createRoomBtn.addEventListener('click', friendCreate);
  ui.joinRoomBtn.addEventListener('click', () => friendJoin(ui.roomCodeInput.value));
  ui.roomCodeInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      friendJoin(ui.roomCodeInput.value);
    }
  });
  ui.copyLinkBtn.addEventListener('click', () => copyText(ui.shareLink.value, ui.copyLinkBtn));
  ui.copyInviteBtn.addEventListener('click', () => {
    copyText(net.roomLink(online.code), ui.copyInviteBtn);
  });
  ui.leaveRoomBtn.addEventListener('click', () => leaveOnlineMatch('You left the room.'));
  ui.leftBtn.addEventListener('click', () => backToFriendStart());
  ui.koLeaveBtn.addEventListener('click', () => leaveOnlineMatch('You left the room.'));

  const unlockAudio = () => audio.init();
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  const urlRoom = readRoomParam();
  if (urlRoom) {
    ui.roomCodeInput.value = urlRoom;
    setMode('friend');
    friendJoin(urlRoom);
  }

  /* ---------- HUD helpers ---------- */

  function headPos(fighter) {
    return new THREE.Vector3(fighter.pos.x, fighter.headHeight + fighter.airY, fighter.pos.z);
  }

  function impactPos(a, b) {
    return new THREE.Vector3(
      (a.pos.x + b.pos.x) / 2,
      1.2 + (a.airY + b.airY) * 0.5,
      (a.pos.z + b.pos.z) / 2
    );
  }

  function registerPlayerHit() {
    game.combo = game.comboTimer > 0 ? game.combo + 1 : 1;
    game.comboTimer = 1.5;
    game.bestCombo = Math.max(game.bestCombo, game.combo);
    ui.showCombo(game.combo);
  }

  function registerRemoteHit() {
    game.remoteCombo = game.remoteComboTimer > 0 ? game.remoteCombo + 1 : 1;
    game.remoteComboTimer = 1.5;
    game.remoteBest = Math.max(game.remoteBest, game.remoteCombo);
  }

  function damageFighter(defender, amount) {
    if (defender.dead) return;
    defender.hp = Math.max(0, defender.hp - amount);
    if (defender === player) game.damageTaken += amount;
    else game.damageDealt += amount;
    if (defender.hp <= 0) {
      game.slowmo = Math.max(game.slowmo, 0.5);
      game.endRound(defender === dummy ? 'player' : 'dummy');
    }
  }

  function clearProjectiles() {
    for (const p of game.projectiles) {
      scene.remove(p.mesh);
      if (p.mesh.material) p.mesh.material.dispose();
      if (p.mesh.geometry) p.mesh.geometry.dispose();
    }
    game.projectiles.length = 0;
  }

  function clearFighters() {
    if (player) { player.dispose(); player = null; }
    if (dummy) { dummy.dispose(); dummy = null; }
    ai = null;
    game.player = null;
    game.dummy = null;
    game.ai = null;
  }

  /* ---------- combat resolution ---------- */

  game.resolveHit = function (attacker, defender, def) {
    if (!attacker || !defender || defender.dead) return 'none';

    const head = headPos(defender);
    const point = impactPos(attacker, defender);
    const accent = attacker.def.colors.accent;

    /* guard-tank counter stance: swallow the hit and punish it */
    if (defender.counterStance > 0 && defender.counterDef) {
      const cdef = defender.counterDef;
      const dmg = cdef.counterDamage || 20;
      defender.counterStance = 0;
      defender.counterDef = null;
      defender.state = 'idle';
      attacker.getStunned(1.15);

      const dx = attacker.pos.x - defender.pos.x;
      const dz = attacker.pos.z - defender.pos.z;
      const len = Math.hypot(dx, dz) || 1;
      attacker.push.x += (dx / len) * 8;
      attacker.push.z += (dz / len) * 8;

      damageFighter(attacker, dmg);
      attacker.flash(0xffffff);
      defender.flash(0x9fe8ff);
      audio.play('heavy');
      if (defender === player) {
        game.hitsLanded++;
        game.biggestHit = Math.max(game.biggestHit, dmg);
      }
      if (defender === dummy && online.active && online.role === 'host') {
        game.remoteHitsLanded++;
        game.remoteBiggestHit = Math.max(game.remoteBiggestHit, dmg);
      }
      fx.burst(head, 0xffd166, 14, 4.5);
      fx.ring(defender.pos, 0x9fe8ff, 0.34, 3.4, 0.4, 1.1);
      game.hitStop = Math.max(game.hitStop, 0.16);
      game.shake = Math.max(game.shake, 0.35);
      ui.damage(head, 'COUNTER ' + dmg, 'counter', camera);
      ui.showHint(
        defender === player
          ? 'Counter stance! You punished the swing for ' + dmg + '.'
          : defender.def.name + ' countered your swing for ' + dmg + '. Do not hit the stance.',
        defender === player ? 'good' : 'bad'
      );
      defender.addMeter(12);
      if (attacker === player) player.addMeter(dmg * CFG.meter.gainTaken);
      if (defender === player) registerPlayerHit();
      if (defender === dummy && online.active && online.role === 'host') registerRemoteHit();
      return 'countered';
    }

    /* dash invincibility */
    if (defender.invulnerable()) {
      fx.burst(point, 0x9fc8ff, 4, 2);
      ui.damage(head, 'MISS', 'dodge', camera);
      ui.showHint(
        defender === player ? 'Dashed through it — invincible frames.' : defender.def.name + ' dashed through it.',
        defender === player ? 'info' : 'bad'
      );
      return 'dodged';
    }

    /* parry: stun the attacker, open a counter window */
    if (defender.state === 'parry' && defender.parryTimer > 0) {
      defender.parrySucceed();
      attacker.getStunned(CFG.parry.stun);
      if (defender === player) game.parries++;
      if (defender === dummy && online.active && online.role === 'host') game.guestParries++;
      game.hitStop = Math.max(game.hitStop, 0.14);
      game.shake = Math.max(game.shake, 0.3);
      audio.play('parry');
      fx.parryFlash(defender);
      fx.burst(head, 0x8dffc0, 12, 4.5);
      fx.burst(point, 0xffe28a, 8, 4.2);
      fx.ring(defender.pos, 0x8dffc0, 0.25, 2.2, 0.26);
      ui.damage(head, 'PARRY!', 'parry', camera);
      ui.showHint(
        defender === player ? 'Parried! Free hit — counter ready.' : defender.def.name + ' parried your swing. Back off.',
        defender === player ? 'good' : 'bad'
      );
      return 'parried';
    }

    /* block: 40% damage and stamina drain, ultimates break guard */
    if (defender.state === 'block' && defender.stamina > 0) {
      if (def.kind !== 'ultimate') {
        const dmg = Math.max(1, Math.round(def.damage * CFG.blockMultiplier));
        defender.stamina = Math.max(0, defender.stamina - CFG.stamina.hitCost);
        defender.staminaRegenDelay = CFG.stamina.delay;
        defender.push.x += (defender.pos.x - attacker.pos.x) * 0.1 * def.knockback;
        defender.push.z += (defender.pos.z - attacker.pos.z) * 0.1 * def.knockback;
        damageFighter(defender, dmg);
        defender.flash(0xffffff);
        audio.play('block');
        if (attacker === player) {
          game.hitsLanded++;
          game.biggestHit = Math.max(game.biggestHit, dmg);
        }
        if (attacker === dummy && online.active && online.role === 'host') {
          game.remoteHitsLanded++;
          game.remoteBiggestHit = Math.max(game.remoteBiggestHit, dmg);
        }
        defender.addMeter(dmg * CFG.meter.gainTaken);
        if (defender === player) ui.flash('hit');
        fx.burst(point, 0x9ed4ff, 6, 2.6);
        game.hitStop = Math.max(game.hitStop, def.hitstop * 0.55);
        game.shake = Math.max(game.shake, def.shake * 0.4);
        ui.damage(head, String(dmg), 'blocked', camera);

        if (defender.stamina <= 0) {
          defender.guardBreak();
          ui.showHint('Guard broken! Free hit — punish it.', defender === dummy ? 'good' : 'bad');
        } else {
          ui.showHint('Blocked, 40% damage. Guard ' + Math.round(defender.stamina) + '%.', 'info');
        }
        return 'blocked';
      }
      defender.guardBreak();
      ui.showHint('Ultimate broke the guard!', attacker === player ? 'good' : 'bad');
    }

    /* clean hit */
    let dmg = def.damage;
    let counter = false;
    if (attacker.counterTimer > 0) {
      dmg = Math.round(dmg * CFG.counterMultiplier);
      counter = true;
      attacker.counterTimer = 0;
    }
    dmg = Math.max(1, Math.round(dmg));

    const dx = defender.pos.x - attacker.pos.x;
    const dz = defender.pos.z - attacker.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;

    defender.push.x += dirX * def.knockback;
    defender.push.z += dirZ * def.knockback;
    if (def.lift) defender.launch(def.lift);

    damageFighter(defender, dmg);
    if (!defender.dead) defender.applyHitstun(def);
    defender.flash(0xffffff);
    audio.play(def.kind === 'ultimate' || dmg >= 16 ? 'heavy' : 'hit');
    defender.addMeter(dmg * CFG.meter.gainTaken);
    attacker.addMeter(dmg * CFG.meter.gainDealt);

    if (defender === player) ui.flash('hit');
    if (attacker === player) {
      game.hitsLanded++;
      game.biggestHit = Math.max(game.biggestHit, dmg);
      registerPlayerHit();
    }
    if (attacker === dummy && online.active && online.role === 'host') {
      game.remoteHitsLanded++;
      game.remoteBiggestHit = Math.max(game.remoteBiggestHit, dmg);
      registerRemoteHit();
    }
    if (defender === dummy && game.ai) ai.onSelfDamaged();

    const isUlt = def.kind === 'ultimate';
    fx.burst(
      point,
      counter ? 0xffd166 : isUlt ? (def.fxColor || 0xd18bff) : accent,
      isUlt ? 20 : 8,
      isUlt ? 8 : 3.4
    );
    game.hitStop = Math.max(game.hitStop, def.hitstop);
    game.shake = Math.max(game.shake, def.shake);

    if (isUlt) {
      fx.ring(defender.pos, def.fxColor || 0xd18bff, 0.6, 6, 0.45);
      ui.damage(head, String(dmg), 'ult', camera);
      game.shake = Math.max(game.shake, 0.6);
      game.fovKick = Math.max(game.fovKick, 7);
    } else if (counter) {
      ui.damage(head, String(dmg), 'counter', camera);
      ui.showHint('Counter hit! 1.6x damage.', 'good');
    } else {
      ui.damage(head, String(dmg), '', camera);
    }

    return 'hit';
  };

  game.onUltimate = function (fighter, def) {
    audio.play('ult');
    const isPlayer = fighter === player;
    const color = def.fxColor || 0xd18bff;
    game.shake = Math.max(game.shake, isPlayer ? 0.55 : 0.45);
    game.fovKick = Math.max(game.fovKick, isPlayer ? 9 : 6);
    fx.ring(fighter.pos, color, 0.5, 9, 0.55);
    fx.ring(fighter.pos, 0xffffff, 0.3, 5, 0.4);
    fx.burst(new THREE.Vector3(fighter.pos.x, 1.3 + fighter.airY, fighter.pos.z), color, 18, 7);

    if (def.fxStyle === 'flurry') {
      fx.ring(fighter.pos, 0xffd23f, 0.8, 4.5, 0.45, 1.4);
      fx.ring(fighter.pos, 0xff8a5c, 0.5, 3.4, 0.35, 1.9);
    } else if (def.fxStyle === 'quake') {
      fx.dome(fighter.pos, color, 4.2, 0.55);
      fx.ring(fighter.pos, 0x9fe06a, 0.4, 7, 0.6);
      game.fovKick = 13;
    } else if (def.fxStyle === 'beam') {
      fx.ring(fighter.pos, color, 0.6, 4, 0.4, 1.3);
    } else if (def.fxStyle === 'fortress') {
      fx.dome(fighter.pos, color, 4.6, 0.6);
      fx.ring(fighter.pos, 0xffffff, 0.5, 6, 0.5);
    }

    ui.flash('ult');
    ui.showHint(
      isPlayer
        ? 'ULTIMATE — ' + def.name + '!'
        : fighter.def.name + ' — ULTIMATE ' + def.name + '! Block or dash.',
      isPlayer ? 'good' : 'bad'
    );
    if (isPlayer) game.ultReadyAnnounced = false;
  };

  game.spawnProjectile = function (fighter, def) {
    const p = def.projectile;
    if (!p) return;
    const count = p.count || 1;
    const spread = p.spread || 0;
    const color = p.color || def.fxColor || fighter.def.colors.accent;

    for (let i = 0; i < count; i++) {
      const offset = count > 1 ? (i - (count - 1) / 2) * spread : 0;
      const yaw = fighter.yaw + offset;
      const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const mesh = fx.projectileMesh(p.style || 'blade', color);
      mesh.position.set(
        fighter.pos.x + dir.x * 1.15,
        1.18 + fighter.airY,
        fighter.pos.z + dir.z * 1.15
      );
      if (mesh.material && mesh.material.rotation !== undefined) {
        mesh.material.rotation = Math.random() * Math.PI * 2;
      }
      game.projectiles.push({
        id: ++game.projectileSeq,
        color,
        mesh,
        dir,
        speed: p.speed,
        life: p.life,
        def,
        owner: fighter,
        radius: p.radius || 1.0,
        boomerang: !!p.boomerang,
        returnAfter: p.returnAfter || 0,
        age: 0,
        returning: false,
        canHit: true,
        style: p.style || 'blade'
      });
      fx.burst(mesh.position, color, 4, 2.2);
    }
  };

  function updateProjectiles(dt) {
    for (let i = game.projectiles.length - 1; i >= 0; i--) {
      const p = game.projectiles[i];
      p.age += dt;
      p.life -= dt;

      if (p.boomerang && !p.returning && p.age > p.returnAfter) {
        p.returning = true;
        p.canHit = true;
      }

      if (p.returning && p.owner && !p.owner.dead) {
        const tx = p.owner.pos.x - p.mesh.position.x;
        const tz = p.owner.pos.z - p.mesh.position.z;
        const d = Math.hypot(tx, tz);
        if (d < 1.0) {
          p.life = 0;
        } else {
          const k = 1 - Math.exp(-9 * dt);
          p.dir.x += (tx / d - p.dir.x) * k;
          p.dir.z += (tz / d - p.dir.z) * k;
          p.dir.normalize();
        }
      }

      p.mesh.position.addScaledVector(p.dir, p.speed * dt);
      if (p.mesh.isSprite) {
        p.mesh.material.rotation += dt * 12;
      } else {
        p.mesh.rotation.z += dt * 11;
        p.mesh.rotation.x += dt * 5;
        p.mesh.rotation.y += dt * 4;
      }

      let gone = p.life <= 0;

      if (!gone) {
        for (const o of arena.obstacles) {
          const d = Math.hypot(p.mesh.position.x - o.x, p.mesh.position.z - o.z);
          if (d < o.r + 0.22) {
            gone = true;
            fx.burst(p.mesh.position, 0xffc46b, 6, 2.4);
            break;
          }
        }
      }

      if (!gone && p.canHit) {
        const target = p.owner === player ? dummy : player;
        if (target && !target.dead) {
          const d = Math.hypot(p.mesh.position.x - target.pos.x, p.mesh.position.z - target.pos.z);
          const dy = Math.abs(p.mesh.position.y - (1.2 + target.airY));
          if (d < p.radius + 0.35 && dy < 1.7) {
            game.resolveHit(p.owner, target, p.def);
            if (p.boomerang && !p.returning) {
              p.canHit = false;
            } else {
              gone = true;
            }
          }
        }
      }

      if (gone) {
        scene.remove(p.mesh);
        if (p.mesh.material) p.mesh.material.dispose();
        if (p.mesh.geometry) p.mesh.geometry.dispose();
        game.projectiles.splice(i, 1);
      }
    }
  }

  /* ---------- match flow ---------- */

  function resetStats() {
    game.time = 0;
    game.hitStop = 0;
    game.shake = 0;
    game.fovKick = 0;
    game.combo = 0;
    game.comboTimer = 0;
    game.bestCombo = 0;
    game.parries = 0;
    game.damageDealt = 0;
    game.damageTaken = 0;
    game.remoteCombo = 0;
    game.remoteComboTimer = 0;
    game.remoteBest = 0;
    game.guestParries = 0;
    game.hitsLanded = 0;
    game.biggestHit = 0;
    game.remoteHitsLanded = 0;
    game.remoteBiggestHit = 0;
    game.slowmo = 0;
    game.koTimer = 0;
    game.winner = null;
    game.ultReadyAnnounced = false;
    game.lockOn = true;
    game.camSnap = true;
    camYaw = 0;
    camPitch = 0.42;
  }

  function resetMatch() {
    game.round = 1;
    game.roundWins = { player: 0, dummy: 0 };
    game.matchOver = false;
    game.matchStats = { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 };
    game.matchGuestStats = { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 };
    clearTimeout(game.roundCardTimer);
    game.roundCardTimer = null;
    resetStats();
    ui.setRoundPips(game.round, game.roundWins, game.roundsNeeded);
  }

  function beginMatch() {
    if (!pickId || !oppDef) return;
    const pDef = G.FIGHTER_BY_ID[pickId];
    if (!pDef) return;

    clearProjectiles();
    clearFighters();
    fx.clear();

    player = new G.Fighter(scene, { isPlayer: true, def: pDef, x: 0, z: 4.6, yaw: Math.PI });
    dummy = new G.Fighter(scene, { isPlayer: false, def: oppDef, x: 0, z: -4.6, yaw: 0 });
    ai = new G.DummyAI(dummy, player, ui);
    game.player = player;
    game.dummy = dummy;
    game.ai = ai;
    game.aiEnabled = true;

    resetMatch();
    game.state = 'playing';
    ui.hideSelect();
    ui.hideKo();
    ui.hideRoundCard();
    ui.hidePause();
    ui.setFighters(pDef, oppDef);
    ui.reset();
    ui.setBars(player, dummy);
    ui.setCooldowns(player);
    ui.setLock(true);
    ui.showHint('Fight ' + oppDef.name + '. Land the first hit to keep the light chain going.', 'info');

    input.requestLock();
  }

  game.beginMatch = beginMatch;
  game.selectFighter = selectFighter;
  game.rerollOpponent = rerollOpponent;

  /* ---------- online friend match ---------- */

  function onStartClick() {
    if (online.mode === 'friend') friendReady();
    else beginMatch();
  }

  function friendReady() {
    if (!online.active || !online.peer) {
      ui.showHint('Wait for a friend to join first.', 'info');
      return;
    }
    if (online.localReady) return;
    online.localReady = true;
    net.sendReady(pickId);
    refreshFriendSelect();
    ui.setReadyUI(true, online.remoteReady, true);
    if (online.role === 'host') tryStartHost();
  }

  function tryStartHost() {
    if (online.role !== 'host' || !online.active || !online.peer) return;
    if (!online.localReady || !online.remoteReady) return;
    if (!pickId || !online.remotePick || online.started) return;
    online.started = true;
    net.sendStart(pickId, online.remotePick);
    startOnlineMatch(pickId, online.remotePick, 'host');
  }

  function onNetStart(msg) {
    if (online.role !== 'guest' || !online.active || online.started) return;
    const guestId = msg.g;
    const hostId = msg.h;
    if (!G.FIGHTER_BY_ID[guestId] || !G.FIGHTER_BY_ID[hostId]) return;
    online.remotePick = hostId;
    online.localPick = guestId;
    pickId = guestId;
    savePick(guestId);
    online.localReady = true;
    online.remoteReady = true;
    online.started = true;
    startOnlineMatch(guestId, hostId, 'guest');
  }

  function startOnlineMatch(localId, remoteId, role) {
    const localDef = G.FIGHTER_BY_ID[localId];
    const remoteDef = G.FIGHTER_BY_ID[remoteId];
    if (!localDef || !remoteDef) return;

    clearProjectiles();
    clearFighters();
    clearGuestProjectiles();
    fx.clear();

    online.active = true;
    online.role = role;
    online.peer = true;
    online.left = false;
    online.halted = false;
    online.started = true;
    online.phase = 'playing';
    online.endSent = false;
    online.localFighter = localId;
    online.remoteFighter = remoteId;
    online.localPick = localId;
    online.remotePick = remoteId;
    online.lastStateSent = 0;
    online.lastInputSent = 0;
    online.inputSeq = 0;
    online.actions.length = 0;
    online.lastRemoteSeq = -1;
    online.remoteInput.dir.set(0, 0, 0);
    online.remoteInput.block = false;
    online.remoteInput.at = 0;
    online.remoteCombo = 0;
    online.shownCombo = 0;
    online.snapAt = 0;
    online.rematchLocal = false;
    online.rematchRemote = false;

    const host = role === 'host';
    player = new G.Fighter(scene, {
      isPlayer: true, def: localDef,
      x: 0, z: host ? 4.6 : -4.6, yaw: host ? Math.PI : 0
    });
    dummy = new G.Fighter(scene, {
      isPlayer: false, def: remoteDef,
      x: 0, z: host ? -4.6 : 4.6, yaw: host ? 0 : Math.PI
    });
    ai = null;
    game.player = player;
    game.dummy = dummy;
    game.ai = null;
    game.aiEnabled = false;

    resetMatch();
    ui.hideRoundCard();
    camYaw = host ? 0 : Math.PI;
    camPitch = 0.42;
    game.camSnap = true;
    game.state = 'playing';
    ui.hideSelect();
    ui.hideKo();
    ui.hidePause();
    ui.hideLeft();
    ui.hideCombo();
    ui.setFighters(localDef, remoteDef);
    ui.setOnlineTags(true);
    ui.reset();
    ui.setBars(player, dummy);
    ui.setCooldowns(player);
    ui.setLock(true);
    ui.setOnlineHud(true, 'ROOM ' + online.code + ' · FRIEND');
    ui.showHint('Online duel vs ' + remoteDef.name + '. You are the ' + role + '.', 'info');

    input.requestLock();
  }

  function resetOnlineFight(withCard) {
    if (!online.active || !online.started || !player || !dummy) return;
    const localDef = G.FIGHTER_BY_ID[online.localFighter];
    const remoteDef = G.FIGHTER_BY_ID[online.remoteFighter];
    if (!localDef || !remoteDef) return;

    clearProjectiles();
    clearGuestProjectiles();
    fx.clear();
    const host = online.role === 'host';
    player.reset(0, host ? 4.6 : -4.6, host ? Math.PI : 0);
    dummy.reset(0, host ? -4.6 : 4.6, host ? 0 : Math.PI);
    ai = null;
    game.aiEnabled = false;

    resetStats();
    camYaw = host ? 0 : Math.PI;
    camPitch = 0.42;
    game.camSnap = true;
    game.state = 'playing';
    online.started = true;
    online.halted = false;
    online.left = false;
    online.phase = 'playing';
    online.endSent = false;
    online.lastStateSent = 0;
    online.lastInputSent = 0;
    online.inputSeq = 0;
    online.actions.length = 0;
    online.lastRemoteSeq = -1;
    online.remoteInput.dir.set(0, 0, 0);
    online.remoteInput.block = false;
    online.remoteInput.at = 0;
    online.remoteCombo = 0;
    online.shownCombo = 0;
    online.rematchLocal = false;
    online.rematchRemote = false;
    online.snapAt = 0;

    ui.hideKo();
    ui.hidePause();
    ui.hideLeft();
    ui.hideCombo();
    ui.setFighters(localDef, remoteDef);
    ui.setOnlineTags(true);
    ui.reset();
    ui.setBars(player, dummy);
    ui.setCooldowns(player);
    ui.setLock(true);
    ui.setOnlineHud(true, 'ROOM ' + online.code + ' · FRIEND');
    ui.setRoundPips(game.round, game.roundWins, game.roundsNeeded);
    ui.showHint('Round ' + game.round + '. Fight ' + remoteDef.name + '.', 'good');
    if (withCard) {
      game.state = 'roundcard';
      ui.showRoundCard(game.round);
      clearTimeout(game.roundCardTimer);
      game.roundCardTimer = setTimeout(() => {
        if (game.state !== 'roundcard') return;
        game.state = 'playing';
        ui.hideRoundCard();
        input.requestLock();
      }, 1600);
    } else {
      input.requestLock();
    }
  }

  function requestRematch() {
    if (!online.active || !online.started || online.left || !online.peer) return;
    if (game.state !== 'end' && game.state !== 'roundover') return;
    if (online.rematchLocal) return;
    online.rematchLocal = true;
    net.sendRematch();
    ui.setRematchUI(true, online.rematchRemote, true);
    if (online.role === 'host' && online.rematchRemote) startOnlineNext();
  }

  function startOnlineNext() {
    if (online.role !== 'host' || !online.active || !online.peer) return;
    if (!online.rematchLocal || !online.rematchRemote) return;
    if (game.state !== 'end' && game.state !== 'roundover') return;
    const wasMatch = game.state === 'end';
    if (wasMatch) {
      game.round = 1;
      game.roundWins = { player: 0, dummy: 0 };
      game.matchStats = { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 };
      game.matchGuestStats = { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 };
      game.matchOver = false;
    } else {
      game.round += 1;
    }
    online.rematchLocal = false;
    online.rematchRemote = false;
    net.sendRematchStart({
      round: game.round,
      wins: { host: game.roundWins.player, guest: game.roundWins.dummy },
      reset: wasMatch
    });
    resetOnlineFight(true);
  }

  function packFighter(f) {
    const cd = {};
    for (const key in f.cooldowns) {
      if (f.cooldowns[key] > 0.02) cd[key] = +f.cooldowns[key].toFixed(1);
    }
    return {
      x: +f.pos.x.toFixed(2),
      z: +f.pos.z.toFixed(2),
      yaw: +f.yaw.toFixed(2),
      air: +f.airY.toFixed(2),
      vx: +f.moveVel.x.toFixed(2),
      vz: +f.moveVel.z.toFixed(2),
      hp: f.hp,
      mhp: f.maxHp,
      st: +f.stamina.toFixed(1),
      mt: +f.meter.toFixed(1),
      state: f.state,
      dead: !!f.dead,
      dash: +f.dashCooldown.toFixed(1),
      parry: +f.parryCooldown.toFixed(1),
      atk: f.attack ? {
        id: f.attack.def.id,
        ph: f.attack.phase,
        t: +f.attack.t.toFixed(2)
      } : null,
      cd
    };
  }

  function sendHostState(force) {
    if (!online.active || online.role !== 'host' || !online.started || online.halted) return;
    if (!player || !dummy) return;
    const now = performance.now();
    if (!force && now - online.lastStateSent < 50) return;
    online.lastStateSent = now;
    net.sendState({
      t: +game.time.toFixed(2),
      h: packFighter(player),
      g: packFighter(dummy),
      gc: game.remoteCombo | 0,
      phase: game.state === 'ko' ? 'ko'
        : game.state === 'end' || game.state === 'roundover' ? 'end'
          : 'playing',
      winner: game.winner === 'player' ? 'host' : game.winner === 'dummy' ? 'guest' : null,
      round: game.round,
      wins: { host: game.roundWins.player, guest: game.roundWins.dummy },
      matchOver: !!game.matchOver,
      guestStats: { dealt: Math.round(game.damageTaken), best: game.remoteBest, parries: game.guestParries },
      guestMatchStats: {
        dealt: Math.round(game.matchGuestStats.damageDealt),
        best: game.matchGuestStats.bestCombo,
        parries: game.matchGuestStats.parries,
        biggest: game.matchGuestStats.biggestHit,
        hits: game.matchGuestStats.hitsLanded
      },
      proj: game.projectiles.map((p) => ({
        id: p.id,
        x: +p.mesh.position.x.toFixed(2),
        y: +p.mesh.position.y.toFixed(2),
        z: +p.mesh.position.z.toFixed(2),
        s: p.style,
        c: p.color
      }))
    });
  }

  function onNetInput(msg) {
    if (online.role !== 'host' || !online.active || online.halted || !online.peer) return;
    if (game.state !== 'playing') return;
    if (!player || !dummy) return;
    if (typeof msg.seq === 'number') {
      if (msg.seq <= online.lastRemoteSeq) return;
      online.lastRemoteSeq = msg.seq;
    }
    const dx = Number(msg.x) || 0;
    const dz = Number(msg.z) || 0;
    const len = Math.hypot(dx, dz);
    if (len > 0.001) online.remoteInput.dir.set(dx / len, 0, dz / len);
    else online.remoteInput.dir.set(0, 0, 0);
    online.remoteInput.block = !!msg.block;
    online.remoteInput.at = performance.now();
    const actions = Array.isArray(msg.a) ? msg.a : [];
    for (const action of actions) applyRemoteAction(action);
  }

  function applyRemoteAction(action) {
    if (!online.active || online.role !== 'host' || online.halted) return;
    if (game.state !== 'playing' || !player || !dummy) return;
    switch (action) {
      case 'light':
        dummy.tryLight(player);
        break;
      case 'dash': {
        const dir = online.remoteInput.dir.lengthSq() > 0.01 ? online.remoteInput.dir : null;
        if (dummy.tryDash(dir)) audio.play('dash');
        break;
      }
      case 'parry':
        dummy.tryParry();
        break;
      case 'q':
      case 'e':
      case 'r': {
        const id = dummy.specials[action];
        const def = dummy.attacks[id];
        if (!def) break;
        const ok = dummy.tryAttack(id, player);
        if (ok && def.counter) ui.showHint('Friend set a Counter Stance — do not swing into it.', 'bad');
        break;
      }
      case 'ult':
        if (dummy.meter >= CFG.meter.max) dummy.tryAttack(dummy.ultId, player);
        break;
      default:
        break;
    }
  }

  function applyGuestState(msg) {
    if (!player || !dummy) return;
    applyGuestFighter(player, msg.g);
    applyGuestFighter(dummy, msg.h);
    online.remoteCombo = Number(msg.gc) || 0;
    online.phase = msg.phase === 'ko' ? 'ko' : msg.phase === 'end' ? 'end' : 'playing';
    online.snapAt = performance.now();
    applyGuestProjectiles(msg.proj);
  }

  function applyGuestFighter(f, s) {
    if (!s) return;
    const oldHp = f.hp;
    f._netTarget = { x: Number(s.x) || 0, z: Number(s.z) || 0, yaw: Number(s.yaw) || 0, air: Number(s.air) || 0 };
    f._netVX = Number(s.vx) || 0;
    f._netVZ = Number(s.vz) || 0;
    f.hp = Math.max(0, Number(s.hp) || 0);
    f.maxHp = Number(s.mhp) || f.maxHp;
    f.stamina = Number(s.st) || 0;
    f.meter = Number(s.mt) || 0;
    f.dead = !!s.dead;
    f.state = s.state || (f.dead ? 'down' : 'idle');
    f.dashCooldown = Number(s.dash) || 0;
    f.parryCooldown = Number(s.parry) || 0;
    f.counterStance = f.state === 'counter' ? 0.5 : 0;
    f.counterTimer = 0;
    f.parryTimer = f.state === 'parry' ? 0.2 : 0;
    f.hitstunTimer = f.state === 'hitstun' ? 0.2 : 0;
    f.cooldowns = Object.assign({}, s.cd || {});

    if (s.atk) {
      const def = f.attacks[s.atk.id];
      if (def) {
        if (!f.attack || f.attack.def !== def) {
          f.attack = { def, phase: s.atk.ph, t: Number(s.atk.t) || 0, hit: false, hitsDone: 0, nextHit: 0, landed: false };
        } else {
          f.attack.phase = s.atk.ph;
          f.attack.t = Number(s.atk.t) || 0;
        }
        netFxForAttack(f, def, s.atk.ph);
      }
    } else if (f.attack) {
      f.attack = null;
      if (f.state === 'attack') f.state = 'idle';
    }

    if (s.hp < oldHp - 0.01) {
      const loss = Math.max(1, Math.round(oldHp - s.hp));
      const point = headPos(f);
      ui.damage(point, String(loss), '', camera);
      fx.burst(point, 0xff9a9a, 7, 3.2);
      f.flash(0xffffff);
      audio.play(loss >= 16 ? 'heavy' : 'hit');
      game.shake = Math.max(game.shake, 0.12);
    }
  }

  function netFxForAttack(f, def, phase) {
    if (f._netFxAttackId !== def.id) {
      f._netFxAttackId = def.id;
      f._netFxUlt = false;
      fx.swing(f, def.fxColor || f.def.colors.accent, def.damage >= 14 || def.kind === 'ultimate');
    }
    if (def.kind === 'ultimate' && phase === 'active' && !f._netFxUlt) {
      f._netFxUlt = true;
      game.onUltimate(f, def);
      if (def.beam) fx.beam(f, def);
      if (def.aoe) fx.ring(f.pos, def.fxColor || 0xd18bff, 0.4, def.range, 0.45);
    }
  }

  function pollGuestInput() {
    if (!online.active || online.role !== 'guest' || online.halted || !player) return;
    if (online.phase !== 'playing' || game.state !== 'playing') return;
    const now = performance.now();

    const f = (input.keys.has('KeyW') ? 1 : 0) - (input.keys.has('KeyS') ? 1 : 0);
    const s = (input.keys.has('KeyD') ? 1 : 0) - (input.keys.has('KeyA') ? 1 : 0);
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);
    _move.set(fwdX * f + rightX * s, 0, fwdZ * f + rightZ * s);
    if (_move.lengthSq() > 0.001) _move.normalize();

    const block = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
    if (input.rightJust) toggleLock();
    const actions = online.actions;

    if (input.consume('Space')) {
      if ((player.dashCooldown || 0) > 0) ui.showHint('Dash recharging — ' + player.dashCooldown.toFixed(1) + 's.', 'info');
      else { actions.push('dash'); audio.play('dash'); }
    }
    if (input.consume('KeyF')) {
      if ((player.parryCooldown || 0) > 0) ui.showHint('Parry recharging — ' + player.parryCooldown.toFixed(1) + 's.', 'info');
      else actions.push('parry');
    }

    for (const [code, key] of [['KeyQ', 'q'], ['KeyE', 'e'], ['KeyR', 'r']]) {
      if (!input.consume(code)) continue;
      const id = player.specials[key];
      const def = player.attacks[id];
      const remaining = player.cooldowns[id] || 0;
      if (remaining > 0.02) {
        ui.showHint(def.name + ' recharging — ' + remaining.toFixed(1) + 's.', 'info');
        continue;
      }
      actions.push(key);
      if (def.counter) ui.showHint('Counter stance sent. Wait for the swing.', 'good');
    }

    if (input.consume('KeyT')) {
      if (player.meter < CFG.meter.max) {
        ui.showHint(player.attacks[player.ultId].name + ' at ' + Math.floor(player.meter) + '%. Damage fills the meter.', 'info');
      } else {
        actions.push('ult');
      }
    }

    if (input.leftJust) actions.push('light');

    if (actions.length || now - online.lastInputSent >= 50) {
      online.inputSeq++;
      net.sendInput(online.inputSeq, _move, block, actions.slice());
      actions.length = 0;
      online.lastInputSent = now;
    }
  }

  function simulateGuest(dt) {
    if (!online.active || online.role !== 'guest' || online.halted) return;
    if (!player || !dummy) return;

    if (!game.lockOn) {
      camYaw -= input.dx * 0.0026;
      camPitch = clamp(camPitch + input.dy * 0.0016, 0.05, 0.62);
    }
    if (input.rightJust) toggleLock();
    pollGuestInput();

    updateGuestFighter(player, dt);
    updateGuestFighter(dummy, dt);
    updateGuestProjectiles(dt);

    if (game.lockOn) {
      const desired = Math.atan2(player.pos.x - dummy.pos.x, player.pos.z - dummy.pos.z);
      let diff = desired - camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      camYaw += diff * (1 - Math.exp(-5 * dt));
    }

    if (player.meter >= CFG.meter.max && !game.ultReadyAnnounced) {
      game.ultReadyAnnounced = true;
      ui.showHint('Ultimate ready — press T for ' + player.attacks[player.ultId].name + '.', 'good');
    } else if (player.meter < CFG.meter.max) {
      game.ultReadyAnnounced = false;
    }

    if (online.remoteCombo !== online.shownCombo) {
      online.shownCombo = online.remoteCombo;
      if (online.remoteCombo >= 2) ui.showCombo(online.remoteCombo);
      else ui.hideCombo();
    }

    fx.update(dt);
    game.shake *= Math.exp(-6.5 * dt);
    ui.setBars(player, dummy);
    ui.setCooldowns(player);
  }

  function updateGuestFighter(f, dt) {
    f.time += dt;
    const target = f._netTarget;
    if (target) {
      const k = 1 - Math.exp(-16 * dt);
      f.pos.x += (target.x - f.pos.x) * k;
      f.pos.z += (target.z - f.pos.z) * k;
      f.airY += (target.air - f.airY) * k;
      let diff = target.yaw - f.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      f.yaw += diff * (1 - Math.exp(-20 * dt));
    }
    const vk = 1 - Math.exp(-10 * dt);
    f.moveVel.x += ((f._netVX || 0) - f.moveVel.x) * vk;
    f.moveVel.z += ((f._netVZ || 0) - f.moveVel.z) * vk;

    if (f.attack) {
      const a = f.attack;
      const def = a.def;
      a.t += dt;
      if (a.phase === 'windup' && a.t >= def.windup) {
        a.t -= def.windup;
        a.phase = 'active';
      } else if (a.phase === 'active' && a.t >= def.active) {
        a.t -= def.active;
        a.phase = 'recovery';
      } else if (a.phase === 'recovery' && a.t >= def.recovery) {
        f.attack = null;
        if (f.state === 'attack') f.state = 'idle';
      }
    }

    if (f.flashTimer > 0) {
      f.flashTimer -= dt;
      if (f.flashTimer <= 0) f.restoreMats();
    }
    for (const key in f.cooldowns) {
      if (f.cooldowns[key] > 0) f.cooldowns[key] = Math.max(0, f.cooldowns[key] - dt);
    }
    f.dashCooldown = Math.max(0, f.dashCooldown - dt);
    f.parryCooldown = Math.max(0, f.parryCooldown - dt);

    f.shieldGroup.visible = f.state === 'block' || f.state === 'counter';
    f.parryOrb.visible = f.state === 'parry';
    if (f.parryOrb.visible) {
      f.parryOrb.rotation.z += dt * 9;
      f.parryOrb.scale.setScalar(0.95 + Math.sin(f.time * 30) * 0.08);
    }
    f.animate(dt);
    f.syncMesh();
  }

  function applyGuestProjectiles(list) {
    const seen = new Set();
    for (const p of (Array.isArray(list) ? list : [])) {
      seen.add(p.id);
      let mesh = online.projMeshes.get(p.id);
      if (!mesh) {
        mesh = fx.projectileMesh(p.s || 'blade', p.c || 0xffffff);
        mesh.userData = { tx: p.x, ty: p.y, tz: p.z, style: p.s };
        online.projMeshes.set(p.id, mesh);
      } else {
        mesh.userData.tx = p.x;
        mesh.userData.ty = p.y;
        mesh.userData.tz = p.z;
      }
    }
    for (const [id, mesh] of Array.from(online.projMeshes.entries())) {
      if (seen.has(id)) continue;
      scene.remove(mesh);
      if (mesh.material) mesh.material.dispose();
      if (mesh.geometry) mesh.geometry.dispose();
      online.projMeshes.delete(id);
    }
  }

  function updateGuestProjectiles(dt) {
    const k = 1 - Math.exp(-18 * dt);
    for (const mesh of online.projMeshes.values()) {
      const data = mesh.userData;
      if (!data) continue;
      mesh.position.x += (data.tx - mesh.position.x) * k;
      mesh.position.y += (data.ty - mesh.position.y) * k;
      mesh.position.z += (data.tz - mesh.position.z) * k;
      if (mesh.isSprite && mesh.material) mesh.material.rotation += dt * 12;
      else {
        mesh.rotation.z += dt * 11;
        mesh.rotation.x += dt * 5;
        mesh.rotation.y += dt * 4;
      }
    }
  }

  function clearGuestProjectiles() {
    if (!online || !online.projMeshes) return;
    for (const mesh of online.projMeshes.values()) {
      scene.remove(mesh);
      if (mesh.material) mesh.material.dispose();
      if (mesh.geometry) mesh.geometry.dispose();
    }
    online.projMeshes.clear();
  }

  function onNetState(msg) {
    if (online.role !== 'guest' || !online.active || !online.started || online.halted) return;
    if (game.state === 'end' || game.state === 'roundover' || !player || !dummy) return;
    if (!msg.g || !msg.h) return;
    applyGuestState(msg);
    if (game.state === 'end') return;
    if (msg.phase === 'end' && msg.winner) {
      finalizeGuestEnd(msg);
      return;
    }
    /* The snapshot that carries a dead fighter is enough to finish the round,
       even if the separate end message is delayed or lost. */
    if (msg.g.hp <= 0 || msg.h.hp <= 0) {
      finalizeGuestEnd({
        winner: msg.g.hp > 0 ? 'guest' : 'host',
        guestStats: msg.guestStats,
        guestMatchStats: msg.guestMatchStats,
        round: msg.round,
        wins: msg.wins,
        matchOver: msg.matchOver
      });
    }
  }

  function sendRoundResult() {
    if (!online.active || online.role !== 'host' || online.endSent) return;
    online.endSent = true;
    const winner = game.winner === 'player' ? 'host' : 'guest';
    net.sendEnd(winner,
      {
        dealt: Math.round(game.matchStats.damageDealt),
        best: game.matchStats.bestCombo,
        parries: game.matchStats.parries,
        biggest: Math.round(game.matchStats.biggestHit),
        hits: game.matchStats.hitsLanded
      },
      {
        dealt: Math.round(game.matchGuestStats.damageDealt),
        best: game.matchGuestStats.bestCombo,
        parries: game.matchGuestStats.parries,
        biggest: Math.round(game.matchGuestStats.biggestHit),
        hits: game.matchGuestStats.hitsLanded
      },
      {
        round: game.round,
        wins: { host: game.roundWins.player, guest: game.roundWins.dummy },
        matchOver: !!game.matchOver
      }
    );
    sendHostState(true);
  }

  function onNetEnd(msg) {
    if (online.role !== 'guest' || !online.active) return;
    if (game.state === 'end') return;
    finalizeGuestEnd(msg);
  }

  function finalizeGuestEnd(msg) {
    if (online.role !== 'guest' || !online.active) return;
    if (game.state === 'end' || game.state === 'roundover') return;
    const win = msg.winner === 'guest';
    const matchOver = msg.matchOver !== false;
    const raw = msg.guestMatchStats || msg.guestStats || {};
    const stats = {
      damageDealt: Math.round(raw.dealt || raw.damageDealt || 0),
      biggestHit: Math.round(raw.biggest || raw.biggestHit || 0),
      hitsLanded: raw.hits || raw.hitsLanded || 0,
      bestCombo: raw.best || raw.bestCombo || 0,
      parries: raw.parries || 0
    };
    const localDef = G.FIGHTER_BY_ID[online.localFighter] || (player && player.def);
    const remoteDef = G.FIGHTER_BY_ID[online.remoteFighter] || (dummy && dummy.def);
    if (!localDef || !remoteDef) return;
    const guestWins = msg.wins ? Number(msg.wins.guest) || 0 : (win ? 2 : 0);
    const hostWins = msg.wins ? Number(msg.wins.host) || 0 : (win ? 0 : 2);
    game.round = Number(msg.round) || game.round;
    game.roundWins = { player: guestWins, dummy: hostWins };
    game.matchOver = matchOver;
    online.phase = matchOver ? 'end' : 'roundover';
    online.rematchLocal = false;
    online.rematchRemote = false;
    game.state = matchOver ? 'end' : 'roundover';
    game.winner = win ? 'player' : 'dummy';
    ui.hideCombo();
    ui.setRoundPips(game.round, game.roundWins, game.roundsNeeded);
    const winnerDef = win ? localDef : remoteDef;
    if (matchOver) {
      ui.showMatchEnd(win, game.roundWins, stats, localDef, remoteDef, winnerDef, true, portraits[winnerDef.id]);
      ui.showHint(
        win ? 'Match won — ' + remoteDef.name + ' is down.' : 'Match lost — ' + remoteDef.name + ' takes it.',
        win ? 'good' : 'bad'
      );
      audio.play(win ? 'victory' : 'defeat');
    } else {
      ui.showRoundOver(game.round, game.roundWins, win, true);
      ui.showHint(
        'Round ' + game.round + ' complete. ' + (win ? 'You take it.' : 'Friend takes it.') + ' Ready for the next round.',
        win ? 'good' : 'bad'
      );
    }
    ui.setRematchUI(false, false, true);
  }

  game.openSelect = function () {
    if (game.state === 'playing') return;
    if (document.pointerLockElement) document.exitPointerLock();
    game.state = 'select';
    if (player) {
      pickId = player.def.id;
      savePick(pickId);
    }
    if (!oppDef) oppDef = pickOpponent(pickId);
    ui.hideKo();
    ui.hidePause();
    ui.hideCombo();
    ui.showSelect();
    ui.setSelectState(pickId, oppDef.id, true);
    ui.setFighters(G.FIGHTER_BY_ID[pickId], oppDef);
    ui.showHint('Pick a fighter, then press ENTER THE ARENA.', 'info');
  };

  game.endRound = function (winner) {
    if (game.state !== 'playing') return;
    game.roundWins[winner] += 1;
    game.matchOver = game.roundWins[winner] >= game.roundsNeeded;
    game.state = 'ko';
    game.winner = winner;
    game.koTimer = 1.35;
    if (document.pointerLockElement) document.exitPointerLock();
    player.dead = player.hp <= 0;
    dummy.dead = dummy.hp <= 0;
    [player, dummy].forEach((f) => {
      f.attack = null;
      f.counterStance = 0;
      f.moveVel.set(0, 0, 0);
      f.shieldGroup.visible = false;
      f.state = f.dead ? 'down' : 'win';
    });
    game.matchStats.damageDealt += game.damageDealt;
    game.matchStats.hitsLanded += game.hitsLanded;
    game.matchStats.biggestHit = Math.max(game.matchStats.biggestHit, game.biggestHit);
    game.matchStats.bestCombo = Math.max(game.matchStats.bestCombo, game.bestCombo);
    game.matchStats.parries += game.parries;
    game.matchGuestStats.damageDealt += game.damageTaken;
    game.matchGuestStats.hitsLanded += game.remoteHitsLanded;
    game.matchGuestStats.biggestHit = Math.max(game.matchGuestStats.biggestHit, game.remoteBiggestHit);
    game.matchGuestStats.bestCombo = Math.max(game.matchGuestStats.bestCombo, game.remoteBest);
    game.matchGuestStats.parries += game.guestParries;
    const loser = winner === 'player' ? dummy : player;
    fx.burst(headPos(loser), 0x9fd8ff, 14, 6);
    game.shake = Math.max(game.shake, 0.35);
    ui.setRoundPips(game.round, game.roundWins, game.roundsNeeded);
    const win = winner === 'player';
    ui.showHint(
      win
        ? (game.matchOver ? 'Match won — ' : 'Round won — ') + dummy.def.name + ' is down.'
        : 'Defeat — ' + dummy.def.name + ' takes ' + (game.matchOver ? 'the match.' : 'the round.'),
      win ? 'good' : 'bad'
    );
  };

  game.pause = function (fromNet) {
    if (game.state !== 'playing') return;
    game.state = 'paused';
    if (document.pointerLockElement) document.exitPointerLock();
    ui.showPause();
    if (!fromNet && online.active && online.started && !online.halted) net.sendPause();
  };

  game.resume = function (fromNet) {
    if (game.state !== 'paused') return;
    game.state = 'playing';
    ui.hidePause();
    input.requestLock();
    if (!fromNet && online.active && online.started && !online.halted) net.sendResume();
  };

  game.handleEscape = function () {
    if (online.left) {
      backToFriendStart();
      return;
    }
    if (game.state === 'playing') game.pause(false);
    else if (game.state === 'paused') game.resume(false);
  };

  game.handleEnter = function () {
    if (online.mode === 'friend') {
      if (game.state === 'end' || game.state === 'roundover') requestRematch();
      else if (game.state === 'select' && online.peer) friendReady();
      return;
    }
    if (game.state === 'end' || game.state === 'roundover') game.restart();
    else if (game.state === 'select') beginMatch();
  };

  function prepareAiRound(withCard) {
    if (!player || !dummy) {
      beginMatch();
      return;
    }
    player.reset(0, 4.6, Math.PI);
    dummy.reset(0, -4.6, 0);
    if (ai) ai.reset();
    clearProjectiles();
    fx.clear();
    resetStats();
    game.camSnap = true;
    game.matchOver = false;
    ui.hideKo();
    ui.hidePause();
    ui.hideLeft();
    ui.hideCombo();
    ui.reset();
    ui.setRoundPips(game.round, game.roundWins, game.roundsNeeded);
    ui.setBars(player, dummy);
    ui.setCooldowns(player);
    ui.setLock(true);
    if (withCard) {
      game.state = 'roundcard';
      ui.showRoundCard(game.round);
      clearTimeout(game.roundCardTimer);
      game.roundCardTimer = setTimeout(() => {
        if (game.state !== 'roundcard') return;
        game.state = 'playing';
        ui.hideRoundCard();
        input.requestLock();
      }, 1600);
    } else {
      game.state = 'playing';
      input.requestLock();
    }
    ui.showHint(
      'Round ' + game.round + '. ' + (player.def.specials.e === 'dax_counter'
        ? 'Bait the AI into your counter stance.'
        : 'Block the heavy wind-up, then parry it.'),
      'info'
    );
  }

  function startAiNextRound() {
    if (online.active) return;
    const wasMatch = game.state === 'end';
    if (wasMatch) {
      game.round = 1;
      game.roundWins = { player: 0, dummy: 0 };
      game.matchStats = { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 };
      game.matchGuestStats = { damageDealt: 0, biggestHit: 0, hitsLanded: 0, bestCombo: 0, parries: 0 };
      game.matchOver = false;
    } else {
      game.round += 1;
    }
    prepareAiRound(game.round > 1);
  }

  game.restart = function () {
    if (online.active) {
      requestRematch();
      return;
    }
    if (game.state === 'roundover' || game.state === 'end') {
      startAiNextRound();
      return;
    }
    if (!player || !dummy) beginMatch();
    else prepareAiRound(false);
  };

  document.getElementById('start-btn').addEventListener('click', onStartClick);
  document.getElementById('reroll-btn').addEventListener('click', rerollOpponent);
  document.getElementById('resume-btn').addEventListener('click', () => game.resume(false));
  document.getElementById('again-btn').addEventListener('click', game.restart);
  document.getElementById('change-btn').addEventListener('click', game.openSelect);

  /* ---------- movement / simulation ---------- */

  const _move = new THREE.Vector3();
  const _zero = new THREE.Vector3();

  function toggleLock() {
    game.lockOn = !game.lockOn;
    ui.setLock(game.lockOn);
    ui.showHint(
      game.lockOn ? 'Locked on. The camera stays on the other fighter.' : 'Lock off. Move the mouse to turn the camera.',
      'info'
    );
  }

  function separateFighters() {
    const dx = dummy.pos.x - player.pos.x;
    const dz = dummy.pos.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    const min = 0.95;
    if (d < min && d > 0.0001) {
      const push = (min - d) / 2;
      const nx = dx / d;
      const nz = dz / d;
      player.pos.x -= nx * push;
      player.pos.z -= nz * push;
      dummy.pos.x += nx * push;
      dummy.pos.z += nz * push;
    }
  }

  function simulate(dt) {
    game.time += dt;
    const onlineHost = online.active && online.role === 'host' && !online.halted;

    const f = (input.keys.has('KeyW') ? 1 : 0) - (input.keys.has('KeyS') ? 1 : 0);
    const s = (input.keys.has('KeyD') ? 1 : 0) - (input.keys.has('KeyA') ? 1 : 0);
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);
    _move.set(fwdX * f + rightX * s, 0, fwdZ * f + rightZ * s);
    if (_move.lengthSq() > 0.001) _move.normalize();

    const wantBlock = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');

    if (input.consume('Space')) {
      if (player.tryDash(_move)) {
        audio.play('dash');
      } else if (player.dashCooldown > 0) {
        ui.showHint('Dash recharging — ' + player.dashCooldown.toFixed(1) + 's.', 'info');
      }
    }

    if (input.consume('KeyF')) {
      if (!player.tryParry() && player.parryCooldown > 0) {
        ui.showHint('Parry recharging — ' + player.parryCooldown.toFixed(1) + 's.', 'info');
      }
    }

    const specialKeys = [
      ['KeyQ', 'q'],
      ['KeyE', 'e'],
      ['KeyR', 'r']
    ];
    for (const [code, key] of specialKeys) {
      if (!input.consume(code)) continue;
      const id = player.specials[key];
      const def = player.attacks[id];
      const cd = player.cooldowns[id] || 0;
      if (cd > 0) {
        ui.showHint(def.name + ' recharging — ' + cd.toFixed(1) + 's.', 'info');
        continue;
      }
      if (player.tryAttack(id, dummy) && def.counter) {
        ui.showHint('Counter stance up — punish the next swing.', 'good');
      }
    }

    if (input.consume('KeyT')) {
      const ult = player.attacks[player.ultId];
      if (player.meter < CFG.meter.max) {
        ui.showHint(ult.name + ' at ' + Math.floor(player.meter) + '%. Damage fills the meter.', 'info');
      } else if (!player.tryAttack(player.ultId, dummy)) {
        ui.showHint('Ultimate not ready — finish the current move.', 'info');
      }
    }

    if (input.leftJust) player.tryLight(dummy);
    if (input.rightJust) toggleLock();

    if (!game.lockOn) {
      camYaw -= input.dx * 0.0026;
      camPitch = clamp(camPitch + input.dy * 0.0016, 0.05, 0.62);
    }

    if (game.aiEnabled && ai) ai.update(dt);

    let remoteDir = ai ? ai.moveDir : _zero;
    let remoteBlock = ai ? ai.wantBlock : false;
    if (onlineHost) {
      const fresh = performance.now() - online.remoteInput.at < 400;
      remoteDir = fresh ? online.remoteInput.dir : _zero;
      remoteBlock = fresh && online.remoteInput.block;
    }

    player.update(dt, game, dummy, { dir: _move, wantBlock, lockedOn: game.lockOn });
    dummy.update(dt, game, player, { dir: remoteDir, wantBlock: remoteBlock, lockedOn: true });

    separateFighters();

    if (game.comboTimer > 0) {
      game.comboTimer -= dt;
      if (game.comboTimer <= 0) {
        game.combo = 0;
        ui.hideCombo();
      }
    }
    if (game.remoteComboTimer > 0) {
      game.remoteComboTimer -= dt;
      if (game.remoteComboTimer <= 0) {
        game.remoteCombo = 0;
      }
    }

    if (game.lockOn) {
      const desired = Math.atan2(player.pos.x - dummy.pos.x, player.pos.z - dummy.pos.z);
      let diff = desired - camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      camYaw += diff * (1 - Math.exp(-5 * dt));
    }

    if (player.meter >= CFG.meter.max && !game.ultReadyAnnounced) {
      game.ultReadyAnnounced = true;
      ui.showHint('Ultimate ready — press T for ' + player.attacks[player.ultId].name + '.', 'good');
    } else if (player.meter < CFG.meter.max) {
      game.ultReadyAnnounced = false;
    }

    updateProjectiles(dt);
    fx.update(dt);
    game.shake *= Math.exp(-6.5 * dt);
    if (onlineHost) sendHostState();
  }

  function simulateKo(dt) {
    player.update(dt, game, dummy, { dir: _zero, wantBlock: false, lockedOn: false });
    dummy.update(dt, game, player, { dir: _zero, wantBlock: false, lockedOn: false });
    updateProjectiles(dt);
    fx.update(dt);
    game.shake *= Math.exp(-4 * dt);
    game.koTimer -= dt;
    if (game.koTimer <= 0) {
      game.koTimer = 0;
      const onlineHost = online.active && online.role === 'host' && !online.halted;
      const win = game.winner === 'player';
      if (game.matchOver) {
        game.state = 'end';
        const winnerDef = win ? player.def : dummy.def;
        ui.showMatchEnd(win, game.roundWins, game.matchStats, player.def, dummy.def, winnerDef, onlineHost, portraits[winnerDef.id]);
        audio.play(win ? 'victory' : 'defeat');
        if (onlineHost) {
          ui.setRematchUI(false, false, true);
          sendRoundResult();
        }
      } else {
        game.state = 'roundover';
        ui.showRoundOver(game.round, game.roundWins, win, onlineHost);
        if (onlineHost) {
          sendRoundResult();
          if (online.rematchLocal && online.rematchRemote) startOnlineNext();
        }
      }
    }
  }

  /* ---------- camera ---------- */

  const _camPos = new THREE.Vector3();
  const _look = new THREE.Vector3();

  function updateTitleCamera(dt) {
    titleAngle += dt * 0.06;
    camera.position.set(Math.sin(titleAngle) * 11.5, 4.3, Math.cos(titleAngle) * 11.5);
    camera.lookAt(0, 1.45, 0);
    if (camera.fov !== 66) {
      camera.fov = 66;
      camera.updateProjectionMatrix();
    }
  }

  function updateCamera(dt) {
    if (!player) return;
    const px = player.pos.x;
    const pz = player.pos.z;
    const dx = dummy.pos.x - px;
    const dz = dummy.pos.z - pz;
    const dist = Math.hypot(dx, dz);

    let camDist = game.lockOn ? 8.0 : 6.0;
    if (game.lockOn && dist > 10) camDist = 8.6;

    const cosP = Math.cos(camPitch);
    const sinP = Math.sin(camPitch);
    const lateral = 2.6;
    _camPos.set(
      px + Math.sin(camYaw) * cosP * camDist + Math.cos(camYaw) * lateral,
      1.15 + sinP * camDist,
      pz + Math.cos(camYaw) * cosP * camDist - Math.sin(camYaw) * lateral
    );

    if (game.camSnap) {
      camera.position.copy(_camPos);
      game.camSnap = false;
    } else {
      camera.position.lerp(_camPos, 1 - Math.exp(-8 * dt));
    }

    _look.set(px, 1.42, pz);
    if (game.lockOn) {
      _look.x += dx * 0.6;
      _look.z += dz * 0.6;
      _look.y = 1.46;
    } else {
      _look.x -= Math.sin(camYaw) * 1.9;
      _look.z -= Math.cos(camYaw) * 1.9;
    }

    if (game.shake > 0.002) {
      const s = game.shake;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s * 0.7;
      camera.position.z += (Math.random() - 0.5) * s;
      _look.x += (Math.random() - 0.5) * s * 0.7;
      _look.z += (Math.random() - 0.5) * s * 0.7;
    }

    camera.lookAt(_look);

    const targetFov = 66 + game.fovKick;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-10 * dt));
      camera.updateProjectionMatrix();
    }
    game.fovKick *= Math.exp(-3.5 * dt);
  }

  /* ---------- resize ---------- */

  function onResize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', onResize);

  /* ---------- loop ---------- */

  let last = performance.now();
  let fpsTime = 0;
  let fpsFrames = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let simDt = dt;
    if (game.slowmo > 0) {
      game.slowmo = Math.max(0, game.slowmo - dt);
      simDt = dt * 0.3;
    }

    fpsTime += dt;
    fpsFrames++;
    if (fpsTime >= 0.5) {
      ui.setFps(Math.round(fpsFrames / fpsTime));
      fpsTime = 0;
      fpsFrames = 0;
    }

    if (game.state === 'select') {
      updateTitleCamera(dt);
    } else if (game.state === 'playing') {
      if (online.active && online.role === 'guest' && online.started && !online.halted) {
        simulateGuest(simDt);
        updateCamera(dt);
        ui.setBars(player, dummy);
        ui.setCooldowns(player);
      } else if (game.hitStop > 0) {
        game.hitStop -= dt;
        fx.update(dt * 0.5);
        game.shake *= Math.exp(-7 * dt);
        updateCamera(dt);
      } else {
        simulate(simDt);
        updateCamera(dt);
        ui.setBars(player, dummy);
        ui.setCooldowns(player);
      }
    } else if (game.state === 'ko') {
      simulateKo(simDt);
      updateCamera(dt);
      ui.setBars(player, dummy);
      if (online.active && online.role === 'host') sendHostState();
    } else if (game.state === 'roundcard') {
      game.shake *= Math.exp(-4 * dt);
      if (player) {
        updateCamera(dt);
        ui.setBars(player, dummy);
      }
    } else if (game.state === 'roundover') {
      game.shake *= Math.exp(-4 * dt);
      if (player) {
        updateCamera(dt);
        ui.setBars(player, dummy);
      }
    } else if (game.state === 'end') {
      game.shake *= Math.exp(-4 * dt);
      updateCamera(dt);
    } else if (game.state === 'left') {
      game.shake *= Math.exp(-4 * dt);
      if (player) updateCamera(dt);
      else updateTitleCamera(dt);
    }

    input.endFrame();
    renderer.render(scene, camera);
  }

  camera.position.set(0, 4.3, 11.5);
  camera.lookAt(0, 1.45, 0);
  ui.setLock(true);
  requestAnimationFrame(frame);
})();
