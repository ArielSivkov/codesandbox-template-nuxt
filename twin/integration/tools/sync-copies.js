#!/usr/bin/env node
// איחוד העותקים (משימה 1 בתור): מקור אחד לכל קובץ משותף, והסקריפט בונה ממנו את העותקים.
//   node integration/tools/sync-copies.js          → מעתיק מהמקור לכל העותקים
//   node integration/tools/sync-copies.js --check  → רק בודק; מדפיס את מספר ההבדלים, קוד יציאה 1 אם יש הבדל
// מקור האמת לקוד המשחק = integration/world (פסק הסנהדרין 23.11.2026); מקור מודולי המחלקות = תיקיית המחלקה.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');   // twin/
const COPIES = ['game', 'preview/world'];        // עותקי קוד המשחק
const WORLDS = ['integration/world', 'preview/world'];

/** רשימת זוגות [מקור, יעד] יחסית ל-twin/ */
function manifest() {
  const pairs = [];
  for (const f of ['js/sim.js', 'js/itm.js']) for (const c of COPIES) pairs.push(['integration/world/' + f, c + '/' + f]);
  // מודולי מחלקות שמועתקים כמות שהם (קבצי src בלבד; קבצי dist נבנים בנפרד)
  for (const mod of ['physics/src', 'aviation/src']) {
    const dir = path.join(ROOT, mod); if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.js')).sort())
      for (const w of WORLDS) pairs.push([mod + '/' + f, w + '/mods/' + mod + '/' + f]);
  }
  for (const w of WORLDS) pairs.push(['weather/weather.js', w + '/mods/weather/weather.js']);
  // procgen (20.12.2026, סבב 25 בענן): תיקון lamp-edge (סבב 21) נכנס רק לעולמות והמחלקה נשארה ישנה – עכשיו המחלקה היא המקור לשני העולמות
  for (const w of WORLDS) pairs.push(['procgen/js/procgen.js', w + '/mods/procgen/js/procgen.js']);
  // מחלקת השמיים (ירח, כוכבי לכת, 300 כוכבים, זמני היום): dist נבנה מ-sky/src (sky/tools/build.mjs --check מוודא שהוא עדכני),
  // והתוסף sky/plugin/15-sky.js הוא המקור לשלושת עותקי adapters (עד 24.11.2026 העותק במחלקה היה ישן – צופה במסגרת האריחים, 1.69 ק"מ מהשחקן)
  for (const w of WORLDS) pairs.push(['sky/dist/esh27-sky.js', w + '/mods/sky/esh27-sky.js']);
  for (const a of ['integration/world/adapters', 'preview/world/adapters', 'integration/adapters']) pairs.push(['sky/plugin/15-sky.js', a + '/15-sky.js']);
  // גדוד הצמחייה (24.11.2026): מודול המחלקה (מקור = twin/vegetation) → שני העולמות; flora.js והמתאם → preview
  for (const w of WORLDS) for (const f of ['vegetation.js', 'species.data.js']) pairs.push(['vegetation/' + f, w + '/mods/vegetation/' + f]);
  for (const f of ['js/flora.js', 'adapters/48-vegetation.js']) pairs.push(['integration/world/' + f, 'preview/world/' + f]);
  // מרובה משתתפים (01.12.2026): העותק ב-preview היה זהה אבל לא ברשימה – שינוי במקור היה משאיר שם לקוח ישן (שמשדר גם כשה-GPS פעיל)
  for (const f of ['64-mp-p2p.js', '65-multiplayer.js']) pairs.push(['integration/world/adapters/' + f, 'preview/world/adapters/' + f]);   // 64 = מצב P2P (13.12.2026)
  // תג גרסה ומטא־דאטה אמיתי (02.12.2026, משימה 6): מקור אחד ב-integration → preview
  for (const f of ['js/version-meta.js', 'adapters/01-version-hud.js']) pairs.push(['integration/world/' + f, 'preview/world/' + f]);
  return pairs;
}

function run(check) {
  const diffs = [];
  for (const [s, d] of manifest()) {
    const src = fs.readFileSync(path.join(ROOT, s)), dp = path.join(ROOT, d);
    const same = fs.existsSync(dp) && Buffer.compare(fs.readFileSync(dp), src) === 0;
    if (same) continue;
    diffs.push(d);
    if (!check) { fs.mkdirSync(path.dirname(dp), { recursive: true }); fs.writeFileSync(dp, src); }
  }
  return { pairs: manifest().length, diffs };
}

module.exports = { manifest, run };
if (require.main === module) {
  const check = process.argv.includes('--check'), r = run(check);
  if (check) { console.log(`עותקים: ${r.pairs} · הבדלים: ${r.diffs.length}` + (r.diffs.length ? '\n  ' + r.diffs.join('\n  ') : '')); process.exit(r.diffs.length ? 1 : 0); }
  console.log(`עותקים: ${r.pairs} · עודכנו: ${r.diffs.length}` + (r.diffs.length ? '\n  ' + r.diffs.join('\n  ') : ''));
}
