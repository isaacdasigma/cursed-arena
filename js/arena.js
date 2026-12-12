(function () {
  'use strict';
  const G = window.G;

  G.Arena = {
    build(scene) {
      const radius = G.CONFIG.arenaRadius;
      const root = new THREE.Group();
      scene.add(root);

      /* sky dome: cheap vertical gradient, no shader */
      const skyGeo = new THREE.SphereGeometry(110, 24, 12);
      const pos = skyGeo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const top = new THREE.Color(0x070c1c);
      const horizon = new THREE.Color(0x334a7a);
      const tmp = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const t = Math.max(0, Math.min(1, pos.getY(i) / 110 * 0.5 + 0.5));
        tmp.copy(horizon).lerp(top, Math.pow(t, 1.5));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({
        vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false
      }));
      root.add(sky);

      /* lights: hemisphere + key + cool rim, no shadows */
      const hemi = new THREE.HemisphereLight(0xa8ccff, 0x40304f, 1.6);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xffe7c8, 1.8);
      key.position.set(7, 13, 6);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x5f7dff, 0.9);
      rim.position.set(-8, 7, -9);
      scene.add(rim);

      /* floor */
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(radius + 0.8, 56),
        new THREE.MeshLambertMaterial({ color: 0x222d51 })
      );
      floor.rotation.x = -Math.PI / 2;
      root.add(floor);

      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(radius * 0.62, 40),
        new THREE.MeshLambertMaterial({ color: 0x293657 })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.012;
      root.add(inner);

      /* floor rings */
      const ringMat = new THREE.LineBasicMaterial({ color: 0x3d5285, transparent: true, opacity: 0.8 });
      [0.25, 0.5, 0.75].forEach((f) => {
        const pts = [];
        const r = radius * f;
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * r, 0.02, Math.sin(a) * r));
        }
        root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
      });

      /* centre mark */
      const crossPts = [
        new THREE.Vector3(-1.5, 0.02, 0), new THREE.Vector3(1.5, 0.02, 0),
        new THREE.Vector3(0, 0.02, -1.5), new THREE.Vector3(0, 0.02, 1.5)
      ];
      root.add(new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(crossPts),
        new THREE.LineBasicMaterial({ color: 0x4a6399, transparent: true, opacity: 0.7 })
      ));

      /* live boundary */
      const edge = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.075, 5, 72),
        new THREE.MeshBasicMaterial({ color: 0x5fe6ff })
      );
      edge.rotation.x = Math.PI / 2;
      edge.position.y = 0.06;
      root.add(edge);

      const fence = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, 2.4, 56, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x3e6db0, transparent: true, opacity: 0.1,
          side: THREE.DoubleSide, depthWrite: false
        })
      );
      fence.position.y = 1.2;
      root.add(fence);

      const topEdge = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.03, 4, 72),
        new THREE.MeshBasicMaterial({ color: 0x2c6f9c, transparent: true, opacity: 0.7 })
      );
      topEdge.rotation.x = Math.PI / 2;
      topEdge.position.y = 2.4;
      root.add(topEdge);

      /* cover props, simple low poly geometry */
      const obstacles = [];
      const pillarMat = new THREE.MeshLambertMaterial({ color: 0x3d4c7c, flatShading: true });
      const pillarTopMat = new THREE.MeshLambertMaterial({ color: 0x4b5b90, flatShading: true });
      const bandMat = new THREE.MeshBasicMaterial({ color: 0x4fc8e8, transparent: true, opacity: 0.55 });
      const blockMat = new THREE.MeshLambertMaterial({ color: 0x354168, flatShading: true });
      const blockTopMat = new THREE.MeshLambertMaterial({ color: 0x425086, flatShading: true });
      const blockBandMat = new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, opacity: 0.5 });

      const layout = [
        { x: -4.9, z: 1.4, type: 'pillar' },
        { x: 5.1, z: -1.4, type: 'pillar' },
        { x: 8.6, z: 3.4, type: 'pillar' },
        { x: -8.4, z: -2.6, type: 'pillar' },
        { x: -2.8, z: -5.2, type: 'block' },
        { x: 3.6, z: 5.6, type: 'block' }
      ];

      layout.forEach((def) => {
        if (def.type === 'pillar') {
          const h = 2.8;
          const geo = new THREE.CylinderGeometry(0.56, 0.72, h, 6);
          const mesh = new THREE.Mesh(geo, pillarMat);
          mesh.position.set(def.x, h / 2, def.z);
          root.add(mesh);

          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.6, 0.16, 6), pillarTopMat);
          cap.position.set(def.x, h + 0.06, def.z);
          root.add(cap);

          const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 4, 6), bandMat);
          band.rotation.x = Math.PI / 2;
          band.position.set(def.x, 1.9, def.z);
          root.add(band);
          obstacles.push({ x: def.x, z: def.z, r: 0.82, type: 'pillar' });
        } else {
          const size = 1.9;
          const h = 1.5;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, h, size), blockMat);
          mesh.position.set(def.x, h / 2, def.z);
          mesh.rotation.y = 0.3;
          root.add(mesh);

          const top = new THREE.Mesh(new THREE.BoxGeometry(size * 0.86, 0.12, size * 0.86), blockTopMat);
          top.position.set(def.x, h + 0.02, def.z);
          top.rotation.y = 0.3;
          root.add(top);

          const band = new THREE.Mesh(new THREE.BoxGeometry(size + 0.04, 0.05, size + 0.04), blockBandMat);
          band.position.set(def.x, 1.02, def.z);
          band.rotation.y = 0.3;
          root.add(band);
          obstacles.push({ x: def.x, z: def.z, r: 1.18, type: 'block' });
        }
      });

      /* distant city blocks for depth */
      const cityMat = new THREE.MeshLambertMaterial({ color: 0x182343, flatShading: true });
      const winMat = new THREE.MeshBasicMaterial({ color: 0x3a6f9e, transparent: true, opacity: 0.55 });
      let seed = 7;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + rand() * 0.18;
        const dist = 21 + rand() * 16;
        const w = 3 + rand() * 4;
        const h = 5 + rand() * 15;
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), cityMat);
        b.position.set(Math.cos(a) * dist, h / 2 - 0.5, Math.sin(a) * dist);
        b.rotation.y = rand() * 1.2;
        root.add(b);
        if (rand() > 0.4) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.1, h * 0.5, 0.2), winMat);
          strip.position.set(b.position.x, h * 0.55, b.position.z + w / 2 + 0.06);
          strip.rotation.y = b.rotation.y;
          root.add(strip);
        }
      }

      return { root, obstacles, radius };
    }
  };
})();
