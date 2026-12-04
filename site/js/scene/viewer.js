/* Renderer, lights, airflow, camera, picking and anchor projection. */
(function (EG) {
  'use strict';

  EG.scene.createViewer = function (THREE, addons, canvas, opt) {
    const K = EG.scene.createKit(THREE, addons.mergeGeometries);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080b12);
    scene.fog = new THREE.Fog(0x080b12, 26, 66);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new addons.RoomEnvironment(), .04).texture;
    scene.environmentIntensity = .42;
    pmrem.dispose();
    const camera = new THREE.PerspectiveCamera(30, 1, .2, 140);

    scene.add(new THREE.HemisphereLight(0x9cbcff, 0x10131b, .75));
    const key = new THREE.DirectionalLight(0xfff3e4, 2.5);
    key.position.set(5, 11, 7); key.target.position.set(1, -1, 0); key.castShadow = true;
    key.shadow.mapSize.setScalar(opt.lowPower ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 2, far: 30 });
    key.shadow.bias = -.0005; key.shadow.normalBias = .025; key.shadow.radius = 4;
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0x2563eb, 2.2); rim.position.set(-8, 4, -7); scene.add(rim);
    const fill = new THREE.DirectionalLight(0x67d4ee, .55); fill.position.set(-6, 2, 8); scene.add(fill);
    const under = new THREE.PointLight(0x06b6d4, 14, 11, 2); under.position.set(0, -2.3, 3.0); scene.add(under);
    const back = new THREE.PointLight(0x2563eb, 60, 24, 2); back.position.set(0, 2.5, -9); scene.add(back);

    const factory = EG.scene.buildFactory(K, opt); scene.add(factory.root);
    const motor = EG.scene.buildMotor(K); scene.add(motor.root);

    /* airflow drawn along the cooling fins, from the fan toward the drive end */
    const AIR = opt.lowPower ? 40 : 90;
    const airMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending });
    const air = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), airMat, AIR);
    air.frustumCulled = false; scene.add(air);
    const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    function poseAir(amount, time) {
      for (let i = 0; i < AIR; i++) {
        const h = hash(i + 1), h2 = hash(i * 3 + 5), life = (time * (.32 + h * .3) + h2) % 1;
        const a = -.35 + hash(i * 7 + 2) * (Math.PI + .7), r = 1.3 + h * .2 + (life < .22 ? (.22 - life) * -2.2 : (life - .22) * .22);
        p.set(-2.75 + life * 4.9, r * Math.sin(a), -r * Math.cos(a));
        const k = amount * Math.sin(life * Math.PI);
        s.set(.08 + .3 * k, .011 * k, .011 * k);
        m4.compose(p, q, s); air.setMatrixAt(i, m4);
      }
      air.instanceMatrix.needsUpdate = true;
      air.visible = amount > .01;
    }

    /* meshes that belong to the machine, for highlighting and picking */
    const meshes = [];
    motor.root.traverse(o => { if (o.isMesh && o.userData.mat) meshes.push(o); });
    let selected = null;
    function setHighlight(part) {
      if (part === selected) return; selected = part;
      motor.pulses.visible = !part || part === 'sensors';
      for (const o of meshes) {
        const dim = part && o.userData.part !== part;
        o.material = dim ? K.M.ghost : o.userData.mat;
        o.castShadow = !dim;
      }
    }

    let width = 1, height = 1;
    function resize(w, h, ratio) {
      width = Math.max(1, w); height = Math.max(1, h);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height; camera.updateProjectionMatrix();
    }

    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function pick(x, y) {
      ndc.set(x / width * 2 - 1, 1 - y / height * 2);
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(meshes, false);
      const preferred = selected && hits.find(h => h.object.userData.part === selected);
      const hit = preferred || hits[0];
      return hit ? hit.object.userData.part || null : null;
    }

    const box = new THREE.Box3(), one = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
    function bounds(part) {
      motor.root.updateMatrixWorld(true);
      box.makeEmpty();
      for (const o of meshes) if (o.userData.part === part) {
        if (o.isInstancedMesh) { if (part === 'sensors') continue; o.computeBoundingBox(); one.copy(o.boundingBox).applyMatrix4(o.matrixWorld); }
        else one.setFromObject(o);
        box.union(one);
      }
      if (box.isEmpty()) return null;
      box.getCenter(mid); box.getSize(size);
      return { x: mid.x, y: mid.y, z: mid.z, size: size.length() };
    }

    const proj = new THREE.Vector3();
    function project(name) {
      const a = motor.anchors[name]; if (!a) return null;
      a.updateWorldMatrix(true, false);
      proj.setFromMatrixPosition(a.matrixWorld).project(camera);
      if (proj.z > 1) return null;
      return { x: (proj.x + 1) / 2 * width, y: (1 - proj.y) / 2 * height };
    }

    function render(f) {
      motor.pose(f.pose, f.angle);
      motor.setDevice(f.device, f.time);
      factory.animate(f.motionTime);
      poseAir(f.air, f.motionTime);
      /* Narrow screens need a wider view. Back out only a little, then widen the lens,
       * so the camera stays inside the hall (columns at radius 25, roof trusses at y 12). */
      const c = f.cam, portrait = EG.timeline.clamp(1.55 / camera.aspect, 1, 2.1);
      const want = c.dist * portrait, d = Math.min(c.dist * Math.min(portrait, 1.2), 24);
      const fov = 2 * Math.atan(Math.tan(Math.PI / 12) * want / d) * 180 / Math.PI;
      if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.position.set(c.tx + Math.sin(c.az) * Math.cos(c.el) * d, EG.timeline.clamp(c.ty + Math.sin(c.el) * d, -2.5, 11), c.tz + Math.cos(c.az) * Math.cos(c.el) * d);
      camera.lookAt(c.tx, c.ty, c.tz);
      camera.updateMatrixWorld();
      /* keep fog behind the machine however far the camera pulls back */
      scene.fog.near = d + 12; scene.fog.far = d + 52;
      renderer.render(scene, camera);
    }

    function lowerQuality() { renderer.shadowMap.enabled = false; key.castShadow = false; }

    return { render, resize, pick, project, bounds, setHighlight, lowerQuality, renderer };
  };
})(window.EG);
