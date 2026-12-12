(function () {
  'use strict';
  const G = window.G;

  class DummyAI {
    constructor(self, target, ui) {
      this.self = self;
      this.target = target;
      this.ui = ui;
      this.enabled = true;
      this.moveDir = new THREE.Vector3();
      this.wantBlock = false;
      this.reset();
    }

    reset() {
      this.think = 0;
      this.attackCd = 1.1;
      this.blockCd = 1.5;
      this.blockTimer = 0;
      this.retreat = 0;
      this.specialCd = 1.8 + Math.random() * 1.4;
      this.ultCd = 1.2;
      this.strafe = Math.random() < 0.5 ? 1 : -1;
      this.strafeTimer = 1.2;
      this.moveDir.set(0, 0, 0);
      this.wantBlock = false;
    }

    onSelfDamaged() {
      this.retreat = 0.45 + Math.random() * 0.5;
      this.blockTimer = 0;
      this.attackCd = Math.max(this.attackCd, 0.45 + Math.random() * 0.45);
    }

    update(dt) {
      const self = this.self;
      const target = this.target;
      this.attackCd = Math.max(0, this.attackCd - dt);
      this.blockCd = Math.max(0, this.blockCd - dt);
      this.specialCd = Math.max(0, this.specialCd - dt);
      this.ultCd = Math.max(0, this.ultCd - dt);
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafe = -this.strafe;
        this.strafeTimer = 1 + Math.random() * 1.6;
      }

      this.moveDir.set(0, 0, 0);
      this.wantBlock = false;

      if (!this.enabled || self.dead || target.dead) return;
      if (self.airY > 0.02 || self.hitstunTimer > 0 || self.stunTimer > 0 || self.attack || self.state === 'counter') return;

      const dx = target.pos.x - self.pos.x;
      const dz = target.pos.z - self.pos.z;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;
      const px = -nz * this.strafe;
      const pz = nx * this.strafe;
      const hold = 2.15 * self.reach;
      const strike = 2.55 * self.reach;

      if (this.blockTimer > 0) {
        this.blockTimer -= dt;
        this.wantBlock = self.stamina > 8;
        if (dist > 3.4) this.blockTimer = Math.min(this.blockTimer, 0.08);
        return;
      }

      if (this.retreat > 0) {
        this.retreat -= dt;
        this.moveDir.set(-nx * 0.75 + px * 0.55, 0, -nz * 0.75 + pz * 0.55).normalize();
        if (this.blockCd <= 0 && Math.random() < 0.03) {
          this.blockTimer = 0.25;
          this.blockCd = 1.3;
        }
        return;
      }

      this.think -= dt;
      if (this.think <= 0) {
        this.think = 0.14 + Math.random() * 0.18;
        const threat = target.attack && target.attack.phase !== 'recovery';

        /* guard tank: read the swing and counter it */
        const counterId = self.specials.e;
        const counterDef = self.attacks[counterId];
        if (counterDef && counterDef.counter && threat && dist < 3.6 &&
            (self.cooldowns[counterId] || 0) <= 0 && Math.random() < 0.55) {
          if (self.tryAttack(counterId, target)) {
            if (this.ui) this.ui.showHint(self.def.name + ' sets a Counter Stance — do not swing into it.', 'bad');
            this.specialCd = 2.4;
            return;
          }
        }

        if (threat && dist < 3.8 && this.blockCd <= 0 && self.stamina > 15 && Math.random() < 0.42) {
          this.blockTimer = 0.4 + Math.random() * 0.55;
          this.blockCd = 0.9 + Math.random() * 0.9;
          return;
        }

        if (self.meter >= G.CONFIG.meter.max && this.ultCd <= 0 && dist < 7 && Math.random() < 0.55) {
          if (self.tryAttack(self.ultId, target)) {
            this.attackCd = 1.4;
            this.ultCd = 2.2;
            return;
          }
        }

        if (this.attackCd <= 0 && dist < strike && Math.random() < 0.72) {
          this.attack();
          return;
        }

        if (this.specialCd <= 0 && this.useSpecial(dist)) return;

        if (this.blockCd <= 0 && dist < 3.3 && self.stamina > 25 && Math.random() < 0.08) {
          this.blockTimer = 0.45;
          this.blockCd = 1.7 + Math.random();
        }
      }

      if (dist > hold) {
        this.moveDir.set(nx + px * 0.16, 0, nz + pz * 0.16).normalize();
      } else if (dist < 1.5) {
        this.moveDir.set(-nx, 0, -nz);
      } else {
        this.moveDir.set(px, 0, pz);
      }
    }

    useSpecial(dist) {
      const self = this.self;
      const keys = ['q', 'e', 'r'];
      const options = [];
      for (const key of keys) {
        const id = self.specials[key];
        const def = self.attacks[id];
        if (!def || def.counter) continue;
        if ((self.cooldowns[id] || 0) > 0) continue;
        if (def.projectile && dist > 2.4 && dist < 9.5) options.push(def);
        else if (!def.projectile && dist < 3.9) options.push(def);
      }
      if (!options.length) return false;
      const def = options[Math.floor(Math.random() * options.length)];
      if (!self.tryAttack(def.id, this.target)) return false;
      self.yaw += (Math.random() - 0.5) * 0.12;
      this.specialCd = 2.2 + Math.random() * 2.1;
      this.attackCd = Math.max(this.attackCd, 0.8);
      if (this.ui) {
        this.ui.showHint(
          self.def.name + ' — ' + def.name + (def.projectile ? ' thrown. Dash or block.' : ' incoming.'),
          'bad'
        );
      }
      return true;
    }

    attack() {
      const self = this.self;
      const heavy = Math.random() < 0.3;
      const id = heavy ? self.def.aiMoves.heavy.id : self.def.aiMoves.light.id;
      if (!self.tryAttack(id, this.target)) return;
      self.yaw += (Math.random() - 0.5) * 0.26;
      this.attackCd = (heavy ? 2.0 : 1.2) + Math.random() * 1.1;
      if (heavy && this.ui) {
        this.ui.showHint('Heavy overhead — block it or parry the wind-up.', 'bad');
      }
    }
  }

  G.DummyAI = DummyAI;
})();
