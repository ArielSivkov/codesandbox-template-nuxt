#!/usr/bin/env node
/* dedupeRoads (world.js) על אריחי העיר האמיתיים: בדיוק 2 כבישים מוסרים, ושניהם באריח 164_632; אידמפוטנטי. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), assert = require('assert'), vm = require('vm');
const W = path.join(__dirname, '..', '..', 'world'), src = fs.readFileSync(path.join(W, 'js', 'world.js'), 'utf8');
const a = src.indexOf('function dedupeRoads'), b = src.indexOf('function decodeRoads');
assert.ok(a > 0 && b > a, 'dedupeRoads לא נמצאה');
const dedupeRoads = vm.runInNewContext('(' + src.slice(a, b).trim().replace(/^function dedupeRoads/, 'function') + ')', { Math, Set });
let removed = 0; const where = [];
for (const f of fs.readdirSync(path.join(W, 'data', 'tiles', 'v'))) {
  const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(W, 'data', 'tiles', 'v', f)))), rs = [];
  for (const r of j.rd || []) { const p = []; let x = 0, y = 0; for (let i = 0; i < r.r.length; i += 2) { x += r.r[i] / 10; y += r.r[i + 1] / 10; p.push(x, -y); } if (p.length >= 4) rs.push({ c: r.c, p }); }
  const o = dedupeRoads(rs); if (o.length !== rs.length) { removed += rs.length - o.length; where.push(f); } assert.strictEqual(dedupeRoads(o).length, o.length, 'אידמפוטנטי');
}
assert.strictEqual(removed, 2, 'נמצאו ' + removed); assert.deepStrictEqual(where, ['164_632.json.gz']);
console.log('✓ test-dedupe: 2 כפילויות הוסרו בטעינה (164_632), data/tiles לא שונה');
