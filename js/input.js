(function () {
  'use strict';
  const G = window.G;

  class Input {
    constructor(canvas, game) {
      this.canvas = canvas;
      this.game = game;
      this.keys = new Set();
      this.pressed = new Set();
      this.leftJust = false;
      this.rightJust = false;
      this.dx = 0;
      this.dy = 0;

      const blocked = new Set(['Space', 'Tab', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

      const isTyping = (e) => {
        const t = e.target;
        return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      };

      window.addEventListener('keydown', (e) => {
        if (isTyping(e)) return;
        if (e.code === 'Escape') {
          e.preventDefault();
          game.handleEscape();
          return;
        }
        if (e.code === 'Enter') {
          game.handleEnter();
          return;
        }
        if (blocked.has(e.code) && game.state === 'playing') e.preventDefault();
        if (!e.repeat) this.pressed.add(e.code);
        this.keys.add(e.code);
      });

      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.code);
      });

      window.addEventListener('blur', () => {
        this.keys.clear();
      });

      canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0) {
          this.leftJust = true;
          if (game.state === 'playing') this.requestLock();
        } else if (e.button === 2) {
          e.preventDefault();
          this.rightJust = true;
        }
      });

      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('mousemove', (e) => {
        if (game.state !== 'playing') return;
        this.dx += e.movementX || 0;
        this.dy += e.movementY || 0;
      });

      document.addEventListener('pointerlockchange', () => {
        const locked = document.pointerLockElement === canvas;
        game.pointerLocked = locked;
        if (locked) game.everLocked = true;
        else if (game.state === 'playing' && game.everLocked) game.pause();
      });

      document.addEventListener('pointerlockerror', () => {
        game.lockUnavailable = true;
      });
    }

    consume(code) {
      if (!this.pressed.has(code)) return false;
      this.pressed.delete(code);
      return true;
    }

    requestLock() {
      if (document.pointerLockElement === this.canvas) return;
      try {
        const result = this.canvas.requestPointerLock();
        if (result && result.catch) result.catch(() => { this.game.lockUnavailable = true; });
      } catch (err) {
        this.game.lockUnavailable = true;
      }
    }

    endFrame() {
      this.pressed.clear();
      this.leftJust = false;
      this.rightJust = false;
      this.dx = 0;
      this.dy = 0;
    }
  }

  G.Input = Input;
})();
