/* The 25 s inspection tour. The machine pose and camera are pure functions of the
 * playhead t, so scrubbing works in both directions. Sensor values are NOT driven
 * by this timeline — they come only from the data layer. */
(function (EG) {
  'use strict';
  const DUR = 25;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);

  /* part motions: 0 = assembled */
  const PARTS = ['fan', 'casing', 'stator', 'rotor', 'shaft', 'bear', 'shield', 'couple', 'expl'];
  const TR = {
    fan:    [[3.4,0],[4.3,1],[5.0,1],[5.6,0],[15.9,0]],
    casing: [[5.4,0],[6.3,1],[9.3,1],[10.1,1.35],[11.0,1.35],[11.7,.8],[12.9,.8],[13.6,0]],
    stator: [[7.4,0],[8.3,1],[10.9,1],[11.7,0]],
    rotor:  [[9.4,0],[10.3,1],[11.0,1],[11.7,0]],
    shield: [[9.3,0],[10.1,.9],[10.9,.9],[11.7,.6],[13.0,.6],[13.9,1.4],[15.0,1.4],[15.8,0]],
    couple: [[9.3,0],[10.1,.8],[10.9,.8],[11.7,1],[15.0,1],[15.8,0]],
    shaft:  [[11.3,0],[12.3,1],[13.0,1],[13.6,0]],
    bear:   [[13.3,0],[14.2,1],[15.0,1],[15.7,0]],
    expl:   [[15.9,0],[17.3,1],[19.2,1],[20.6,0]],
    spin:   [[0,0],[.3,0],[2.6,1],[15.7,1],[17,.22],[19.6,.22],[21,1],[24.2,1],[25,.25]],
    air:    [[0,1],[3.1,1],[3.5,0],[20.8,0],[21.4,1],[25,1]],
    /* camera */
    dist:   [[0,22],[2.7,12.4],[3.4,12.4],[4.3,9.6],[5.2,9.6],[6.2,12.6],[7.2,12.6],[8.2,13.2],[9.2,13.2],[10.2,14],[11.0,14],[11.9,11.6],[12.9,11.6],[13.8,12],[15.0,12],[15.9,18.5],[20.3,18.5],[21,12.4],[22,12.4],[23,10],[24,10],[25,22]],
    az:     [[0,-.15],[2.7,.52],[3.4,.52],[4.3,-.78],[5.2,-.62],[6.2,.28],[7.2,.4],[8.2,-.28],[9.2,-.2],[10.2,.34],[11.0,.3],[11.9,.45],[12.9,.3],[13.8,-.12],[15.0,.1],[15.9,.25],[22,.25],[23,.7],[24,.55],[25,-.15]],
    turn:   [[15.9,0],[20.4,5.76],[21.4,6.2832],[21.99,6.2832],[22,0]],
    el:     [[0,.5],[2.7,.22],[3.4,.22],[4.3,.18],[5.2,.2],[6.2,.36],[7.2,.36],[8.2,.4],[9.2,.4],[10.2,.24],[11.9,.2],[13.8,.28],[15.0,.28],[15.9,.34],[20.3,.34],[21,.22],[23,.3],[25,.5]],
    tx:     [[0,.6],[2.7,.45],[3.4,.45],[4.3,-1.9],[5.2,-1.9],[6.2,0],[9.2,0],[10.2,.2],[11.0,.2],[11.9,1.5],[12.9,1.5],[13.8,0],[15.0,0],[15.9,0],[20.3,0],[21,.45],[22,.45],[23,1.5],[24,1.5],[25,.6]],
    ty:     [[0,-.6],[2.7,-.35],[5.2,-.2],[6.2,.35],[7.2,.35],[8.2,.35],[9.2,.35],[10.2,.7],[11.0,.7],[11.9,0],[15.0,0],[15.9,.45],[20.3,.45],[21,-.35],[22,-.35],[23,-.55],[24,-.55],[25,-.6]]
  };
  const sample = (k, t) => {
    if (t <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
      const a = k[i - 1], b = k[i];
      return b[0] === a[0] ? b[1] : mix(a[1], b[1], ease((t - a[0]) / (b[0] - a[0])));
    }
    return k[k.length - 1][1];
  };

  /* lab = label set, b = component button, parts = assembly states shown in card 07 */
  const SECT = [
    { t: 0,    m: 'SPIN-UP',       s: 'SHAFT ACCELERATING',           b: 'HERO',     log: 'INSPECTION · APPROACH CELL',  iso: 'HERO',     lab: null,     on: ['AIRFLOW'] },
    { t: 2.6,  m: 'RUNNING',       s: 'ASSEMBLED · SHAFT TURNING',    b: 'HERO',     log: 'INSPECTION · APPROACH CELL',  iso: 'HERO',     lab: 'hero',   on: ['LABELS', 'AIRFLOW'] },
    { t: 3.3,  m: 'FAN OFF',       s: 'COWL WITHDRAWN · 9 BLADES',    b: 'FAN',      log: 'OPERATOR · ISOLATE FAN',      iso: 'FAN',      lab: 'fan',    focus: 'fan' },
    { t: 5.3,  m: 'CASING OPEN',   s: 'FINNED FRAME · 8 SEGMENTS',    b: 'CASING',   log: 'OPERATOR · ISOLATE CASING',   iso: 'CASING',   lab: 'casing', focus: 'casing' },
    { t: 7.3,  m: 'STATOR OUT',    s: '4 FIELD POLES · SEPARATED',    b: 'STATOR',   log: 'OPERATOR · ISOLATE STATOR',   iso: 'STATOR',   lab: 'stator', focus: 'stator' },
    { t: 9.3,  m: 'ROTOR LIFT',    s: 'ARMATURE + COMMUTATOR FREE',   b: 'ROTOR',    log: 'OPERATOR · ISOLATE ROTOR',    iso: 'ROTOR',    lab: 'rotor',  focus: 'rotor' },
    { t: 11.3, m: 'SHAFT DRAWN',   s: 'AXIAL WITHDRAWAL · DRIVE END', b: 'SHAFT',    log: 'OPERATOR · ISOLATE SHAFT',    iso: 'SHAFT',    lab: 'shaft',  focus: 'shaft' },
    { t: 13.3, m: 'BEARINGS APART',s: '2 × RACES · BALLS · SEPARATED',b: 'BEARINGS', log: 'OPERATOR · ISOLATE BEARINGS', iso: 'BEARINGS', lab: 'bear',   focus: 'bearings' },
    { t: 15.8, m: 'EXPLODED VIEW', s: 'TURNTABLE · ALL PARTS APART',  b: null,       log: 'OPERATOR · EXPLODED ON',      iso: 'ALL',      lab: 'all',    on: ['LABELS', 'EXPLODED', 'TURNTABLE'] },
    { t: 19.3, m: 'REASSEMBLY',    s: 'TURNTABLE · RETURNING',        b: null,       log: 'OPERATOR · EXPLODED OFF',     iso: 'ALL',      lab: null,     on: ['TURNTABLE'] },
    { t: 21,   m: 'RUNNING',       s: 'ASSEMBLED · SHAFT TURNING',    b: 'HERO',     log: 'OPERATOR · EXPLODED OFF',     iso: 'HERO',     lab: 'hero',   on: ['LABELS', 'AIRFLOW'] },
    { t: 22,   m: 'SENSOR CHECK',  s: 'MONITORING NODE · ESP32',      b: 'SENSORS',  log: 'OPERATOR · VIEW SENSOR NODE', iso: 'SENSORS',  lab: 'sensors', focus: 'sensors', on: ['LABELS', 'AIRFLOW'] }
  ];
  const secAt = t => { let s = SECT[0]; for (const x of SECT) if (t >= x.t) s = x; return s; };

  /* playhead targets for the component buttons */
  const JUMPS = { HERO: 21, FAN: 4.4, CASING: 6.4, STATOR: 8.4, ROTOR: 10.4, SHAFT: 12.4, BEARINGS: 14.3, SENSORS: 23.1 };

  const pose = t => { const S = {}; for (const k in TR) S[k] = sample(TR[k], t); return S; };

  /* [anchor, title, sub, dx, dy] — offsets in px from the projected anchor */
  const LABELS = {
    hero:    [['terminal','TERMINAL BOX','SUPPLY LEADS',-90,-105],['coupling','DRIVE COUPLING','SHAFT TO LOAD',80,-95],['node','ESP32 NODE','16×2 LCD · LEDS · BUZZER',90,70],['cowl','FAN COWL','NON-DRIVE END',-110,60]],
    fan:     [['fan','COOLING FAN','9 BLADES · SHAFT DRIVEN',110,-80],['cowl','FAN COWL','GUARDED AIR INLET',-90,-100],['nde','END SHIELD','NON-DRIVE END',90,90]],
    casing:  [['casingTop','FRAME SEGMENT','COOLING FINS',100,-70],['terminal','TERMINAL BOX','SUPPLY LEADS',-130,-60],['pole','FIELD POLE','INSIDE FRAME',120,60],['feet','MOUNTING FEET','BOLTED TO BASE',-120,70]],
    stator:  [['pole','FIELD POLE','1 OF 4',110,-70],['coil','FIELD COIL','COPPER WINDING',-130,-50],['rotor','ARMATURE','STAYS ON AXIS',110,80]],
    rotor:   [['rotor','ARMATURE CORE','LAMINATED · SLOTTED',-100,-90],['winding','WINDINGS','COPPER CONDUCTORS',100,-80],['commutator','COMMUTATOR','24 SEGMENTS',-120,60],['brush','BRUSH GEAR','4 HOLDERS',-110,80]],
    shaft:   [['shaftEnd','OUTPUT SHAFT','KEYED DRIVE END',60,-90],['rotor','ROTOR CORE','SHAFT WITHDRAWN',-110,-80]],
    bear:    [['bearOuter','OUTER RACE','SEATED IN END SHIELD',80,-95],['bearBalls','BALL SET','10 PER BEARING',100,70],['bearInner','INNER RACE','FITS THE SHAFT',-110,-80],['bearNde','REAR BEARING','NON-DRIVE END',-100,80]],
    all:     [['statorTop','STATOR','4 POLES · COILS',-120,-60],['rotor','ROTOR','ARMATURE',-90,100],['fan','COOLING FAN','9 BLADES',-80,-80],['shaftEnd','SHAFT','DRIVE END',90,-60],['casingSide','CASING','8 SEGMENTS',110,60],['bearOuter','BEARING','DRIVE END',80,110]],
    sensors: [['node','ESP32 DEVKIT V1','LCD · LEDS · BUZZER',60,-110],['adxl','ADXL345','ACCELEROMETER',-80,-110],['lm35','LM35','FRAME TEMPERATURE',-140,-40],['hall','A3144','HALL · SHAFT SPEED',100,-30],['acs','ACS712 20A','SUPPLY CURRENT',-100,80],['sw420','SW-420','VIBRATION SWITCH',-40,110]]
  };

  EG.timeline = { DUR, TR, SECT, JUMPS, LABELS, PARTS, sample, secAt, pose, clamp, mix, ease };
})(window.EG);
