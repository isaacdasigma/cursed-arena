(function () {
  'use strict';
  const G = window.G;
  const CFG = G.CONFIG;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const approach = (cur, target, delta) => {
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= delta) return target;
    return cur + Math.sign(diff) * delta;
  };

  class Fighter {
    constructor(scene, opts) {
      this.scene = scene;
      this.isPlayer = !!opts.isPlayer;
      this.def = opts.def;
      this.label = opts.def.name;
      this.attacks = opts.def.attacks;
      this.lightChain = opts.def.lightChain;
      this.specials = opts.def.specials;
      this.ultId = opts.def.ult;
      this.maxHp = opts.def.hp;
      this.speed = opts.def.speed * (this.isPlayer ? 1 : 0.9);
      this.power = opts.def.power;
      this.reach = opts.def.reach;
      this.headHeight = 1.87 * (opts.def.scale || 1);

      this.pos = new THREE.Vector3(opts.x || 0, 0, opts.z || 0);
      this.forward = new THREE.Vector3(0, 0, 1);
      this.moveVel = new THREE.Vector3();
      this.push = new THREE.Vector3();
      this.inputDir = new THREE.Vector3();
      this.desiredVel = new THREE.Vector3();
      this.yaw = opts.yaw || 0;

      this.hp = this.maxHp;
      this.stamina = CFG.stamina.max;
      this.meter = 0;
      this.state = 'idle';
      this.dead = false;
      this.attack = null;
      this.lastOpponent = null;
      this.chainIndex = 0;
      this.chainQueued = false;
      this.hitstunTimer = 0;
      this.stunTimer = 0;
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.dashDir = new THREE.Vector3(0, 0, 1);
      this.invulnTimer = 0;
      this.parryTimer = 0;
      this.parryRecoverTimer = 0;
      this.parryCooldown = 0;
      this.counterTimer = 0;
      this.counterStance = 0;
      this.counterDef = null;
      this.staminaRegenDelay = 0;
      this.airY = 0;
      this.vy = 0;
      this.launched = false;
      this.flashTimer = 0;
      this.time = 0;
      this.walkPhase = 0;
      this.airSpin = 0;
      this.dashFxTimer = 0;
      this.cooldowns = {};
      this.wantBlock = false;
      this.lockedOn = true;

      this.buildAvatar();
      this.buildGround();
      this.reset(this.pos.x, this.pos.z, this.yaw);
    }

    buildAvatar() {
      const av = G.Avatar.build(this.def);
      this.scene.add(av.root);
      this.root = av.root;
      this.body = av.body;
      this.headPivot = av.headPivot;
      this.armL = av.armL;
      this.armR = av.armR;
      this.legL = av.legL;
      this.legR = av.legR;
      this.shieldGroup = av.blockShield;
      this.parryOrb = av.parryOrb;
      this.mats = av.glowMats;
      for (const m of this.mats) {
        m.userData.baseEmissive = m.emissive.getHex();
        m.userData.baseIntensity = m.emissiveIntensity;
      }
      this.glowMats = av.glowMats;
    }

    buildGround() {
      const ground = new THREE.Group();
      this.scene.add(ground);
      this.ground = ground;
      const blob = new THREE.Mesh(
        new THREE.CircleGeometry(0.58, 16),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
      );
      blob.rotation.x = -Math.PI / 2;
      blob.position.y = 0.012;
      ground.add(blob);
      this.blob = blob;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.52, 0.62, 24),
        new THREE.MeshBasicMaterial({
          color: this.def.colors.accent, transparent: true, opacity: 0.5,
          side: THREE.DoubleSide, depthWrite: false
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      ground.add(ring);
      this.groundRing = ring;
      this.groundRingBase = new THREE.Color(this.def.colors.accent);
    }

    dispose() {
      this.scene.remove(this.root);
      this.scene.remove(this.ground);
      G.Avatar.dispose(this.root);
      this.ground.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) n.material.dispose();
      });
    }

    /* ---------- lifecycle ---------- */

    reset(x, z, yaw) {
      this.pos.set(x, 0, z);
      this.yaw = yaw;
      this.hp = this.maxHp;
      this.stamina = CFG.stamina.max;
      this.meter = 0;
      this.state = 'idle';
      this.dead = false;
      this.attack = null;
      this.lastOpponent = null;
      this.chainIndex = 0;
      this.chainQueued = false;
      this.hitstunTimer = 0;
      this.stunTimer = 0;
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.invulnTimer = 0;
      this.parryTimer = 0;
      this.parryRecoverTimer = 0;
      this.parryCooldown = 0;
      this.counterTimer = 0;
      this.counterStance = 0;
      this.counterDef = null;
      this.staminaRegenDelay = 0;
      this.airY = 0;
      this.vy = 0;
      this.airSpin = 0;
      this.launched = false;
      this.moveVel.set(0, 0, 0);
      this.push.set(0, 0, 0);
      this.cooldowns = {};
      for (const id in this.attacks) {
        if (this.attacks[id].cooldown) this.cooldowns[id] = 0;
      }
      this.flashTimer = 0;
      this.restoreMats();
      this.time = 0;
      this.walkPhase = 0;
      this.wantBlock = false;
      this.shieldGroup.visible = false;
      this.parryOrb.visible = false;
      this.body.rotation.set(0, 0, 0);
      this.body.position.set(0, 0, 0);
      this.root.rotation.set(0, yaw, 0);
      this.root.position.set(x, 0, z);
      this.armL.rotation.set(0, 0, 0.06);
      this.armR.rotation.set(0, 0, -0.06);
      this.legL.rotation.set(0, 0, 0);
      this.legR.rotation.set(0, 0, 0);
      this.headPivot.rotation.set(0, 0, 0);
      this.syncMesh();
    }

    /* ---------- helpers ---------- */

    canAct() {
      return !this.dead &&
        !this.attack &&
        this.hitstunTimer <= 0 &&
        this.stunTimer <= 0 &&
        this.dashTimer <= 0 &&
        this.airY <= 0.01 &&
        this.state !== 'parry' &&
        this.state !== 'counter';
    }

    invulnerable() {
      return this.invulnTimer > 0 || this.dashTimer > 0;
    }

    facePoint(x, z) {
      this.yaw = Math.atan2(x - this.pos.x, z - this.pos.z);
    }

    addMeter(n) {
      const scale = this.isPlayer ? 1 : CFG.meter.aiScale;
      this.meter = clamp(this.meter + n * scale, 0, CFG.meter.max);
    }

    flash(color) {
      this.flashTimer = 0.11;
      const hex = color == null ? 0xffffff : color;
      for (const m of this.mats) {
        m.emissive.setHex(hex);
        m.emissiveIntensity = 0.75;
      }
    }

    restoreMats() {
      for (const m of this.mats) {
        m.emissive.setHex(m.userData.baseEmissive);
        m.emissiveIntensity = m.userData.baseIntensity;
      }
    }

    /* ---------- actions ---------- */

    tryLight(opponent) {
      if (this.dead) return false;
      if (this.attack) {
        if (this.attack.def.kind === 'light' && this.chainIndex < this.lightChain.length - 1) {
          this.chainQueued = true;
          return true;
        }
        return false;
      }
      if (!this.canAct()) return false;
      return this.tryAttack(this.lightChain[0], opponent);
    }

    tryAttack(id, opponent) {
      const def = this.attacks[id];
      if (!def || this.dead || !this.canAct()) return false;
      if (def.cooldown && (this.cooldowns[id] || 0) > 0) return false;
      if (def.kind === 'ultimate' && this.meter < CFG.meter.max) return false;

      if (def.counter) {
        if (def.cooldown) this.cooldowns[id] = def.cooldown;
        this.counterStance = def.counter;
        this.counterDef = def;
        this.state = 'counter';
        this.wantBlock = false;
        this.chainQueued = false;
        this.moveVel.set(0, 0, 0);
        if (opponent && !opponent.dead) this.facePoint(opponent.pos.x, opponent.pos.z);
        return true;
      }

      if (def.cooldown) this.cooldowns[id] = def.cooldown;
      if (def.kind === 'ultimate') this.meter = 0;
      if (def.kind === 'light') {
        this.chainIndex = this.lightChain.indexOf(id);
        if (this.chainIndex < 0) this.chainIndex = 0;
      } else {
        this.chainIndex = 0;
      }
      this.chainQueued = false;
      this.wantBlock = false;
      this.shieldGroup.visible = false;
      this.state = 'attack';
      this.moveVel.set(0, 0, 0);
      this.attack = {
        def,
        phase: 'windup',
        t: 0,
        hit: false,
        hitsDone: 0,
        nextHit: 0,
        landed: false
      };

      if (opponent && !opponent.dead) {
        const d = Math.hypot(opponent.pos.x - this.pos.x, opponent.pos.z - this.pos.z);
        if (d < 12) this.facePoint(opponent.pos.x, opponent.pos.z);
      }
      return true;
    }

    tryDash(dir) {
      if (!this.canAct() || this.dashCooldown > 0) return false;
      this.state = 'dash';
      this.dashTimer = CFG.dash.duration;
      this.invulnTimer = CFG.dash.invuln;
      this.dashCooldown = CFG.dash.cooldown + CFG.dash.duration;
      this.shieldGroup.visible = false;
      this.wantBlock = false;
      this.moveVel.set(0, 0, 0);
      if (dir && dir.lengthSq() > 0.001) {
        this.dashDir.copy(dir).normalize();
      } else {
        this.dashDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      }
      this.yaw = Math.atan2(this.dashDir.x, this.dashDir.z);
      return true;
    }

    tryParry() {
      if (!this.canAct() || this.parryCooldown > 0) return false;
      this.state = 'parry';
      this.parryTimer = CFG.parry.window;
      this.parryRecoverTimer = CFG.parry.window + CFG.parry.recover;
      this.parryCooldown = CFG.parry.cooldown;
      this.shieldGroup.visible = false;
      this.moveVel.set(0, 0, 0);
      return true;
    }

    parrySucceed() {
      this.state = 'idle';
      this.parryTimer = 0;
      this.parryRecoverTimer = 0;
      this.counterTimer = CFG.counterWindow;
      this.addMeter(CFG.meter.parryGain);
    }

    getStunned(seconds) {
      if (this.dead) return;
      this.attack = null;
      this.chainIndex = 0;
      this.chainQueued = false;
      this.counterStance = 0;
      this.counterDef = null;
      this.state = 'stunned';
      this.stunTimer = seconds;
      this.hitstunTimer = 0;
      this.dashTimer = 0;
      this.moveVel.set(0, 0, 0);
      this.shieldGroup.visible = false;
      this.flash(0xcfe9ff);
    }

    guardBreak() {
      this.stamina = 0;
      this.staminaRegenDelay = 1.2;
      this.state = 'stunned';
      this.stunTimer = CFG.stamina.guardBreakStun;
      this.attack = null;
      this.counterStance = 0;
      this.counterDef = null;
      this.moveVel.set(0, 0, 0);
      this.shieldGroup.visible = false;
      this.flash(0x9fc8ff);
    }

    applyHitstun(def) {
      if (this.dead) return;
      this.attack = null;
      this.chainIndex = 0;
      this.chainQueued = false;
      this.counterStance = 0;
      this.counterDef = null;
      this.state = 'hitstun';
      this.hitstunTimer = Math.max(0.18, def.hitstun || 0.3);
      this.dashTimer = 0;
      this.moveVel.set(0, 0, 0);
      this.shieldGroup.visible = false;
    }

    launch(power) {
      if (this.dead) return;
      this.vy = power;
      this.airY = Math.max(this.airY, 0.04);
      this.launched = true;
    }

    /* ---------- update ---------- */

    tickTimers(dt) {
      this.time += dt;
      for (const k in this.cooldowns) {
        if (this.cooldowns[k] > 0) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
      }
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      this.parryCooldown = Math.max(0, this.parryCooldown - dt);
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.flashTimer > 0) {
        this.flashTimer -= dt;
        if (this.flashTimer <= 0) this.restoreMats();
      }
      if (this.counterTimer > 0) this.counterTimer = Math.max(0, this.counterTimer - dt);

      if (this.hitstunTimer > 0) {
        this.hitstunTimer -= dt;
        if (this.hitstunTimer <= 0 && this.state === 'hitstun') this.state = 'idle';
      }
      if (this.stunTimer > 0) {
        this.stunTimer -= dt;
        if (this.stunTimer <= 0 && this.state === 'stunned') this.state = 'idle';
      }
      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        if (this.dashTimer <= 0 && this.state === 'dash') this.state = 'idle';
      }
    }

    update(dt, game, opponent, input) {
      this.lastOpponent = opponent || null;
      this.tickTimers(dt);

      if (this.dead) {
        this.moveVel.multiplyScalar(Math.exp(-12 * dt));
        this.applyPhysics(dt, game);
        this.animate(dt);
        this.syncMesh();
        return;
      }

      if (this.state === 'block') {
        this.stamina = Math.max(0, this.stamina - CFG.stamina.drain * dt);
        this.staminaRegenDelay = CFG.stamina.delay;
        if (this.stamina <= 0) {
          this.guardBreak();
          if (this.isPlayer) game.ui.showHint('Guard broken — your stamina is empty.', 'bad');
          else game.ui.showHint('Guard broken — free hits.', 'good');
        }
      } else if (this.staminaRegenDelay > 0) {
        this.staminaRegenDelay -= dt;
      } else {
        this.stamina = Math.min(CFG.stamina.max, this.stamina + CFG.stamina.regen * dt);
      }

      const busy = this.hitstunTimer > 0 || this.stunTimer > 0;

      if (this.dashTimer > 0) {
        this.updateDash(dt, game);
      } else if (busy) {
        this.moveVel.multiplyScalar(Math.exp(-10 * dt));
        this.shieldGroup.visible = false;
      } else if (this.attack) {
        this.updateAttack(dt, game, opponent);
        this.moveVel.multiplyScalar(Math.exp(-12 * dt));
      } else if (this.state === 'counter') {
        this.counterStance = Math.max(0, this.counterStance - dt);
        this.moveVel.multiplyScalar(Math.exp(-16 * dt));
        this.wantBlock = false;
        if (this.counterStance <= 0) {
          this.counterStance = 0;
          this.counterDef = null;
          this.state = 'idle';
        }
      } else if (this.airY > 0.05) {
        this.moveVel.multiplyScalar(Math.exp(-6 * dt));
        this.shieldGroup.visible = false;
      } else if (this.state === 'parry') {
        this.parryTimer = Math.max(0, this.parryTimer - dt);
        this.parryRecoverTimer -= dt;
        this.moveVel.multiplyScalar(Math.exp(-16 * dt));
        if (this.parryRecoverTimer <= 0) this.state = 'idle';
      } else if (this.state === 'win') {
        this.moveVel.multiplyScalar(Math.exp(-12 * dt));
      } else {
        if (input.wantBlock && this.airY <= 0.01 && this.stamina > 0.5) {
          if (this.state !== 'block') this.state = 'block';
        } else if (this.state === 'block') {
          this.state = 'idle';
        }

        const speed = (this.state === 'block' ? CFG.blockSpeed : this.speed);
        const dir = input.dir || this.inputDir;
        this.desiredVel.copy(dir).multiplyScalar(speed);
        const k = 1 - Math.exp(-16 * dt);
        this.moveVel.x += (this.desiredVel.x - this.moveVel.x) * k;
        this.moveVel.z += (this.desiredVel.z - this.moveVel.z) * k;

        if (input.lockedOn && opponent && !opponent.dead) {
          const targetYaw = Math.atan2(opponent.pos.x - this.pos.x, opponent.pos.z - this.pos.z);
          this.yaw = approach(this.yaw, targetYaw, dt * 14);
        } else if (dir.lengthSq() > 0.001 && this.state !== 'block') {
          const targetYaw = Math.atan2(dir.x, dir.z);
          this.yaw = approach(this.yaw, targetYaw, dt * CFG.turnSpeed);
        }
      }

      this.shieldGroup.visible = this.state === 'block' || this.state === 'counter';
      this.parryOrb.visible = this.state === 'parry' && this.parryTimer > 0;
      if (this.parryOrb.visible) {
        this.parryOrb.rotation.z += dt * 9;
        this.parryOrb.scale.setScalar(0.95 + Math.sin(this.time * 30) * 0.08);
      }

      if (this.flashTimer <= 0) {
        const windingUp = this.attack && this.attack.phase === 'windup' &&
          this.attack.def.kind !== 'light';
        const pulse = windingUp ? 0.22 + Math.sin(this.time * 24) * 0.12 : 0;
        for (const m of this.glowMats) {
          if (windingUp) {
            m.emissive.copy(this.groundRingBase);
            m.emissiveIntensity = pulse;
          } else if (m.emissiveIntensity !== m.userData.baseIntensity) {
            m.emissive.setHex(m.userData.baseEmissive);
            m.emissiveIntensity = m.userData.baseIntensity;
          }
        }
      }

      this.applyPhysics(dt, game);
      this.animate(dt);
      this.syncMesh();
    }

    updateDash(dt, game) {
      this.pos.addScaledVector(this.dashDir, CFG.dash.speed * dt);
      this.invulnTimer = Math.max(this.invulnTimer, 0.001);
      if (this.dashTimer <= 0) {
        this.state = 'idle';
        this.invulnTimer = 0;
        this.dashTimer = 0;
      }
      if (!this.dashFxTimer || this.dashFxTimer <= 0) {
        this.dashFxTimer = 0.045;
        if (game && game.fx) game.fx.burst(
          new THREE.Vector3(this.pos.x, 0.6 + this.airY, this.pos.z),
          this.def.colors.accent, 1, 1.2
        );
      }
      this.dashFxTimer = (this.dashFxTimer || 0) - dt;
    }

    updateAttack(dt, game, opponent) {
      const a = this.attack;
      if (!a) return;
      a.t += dt;

      for (let guard = 0; guard < 6; guard++) {
        if (!this.attack) return;
        if (a.phase === 'windup') {
          if (a.t < a.def.windup) break;
          a.t -= a.def.windup;
          a.phase = 'active';
          this.onActiveStart(game, opponent);
        } else if (a.phase === 'active') {
          if (a.def.multi) {
            const interval = a.def.interval || 0.1;
            while (a.hitsDone < a.def.multi && a.t >= a.nextHit) {
              this.checkHit(game, opponent);
              a.hitsDone++;
              a.nextHit += interval;
              if (!this.attack) return;
            }
          } else {
            this.checkHit(game, opponent);
          }
          if (a.t < a.def.active) break;
          a.t -= a.def.active;
          a.phase = 'recovery';
        } else {
          if (a.t < a.def.recovery) break;
          this.finishAttack(game);
          break;
        }
      }
    }

    onActiveStart(game, opponent) {
      const a = this.attack;
      if (!a) return;
      const def = a.def;
      const color = def.fxColor || this.def.colors.accent;

      if (def.teleport && opponent && !opponent.dead) {
        const old = new THREE.Vector3(this.pos.x, 1.0 + this.airY, this.pos.z);
        const behind = 1.55;
        let tx = opponent.pos.x - Math.sin(opponent.yaw) * behind;
        let tz = opponent.pos.z - Math.cos(opponent.yaw) * behind;
        const r = Math.hypot(tx, tz);
        const maxR = CFG.arenaRadius - 0.7;
        if (r > maxR) { tx *= maxR / r; tz *= maxR / r; }
        this.pos.set(tx, 0, tz);
        this.facePoint(opponent.pos.x, opponent.pos.z);
        game.fx.burst(old, color, 12, 4);
        game.fx.burst(new THREE.Vector3(this.pos.x, 1.1, this.pos.z), color, 12, 4);
        game.fx.ring(this.pos, color, 0.2, 2.4, 0.3);
        game.shake = Math.max(game.shake, 0.18);
      }

      if (def.projectile) game.spawnProjectile(this, def);

      if (def.lunge) {
        this.push.x += Math.sin(this.yaw) * def.lunge;
        this.push.z += Math.cos(this.yaw) * def.lunge;
      }
      if (def.retreat) {
        this.push.x -= Math.sin(this.yaw) * def.retreat * 9;
        this.push.z -= Math.cos(this.yaw) * def.retreat * 9;
      }

      if (def.aoe && game && game.fx) {
        game.fx.ring(this.pos, color, 0.35, def.range, 0.38);
        game.fx.ring(this.pos, 0xffffff, 0.2, def.range * 0.7, 0.28);
        game.shake = Math.max(game.shake, def.shake || 0.2);
      }

      if (def.beam && game && game.fx) {
        game.fx.beam(this, def);
        game.ui.flash('ult');
        game.shake = Math.max(game.shake, 0.4);
      }

      if (game && game.fx) {
        if (def.kind === 'ultimate') {
          game.fx.swing(this, color, true);
          game.fx.ring(this.pos, color, 0.4, 8, 0.5);
          game.onUltimate(this, def);
        } else {
          game.fx.swing(this, color, def.damage >= 14);
          if (def.projectile) {
            game.fx.burst(
              new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 0.8, 1.2, this.pos.z + Math.cos(this.yaw) * 0.8),
              color, 6, 2.6
            );
          }
        }
      }
    }

    checkHit(game, opponent) {
      const a = this.attack;
      if (!a || a.def.projectile) return;
      if (!a.def.multi && a.hit) return;
      if (!opponent || opponent.dead) return;
      if (Math.abs(opponent.airY - this.airY) > 2.2) return;

      const dx = opponent.pos.x - this.pos.x;
      const dz = opponent.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > a.def.range + 0.5) return;
      if (dist > 0.001) {
        this.forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        const dot = (dx * this.forward.x + dz * this.forward.z) / dist;
        if (dot < Math.cos(Math.min(Math.PI, a.def.arc))) return;
      }
      if (!a.def.multi) a.hit = true;
      const result = game.resolveHit(this, opponent, a.def);
      if (result !== 'parried' && result !== 'dodged' && result !== 'countered') a.landed = true;
    }

    finishAttack(game) {
      const a = this.attack;
      if (!a) return;
      const def = a.def;
      const next = this.chainIndex + 1;
      this.attack = null;
      this.state = 'idle';

      if (def.kind === 'light' && a.landed && this.chainQueued && next < this.lightChain.length) {
        this.tryAttack(this.lightChain[next], this.lastOpponent);
        return;
      }
      this.chainQueued = false;
      this.chainIndex = 0;
    }

    applyPhysics(dt, game) {
      this.pos.x += (this.moveVel.x + this.push.x) * dt;
      this.pos.z += (this.moveVel.z + this.push.z) * dt;
      this.push.multiplyScalar(Math.exp(-6.5 * dt));

      if (this.airY > 0 || this.vy > 0) {
        this.vy -= 23 * dt;
        this.airY += this.vy * dt;
        if (this.airY <= 0) {
          this.airY = 0;
          if (this.vy < -3 && game && game.fx) {
            game.fx.landDust(this.pos);
            game.shake = Math.max(game.shake || 0, 0.09);
          }
          this.vy = 0;
          if (this.launched) {
            this.launched = false;
            if (this.hitstunTimer < 0.26) this.hitstunTimer = 0.26;
          }
        }
      }

      const r = Math.hypot(this.pos.x, this.pos.z);
      const maxR = CFG.arenaRadius - 0.6;
      if (r > maxR) {
        this.pos.x *= maxR / r;
        this.pos.z *= maxR / r;
        this.push.multiplyScalar(0.4);
      }

      if (game && game.arena) {
        for (const o of game.arena.obstacles) {
          const dx = this.pos.x - o.x;
          const dz = this.pos.z - o.z;
          const d = Math.hypot(dx, dz);
          const min = o.r + 0.45;
          if (d < min && d > 0.0001) {
            this.pos.x = o.x + (dx / d) * min;
            this.pos.z = o.z + (dz / d) * min;
          }
        }
      }
    }

    syncMesh() {
      this.root.position.set(this.pos.x, this.airY, this.pos.z);
      this.root.rotation.y = this.yaw;
      this.forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));

      this.ground.position.set(this.pos.x, 0.02, this.pos.z);
      const air = Math.min(1, this.airY / 3);
      this.ground.scale.setScalar(1 - air * 0.35);
      const ringColor = this.meter >= CFG.meter.max && this.isPlayer ? 0xe676ff : this.groundRingBase.getHex();
      this.groundRing.material.color.setHex(ringColor);
      let ringOpacity = 0.42 * (1 - air * 0.7);
      if (this.isPlayer && this.meter >= CFG.meter.max) {
        ringOpacity = 0.45 + Math.sin(this.time * 8) * 0.15;
      }
      if (this.state === 'counter') ringOpacity = 0.75;
      this.groundRing.material.opacity = ringOpacity;
      this.blob.material.opacity = 0.3 * (1 - air * 0.8);
    }

    /* ---------- procedural animation ---------- */

    animate(dt) {
      const speed = Math.hypot(this.moveVel.x, this.moveVel.z);
      const moveAmt = clamp(speed / this.speed, 0, 1.15);
      this.walkPhase += dt * (3.2 + speed * 1.5);
      const swing = Math.sin(this.walkPhase) * 0.5 * moveAmt;

      let aLx = swing, aRx = -swing, aLz = 0.06, aRz = -0.06;
      let legLx = -swing, legRx = swing;
      let leanX = moveAmt * 0.07, twistY = 0, tiltZ = 0;
      let headX = 0;
      let bob = Math.abs(Math.sin(this.walkPhase)) * 0.04 * moveAmt;

      if (this.dead) {
        tiltZ = 1.45;
        leanX = 0;
        aLx = 0.7;
        aRx = 0.9;
        aLz = 0.5;
        aRz = -0.5;
        legLx = -0.2;
        legRx = 0.25;
        bob = 0;
        headX = -0.25;
      } else if (this.state === 'win') {
        aLx = -2.55;
        aRx = -2.55;
        aLz = 0.35;
        aRz = -0.35;
        bob = Math.abs(Math.sin(this.time * 4)) * 0.06;
        leanX = -0.08;
      } else if (this.state === 'block') {
        aLx = -1.25; aRx = -1.4;
        aLz = 0.5; aRz = -0.38;
        leanX = 0.1;
      } else if (this.state === 'counter') {
        aLx = -1.5; aRx = -1.55;
        aLz = 0.6; aRz = -0.5;
        leanX = 0.08;
        bob = Math.sin(this.time * 10) * 0.01;
      } else if (this.state === 'dash') {
        leanX = 0.42;
        aLx = 0.85;
        aRx = 0.85;
        legLx = -0.4;
        legRx = 0.4;
      } else if (this.state === 'parry') {
        aRx = -1.6;
        aRz = -0.95;
        aLx = -0.45;
        twistY = -0.28;
        leanX = 0.16;
      } else if (this.state === 'stunned') {
        tiltZ = Math.sin(this.time * 26) * 0.12;
        leanX = 0.2;
        headX = 0.36;
        aLx = 0.25;
        aRx = 0.3;
      } else if (this.state === 'hitstun') {
        leanX = -0.32;
        headX = -0.24;
        aLx = 0.5;
        aRx = 0.6;
      } else if (this.attack) {
        const a = this.attack;
        const def = a.def;
        const ph = a.phase;
        const p = clamp(a.t / Math.max(0.001, ph === 'windup' ? def.windup : ph === 'active' ? def.active : def.recovery), 0, 1);
        bob = 0;
        if (def.pose === 'punch') {
          if (ph === 'windup') {
            aRx = 0.7 * p;
            aLx = -0.35;
            twistY = -0.5 * p;
          } else {
            aRx = -1.85;
            aLx = 0.55;
            twistY = 0.5;
            leanX = 0.2;
          }
        } else if (def.pose === 'kick') {
          if (ph === 'windup') {
            legRx = 0.55;
            twistY = -0.55;
            aLx = 0.5;
            aRx = -0.3;
          } else {
            legRx = -1.6;
            twistY = 0.4;
            leanX = -0.16;
            aLx = -0.6;
            aRx = 0.5;
          }
        } else if (def.pose === 'heavy') {
          if (ph === 'windup') {
            aRx = 2.4;
            aLx = 2.2;
            leanX = -0.18;
          } else {
            aRx = -2.3;
            aLx = -2.1;
            leanX = 0.42;
            headX = 0.2;
          }
        } else if (def.pose === 'launcher') {
          if (ph === 'windup') {
            aRx = 1.1;
            twistY = -0.5;
            leanX = 0.22;
          } else {
            aRx = -2.9;
            aLx = -0.7;
            twistY = 0.35;
            leanX = -0.08;
          }
        } else if (def.pose === 'lunge') {
          if (ph === 'windup') {
            aRx = 0.95;
            aLx = 0.7;
            leanX = -0.15;
          } else {
            aRx = -1.65;
            aLx = -1.45;
            leanX = 0.4;
          }
        } else if (def.pose === 'slash') {
          if (ph === 'windup') {
            aRx = -0.5;
            aRz = -1.7;
            twistY = -0.55;
          } else {
            aRx = -1.2;
            aRz = 1.3;
            twistY = 0.6;
            leanX = 0.12;
          }
        } else if (def.pose === 'flurry') {
          const f = Math.sin(a.t * 48);
          if (ph === 'windup') {
            aRx = 0.9;
            aLx = 0.7;
            leanX = -0.12;
          } else {
            aRx = -1.75 + f * 0.55;
            aLx = -1.45 - f * 0.55;
            twistY = f * 0.28;
            leanX = 0.2;
            bob = Math.abs(f) * 0.02;
          }
        } else if (def.pose === 'slam') {
          if (ph === 'windup') {
            aRx = 2.9 * p;
            aLx = 2.8 * p;
            leanX = -0.24 * p;
            legLx = -0.15;
            legRx = 0.15;
          } else {
            aRx = -1.9;
            aLx = -1.8;
            leanX = 0.45;
            legLx = -0.35;
            legRx = 0.2;
            bob = -0.16;
          }
        } else if (def.pose === 'cast') {
          if (ph === 'windup') {
            aRx = 1.4;
            aLx = -0.4;
            twistY = -0.3;
          } else {
            aRx = -1.9;
            aLx = 0.3;
            twistY = 0.3;
            leanX = 0.15;
          }
        } else if (def.pose === 'beam') {
          if (ph === 'windup') {
            aRx = -0.8;
            aLx = -0.8;
            aRz = -0.85;
            aLz = 0.85;
            leanX = -0.1;
          } else {
            aRx = -1.65;
            aLx = -1.65;
            aRz = -0.08;
            aLz = 0.08;
            leanX = 0.28;
            legLx = -0.3;
            legRx = 0.3;
          }
        } else if (def.pose === 'bash') {
          if (ph === 'windup') {
            aLx = -0.9;
            aLz = 0.8;
            twistY = 0.4;
          } else {
            aLx = -1.6;
            aRx = 0.4;
            aLz = 0.2;
            twistY = -0.35;
            leanX = 0.28;
          }
        } else if (def.pose === 'guard') {
          aLx = -1.6;
          aRx = -1.6;
          aLz = 0.55;
          aRz = -0.55;
          leanX = 0.1;
        } else if (def.pose === 'blink') {
          if (ph === 'windup') {
            aRx = 0.8;
            aLx = 0.6;
            leanX = -0.18;
          } else {
            aRx = -1.9;
            aLx = 0.4;
            twistY = 0.4;
            leanX = 0.35;
          }
        }
      } else {
        bob += Math.sin(this.time * 2.1) * 0.012;
        aLz += Math.sin(this.time * 1.6) * 0.02;
        aRz -= Math.sin(this.time * 1.6) * 0.02;
      }

      if (this.airY > 0.05) {
        aLx = -1.4;
        aRx = -1.5;
        aLz = 0.9;
        aRz = -0.9;
        legLx = -0.5 + Math.sin(this.time * 9) * 0.2;
        legRx = 0.4 + Math.cos(this.time * 9) * 0.2;
        leanX = -0.25 + Math.sin(this.time * 7) * 0.25;
        tiltZ = Math.sin(this.time * 8) * 0.35;
        twistY = Math.sin(this.time * 5) * 0.2;
      }

      const k = 1 - Math.exp(-24 * dt);
      this.armL.rotation.x += (aLx - this.armL.rotation.x) * k;
      this.armR.rotation.x += (aRx - this.armR.rotation.x) * k;
      this.armL.rotation.z += (aLz - this.armL.rotation.z) * k;
      this.armR.rotation.z += (aRz - this.armR.rotation.z) * k;
      this.legL.rotation.x += (legLx - this.legL.rotation.x) * k;
      this.legR.rotation.x += (legRx - this.legR.rotation.x) * k;
      this.body.rotation.x += (leanX - this.body.rotation.x) * k;
      this.body.rotation.y += (twistY - this.body.rotation.y) * k;
      this.body.rotation.z += (tiltZ - this.body.rotation.z) * k;
      this.body.position.y += (bob - this.body.position.y) * k;
      this.headPivot.rotation.x += (headX - this.headPivot.rotation.x) * k;
    }
  }

  G.Fighter = Fighter;
})();
