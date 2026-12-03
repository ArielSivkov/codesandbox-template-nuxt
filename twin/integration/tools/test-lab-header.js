// בדיקת שורות הכותרת של קבצי המעבדה: עברית תקינה, בלי אותיות משפות אחרות שמודלי הענן מערבבים
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-header), תוקן ע"י קלוד (ההודעות היו בערבית/עברית מעורבת; נוספו קירילית, קוריאנית, סינית ווייטנאמית).
'use strict';
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^\d+-.*\.js$/.test(f) && parseInt(f, 10) >= 84 && f !== '93-iriya-scan-cloud.js').sort();
// ערבית, קירילית, האנגול, CJK, ואותיות לטיניות עם סימני ניקוד וייטנאמיים
const FOREIGN = /[؀-ۿЀ-ӿ가-힯ᄀ-ᇿ぀-ヿ一-鿿Ạ-ỿĐđ]/;
let problems = 0;
const bad = (msg) => { console.error('FAIL ' + msg); problems++; };

for (const file of files) {
  const lines = fs.readFileSync(path.join(dir, file), 'utf8').split('\n');
  if (!/^\/\/ .*[א-ת]{3,}/.test(lines[0])) bad(`${file}: השורה הראשונה לא מתחילה ב-'// ' או בלי מילה עברית`);
  const head = lines.slice(0, 3).join('\n');
  if (FOREIGN.test(head)) bad(`${file}: בשורות 1–3 יש אותיות משפה אחרת (${head.match(FOREIGN)[0]})`);
  if (/�/.test(head)) bad(`${file}: בשורות 1–3 יש תו פגום (U+FFFD)`);
  // גם בהערות בגוף הקובץ
  lines.forEach((l, i) => { const c = l.indexOf('//') >= 0 ? l.slice(l.indexOf('//')) : (l.match(/\/\*.*?\*\//g) || []).join(' '); if (i > 2 && FOREIGN.test(c)) bad(`${file}:${i + 1}: הערה עם אותיות משפה אחרת`); });
}

console.log(`lab header: ${files.length} files, ${problems} problems`);
process.exit(problems > 0 ? 1 : 0);
