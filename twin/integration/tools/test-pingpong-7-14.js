#!/usr/bin/env node
// לוח GAME27_PINGPONG: #7 (משואות המשימה מוסתרות מקרוב, כמו הקונוס ב-68) ו-#14 (סיווג תעשייה + בדיקת כביש חוזרת בתפרי אריחים).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const W = path.join(__dirname, '..', 'world');
let fail = 0;
const t = (name, fn) => { try { fn(); console.log('✔ ' + name); } catch (e) { fail++; console.log('✘ ' + name + ': ' + e.message); } };

const m60 = require(path.join(W, 'adapters', '60-missions-and-avatar-style.js'));
t('#7 משואה במרחק 40 מ׳ מהולך רגל מוסתרת', () => assert.strictEqual(m60.beaconHiddenNear({ x: 0, y: 1.7, z: 0 }, 40, 0, 0), true));
t('#7 משואה במרחק 200 מ׳ נשארת', () => assert.strictEqual(m60.beaconHiddenNear({ x: 0, y: 1.7, z: 0 }, 200, 0, 0), false));
t('#7 מלמעלה (רחפן 80 מ׳) המשואה נשארת סימון', () => assert.strictEqual(m60.beaconHiddenNear({ x: 0, y: 80, z: 0 }, 10, 0, 0), false));
t('#7 קלט חסר לא מסתיר', () => { assert.strictEqual(m60.beaconHiddenNear(null, 0, 0, 0), false); assert.strictEqual(m60.beaconHiddenNear({ x: NaN, z: 0 }, 0, 0, 0), false); });
const src60 = fs.readFileSync(path.join(W, 'adapters', '60-missions-and-avatar-style.js'), 'utf8');
t('#7 60 ו-68 רצים late (אחרי מצב המצלמה, אחרת ההסתרה נמדדת מול מצלמת הפריים הקודם)', () => {
  assert.strictEqual(m60.ADAPTER_SPEC.late, true);
  assert.ok(/order: 68,\s*late: true/.test(fs.readFileSync(path.join(W, 'adapters', '68-step-ecosystem-bridge.js'), 'utf8')));
});
t('#7 עדכון המטריצות רק כשהמסכה משתנה (לא בכל פריים)', () => assert.ok(/mask !== S\.hiddenKey/.test(src60)));

const wsrc = fs.readFileSync(path.join(W, 'js', 'world.js'), 'utf8');
t('#14 b.a>2500 מסווג תעשייה רק כש-_g !== \'p\'', () => {
  assert.ok(/_g !== 'p' && b\.a > 2500 && b\.f <= 3/.test(wsrc));
  assert.ok(wsrc.indexOf("const ind =") > wsrc.indexOf("const _g ="), 'ind חייב להיות מחושב אחרי _g');
  assert.strictEqual((wsrc.match(/const ind =/g) || []).length, 1);
});
t('#14 עצים ועמודים בתפר נבדקים שוב מול roadClear', () => {
  assert.ok(/W\.nearSeam\(x, z, 15\) && !W\.roadClear\(x, z, 0\.8\)/.test(wsrc), 'עצים');
  assert.ok(/W\.nearSeam\(p\.x, p\.z, 15\) && !W\.roadClear\(p\.x, p\.z, 0\.3\)/.test(wsrc), 'עמודים');
});
// nearSeam עצמה: מחלצים את הגוף ומריצים עם TILE/OX/OY מדומים
t('#14 nearSeam: 10 מ׳ מהתפר כן, מרכז האריח לא', () => {
  const body = wsrc.match(/W\.nearSeam = function \(x, z, m\) \{([\s\S]*?)\n\};/)[1];
  const fn = new Function('W', 'TILE', 'return function (x, z, m) {' + body + '};');
  const Wm = { OX: 0, OY: 0 }, ns = fn(Wm, 1000);
  assert.strictEqual(ns(10, -500, 15), true);
  assert.strictEqual(ns(500, -500, 15), false);
  assert.strictEqual(ns(995, -500, 15), true);
  assert.strictEqual(ns(500, -1, 15), true);
  assert.strictEqual(ns(NaN, 0, 15), false);
});

// סבבים 22–24 (Antigravity, אומתו בדפדפן 13.12)
const hostSrc = fs.readFileSync(path.join(W, 'host', 'host.js'), 'utf8');
t('#22 שגיאה בקובץ adapters/lab/NN-x.js מבודדת את תוסף lab-x (ולא מחפשת "lab")', () => {
  const re = /\/adapters\/lab\/(?:\d+-)?([\w-]+)\.js/;
  assert.ok(hostSrc.includes(String(re)), 'הענף של lab קיים ב-host.js');
  const m = 'https://x/world/adapters/lab/72-givat-yona-water-towers.js'.match(re);
  assert.strictEqual(m[1], 'givat-yona-water-towers');
  assert.ok(m[1].endsWith('lab-water-towers'.slice(4)));
});
t('#23 mapi-bridge נרשם גם כשנטען לפני host.js (DOMContentLoaded)', () => {
  const ms = fs.readFileSync(path.join(W, 'js', 'mapi-bridge.js'), 'utf8');
  assert.ok(/addEventListener\('DOMContentLoaded', regMapi\)/.test(ms));
  const html = fs.readFileSync(path.join(W, 'index.html'), 'utf8');
  assert.ok(html.indexOf('js/mapi-bridge.js') < html.indexOf('host/host.js'), 'הסדר עדיין מוקדם – לכן הדחייה נחוצה');
});
t('#24 placeBtn כותב מיקום רק כשהשתנה', () => assert.ok(/k !== S\.btnPos/.test(fs.readFileSync(path.join(W, 'adapters', '46-regional.js'), 'utf8'))));
if (fail) { console.log('נכשלו ' + fail); process.exit(1); }
console.log('עבר: #7, #14 וסבבים 22–24');
