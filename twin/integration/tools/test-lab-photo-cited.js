// דוח: האם כל אדפטר lab של הארז / גבעת יונה מציין בשלוש השורות הראשונות את הצילום שממנו נבנה. דוח בלבד (יוצא 0).
// טיוטת qwen2.5-coder (מודל ענן, t:test-lab-photo-cited), נבדק ע"י קלוד – התקבל כמעט כמו שהוא.
'use strict';
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '../world/adapters/lab/');
let cited = 0, uncited = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js') && (f.includes('haerez') || f.includes('givat-yona')))) {
  const head = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').slice(0, 3).join('\n');
  if (/צילו[םמ]|photo|\.jpg/i.test(head)) cited++; else { uncited++; console.warn(`⚠ ${f}: לא מציין צילום`); }
}
console.log(`עם צילום: ${cited} · בלי: ${uncited}`);
