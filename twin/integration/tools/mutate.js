#!/usr/bin/env node
/**
 * mutate.js — קומה 4 ("בדיקת הבדיקות"): מכניס באג מכוון, מריץ בדיקות node, ומוודא שלפחות אחת נכשלת.
 *   node twin/integration/tools/mutate.js [--only id,id] [--list]
 * יוצא 1 אם מוטציה כלשהי שרדה (אף בדיקה לא נכשלה). הקובץ תמיד משוחזר, גם בקריסה.
 * מוטציה מוחלת על integration/world בלבד; sync-copies --check הוא עצמו מוטציה נפרדת (desync).
 */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const T = path.resolve(__dirname, '..');            // twin/integration
const W = p => path.join(T, 'world', p);
const TOOLS = fs.readdirSync(__dirname).filter(f => /^test-.*\.js$/.test(f) && !/browser|e2e|playtest|a11y|budget-gate|-world\.js|hud-alt|hud-overlap|night-fixes|^test-mutation/.test(f));
const MUT = require('./mutations.json');
const args = process.argv.slice(2);
if (args.includes('--list')) { MUT.forEach(m => console.log(m.id, '-', m.why)); process.exit(0); }
const only = (args[args.indexOf('--only') + 1] || '').split(',').filter(Boolean);
const run = (cmd, a) => spawnSync(cmd, a, { cwd: path.resolve(T, '..'), encoding: 'utf8', timeout: 90000 });
let survivors = 0;
for (const m of MUT) {
  if (only.length && !only.includes(m.id)) continue;
  const file = W(m.file);
  const orig = fs.readFileSync(file, 'utf8');
  const n = orig.split(m.find).length - 1;
  if (n !== 1) { console.log(`שגיאה ${m.id}: find מופיע ${n} פעמים`); survivors++; continue; }
  let killer = null;
  try {
    fs.writeFileSync(file, orig.replace(m.find, () => m.replace));
    const list = m.tests ? m.tests.map(t => path.join(__dirname, t)) : TOOLS.map(t => path.join(__dirname, t));
    for (const t of list) { const r = run('node', [t]); if (r.status !== 0) { killer = path.basename(t); break; } }
    if (!killer && m.sync) { const r = run('node', [path.join(__dirname, 'sync-copies.js'), '--check']); if (r.status !== 0) killer = 'sync-copies --check'; }
  } finally { fs.writeFileSync(file, orig); }
  if (killer) console.log(`נתפס  ${m.id} ← ${killer}`); else if (m.known) console.log(`ידוע  ${m.id}: שרד בכוונה (${m.why})`); else { console.log(`שרד   ${m.id}: ${m.why}`); survivors++; }
}
process.exit(survivors ? 1 : 0);
