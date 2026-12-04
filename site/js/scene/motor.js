/* Procedural industrial DC motor on a test bench, its drive train, the five
 * sensors and the ESP32 node. pose(S, angle) is a pure function of the pose values. */
(function (EG) {
  'use strict';

  EG.scene.buildMotor = function (K) {
    const { THREE, M, v, cylX, torusX, box, sector, ringX, radial, at, polar, batch, canvasTexture, HALF } = K;
    const DEG = Math.PI / 180, TAU = Math.PI * 2;
    const root = new THREE.Group();
    const anchors = {};
    const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const anchor = (name, parent, x, y, z) => (anchors[name] = group(parent, x, y, z));
    const cyl = (r, h, seg = 16) => new THREE.CylinderGeometry(r, r, h, seg);

    /* ---------- casing: 8 finned frame segments ---------- */
    const casing = group(root), segments = [];
    const nameplate = canvasTexture(512, 224, (c, w, h) => {
      c.fillStyle = '#cfd8e6'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#1b2433'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#101826'; c.font = '700 52px Inter, Arial, sans-serif'; c.fillText('EDGEGUARD AI', 34, 78);
      c.font = '500 30px "JetBrains Mono", monospace';
      c.fillText('INDUSTRIAL DC MOTOR', 34, 128); c.fillText('UNIT EG-M01', 34, 174);
    });
    for (let i = 0; i < 8; i++) {
      const mid = i * 45 * DEG, a0 = mid - 22.1 * DEG, a1 = mid + 22.1 * DEG, rd = radial(mid);
      const pivot = group(casing), inner = group(pivot);
      const px = 1.25, py = rd.y, pz = rd.z;
      pivot.position.set(px, py, pz); inner.position.set(-px, -py, -pz);
      const b = batch();
      b.add(M.paint, sector(.945, 1.08, a0, a1, 2.5));
      b.add(M.iron, sector(.925, .945, a0, a1, 2.46));
      if (i !== 6) for (const off of [-15, -5, 5, 15]) b.add(M.paint, polar(box(i === 4 ? 1.9 : 2.16, .17, .036), 0, 1.15, mid + off * DEG));
      b.add(M.cyan, at(sector(1.08, 1.098, a0, a1, .05), 1.17, 0, 0));
      b.add(M.paintDk, at(sector(1.08, 1.12, a0, a1, .1), -1.19, 0, 0));
      for (const x of [-1.19, 1.08]) for (const off of [-13, 13]) b.add(M.steel, polar(cyl(.032, .05, 8), x, 1.125, mid + off * DEG));
      if (i === 2) {                                   /* lifting eye on top */
        b.add(M.steelDk, at(cyl(.09, .1, 16), 0, 1.27, 0), at(new THREE.TorusGeometry(.13, .035, 8, 24), 0, 1.42, 0));
      }
      if (i === 5) {                                   /* terminal box, lower front */
        b.add(M.paintDk, polar(box(.86, .34, .6), -.15, 1.36, mid));
        b.add(M.iron, polar(box(.76, .06, .5), -.15, 1.55, mid));
        for (const x of [-.42, .12]) b.add(M.brass, polar(cyl(.06, .12, 12), x, 1.6, mid));
        anchor('terminal', inner, -.15, 1.62 * Math.sin(mid), -1.62 * Math.cos(mid));
      }
      b.into(inner, { part: 'casing' });
      if (i === 4) {                                   /* nameplate on the front face */
        const pad = batch(); pad.add(M.steelDk, at(box(.9, .42, .06), .0, 0, 1.235)); pad.into(inner, { part: 'casing' });
        const mat = new THREE.MeshStandardMaterial({ map: nameplate, roughness: .4, metalness: .35 });
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(.84, .367), mat);
        plate.position.set(0, 0, 1.268); plate.userData = { part: 'casing', mat }; inner.add(plate);
        anchor('casingSide', inner, .7, .15, 1.26);
      }
      if (i === 2) anchor('casingTop', inner, .35, 1.26, 0);
      segments.push({ pivot, inner, rd, mid, base: pivot.position.clone(), tangent: v(0, Math.cos(mid), Math.sin(mid)) });
    }

    /* static feet and saddle */
    const feet = batch();
    feet.add(M.paintDk, at(box(2.1, .34, .82), 0, -1.2, 0));
    for (const x of [-.85, .85]) for (const z of [-.78, .78]) {
      feet.add(M.paintDk, at(box(.52, .13, .56), x, -1.385, z));
      feet.add(M.steel, at(cyl(.075, .09, 6), x, -1.29, z * 1.14));
    }
    feet.into(root, { part: 'casing' });
    anchor('feet', root, -.85, -1.33, 1.0);

    /* ---------- end shields ---------- */
    const shields = [-1, 1].map(side => {
      const g = group(root, side * 1.38, 0, 0), b = batch();
      b.add(M.paintDk, ringX(.93, 1.12, .24), ringX(.475, .6, .28));
      b.add(M.paint, at(ringX(.6, .93, .05), -side * .05, 0, 0));
      for (let k = 0; k < 6; k++) b.add(M.paint, polar(box(.13, .38, .09), side * .03, .765, k * 60 * DEG + 30 * DEG));
      for (let k = 0; k < 8; k++) { const a = k * 45 * DEG + 22.5 * DEG; b.add(M.steel, at(cylX(.042, .042, .07, 8), side * .15, 1.02 * Math.sin(a), -1.02 * Math.cos(a))); }
      b.add(M.cyan, at(torusX(.64, .012), side * .03, 0, 0));
      b.into(g, { part: 'casing' });
      return g;
    });
    anchor('nde', shields[0], 0, .8, .65);

    /* ---------- bearings ---------- */
    const ballGeo = new THREE.SphereGeometry(.052, 16, 12);
    const bearings = [-1, 1].map(side => {
      const g = group(root, side * 1.38, 0, 0), outer = group(g), cage = group(g), inner = group(g);
      batch().add(M.steel, ringX(.378, .47, .2)).add(M.iron, torusX(.378, .012)).add(M.blueGlow, at(torusX(.448, .009), side * .104, 0, 0)).into(outer, { part: 'bearings' });
      const balls = new THREE.InstancedMesh(ballGeo, M.steel, 10);
      balls.castShadow = true; balls.frustumCulled = false; balls.userData = { part: 'bearings', mat: M.steel }; cage.add(balls);
      const cageRing = batch().add(M.brass, torusX(.325, .012)).into(group(cage), { part: 'bearings' });
      batch().add(M.steel, ringX(.2, .272, .2)).add(M.iron, torusX(.272, .012)).add(M.cyan, at(box(.02, .05, .07), side * .108, .236, 0)).into(inner, { part: 'bearings' });
      return { side, g, outer, cage, inner, balls, cageRing };
    });
    anchor('bearOuter', bearings[1].outer, 0, .47, .05);
    anchor('bearBalls', bearings[1].cage, 0, -.32, .2);
    anchor('bearInner', bearings[1].inner, 0, .2, .18);
    anchor('bearNde', bearings[0].g, 0, -.4, .25);

    /* ---------- stator: 4 field poles ---------- */
    const stator = group(root), quads = [];
    for (let i = 0; i < 4; i++) {
      const a = (45 + i * 90) * DEG, g = group(stator), b = batch();
      b.add(M.steelDk, sector(.84, .915, a - 43.5 * DEG, a + 43.5 * DEG, 1.72));
      for (let k = 0; k < 11; k++) b.add(M.iron, at(sector(.915, .921, a - 43.5 * DEG, a + 43.5 * DEG, .018), -.75 + k * .15, 0, 0));
      b.add(M.steel, sector(.665, .84, a - 17 * DEG, a + 17 * DEG, 1.4));
      for (const off of [-23, 23]) for (const r of [.718, .79]) b.add(M.copper, polar(box(1.54, .062, .1), 0, r, a + off * DEG));
      for (const x of [-.76, .76]) b.add(M.copper, at(sector(.69, .825, a - 26 * DEG, a + 26 * DEG, .1), x, 0, 0));
      for (const x of [-.45, .45]) b.add(M.brass, polar(cyl(.05, .05, 10), x, .94, a));
      b.into(g, { part: 'stator' });
      quads.push({ g, rd: radial(a) });
      if (i === 1) { anchor('pole', g, .1, .7 * Math.sin(a), -.7 * Math.cos(a)); anchor('coil', g, -.76, .8 * Math.sin(a), -.8 * Math.cos(a)); anchor('statorTop', g, 0, .93 * Math.sin(a), -.93 * Math.cos(a)); }
    }

    /* ---------- rotor: armature, windings, commutator ---------- */
    const rotorLift = group(root), rotorSpin = group(rotorLift);
    batch().add(M.steelDk, at(cylX(.555, .555, 1.5, 48), .15, 0, 0))
      .add(M.iron, ...Array.from({ length: 13 }, (_, k) => at(torusX(.558, .009, 6, 64), -.52 + k * .112, 0, 0)))
      .into(rotorSpin, { part: 'rotor' });
    const windings = group(rotorSpin);
    batch().add(M.copper, ...Array.from({ length: 20 }, (_, k) => polar(box(1.6, .055, .085), .15, .578, k * 18 * DEG)))
      .into(windings, { part: 'rotor' });
    const endTurns = [-1, 1].map(side => {
      const g = group(rotorSpin, .15 + side * .82, 0, 0), b = batch();
      b.add(M.copper, torusX(.43, .075, 12, 56), at(torusX(.33, .05, 10, 48), side * .06, 0, 0));
      b.add(M.cyan, at(torusX(.51, .014), -side * .02, 0, 0));
      b.into(g, { part: 'rotor' });
      return g;
    });
    const commutator = group(rotorSpin, -.95, 0, 0);
    batch().add(M.copper, ...Array.from({ length: 24 }, (_, k) => sector(.23, .355, k * 15 * DEG + .018, (k + 1) * 15 * DEG - .018, .34)))
      .add(M.black, ringX(.19, .232, .38)).add(M.brass, at(ringX(.23, .39, .05), .19, 0, 0))
      .into(commutator, { part: 'rotor' });
    anchor('rotor', rotorLift, .3, .56, .2);
    anchor('winding', windings, .65, .4, .45);
    anchor('commutator', rotorLift, -1.0, .3, .22);

    const brushes = [45, 135, 225, 315].map(deg => {
      const a = deg * DEG, g = group(root, -.95, 0, 0), b = batch();
      b.add(M.black, polar(box(.2, .14, .13), 0, .43, a));
      b.add(M.brass, polar(box(.25, .16, .18), 0, .58, a));
      b.add(M.steel, polar(cyl(.04, .1, 8), 0, .71, a));
      b.into(g, { part: 'rotor' });
      return { g, rd: radial(a) };
    });
    anchor('brush', brushes[1].g, 0, .62 * Math.sin(135 * DEG), -.62 * Math.cos(135 * DEG));

    /* ---------- shaft ---------- */
    const shaftLift = group(root), shaftSpin = group(shaftLift);
    batch().add(M.steel, at(cylX(.185, .185, 4.28, 32), .08, 0, 0), at(cylX(.2, .2, .26), 1.38, 0, 0), at(cylX(.2, .2, .26), -1.38, 0, 0), at(cylX(.15, .185, .12), 2.28, 0, 0), at(cylX(.185, .15, .1), -2.11, 0, 0))
      .add(M.iron, at(box(.42, .05, .08), 2.0, .19, 0))
      .add(M.cyan, at(torusX(.19, .012), 1.72, 0, 0), at(torusX(.19, .012), -1.65, 0, 0))
      .into(shaftSpin, { part: 'shaft' });
    anchor('shaftEnd', shaftLift, 2.05, .2, .1);

    /* ---------- cooling fan + cowl ---------- */
    const fan = group(root, -1.86, 0, 0), fanSpin = group(fan);
    {
      const b = batch();
      b.add(M.iron, cylX(.3, .3, .26)).add(M.steel, at(cylX(.21, .21, .05), -.14, 0, 0));
      for (let k = 0; k < 9; k++) {
        const blade = box(.2, .6, .035).rotateY(.62);
        b.add(M.cyan, polar(blade, 0, .57, k * 40 * DEG));
      }
      b.add(M.iron, at(ringX(.3, .46, .05), .1, 0, 0)).add(M.brass, at(box(.06, .07, .07), -.17, .13, 0));
      b.into(fanSpin, { part: 'fan' });
    }
    const cowl = group(root, -1.91, 0, 0);
    {
      const b = batch();
      b.add(M.paint, ringX(.985, 1.045, .66)).add(M.paintDk, at(ringX(.93, 1.07, .06), -.33, 0, 0));
      for (const r of [.24, .42, .6, .77]) b.add(M.steelDk, at(torusX(r, .018, 6, 64), -.37, 0, 0));
      for (let k = 0; k < 8; k++) b.add(M.steelDk, polar(box(.03, .96, .026), -.36, .5, k * 45 * DEG));
      b.add(M.steelDk, at(cylX(.12, .12, .05), -.37, 0, 0));
      b.into(cowl, { part: 'fan' });
    }
    anchor('fan', fan, -.05, .75, .35);
    anchor('cowl', cowl, -.25, .8, .65);

    /* ---------- drive train and load ---------- */
    const drive = group(root), coupSpin = group(drive), loadSpin = group(drive);
    batch().add(M.steelDk, at(cylX(.44, .44, .15), 2.3, 0, 0)).add(M.black, at(cylX(.36, .36, .1), 2.43, 0, 0))
      .add(M.steel, at(cylX(.44, .44, .15), 2.56, 0, 0), ...[0, 1, 2, 3, 4, 5].map(k => polar(cylX(.045, .045, .46, 8), 2.43, .39, k * 60 * DEG)))
      .add(M.cyan, polar(box(.152, .02, .13), 2.3, .445, 90 * DEG))
      .add(M.blueGlow, polar(box(.152, .02, .13), 2.56, .445, 200 * DEG))
      .add(M.brass, at(cylX(.055, .055, .05), 2.205, .31, 0))          /* hall magnet */
      .into(coupSpin, { part: 'load' });
    batch().add(M.steel, at(cylX(.15, .15, 1.75), 3.45, 0, 0))
      .add(M.iron, at(cylX(.74, .74, .1, 48, true), 3.95, 0, 0))
      .add(M.steelDk, at(ringX(.62, .76, .32), 3.95, 0, 0), at(cylX(.27, .27, .36), 3.95, 0, 0))
      .add(M.steel, ...[0, 1, 2, 3, 4].map(k => polar(box(.12, .42, .1), 3.95, .44, k * 72 * DEG)))
      .add(M.cyan, polar(box(.325, .015, .1), 3.95, .765, 90 * DEG))
      .into(loadSpin, { part: 'load' });
    batch().add(M.paintDk, at(box(.42, .22, 1.2), 3.18, -1.34, 0), at(box(.34, .98, .42), 3.18, -.77, 0))
      .add(M.paint, at(ringX(.16, .4, .36), 3.18, 0, 0))
      .add(M.steel, ...[-.46, .46].map(z => at(cyl(.07, .1, 6), 3.18, -1.2, z)))
      .into(drive, { part: 'load' });
    anchor('coupling', drive, 2.45, .46, .1);

    /* ---------- bench ---------- */
    const bench = batch();
    bench.add(M.iron, at(box(9.5, .18, 3.9), 1.65, -1.54, 0));
    for (const z of [-1.2, -.35, .35, 1.2]) bench.add(M.black, at(box(9.3, .012, .06), 1.65, -1.446, z));
    for (const x of [-2.8, .2, 3.2, 6.1]) for (const z of [-1.65, 1.65]) {
      bench.add(M.steelDk, at(box(.22, 1.36, .22), x, -2.31, z)); bench.add(M.black, at(box(.42, .06, .42), x, -2.97, z));
    }
    for (const z of [-1.65, 1.65]) bench.add(M.steelDk, at(box(8.9, .1, .1), 1.65, -2.6, z));
    bench.into(root);
    const hazard = canvasTexture(512, 32, (c, w, h) => {
      c.fillStyle = '#d99b12'; c.fillRect(0, 0, w, h); c.fillStyle = '#10141c';
      for (let x = -h; x < w; x += 48) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 24, h); c.lineTo(x + 24 + h, 0); c.lineTo(x + h, 0); c.fill(); }
    });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(9.5, .16), new THREE.MeshStandardMaterial({ map: hazard, roughness: .6 }));
    strip.position.set(1.65, -1.54, 1.956); root.add(strip);

    /* ---------- sensors ---------- */
    const pcb = (parent, x, y, z, w, d, mat = M.pcb) => {
      const g = group(parent, x, y, z), b = batch();
      b.add(mat, box(w, .045, d)).add(M.black, at(box(w * .32, .05, d * .4), -w * .08, .04, 0));
      for (let k = 0; k < 5; k++) b.add(M.brass, at(box(.025, .08, .025), -w * .36 + k * w * .18, .05, -d * .38));
      b.add(M.cyan, at(box(.04, .03, .04), w * .34, .035, d * .28));
      b.into(g, { part: 'sensors' });
      return g;
    };
    const adxl = pcb(shields[1], 0, 1.15, .02, .34, .3);
    anchor('adxl', adxl, 0, .08, 0);

    const lmSeg = segments[3];                         /* upper front segment */
    const lm = group(lmSeg.inner, .62, 1.27 * Math.sin(lmSeg.mid), -1.27 * Math.cos(lmSeg.mid));
    lm.rotation.x = lmSeg.mid - HALF;
    batch().add(M.black, at(cyl(.095, .16, 16), 0, .09, 0)).add(M.steelDk, at(box(.34, .035, .24), 0, 0, 0)).add(M.cyan, at(cyl(.099, .025, 16), 0, .14, 0)).into(lm, { part: 'sensors' });
    anchor('lm35', lm, 0, .18, 0);

    const sw = pcb(root, -1.55, -1.38, 1.4, .5, .3);
    batch().add(M.blueGlow, at(box(.1, .1, .1), .1, .08, .05)).add(M.steel, at(cylX(.035, .035, .16, 10), -.16, .08, .05)).into(sw, { part: 'sensors' });
    anchor('sw420', sw, 0, .12, 0);

    batch().add(M.steelDk, at(box(.12, 1.16, .1), 2.1, -.9, .66), at(box(.36, .08, .3), 2.1, -1.41, .66), at(box(.1, .1, .34), 2.1, -.33, .52)).into(root, { part: 'sensors' });
    const hall = group(root, 2.15, -.3, .34);
    batch().add(M.black, box(.1, .17, .09)).add(M.cyan, at(box(.103, .025, .093), 0, .06, 0)).into(hall, { part: 'sensors' });
    anchor('hall', hall, .03, .08, .06);

    const acs = pcb(root, .45, -1.38, 1.55, .52, .34, M.pcbDk);
    batch().add(M.paint, at(box(.13, .13, .24), -.2, .08, .0)).add(M.steel, at(cyl(.035, .05, 8), -.2, .17, -.06), at(cyl(.035, .05, 8), -.2, .17, .06)).into(acs, { part: 'sensors' });
    anchor('acs', acs, 0, .12, 0);

    /* ---------- ESP32 node ---------- */
    const node = group(root, 2.95, -.82, 1.62); node.rotation.y = .3;
    batch().add(M.steelDk, at(box(.14, .5, .12), 0, -.5, -.1), at(box(.6, .06, .36), 0, -.72, -.1))
      .add(M.iron, box(1.18, .86, .2)).add(M.paintDk, at(box(1.2, .06, .22), 0, .43, 0))
      .add(M.black, at(box(.98, .34, .03), 0, .17, .105))
      .add(M.pcbDk, at(box(.52, .22, .03), -.24, -.22, .115))
      .add(M.steel, at(box(.2, .17, .025), -.38, -.22, .14))
      .add(M.black, at(cylX(.09, .09, .07, 24).rotateY(-HALF), .43, -.23, .125))
      .into(node, { part: 'sensors' });
    for (let k = 0; k < 15; k++) batch().add(M.brass, at(box(.012, .02, .012), -.46 + k * .031, -.12, .14), at(box(.012, .02, .012), -.46 + k * .031, -.32, .14)).into(node, { part: 'sensors', cast: false });

    const lcdCanvas = document.createElement('canvas'); lcdCanvas.width = 512; lcdCanvas.height = 160;
    const lcdTex = new THREE.CanvasTexture(lcdCanvas); lcdTex.colorSpace = THREE.SRGBColorSpace; lcdTex.anisotropy = 4;
    const lcdMat = new THREE.MeshBasicMaterial({ map: lcdTex, toneMapped: false });
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(.9, .281), lcdMat);
    lcd.position.set(0, .17, .122); lcd.userData = { part: 'sensors', mat: lcdMat }; node.add(lcd);
    let lcdKey = '';
    function setLcd(lines, lit) {
      const key = lines.join('|') + lit; if (key === lcdKey) return; lcdKey = key;
      const c = lcdCanvas.getContext('2d');
      c.fillStyle = lit ? '#1646b8' : '#0a1430'; c.fillRect(0, 0, 512, 160);
      c.fillStyle = lit ? '#eaf6ff' : '#5b6f9c'; c.font = '600 48px "JetBrains Mono", Consolas, monospace'; c.textBaseline = 'middle';
      lines.forEach((s, i) => c.fillText(s.slice(0, 16).padEnd(16), 25, 48 + i * 66, 462));
      lcdTex.needsUpdate = true;
    }

    const leds = [0x22c55e, 0xf59e0b, 0xef4444].map((color, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0x1a2230, emissive: color, emissiveIntensity: .05, roughness: .3 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(.042, 14, 10), mat);
      m.position.set(.1 + i * .12, -.07, .12); m.userData = { part: 'sensors', mat, color }; node.add(m); return m;
    });
    anchor('node', node, 0, .45, .1);

    /* ---------- cables: chains of links posed along a curve every frame ---------- */
    const port = name => anchors[name];
    anchor('p1', node, -.5, -.43, 0); anchor('p2', node, -.25, -.43, 0); anchor('p3', node, 0, -.43, 0); anchor('p4', node, .25, -.43, 0); anchor('p5', node, .5, -.43, 0);
    anchor('psu', root, -2.5, -1.4, 1.55);
    batch().add(M.iron, at(box(.62, .44, .46), -2.55, -1.23, 1.55)).add(M.cyan, at(box(.1, .04, .02), -2.4, -1.12, 1.79)).add(M.black, at(box(.34, .12, .02), -2.62, -1.26, 1.785)).into(root);
    const CABLES = [
      { from: 'adxl', to: 'p5', sag: .35, out: .9, r: .017, mat: M.black, data: true },
      { from: 'lm35', to: 'p4', sag: -.15, out: 1.0, r: .017, mat: M.black, data: true },
      { from: 'hall', to: 'p3', sag: -.35, out: .45, r: .017, mat: M.black, data: true },
      { from: 'acs',  to: 'p2', sag: .02, out: .5, r: .017, mat: M.black, data: true },
      { from: 'sw420',to: 'p1', sag: .02, out: .95, r: .017, mat: M.black, data: true },
      { from: 'psu',  to: 'acs', sag: .04, out: .35, r: .045, mat: M.red },
      { from: 'acs',  to: 'terminal', sag: .1, out: .35, r: .045, mat: M.red }
    ];
    const LINKS = 28;
    const link = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
    CABLES.forEach(c => {
      c.mesh = new THREE.InstancedMesh(link, c.mat, LINKS);
      c.mesh.frustumCulled = false; c.mesh.userData = { part: 'sensors', mat: c.mat }; root.add(c.mesh);
      c.curve = new THREE.QuadraticBezierCurve3(v(0, 0, 0), v(0, 0, 0), v(0, 0, 0));
    });
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, toneMapped: false });
    const pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(.036, 8, 6), pulseMat, 10);
    pulses.frustumCulled = false; root.add(pulses);

    const _a = v(0, 0, 0), _b = v(0, 0, 0), _c = v(0, 0, 0), _d = v(0, 0, 0), _s = v(1, 1, 1), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), UP = v(0, 1, 0);
    function poseCables() {
      root.updateMatrixWorld(true);
      for (const c of CABLES) {
        const { v0, v1, v2 } = c.curve;
        port(c.from).getWorldPosition(v0); port(c.to).getWorldPosition(v2); root.worldToLocal(v0); root.worldToLocal(v2);
        v1.addVectors(v0, v2).multiplyScalar(.5); v1.z += c.out; v1.y -= c.sag;
        v1.y = Math.max(v1.y, -1.38);
        c.curve.getPoint(0, _a);
        for (let i = 0; i < LINKS; i++) {
          c.curve.getPoint((i + 1) / LINKS, _b);
          _d.subVectors(_b, _a); const len = _d.length();
          _q.setFromUnitVectors(UP, _d.normalize()); _c.addVectors(_a, _b).multiplyScalar(.5);
          _m.compose(_c, _q, _s.set(c.r, len * 1.08, c.r)); c.mesh.setMatrixAt(i, _m);
          _a.copy(_b);
        }
        c.mesh.instanceMatrix.needsUpdate = true; c.mesh.boundingSphere = null;
      }
    }
    function setDevice(dev, time) {
      setLcd(dev.lcd, dev.flowing);
      leds.forEach((l, i) => { const on = dev.level === i; l.userData.mat.emissiveIntensity = on ? 1.6 : .05; });
      let n = 0;
      for (const c of CABLES) if (c.data) for (let k = 0; k < 2; k++) {
        c.curve.getPoint((time * .35 + k * .5 + n * .07) % 1, _a);
        _m.compose(_a, _q.identity(), _s.setScalar(dev.flowing ? 1 : 0)); pulses.setMatrixAt(n++, _m);
      }
      pulses.instanceMatrix.needsUpdate = true;
    }

    /* ---------- pose: every part is placed from the pose values ---------- */
    let sig = '';
    function pose(S, angle) {
      const ex = S.expl;
      coupSpin.rotation.x = loadSpin.rotation.x = rotorSpin.rotation.x = shaftSpin.rotation.x = fanSpin.rotation.x = angle;

      const open = Math.max(S.casing, ex);
      segments.forEach(s => {
        const sy = Math.sin(s.mid);
        const disp = sy < -.1 ? Math.min(open, 1) * .07 : open * (sy > .1 ? 1 : .95) + ex * (sy > .1 ? 1.5 : 1.25);
        s.pivot.position.copy(s.base).addScaledVector(s.rd, disp);
        s.pivot.quaternion.setFromAxisAngle(s.tangent, sy < -.1 ? 0 : -Math.min(open, 1.2) * .2);
      });

      const sm = Math.max(S.stator, ex * .55);
      quads.forEach(q => {
        if (q.rd.y > 0) q.g.position.copy(q.rd).multiplyScalar(sm * 1.15);
        else q.g.position.set(0, -sm * .03, Math.sign(q.rd.z) * sm * .78);
      });
      stator.position.y = ex * 1.5;

      const rk = Math.max(S.rotor, ex);
      rotorLift.position.y = S.rotor * 1.5;
      windings.scale.set(1, 1 + rk * .13, 1 + rk * .13);
      endTurns[0].position.x = .15 - .82 - rk * .14; endTurns[1].position.x = .15 + .82 + rk * .2;
      commutator.position.x = -.95 - rk * .26;
      brushes.forEach(b => { b.g.position.copy(b.rd).multiplyScalar(rk * .42); b.g.position.x = -.95 - rk * .26; });

      shaftLift.position.set(S.shaft * 1.7 + ex * 1.15, S.rotor * 1.5, 0);

      shields.forEach((g, i) => { const side = i ? 1 : -1; g.position.x = side * (1.38 + S.shield * .85 + ex * .95); });
      bearings.forEach(b => {
        b.g.position.x = b.side * (1.38 + S.shield * .3 + S.bear * .25 + ex * .38);
        const k = Math.max(S.bear, ex * .45);
        b.outer.position.x = b.side * k * .28; b.inner.position.x = -b.side * k * .45;
        const rr = .325 * (1 + k * .5);
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * TAU + angle * .45;
          _m.makeTranslation(0, Math.sin(a) * rr, -Math.cos(a) * rr); b.balls.setMatrixAt(i, _m);
        }
        b.balls.instanceMatrix.needsUpdate = true; b.balls.boundingSphere = null;
        b.cageRing.scale.set(1, 1 + k * .5, 1 + k * .5);
        b.inner.rotation.x = angle;
      });

      fan.position.x = -1.86 - (S.shield * .9 + S.fan * .55 + ex * 1.5);
      cowl.position.x = -1.91 - (S.shield * .9 + S.fan * 1.3 + ex * 2.2);
      drive.position.x = Math.max(S.couple, ex) * 2.15;

      /* cables only need re-posing when a part they hang from has moved */
      const next = EG.timeline.PARTS.map(k => S[k].toFixed(3)).join();
      if (next !== sig) { sig = next; poseCables(); }
    }

    return { root, anchors, pose, setDevice, pulses };
  };
})(window.EG);
