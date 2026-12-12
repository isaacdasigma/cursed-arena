(function () {
  'use strict';
  const G = window.G;

  class FX {
    constructor(scene) {
      this.scene = scene;
      this.sparks = [];
      this.rings = [];
      this.hitMarks = 0;

      this.sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
      for (let i = 0; i < 64; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xffffff, transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false
        });
        const mesh = new THREE.Mesh(this.sparkGeo, mat);
        mesh.visible = false;
        scene.add(mesh);
        this.sparks.push({
          mesh, mat,
          vel: new THREE.Vector3(),
          life: 0, max: 1, gravity: 9
        });
      }

      this.ringGeo = new THREE.RingGeometry(0.82, 1, 36);
      this.arcGeo = new THREE.TorusGeometry(0.95, 0.045, 4, 22, Math.PI * 1.15);
      this.slashTexture = this.makeSlashTexture();
    }

    makeSlashTexture() {
      const size = 64;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(32, 32, 18, -1.3, 1.3);
      ctx.stroke();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    slashSprite(color, scale) {
      const mat = new THREE.SpriteMaterial({
        map: this.slashTexture,
        color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(scale, scale, 1);
      this.scene.add(sprite);
      return sprite;
    }

    burst(pos, color, count, power) {
      let used = 0;
      for (let i = 0; i < this.sparks.length && used < count; i++) {
        const s = this.sparks[i];
        if (s.life > 0) continue;
        used++;
        s.life = 0.24 + Math.random() * 0.24;
        s.max = s.life;
        s.vel.set(
          (Math.random() - 0.5) * power,
          (Math.random() * 0.8 + 0.15) * power,
          (Math.random() - 0.5) * power
        );
        s.gravity = 11;
        s.mesh.position.set(pos.x, pos.y, pos.z);
        s.mesh.scale.setScalar(0.5 + Math.random() * 1.2);
        s.mesh.visible = true;
        s.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        s.mat.color.setHex(color);
        s.mat.opacity = 1;
      }
    }

    landDust(pos) {
      for (let i = 0; i < 10; i++) {
        const s = this.sparks[i];
        if (s.life > 0) continue;
        s.life = 0.3 + Math.random() * 0.2;
        s.max = s.life;
        const a = Math.random() * Math.PI * 2;
        s.vel.set(Math.cos(a) * 2.2, 0.7 + Math.random(), Math.sin(a) * 2.2);
        s.gravity = 2;
        s.mesh.position.set(pos.x, 0.08, pos.z);
        s.mesh.scale.setScalar(0.6 + Math.random());
        s.mesh.visible = true;
        s.mat.color.setHex(0x8290b4);
        s.mat.opacity = 0.8;
      }
    }

    ring(pos, color, from, to, life, y) {
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, y == null ? 0.07 : y, pos.z);
      mesh.scale.setScalar(from);
      this.scene.add(mesh);
      this.rings.push({ mesh, mat, life, max: life, from, to });
    }

    swing(fighter, color, big) {
      const from = big ? 2.1 : 1.15;
      const sprite = this.slashSprite(color, from);
      sprite.position.set(
        fighter.pos.x + Math.sin(fighter.yaw) * 0.9,
        1.22 + fighter.airY,
        fighter.pos.z + Math.cos(fighter.yaw) * 0.9
      );
      sprite.material.rotation = (fighter.isPlayer ? 0.6 : -0.6) + Math.random() * 0.5;
      const life = big ? 0.18 : 0.12;
      this.rings.push({ mesh: sprite, mat: sprite.material, life, max: life, from, to: from * 1.7 });
    }

    parryFlash(fighter) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x8dffc0, transparent: true, opacity: 1,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.055, 4, 20), mat);
      const fx = Math.sin(fighter.yaw), fz = Math.cos(fighter.yaw);
      mesh.position.set(fighter.pos.x + fx * 0.7, 1.25, fighter.pos.z + fz * 0.7);
      mesh.rotation.y = fighter.yaw;
      this.scene.add(mesh);
      this.rings.push({ mesh, mat, life: 0.35, max: 0.35, from: 0.5, to: 2.2, billboard: true });

      const shieldMat = new THREE.MeshBasicMaterial({
        color: 0x8dffc0, transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const shield = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), shieldMat);
      shield.position.set(fighter.pos.x, 1.2, fighter.pos.z);
      this.scene.add(shield);
      this.rings.push({ mesh: shield, mat: shieldMat, life: 0.28, max: 0.28, from: 0.6, to: 1.5, billboard: true });
    }

    projectileMesh(style, color) {
      let mesh;
      if (style === 'blade') {
        return this.slashSprite(color, 1.55);
      }
      if (style === 'rock') {
        mesh = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.42, 0),
          new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, flatShading: true })
        );
      } else if (style === 'chakram') {
        mesh = new THREE.Mesh(
          new THREE.TorusGeometry(0.4, 0.085, 4, 14),
          new THREE.MeshBasicMaterial({ color })
        );
      } else {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.5, 0.5),
          new THREE.MeshBasicMaterial({ color })
        );
      }
      this.scene.add(mesh);
      return mesh;
    }

    beam(fighter, def) {
      const fwd = new THREE.Vector3(Math.sin(fighter.yaw), 0, Math.cos(fighter.yaw));
      const length = 24;
      const start = new THREE.Vector3(
        fighter.pos.x + fwd.x * 0.7,
        1.28 + fighter.airY,
        fighter.pos.z + fwd.z * 0.7
      );
      const mid = start.clone().addScaledVector(fwd, length / 2);
      const color = def.fxColor || 0x7ff7ff;
      const up = new THREE.Vector3(0, 1, 0);

      const makeBeam = (radius, col, opacity, life) => {
        const geo = new THREE.CylinderGeometry(radius, radius * 0.65, length, 8, 1, true);
        const mat = new THREE.MeshBasicMaterial({
          color: col, transparent: true, opacity,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(mid);
        mesh.quaternion.setFromUnitVectors(up, fwd);
        this.scene.add(mesh);
        this.rings.push({ mesh, mat, life, max: life, from: 1, to: 1.06 });
      };

      makeBeam(0.11, 0xffffff, 1, 0.34);
      makeBeam(0.4, color, 0.55, 0.4);
      makeBeam(0.72, color, 0.16, 0.46);

      this.ring(start, color, 0.24, 2.6, 0.28, 1.26);
      this.burst(start, color, 20, 5.5);
    }

    dome(pos, color, radius, life) {
      const l = life || 0.5;
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.24,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), mat);
      mesh.position.set(pos.x, 0.9, pos.z);
      this.scene.add(mesh);
      this.rings.push({ mesh, mat, life: l, max: l, from: 0.3, to: radius });
      this.ring(pos, color, 0.3, radius * 1.05, l * 0.9);
    }

    update(dt) {
      for (const s of this.sparks) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
          s.mat.opacity = 0;
          continue;
        }
        s.vel.y -= s.gravity * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.rotation.x += dt * 7;
        s.mesh.rotation.y += dt * 9;
        const t = s.life / s.max;
        s.mat.opacity = Math.min(1, t * 2.2);
        s.mesh.scale.multiplyScalar(1 - dt * 1.4);
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0 || !r.mesh) {
          if (r.mesh) {
            this.scene.remove(r.mesh);
            r.mat.dispose();
            if (r.mesh.geometry && r.mesh.geometry !== this.ringGeo && r.mesh.geometry !== this.arcGeo) {
              r.mesh.geometry.dispose();
            }
          }
          this.rings.splice(i, 1);
          continue;
        }
        const t = 1 - r.life / r.max;
        const scale = r.from + (r.to - r.from) * t;
        r.mesh.scale.setScalar(scale);
        r.mat.opacity = (1 - t) * 0.9;
      }
    }

    clear() {
      for (const s of this.sparks) {
        s.life = 0;
        s.mesh.visible = false;
        s.mat.opacity = 0;
      }
      for (const r of this.rings) {
        if (r.mesh) {
          this.scene.remove(r.mesh);
          r.mat.dispose();
          if (r.mesh.geometry && r.mesh.geometry !== this.ringGeo && r.mesh.geometry !== this.arcGeo) {
            r.mesh.geometry.dispose();
          }
        }
      }
      this.rings.length = 0;
    }
  }

  G.FX = FX;
})();
