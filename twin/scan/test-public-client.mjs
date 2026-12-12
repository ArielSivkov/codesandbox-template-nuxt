// בדיקות צד לקוח של מצב ציבורי: node twin/scan/test-public-client.mjs
import fs from 'node:fs';
import vm from 'node:vm';
let fail = 0; const check = (ok, m) => { console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) fail++; };
const html = fs.readFileSync(new URL('./scan_esh27_v3.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const m = html.match(/\/\/ <public-mode>([\s\S]*?)\/\/ <\/public-mode>/);
check(!!m, 'בלוק public-mode קיים');
const ctx = vm.createContext({ URLSearchParams });
vm.runInContext(m[1] + '\nthis.api={parseScanHint,publicDims,hasPublicConsent,givePublicConsent,PUBLIC_MAX_EDGE,PUBLIC_JPEG_Q};', ctx);
const A = ctx.api;
let h = A.parseScanHint('?at=181234.5,623456.2&hd=370');
check(h && h.itm.e === 181235 && h.itm.n === 623456 && h.hd === 10, 'hint: ITM + כיוון (370 → 10)');
check(A.parseScanHint('?at=1,2') === null, 'hint: ITM מחוץ לטווח נדחה');
check(A.parseScanHint('?at=abc&hd=x') === null && A.parseScanHint('') === null, 'hint: זבל/ריק → null');
check(A.parseScanHint('?hd=-90').hd === 270, 'hint: כיוון שלילי מנורמל');
let d = A.publicDims(4000, 3000, 1600); check(d.w === 1600 && d.h === 1200, 'dims: 4000x3000 → 1600x1200');
d = A.publicDims(800, 600, 1600); check(d.w === 800 && d.h === 600, 'dims: קטן לא מוגדל');
const store = (() => { const o = {}; return { getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = v; } }; })();
check(A.hasPublicConsent(store) === false, 'הסכמה: בהתחלה אין');
A.givePublicConsent(store, '2026-12-12T00:00:00Z'); check(A.hasPublicConsent(store) === true, 'הסכמה: נשמרת (חד-פעמי)');
check(A.hasPublicConsent({ getItem() { throw new Error('x'); } }) === false, 'הסכמה: אחסון חסום → false בלי קריסה');
// מבנה הדף: מסך הסכמה בעברית RTL, מספר הטלפון היחיד המותר, מפתח = אין מסך
check(/id="publicConsent"[\s\S]*050-252-5066/.test(html), 'מסך הסכמה כולל 050-252-5066');
check((html.match(/\b0\d{1,2}-\d{7}\b/g) || []).filter((x) => x !== '050-252-5066').length === 0, 'אין מספר טלפון אחר בדף');
check(/const|var PUBLIC_MODE = !AUTH_KEY/.test(html) && /!PUBLIC_MODE \|\| hasPublicConsent/.test(html), 'מפתח → PUBLIC_MODE כבוי (בלי מסך הסכמה)');
check(/meta\.public = \{[^}]*needsBlur: 1/.test(html), 'צילום ציבורי מסומן needsBlur=1');
// תחביר הסקריפט
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((x) => x[1]);
let syntaxOk = true; for (const s of scripts) { try { new vm.Script(s); } catch (e) { syntaxOk = false; console.log(e.message); } }
check(scripts.length > 0 && syntaxOk, 'תחביר ה-JS שבדף תקין (' + scripts.length + ' סקריפטים)');
process.exit(fail ? 1 : 0);
