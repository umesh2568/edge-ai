/* Boot: wire the data store to the rule engine, the dashboard and the 3D stage. */
(function (EG) {
  'use strict';
  const store = EG.data.createStore();
  const engine = EG.alerts.createEngine();
  const stage = EG.createStage(store, engine);
  const ui = EG.createUI(store, engine, stage);
  let lastTime = null;

  store.subscribe((s, reason) => {
    if (reason === 'source') { engine.reset(); lastTime = null; }
    if (reason === 'reading') {
      const current = (s.link === 'live' || s.link === 'demo') ? s.latest : null;
      /* a polled reading seen twice must not count twice toward the debounce */
      if (!current) { engine.update(null, false); lastTime = null; }
      else if (current.time !== lastTime) { lastTime = current.time; engine.update(current, s.mode === 'demo' || current.demo); }
    }
    ui.render();
    stage.invalidate();
  });

  ui.initialMode();
  stage.start();
  EG.app = { store, engine, stage, ui };
})(window.EG);
