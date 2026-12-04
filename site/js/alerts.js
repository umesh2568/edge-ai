/* Rule-based alerts: fixed thresholds compared with sensor values.
 * This is NOT machine learning. Model predictions are handled separately. */
(function (EG) {
  'use strict';
  const T = () => EG.config.thresholds;
  const high = (v, t) => v === null || v === undefined ? null : v >= t.crit ? 2 : v >= t.warn ? 1 : 0;
  const f = (v, d) => v.toFixed(d);

  /* eval returns null (cannot evaluate), 0 (ok), 1 (warning) or 2 (critical) */
  const RULES = [
    { id: 'TEMP', name: 'Motor over-temperature', metric: 'temperature_c', sensor: 'LM35',
      cond: () => `warn ≥ ${T().temperature_c.warn} °C · critical ≥ ${T().temperature_c.crit} °C`,
      eval: r => high(r.temperature_c, T().temperature_c), value: r => f(r.temperature_c, 1) + ' °C',
      check: 'Check ventilation, the cooling fan, load level and ambient temperature.' },
    { id: 'CURR', name: 'Motor over-current', metric: 'current_a', sensor: 'ACS712',
      cond: () => `warn ≥ ${T().current_a.warn} A · critical ≥ ${T().current_a.crit} A`,
      eval: r => r.current_a === null ? null : high(Math.abs(r.current_a), T().current_a), value: r => f(r.current_a, 2) + ' A',
      check: 'Check mechanical load, binding in the drive train, brushes and wiring.' },
    { id: 'VIBR', name: 'Excess vibration', metric: 'vibration_rms_g', sensor: 'ADXL345',
      cond: () => `warn ≥ ${T().vibration_rms_g.warn} g · critical ≥ ${T().vibration_rms_g.crit} g RMS`,
      eval: r => high(r.vibration_rms_g, T().vibration_rms_g), value: r => f(r.vibration_rms_g, 3) + ' g',
      check: 'Check mounting bolts, coupling alignment, rotor balance and bearings.' },
    { id: 'SHCK', name: 'Vibration switch triggered', metric: 'vibration_rms_g', sensor: 'SW-420',
      cond: () => 'warning while the digital output is active',
      eval: r => r.sw420_triggered === null ? null : r.sw420_triggered ? 1 : 0, value: () => 'TRIGGERED',
      check: 'Inspect the mounting for knocks or looseness.' },
    { id: 'RPM', name: 'Speed out of range', metric: 'rpm', sensor: 'A3144',
      cond: () => `warn < ${T().rpm.lowWarn} or > ${T().rpm.highWarn} RPM while powered`,
      eval: r => {
        if (r.rpm === null) return null;
        const powered = r.current_a === null ? r.rpm > 0 : Math.abs(r.current_a) >= T().rpm.stallCurrentA;
        if (r.rpm > T().rpm.highWarn) return 1;
        return powered && r.rpm < T().rpm.lowWarn && r.rpm >= T().rpm.stallBelow ? 1 : 0;
      },
      value: r => f(r.rpm, 0) + ' RPM', check: 'Check supply voltage, load and the Hall sensor air gap.' },
    { id: 'STAL', name: 'Possible stalled shaft', metric: 'rpm', sensor: 'A3144 + ACS712',
      cond: () => `critical when speed < ${T().rpm.stallBelow} RPM and current ≥ ${T().rpm.stallCurrentA} A`,
      eval: r => r.rpm === null || r.current_a === null ? null :
        (r.rpm < T().rpm.stallBelow && Math.abs(r.current_a) >= T().rpm.stallCurrentA ? 2 : 0),
      value: r => `${f(r.rpm, 0)} RPM at ${f(r.current_a, 2)} A`,
      check: 'Isolate power, then check for a jammed load or a faulty Hall sensor.' }
  ];

  function createEngine() {
    let st, log = [];
    const fresh = () => { st = {}; RULES.forEach(r => st[r.id] = { level: null, bad: 0, good: 0, pend: 0, value: '' }); };
    fresh();
    const add = e => { log.unshift(e); if (log.length > 60) log.pop(); };

    return {
      rules: RULES,
      get log() { return log; },
      state: id => st[id],
      reset() { fresh(); log = []; },
      /* feed one reading, or null when no current data exists */
      update(reading, demo) {
        const need = EG.config.debounce;
        for (const rule of RULES) {
          const s = st[rule.id];
          const lv = reading ? rule.eval(reading) : null;
          if (lv === null) {
            if (s.level > 0) add({ time: Date.now(), rule, level: -1, text: 'Monitoring interrupted — state unknown', demo });
            Object.assign(s, { level: null, bad: 0, good: 0, pend: 0, value: '' });
            continue;
          }
          if (s.level === null) s.level = 0;
          if (lv > s.level) {                      // escalate after `raise` samples
            s.pend = s.bad ? Math.min(s.pend, lv) : lv; s.bad++; s.good = 0;
            if (s.bad >= need.raise) { s.level = s.pend; s.bad = 0; s.value = rule.value(reading); add({ time: reading.time, rule, level: s.level, text: s.value, demo }); }
          } else if (lv < s.level) {               // step down after `clear` samples
            s.pend = s.good ? Math.max(s.pend, lv) : lv; s.good++; s.bad = 0;
            if (s.good >= need.clear) { s.level = s.pend; s.good = 0; add({ time: reading.time, rule, level: s.level ? s.level : 0, text: s.level ? 'Reduced to warning' : 'Cleared', demo }); }
          } else { s.bad = 0; s.good = 0; }
          if (s.level > 0) s.value = rule.value(reading);
        }
      },
      active() { return RULES.filter(r => st[r.id].level > 0).map(r => ({ rule: r, level: st[r.id].level, value: st[r.id].value })).sort((a, b) => b.level - a.level); },
      /* worst level for a metric: null | 0 | 1 | 2 */
      metricLevel(key) {
        const l = RULES.filter(r => r.metric === key).map(r => st[r.id].level).filter(x => x !== null);
        return l.length ? Math.max(...l) : null;
      },
      /* overall: null when nothing can be evaluated */
      overall() {
        const l = RULES.map(r => st[r.id].level).filter(x => x !== null);
        return l.length ? Math.max(...l) : null;
      }
    };
  }

  EG.alerts = { createEngine, RULES };
})(window.EG);
