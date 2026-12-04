/* Shared three.js materials, geometry helpers and canvas textures.
 * Scene files receive THREE as an argument so they load as plain scripts. */
(function (EG) {
  'use strict';
  EG.scene = EG.scene || {};

  EG.scene.createKit = function (THREE, mergeGeometries) {
    const std = (color, roughness, metalness, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness, metalness }, extra));
    const M = {
      paint:    new THREE.MeshPhysicalMaterial({ color: 0x2159c9, roughness: .42, metalness: .35, clearcoat: .5, clearcoatRoughness: .3 }),
      paintDk:  std(0x17356f, .45, .5),
      steel:    std(0xb7c2d0, .28, .9),
      steelDk:  std(0x4a5566, .42, .85),
      iron:     std(0x232a36, .55, .7),
      black:    std(0x0d1117, .6, .3),
      copper:   std(0xc8743a, .32, .9, { emissive: 0x2a1004, emissiveIntensity: .5 }),
      brass:    std(0xc9a44c, .3, .9),
      cyan:     std(0x06b6d4, .35, .4, { emissive: 0x06b6d4, emissiveIntensity: .35 }),
      blueGlow: std(0x2563eb, .35, .3, { emissive: 0x2563eb, emissiveIntensity: .8 }),
      yellow:   std(0xd99b12, .55, .25),
      pcb:      std(0x0b4aa2, .45, .2),
      pcbDk:    std(0x10202e, .5, .2),
      white:    std(0xdde4ee, .5, .1),
      red:      std(0xa52a2a, .5, .2),
      ghost:    new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: .045, depthWrite: false })
    };

    const HALF = Math.PI / 2;
    const v = (x, y, z) => new THREE.Vector3(x, y, z);
    /* all "X" helpers have their axis along the motor shaft */
    const cylX = (rPlus, rMinus, len, seg = 32, open = false) => new THREE.CylinderGeometry(rPlus, rMinus, len, seg, 1, open).rotateZ(-HALF);
    const torusX = (R, tube, rs = 8, ts = 56) => new THREE.TorusGeometry(R, tube, rs, ts).rotateY(HALF);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const extrudeX = (shape, len) => new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -len / 2).rotateY(HALF);
    /* angle a points along (0, sin a, -cos a): 90° is up, 180° faces the front (+z) */
    const sector = (r0, r1, a0, a1, len) => {
      const s = new THREE.Shape();
      s.absarc(0, 0, r1, a0, a1, false);
      s.absarc(0, 0, r0, a1, a0, true);
      s.closePath();
      return extrudeX(s, len);
    };
    const ringX = (r0, r1, len) => {
      const s = new THREE.Shape(); s.absarc(0, 0, r1, 0, Math.PI * 2, false);
      const h = new THREE.Path(); h.absarc(0, 0, r0, 0, Math.PI * 2, true); s.holes.push(h);
      return extrudeX(s, len);
    };
    const radial = a => v(0, Math.sin(a), -Math.cos(a));
    const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
      return g.clone().applyMatrix4(new THREE.Matrix4().compose(v(x, y, z), q, v(1, 1, 1)));
    };
    /* place a geometry at radius r, angle a; its local +y points outward */
    const polar = (g, x, r, a) => at(g, x, r * Math.sin(a), -r * Math.cos(a), a - HALF);

    /* collects geometry per material, then emits one mesh per material */
    const batch = () => {
      const map = new Map();
      const api = {
        add(mat, ...geos) { if (!map.has(mat)) map.set(mat, []); map.get(mat).push(...geos); return api; },
        into(parent, opt = {}) {
          for (const [mat, list] of map) {
            const clean = list.map(g => {
              const n = g.index ? g.toNonIndexed() : g.clone();
              for (const key of Object.keys(n.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'uv') n.deleteAttribute(key);
              return n;
            });
            const mesh = new THREE.Mesh(mergeGeometries(clean, false), mat);
            mesh.castShadow = opt.cast !== false; mesh.receiveShadow = true;
            if (opt.part) mesh.userData.part = opt.part;
            mesh.userData.mat = mat;
            parent.add(mesh);
          }
          map.clear();
          return parent;
        }
      };
      return api;
    };

    const canvasTexture = (w, h, draw) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    };

    return { THREE, M, v, cylX, torusX, box, sector, ringX, radial, at, polar, batch, canvasTexture, HALF };
  };
})(window.EG);
