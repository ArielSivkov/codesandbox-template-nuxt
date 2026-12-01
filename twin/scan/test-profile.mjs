// בדיקת פרופיל הצילום המרוחק (v3.2.0): רשימת שדות סגורה, טווחים, קלט עוין, סוד מנהל נפרד, גרסאות ב-D1,
// ושהבודק שבדף זהה לזה שבוורקר (ב---break בדיקת הזהות מושמטת, כדי שכל שבירה תיתפס בבדיקה שלה). מריצים: node twin/scan/test-profile.mjs   |   --break לשבירות מכוונות
import fs from 'node:fs';
import { makeD1, loadWorker } from './test-d1-shim.mjs';
const KEY = 'K12345678', USER = 'SHAUNKEY_abcdef12', ADMIN = 'ADMIN_secret_0123456789abcdef';
const block = (src) => { const m = /\/\/ PROFILE-SANITIZER-BEGIN[\s\S]*?\/\/ PROFILE-SANITIZER-END/.exec(src); return m ? m[0] : ''; };
const norm = (s) => s.split('\n').map((l) => l.trim()).join('\n');
const GOOD = { id: 'exp-01', capture: { path: 'photo', width: 3840, height: 2160, photoMaxEdge: 4096, jpegQuality: 0.92, oversize: 'chunk' },
  trigger: { type: 'burst', burstSeconds: 2, burstFps: 5, burstEveryMs: 6000 }, camera: { focusMode: 'continuous', exposureCompensation: -0.5, zoom: 1, torch: false } };

async function suite(mutate, quiet, skipSame) {
  const failed = [];
  const check = (ok, m) => { if (!quiet) console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) failed.push(m); };
  const wsrcRaw = fs.readFileSync(new URL('./worker_v3.js', import.meta.url), 'utf8');
  const wsrc = mutate ? mutate(wsrcRaw) : wsrcRaw;
  const html = fs.readFileSync(new URL('./scan_esh27_v3.html', import.meta.url), 'utf8');
  if (!skipSame) check(block(wsrc).length > 1500 && norm(block(wsrc)) === norm(block(html)), 'הבודק בדף זהה לבודק בוורקר (אותו קוד בשני הצדדים)');
  const sanitize = new Function(block(wsrc) + '\nreturn sanitizeProfile;')();
  const ok = (p) => sanitize(p).ok, errs = (p) => sanitize(p).errors.join(',');

  let r = sanitize(GOOD);
  check(r.ok && JSON.stringify(r.profile) === JSON.stringify(GOOD) && r.dropped.length === 0, 'פרופיל תקין עובר בלי שינוי');
  r = sanitize({ ...GOOD, note: '<script>alert(1)</script>', uploadUrl: 'https://evil.example/x', capture: { ...GOOD.capture, endpoint: 'https://evil.example', onload: 'fetch(1)' } });
  check(r.ok && !('note' in r.profile) && !('uploadUrl' in r.profile) && !('endpoint' in r.profile.capture) && r.dropped.slice().sort().join() === 'capture.endpoint,capture.onload,note,uploadUrl', 'שדות לא מוכרים (כתובת, סקריפט, הערה) נזרקים: ' + r.dropped.join(', '));
  r = sanitize(JSON.parse('{"id":"x","__proto__":{"polluted":1},"constructor":{"prototype":{"p":1}},"capture":{"__proto__":{"path":"photo"},"jpegQuality":0.9}}'));
  check(r.ok && ({}).polluted === undefined && Object.keys(r.profile.capture).join() === 'jpegQuality' && r.dropped.includes('__proto__') && r.dropped.includes('constructor'), '__proto__ / constructor לא מזהמים ולא עוברים');
  const bad = [
    ['מחוץ לטווח: jpegQuality 1.5', { id: 'a', capture: { jpegQuality: 1.5 } }], ['מחוץ לטווח: jpegQuality 0.1', { id: 'a', capture: { jpegQuality: 0.1 } }],
    ['רוחב 100000', { id: 'a', capture: { width: 100000 } }], ['רוחב לא שלם', { id: 'a', capture: { width: 1920.5 } }], ['מספר כמחרוזת', { id: 'a', capture: { width: '1920' } }],
    ['NaN', { id: 'a', camera: { zoom: NaN } }], ['Infinity', { id: 'a', camera: { zoom: Infinity } }], ['זום 50', { id: 'a', camera: { zoom: 50 } }],
    ['torch כמחרוזת', { id: 'a', camera: { torch: 'yes' } }], ['focusMode לא מוכר', { id: 'a', camera: { focusMode: 'javascript:alert(1)' } }],
    ['path לא מוכר', { id: 'a', capture: { path: 'upload-elsewhere' } }], ['סעיף שאינו אובייקט', { id: 'a', capture: [1, 2] }], ['סעיף null', { id: 'a', camera: null }],
    ['בלי id', { capture: { jpegQuality: 0.9 } }], ['id עם רווחים וסימנים', { id: 'a b<script>' }], ['id ארוך', { id: 'x'.repeat(41) }], ['id מספר', { id: 7 }],
    ['טריגר בלי type', { id: 'a', trigger: { meters: 3 } }], ['distance בלי meters', { id: 'a', trigger: { type: 'distance' } }],
    ['time מהיר מדי (100ms)', { id: 'a', trigger: { type: 'time', ms: 100 } }],
    ['רצף 4 שניות', { id: 'a', trigger: { type: 'burst', burstSeconds: 4, burstFps: 5, burstEveryMs: 60000 } }],
    ['רצף שמציף (30 תמונות כל 3 ש׳)', { id: 'a', trigger: { type: 'burst', burstSeconds: 3, burstFps: 10, burstEveryMs: 3000 } }],
    ['רצפים חופפים בזמן', { id: 'a', trigger: { type: 'burst', burstSeconds: 3, burstFps: 1, burstEveryMs: 2000 } }],
    ['לא אובייקט: מחרוזת', 'photo'], ['לא אובייקט: מערך', [GOOD]], ['null', null], ['גדול מדי', { id: 'a', junk: 'x'.repeat(5000) }]
  ];
  const passed = bad.filter(([, p]) => ok(p)).map(([n]) => n);
  check(passed.length === 0, bad.length + ' פרופילים פגומים/עוינים נפסלים כולם' + (passed.length ? ' — עברו בטעות: ' + passed.join(' | ') : ''));
  check(ok({ id: 'd', trigger: { type: 'distance', meters: 2 } }) && ok({ id: 'a', trigger: { type: 'angle', degrees: 15 } }) && ok({ id: 't', trigger: { type: 'time', ms: 500 } }) && ok({ id: 'only-id' }), 'כל סוגי הטריגר התקינים עוברים (מרחק / זווית / זמן / רצף / רק id)');
  check(errs({ id: 'a', capture: { jpegQuality: 2 }, camera: { zoom: 0 } }) === 'capture.jpegQuality,camera.zoom', 'השגיאה אומרת איזה שדה נפסל');

  // ---- הוורקר: GET במפתח העלאה, POST רק בסוד המנהל ----
  const w = await loadWorker(mutate), d1 = makeD1();
  const env = { __TEST_HTML: '<html>scan</html>', __TEST_SW: '/*sw*/', SCAN_KEY: KEY, USER_KEYS: JSON.stringify({ shaun: USER }), PROFILE_ADMIN_KEY: ADMIN, DB: d1.DB };
  const R = (p, o = {}, e = env) => w.fetch(new Request('https://scan.esh27.com' + p, o), e);
  const post = (body, h, e) => R('/api/profile', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: h }, e);
  let res = await R('/api/profile'); check(res.status === 401, 'GET פרופיל בלי מפתח → 401');
  res = await R('/api/profile', { headers: { 'X-Key': KEY } }); let j = await res.json();
  check(res.status === 200 && j.active === false && j.limits.inlineMaxBytes === 1800000 && j.limits.maxFrameBytes === 24000000, 'אין פרופיל שמור → active:false + גבולות הגודל');
  const count = () => d1.raw.prepare('SELECT count(*) AS n FROM scan_profiles').get().n;
  const tries = [['בלי שום מפתח', {}], ['מפתח העלאה ב-X-Key', { 'X-Key': KEY }], ['מפתח העלאה ב-X-Admin-Key', { 'X-Admin-Key': KEY }], ['מפתח אישי ב-X-Admin-Key', { 'X-Admin-Key': USER }], ['סוד שגוי', { 'X-Admin-Key': ADMIN.slice(0, -1) + 'X' }]];
  const codes = [];
  for (const [, h] of tries) codes.push((await post(GOOD, h)).status);
  check(codes.every((c) => c === 403) && count() === 0, 'POST פרופיל נדחה (403) ולא נשמר: ' + tries.map((t) => t[0]).join(' / '));
  const LONG = 'UPLOADKEY_long_0123456789abcdef', LONGU = 'SHAUNKEY_long_0123456789abcdef'; // ארוכים מספיק כדי שרק הזהות תפסול
  res = await post(GOOD, { 'X-Admin-Key': LONG }, { ...env, SCAN_KEY: LONG, PROFILE_ADMIN_KEY: LONG });
  check(res.status === 503 && (await res.json()).code === 'ADMIN_NOT_CONFIGURED' && count() === 0, 'סוד מנהל זהה למפתח ההעלאה → 503, לא מתקבל');
  res = await post(GOOD, { 'X-Admin-Key': LONGU }, { ...env, USER_KEYS: JSON.stringify({ shaun: LONGU }), PROFILE_ADMIN_KEY: LONGU });
  check(res.status === 503 && count() === 0, 'סוד מנהל זהה למפתח אישי → 503');
  res = await post(GOOD, { 'X-Admin-Key': 'short' }, { ...env, PROFILE_ADMIN_KEY: 'short' });
  check(res.status === 503 && count() === 0, 'סוד מנהל קצר (או חסר) → 503');
  res = await post({ id: 'a', capture: { jpegQuality: 7 } }, { 'X-Admin-Key': ADMIN }); j = await res.json();
  check(res.status === 400 && j.code === 'PROFILE_INVALID' && j.errors.join() === 'capture.jpegQuality' && count() === 0, 'סוד נכון + פרופיל פגום → 400 עם שם השדה, לא נשמר');
  res = await post('{not json', { 'X-Admin-Key': ADMIN }); check(res.status === 400, 'JSON שבור → 400');
  res = await post(JSON.stringify({ id: 'a', pad: 'x'.repeat(5000) }), { 'X-Admin-Key': ADMIN }); check(res.status === 400 && count() === 0, 'גוף גדול מ-4096 תווים → 400');
  res = await post({ ...GOOD, evil: 'x' }, { 'X-Admin-Key': ADMIN }); j = await res.json();
  check(res.status === 200 && j.version === 1 && j.id === 'exp-01' && j.dropped.join() === 'evil' && !/evil/.test(d1.raw.prepare('SELECT profile_json FROM scan_profiles').get().profile_json), 'סוד נכון + פרופיל תקין → גרסה 1 נשמרת, השדה הזר לא נשמר');
  res = await post({ id: 'exp-02', trigger: { type: 'time', ms: 1500 } }, { 'X-Admin-Key': ADMIN }); j = await res.json();
  check(j.version === 2, 'פרופיל שני → גרסה 2');
  res = await R('/api/profile', { headers: { 'X-Key': USER } }); j = await res.json();
  check(j.active && j.version === 2 && j.id === 'exp-02' && j.profile.trigger.ms === 1500 && /^\d{4}-\d\d-\d\dT/.test(j.updatedAt), 'GET (מפתח אישי) מחזיר את הגרסה האחרונה עם מספר גרסה וחותמת זמן');
  res = await R('/api/profile?version=1', { headers: { 'X-Key': KEY } }); j = await res.json();
  check(j.active && j.version === 1 && j.id === 'exp-01', 'אפשר לשלוף גרסה ישנה לפי מספר (להשוואת סשנים)');
  d1.raw.prepare("INSERT INTO scan_profiles (profile_id, created_at, profile_json) VALUES ('x','2026-12-01T00:00:00Z','{\"id\":\"x\",\"capture\":{\"jpegQuality\":9}}')").run();
  res = await R('/api/profile', { headers: { 'X-Key': KEY } }); j = await res.json();
  check(j.active === false && j.reason === 'stored-invalid' && !j.profile, 'שורה פגומה שנכתבה ישירות ל-D1 לא מוגשת לטלפון');
  return failed;
}

const BREAKS = [
  ['מפתח העלאה מתקבל כסוד מנהל', (s) => s.replace("return eqConst(req.headers.get('X-Admin-Key') || '', admin) ? 'ok' : 'denied';", "return (eqConst(req.headers.get('X-Admin-Key') || '', admin) || uploadKeys.some((k) => eqConst(req.headers.get('X-Admin-Key') || '', k))) ? 'ok' : 'denied';")],
  ['POST פרופיל בלי בדיקת סוד', (s) => s.replace("if (adm !== 'ok') return jsonRes({ ok: false, error: 'Forbidden' }, 403);\nconst db = findD1(env);\nif (!db) return jsonRes({ ok: false, code: 'NO_D1' }, 503);\nconst text", "const db = findD1(env);\nif (!db) return jsonRes({ ok: false, code: 'NO_D1' }, 503);\nconst text")],
  ['סוד מנהל זהה למפתח העלאה מותר', (s) => s.replace('|| uploadKeys.some((k) => eqConst(k, admin))) return', ') return')],
  ['בלי בדיקת טווחים', (s) => s.replace('v >= rule[1] && v <= rule[2] &&', 'true &&')],
  ['שדות לא מוכרים נשמרים', (s) => s.replace("if (!rule) { out.dropped.push(sec + '.' + f); continue; }", "if (!rule) { clean[f] = v; continue; }")],
  ['סעיפים לא מוכרים נשמרים', (s) => s.replace('if (!has(PROFILE_SPEC, sec)) { out.dropped.push(sec); continue; }', 'if (!has(PROFILE_SPEC, sec)) { prof[sec] = raw[sec]; continue; }')],
  ['בלי תקרת קצב לרצף', (s) => s.replace('> PROFILE_MAX_FRAMES_PER_MIN) out.errors', '> 1e9) out.errors')],
  ['GET פרופיל בלי מפתח', (s) => s.replace("if (p === '/api/profile' && isGet) {\nif (!authed) return jsonRes({ ok: false, error: 'Unauthorized' }, 401);", "if (p === '/api/profile' && isGet) {")],
  ['הוורקר שומר בלי לבדוק', (s) => s.replace("if (!chk.ok) return jsonRes({ ok: false, code: 'PROFILE_INVALID', errors: chk.errors, dropped: chk.dropped }, 400);", '')],
  ['שורה פגומה מ-D1 מוגשת', (s) => s.replace("if (!chk.ok) return jsonRes({ ok: true, active: false, reason: 'stored-invalid', version: row.version, limits: LIMITS });", 'if (!chk.ok) return jsonRes({ ok: true, active: true, version: row.version, profile: stored, limits: LIMITS });')],
  ['הבודק בוורקר שונה מזה שבדף', (s) => s.replace("jpegQuality: ['num', 0.5, 0.98]", "jpegQuality: ['num', 0.5, 0.99]"), 'same']
];
if (process.argv.includes('--break')) {
  let bad = 0;
  for (const [name, mut, kind] of BREAKS) {
    let failed;
    try { failed = await suite((s) => { const o = mut(s); if (o === s) throw new Error('השבירה לא שינתה את הקוד'); return o; }, true, kind !== 'same'); } catch (e) { failed = /לא שינתה/.test(e.message) ? [] : ['חריגה: ' + String(e.message).slice(0, 80)]; }
    console.log((failed.length ? '✅ נתפס: ' : '❌ לא נתפס: ') + name + (failed.length ? ' → ' + failed[0].slice(0, 70) : ''));
    if (!failed.length) bad++;
  }
  process.exit(bad ? 1 : 0);
} else {
  const failed = await suite(null, false);
  console.log(failed.length ? '❌ נכשלו ' + failed.length : 'הכול עבר');
  process.exit(failed.length ? 1 : 0);
}
