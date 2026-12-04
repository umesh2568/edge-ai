/* EDGEGUARD AI — project configuration.
 * Edit this file to connect the backend and to calibrate thresholds for your motor. */
window.EG = window.EG || {};

EG.config = {
  deviceId: 'EG-M01',

  backend: {
    /* Leave empty to start in DEMO mode. Example: 'http://localhost:8000' */
    apiBaseUrl: '',
    latestPath: '/api/v1/readings/latest',
    historyPath: '/api/v1/readings',
    pollMs: 1000,
    timeoutMs: 4000,
    staleAfterMs: 5000        // older readings are not shown as current
  },

  motor: {
    ratedCurrentA: 5.0,       // used only for the MOTOR LOAD estimate
    ratedRpm: 1500
  },

  /* EXAMPLE rule thresholds. They are placeholders, not motor specifications.
   * Calibrate them against your motor's datasheet and healthy baseline. */
  thresholds: {
    temperature_c:   { warn: 60,  crit: 75 },
    current_a:       { warn: 6.5, crit: 8.5 },
    vibration_rms_g: { warn: 0.5, crit: 1.0 },
    rpm:             { lowWarn: 1200, highWarn: 1800, stallBelow: 100, stallCurrentA: 1.0 }
  },

  /* A rule raises after `raise` consecutive bad samples and clears after `clear` good ones. */
  debounce: { raise: 3, clear: 3 },

  historyLength: 600
};

/* Metric catalogue shared by tiles, charts and exports. */
EG.METRICS = [
  { key: 'temperature_c',   name: 'Temperature', unit: '°C', digits: 1, sensor: 'LM35',          min: 0, max: 100,  color: '#06B6D4' },
  { key: 'current_a',       name: 'Current',     unit: 'A',  digits: 2, sensor: 'ACS712 · 20 A',  min: 0, max: 12,   color: '#4F83F1' },
  { key: 'vibration_rms_g', name: 'Vibration',   unit: 'g',  digits: 3, sensor: 'ADXL345 · RMS',  min: 0, max: 1.5,  color: '#06B6D4' },
  { key: 'rpm',             name: 'Speed',       unit: 'RPM',digits: 0, sensor: 'A3144 · Hall',   min: 0, max: 2200, color: '#4F83F1' }
];
