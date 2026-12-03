// כיסוי, הפעלת צילום, סיכום הבדל ו-zip של מצב ההשוואה למציאות: node integration/tools/test-compare-cov.js   (קוד יציאה 1 בכישלון)
// מסגרת: x מזרח, z דרום. כל המקרים בנויים ביד (ריבוע 10×10 שמרכזו 20 מ' צפונית למצלמה).
// שבירה מכוונת שנתפסת: תא לא נכון במעבר 0/360, חזית אחורית שנספרת, התעלמות מהסתרה, סף "נסרק טוב" שלא נאכף, CRC שגוי ב-zip.
'use strict';
const C = require('../world/js/comparecov.js'), cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const sq = (cx, cz, s) => [cx - s, cz - s, cx + s, cz - s, cx + s, cz + s, cx - s, cz + s];
const B = { id: 'b1', p: sq(0, -20, 5) }, cam0 = { x: 0, z: 0, heading: 0, hfov: 60 };

// ① תאים של 10°, כולל מעבר 0/360
ok(C.bin(0) === 0 && C.bin(9.99) === 0 && C.bin(10) === 1 && C.bin(359.9) === 35 && C.bin(360) === 0 && C.bin(-1) === 35, 'תאי כיוון: 0→0, 9.99→0, 10→1, 359.9→35, 360→0, −1→35');
{ // צילום לכיוון 0° עם שדה 40°: מרכזי התאים 345,355,5,15 בתוך ±20° → תאים 34,35,0,1
  const r = C.ring([{ x: 0, z: 0, heading: 0, hfov: 40 }], { x: 0, z: 0 }), on = r.map((v, i) => v ? i : -1).filter(i => i >= 0);
  ok(on.join() === '0,1,34,35', `צילום לצפון עם שדה 40° מכסה את התאים 34,35,0,1 משני צדי ה-0 (${on.join()})`);
  const far = C.ring([{ x: 6, z: 0, heading: 0, hfov: 40 }], { x: 0, z: 0 }), nearby = C.ring([{ x: 3, z: 4, heading: 90, hfov: 0 }], { x: 0, z: 0 });
  ok(far.every(v => !v) && nearby[9] === 1 && C.ringSummary(nearby).done === 1, 'צילום 6 מ\' מכאן לא נספר לטבעת; 5 מ\' בדיוק נספר; בלי שדה ראייה – רק התא של הכיוון');
  ok(C.ringMissingText(r).replace(/[\u2066\u2069]/g, '') === 'חסר: 20°–340°' && /כל הכיוונים/.test(C.ringMissingText(new Array(36).fill(1))) && /עוד לא/.test(C.ringMissingText(new Array(36).fill(0))), `טקסט החסר: "${C.ringMissingText(r)}"`); }
// ② צילום אוטומטי: ≥15° או ≥2 מ', לא יותר מאחד בשנייה
{ const L = { t: 10, heading: 350, x: 0, z: 0 };
  ok(C.autoReason(null, { t: 0, heading: 5, x: 0, z: 0 }) === 'first', 'בלי צילום קודם → מצלמים');
  ok(C.autoReason(L, { t: 11.5, heading: 5, x: 0, z: 0 }) === 'heading' && C.autoReason(L, { t: 11.5, heading: 4.9, x: 0, z: 0 }) === null, '350°→5° = 15° דרך ה-0 → מצלמים; 14.9° → לא');
  ok(C.autoReason(L, { t: 11.5, heading: 350, x: 1.2, z: 1.6 }) === 'move' && C.autoReason(L, { t: 11.5, heading: 350, x: 1.9, z: 0 }) === null, 'תזוזה של 2 מ\' → מצלמים; 1.9 מ\' → לא');
  ok(C.autoReason(L, { t: 10.9, heading: 100, x: 50, z: 0 }) === null && C.autoReason(L, { t: 11, heading: 100, x: 0, z: 0 }) === 'heading', 'פחות משנייה מהצילום הקודם → לא מצלמים, גם אם הכול השתנה');
  ok(C.autoReason(L, { t: 20, heading: NaN, x: 9, z: 9 }) === null, 'בלי כיוון תקין → לא מצלמים'); }
// ③ חזיתות: מהדרום רואים רק את החזית הדרומית, מ-15 מ' ובניצב (0°) → "טוב"
{ const es = C.edges(B.p), south = es.find(e => e.sector === 4), v = C.visible(cam0, [B]);
  ok(es.length === 4 && south && south.mz === -15 && Math.abs(south.nz - 1) < 1e-9 && es.map(e => e.sector).sort().join() === '0,2,4,6', 'ריבוע: 4 קירות, ניצבים החוצה לצפון/מזרח/דרום/מערב (גם כשסדר הקודקודים הפוך)');
  ok(C.edges(B.p.slice().reverse().reduce((a, _, i, r) => i % 2 ? a : a.concat([r[i + 1], r[i]]), [])).map(e => e.sector).sort().join() === '0,2,4,6', 'סדר קודקודים הפוך → אותם ניצבים');
  ok(v.length === 1 && v[0].edges.length === 1 && v[0].edges[0].i === south.i && v[0].edges[0].d === 15 && v[0].edges[0].inc === 0 && v[0].edges[0].q === 2 && v[0].edges[0].f === 1, `מהדרום נראית רק החזית הדרומית: 15 מ', 0° מהניצב, איכות 2 (${JSON.stringify(v[0] && v[0].edges)})`);
  ok(C.visible({ x: 0, z: 0, heading: 180, hfov: 60 }, [B]).length === 0, 'מביטים דרומה (הבניין מאחור) → שום חזית');
  // הסתרה: קיר של בניין אחר באמצע
  const wall = { id: 'w', p: [-8, -9, 8, -9, 8, -8, -8, -8] }, hid = C.visible(cam0, [B, wall]);
  ok(!hid.find(x => x.id === 'b1') && hid.find(x => x.id === 'w'), 'בניין באמצע מסתיר: החזית שמאחוריו לא נספרת, והמסתיר כן');
  // רחוק מדי / אלכסוני מדי
  const farB = { id: 'f', p: sq(0, -65, 5) }, vf = C.visible(cam0, [farB]), obl = C.visible({ x: 30, z: -14, heading: 270, hfov: 80 }, [B]);
  ok(vf.length === 1 && vf[0].edges[0].d === 60 && vf[0].edges[0].q === 1, 'חזית מ-60 מ\' → איכות 1 (חלקי), לא "טוב"');
  ok(C.visible(cam0, [{ id: 'x', p: sq(0, -95, 5) }]).length === 0, 'חזית מ-90 מ\' → לא נספרת בכלל');
  // מצלמה ממזרח (30,−14) מביטה מערבה: הקיר המזרחי ב-25.7 מ' ו-13° מהניצב → טוב; הקיר הדרומי ב-88° מהניצב → לא נספר
  const oe = obl.length ? obl[0].edges : [];
  ok(oe.length === 1 && oe[0].sector === 2 && oe[0].q === 2 && oe[0].inc === 13, `ממזרח: רק הקיר המזרחי (13° מהניצב); הדרומי, ב-88° מהניצב, לא נספר (${JSON.stringify(oe)})`); }
// ④ מצב בניין והרמז
{ const cov = new Map(), p = B.p, e = C.edges(p);
  let s = C.status(p, cov.get('b1')); ok(s.status === 'missing' && s.label === 'חסר' && s.hint === 'עוד לא צולם', 'בלי צילומים → חסר');
  C.accumulate(cov, C.visible(cam0, [B])); s = C.status(p, cov.get('b1'));
  ok(s.status === 'partial' && s.label === 'חלקי' && Math.abs(s.good - 0.25) < 1e-9 && /^חסרה החזית /.test(s.hint) && /צלם גם מהצד/.test(s.hint), `חזית אחת מארבע → חלקי (25% טוב), רמז: "${s.hint}"`);
  C.accumulate(cov, C.visible({ x: 20, z: -20, heading: 270, hfov: 60 }, [B])); s = C.status(p, cov.get('b1'));
  ok(s.status === 'partial' && Math.abs(s.good - 0.5) < 1e-9 && !/צלם גם מהצד/.test(s.hint), `שתי חזיתות (50%) – עדיין חלקי, מתחת לסף 60%: "${s.hint}"`);
  C.accumulate(cov, C.visible({ x: -20, z: -20, heading: 90, hfov: 60 }, [B])); s = C.status(p, cov.get('b1'));
  ok(s.status === 'good' && s.label === 'נסרק טוב' && Math.abs(s.good - 0.75) < 1e-9 && s.hint === 'חסרה החזית הצפונית' && s.minD === 15, `שלוש חזיתות (75% ≥ 60%) → נסרק טוב, ועדיין אומר מה חסר: "${s.hint}"`);
  const cf = new Map(); C.accumulate(cf, C.visible(cam0, [{ id: 'f', p: sq(0, -65, 5) }])); const sf = C.status(sq(0, -65, 5), cf.get('f'));
  ok(sf.status === 'partial' && /צלם מקרוב יותר/.test(sf.hint), `רק מרחוק → חלקי, רמז: "${sf.hint}"`);
  // הטוב ביותר נשמר: צילום רחוק אחרי קרוב לא מוריד איכות
  const c2 = new Map(); C.accumulate(c2, [{ id: 'b', edges: [{ i: 0, d: 10, f: 1, q: 2 }] }]); C.accumulate(c2, [{ id: 'b', edges: [{ i: 0, d: 70, f: 0.33, q: 1 }] }]);
  ok(c2.get('b').get(0).q === 2 && c2.get('b').get(0).d === 10 && c2.get('b').get(0).f === 1, 'צבירה שומרת את הטוב ביותר לכל קיר');
  const h = C.rayHit(cam0, [B, { id: 'far', p: sq(0, -60, 5) }]), miss = C.rayHit({ x: 0, z: 0, heading: 90 }, [B]);
  ok(h && h.b.id === 'b1' && Math.abs(h.d - 15) < 1e-9 && miss === null, 'קרן המבט: פוגעת בבניין הקרוב ב-15 מ\'; מזרחה – לא פוגעת'); void e; }
// ⑤ סיכום הבדל 3×3: תמונה אפורה 128 מול אותה תמונה עם תא אמצעי לבן (255) → רק התא האמצעי = 127·√3 = 219.97, ממוצע 24.4
{ const w = 6, h = 6, a = new Uint8ClampedArray(w * h * 4).fill(128), b = new Uint8ClampedArray(w * h * 4).fill(128);
  for (let y = 2; y < 4; y++) for (let x = 2; x < 4; x++) { const k = (y * w + x) * 4; b[k] = b[k + 1] = b[k + 2] = 255; }
  const d = C.diffGrid(a, b, w, h), same = C.diffGrid(a, a, w, h);
  ok(d.grid.length === 9 && d.grid[4] === 220 && d.grid.filter(v => v === 0).length === 8 && d.mean === 24.4 && same.mean === 0 && /לא מדד דיוק/.test(d.note), `הבדל רק בתא האמצעי: ${d.grid[4]} (חישוב יד 219.97), ממוצע ${d.mean}; תמונות זהות → 0; מסומן "${d.note}"`); }
// ⑥ zip: CRC ידוע ("123456789" → CBF43926), ופייתון (zipfile, מימוש עצמאי) קורא את הקבצים בחזרה ומאמת CRC
{ const enc = s => new TextEncoder().encode(s);
  ok(C.crc32(enc('123456789')) === 0xCBF43926, 'CRC-32 של "123456789" = CBF43926 (ערך הבדיקה התקני)');
  const bin = new Uint8Array(70000); for (let i = 0; i < bin.length; i++) bin[i] = (i * 31 + 7) & 255;
  const z = C.zip([{ name: 'captures.json', data: enc('{"a":1}'), date: new Date(2026, 11, 1, 12, 34, 56) }, { name: '000001_cam.jpg', data: bin }, { name: 'empty.txt', data: new Uint8Array(0) }]);
  const f = path.join(os.tmpdir(), 'yz-compare-' + process.pid + '.zip'); fs.writeFileSync(f, z);
  const pyScript = 'import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1])\nbad=z.testzip()\ni=z.getinfo("captures.json")\nprint(json.dumps({"bad":bad,"names":z.namelist(),"json":z.read("captures.json").decode(),"n":len(z.read("000001_cam.jpg")),"sum":sum(z.read("000001_cam.jpg"))%65521,"dt":list(i.date_time)}))';
  let py = null;
  for (const [cmd, pre] of [['python3', ['-c']], ['py', ['-I', '-X', 'utf8', '-c']], ['python', ['-c']]]) {
    const res = cp.spawnSync(cmd, [...pre, pyScript, f], { encoding: 'utf8' });
    if (res && res.status === 0 && res.stdout && res.stdout.trim()) { py = res; break; }
    if (!py) py = res;
  }
  fs.unlinkSync(f); let r = null; try { r = JSON.parse(py.stdout); } catch (e) { console.log(py && (py.stderr || py.error)); }
  let sum = 0; for (const v of bin) sum += v;
  ok(r && r.bad === null && r.names.join() === 'captures.json,000001_cam.jpg,empty.txt' && r.json === '{"a":1}' && r.n === 70000 && r.sum === sum % 65521 && r.dt.join() === '2026,12,1,12,34,56',
    `zipfile של פייתון קורא את ה-zip: 3 קבצים, CRC תקין, תוכן זהה, תאריך ${r && r.dt.join('-')}`); }
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
