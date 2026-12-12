(function () {
  'use strict';
  const G = (window.G = window.G || {});
  const THREE = window.THREE;

  function mat(color, opts) {
    return new THREE.MeshStandardMaterial(Object.assign({
      color,
      roughness: 0.72,
      metalness: 0.04,
      flatShading: true
    }, opts || {}));
  }

  function box(w, h, d, material, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    if (x !== undefined) m.position.set(x, y, z);
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  }

  function group(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    return g;
  }

  function faceTexture(style) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    const ink = '#241b26';
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    function circle(cx, cy, r) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (style === 'grin') {
      ctx.beginPath(); ctx.arc(45, 56, 11, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(83, 56, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      circle(48, 52, 3.6);
      circle(86, 52, 3.6);
      ctx.fillStyle = ink;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(33, 39); ctx.quadraticCurveTo(44, 33, 55, 39); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(73, 39); ctx.quadraticCurveTo(84, 33, 95, 39); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(64, 72, 22, 15, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(50, 71, 28, 5);
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#ff6b7f';
      circle(27, 72, 8);
      circle(101, 72, 8);
      ctx.globalAlpha = 1;
    } else if (style === 'stern') {
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(30, 45); ctx.lineTo(56, 39); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(98, 45); ctx.lineTo(72, 39); ctx.stroke();
      ctx.fillRect(34, 53, 22, 8);
      ctx.fillRect(72, 53, 22, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(38, 54, 4, 3);
      ctx.fillRect(76, 54, 4, 3);
      ctx.fillStyle = ink;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(51, 84); ctx.lineTo(77, 84); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(64, 60); ctx.lineTo(64, 70); ctx.stroke();
    } else if (style === 'smirk') {
      ctx.save();
      ctx.translate(45, 55);
      ctx.rotate(0.13);
      ctx.fillRect(-12, -6, 24, 8);
      ctx.restore();
      ctx.save();
      ctx.translate(83, 55);
      ctx.rotate(-0.13);
      ctx.fillRect(-12, -6, 24, 8);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      circle(49, 53, 2.8);
      circle(87, 53, 2.8);
      ctx.fillStyle = ink;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(33, 42); ctx.quadraticCurveTo(46, 34, 58, 41); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(72, 38); ctx.quadraticCurveTo(84, 34, 96, 41); ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(44, 84); ctx.quadraticCurveTo(63, 91, 86, 78); ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(64, 62); ctx.lineTo(61, 69); ctx.stroke();
    } else {
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(31, 44); ctx.lineTo(57, 44); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(71, 44); ctx.lineTo(97, 44); ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(35, 57); ctx.lineTo(57, 57); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(71, 57); ctx.lineTo(93, 57); ctx.stroke();
      ctx.beginPath(); ctx.arc(46, 57, 7, 0, Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(82, 57, 7, 0, Math.PI); ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(53, 84); ctx.lineTo(75, 84); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(64, 61); ctx.lineTo(64, 70); ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function build(def) {
    const C = def.colors;
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const shirtMat = mat(C.shirt);
    const pantsMat = mat(C.pants);
    const skinMat = mat(C.skin);
    const shoeMat = mat(C.shoes, { roughness: 0.5 });
    const accentMat = mat(C.accent);
    const hairMat = mat(C.hair);
    const darkMat = mat(0x241f2b);
    const glowMats = [shirtMat, pantsMat, accentMat, skinMat];

    const legL = group(-0.18, 0.9, 0);
    const legR = group(0.18, 0.9, 0);
    [legL, legR].forEach((leg) => {
      const pantsPart = box(0.26, 0.8, 0.3, pantsMat, 0, -0.4, 0);
      const knee = box(0.27, 0.09, 0.31, darkMat, 0, -0.54, 0);
      const shoe = box(0.3, 0.12, 0.4, shoeMat, 0, -0.84, 0.04);
      leg.add(pantsPart, knee, shoe);
      body.add(leg);
    });

    const hips = box(0.82, 0.12, 0.42, pantsMat, 0, 0.9, 0);
    const torso = box(0.82, 0.74, 0.42, shirtMat, 0, 1.27, 0);
    const belt = box(0.84, 0.1, 0.44, darkMat, 0, 0.97, 0);
    const badge = box(0.2, 0.22, 0.03, accentMat, 0.2, 1.4, 0.22);
    const collar = box(0.44, 0.08, 0.3, accentMat, 0, 1.62, 0);
    body.add(hips, torso, belt, badge, collar);

    const armL = group(-0.53, 1.56, 0);
    const armR = group(0.53, 1.56, 0);
    [armL, armR].forEach((arm) => {
      const sleeve = box(0.22, 0.32, 0.26, shirtMat, 0, -0.16, 0);
      const forearm = box(0.2, 0.32, 0.24, skinMat, 0, -0.47, 0);
      const hand = box(0.23, 0.2, 0.25, skinMat, 0, -0.68, 0);
      arm.add(sleeve, forearm, hand);
      body.add(arm);
    });

    const headY = 1.64 + 0.23;
    const headPivot = group(0, headY, 0);
    const headBox = box(0.46, 0.46, 0.46, skinMat);
    const earL = box(0.06, 0.1, 0.1, skinMat, -0.25, 0, 0);
    const earR = box(0.06, 0.1, 0.1, skinMat, 0.25, 0, 0);
    const faceMat = new THREE.MeshBasicMaterial({
      map: faceTexture(def.face),
      transparent: true,
      depthWrite: false,
      toneMapped: false
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), faceMat);
    face.position.set(0, 0, 0.2315);
    headPivot.add(headBox, earL, earR, face);
    body.add(headPivot);

    const hairTop = box(0.48, 0.13, 0.48, hairMat, 0, 0.2, -0.02);
    const hairBack = box(0.48, 0.26, 0.1, hairMat, 0, 0.0, -0.26);
    headPivot.add(hairTop, hairBack);

    let armShield = null;
    if (def.accessory === 'headband') {
      const band = box(0.52, 0.09, 0.52, accentMat, 0, 0.16, 0);
      const tailA = box(0.07, 0.3, 0.05, accentMat, 0.13, -0.02, -0.3);
      const tailB = box(0.07, 0.22, 0.05, accentMat, 0.02, -0.06, -0.31);
      tailA.rotation.z = 0.25;
      tailB.rotation.z = -0.2;
      headPivot.add(band, tailA, tailB);
      hairTop.visible = false;
    } else if (def.accessory === 'hardhat') {
      const cap = box(0.54, 0.14, 0.54, accentMat, 0, 0.26, 0);
      const brim = box(0.64, 0.05, 0.64, accentMat, 0, 0.19, 0.03);
      const ridge = box(0.1, 0.08, 0.5, darkMat, 0, 0.33, 0);
      headPivot.add(cap, brim, ridge);
      hairTop.visible = false;
    } else if (def.accessory === 'hood') {
      const hoodBack = box(0.6, 0.56, 0.24, mat(C.pants), 0, 0.0, -0.2);
      const hoodL = box(0.09, 0.5, 0.36, mat(C.pants), -0.3, 0.0, -0.02);
      const hoodR = box(0.09, 0.5, 0.36, mat(C.pants), 0.3, 0.0, -0.02);
      const hoodTop = box(0.6, 0.1, 0.52, accentMat, 0, 0.27, -0.02);
      const hoodTrim = box(0.5, 0.06, 0.06, accentMat, 0, 0.24, 0.22);
      headPivot.add(hoodBack, hoodL, hoodR, hoodTop, hoodTrim);
      hairTop.visible = false;
      hairBack.visible = false;
    } else if (def.accessory === 'crest') {
      const cap = box(0.5, 0.12, 0.5, mat(C.accent), 0, 0.27, 0);
      const fin = box(0.08, 0.26, 0.34, mat(C.accent), 0, 0.42, -0.02);
      const visor = box(0.44, 0.06, 0.05, darkMat, 0, 0.16, 0.235);
      headPivot.add(cap, fin, visor);
      hairTop.visible = false;
      const shieldFace = box(0.4, 0.5, 0.09, mat(C.accent), 0, -0.44, 0.16);
      const shieldRim = box(0.46, 0.56, 0.07, mat(0xe8f4ff), 0, -0.44, 0.12);
      const boss = box(0.16, 0.16, 0.05, mat(0x2c3a55), 0, -0.44, 0.22);
      armShield = new THREE.Group();
      armShield.add(shieldRim, shieldFace, boss);
      armL.add(armShield);
    }

    const blockShield = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 1.02, 0.1),
      new THREE.MeshBasicMaterial({
        color: 0x8fd8ff, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false
      })
    );
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(0.99, 1.09, 0.03),
      new THREE.MeshBasicMaterial({
        color: 0xd8f4ff, transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false
      })
    );
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.72, 0.03),
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false
      })
    );
    plate.position.z = 0.06;
    blockShield.add(rim, shell, plate);
    blockShield.position.set(0, 1.25, 0.52);
    blockShield.visible = false;
    body.add(blockShield);

    const parryOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 12, 8),
      new THREE.MeshBasicMaterial({
        color: 0xeafcff, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false
      })
    );
    parryOrb.position.set(0, 1.3, 0.62);
    parryOrb.visible = false;
    body.add(parryOrb);

    const scale = def.scale || 1;
    root.scale.setScalar(scale);

    return {
      root,
      body,
      headPivot,
      torso,
      armL,
      armR,
      legL,
      legR,
      armShield,
      blockShield,
      parryOrb,
      faceMat,
      face,
      glowMats,
      height: 2.1 * scale
    };
  }

  function disposeObject(obj) {
    obj.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
  }

  function makePortraits(fighters) {
    const out = {};
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch (e) {
      return out;
    }
    renderer.setPixelRatio(1);
    renderer.setSize(260, 220, false);
    renderer.setClearColor(0x000000, 0);
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3a4a66, 1.5);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(3, 5.5, 4.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fe8ff, 1.6);
    rim.position.set(-4, 3, -3);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffd9a8, 0.7);
    fill.position.set(0, 1, 6);
    scene.add(fill);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    scene.add(shadow);

    const camera = new THREE.PerspectiveCamera(33, 260 / 220, 0.1, 60);
    camera.position.set(1.95, 1.85, 4.0);
    camera.lookAt(0, 1.1, 0);

    fighters.forEach((f) => {
      const avatar = build(f);
      avatar.root.rotation.y = 0.26;
      scene.add(avatar.root);
      renderer.render(scene, camera);
      out[f.id] = renderer.domElement.toDataURL('image/png');
      scene.remove(avatar.root);
      disposeObject(avatar.root);
    });

    renderer.dispose();
    if (renderer.forceContextLoss) renderer.forceContextLoss();
    return out;
  }

  G.Avatar = { build, makePortraits, dispose: disposeObject };
})();
