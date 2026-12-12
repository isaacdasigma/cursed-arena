(function () {
  'use strict';
  const G = window.G;

  const $ = (id) => document.getElementById(id);

  class UI {
    constructor() {
      this.pHp = $('p-hp');
      this.dHp = $('d-hp');
      this.pHpMax = $('p-hp-max');
      this.dHpMax = $('d-hp-max');
      this.pHpFill = $('p-hp-fill');
      this.dHpFill = $('d-hp-fill');
      this.pStFill = $('p-st-fill');
      this.dStFill = $('d-st-fill');
      this.pUltFill = $('p-ult-fill');
      this.pUltTxt = $('p-ult-txt');
      this.pStatus = $('p-status');
      this.dState = $('d-state');
      this.pName = $('p-name');
      this.dName = $('d-name');
      this.dNote = $('d-note');
      this.hintEl = $('hint');
      this.hintText = $('hint-text');
      this.comboEl = $('combo');
      this.comboN = $('combo-n');
      this.lockTag = $('lock-tag');
      this.fpsEl = $('fps');
      this.fxLayer = $('fx-layer');
      this.flashEl = $('flash');
      this.selectOverlay = $('select-overlay');
      this.pauseOverlay = $('pause-overlay');
      this.koOverlay = $('ko-overlay');
      this.koEyebrow = $('ko-eyebrow');
      this.koTitle = $('ko-title');
      this.koSub = $('ko-sub');
      this.koDamage = $('ko-damage');
      this.koBiggest = $('ko-biggest');
      this.koHits = $('ko-hits');
      this.koCombo = $('ko-combo');
      this.koAvatar = $('ko-avatar');
      this.koScore = $('ko-score');
      this.koStats = $('ko-stats');
      this.roundPips = $('round-pips');
      this.roundLabel = $('round-label');
      this.roundCard = $('round-card');
      this.roundCardTitle = $('round-card-title');
      this.roundCardSub = $('round-card-sub');
      this.koMode = 'match';
      this.startBtn = $('start-btn');
      this.rerollBtn = $('reroll-btn');
      this.changeBtn = $('change-btn');
      this.selectNote = $('select-note');
      this.pickName = $('pick-name');
      this.pickArch = $('pick-arch');
      this.oppName = $('opp-name');
      this.oppArch = $('opp-arch');
      this.oppKit = $('opp-kit');
      this.ctrlQ = $('ctrl-q-label');
      this.ctrlE = $('ctrl-e-label');
      this.ctrlR = $('ctrl-r-label');
      this.oppLabel = $('opp-label');
      this.dRole = $('d-role');
      this.modeAi = $('mode-ai');
      this.modeFriend = $('mode-friend');
      this.selectLede = $('select-lede');
      this.onlineStrip = $('online-strip');
      this.onlineStripText = $('online-strip-text');
      this.onlinePeerText = $('online-peer-text');
      this.copyInviteBtn = $('copy-invite-btn');
      this.friendLobby = $('friend-lobby');
      this.lobbyCreate = $('lobby-create');
      this.lobbyRoom = $('lobby-room');
      this.lobbyError = $('lobby-error');
      this.lobbyErrorRoom = $('lobby-error-room');
      this.roomCode = $('room-code');
      this.roomStatus = $('room-status');
      this.roomRole = $('room-role');
      this.shareLink = $('share-link');
      this.roomCodeInput = $('room-code-input');
      this.createRoomBtn = $('create-room-btn');
      this.joinRoomBtn = $('join-room-btn');
      this.copyLinkBtn = $('copy-link-btn');
      this.leaveRoomBtn = $('leave-room-btn');
      this.onlineHud = $('online-hud');
      this.onlineHudText = $('online-hud-text');
      this.leftOverlay = $('left-overlay');
      this.leftText = $('left-text');
      this.leftBtn = $('left-btn');
      this.againBtn = $('again-btn');
      this.koNote = $('ko-note');
      this.koLeaveBtn = $('ko-leave-btn');
      this.onlineMode = false;

      this.ultBar = this.pUltFill.parentElement;
      this.cd = {
        q: {
          el: $('cd-q'),
          name: $('cd-q').querySelector('.cd-name'),
          mask: $('cd-q').querySelector('.cd-mask'),
          time: $('cd-q').querySelector('.cd-time')
        },
        e: {
          el: $('cd-e'),
          name: $('cd-e').querySelector('.cd-name'),
          mask: $('cd-e').querySelector('.cd-mask'),
          time: $('cd-e').querySelector('.cd-time')
        },
        r: {
          el: $('cd-r'),
          name: $('cd-r').querySelector('.cd-name'),
          mask: $('cd-r').querySelector('.cd-mask'),
          time: $('cd-r').querySelector('.cd-time')
        },
        t: {
          el: $('cd-t'),
          name: $('cd-t').querySelector('.cd-name'),
          mask: $('cd-t').querySelector('.cd-mask'),
          time: $('cd-t').querySelector('.cd-time')
        }
      };

      this._project = new THREE.Vector3();
      this._lastText = {};
      this.cards = [];
    }

    setText(el, value) {
      if (!el) return;
      const key = el.id;
      if (this._lastText[key] === value) return;
      this._lastText[key] = value;
      el.textContent = value;
    }

    setFill(el, fraction) {
      const f = Math.max(0, Math.min(1, fraction));
      el.style.transform = 'scaleX(' + f.toFixed(4) + ')';
    }

    /* ---------- character select ---------- */

    buildSelect(fighters, portraits, actions) {
      this.selectActions = actions;
      const wrap = $('fighter-cards');
      wrap.replaceChildren();
      const statRows = [
        ['speed', 'SPEED'],
        ['health', 'HEALTH'],
        ['power', 'POWER'],
        ['reach', 'REACH']
      ];

      for (const f of fighters) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'fighter-card';
        card.dataset.id = f.id;
        const accent = '#' + f.colors.accent.toString(16).padStart(6, '0');
        card.style.setProperty('--accent', accent);
        card.setAttribute('aria-label', 'Pick ' + f.name + ', ' + f.archetype);

        const stats = statRows.map(([key, label]) => {
          let pips = '';
          for (let i = 0; i < 5; i++) pips += '<i class="' + (i < f.bars[key] ? 'on' : '') + '"></i>';
          return '<div class="stat"><span>' + label + '</span><div class="pips">' + pips + '</div></div>';
        }).join('');

        const portrait = portraits[f.id]
          ? '<img src="' + portraits[f.id] + '" alt="' + f.name + ' avatar" draggable="false">'
          : '<span class="portrait-fallback" style="background:' + accent + '">' + f.name.charAt(0) + '</span>';

        card.innerHTML =
          '<div class="portrait">' + portrait + '</div>' +
          '<div class="card-name-row"><h3>' + f.name + '</h3><span class="card-arch">' + f.archetype + '</span></div>' +
          '<p class="card-desc">' + f.desc + '</p>' +
          '<div class="card-stats">' + stats + '</div>' +
          '<div class="card-kit"><b>Q</b> ' + f.specialShort.q +
            ' <b>E</b> ' + f.specialShort.e +
            ' <b>R</b> ' + f.specialShort.r + '</div>' +
          '<span class="rival-badge">OPPONENT</span>';

        card.addEventListener('click', () => {
          if (this.selectActions) this.selectActions.onPick(f.id);
        });
        wrap.appendChild(card);
        this.cards.push(card);
      }
    }

    setSelectState(playerId, oppId, ready, opts) {
      const options = opts || {};
      const online = !!options.online;
      this.onlineMode = online;

      for (const card of this.cards) {
        const picked = card.dataset.id === playerId;
        const rival = !!oppId && card.dataset.id === oppId;
        card.classList.toggle('selected', picked);
        card.classList.toggle('rival', rival);
        card.setAttribute('aria-pressed', picked ? 'true' : 'false');
      }

      const pf = G.FIGHTER_BY_ID[playerId];
      const of = G.FIGHTER_BY_ID[oppId];
      if (pf) {
        this.pickName.textContent = pf.name;
        this.pickArch.textContent = pf.archetype;
        this.pickName.style.color = '#' + pf.colors.accent.toString(16).padStart(6, '0');
      }
      if (of) {
        this.oppName.textContent = of.name;
        this.oppArch.textContent = of.archetype;
        this.oppName.style.color = '#' + of.colors.accent.toString(16).padStart(6, '0');
        this.oppKit.textContent = 'Q ' + of.specialNames.q + ' · E ' + of.specialNames.e + ' · R ' + of.specialNames.r + ' · T ' + of.ultName;
      } else if (online) {
        this.oppName.textContent = 'PICKING...';
        this.oppArch.textContent = 'FRIEND';
        this.oppName.style.color = '#8fa3c8';
        this.oppKit.textContent = 'Waiting for the other player to pick.';
      }

      if (online) {
        if (options.note) {
          this.selectNote.textContent = options.note;
        } else if (pf) {
          this.selectNote.textContent = 'Your pick: ' + pf.name + '. Both players pick, then press READY.';
        }
        this.startBtn.textContent = options.localReady ? 'WAITING FOR FRIEND...' : 'READY UP';
        this.startBtn.disabled = !!options.localReady || !!options.disableStart;
      } else {
        if (pf && of) {
          this.selectNote.textContent = 'Your pick: ' + pf.name + '. The AI takes ' + of.name + '. Your last pick is saved.';
        }
        this.startBtn.textContent = 'ENTER THE ARENA';
        this.startBtn.disabled = !ready;
      }
    }

    setMode(mode) {
      const friend = mode === 'friend';
      this.modeAi.classList.toggle('active', !friend);
      this.modeFriend.classList.toggle('active', friend);
      this.modeAi.setAttribute('aria-selected', friend ? 'false' : 'true');
      this.modeFriend.setAttribute('aria-selected', friend ? 'true' : 'false');
      this.oppLabel.textContent = friend ? 'FRIEND' : 'AI';
      this.selectLede.textContent = friend
        ? 'Create a room, send the link, and fight a friend. Both players pick and ready up.'
        : 'Four original fighters, four different kits. Pick your corner, then take on the AI\'s pick.';
      this.rerollBtn.classList.toggle('hidden', friend);
      this.startBtn.textContent = friend ? 'READY UP' : 'ENTER THE ARENA';
    }

    setLobby(show, view, data) {
      const info = data || {};
      this.friendLobby.classList.toggle('hidden', !show);
      if (!show) return;
      const isRoom = view === 'room';
      this.lobbyCreate.classList.toggle('hidden', isRoom);
      this.lobbyRoom.classList.toggle('hidden', !isRoom);
      if (isRoom) {
        this.roomCode.textContent = info.code || '----';
        this.roomStatus.textContent = info.status || 'Waiting for a friend...';
        this.shareLink.value = info.link || '';
        this.roomRole.textContent = info.role === 'guest'
          ? 'You joined a friend\'s room. Both players pick and ready up.'
          : 'You are the host. Your friend opens the link or enters the code.';
        this.lobbyErrorRoom.textContent = info.error || '';
      } else {
        this.lobbyError.textContent = info.error || '';
      }
    }

    setLobbyError(text, view) {
      if (view === 'room' || !this.lobbyRoom.classList.contains('hidden')) {
        this.lobbyErrorRoom.textContent = text || '';
      } else {
        this.lobbyError.textContent = text || '';
      }
    }

    setRoomStatus(text) {
      this.roomStatus.textContent = text;
    }

    setOnlineStrip(show, text, peer) {
      this.onlineStrip.classList.toggle('hidden', !show);
      if (text != null) this.onlineStripText.textContent = text;
      if (peer != null) this.onlinePeerText.textContent = peer;
    }

    setOnlineTags(online) {
      this.onlineMode = online;
      this.dRole.textContent = online ? 'FRIEND' : 'AI';
      this.dNote.textContent = online ? 'FRIEND · ONLINE' : 'AI OPPONENT';
      this.oppLabel.textContent = online ? 'FRIEND' : 'AI';
    }

    setOnlineHud(show, text) {
      this.onlineHud.classList.toggle('hidden', !show);
      if (text) this.onlineHudText.textContent = text;
    }

    setReadyUI(local, remote, online) {
      if (!online) return;
      if (local && remote) this.startBtn.textContent = 'STARTING...';
      else if (local) this.startBtn.textContent = 'WAITING FOR FRIEND...';
      else this.startBtn.textContent = 'READY UP';
      this.startBtn.disabled = !!local;
      this.onlinePeerText.textContent = local && remote
        ? 'BOTH READY'
        : local ? 'YOU READY · FRIEND PICKING' : remote ? 'FRIEND READY' : 'FRIEND CONNECTED';
    }

    showLeft(text) {
      if (text) this.leftText.textContent = text;
      this.leftOverlay.classList.remove('hidden');
    }

    hideLeft() {
      this.leftOverlay.classList.add('hidden');
    }

    setKoOnline(online, mode) {
      this.onlineMode = online;
      this.koMode = mode === 'round' ? 'round' : 'match';
      const round = this.koMode === 'round';
      this.changeBtn.classList.toggle('hidden', online || round);
      this.koLeaveBtn.classList.toggle('hidden', !online);
      this.againBtn.textContent = round
        ? (online ? 'READY' : 'NEXT ROUND')
        : (online ? 'REMATCH' : 'FIGHT AGAIN');
      this.againBtn.disabled = false;
      if (!online) {
        this.koNote.textContent = round ? 'Press Enter or click Next Round.' : 'Press Enter for a rematch.';
      }
    }

    setRematchUI(local, remote, online) {
      if (!online) return;
      const round = this.koMode === 'round';
      const idle = round ? 'READY' : 'REMATCH';
      this.againBtn.disabled = !!local;
      this.againBtn.textContent = local ? 'WAITING FOR FRIEND' : idle;
      this.koNote.textContent = local && remote
        ? (round ? 'Both ready — starting the next round...' : 'Both ready — starting the rematch...')
        : local ? 'You are ready. Waiting for your friend...'
          : remote ? (round ? 'Your friend is ready. Press Ready.' : 'Your friend wants a rematch. Press Rematch.')
            : (round ? 'Both players must press Ready.' : 'Both players must press Rematch.');
    }

    setRoundPips(round, wins, needed) {
      if (!this.roundPips) return;
      this.roundPips.classList.remove('hidden');
      this.roundLabel.textContent = 'ROUND ' + round;
      const need = needed || 2;
      const youPips = this.roundPips.querySelectorAll('.pip.you');
      const themPips = this.roundPips.querySelectorAll('.pip.them');
      youPips.forEach((p, i) => {
        p.classList.toggle('on', i < wins.player);
        p.classList.toggle('unused', i >= need);
      });
      themPips.forEach((p, i) => {
        p.classList.toggle('on', i < wins.dummy);
        p.classList.toggle('unused', i >= need);
      });
    }

    showRoundCard(round) {
      if (!this.roundCard) return;
      this.roundCardTitle.textContent = 'ROUND ' + round;
      this.roundCardSub.textContent = 'FIRST TO 2 ROUNDS';
      this.roundCard.classList.remove('hidden');
      this.roundCard.style.animation = 'none';
      void this.roundCard.offsetWidth;
      this.roundCard.style.animation = '';
    }

    hideRoundCard() {
      if (this.roundCard) this.roundCard.classList.add('hidden');
    }

    showRoundOver(round, wins, win, online) {
      this.koOverlay.classList.remove('hidden', 'win', 'lose', 'round-over');
      this.koOverlay.classList.add(win ? 'win' : 'lose', 'round-over');
      this.koAvatar.classList.add('hidden');
      this.koStats.classList.add('hidden');
      this.koEyebrow.textContent = 'ROUND ' + round + ' COMPLETE';
      this.koTitle.textContent = win ? 'ROUND WON' : 'ROUND LOST';
      this.koSub.textContent = 'Score ' + wins.player + ' — ' + wins.dummy + '. Get ready for round ' + (round + 1) + '.';
      this.koScore.textContent = wins.player + ' — ' + wins.dummy;
      this.koScore.classList.remove('hidden');
      this.setKoOnline(!!online, 'round');
      if (online) this.setRematchUI(false, false, true);
    }

    showMatchEnd(win, wins, stats, playerDef, oppDef, winnerDef, online, avatarUrl) {
      this.koOverlay.classList.remove('hidden', 'win', 'lose', 'round-over');
      this.koOverlay.classList.add(win ? 'win' : 'lose');
      this.koStats.classList.remove('hidden');
      this.koEyebrow.textContent = 'MATCH COMPLETE · BEST OF 3';
      this.koTitle.textContent = win ? 'VICTORY' : 'DEFEATED';
      this.koSub.textContent = win
        ? (oppDef ? oppDef.name + ' is down. You take the match.' : 'You take the match.')
        : (oppDef ? oppDef.name + ' takes the match. Run it back.' : 'The other fighter takes the match.');
      this.koScore.textContent = wins.player + ' — ' + wins.dummy;
      this.koScore.classList.remove('hidden');
      this.koDamage.textContent = String(Math.round(stats.damageDealt || 0));
      this.koBiggest.textContent = String(Math.round(stats.biggestHit || 0));
      this.koHits.textContent = String(stats.hitsLanded || 0);
      this.koCombo.textContent = (stats.bestCombo || 0) + ((stats.bestCombo || 0) === 1 ? ' HIT' : ' HITS');
      if (winnerDef && avatarUrl) {
        this.koAvatar.src = avatarUrl;
        this.koAvatar.alt = winnerDef.name + ' avatar';
        this.koAvatar.classList.remove('hidden');
      } else {
        this.koAvatar.classList.add('hidden');
        this.koAvatar.removeAttribute('src');
      }
      this.setKoOnline(!!online, 'match');
      if (online) this.setRematchUI(false, false, true);
    }

    showSelect() { this.selectOverlay.classList.remove('hidden'); }
    hideSelect() { this.selectOverlay.classList.add('hidden'); }

    /* ---------- HUD ---------- */

    setFighters(playerDef, oppDef) {
      this.pName.textContent = playerDef.name.toUpperCase();
      this.dName.textContent = oppDef.name.toUpperCase();
      this.pHpMax.textContent = '/' + playerDef.hp;
      this.dHpMax.textContent = '/' + oppDef.hp;
      this.dNote.textContent = 'AI OPPONENT';
      this.setLoadout(playerDef);
    }

    setLoadout(def) {
      this.cd.q.name.textContent = def.specialShort.q;
      this.cd.e.name.textContent = def.specialShort.e;
      this.cd.r.name.textContent = def.specialShort.r;
      this.cd.t.name.textContent = 'ULT';
      this.cd.q.el.title = def.specialNames.q;
      this.cd.e.el.title = def.specialNames.e;
      this.cd.r.el.title = def.specialNames.r;
      this.cd.t.el.title = def.ultName;
      this.ctrlQ.textContent = def.specialNames.q;
      this.ctrlE.textContent = def.specialNames.e;
      this.ctrlR.textContent = def.specialNames.r;
    }

    setBars(player, dummy) {
      this.setFill(this.pHpFill, player.hp / player.maxHp);
      this.setFill(this.dHpFill, dummy.hp / dummy.maxHp);
      this.setFill(this.pStFill, player.stamina / G.CONFIG.stamina.max);
      this.setFill(this.dStFill, dummy.stamina / G.CONFIG.stamina.max);
      this.setFill(this.pUltFill, player.meter / G.CONFIG.meter.max);
      this.setText(this.pHp, String(Math.ceil(player.hp)));
      this.setText(this.dHp, String(Math.ceil(dummy.hp)));

      const full = player.meter >= G.CONFIG.meter.max;
      this.ultBar.classList.toggle('full', full);
      this.setText(this.pUltTxt, full ? 'READY' : Math.floor(player.meter) + '%');

      let pStatus = 'READY';
      let pClass = 'tag';
      if (player.dead) {
        pStatus = 'DOWN';
        pClass = 'tag warn';
      } else if (player.state === 'stunned') {
        pStatus = 'STUNNED';
        pClass = 'tag warn';
      } else if (player.counterStance > 0) {
        pStatus = 'COUNTER STANCE';
        pClass = 'tag good';
      } else if (player.counterTimer > 0) {
        pStatus = 'COUNTER READY';
        pClass = 'tag good';
      } else if (player.state === 'block') {
        pStatus = 'GUARDING';
        pClass = 'tag';
      } else if (player.attack) {
        pStatus = player.attack.def.kind === 'ultimate' ? 'ULTIMATE' : 'ATTACKING';
        pClass = player.attack.def.kind === 'ultimate' ? 'tag good' : 'tag';
      } else if (player.state === 'parry') {
        pStatus = player.parryTimer > 0 ? 'PARRY WINDOW' : 'PARRY RECOVER';
        pClass = player.parryTimer > 0 ? 'tag good' : 'tag';
      } else if (player.state === 'counter') {
        pStatus = 'COUNTER STANCE';
        pClass = 'tag good';
      } else if (player.state === 'hitstun') {
        pStatus = 'STAGGERED';
        pClass = 'tag warn';
      }
      if (this.pStatus.textContent !== pStatus) {
        this.pStatus.textContent = pStatus;
        this.pStatus.className = pClass;
      }

      let dText = 'IDLE';
      let dClass = 'tag amber';
      if (dummy.dead) {
        dText = 'DOWN';
        dClass = 'tag good';
      } else if (dummy.counterStance > 0) {
        dText = 'COUNTER STANCE';
        dClass = 'tag amber';
      } else if (dummy.airY > 0.2) {
        dText = 'AIRBORNE';
        dClass = 'tag';
      } else if (dummy.state === 'stunned') {
        dText = 'STUNNED';
        dClass = 'tag good';
      } else if (dummy.state === 'hitstun') {
        dText = 'STAGGERED';
        dClass = 'tag';
      } else if (dummy.attack) {
        dText = dummy.attack.phase === 'windup' ? 'WIND-UP' : 'ATTACKING';
        dClass = 'tag warn';
      } else if (dummy.state === 'block') {
        dText = 'GUARDING';
        dClass = 'tag amber';
      }
      if (this.dState.textContent !== dText) {
        this.dState.textContent = dText;
        this.dState.className = dClass;
      }
    }

    setCooldowns(player) {
      const q = player.specials.q;
      const e = player.specials.e;
      const r = player.specials.r;
      this.setCooldown(this.cd.q, player.cooldowns[q] || 0, player.attacks[q].cooldown);
      this.setCooldown(this.cd.e, player.cooldowns[e] || 0, player.attacks[e].cooldown);
      this.setCooldown(this.cd.r, player.cooldowns[r] || 0, player.attacks[r].cooldown);

      const t = this.cd.t;
      const meter = player.meter;
      const full = meter >= G.CONFIG.meter.max;
      t.el.classList.toggle('ult-ready', full);
      t.el.classList.toggle('ready', full);
      t.mask.style.transform = 'scaleY(' + (1 - meter / G.CONFIG.meter.max).toFixed(3) + ')';
      this.setText(t.time, full ? 'READY' : Math.floor(meter) + '%');
    }

    setCooldown(chip, remaining, total) {
      const ready = remaining <= 0.02;
      chip.el.classList.toggle('ready', ready);
      chip.mask.style.transform = 'scaleY(' + (ready ? 0 : remaining / total).toFixed(3) + ')';
      this.setText(chip.time, ready ? 'READY' : remaining.toFixed(1) + 's');
    }

    setLock(on) {
      if (on) {
        this.lockTag.textContent = 'LOCKED ON';
        this.lockTag.classList.remove('off');
      } else {
        this.lockTag.textContent = 'LOCK OFF — MOUSE TURN';
        this.lockTag.classList.add('off');
      }
    }

    showHint(text, kind) {
      this.hintText.textContent = text;
      this.hintEl.dataset.kind = kind || 'info';
    }

    showCombo(n) {
      if (n < 2) {
        this.comboEl.classList.add('hidden');
        return;
      }
      this.comboN.textContent = String(n);
      this.comboEl.classList.remove('hidden');
      this.comboEl.style.animation = 'none';
      void this.comboEl.offsetWidth;
      this.comboEl.style.animation = '';
    }

    hideCombo() {
      this.comboEl.classList.add('hidden');
    }

    damage(worldPos, text, cls, camera) {
      this._project.copy(worldPos).project(camera);
      if (this._project.z > 1) return;
      const x = (this._project.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-this._project.y * 0.5 + 0.5) * window.innerHeight;
      if (x < -40 || x > window.innerWidth + 40 || y < -40 || y > window.innerHeight + 40) return;

      const el = document.createElement('span');
      el.className = 'dmg' + (cls ? ' ' + cls : '');
      el.textContent = text;
      el.style.left = (x + (Math.random() - 0.5) * 26) + 'px';
      el.style.top = (y - 10) + 'px';
      if (this.fxLayer.childElementCount > 24) {
        this.fxLayer.firstElementChild.remove();
      }
      this.fxLayer.appendChild(el);
      window.setTimeout(() => el.remove(), 880);
    }

    flash(kind) {
      const el = this.flashEl;
      el.className = '';
      void el.offsetWidth;
      el.className = kind === 'ult' ? 'ult' : 'hit';
      window.setTimeout(() => { el.className = ''; }, 600);
    }

    setFps(value) {
      this.setText(this.fpsEl, value + ' FPS');
    }

    showPause() { this.pauseOverlay.classList.remove('hidden'); }
    hidePause() { this.pauseOverlay.classList.add('hidden'); }

    showKo(winner, stats, playerDef, oppDef, online) {
      this.showMatchEnd(winner === 'player', { player: 0, dummy: 0 }, stats, playerDef, oppDef, null, online, null);
    }

    hideKo() {
      this.koOverlay.classList.add('hidden');
    }

    reset() {
      this.hideCombo();
      this.hideKo();
      this.hidePause();
      this.hideRoundCard();
      this.fxLayer.replaceChildren();
      this._lastText = {};
      this.setLock(true);
      this.showHint('Fight. Land the first hit to keep the light chain going.', 'info');
    }
  }

  G.UI = UI;
})();
