// בדיקת מונה המטרים (v3.0.1): עמידה במקום עם רעש GPS לא נספרת כהליכה; הליכה ונסיעה אמיתיות נספרות.
// מריצים: node twin/scan/test-dist.js   (בודק את הקוד האמיתי מתוך scan_esh27_v3.html)
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'scan_esh27_v3.html'), 'utf8');
const body = html.split('(DIST-TRACKER-BEGIN)')[1].split('// ---------- (DIST-TRACKER-END)')[0];
const hav = html.match(/  function haversineMeters\([\s\S]*?\n  \}\n/)[0];
const T = new Function('var DEG=Math.PI/180;\n' + hav + '\n// ' + body +
  '\nreturn {createDistanceTracker:createDistanceTracker,createMotionActivity:createMotionActivity};')();

let seed = Number(process.env.SEED || 27);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const LAT0 = 32.0448, LON0 = 34.7805, M_LAT = 111320, M_LON = 111320 * Math.cos(LAT0 * Math.PI / 180);

// path(t) -> {x,y} metres; GPS noise = correlated drift (σ≈3 m, ρ=0.9/s) + white 0.6 m, reported ±4 m
function run({ seconds, path, speedOf, accel, oldAlgo, settle: cfg_settle }) {
  const tr = T.createDistanceTracker(), act = T.createMotionActivity();
  let nx = 0, ny = 0, total = 0, prev = null, trueLen = 0, p0 = path(0);
  for (let t = 1; t <= seconds; t++) {
    for (let k = 0; k < 50; k++) { // accelerometer 50 Hz
      const tt = t - 1 + k / 50;
      const mag = accel === 'walk' ? 9.81 + 2.5 * Math.sin(2 * Math.PI * 1.8 * tt) + 0.5 * gauss()
        : accel === 'still' ? 9.81 + 0.2 * gauss() : null;
      if (mag !== null) act.push(mag, tt * 1000);
    }
    nx = 0.9 * nx + Math.sqrt(1 - 0.81) * 3 * gauss();
    ny = 0.9 * ny + Math.sqrt(1 - 0.81) * 3 * gauss();
    const p = path(t);
    trueLen += Math.hypot(p.x - p0.x, p.y - p0.y); p0 = p;
    const x = p.x + nx + 0.6 * gauss(), y = p.y + ny + 0.6 * gauss();
    const settle = cfg_settle && t <= 8 ? (8 - t) * 1.3 : 0;
    const s = { lat: LAT0 + (y + settle) / M_LAT, lon: LON0 + x / M_LON, acc: cfg_settle && t <= 8 ? 18 - t * 1.7 : 4, t: t * 1000, speed: speedOf ? speedOf(t) : null };
    if (oldAlgo) {
      if (prev) { const d = Math.hypot(x - prev.x, y - prev.y); if (d >= 0.6 && d < 250) total += d; }
      prev = { x, y };
    } else {
      total += tr.update(s, accel === null ? null : act.state(t * 1000));
    }
  }
  return { total, trueLen };
}

const still = () => ({ x: 0, y: 0 });
const line = v => t => ({ x: v * t, y: 0 });
const ell = t => (t <= 77 ? { x: 1.3 * t, y: 0 } : { x: 100, y: 1.3 * (t - 77) });
const dop = (v, sd) => () => Math.max(0, v + sd * gauss());

const cases = [
  ['עמידה 3 דק׳, דופלר + מד תאוצה', { seconds: 180, path: still, speedOf: dop(0, 0.15), accel: 'still' }, 0, 3],
  ['עמידה, בלי דופלר, מד תאוצה', { seconds: 180, path: still, speedOf: () => null, accel: 'still' }, 0, 3],
  ['עמידה, בלי שום חיישן (מחשב)', { seconds: 180, path: still, speedOf: () => null, accel: null }, 0, 25],
  ['מקרה קיצון: 3 דק׳ נפנוף רצוף במקום, דופלר 0', { seconds: 180, path: still, speedOf: () => 0, accel: 'walk' }, 0, 30],
  ['הליכה 200 מ׳, דופלר + תאוצה', { seconds: 154, path: line(1.3), speedOf: dop(1.3, 0.2), accel: 'walk' }, 180, 222],
  ['הליכה 200 מ׳, בלי דופלר', { seconds: 154, path: line(1.3), speedOf: () => null, accel: 'walk' }, 180, 222],
  ['הליכה 200 מ׳, דופלר תקוע על 0', { seconds: 154, path: line(1.3), speedOf: () => 0, accel: 'walk' }, 150, 225],
  ['הליכה בצורת ר 100+100', { seconds: 154, path: ell, speedOf: dop(1.3, 0.2), accel: 'walk' }, 172, 228],
  ['הליכת סריקה איטית 0.75 מ׳/ש׳, טלפון יציב (בלי תאוצה) – 110 מ׳', { seconds: 147, path: line(0.75), speedOf: dop(0.75, 0.15), accel: null }, 95, 132],
  ['עמידה, דופלר רועש 0–0.3, בלי תאוצה', { seconds: 180, path: still, speedOf: dop(0, 0.12), accel: null }, 0, 3],
  ['פתיחה: ה-GPS מתייצב (±18→±4, זז 10 מ׳) בעמידה', { seconds: 60, path: still, speedOf: () => 0, accel: null, settle: true }, 0, 3],
  ['נסיעה 1 ק״מ 43 קמ״ש', { seconds: 84, path: line(12), speedOf: dop(12, 0.3), accel: null }, 960, 1040],
];
let fail = 0;
const old = run({ seconds: 180, path: still, oldAlgo: true });
console.log(`ישן  · עמידה 3 דק׳: ${old.total.toFixed(1)} מ׳ (זה הבאג)`);
for (const [name, cfg, lo, hi] of cases) {
  const r = run(cfg);
  const ok = r.total >= lo && r.total <= hi;
  if (!ok) fail++;
  console.log(`${ok ? '✅' : '❌'} ${name}: ${r.total.toFixed(1)} מ׳ (אמת ${r.trueLen.toFixed(0)}, טווח ${lo}–${hi})`);
}
if (old.total < 50) { console.log('❌ הסימולציה לא משחזרת את הבאג הישן'); fail++; }
process.exit(fail ? 1 : 0);
