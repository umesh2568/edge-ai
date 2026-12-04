/* The 3D stage: tour playhead, component explorer, orbit/zoom, labels and the
 * render loop. Works (without graphics) even if three.js cannot be loaded. */
(function (EG) {
  'use strict';
  const T = EG.timeline, { clamp, mix } = T;
  const $ = id => document.getElementById(id);
  const setTxt = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };

  const PART_VIEW = {
    casing:   { az: .5,   el: .3,  labels: 'casing' },
    stator:   { az: -.35, el: .36, labels: 'stator' },
    rotor:    { az: .25,  el: .26, labels: 'rotor' },
    shaft:    { az: .12,  el: .22, labels: 'shaft' },
    bearings: { az: .55,  el: .24, labels: 'bear' },
    fan:      { az: -.8,  el: .22, labels: 'fan' },
    sensors:  { az: .42,  el: .26, labels: 'sensors' }
  };
  const ASSEMBLY = [
    ['CASING', '8 FRAME SEGMENTS', S => Math.max(S.casing, S.expl), 'OPEN', 'CASING'],
    ['STATOR', '4 FIELD POLES', S => Math.max(S.stator, S.expl), 'OUT', 'STATOR'],
    ['ROTOR', 'ARMATURE + COMMUTATOR', S => Math.max(S.rotor, S.expl), 'LIFTED', 'ROTOR'],
    ['SHAFT', 'KEYED OUTPUT', S => Math.max(S.shaft, S.expl), 'DRAWN', 'SHAFT'],
    ['BEARINGS', '2 × BALL BEARING', S => Math.max(S.bear, S.expl), 'APART', 'BEARINGS'],
    ['COOLING FAN', '9 BLADES + COWL', S => Math.max(S.fan, S.expl), 'OFF', 'FAN']
  ];

  EG.createStage = function (store, engine) {
    const view = $('viewport'), canvas = $('gl'), leaders = $('leaders'), tagWrap = $('tags');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = motionQuery.matches;
    const lowPower = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;

    let viewer = null, dirty = true, home = 'hero';
    const st = {
      t: reduced ? 21 : 0, playing: !reduced, scrub: false, manual: {}, manSec: null, sec: null,
      ovW: 0, ovV: 0, turn: 0, angle: 0, motion: 0,
      explore: { target: 0, value: 0, part: null, labels: true, rotate: false, spin: !reduced, air: true, turn: 0 },
      orbit: { hero: { yaw: 0, pitch: 0, zoom: 1 }, explore: { yaw: 0, pitch: 0, zoom: 1 } },
      cam: null, W: 1, H: 1, safe: null, ratio: Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.75)
    };

    /* ---------- controls ---------- */
    const button = (parent, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; $(parent).append(b); return b; };
    const asmEls = {};
    for (const k in T.JUMPS) asmEls[k] = button('asm', k, () => { seek(T.JUMPS[k]); if (reduced) setPlaying(false); });
    const disEls = {};
    for (const k of ['LABELS', 'EXPLODED', 'AIRFLOW', 'TURNTABLE']) disEls[k] = button('dis', k, () => { st.manual[k] = !flag(k); st.manSec = st.sec; dirty = true; });
    const rows = ASSEMBLY.map((a, i) => {
      const d = document.createElement('div'); d.className = 'sub';
      d.innerHTML = `<span class="n">0${i + 1}</span><span>${a[0]}<i>${a[1]}</i></span><span class="ctag idle">SEATED</span>`;
      $('subs').append(d); return { d, tag: d.querySelector('.ctag') };
    });
    T.SECT.forEach(s => { if (!s.focus) return; const e = document.createElement('em'); e.style.left = s.t / T.DUR * 100 + '%'; $('rail').append(e); });
    $('steps').textContent = T.SECT.filter(s => s.focus).length + ' INSPECTION STEPS';

    const flag = k => {
      if (k in st.manual) return st.manual[k];
      const s = st.sec || T.SECT[0];
      return (s.on || []).includes(k) || (k === 'LABELS' && !!s.lab);
    };
    function seek(t) { st.t = clamp(t, 0, T.DUR - .001); st.manual = {}; st.ovW = 0; st.orbit.hero = { yaw: 0, pitch: 0, zoom: 1 }; dirty = true; }
    function setPlaying(on) {
      st.playing = on; dirty = true;
      $('pi').setAttribute('d', on ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M3 1l8 5-8 5z');
      $('play').setAttribute('aria-label', on ? 'Pause tour' : 'Play tour');
    }
    $('play').onclick = () => setPlaying(!st.playing);
    setPlaying(st.playing);

    const rail = $('rail');
    const railX = e => { const r = rail.getBoundingClientRect(); st.t = clamp((e.clientX - r.left) / r.width, 0, .9999) * T.DUR; dirty = true; };
    rail.addEventListener('pointerdown', e => { st.scrub = true; rail.setPointerCapture(e.pointerId); railX(e); });
    rail.addEventListener('pointermove', e => { if (st.scrub) railX(e); });
    for (const n of ['pointerup', 'pointercancel']) rail.addEventListener(n, () => st.scrub = false);
    rail.addEventListener('keydown', e => {
      const step = { ArrowLeft: -.5, ArrowRight: .5, ArrowDown: -.5, ArrowUp: .5 }[e.key];
      if (step) { e.preventDefault(); st.t = (st.t + step + T.DUR) % T.DUR; dirty = true; }
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); st.t = e.key === 'Home' ? 0 : T.DUR - .001; dirty = true; }
    });
    window.addEventListener('keydown', e => {
      if (e.code !== 'Space' || home !== 'hero' || !visible.hero) return;
      if (e.target !== document.body && e.target !== rail) return;
      if (window.scrollY > window.innerHeight * .5) return;
      e.preventDefault(); setPlaying(!st.playing);
    });

    /* ---------- orbit and zoom ---------- */
    const orbit = () => st.orbit[home];
    const zoomBy = f => { orbit().zoom = clamp(orbit().zoom * f, .55, 1.7); dirty = true; };
    $('zin').onclick = () => zoomBy(.85); $('zout').onclick = () => zoomBy(1 / .85);
    $('zreset').onclick = () => { st.orbit[home] = { yaw: 0, pitch: 0, zoom: 1 }; if (home === 'explore') st.explore.turn = 0; st.turn = 0; dirty = true; };
    const pointers = new Map();
    let pinch = 0, moved = 0;
    canvas.addEventListener('pointerdown', e => {
      pointers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); canvas.classList.add('drag');
      if (pointers.size === 1) moved = 0; else { moved = 99; const [a, b] = [...pointers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
    });
    canvas.addEventListener('pointermove', e => {
      const prev = pointers.get(e.pointerId); if (!prev) return;
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      pointers.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && d) zoomBy(pinch / d); pinch = d; }
      else { orbit().yaw -= dx * .006; orbit().pitch = clamp(orbit().pitch + dy * .004, -.6, .9); dirty = true; }
    });
    const end = (e, tap) => {
      if (!pointers.delete(e.pointerId)) return;
      if (!pointers.size) canvas.classList.remove('drag');
      if (tap && moved < 6 && home === 'explore' && viewer) {
        const r = canvas.getBoundingClientRect();
        api.select(viewer.pick(e.clientX - r.left, e.clientY - r.top));
      }
    };
    canvas.addEventListener('pointerup', e => end(e, true));
    canvas.addEventListener('pointercancel', e => end(e, false));
    /* plain scrolling must keep scrolling the page: zoom needs Ctrl/⌘ (trackpad pinch sends ctrlKey) */
    canvas.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomBy(Math.exp(clamp(e.deltaY, -60, 60) * .004)); }, { passive: false });

    /* ---------- layout and visibility ---------- */
    function measure() {
      const r = view.getBoundingClientRect();
      st.W = Math.max(1, r.width); st.H = Math.max(1, r.height);
      leaders.setAttribute('viewBox', `0 0 ${st.W} ${st.H}`);
      const safe = { l: 8, r: st.W - 8, t: 54, b: st.H - 50 };
      if (home === 'hero') {
        const box = id => { const el = $(id); return el && el.offsetParent !== null ? el.getBoundingClientRect() : null; };
        const L = box('colL'), R = box('colR'), H = box('heroHead'), B = box('logcard');
        if (L && L.width) safe.l = L.right - r.left + 8;
        if (R && R.width && window.innerWidth > 900) safe.r = R.left - r.left - 8;
        if (H) safe.t = H.bottom - r.top + 12;
        if (B) safe.b = B.top - r.top - 30;
        if (window.innerWidth <= 900) { safe.t = Math.max(safe.t, 170); safe.b = st.H - 230; }
      }
      st.safe = safe;
      keepOut();
      if (viewer) viewer.resize(st.W, st.H, st.ratio);
      dirty = true;
    }
    /* screen areas that labels must not cover */
    function keepOut() {
      const r = view.getBoundingClientRect();
      st.avoid = [view.querySelector('.zoom'), home === 'hero' ? document.querySelector('.mode') : null]
        .map(el => el && el.getBoundingClientRect()).filter(b => b && b.width)
        .map(b => ({ x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height }));
    }
    const visible = { hero: true, explore: false }, ratios = { hero: 1, explore: 0 };
    function moveTo(name) {
      if (name === home) return;
      home = name; $(name === 'hero' ? 'heroSlot' : 'exploreSlot').prepend(view);
      view.dataset.home = name; st.cam = null; pointers.clear(); measure();
    }
    const io = new IntersectionObserver(list => {
      for (const e of list) { const k = e.target.dataset.stage; visible[k] = e.isIntersecting; ratios[k] = e.intersectionRect.height; }
      if (ratios.explore > ratios.hero) moveTo('explore'); else if (ratios.hero > 0) moveTo('hero');
      dirty = true;
    }, { threshold: [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1] });
    io.observe($('heroSlot')); io.observe($('exploreSlot'));
    new ResizeObserver(measure).observe(view);
    window.addEventListener('resize', measure);
    document.addEventListener('visibilitychange', () => dirty = true);
    motionQuery.addEventListener('change', e => { reduced = e.matches; if (reduced) { setPlaying(false); st.explore.spin = false; st.explore.rotate = false; api.onChange(); } dirty = true; });

    /* ---------- labels ---------- */
    const MAXT = 6, tags = [];
    for (let i = 0; i < MAXT; i++) {
      const d = document.createElement('div'); d.className = 'tag'; tagWrap.append(d);
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('r', 2.6); leaders.append(l, c); tags.push({ d, l, c, key: '' });
    }
    const showTag = (e, on) => { e.d.style.opacity = on ? 1 : 0; e.l.style.opacity = on ? .85 : 0; e.c.style.opacity = on ? 1 : 0; };
    function drawLabels(set) {
      const list = (set && viewer) ? T.LABELS[set] : [];
      const k = clamp(st.W / 1300, .45, 1.15), s = st.safe, placed = (st.avoid || []).slice(), TH = st.W < 520 ? 24 : 36;
      let max = st.W < 600 ? 3 : MAXT;
      tags.forEach((e, i) => {
        const l = list[i], p = l && i < max ? viewer.project(l[0]) : null;
        if (!p || p.x < 0 || p.x > st.W || p.y < 0 || p.y > st.H) return showTag(e, false);
        if (e.key !== l[1] + l[2]) { e.key = l[1] + l[2]; e.d.innerHTML = `<b></b>${l[1]}<i>${l[2]}</i>`; e.w = 0; }
        if (!e.w) e.w = e.d.offsetWidth;
        const left = l[3] < 0;
        let x = p.x + l[3] * k - (left ? e.w : 0), y = p.y + l[4] * k;
        x = clamp(x, s.l, Math.max(s.l, s.r - e.w)); y = clamp(y, s.t, Math.max(s.t, s.b));
        /* nearest free row: try the wanted height, then step up and down; hide if none fits */
        const top = Math.max(s.t, Math.min(y, s.b));
        const free = yy => yy >= s.t && yy <= s.b && !placed.some(q => x < q.x + q.w + 8 && q.x < x + e.w + 8 && yy < q.y + q.h + 4 && q.y < yy + TH + 4);
        y = null;
        for (let n = 0; n <= 40 && y === null; n++) { const yy = top + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 14; if (free(yy)) y = yy; }
        if (y === null) return showTag(e, false);
        placed.push({ x, y, w: e.w, h: TH });
        e.d.style.transform = `translate(${x}px,${y}px)`;
        e.l.setAttribute('x1', p.x); e.l.setAttribute('y1', p.y); e.l.setAttribute('x2', left ? x + e.w + 4 : x - 4); e.l.setAttribute('y2', y + 8);
        e.c.setAttribute('cx', p.x); e.c.setAttribute('cy', p.y); showTag(e, true);
      });
    }

    /* ---------- device state mirrored on the 3D LCD, LEDs and cables ---------- */
    function device() {
      const r = store.latest, link = store.link, level = engine.overall();
      const flowing = (link === 'live' || link === 'demo') && !!r;
      const n = (v, d) => v === null || v === undefined ? '--' : v.toFixed(d);
      let lcd;
      if (flowing) {
        const demo = store.mode === 'demo' || r.demo;
        lcd = demo ? ['** DEMO DATA **', `${n(r.temperature_c, 0)}C ${n(r.current_a, 1)}A ${n(r.rpm, 0)}`]
          : [`T:${n(r.temperature_c, 1)}C I:${n(r.current_a, 1)}A`, `RPM:${n(r.rpm, 0)} ${level === null ? '' : ['OK', 'WARN', 'CRIT'][level]}`];
      } else lcd = link === 'offline' ? ['    OFFLINE', 'NO BACKEND LINK'] : link === 'connecting' ? ['  CONNECTING', ' PLEASE WAIT'] : ['  WAITING FOR', '  SENSOR DATA'];
      return { lcd, level: flowing ? level : null, flowing };
    }
    const rpmFactor = () => {
      const r = store.latest;
      return r && (store.link === 'live' || store.link === 'demo') && r.rpm !== null ? clamp(r.rpm / EG.config.motor.ratedRpm, 0, 1.6) : null;
    };

    /* ---------- tour HUD ---------- */
    function tourHud(S) {
      const sec = st.sec, pct = st.t / T.DUR * 100;
      setTxt($('mm'), sec.m); setTxt($('ms'), sec.s); setTxt($('msg'), sec.log); setTxt($('iso'), 'ISOLATE · ' + sec.iso);
      $('fill').style.width = pct + '%'; $('knob').style.left = pct + '%';
      const tc = `00:${String(Math.floor(st.t)).padStart(2, '0')} / 00:${T.DUR}`;
      setTxt($('tc'), tc); rail.setAttribute('aria-valuenow', Math.floor(st.t)); rail.setAttribute('aria-valuetext', `${sec.m}, ${tc}`);
      ASSEMBLY.forEach((a, i) => {
        const amount = a[2](S), apart = amount > .08, exploded = S.expl > .08;
        setTxt(rows[i].tag, exploded ? 'EXPLODED' : apart ? a[3] : 'SEATED');
        rows[i].tag.className = 'ctag' + (apart ? ' hot' : ' idle');
        rows[i].d.classList.toggle('on', sec.b === a[4]);
      });
      for (const k in asmEls) asmEls[k].classList.toggle('on', sec.b === k);
      for (const k in disEls) { const on = flag(k); disEls[k].classList.toggle('on', on); disEls[k].setAttribute('aria-pressed', on); }
    }

    /* ---------- frame ---------- */
    function frame(dt) {
      let pose, cam, labels, air;
      const k = reduced ? 1 : 1 - Math.exp(-dt * 7);
      if (home === 'hero') {
        if (st.playing && !st.scrub) st.t = (st.t + dt) % T.DUR;
        const sec = T.secAt(st.t);
        if (sec !== st.sec) { st.sec = sec; if (st.manSec && st.manSec !== sec) { st.manual = {}; st.manSec = null; } }
        pose = T.pose(st.t);
        /* manual EXPLODED eases over the timeline instead of jumping */
        const want = 'EXPLODED' in st.manual;
        st.ovW += ((want ? 1 : 0) - st.ovW) * k; if (want) st.ovV += ((st.manual.EXPLODED ? 1 : 0) - st.ovV) * k; else if (st.ovW < .01) st.ovV = pose.expl;
        const w = st.ovW, o = st.orbit.hero;
        if (w > .001) {
          for (const p of T.PARTS) if (p !== 'expl') pose[p] *= 1 - w * st.ovV;
          pose.expl = mix(pose.expl, st.ovV, w);
          const e = w * st.ovV;
          pose.dist = mix(pose.dist, 18.5, e); pose.tx = mix(pose.tx, 0, e); pose.ty = mix(pose.ty, .45, e);
        }
        if (st.manual.TURNTABLE) st.turn += dt * .5;
        const turn = 'TURNTABLE' in st.manual ? st.turn : pose.turn;
        cam = { az: pose.az + turn + o.yaw, el: clamp(pose.el + o.pitch, -.08, 1.2), dist: clamp(pose.dist * o.zoom, 6, 27), tx: pose.tx, ty: pose.ty, tz: 0 };
        air = flag('AIRFLOW') ? ('AIRFLOW' in st.manual ? 1 : pose.air) : 0;
        labels = flag('LABELS') ? (st.ovW * st.ovV > .5 ? 'all' : sec.lab || (st.manual.LABELS ? 'hero' : null)) : null;
        tourHud(pose);
        if (st.avoidFor !== sec) { st.avoidFor = sec; keepOut(); }
      } else {
        const x = st.explore, o = st.orbit.explore;
        x.value += (x.target - x.value) * k; if (Math.abs(x.target - x.value) < .001) x.value = x.target;
        pose = {}; for (const p of T.PARTS) pose[p] = 0;
        pose.expl = x.value; pose.spin = x.spin ? (1 - x.value * .75) : 0;
        if (x.rotate) x.turn += dt * .35;
        const pv = PART_VIEW[x.part] || { az: .45, el: .28 };
        let goal = { az: pv.az, el: pv.el, dist: mix(12.2, 19.5, x.value), tx: .55, ty: mix(-.4, .45, x.value), tz: 0 };
        if (x.part && viewer) { const b = viewer.bounds(x.part); if (b) goal = Object.assign(goal, { dist: clamp(b.size * 1.5 + 3, 7, 21), tx: b.x, ty: b.y, tz: b.z }); }
        if (!st.cam) st.cam = Object.assign({}, goal);
        for (const key in goal) st.cam[key] += (goal[key] - st.cam[key]) * k;
        cam = { az: st.cam.az + o.yaw + x.turn, el: clamp(st.cam.el + o.pitch, -.08, 1.2), dist: clamp(st.cam.dist * o.zoom, 5, 27), tx: st.cam.tx, ty: st.cam.ty, tz: st.cam.tz };
        air = x.air && !x.part && x.value < .08 ? 1 : 0;
        labels = !x.labels ? null : x.part ? pv.labels : x.value > .35 ? 'all' : 'hero';
      }
      const spinning = home === 'hero' ? (!reduced || st.playing) : st.explore.spin;
      const factor = rpmFactor();
      if (!reduced || spinning) st.motion += dt;
      if (spinning) st.angle = (st.angle + dt * 6.5 * pose.spin * (factor === null ? 1 : factor)) % (Math.PI * 200);
      setTxt($('spinNote'), !spinning ? 'SHAFT ANIMATION PAUSED' : factor === null ? 'SHAFT ANIMATION · ILLUSTRATIVE, NOT SENSOR DRIVEN'
        : `SHAFT ANIMATION · FOLLOWS ${store.isDemo() ? 'DEMO' : 'LIVE'} RPM (SLOWED FOR VIEWING)`);
      if (viewer) viewer.render({ pose, angle: st.angle, cam, air, time: st.motion, motionTime: st.motion, device: device() });
      drawLabels(labels);
    }

    let last = performance.now(), slow = [], settle = 0;
    function loop(now) {
      requestAnimationFrame(loop);
      const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
      if (document.hidden || !visible[home]) return;
      /* with reduced motion and nothing playing, draw only when something changes */
      if (reduced && !st.playing && !(home === 'explore' && st.explore.spin) && !st.manual.TURNTABLE) {
        if (!dirty && settle <= 0) return;
        if (dirty) settle = 3;
        settle--;
      }
      dirty = false;
      frame(dt);
      if (viewer && raw < .5) {
        slow.push(raw);
        if (slow.length >= 90) {
          const avg = slow.reduce((a, b) => a + b, 0) / slow.length; slow = [];
          if (avg > .03) { if (st.ratio > .8) { st.ratio = Math.max(.75, st.ratio - .25); measure(); } else viewer.lowerQuality(); }
        }
      }
    }

    /* ---------- three.js ---------- */
    async function load3d() {
      const status = $('loading');
      try {
        const timeout = new Promise((_, no) => setTimeout(() => no(new Error('Timed out loading three.js')), 20000));
        const [THREE, env, utils] = await Promise.race([Promise.all([
          import('three'), import('three/addons/environments/RoomEnvironment.js'), import('three/addons/utils/BufferGeometryUtils.js')]), timeout]);
        viewer = EG.scene.createViewer(THREE, { RoomEnvironment: env.RoomEnvironment, mergeGeometries: utils.mergeGeometries }, canvas, { lowPower });
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload the page.'); });
        viewer.setHighlight(st.explore.part);
        status.hidden = true; measure();
      } catch (err) {
        console.error(err);
        fail('3D view unavailable. It needs WebGL and an internet connection to load Three.js from cdn.jsdelivr.net. The dashboard below still works.');
      }
    }
    function fail(msg) { viewer = null; const s = $('loading'); s.hidden = false; s.classList.add('error'); s.textContent = msg; }

    const api = {
      onChange() {},
      explore: st.explore,
      get reduced() { return reduced; },
      select(part) {
        const x = st.explore;
        x.part = part || null; st.orbit.explore = { yaw: 0, pitch: 0, zoom: 1 }; x.turn = 0;
        /* open the machine far enough to see an internal part */
        if (part && part !== 'sensors' && x.target < .35) x.target = .75;
        if (part === 'sensors') x.target = 0;
        if (viewer) viewer.setHighlight(x.part);
        dirty = true; api.onChange();
      },
      set(key, value) { st.explore[key] = value; dirty = true; api.onChange(); },
      invalidate() { dirty = true; },
      start() { measure(); requestAnimationFrame(loop); load3d(); }
    };
    return api;
  };
})(window.EG);
