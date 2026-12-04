/* Dashboard rendering. All backend-supplied strings are written with textContent. */
(function (EG) {
  'use strict';
  const $ = id => document.getElementById(id);
  const setTxt = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const METRICS = EG.METRICS;
  const WARN = '#f59e0b', CRIT = '#ef4444';
  const clock = t => new Date(t).toLocaleTimeString([], { hour12: false });
  const fmt = (v, d) => v === null || v === undefined ? '--' : v.toFixed(d);

  const COMPONENTS = {
    casing:   ['Casing and end shields', 'The finned steel frame carries the magnetic circuit, holds the bearings in the end shields and sheds heat.', 'Temperature (LM35) on the frame; loose feet or bolts raise vibration (ADXL345, SW-420).'],
    stator:   ['Stator', 'Four field poles and their copper coils create the stationary magnetic field the armature turns in.', 'Winding faults can show as unusual current (ACS712) and heating (LM35).'],
    rotor:    ['Rotor and commutator', 'The slotted armature carries the current-bearing windings. The commutator and brushes switch that current as it turns.', 'Overload raises current (ACS712). Imbalance raises vibration (ADXL345).'],
    shaft:    ['Shaft', 'Transmits torque from the armature to the coupling and the driven load.', 'Speed from the Hall sensor (A3144) and a magnet; misalignment raises vibration.'],
    bearings: ['Bearings', 'A ball bearing at each end supports the shaft: outer race, balls with cage, and inner race.', 'Wear commonly shows as rising vibration (ADXL345) and local heating (LM35).'],
    fan:      ['Cooling fan and cowl', 'A shaft-driven fan at the non-drive end blows air along the frame fins.', 'A blocked or damaged fan tends to raise temperature (LM35).'],
    sensors:  ['Monitoring node', 'ESP32 DevKit V1 with ADXL345, SW-420, LM35, ACS712 20 A and A3144 sensors, a 16×2 I2C LCD, buzzer and LEDs.', 'Placement in this model is illustrative. Follow your own mounting and wiring.']
  };
  const NODE = [['ESP32', 'DevKit V1', null], ['ADXL345', 'Accelerometer', 'vibration_rms_g'], ['SW-420', 'Vibration switch', 'sw420_triggered'], ['LM35', 'Temperature', 'temperature_c'], ['ACS712', '20 A current', 'current_a'], ['A3144', 'Hall speed', 'rpm']];

  EG.createUI = function (store, engine, stage) {
    const T = () => EG.config.thresholds;
    const startedAt = Date.now();
    let span = 120000, tableOn = false;
    const hover = {};

    /* ---------- state helpers ---------- */
    const flowing = () => (store.link === 'live' || store.link === 'demo') && !!store.latest;
    const demoNow = () => store.mode === 'demo' || !!(store.latest && store.latest.demo);
    const linkInfo = () => {
      if (store.link === 'offline') return { text: 'OFFLINE', cls: 'off' };
      if (store.link === 'waiting') return { text: 'WAITING FOR SENSOR DATA', cls: 'wait' };
      if (store.link === 'connecting') return { text: 'CONNECTING', cls: 'wait' };
      return demoNow() ? { text: 'DEMO DATA', cls: 'demo' } : { text: 'LIVE DATA', cls: 'live' };
    };
    const missing = () => store.link === 'offline' ? 'OFFLINE' : 'WAITING FOR SENSOR DATA';
    const value = key => flowing() ? store.latest[key] : null;
    /* status of one metric from the rule engine */
    const metricState = key => {
      if (value(key) === null || value(key) === undefined) return { text: missing(), cls: 'none', level: null };
      const level = engine.metricLevel(key) || 0;
      const now = Math.max(0, ...engine.rules.filter(r => r.metric === key).map(r => r.eval(store.latest) || 0));
      if (now > level) return { text: 'OVER LIMIT · CONFIRMING', cls: 'warn', level };
      return level === 2 ? { text: 'CRITICAL', cls: 'crit', level } : level === 1 ? { text: 'WARNING', cls: 'warn', level } : { text: 'WITHIN LIMITS', cls: 'ok', level };
    };
    const thresholds = key => {
      const t = T()[key];
      if (key === 'rpm') return [{ v: t.lowWarn, color: WARN, label: 'LOW ' + t.lowWarn }, { v: t.highWarn, color: WARN, label: 'HIGH ' + t.highWarn }];
      return [{ v: t.warn, color: WARN, label: 'WARN ' + t.warn }, { v: t.crit, color: CRIT, label: 'CRIT ' + t.crit }];
    };
    const limitText = m => m.key === 'rpm' ? `Range ${T().rpm.lowWarn}–${T().rpm.highWarn} RPM` : `Warn ${T()[m.key].warn} · Critical ${T()[m.key].crit} ${m.unit}`;
    const chartTo = () => flowing() ? store.latest.time : Date.now();
    const draw = (canvas, m, extra) => EG.charts.line(canvas, Object.assign({
      data: store.history, key: m.key, to: chartTo(), span, min: m.min, max: m.max, color: m.color, thresholds: thresholds(m.key), empty: missing(), hoverX: null
    }, extra));

    /* ---------- static construction ---------- */
    for (let i = 0; i < 50; i++) $('loadbar').append(el('i'));
    for (let i = 0; i < 10; i++) $('tempbar').append(el('i'));
    $('plus').textContent = '';
    for (let i = 0; i < 28; i++) $('plus').append(el('span', '', '+'));
    const axisRows = ['X', 'Y', 'Z', 'RMS'].map(n => {
      const d = el('div', 'armrow'); d.innerHTML = `<span>${n}</span><u><i></i></u><s>--</s>`; $('axes').append(d);
      return { i: d.querySelector('i'), s: d.querySelector('s') };
    });

    const nodeRows = NODE.map(([n, role]) => {
      const d = el('li'); d.append(el('b', '', n), el('span', '', role), el('em', 'chip none', '--')); $('nodeList').append(d);
      return d.querySelector('em');
    });

    const tiles = METRICS.map(m => {
      const a = el('article', 'panel tile');
      a.innerHTML = `<header><h3>${m.name}</h3><em class="chip src"></em></header>
        <p class="reading"><span class="v">--</span><small>${m.unit}</small></p>
        <p class="state chip none"></p>
        <canvas class="spark" role="img" aria-label="${m.name} over the last 2 minutes"></canvas>
        <dl><div><dt>Sensor</dt><dd>${m.sensor}</dd></div><div><dt>Rule limits</dt><dd>${limitText(m)}</dd></div><div class="x"><dt></dt><dd></dd></div></dl>`;
      $('tiles').append(a);
      const q = s => a.querySelector(s);
      return { m, a, v: q('.v'), src: q('.src'), state: q('.state'), canvas: q('canvas'), xt: q('.x dt'), xv: q('.x dd') };
    });

    const ruleRows = engine.rules.map(r => {
      const li = el('li');
      const main = el('div'); main.append(el('b', '', r.name), el('span', '', `${r.sensor} · ${r.cond()}`));
      const chip = el('em', 'chip none', 'UNKNOWN'); li.append(main, chip); $('ruleList').append(li);
      return { r, chip };
    });

    const charts = METRICS.map(m => {
      const f = el('figure', 'panel chart');
      const cap = el('figcaption'); cap.append(el('h3', '', `${m.name} (${m.unit})`), el('span', '', m.sensor));
      const wrap = el('div', 'plot'), canvas = el('canvas'), tip = el('div', 'tip'); tip.hidden = true;
      canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${m.name} trend. Use the table view for values.`);
      wrap.append(canvas, tip); f.append(cap, wrap); $('charts').append(f);
      const c = { m, canvas, tip };
      const move = e => { hover[m.key] = e.clientX - canvas.getBoundingClientRect().left; drawChart(c); };
      canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', move);
      canvas.addEventListener('pointerleave', () => { delete hover[m.key]; drawChart(c); });
      return c;
    });
    function drawChart(c) {
      const hit = draw(c.canvas, c.m, { axes: true, hoverX: hover[c.m.key] === undefined ? null : hover[c.m.key] });
      c.tip.hidden = !hit;
      if (hit) {
        c.tip.textContent = `${fmt(hit.v, c.m.digits)} ${c.m.unit} · ${clock(hit.t)}${hit.demo ? ' · DEMO' : ''}`;
        c.tip.style.left = Math.max(0, Math.min(hit.width - c.tip.offsetWidth, hit.x + 8)) + 'px';
        c.tip.style.top = Math.max(0, hit.y - 34) + 'px';
      }
    }

    /* component explorer */
    const compButtons = {};
    const addComp = (key, label) => {
      const b = el('button', '', label); b.type = 'button'; b.onclick = () => stage.select(key === 'all' ? null : key);
      $('compButtons').append(b); compButtons[key] = b;
    };
    addComp('all', 'All parts');
    for (const [k, label] of [['casing', 'Casing'], ['rotor', 'Rotor'], ['stator', 'Stator'], ['shaft', 'Shaft'], ['bearings', 'Bearings'], ['fan', 'Cooling fan'], ['sensors', 'Sensors']]) addComp(k, label);
    $('explode').addEventListener('input', e => stage.set('target', e.target.value / 100));
    $('explodeBtn').onclick = () => stage.set('target', stage.explore.target > .5 ? 0 : 1);
    for (const [id, key] of [['xLabels', 'labels'], ['xRotate', 'rotate'], ['xSpin', 'spin'], ['xAir', 'air']]) $(id).onclick = () => stage.set(key, !stage.explore[key]);
    function renderExplorer() {
      const x = stage.explore;
      for (const k in compButtons) { const on = (x.part || 'all') === k; compButtons[k].classList.toggle('on', on); compButtons[k].setAttribute('aria-pressed', on); }
      $('explode').value = Math.round(x.target * 100); setTxt($('explodeOut'), Math.round(x.target * 100) + '%');
      setTxt($('explodeBtn'), x.target > .5 ? 'Assemble' : 'Explode');
      for (const [id, key] of [['xLabels', 'labels'], ['xRotate', 'rotate'], ['xSpin', 'spin'], ['xAir', 'air']]) { $(id).classList.toggle('on', x[key]); $(id).setAttribute('aria-pressed', x[key]); }
      const c = COMPONENTS[x.part] || ['Industrial DC motor', 'Drag to orbit. Select a component here or click it in the model. Use the slider to separate the assembly.', 'This is a procedural illustration, not a scan or CAD model of your motor.'];
      setTxt($('compName'), c[0]); setTxt($('compText'), c[1]); setTxt($('compWatch'), c[2]);
    }
    stage.onChange = renderExplorer;

    /* data source controls */
    const urlInput = $('apiUrl'), scenario = $('scenario');
    for (const k in EG.data.SCENARIOS) { const o = el('option', '', EG.data.SCENARIOS[k].name); o.value = k; scenario.append(o); }
    scenario.onchange = () => store.setScenario(scenario.value);
    const remember = (k, v) => { try { localStorage.setItem('edgeguard.' + k, v); } catch (e) { /* storage unavailable */ } };
    const recall = k => { try { return localStorage.getItem('edgeguard.' + k); } catch (e) { return null; } };
    urlInput.value = EG.config.backend.apiBaseUrl || recall('api') || '';
    $('modeDemo').onclick = () => { remember('mode', 'demo'); store.startDemo(); };
    $('modeLive').onclick = () => { remember('mode', 'live'); store.startLive(urlInput.value.trim()); };
    $('sourceForm').addEventListener('submit', e => { e.preventDefault(); const u = urlInput.value.trim(); remember('api', u); remember('mode', 'live'); store.startLive(u); });

    /* analytics controls */
    document.querySelectorAll('[data-span]').forEach(b => b.onclick = () => { span = +b.dataset.span * 1000; renderAnalytics(); });
    $('tableBtn').onclick = () => { tableOn = !tableOn; renderAnalytics(); };
    $('csvBtn').onclick = () => {
      const head = ['time_iso', 'source', ...METRICS.map(m => m.key)];
      const rows = store.history.filter(r => !r.gap).map(r => [new Date(r.time).toISOString(), r.demo ? 'DEMO_DATA' : 'live', ...METRICS.map(m => r[m.key] === null ? '' : +r[m.key].toFixed(4))]);
      const blob = new Blob([[head, ...rows].map(r => r.join(',')).join('\n')], { type: 'text/csv' });
      const a = el('a'); a.href = URL.createObjectURL(blob); a.download = `edgeguard-${store.isDemo() ? 'DEMO-' : ''}${EG.config.deviceId}.csv`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };

    /* ---------- hero ---------- */
    function renderHero() {
      const info = linkInfo(), cur = value('current_a'), temp = value('temperature_c'), vib = value('vibration_rms_g'), rpm = value('rpm');
      const load = cur === null || cur === undefined ? null : Math.abs(cur) / EG.config.motor.ratedCurrentA * 100;
      setTxt($('loadv'), load === null ? '--' : Math.round(load) + '%');
      setTxt($('loadSrc'), load === null ? missing() : (demoNow() ? 'DEMO · ' : '') + 'EST. FROM CURRENT');
      [...$('loadbar').children].forEach((b, i) => { const at = i / 50 * 150; b.style.background = load !== null && at < load ? (at >= 130 ? CRIT : at >= 100 ? WARN : at >= 60 ? '#06b6d4' : '#2563eb') : ''; });

      setTxt($('hCur'), fmt(cur, 2)); setTxt($('hLoad'), load === null ? '--' : Math.round(load) + '%');
      const cm = METRICS[1];
      EG.charts.line($('hChart'), { data: store.history, key: cm.key, to: chartTo(), span: 60000, min: 0, max: 10, color: cm.color, smooth: true, empty: missing(), thresholds: thresholds(cm.key) });

      setTxt($('hTemp'), fmt(temp, 1));
      [...$('tempbar').children].forEach((b, i) => { const at = i / 10 * 90; b.style.background = temp !== null && temp !== undefined && at < temp ? (at >= T().temperature_c.crit - 9 ? CRIT : at >= T().temperature_c.warn - 9 ? WARN : '#06b6d4') : ''; });
      setTxt($('hTempLim'), `${T().temperature_c.warn} / ${T().temperature_c.crit} °C`);

      const axes = flowing() ? store.latest.vibration_axes_g : null;
      [axes && axes.x, axes && axes.y, axes && axes.z, vib].forEach((v, i) => {
        const ok = typeof v === 'number'; setTxt(axisRows[i].s, ok ? v.toFixed(2) + ' g' : '--');
        axisRows[i].i.style.width = ok ? Math.min(100, v / T().vibration_rms_g.crit * 100) + '%' : '0';
      });
      const sw = value('sw420_triggered');
      setTxt($('hSw'), sw === null || sw === undefined ? '--' : sw ? 'TRIGGERED' : 'QUIET');

      setTxt($('hRpm'), fmt(rpm, 0)); setTxt($('hHz'), rpm === null || rpm === undefined ? '--' : (rpm / 60).toFixed(1) + ' HZ');
      const frac = rpm === null || rpm === undefined ? 0 : Math.min(1, rpm / METRICS[3].max);
      $('needle').setAttribute('transform', `rotate(${-120 + frac * 240})`); $('needle').style.opacity = rpm === null || rpm === undefined ? .15 : 1;
      $('dialArc').style.strokeDashoffset = 100 - frac * 100;

      for (const [id, key] of [['sCur', 'current_a'], ['sTemp', 'temperature_c'], ['sVib', 'vibration_rms_g'], ['sRpm', 'rpm']]) {
        const s = metricState(key), t = $(id);
        setTxt(t, { none: store.link === 'offline' ? 'OFFLINE' : 'WAITING', ok: 'OK', warn: s.text === 'WARNING' ? 'WARN' : 'CHECK', crit: 'CRIT' }[s.cls]);
        t.className = 'chip ' + s.cls;
      }
      const dot = $('stDot'); dot.className = 'dot ' + info.cls;
      setTxt($('stText'), info.cls === 'wait' && store.link === 'waiting' ? 'WAITING' : info.text.replace(' DATA', ''));
    }

    /* ---------- sections ---------- */
    function renderGlobal() {
      const info = linkInfo();
      document.body.dataset.link = info.cls;
      /* the narrow rotation card header uses a short form of the waiting state */
      document.querySelectorAll('[data-source]').forEach(e => { setTxt(e, info.cls === 'wait' && e.closest('.c-rpm') ? 'WAITING' : info.text); e.className = 'chip src ' + info.cls; });
      setTxt($('bannerText'), {
        demo: 'Values shown are generated sample data, not readings from hardware.',
        live: `Receiving readings from ${store.apiBaseUrl}`,
        wait: store.error || 'The backend is reachable, but there is no current reading.',
        off: store.error || 'No connection to the backend.'
      }[info.cls]);
    }

    function renderOverview() {
      const level = flowing() ? engine.overall() : null, active = engine.active();
      const box = $('machineState');
      const text = level === null ? (store.link === 'offline' ? 'OFFLINE' : flowing() ? 'NOT EVALUATED' : 'WAITING FOR SENSOR DATA') : ['WITHIN RULE LIMITS', 'WARNING', 'CRITICAL'][level];
      setTxt(box, text); box.className = 'state-big ' + (level === null ? 'none' : ['ok', 'warn', 'crit'][level]);
      setTxt($('machineNote'), level === null ? 'Machine condition is unknown without current sensor data.'
        : (demoNow() ? 'Based on DEMO DATA. ' : '') + (active.length ? active.map(a => a.rule.name).join(' · ') : 'No rule is active. This does not prove the motor is healthy.'));
      setTxt($('ovAlerts'), level === null ? '--' : String(active.length));
      setTxt($('ovLast'), store.lastSeen ? clock(store.lastSeen) + (demoNow() ? ' (demo)' : '') : 'No reading yet');
      setTxt($('ovMode'), store.mode === 'demo' ? 'Demo generator' : 'FastAPI backend');
      METRICS.forEach(m => {
        const s = metricState(m.key);
        setTxt($('sum_' + m.key), flowing() ? fmt(store.latest[m.key], m.digits) : '--');
        const c = $('sumState_' + m.key); setTxt(c, s.text); c.className = 'chip ' + s.cls;
      });
      NODE.forEach(([, , key], i) => {
        const have = flowing() && (key === null || (store.latest[key] !== null && store.latest[key] !== undefined));
        const chip = nodeRows[i];
        setTxt(chip, have ? (demoNow() ? 'DEMO DATA' : 'REPORTING') : store.link === 'offline' ? 'OFFLINE' : 'NO DATA');
        chip.className = 'chip ' + (have ? (demoNow() ? 'demo' : 'live') : 'none');
      });
    }

    function renderLive() {
      tiles.forEach(t => {
        const v = value(t.m.key), s = metricState(t.m.key);
        setTxt(t.v, fmt(v, t.m.digits)); setTxt(t.state, s.text); t.state.className = 'state chip ' + s.cls; t.a.dataset.level = s.cls;
        draw(t.canvas, t.m, { span: 120000, thresholds: [] });
        let label = 'Source', val = demoNow() ? 'Demo generator' : 'Backend';
        if (t.m.key === 'vibration_rms_g') { const sw = value('sw420_triggered'); label = 'SW-420'; val = sw === null || sw === undefined ? '--' : sw ? 'Triggered' : 'Quiet'; }
        if (t.m.key === 'rpm') { label = 'Shaft frequency'; val = v === null || v === undefined ? '--' : (v / 60).toFixed(1) + ' Hz'; }
        if (t.m.key === 'current_a') { label = 'Load estimate'; val = v === null || v === undefined ? '--' : Math.round(Math.abs(v) / EG.config.motor.ratedCurrentA * 100) + `% of ${EG.config.motor.ratedCurrentA} A`; }
        setTxt(t.xt, label); setTxt(t.xv, val);
      });
      const demo = store.mode === 'demo';
      $('modeDemo').classList.toggle('on', demo); $('modeLive').classList.toggle('on', !demo);
      $('modeDemo').setAttribute('aria-pressed', demo); $('modeLive').setAttribute('aria-pressed', !demo);
      $('scenarioWrap').hidden = !demo; $('sourceForm').hidden = demo;
    }

    let logKey = '';
    function renderFaults() {
      const active = engine.active(), box = $('activeAlerts');
      const key = JSON.stringify([active.map(a => [a.rule.id, a.level, a.value]), engine.overall(), store.link, demoNow()]);
      if (box.dataset.key !== key) {
        box.dataset.key = key; box.textContent = '';
        if (!active.length) {
          const unknown = engine.overall() === null || !flowing();
          const d = el('div', 'alert ' + (unknown ? 'none' : 'ok'));
          d.append(el('b', '', unknown ? `Rules not evaluating — ${missing()}` : 'No rule alerts active'), el('p', '', unknown ? 'No alert state can be given without current data.' : 'All evaluated values are inside the configured limits.' + (demoNow() ? ' (DEMO DATA)' : '')));
          box.append(d);
        }
        for (const a of active) {
          const d = el('div', 'alert ' + (a.level === 2 ? 'crit' : 'warn'));
          const h = el('div', 'ah'); h.append(el('em', 'chip ' + (a.level === 2 ? 'crit' : 'warn'), a.level === 2 ? '▲ CRITICAL' : '! WARNING'), el('em', 'chip rule', 'RULE-BASED'));
          if (demoNow()) h.append(el('em', 'chip demo', 'DEMO DATA'));
          d.append(h, el('b', '', `${a.rule.name} — ${a.value}`), el('p', '', `Condition: ${a.rule.cond()}`), el('p', '', `Suggested check: ${a.rule.check}`));
          box.append(d);
        }
      }
      ruleRows.forEach(({ r, chip }) => {
        const l = engine.state(r.id).level;
        setTxt(chip, l === null ? 'UNKNOWN' : ['OK', 'WARNING', 'CRITICAL'][l]); chip.className = 'chip ' + (l === null ? 'none' : ['ok', 'warn', 'crit'][l]);
      });
      const head = engine.log[0], lk = engine.log.length + ':' + (head ? head.time + head.rule.id + head.level : '');
      if (lk !== logKey) {
        logKey = lk; const body = $('alertLog'); body.textContent = '';
        if (!engine.log.length) { const tr = el('tr'), td = el('td', 'empty', 'No alert events in this session.'); td.colSpan = 4; tr.append(td); body.append(tr); }
        for (const e of engine.log.slice(0, 12)) {
          const tr = el('tr');
          const lv = e.level === -1 ? 'UNKNOWN' : ['CLEARED', 'WARNING', 'CRITICAL'][e.level];
          tr.append(el('td', '', clock(e.time) + (e.demo ? ' · DEMO' : '')), el('td', '', e.rule.name), el('td', '', lv), el('td', '', e.text));
          body.append(tr);
        }
      }
      renderModel();
    }

    function renderModel() {
      const r = store.latest, p = store.link === 'live' && r && !r.demo ? r.prediction : null;
      setTxt($('modelState'), p ? 'REPORTED BY BACKEND' : store.mode === 'demo' ? 'NOT CONNECTED' : store.link === 'offline' ? 'OFFLINE' : store.link === 'live' ? 'NO PREDICTION RECEIVED' : 'WAITING FOR DATA');
      $('modelState').className = 'chip ' + (p ? 'live' : 'none');
      setTxt($('mLabel'), p ? p.label : 'No model prediction available');
      setTxt($('mNote'), p ? 'Output of the connected backend’s model. This dashboard does not verify it.'
        : store.mode === 'demo' ? 'Predictions are never simulated, including in demo mode.'
          : r && r.demo ? 'The reading is flagged as demo data, so any prediction in it is ignored.' : 'A prediction appears here only when the backend sends one with a model name.');
      setTxt($('mModel'), p ? p.model_name + (p.model_version ? ' ' + p.model_version : '') : '--');
      setTxt($('mConf'), p && p.confidence !== null ? Math.round(p.confidence * 100) + '% (as reported)' : '--');
      setTxt($('mTime'), p && p.generated_at ? clock(p.generated_at) : '--');
    }

    function renderAnalytics() {
      document.querySelectorAll('[data-span]').forEach(b => { const on = +b.dataset.span * 1000 === span; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      charts.forEach(drawChart);
      const to = chartTo(), inWin = store.history.filter(r => r.time >= to - span && r.time <= to + 1000);
      const body = $('perfBody'); body.textContent = '';
      for (const m of METRICS) {
        const vals = inWin.filter(r => !r.gap && r[m.key] !== null && r[m.key] !== undefined);
        const nums = vals.map(r => r[m.key]);
        const inside = vals.filter(r => engine.rules.filter(x => x.metric === m.key).every(x => !x.eval(r))).length;
        const tr = el('tr');
        const cells = [`${m.name} (${m.unit})`,
          nums.length ? fmt(Math.min(...nums), m.digits) : '--',
          nums.length ? fmt(nums.reduce((a, b) => a + b, 0) / nums.length, m.digits) : '--',
          nums.length ? fmt(Math.max(...nums), m.digits) : '--',
          nums.length ? Math.round(inside / nums.length * 100) + '%' : '--',
          String(nums.length)];
        cells.forEach(c => tr.append(el('td', '', c))); body.append(tr);
      }
      const real = inWin.filter(r => !r.gap);
      setTxt($('perfNote'), real.length ? `${real.length} samples in the selected window${real.some(r => r.demo) ? ' · DEMO DATA' : ''}.` : missing());
      $('tableWrap').hidden = !tableOn; setTxt($('tableBtn'), tableOn ? 'Hide table' : 'Show table');
      if (tableOn) {
        const tb = $('sampleBody'); tb.textContent = '';
        for (const r of real.slice(-20).reverse()) {
          const tr = el('tr'); tr.append(el('td', '', clock(r.time)), el('td', '', r.demo ? 'DEMO' : 'Live'));
          METRICS.forEach(m => tr.append(el('td', '', fmt(r[m.key], m.digits)))); tb.append(tr);
        }
      }
    }

    /* only redraw sections that are on screen */
    const sections = { hero: renderHero, overview: renderOverview, live: renderLive, faults: renderFaults, analytics: renderAnalytics };
    const onScreen = new Set(['hero']);
    const io = new IntersectionObserver(list => list.forEach(e => {
      const id = e.target.id;
      if (e.isIntersecting) { onScreen.add(id); sections[id](); } else onScreen.delete(id);
    }), { rootMargin: '100px' });
    for (const id in sections) io.observe($(id));

    /* highlight the current section in the navigation */
    const links = [...document.querySelectorAll('.nav a[href^="#"]')];
    const spy = new IntersectionObserver(list => list.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.hash === '#' + e.target.id));
    }), { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main > section[id]').forEach(s => spy.observe(s));

    setInterval(() => {
      const s = Math.floor((Date.now() - startedAt) / 1000), p = n => String(n).padStart(2, '0');
      setTxt($('rt'), `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`);
    }, 1000);
    let rs; window.addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => api.render(), 150); });

    const api = {
      render() { renderGlobal(); onScreen.forEach(id => sections[id]()); },
      initialMode() {
        const url = urlInput.value.trim();
        if (EG.config.backend.apiBaseUrl || (recall('mode') === 'live' && url)) store.startLive(url); else store.startDemo();
      },
      renderExplorer
    };
    renderExplorer();
    return api;
  };
})(window.EG);
