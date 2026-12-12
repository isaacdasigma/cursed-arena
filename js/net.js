(function () {
  'use strict';
  const G = window.G;
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt'
  ];
  const PREFIX = 'cursedarena/v1/room/';
  const CODE_RE = /^\d{4}$/;

  function makeId() {
    return 'ca' + Math.random().toString(16).slice(2, 10) + Date.now().toString(36).slice(-5);
  }

  function makeCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  /*
   * A tiny room layer over a public MQTT broker. The host owns the fight.
   * Control messages use QoS 1. High-rate input/state messages use QoS 0.
   * The last will and the heartbeat both detect a tab that is gone.
   */
  class Net {
    constructor() {
      this.id = makeId();
      this.client = null;
      this.role = null;
      this.code = '';
      this.topic = '';
      this.active = false;
      this.paired = false;
      this.peerId = '';
      this.handlers = {};
      this.connecting = false;
      this.closedByUser = false;
      this.joinTimer = null;
      this.helloTimer = null;
      this.aliveTimer = null;
      this.watchTimer = null;
      this.lastPeerSeen = 0;
      this.lastSeq = -1;
    }

    init(handlers) {
      this.handlers = handlers || {};
    }

    emit(name, a, b) {
      const fn = this.handlers[name];
      if (!fn) return;
      try { fn(a, b); } catch (err) { console.error('[net] handler ' + name, err); }
    }

    status(text, kind) { this.emit('status', text, kind); }

    roomLink(code) {
      try {
        const u = new URL(location.href);
        u.search = '';
        u.hash = '';
        u.searchParams.set('room', code);
        return u.toString();
      } catch (err) {
        return '?room=' + code;
      }
    }

    available() {
      if (window.mqtt) return true;
      this.status('Online is still loading. Try again in a moment.', 'bad');
      return false;
    }

    connect(code, role, onReady) {
      if (!this.available()) return;
      this.close(false);
      this.closedByUser = false;
      this.role = role;
      this.code = code;
      this.topic = PREFIX + code;
      this.active = false;
      this.paired = false;
      this.peerId = '';
      this.connecting = true;

      const will = {
        topic: this.topic,
        payload: JSON.stringify({ type: 'bye', sender: this.id, role, reason: 'drop' }),
        qos: 0,
        retain: false
      };

      let index = 0;
      const tryNext = () => {
        if (index >= BROKERS.length) {
          this.connecting = false;
          this.active = false;
          this.emit('error', 'Could not reach the online service. Check your connection and try again.');
          return;
        }
        const url = BROKERS[index++];
        let client;
        try {
          client = mqtt.connect(url, {
            clientId: this.id,
            clean: true,
            keepalive: 30,
            connectTimeout: 6000,
            reconnectPeriod: 0,
            protocolVersion: 4,
            will
          });
        } catch (err) {
          tryNext();
          return;
        }

        let settled = false;
        const fail = () => {
          if (settled) return;
          settled = true;
          this.connecting = false;
          try { client.end(true); } catch (err) { /* ignore */ }
          tryNext();
        };
        const timer = setTimeout(fail, 6500);
        client.on('error', fail);
        client.on('connect', () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.connecting = false;
          this.client = client;
          this.active = true;
          this.bind(client);
          this.startTimers();
          client.subscribe(this.topic, { qos: 1 }, (err) => {
            if (err) {
              this.emit('error', 'Could not join the room. Try again.');
              this.close(false);
              return;
            }
            onReady();
          });
        });
      };
      tryNext();
    }

    bind(client) {
      client.on('message', (topic, payload) => {
        if (this.client !== client || topic !== this.topic) return;
        this.onMessage(payload);
      });
      const lost = () => this.connectionLost(client);
      client.on('close', lost);
      client.on('offline', lost);
      client.on('error', lost);
    }

    connectionLost(client) {
      if (this.client !== client || this.closedByUser || !this.active) return;
      this.active = false;
      this.stopTimers();
      if (this.paired) this.emit('left', 'Connection lost. Press Escape to go back.');
      else this.emit('error', 'Online connection lost. Try again.');
    }

    startTimers() {
      this.stopTimers();
      this.aliveTimer = setInterval(() => {
        if (this.active && this.client && this.client.connected) {
          this.sendRaw({ type: 'alive', sender: this.id, role: this.role }, 0);
        }
      }, 3000);
      this.watchTimer = setInterval(() => {
        if (!this.active || !this.paired) return;
        if (this.lastPeerSeen && Date.now() - this.lastPeerSeen > 15000) {
          this.paired = false;
          this.emit('left', 'Opponent left. Press Escape to go back.');
        }
      }, 1000);
    }

    stopTimers() {
      const keys = ['joinTimer', 'helloTimer', 'aliveTimer', 'watchTimer'];
      for (const key of keys) {
        if (this[key]) {
          clearTimeout(this[key]);
          clearInterval(this[key]);
          this[key] = null;
        }
      }
    }

    sendRaw(obj, qos) {
      if (!this.client || !this.client.connected || !this.topic) return false;
      this.client.publish(this.topic, JSON.stringify(obj), { qos: qos || 0 });
      return true;
    }

    send(type, data, qos) {
      if (!this.active) return false;
      return this.sendRaw(
        Object.assign({ type, sender: this.id, role: this.role }, data || {}),
        qos
      );
    }

    onMessage(payload) {
      let msg;
      try { msg = JSON.parse(payload.toString()); } catch (err) { return; }
      if (!msg || msg.sender === this.id) return;

      if (msg.type === 'hello') {
        if (this.role !== 'host' || !this.active) return;
        if (this.paired && msg.sender !== this.peerId) {
          this.sendRaw({ type: 'room_full', sender: this.id, target: msg.sender }, 0);
          return;
        }
        if (!this.paired) {
          this.paired = true;
          this.peerId = msg.sender;
          this.lastPeerSeen = Date.now();
          this.sendRaw({ type: 'welcome', sender: this.id }, 1);
          this.emit('peer');
        } else {
          this.lastPeerSeen = Date.now();
          this.sendRaw({ type: 'welcome', sender: this.id }, 0);
        }
        return;
      }

      if (this.role === 'guest' && msg.type === 'welcome' && !this.paired) {
        this.paired = true;
        this.peerId = msg.sender;
        this.lastPeerSeen = Date.now();
        this.stopJoinTimers();
        this.emit('peer');
        return;
      }

      if (this.role === 'guest' && msg.type === 'room_full' &&
          (!msg.target || msg.target === this.id)) {
        this.paired = false;
        this.stopJoinTimers();
        this.emit('full');
        this.close(false);
        return;
      }

      if (!this.paired || msg.sender !== this.peerId) return;
      this.lastPeerSeen = Date.now();

      switch (msg.type) {
        case 'bye':
          this.paired = false;
          this.emit('left', 'Opponent left. Press Escape to go back.');
          break;
        case 'pick': this.emit('pick', msg.fighter); break;
        case 'ready': this.emit('ready', msg.fighter); break;
        case 'start': this.emit('start', msg); break;
        case 'input': this.emit('input', msg); break;
        case 'state': this.emit('state', msg); break;
        case 'end': this.emit('end', msg); break;
        case 'rematch': this.emit('rematch'); break;
        case 'rematch_start': this.emit('rematchStart', msg); break;
        case 'pause': this.emit('pause'); break;
        case 'resume': this.emit('resume'); break;
        default: break;
      }
    }

    stopJoinTimers() {
      if (this.helloTimer) { clearInterval(this.helloTimer); this.helloTimer = null; }
      if (this.joinTimer) { clearTimeout(this.joinTimer); this.joinTimer = null; }
    }

    createRoom() {
      if (!this.available()) return;
      this.close(false);
      this.lastSeq = -1;
      const code = makeCode();
      this.connect(code, 'host', () => {
        this.emit('room', { code, role: 'host', link: this.roomLink(code) });
      });
    }

    joinRoom(code) {
      if (!this.available()) return;
      const clean = String(code == null ? '' : code).trim();
      if (!CODE_RE.test(clean)) {
        this.emit('error', 'Enter a 4-digit room code.');
        return;
      }
      this.close(false);
      this.lastSeq = -1;
      this.connect(clean, 'guest', () => {
        this.emit('room', { code: clean, role: 'guest', link: this.roomLink(clean) });
        const hello = () => {
          if (this.active && !this.paired) {
            this.sendRaw({ type: 'hello', sender: this.id }, 0);
          }
        };
        hello();
        if (this.helloTimer) clearInterval(this.helloTimer);
        this.helloTimer = setInterval(hello, 1200);
        if (this.joinTimer) clearTimeout(this.joinTimer);
        this.joinTimer = setTimeout(() => {
          if (this.active && !this.paired) {
            this.emit('notfound');
            this.close(false);
          }
        }, 6000);
      });
    }

    close(announce) {
      this.closedByUser = true;
      this.stopTimers();
      if (announce && this.active) {
        this.sendRaw({ type: 'bye', sender: this.id, role: this.role, reason: 'leave' }, 0);
      }
      this.active = false;
      this.paired = false;
      this.connecting = false;
      if (this.client) {
        const client = this.client;
        this.client = null;
        try { client.end(true); } catch (err) { /* ignore */ }
      }
    }

    leaveRoom() {
      this.close(true);
      this.role = null;
      this.code = '';
      this.topic = '';
    }

    sendPick(fighter) { return this.send('pick', { fighter }, 1); }
    sendReady(fighter) { return this.send('ready', { fighter }, 1); }
    sendStart(hostFighter, guestFighter) {
      return this.send('start', { h: hostFighter, g: guestFighter }, 1);
    }
    sendInput(seq, dir, block, actions) {
      return this.send('input', {
        seq,
        x: +dir.x.toFixed(2),
        z: +dir.z.toFixed(2),
        block: !!block,
        a: actions
      }, 0);
    }
    sendState(state) { return this.send('state', state, 0); }
    sendEnd(winner, hostStats, guestStats, meta) {
      return this.send('end', Object.assign({ winner, hostStats, guestStats }, meta || {}), 1);
    }
    sendRematch() { return this.send('rematch', {}, 1); }
    sendRematchStart(meta) { return this.send('rematch_start', meta || {}, 1); }
    sendPause() { return this.send('pause', {}, 1); }
    sendResume() { return this.send('resume', {}, 1); }
  }

  G.Net = new Net();

  window.addEventListener('pagehide', () => {
    const net = G.Net;
    if (net && net.active) {
      net.sendRaw({ type: 'bye', sender: net.id, role: net.role, reason: 'pagehide' }, 0);
      net.close(false);
    }
  });
})();
