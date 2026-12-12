(function () {
  'use strict';
  const G = window.G;
  const KEY = 'cursedArena.muted.v1';

  function readMuted() {
    try { return localStorage.getItem(KEY) === '1'; } catch (err) { return false; }
  }

  /*
   * Small synthesized sounds. There are no audio files. Every sound is short,
   * soft, and limited so many hits cannot stack into noise.
   */
  class ArenaAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.comp = null;
      this.noise = null;
      this.muted = readMuted();
      this.last = {};
      this.counts = {};
      this.recent = [];
      this.voices = 0;
      this.btn = document.getElementById('mute-btn');
      if (this.btn) {
        this.btn.addEventListener('click', (event) => {
          event.stopPropagation();
          this.toggle();
        });
        this.syncButton();
      }
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch (err) {
        return null;
      }
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -20;
      this.comp.knee.value = 18;
      this.comp.ratio.value = 5;
      this.comp.attack.value = 0.004;
      this.comp.release.value = 0.22;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.comp);
      this.comp.connect(this.ctx.destination);
      this.ctx.onstatechange = () => this.syncButton();

      const len = Math.floor(this.ctx.sampleRate * 0.9);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.55;
      this.noise = buffer;
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = !!muted;
      try { localStorage.setItem(KEY, this.muted ? '1' : '0'); } catch (err) { /* ignore */ }
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
      }
      this.syncButton();
    }

    toggle() {
      this.init();
      this.setMuted(!this.muted);
    }

    syncButton() {
      if (!this.btn) return;
      this.btn.textContent = this.muted ? 'SOUND OFF' : 'SOUND ON';
      this.btn.setAttribute('aria-pressed', this.muted ? 'true' : 'false');
      this.btn.setAttribute('aria-label', this.muted ? 'Sound is off. Turn sound on.' : 'Sound is on. Mute sound.');
      this.btn.classList.toggle('muted', this.muted);
    }

    gapFor(name) {
      return {
        hit: 55,
        heavy: 90,
        parry: 100,
        block: 90,
        dash: 140,
        ult: 700,
        victory: 1200,
        defeat: 1200
      }[name] || 60;
    }

    tone(type, f0, f1, dur, peak, when, filterFreq) {
      const ctx = this.ctx;
      if (!ctx) return;
      const t = ctx.currentTime + (when || 0);
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      let node = osc;
      if (filterFreq) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(filterFreq, t);
        osc.connect(filter);
        node = filter;
      }
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      node.connect(gain);
      gain.connect(this.master);
      this.voices++;
      osc.onended = () => {
        this.voices = Math.max(0, this.voices - 1);
        try { gain.disconnect(); } catch (err) { /* ignore */ }
        try { osc.disconnect(); } catch (err) { /* ignore */ }
      };
      osc.start(t);
      osc.stop(t + dur + 0.04);
    }

    noiseBurst(dur, peak, when, type, f0, f1) {
      const ctx = this.ctx;
      if (!ctx || !this.noise) return;
      const t = ctx.currentTime + (when || 0);
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = type || 'bandpass';
      filter.frequency.setValueAtTime(Math.max(40, f0), t);
      if (f1 && f1 !== f0) filter.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      filter.Q.value = 0.9;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
      src.stop(t + dur + 0.03);
      src.onended = () => {
        try { gain.disconnect(); } catch (err) { /* ignore */ }
        try { filter.disconnect(); } catch (err) { /* ignore */ }
      };
    }

    play(name) {
      if (this.muted) return false;
      const ctx = this.init();
      if (!ctx) return false;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = performance.now();
      if (now - (this.last[name] || 0) < this.gapFor(name)) return false;
      if (this.voices > 6 && name !== 'victory' && name !== 'defeat') return false;
      this.last[name] = now;
      this.counts[name] = (this.counts[name] || 0) + 1;
      this.recent.push(name);
      if (this.recent.length > 24) this.recent.shift();

      switch (name) {
        case 'hit':
          this.tone('triangle', 150, 72, 0.13, 0.2, 0, 950);
          this.noiseBurst(0.06, 0.05, 0, 'lowpass', 700, 300);
          break;
        case 'heavy':
          this.tone('sine', 96, 40, 0.28, 0.28, 0, 500);
          this.tone('triangle', 180, 60, 0.16, 0.12, 0, 700);
          this.noiseBurst(0.14, 0.1, 0, 'lowpass', 1100, 300);
          break;
        case 'parry':
          this.tone('triangle', 1046, 1046, 0.2, 0.1, 0, 5200);
          this.tone('triangle', 1568, 1568, 0.24, 0.08, 0.012, 6200);
          this.tone('sine', 2093, 2093, 0.18, 0.04, 0.02, 7000);
          break;
        case 'block':
          this.tone('square', 330, 240, 0.09, 0.1, 0, 1800);
          this.tone('triangle', 520, 380, 0.07, 0.06, 0.01, 2200);
          this.noiseBurst(0.05, 0.06, 0, 'bandpass', 1600, 900);
          break;
        case 'dash':
          this.noiseBurst(0.18, 0.13, 0, 'bandpass', 520, 1900);
          break;
        case 'ult':
          this.tone('sawtooth', 110, 420, 0.7, 0.09, 0, 1400);
          this.tone('sine', 220, 840, 0.62, 0.1, 0.04, 2000);
          this.noiseBurst(0.6, 0.05, 0, 'bandpass', 300, 1500);
          break;
        case 'victory':
          this.tone('triangle', 523, 523, 0.16, 0.13, 0, 2800);
          this.tone('triangle', 659, 659, 0.16, 0.12, 0.13, 3000);
          this.tone('triangle', 784, 784, 0.2, 0.13, 0.26, 3200);
          this.tone('triangle', 1046, 1046, 0.42, 0.12, 0.4, 3600);
          break;
        case 'defeat':
          this.tone('triangle', 330, 330, 0.22, 0.11, 0, 1800);
          this.tone('triangle', 262, 262, 0.26, 0.11, 0.2, 1600);
          this.tone('sine', 196, 165, 0.48, 0.1, 0.46, 1000);
          break;
        default:
          return false;
      }
      return true;
    }
  }

  G.Audio = new ArenaAudio();
})();
