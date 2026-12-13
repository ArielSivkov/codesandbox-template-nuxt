#!/usr/bin/env node
/* מסיר כפילויות כבישים מאותו סוג (שני סרטים זהים בנתיב אחד = Z-fighting) מקובצי האריחים.
 *   node fix-dups.js [--write]   (בלי --write: רק מדווח)
 * משתמש באותו זיהוי כמו check.js (≥80% מהאורך בתוך 1 מ', אורך ≥ 10 מ', סוג זהה). מסיר את הקצר (או המאוחר בשוויון). אידמפוטנטי. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const D = path.join(__dirname, '..', '..', 'world', 'data'), write = process.argv.includes('--write');
const CELL = 50;
function run(dir, write) {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json.gz')).sort(), J = new Map(), roads = [];
  for (const f of files) { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f)))); J.set(f, j);
    (j.rd || []).forEach((r, ri) => { let x = j.o[0], y = j.o[1]; const p = []; for (let i = 0; i < r.r.length; i += 2) { x += r.r[i] / 10; y += r.r[i + 1] / 10; p.push([x, y]); } if (p.length >= 2) roads.push({ f, ri, c: r.c, p, id: roads.length }); }); }
  const len = r => r.len ?? (r.len = r.p.reduce((s, v, i, A) => i ? s + Math.hypot(v[0] - A[i - 1][0], v[1] - A[i - 1][1]) : 0, 0));
  const g = new Map(); for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) { const [ax, ay] = r.p[i], [bx, by] = r.p[i + 1]; for (let a = Math.floor(Math.min(ax, bx) / CELL); a <= Math.floor(Math.max(ax, bx) / CELL); a++) for (let b = Math.floor(Math.min(ay, by) / CELL); b <= Math.floor(Math.max(ay, by) / CELL); b++) { const k = a + ',' + b; (g.get(k) || g.set(k, []).get(k)).push([r, i]); } }
  const segD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1e-9; let s = ((px - ax) * dx + (py - ay) * dy) / l; s = s < 0 ? 0 : s > 1 ? 1 : s; return Math.hypot(ax + dx * s - px, ay + dy * s - py); };
  const drop = new Set(), rm = [];
  for (const r of roads) { if (len(r) < 10 || drop.has(r)) continue; const sm = []; for (let i = 0; i < r.p.length - 1; i++) { const [ax, ay] = r.p[i], [bx, by] = r.p[i + 1], k = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2)); for (let s = 0; s < k; s++) sm.push([ax + (bx - ax) * s / k, ay + (by - ay) * s / k]); } sm.push(r.p[r.p.length - 1]);
    const cnt = new Map(); for (const [x, y] of sm) { const hit = new Set(); for (let a = Math.floor(x / CELL) - 1; a <= Math.floor(x / CELL) + 1; a++) for (let b = Math.floor(y / CELL) - 1; b <= Math.floor(y / CELL) + 1; b++) for (const [q, i] of g.get(a + ',' + b) || []) { if (q === r || q.c !== r.c || drop.has(q) || hit.has(q)) continue; if (segD(x, y, q.p[i][0], q.p[i][1], q.p[i + 1][0], q.p[i + 1][1]) <= 1.0) { hit.add(q); cnt.set(q, (cnt.get(q) || 0) + 1); } } }
    for (const [o, c] of cnt) { if (c / sm.length < 0.8 || len(o) < 0.5 * len(r)) continue; const loser = len(r) < len(o) || (len(r) === len(o) && r.id > o.id) ? r : o; drop.add(loser); rm.push(`${loser.f} #${loser.ri} c${loser.c} ${len(loser).toFixed(0)}m`); } }
  if (write) for (const f of new Set([...drop].map(r => r.f))) { const j = J.get(f), kill = new Set([...drop].filter(r => r.f === f).map(r => r.ri)); j.rd = j.rd.filter((_, i) => !kill.has(i)); fs.writeFileSync(path.join(dir, f), zlib.gzipSync(Buffer.from(JSON.stringify(j)), { level: 9 })); }
  return rm;
}
/* העיר נעולה: test-regional.js מוודא ש-data/tiles לא השתנה ביחס ל-git, לכן העיר רק מדווחת (גם עם --write) */
for (const [lbl, dir] of [['city', path.join(D, 'tiles', 'v')], ['region', path.join(D, 'regions', 'south-coast', 'tiles', 'v')]]) { const rm = run(dir, lbl === 'region' && write); console.log(lbl, rm.length, write && lbl === 'region' ? 'removed' : 'would remove', rm.join('; ')); }
