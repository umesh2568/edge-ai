/* Small canvas line charts: one series, one axis, gaps left as gaps. */
(function (EG) {
  'use strict';
  const AXIS = '#7d8ba3', GRID = 'rgba(125,139,163,.16)';
  const FONT = '10px "JetBrains Mono", ui-monospace, monospace';

  function prepare(canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    return { c, w, h };
  }

  /* o: {data, key, to, span, min, max, color, thresholds, axes, smooth, demo, empty, hoverX, digits} */
  function line(canvas, o) {
    const p = prepare(canvas); if (!p) return null;
    const { c, w, h } = p;
    const pad = o.axes ? { l: 40, r: 10, t: 16, b: 20 } : { l: 2, r: 6, t: 6, b: 4 };
    const from = o.to - o.span;
    const pts = o.data.filter(d => d.time >= from - 1500 && d.time <= o.to + 1000)
      .map(d => ({ t: d.time, v: d.gap || d[o.key] === null || d[o.key] === undefined ? null : d[o.key], demo: d.demo }));
    const real = pts.filter(d => d.v !== null);
    const lo = Math.min(o.min, ...real.map(d => d.v));
    let hi = Math.max(o.max, ...real.map(d => d.v * 1.08));
    const X = t => pad.l + (t - from) / o.span * (w - pad.l - pad.r);
    const Y = v => h - pad.b - (v - lo) / (hi - lo || 1) * (h - pad.t - pad.b);

    c.lineWidth = 1; c.strokeStyle = GRID; c.fillStyle = AXIS; c.font = FONT;
    for (let i = 0; i <= (o.axes ? 4 : 2); i++) {
      const v = lo + (hi - lo) * i / (o.axes ? 4 : 2), y = Math.round(Y(v)) + .5;
      c.beginPath(); c.moveTo(pad.l, y); c.lineTo(w - pad.r, y); c.stroke();
      if (o.axes) { c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText(+v.toFixed(hi - lo < 5 ? 2 : 0), pad.l - 6, y); }
    }
    if (o.axes) {
      c.textBaseline = 'alphabetic';
      const mins = o.span / 60000;
      c.textAlign = 'left'; c.fillText('−' + (mins >= 1 ? mins + ' min' : o.span / 1000 + ' s'), pad.l, h - 5);
      c.textAlign = 'right'; c.fillText(new Date(o.to).toLocaleTimeString([], { hour12: false }), w - pad.r, h - 5);
    }
    for (const th of o.thresholds || []) {
      if (th.v < lo || th.v > hi) continue;
      const y = Y(th.v);
      c.save(); c.setLineDash([4, 4]); c.strokeStyle = th.color; c.globalAlpha = .75;
      c.beginPath(); c.moveTo(pad.l, y); c.lineTo(w - pad.r, y); c.stroke(); c.restore();
      if (o.axes) { c.fillStyle = AXIS; c.textAlign = 'right'; c.textBaseline = 'bottom'; c.fillText(th.label, w - pad.r, y - 1); }
    }

    const path = (list, color, width) => {
      c.strokeStyle = color; c.lineWidth = width; c.lineJoin = 'round'; c.beginPath();
      let pen = false, prev = 0;
      for (const d of list) {
        if (d.v === null) { pen = false; continue; }
        if (pen && d.t - prev < 5000) c.lineTo(X(d.t), Y(d.v)); else c.moveTo(X(d.t), Y(d.v));
        pen = true; prev = d.t;
      }
      c.stroke();
    };
    c.save(); c.beginPath(); c.rect(pad.l, 0, w - pad.l - pad.r + 5, h); c.clip();
    if (o.smooth) {                 /* grey ghost: 10-sample moving average */
      let win = [];
      path(pts.map(d => { if (d.v === null) { win = []; return d; } win.push(d.v); if (win.length > 10) win.shift(); return { t: d.t, v: win.reduce((a, b) => a + b, 0) / win.length }; }), 'rgba(148,163,184,.55)', 1);
    }
    path(pts, o.color, 2);
    c.restore();

    const last = real[real.length - 1];
    if (last && o.to - last.t < 3000) { c.fillStyle = o.color; c.beginPath(); c.arc(X(last.t), Y(last.v), 3.5, 0, 7); c.fill(); }

    if (!real.length) { c.fillStyle = AXIS; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.empty || 'WAITING FOR SENSOR DATA', (w + pad.l) / 2, h / 2); }
    else if (real.some(d => d.demo)) { c.fillStyle = '#c4b5fd'; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillText('DEMO DATA', w - pad.r, 1); }

    if (o.hoverX !== null && o.hoverX !== undefined && real.length) {
      let best = real[0];
      for (const d of real) if (Math.abs(X(d.t) - o.hoverX) < Math.abs(X(best.t) - o.hoverX)) best = d;
      const x = X(best.t), y = Y(best.v);
      c.strokeStyle = 'rgba(226,232,240,.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, pad.t); c.lineTo(x, h - pad.b); c.stroke();
      c.fillStyle = o.color; c.strokeStyle = '#0f1524'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill(); c.stroke();
      return { x, y, t: best.t, v: best.v, demo: best.demo, width: w };
    }
    return null;
  }

  EG.charts = { line };
})(window.EG);
