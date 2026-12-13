#!/usr/bin/env node
/* test-guards-r4b.js — מוטציות ששרדו בסבבים 17-21: בדיקת מארח מקומי (02-security-and-unhang) ופנסים ברצועת תפר האריחים (procgen).
 * הרצה: node twin/integration/tools/test-guards-r4b.js */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const WD = path.join(__dirname, '..', 'world');
let fails = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };

const S = require(path.join(WD, 'adapters', '02-security-and-unhang-fixes.js'));
const L = h => ({ hostname: h, href: 'http://' + h + '/' });
ok(S.isLocalHostPage(L('localhost')) && S.isLocalHostPage(L('127.0.0.1')) && S.isLocalHostPage(L('[::1]')), 'localhost / 127.0.0.1 / [::1] = דף מקומי');
ok(!S.isLocalHostPage(L('world.esh27.com')) && !S.isLocalHostPage(L('localhost.evil.example')) && !S.isLocalHostPage(null), 'דף חיצוני / מתחזה / null אינו מקומי');
ok(S.isLocalTargetUrl('http://127.0.0.1:8612/x', L('localhost')) && S.isLocalTargetUrl('ws://localhost:1/', L('localhost')), 'יעד מקומי מדף מקומי מותר');
ok(!S.isLocalTargetUrl('https://evil.example/x', L('localhost')) && !S.isLocalTargetUrl('http://localhost.evil.example/', L('localhost')), 'יעד חיצוני מדף מקומי נדחה');
ok(!S.isLocalTargetUrl('http://127.0.0.1/x', L('world.esh27.com')), 'דף חיצוני לא מקבל יעד מקומי');
ok(!S.isLocalTargetUrl('file:///etc/passwd', L('localhost')) && !S.isLocalTargetUrl('', L('localhost')), 'file: וריק נדחים');

// procgen: אף פנס לא בתוך EDGE_M=5.35 מ' מקצה האריח (האריח לא רואה את אספלט השכן; 3 פנסים ב-v0.7.0)
const PG = require(path.join(WD, 'mods', 'procgen', 'js', 'procgen.js'));
const readJ = f => { const b = fs.readFileSync(f); return JSON.parse((b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).toString()); };
const rules = readJ(path.join(WD, 'mods', 'procgen', 'data', 'style_rules.json'));
const TD = path.join(WD, 'data', 'tiles', 'v');
let lamps = 0, near = 0, tiles = 0;
for (const f of fs.readdirSync(TD).filter(n => n.endsWith('.json.gz'))) {
  const out = PG.generateTile(readJ(path.join(TD, f)), rules, {}); tiles++;
  for (const k of ['lamp_curved_led', 'lamp_led_white', 'lamp_ornate_red_double']) {
    const d = out.kinds[k] && out.kinds[k].data; if (!d) continue;
    for (let i = 0; i < d.length; i += 6) { lamps++; const x = d[i], y = d[i + 1]; if (x < 5.35 || y < 5.35 || x > 1000 - 5.35 || y > 1000 - 5.35) near++; }
  }
}
ok(tiles > 0 && lamps > 100, `נבדקו ${lamps} פנסים ב-${tiles} אריחים`);
ok(near === 0, `0 פנסים ברצועת 5.35 מ' מקצה האריח (נמצאו ${near})`);
console.log(fails ? `נכשלו ${fails}` : 'כל בדיקות סבב 4ב עברו');
process.exit(fails ? 1 : 0);
