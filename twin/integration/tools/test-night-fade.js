// גבול חד של אורות הלילה (משימה 8 ①, תצפית אריאל מהטלפון 30.11: "הארז מואר וכל השאר כהה בגבול חד").
// שני מקורות לקפיצה 1→0 שנמצאו בקוד:
//  (1) 30-atmo-lite: N הפנסים הקרובים (420 בדרגה בינונית) מצוירים בעוצמה מלאה, והפנס ה-N+1 באפס.
//  (2) 53-materials-hd: אור הפנסים על הקרקע נחתך ב-90 מ' מהמצלמה (ESH_NEAR_ONLY) בלי מעבר.
// הבדיקה: משקלי הפנסים יורדים ברכות עד ~0 בקצה, והשיידר מכפיל בדעיכה 70→90 מ'. נכשלת על הקוד הישן.
// הכתמים והזוהר עצמם קירוב (לא אור פיזיקלי) – הבדיקה לא טוענת לדיוק פוטומטרי.
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '../world/adapters');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

// ---- (1) atmo-lite בסביבה מדומה
class V3 { constructor() { this.x = this.y = this.z = 0; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
class Col { constructor(r = 1, g = 1, b = 1) { this.r = r; this.g = g; this.b = b; } setScalar(v) { this.r = this.g = this.b = v; return this; } }
const THREE = { Matrix4: class { compose() { return this; } }, Quaternion: class { setFromAxisAngle() { return this; } }, Vector3: V3, Color: Col };
const win = {}; const ctx = { window: win, THREE, YZW: { register() {} }, Math, console };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(W, '30-atmo-lite.js'), 'utf8'), ctx);
const A = ctx.YZAtmoLite;
ok(typeof A.rebuild === 'function' && typeof A.lampFade === 'function', 'atmo-lite חושף rebuild ו-lampFade');
if (typeof A.rebuild === 'function') {
  const N = 900, pos = new Float32Array(N * 3), col = new Float32Array(N * 3).fill(1), inst = [];
  const attr = (arr) => ({ array: arr, setXYZ(i, x, y, z) { arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z; } });
  A.pools = { setMatrixAt() {}, setColorAt(i, c) { inst[i] = c.r; }, instanceMatrix: {}, instanceColor: {}, computeBoundingSphere() {} };
  A.lamps = { geometry: { attributes: { position: attr(pos), color: attr(col) }, setDrawRange() {}, computeBoundingSphere() {} } };
  const lamps = []; for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) lamps.push({ x: i * 28 + 3, z: j * 28 - 5, y: 0 });   // פנס כל 28 מ' (כמו כלל הגזירה)
  const world = { player: { pos: { x: 0, y: 0, z: 0 } }, quality: { tier: 'medium' }, providers: { lamps }, data: { H: () => 0, tiles: new Map() } };
  A.rebuild(world);
  const n = A.cnt, d = [], w = [];
  for (let i = 0; i < n; i++) { d.push(Math.hypot(pos[i * 3], pos[i * 3 + 2])); w.push(col[i * 3]); }
  ok(n === 420, `דרגה בינונית: ${n} פנסים מצוירים (תקרה 420)`);
  let maxJump = 0; for (let i = 1; i < n; i++) maxJump = Math.max(maxJump, Math.abs(w[i] - w[i - 1]));
  ok(w[0] === 1, `הפנס הקרוב בעוצמה מלאה (${w[0]})`);
  ok(w[n - 1] <= 0.02, `הפנס האחרון לפני הגבול דועך לאפס (${w[n - 1].toFixed(3)}; בקוד הישן 1 → והבא אחריו 0)`);
  ok(maxJump <= 0.08, `קפיצה מרבית בין פנסים סמוכים במרחק ${maxJump.toFixed(3)} (סף 0.08; בקוד הישן 1.0 בגבול)`);
  ok(inst.slice(0, n).every((v, i) => Math.abs(v - w[i]) < 1e-6), 'כתמי האור על הקרקע ונקודות הזוהר נושאים אותו משקל');
  // אור כולל לפי טבעות של 25 מ': ירידה הדרגתית, בלי צוק (יחס בין טבעות סמוכות בתחום הדעיכה)
  const ring = new Array(30).fill(0), cnt = new Array(30).fill(0); for (let i = 0; i < n; i++) { const k = Math.floor(d[i] / 25); ring[k] += w[i]; cnt[k]++; }
  const dens = ring.map((s, k) => cnt[k] ? s / cnt[k] : 0); let maxStep = 0; for (let k = 1; k < 30; k++) if (cnt[k - 1] || cnt[k]) maxStep = Math.max(maxStep, dens[k - 1] - dens[k]);
  ok(maxStep <= 0.5, `ממוצע עוצמה בטבעות 25 מ': ירידה מרבית בין טבעות ${maxStep.toFixed(2)} (סף 0.5; ישן 1.0)`);
  console.log(`   קצה הבחירה ${A.edge.toFixed(0)} מ', דעיכה מ-${(0.75 * A.edge).toFixed(0)} מ'`);
  // הספק עצמו קוטם (procgen מוסר רק את 400 הקרובים בדרגה בינונית) – גם אז הגבול דועך ולא נחתך
  lamps.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)); world.providers.lamps = lamps.slice(0, 400); A.rebuild(world);
  ok(A.cnt === 400 && col[(A.cnt - 1) * 3] <= 0.02, `ספק קטום ל-400 (procgen): הפנס האחרון ${col[(A.cnt - 1) * 3].toFixed(3)} (ישן: 1)`);
}

// ---- (2) שיידר הקרקע: דעיכה רכה במקום חיתוך ב-90 מ'
const hd = fs.readFileSync(path.join(W, '53-materials-hd.js'), 'utf8');
const lampsChunk = (hd.match(/const F_LAMPS = `([\s\S]*?)`;/) || [])[1] || '';
ok(/eFade\s*=\s*1\.0\s*-\s*smoothstep\(\s*70\.0\s*,\s*90\.0/.test(lampsChunk), 'שיידר: דעיכה 70→90 מ\' לאור הפנסים על הקרקע');
ok(/uEshLampI\s*\*\s*(?:uEshLampW\[i\]\s*\*\s*)?win\s*\*\s*eFade/.test(lampsChunk), 'שיידר: עוצמת הפנס מוכפלת בדעיכה');
process.exit(fail ? 1 : 0);
