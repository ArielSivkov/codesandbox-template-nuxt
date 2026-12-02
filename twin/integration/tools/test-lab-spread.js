// בדיקת פיזור לאדפטרי lab 84+: E,N סופיים בכל הצבה; שתי הצבות מקבצים שונים לא קרובות מ-0.5 מ' (עוגן משותף זהה בדיוק – מותר, למשל ציר הארז); קובץ לא מציב פעמיים באותה נקודה בדיוק.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-spread2), תוקנה ע"י קלוד: הצבות מאותו קובץ נספרו כהתנגשות, תנאי ההצבה הכפולה לא הושג, כותרת משובשת.
'use strict';
const fs = require('fs');
const path = require('path');
const { makeTHREE } = require('./lab-fake-three');

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^\d+-.*\.js$/.test(f) && parseInt(f, 10) >= 84).sort();
const all = [];
let ok = 0;
for (const file of files) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  try {
    const THREE = makeTHREE([]);
    const defs = [];
    const YZW = { register(d) { defs.push(d); } };
    let cur = null;
    const window = { YZW_placeITM(g, E, N) {
      if (!Number.isFinite(E) || !Number.isFinite(N)) throw new Error(`E/N לא סופיים: ${E}, ${N}`);
      all.push({ file, E, N }); if (cur) cur.add(g); return g;
    } };
    new Function('THREE', 'YZW', 'window', src)(THREE, YZW, window);
    if (!defs.length) throw new Error('לא נרשם אדפטר');
    for (const d of defs) { const scene = new THREE.Group(); cur = scene; d.init({ scene }); }
    console.log('OK ' + file); ok++;
  } catch (e) { console.error('FAIL ' + file + ': ' + e.message); }
}
const conflicts = [];
for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
  const a = all[i], b = all[j], d = Math.hypot(a.E - b.E, a.N - b.N);
  if (a.file !== b.file && d > 0 && d < 0.5) conflicts.push(`${a.file} ↔ ${b.file}: ${d.toFixed(3)} מ'`);
  else if (a.file === b.file && a.E === b.E && a.N === b.N) conflicts.push(`${a.file}: הצבה כפולה ב-${a.E},${a.N}`);
}
if (conflicts.length) console.error('lab spread: ' + conflicts.length + ' התנגשויות\n' + conflicts.join('\n'));
else console.log(`lab spread: ${all.length} placements, ok`);
process.exit(!conflicts.length && ok === files.length && ok > 0 ? 0 : 1);
