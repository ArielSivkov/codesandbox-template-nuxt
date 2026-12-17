#!/usr/bin/env node
/* שכבת הכבישים הארצית (47-national-roads.js + data/national/israel_roads_v1.json): לוגיקה טהורה + עקביות מול כבישי האזור. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), assert = require('assert');
const W = path.join(__dirname, '..', '..', 'world'), ITM = require(path.join(W, 'js', 'itm.js')), OFF = ITM.SAMPLE_OFFSET, { core } = require(path.join(W, 'adapters', '47-national-roads.js'));
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// קידוד/פענוח/פישוט
{ const p = [[200000.4, 600000.6], [200100, 600050], [200200, 600000], [200300.2, 600100]], d = core.decode(core.encode(p));
  ok(d.length === 4 && Math.abs(d[3][0] - 200300) <= 1 && Math.abs(d[3][1] - 600100) <= 1, 'קידוד דלתאות');
  const s = core.simplify([[0, 0], [50, 0.5], [100, 0], [150, 40]], 5); ok(s.length === 3 && s[1][0] === 100, 'פישוט שומר פינה ומוחק קו ישר'); }
// הנתונים
const D = JSON.parse(fs.readFileSync(path.join(W, 'data', 'national', 'israel_roads_v1.json'), 'utf8'));
ok(D.v === 1 && D.frame === 'real' && D.roads.length > 20000, 'מבנה וספירה');
for (const r of D.roads) { const p = core.decode(r.r); ok(p[0][0] > 50000 && p[0][0] < 330000 && p[0][1] > 350000 && p[0][1] < 850000, 'בתחום ITM ישראל'); }
ok(D.roads.some(r => r.ref === '4') && D.roads.some(r => r.ref === '41'), 'כביש 4 ו-41 קיימים');
// עקביות מול כבישי האזור (מסגרת דגימה): אחוז קטעים בתוך 15 מ' מכביש אזורי
const reg = [], dir = path.join(W, 'data', 'regions', 'south-coast', 'tiles', 'v');
for (const f of fs.readdirSync(dir)) { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f)))); for (const r of j.rd || []) { let x = j.o[0], y = j.o[1]; const p = []; for (let i = 0; i < r.r.length; i += 2) { x += r.r[i] / 10; y += r.r[i + 1] / 10; p.push([x, y]); } reg.push(p); } }
const C = 50, idx = new Map(); reg.forEach(p => { for (let i = 0; i < p.length - 1; i++) { const k = Math.floor(p[i][0] / C) + ',' + Math.floor(p[i][1] / C); (idx.get(k) || idx.set(k, []).get(k)).push([p, i]); } });
const near = (x, y) => { let b = 1e9; for (let a = -3; a <= 3; a++) for (let e = -3; e <= 3; e++) for (const [p, i] of idx.get((Math.floor(x / C) + a) + ',' + (Math.floor(y / C) + e)) || []) { const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l = dx * dx + dy * dy || 1e-9; let s = ((x - p[i][0]) * dx + (y - p[i][1]) * dy) / l; s = Math.max(0, Math.min(1, s)); b = Math.min(b, Math.hypot(p[i][0] + dx * s - x, p[i][1] + dy * s - y)); } return b; };
const bb = [153492, 607242, 181492, 639242], share = {};
for (const r of D.roads) { if (!/^(4|41|40|35)$/.test(r.ref)) continue; for (const [E, N] of core.decode(r.r)) { const [x, y] = core.toSample(E, N, OFF); if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) continue; const s = share[r.ref] = share[r.ref] || [0, 0]; s[1]++; if (near(x, y) <= 15) s[0]++; } }
const pc = k => share[k][0] / share[k][1];
ok(pc('41') >= 0.85 && pc('40') >= 0.85 && pc('35') >= 0.8 && pc('4') >= 0.7, 'כבישים ארציים מתיישבים על כבישי האזור: ' + JSON.stringify(Object.fromEntries(Object.entries(share).map(([k, v]) => [k, +(v[0] / v[1]).toFixed(2)]))));
// segmentsNear
const segs = core.segmentsNear(D.roads, OFF, 166000, 633000, 5000, 5000); ok(segs.length > 10 && segs.length <= 5000, 'segmentsNear סביב אשדוד');
console.log('✓ test-national-roads: ' + n + ' בדיקות עברו (' + D.roads.length + ' כבישים)');
