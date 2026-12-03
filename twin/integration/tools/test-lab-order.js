// בדיקת סדר לאדפטרי lab 84+: order שנרשם = קידומת שם הקובץ, id מתחיל ב-"lab-" וייחודי, ו"משוער" מופיע בשלוש שורות הכותרת הראשונות (91, 92 – בשורה 3).
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-order-prefix), תוקנה ע"י קלוד: window לא הועבר לקוד הנטען, id שאינו מחרוזת הפיל את הבדיקה, נוספה שורת כותרת.
'use strict';
const fs = require('fs');
const path = require('path');
const { makeTHREE } = require('./lab-fake-three');

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^\d+-.*\.js$/.test(f) && parseInt(f, 10) >= 84 && f !== '93-iriya-scan-cloud.js').sort();
const ids = new Map();
let problems = 0;
const bad = (msg) => { console.error('FAIL ' + msg); problems++; };
for (const file of files) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  const expected = parseInt(file, 10);
  if (!src.split("\n").slice(0, 3).join(" ").includes("משוער")) bad(`${file}: אין "משוער" בשורות 1–3`);
  try {
    const THREE = makeTHREE([]);
    const defs = [];
    const YZW = { register(d) { defs.push(d); } };
    const window = { YZW_placeITM(g) { return g; } };
    new Function('THREE', 'YZW', 'window', src)(THREE, YZW, window);
    if (!defs.length) { bad(`${file}: לא נרשם אדפטר`); continue; }
    for (const d of defs) {
      if (d.order !== expected) bad(`${file}: order ${d.order} ≠ קידומת ${expected}`);
      if (typeof d.id !== 'string' || !d.id.startsWith('lab-')) bad(`${file}: id "${d.id}" לא מתחיל ב-lab-`);
      else if (ids.has(d.id)) bad(`${file}: id "${d.id}" כבר נרשם ב-${ids.get(d.id)}`);
      else ids.set(d.id, file);
    }
  } catch (e) { bad(`${file}: ${e.message}`); }
}
console.log(`lab order: ${files.length} files, ${problems} problems`);
process.exit(problems > 0 ? 1 : 0);
