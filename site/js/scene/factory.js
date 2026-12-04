/* Factory hall around the motor cell. Static geometry is merged per material;
 * only the conveyor crates and the robot arm move. Floor level is y = -3. */
(function (EG) {
  'use strict';

  EG.scene.buildFactory = function (K, opt) {
    const { THREE, M, v, cylX, box, at, batch, canvasTexture, HALF } = K;
    const root = new THREE.Group(), FL = -3, TAU = Math.PI * 2;
    const std = (color, roughness = .7, metalness = .35, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness, metalness }, extra));
    const F = {
      body: std(0x1d2939), bodyDk: std(0x121a27, .8, .3), frame: std(0x2c3a4f, .6, .55),
      blue: std(0x173d86, .55, .45), yellow: std(0x9a7416, .65, .25), pipe: std(0x31506b, .45, .7),
      screen: new THREE.MeshBasicMaterial({ color: 0x0b5568 }), glowC: new THREE.MeshBasicMaterial({ color: 0x06b6d4 }),
      glowG: new THREE.MeshBasicMaterial({ color: 0x22c55e }), glowB: new THREE.MeshBasicMaterial({ color: 0x2563eb }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xcfe4ff })
    };
    const cyl = (r, h, seg = 16) => new THREE.CylinderGeometry(r, r, h, seg);
    const B = batch();

    /* concrete floor */
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const concrete = canvasTexture(512, 512, (c, w, h) => {
      c.fillStyle = '#262c37'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 3800; i++) { c.fillStyle = rnd() > .5 ? 'rgba(150,170,200,.07)' : 'rgba(0,0,0,.14)'; const s = 1 + rnd() * 3; c.fillRect(rnd() * w, rnd() * h, s, s); }
      for (let i = 0; i < 16; i++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 70, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
      c.strokeStyle = 'rgba(5,8,14,.8)'; c.lineWidth = 3; c.strokeRect(0, 0, w, h);
    });
    concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping; concrete.repeat.set(14, 14);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(84, 84).rotateX(-HALF), std(0xffffff, .72, .15, { map: concrete }));
    floor.position.y = FL; floor.receiveShadow = true; root.add(floor);

    /* floor markings around the cell */
    const mark = batch();
    const line = (x, z, w, d, m = F.yellow) => mark.add(m, at(box(w, .012, d), x, FL + .01, z));
    line(1.6, 3.5, 12.4, .13); line(1.6, -3.5, 12.4, .13); line(-4.6, 0, .13, 7.13); line(7.8, 0, .13, 7.13);
    for (let x = -10; x <= 13; x += 1.1) { line(x, 6.2, .62, .09, F.frame); line(x, -6.1, .62, .09, F.frame); }
    mark.into(root, { cast: false });
    const stencil = new THREE.Mesh(new THREE.PlaneGeometry(5.2, .65).rotateX(-HALF), new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false,
      map: canvasTexture(1024, 128, c => { c.fillStyle = 'rgba(103,132,176,.75)'; c.font = '600 70px "JetBrains Mono", monospace'; c.fillText('CELL 01 · EG-M01', 20, 90); })
    }));
    stencil.position.set(1.4, FL + .02, 4.3); root.add(stencil);

    /* guard rail on the back and sides */
    const rail = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.8)), ang = -Math.atan2(z1 - z0, x1 - x0);
      for (let i = 0; i <= n; i++) B.add(F.yellow, at(cyl(.045, 1.1, 8), x0 + (x1 - x0) * i / n, FL + .55, z0 + (z1 - z0) * i / n));
      for (const y of [.62, 1.08]) B.add(F.yellow, at(box(len, .06, .06), (x0 + x1) / 2, FL + y, (z0 + z1) / 2, 0, ang, 0));
    };
    rail(-7.4, -5.2, 10.4, -5.2); rail(-7.4, -5.2, -7.4, 1.6); rail(10.4, -5.2, 10.4, 1.6);

    /* control cabinets */
    const cabinets = (x, z, ry, n) => {
      const g = new THREE.Group(); g.position.set(x, FL, z); g.rotation.y = ry; root.add(g);
      const b = batch();
      for (let i = 0; i < n; i++) {
        const cx = (i - (n - 1) / 2) * 1.22;
        b.add(F.body, at(box(1.16, 2.7, .8), cx, 1.35, 0)).add(F.bodyDk, at(box(1.0, 2.35, .04), cx, 1.35, .41)).add(F.frame, at(box(.05, .5, .06), cx + .38, 1.3, .45));
        if (i % 2 === 0) { b.add(F.screen, at(box(.62, .4, .02), cx - .08, 2.05, .44)); for (let k = 0; k < 4; k++) b.add(F.glowC, at(box(.1 + rnd() * .3, .025, .01), cx - .22, 1.92 + k * .09, .456)); }
        for (let k = 0; k < 3; k++) b.add([F.glowG, F.glowB, F.glowC][(i + k) % 3], at(box(.06, .06, .03), cx - .3 + k * .16, 1.62, .44));
      }
      b.into(g, { cast: false });
    };
    cabinets(-6.5, -9.2, .35, 4); cabinets(9.8, -9.6, -.4, 4); cabinets(-13.5, 3.5, HALF, 3); cabinets(15.5, 2.0, -HALF, 3); cabinets(1, 17.5, Math.PI, 5);

    /* process tanks and pipework */
    for (const [x, z, r, h] of [[-12.5, -7, 1.35, 3.4], [-15.8, -4, 1.0, 2.8], [14.2, -6.5, 1.25, 3.2], [-9, 13, 1.1, 2.6], [12, 13.5, 1.3, 3]]) {
      B.add(F.frame, at(cyl(r, h, 28), x, FL + h / 2 + .35, z), at(new THREE.SphereGeometry(r, 28, 8, 0, TAU, 0, Math.PI / 2).scale(1, .35, 1), x, FL + h + .35, z));
      for (const k of [.35, .75]) B.add(F.blue, at(new THREE.TorusGeometry(r * 1.01, .05, 6, 40).rotateX(HALF), x, FL + h * k + .35, z));
      B.add(F.bodyDk, at(cyl(r * .8, .35, 12), x, FL + .17, z)).add(F.pipe, at(cyl(.13, 1.6, 10), x, FL + h + 1.1, z));
    }
    for (const [y, r, m] of [[1.6, .2, F.pipe], [2.35, .13, F.blue], [2.9, .09, F.yellow]]) {
      B.add(m, at(cylX(r, r, 38, 10), 0, FL + y + 2.2, -17.5));
      for (let x = -18; x <= 18; x += 4.5) B.add(F.frame, at(cylX(r * 1.35, r * 1.35, .18, 12), x, FL + y + 2.2, -17.5));
    }
    for (let x = -18; x <= 18; x += 6) B.add(F.frame, at(box(.2, 5.6, .2), x, FL + 2.8, -17.8));

    /* neighbouring motor sets */
    for (const [x, z, ry] of [[-10.5, -1.5, .5], [13, -1.8, -.6], [-4, -13, 0], [6.5, -13.2, 0]]) {
      const g = new THREE.Group(); g.position.set(x, FL, z); g.rotation.y = ry; root.add(g);
      const b = batch();
      b.add(F.bodyDk, at(box(3.2, .7, 1.5), 0, .35, 0)).add(F.blue, at(cylX(.62, .62, 1.5, 24), -.4, 1.35, 0))
        .add(F.frame, at(cylX(.68, .68, .12, 24), -1.2, 1.35, 0), at(cylX(.68, .68, .12, 24), .4, 1.35, 0), at(cylX(.14, .14, .8), .8, 1.35, 0), at(box(.5, .3, .6), -.4, 2.05, 0))
        .add(F.body, at(cylX(.55, .55, .6, 20), 1.35, 1.35, 0)).add(F.glowG, at(box(.12, .08, .04), -1.3, .5, .76));
      for (let k = 0; k < 7; k++) b.add(F.blue, at(new THREE.TorusGeometry(.64, .025, 4, 28).rotateY(HALF), -.95 + k * .18, 1.35, 0));
      b.into(g, { cast: false });
    }

    /* conveyor with crates */
    const CZ = -9.4;
    B.add(F.bodyDk, at(box(13, .16, 1.15), 1.6, FL + .92, CZ)).add(F.frame, at(box(13, .16, .08), 1.6, FL + 1.06, CZ - .62), at(box(13, .16, .08), 1.6, FL + 1.06, CZ + .62));
    for (let x = -4.6; x <= 7.9; x += .5) B.add(F.frame, at(cyl(.07, 1.1, 8), x, FL + 1.0, CZ, HALF, 0, 0));
    for (let x = -4.5; x <= 7.8; x += 2.4) for (const z of [-.5, .5]) B.add(F.frame, at(box(.12, .9, .12), x, FL + .45, CZ + z));
    const crates = new THREE.InstancedMesh(box(.85, .6, .75), std(0x35527a, .7, .2), 5);
    crates.frustumCulled = false; root.add(crates);

    /* robot arm */
    const robot = new THREE.Group(); robot.position.set(-8.8, FL, -7.2); root.add(robot);
    batch().add(F.bodyDk, at(cyl(.75, .4, 24), 0, .2, 0)).add(F.yellow, at(cyl(.45, .5, 20), 0, .65, 0)).into(robot, { cast: false });
    const turret = new THREE.Group(); turret.position.y = .9; robot.add(turret);
    const arm1 = new THREE.Group(); turret.add(arm1);
    batch().add(F.yellow, at(box(.34, 1.7, .34), 0, .85, 0)).add(F.frame, at(cyl(.26, .5, 16), 0, 0, 0, HALF, 0, 0)).into(arm1, { cast: false });
    const arm2 = new THREE.Group(); arm2.position.y = 1.7; arm1.add(arm2);
    batch().add(F.yellow, at(box(1.5, .26, .26), .75, 0, 0)).add(F.frame, at(cyl(.22, .44, 16), 0, 0, 0, HALF, 0, 0), at(box(.2, .5, .2), 1.5, -.2, 0), at(box(.4, .08, .3), 1.5, -.48, 0)).into(arm2, { cast: false });

    /* hall structure: columns, trusses, walls */
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + .26, x = Math.sin(a) * 25.5, z = Math.cos(a) * 25.5;
      B.add(F.frame, at(box(.7, 17, .1), x, FL + 8.5, z, 0, a, 0), at(box(.12, 17, .62), x, FL + 8.5, z, 0, a, 0));
      B.add(F.yellow, at(box(.76, .9, .68), x, FL + .45, z, 0, a, 0));
    }
    for (let z = -20; z <= 20; z += 10) {
      B.add(F.frame, at(box(48, .22, .22), 0, 12.2, z), at(box(48, .22, .22), 0, 13.6, z));
      for (let x = -22; x < 22; x += 4) B.add(F.frame, at(box(2.5, .1, .1), x + 2, 12.9, z, 0, 0, (x / 4) % 2 ? .58 : -.58));
    }
    const wallTex = canvasTexture(512, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#080b12'); g.addColorStop(1, '#172235'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(90,120,170,.22)'; c.lineWidth = 3;
      for (let x = 0; x <= w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      for (let x = 30; x < w; x += 128) for (let k = 0; k < 3; k++) { c.fillStyle = k === 1 ? 'rgba(80,160,235,.38)' : 'rgba(80,140,215,.2)'; c.fillRect(x + k * 24, h * .38, 18, h * .17); }
      c.fillStyle = 'rgba(37,99,235,.35)'; c.fillRect(0, h * .8, w, 4);
    });
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.repeat.set(10, 1);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(31, 31, 19, 48, 1, true), new THREE.MeshBasicMaterial({ map: wallTex, side: THREE.BackSide }));
    wall.position.y = FL + 9.5; root.add(wall);

    /* high-bay lamps with faint light shafts */
    const shaftMat = new THREE.MeshBasicMaterial({ color: 0x6f9fe8, transparent: true, opacity: .022, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const lamps = batch(), beams = batch();
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + .45, x = Math.sin(a) * 15, z = Math.cos(a) * 15;
      lamps.add(F.bodyDk, at(new THREE.CylinderGeometry(.18, .7, .5, 20, 1, true), x, 8.6, z), at(cyl(.03, 4, 6), x, 10.8, z)).add(F.lamp, at(cyl(.55, .04, 20), x, 8.34, z));
      beams.add(shaftMat, at(new THREE.CylinderGeometry(.55, 2.8, 11.3, 24, 1, true), x, 2.65, z));
    }
    lamps.into(root, { cast: false });
    if (!opt.lowPower) beams.into(root, { cast: false });
    root.traverse(o => { if (o.isMesh && o.material === shaftMat) o.receiveShadow = false; });
    B.into(root, { cast: false });

    const m4 = new THREE.Matrix4();
    function animate(time) {
      for (let i = 0; i < 5; i++) { const x = -4.3 + ((time * .55 + i * 2.45) % 12); m4.makeTranslation(x, FL + 1.38, CZ); crates.setMatrixAt(i, m4); }
      crates.instanceMatrix.needsUpdate = true;
      turret.rotation.y = .5 + Math.sin(time * .35) * .7;
      arm1.rotation.z = -.25 + Math.sin(time * .52) * .2;
      arm2.rotation.z = -.1 + Math.sin(time * .74 + 1) * .3;
    }
    animate(0);
    return { root, animate };
  };
})(window.EG);
