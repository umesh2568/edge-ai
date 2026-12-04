/* Data layer: one store, two sources.
 *   demo — generated sample values, ALWAYS flagged demo
 *   live — polls a FastAPI backend; never falls back to demo data
 * Link states: 'demo' | 'connecting' | 'live' | 'waiting' | 'offline' */
(function (EG) {
  'use strict';

  const LIMITS = {
    temperature_c:   [-55, 150],
    current_a:       [-20, 20],
    vibration_rms_g: [0, 16],
    rpm:             [0, 20000]
  };

  const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi) ? v : null;

  /* Turn an untrusted backend object into a safe reading, or null. */
  function normalise(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const time = Date.parse(raw.timestamp);
    if (!Number.isFinite(time)) return null;
    const r = {
      device_id: typeof raw.device_id === 'string' ? raw.device_id : null,
      time,
      demo: raw.demo === true || /^(demo|sim|simulated|mock|test)$/i.test(String(raw.source || '')),
      vibration_axes_g: null,
      sw420_triggered: typeof raw.sw420_triggered === 'boolean' ? raw.sw420_triggered : null,
      prediction: normalisePrediction(raw.prediction)
    };
    for (const k in LIMITS) r[k] = num(raw[k], LIMITS[k][0], LIMITS[k][1]);
    const a = raw.vibration_axes_g;
    if (a && typeof a === 'object') {
      const ax = { x: num(a.x, 0, 16), y: num(a.y, 0, 16), z: num(a.z, 0, 16) };
      if (ax.x !== null || ax.y !== null || ax.z !== null) r.vibration_axes_g = ax;
    }
    return r;
  }

  /* Only these fields are ever displayed. Lifetime estimates are ignored on purpose. */
  function normalisePrediction(p) {
    if (!p || typeof p !== 'object') return null;
    const text = (v, n) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null;
    const label = text(p.label, 60), model = text(p.model_name, 60);
    if (!label || !model) return null;          // a prediction must say which model made it
    return {
      label, model_name: model,
      model_version: text(p.model_version, 24),
      confidence: num(p.confidence, 0, 1),
      generated_at: Number.isFinite(Date.parse(p.generated_at)) ? Date.parse(p.generated_at) : null
    };
  }

  /* ---------- demo source ---------- */
  const SCENARIOS = {
    normal:      { name: 'Normal running',   temperature_c: 44, current_a: 3.9, vibration_rms_g: 0.17, rpm: 1480 },
    overheat:    { name: 'High temperature', temperature_c: 79, current_a: 5.1, vibration_rms_g: 0.21, rpm: 1440 },
    overcurrent: { name: 'Over-current',     temperature_c: 57, current_a: 9.3, vibration_rms_g: 0.29, rpm: 1310 },
    vibration:   { name: 'High vibration',   temperature_c: 48, current_a: 4.4, vibration_rms_g: 1.18, rpm: 1455 },
    stall:       { name: 'Stalled shaft',    temperature_c: 58, current_a: 9.8, vibration_rms_g: 0.05, rpm: 0 }
  };

  function makeDemo() {
    const state = Object.assign({}, SCENARIOS.normal);
    let n = 0;
    const wob = (i, a, b) => Math.sin(i * a) * 0.6 + Math.sin(i * b + 1.7) * 0.4;
    return function next(scenario, time) {
      const goal = SCENARIOS[scenario] || SCENARIOS.normal;
      state.temperature_c   += (goal.temperature_c - state.temperature_c) * 0.14;
      state.current_a       += (goal.current_a - state.current_a) * 0.5;
      state.vibration_rms_g += (goal.vibration_rms_g - state.vibration_rms_g) * 0.45;
      state.rpm             += (goal.rpm - state.rpm) * 0.5;
      n++;
      const vib = Math.max(0, state.vibration_rms_g * (1 + 0.1 * wob(n, 0.83, 2.1)));
      const rpm = goal.rpm === 0 && state.rpm < 60 ? 0 : Math.max(0, state.rpm + 9 * wob(n, 0.47, 1.31));
      return {
        device_id: EG.config.deviceId, time, demo: true, prediction: null,
        temperature_c: state.temperature_c + 0.35 * wob(n, 0.11, 0.37),
        current_a: Math.max(0, state.current_a + 0.12 * wob(n, 0.59, 1.77)),
        vibration_rms_g: vib,
        vibration_axes_g: { x: vib * 0.72, y: vib * 0.55, z: vib * 0.42 },
        sw420_triggered: vib > 0.7,
        rpm: Math.round(rpm)
      };
    };
  }

  /* ---------- store ---------- */
  function createStore() {
    const subs = [];
    const store = {
      mode: 'demo', link: 'demo', scenario: 'normal',
      latest: null, lastSeen: null, history: [], error: '', apiBaseUrl: '',
      subscribe(fn) { subs.push(fn); },
      /* true when any displayed value is sample data */
      isDemo() { return store.mode === 'demo' || !!(store.latest && store.latest.demo) || store.history.some(h => h.demo); }
    };
    const emit = reason => subs.forEach(fn => fn(store, reason));
    const push = r => {
      store.history.push(r);
      if (store.history.length > EG.config.historyLength) store.history.shift();
    };
    /* a null entry marks a break so charts do not draw across missing data */
    const gap = () => { const h = store.history; if (h.length && !h[h.length - 1].gap) push({ gap: true, time: Date.now(), demo: false }); };

    let timer = null, session = 0, abort = null;
    const stop = () => { session++; clearTimeout(timer); if (abort) abort.abort(); };

    store.startDemo = function () {
      stop();
      const mine = session, next = makeDemo(), now = Date.now();
      Object.assign(store, { mode: 'demo', link: 'demo', history: [], error: '' });
      for (let i = 119; i > 0; i--) push(next('normal', now - i * 1000));
      const tick = () => {
        if (mine !== session) return;
        store.latest = next(store.scenario, Date.now());
        store.lastSeen = store.latest.time;
        push(store.latest);
        emit('reading');
        timer = setTimeout(tick, 1000);
      };
      emit('source');
      tick();
    };

    store.setScenario = function (s) { if (SCENARIOS[s]) { store.scenario = s; emit('scenario'); } };

    async function getJson(url) {
      abort = new AbortController();
      const kill = setTimeout(() => abort.abort(), EG.config.backend.timeoutMs);
      try {
        const res = await fetch(url, { signal: abort.signal, cache: 'no-store', headers: { Accept: 'application/json' } });
        if (res.status === 204 || res.status === 404) return { status: res.status, body: null };
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return { status: res.status, body: await res.json() };
      } finally { clearTimeout(kill); }
    }

    store.startLive = function (baseUrl) {
      let url;
      try { url = new URL(baseUrl); } catch (e) { url = null; }
      stop();
      Object.assign(store, { mode: 'live', latest: null, lastSeen: null, history: [], error: '' });
      if (!url || !/^https?:$/.test(url.protocol)) {
        store.link = 'offline'; store.error = baseUrl ? 'Backend URL must start with http:// or https://' : 'No backend URL configured';
        emit('source'); return;
      }
      const base = url.href.replace(/\/+$/, ''), cfg = EG.config.backend, id = encodeURIComponent(EG.config.deviceId);
      store.apiBaseUrl = base; store.link = 'connecting';
      const mine = session;
      let needHistory = true;
      emit('source');

      const accept = raw => { const r = normalise(raw); return r && (!r.device_id || r.device_id === EG.config.deviceId) ? r : null; };

      const poll = async () => {
        if (mine !== session) return;
        const started = Date.now();
        try {
          if (needHistory) {
            /* history is optional: a missing endpoint must not block live readings */
            try {
              const h = await getJson(`${base}${cfg.historyPath}?device_id=${id}&limit=${EG.config.historyLength}`);
              if (mine !== session) return;
              const list = Array.isArray(h.body) ? h.body : (h.body && Array.isArray(h.body.readings) ? h.body.readings : []);
              store.history = list.map(accept).filter(Boolean).sort((a, b) => a.time - b.time).slice(-EG.config.historyLength);
            } catch (e) { /* keep going */ }
            if (mine !== session) return;
          }
          const res = await getJson(`${base}${cfg.latestPath}?device_id=${id}`);
          if (mine !== session) return;
          needHistory = false;
          const r = res.body ? accept(res.body) : null;
          const age = r ? Date.now() - r.time : Infinity;
          store.error = '';
          if (r && age <= cfg.staleAfterMs && age >= -30000) {
            store.link = 'live'; store.latest = r; store.lastSeen = r.time;
            const last = store.history[store.history.length - 1];
            if (!last || r.time > last.time) push(r);
          } else {
            store.link = 'waiting'; store.latest = null;
            if (r) { store.lastSeen = r.time; store.error = age < 0 ? 'Reading timestamp is in the future — check device clock' : 'Last reading is stale'; }
            else if (res.body) store.error = 'Response did not match the reading format or device ID';
            gap();
          }
        } catch (e) {
          if (mine !== session) return;
          store.link = 'offline'; store.latest = null; needHistory = true;
          store.error = e.name === 'AbortError' ? 'Request timed out' : 'Backend unreachable (' + e.message + ')';
        }
        emit('reading');
        timer = setTimeout(poll, Math.max(250, cfg.pollMs - (Date.now() - started)));
      };
      poll();
    };

    return store;
  }

  EG.data = { createStore, normalise, SCENARIOS, makeDemo };
})(window.EG);
