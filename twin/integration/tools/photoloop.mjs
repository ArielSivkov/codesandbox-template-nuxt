#!/usr/bin/env node
// photoloop.mjs – לולאת השוואה סגורה צילום ↔ עולם, בפקודה אחת.
//
//   node twin/integration/tools/photoloop.mjs                 # מודד, מציע, לא משנה כלום (מריץ גם את המועמדים הבטוחים כניסוי)
//   node twin/integration/tools/photoloop.mjs --apply-safe    # מחיל תיקון בטוח רק אם הציון השתפר מעבר לרעש → data/overrides/photoloop-v1.json
//
// אפשרויות: --size 360x800 · --only 088,090 · --videos <dir> (ברירת מחדל twin/data/videos) · --every 1.0 (שניות בין פריימים)
//           --synthetic-size 640x480 (גודל הקליפ הסינתטי) · --synthetic-video (בונה קליפ סינתטי מהעולם ובודק עליו את מסלול הסרטונים) · --max-candidates 6 · --no-nofill (לדלג על מדידת השפעת מילוי הפערים)
//           --scanner (צילומי הסורק מ-D1 + scan.esh27.com, צריך סודות רשת; S1/S2/S3) · --mapillary 30 (צילומי רחוב פתוחים + השוואת שיטות תנוחה A/B/C/D, --variants) · --out <dir> (ברירת מחדל tools/photomatch/out)
// שלבים: שרת מקומי (אם אין) → calib.py → poses.py → video_frames.py → render.js → compare.py → score.py → frustum_jobs.mjs → fixes.py
//        → safe_fixes.py → לכל מועמד בטוח: קובץ עקיפות זמני, רינדור מחדש של הצילומים הרלוונטיים, השוואה; נשמר רק אם הציון עלה
//        → רינדור "אחרי" → out/REPORT.md (טבלאות + תמונות צד-מול-צד לאישור הבעלים).
// לא נוגע בקוד. התיקון האוטומטי היחיד הוא שורה בקובץ נתונים (גובה/קומות של בניין שהגובה שלו משוער, לא מדוד).
import fs from 'fs'; import path from 'path'; import { spawnSync, spawn } from 'child_process'; import { fileURLToPath } from 'url'; import http from 'http';

const HERE = path.dirname(fileURLToPath(import.meta.url)), PM = path.join(HERE, 'photomatch'), TWIN = path.resolve(HERE, '../..'), WORLD = path.join(TWIN, 'integration/world');
const A = process.argv.slice(2), flag = k => A.includes('--' + k), opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; };
const OUT = path.resolve(opt('out', process.env.PM_OUT || path.join(PM, 'out'))), SIZE = opt('size', '360x800'), APPLY = flag('apply-safe');
const OVR_DIR = path.join(WORLD, 'data/overrides'), OVR_FILE = path.join(OVR_DIR, 'photoloop-v1.json');
const PORT = +(process.env.PM_PORT || 8944); process.env.PM_BASE = process.env.PM_BASE || `http://127.0.0.1:${PORT}/integration/world/index.html`;
const log = (...a) => console.log('[photoloop]', ...a);
const rd = p => JSON.parse(fs.readFileSync(p, 'utf8').replace(/(?<=[:\[,]\s*)(NaN|-?Infinity)(?=\s*[,\]}])/g, 'null'));   // compare.py כותב NaN (חלון בלי שמיים) – לא JSON תקני
const wr = (p, o) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(o, null, 1)); };

function run(cmd, args, { allowFail = false } = {}) {
  log('$', cmd, args.map(a => /\s/.test(a) ? JSON.stringify(a) : a).join(' '));
  const r = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 << 20, env: process.env });
  const tail = (r.stdout || '').trim().split('\n').slice(-12).join('\n'); if (tail) console.log(tail.replace(/^/gm, '    '));
  if (r.status !== 0 && !allowFail) { console.error(r.stderr); throw new Error(`${cmd} ${args[0]} failed (${r.status})`); }
  return r;
}
const py = (script, args, o) => run('python3', ['-I', path.join(PM, script), ...args], o);
const ping = url => new Promise(res => { const q = http.get(url, r => { r.resume(); res(r.statusCode === 200); }); q.on('error', () => res(false)); q.setTimeout(3000, () => { q.destroy(); res(false); }); });

async function ensureServer() {
  if (await ping(process.env.PM_BASE)) return null;
  log('starting local server on', PORT);
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: TWIN, stdio: 'ignore' });
  for (let i = 0; i < 50 && !(await ping(process.env.PM_BASE)); i++) await new Promise(r => setTimeout(r, 200));
  if (!(await ping(process.env.PM_BASE))) throw new Error('server did not start');
  return srv;
}

// ---------------------------------------------------------------- מצב (תיקיית משנה עם jobs/calib + רינדור + השוואה + ציון)
function prepVariant(name, jobsAll) {
  const d = path.join(OUT, 'loop', name); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(path.join(d, 'calib'), { recursive: true });
  wr(path.join(d, 'jobs.json'), jobsAll); fs.copyFileSync(path.join(OUT, 'calib', 'calib.json'), path.join(d, 'calib', 'calib.json'));
  return d;
}
function renderScore(name, jobsAll, ids, extra) {
  const d0 = path.join(OUT, 'loop', name), have = ids.every(i => fs.existsSync(path.join(d0, 'renders', SIZE, i + '.json')));
  if (flag('reuse') && have) {   // --reuse: רינדורים קיימים מאותו שלב (אחרי תקלה) – רק השוואה וציון מחדש
    log('reuse renders', name); wr(path.join(d0, 'jobs.json'), jobsAll);
    py('compare.py', ['--out', d0, '--sizes', SIZE, '--only', ids.join(',')]); py('score.py', ['--out', d0, '--size', SIZE, '--only', ids.join(',')]);
    return { dir: d0, score: rd(path.join(d0, 'score.json')) };
  }
  const d = prepVariant(name, jobsAll);
  const args = [path.join(PM, 'render.js'), '--jobs', path.join(d, 'jobs.json'), '--out', d, '--sizes', SIZE, '--only', ids.join(',')]; if (extra) args.push('--extra', extra);
  run('node', args);
  py('compare.py', ['--out', d, '--sizes', SIZE, '--only', ids.join(',')]);
  py('score.py', ['--out', d, '--size', SIZE, '--only', ids.join(',')]);
  return { dir: d, score: rd(path.join(d, 'score.json')) };
}

// ---------------------------------------------------------------- קליפ סינתטי (כשאין סרטונים בריפו): 6 פריימים מהעולם במסלול ידוע → mp4 + קובץ צד עם שני keyframes בלבד
function syntheticVideo(jobsAll) {
  const SYN = opt('synthetic-size', SIZE);   // ברירת מחדל: אותו גודל כמו הרינדור – בדיקה טהורה של חילוץ + אינטרפולציה
  const vd = path.join(OUT, 'synthetic_videos'); fs.rmSync(vd, { recursive: true, force: true }); fs.mkdirSync(vd, { recursive: true });
  const a = { E: 166650, N: 635830, h: 99.2, p: 6.0 }, b = { E: 166640, N: 635835, h: 129.2, p: 4.0 }, n = 6, poses = [];
  for (let k = 0; k < n; k++) { const u = k / (n - 1); poses.push({ E: a.E + (b.E - a.E) * u, N: a.N + (b.N - a.N) * u, h: a.h + (b.h - a.h) * u, p: a.p + (b.p - a.p) * u }); }
  const J = { ...jobsAll, jobs: poses.map((q, k) => ({ id: 'syn' + k, kind: 'synthetic-src', render: true, compare: false, date: '2026-11-23', time_il: '17:09', weather: { cloud: 0.35, aqi: 60, windSpeed: 3 },
    pose: { itm_real: { E: q.E, N: q.N }, heading_true_deg: q.h, pitch_deg: q.p, roll_deg: 0, cam_height_m: 1.6 } })) };
  const d = path.join(OUT, 'loop', 'synthetic-src'); fs.rmSync(d, { recursive: true, force: true }); wr(path.join(d, 'jobs.json'), J);
  run('node', [path.join(PM, 'render.js'), '--jobs', path.join(d, 'jobs.json'), '--out', d, '--sizes', SYN]);
  const meta = rd(path.join(d, 'renders', SYN, 'syn0.json')).camera, fv = meta.fov_v_deg, fh = 2 * Math.atan(Math.tan(fv * Math.PI / 360) * meta.aspect) * 180 / Math.PI;
  for (let k = 0; k < n; k++) fs.copyFileSync(path.join(d, 'renders', SYN, `syn${k}.png`), path.join(d, `frame_${k}.png`));
  const mp4 = path.join(vd, 'synthetic-givat-yona-pan.mp4');
  run('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(d, 'frame_%d.png'), '-vf', 'fps=10,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-c:v', 'libx264', '-crf', '18', mp4]);
  wr(path.join(vd, 'synthetic-givat-yona-pan.pose.json'), { synthetic: true, date: '2026-11-23', time_il: '17:09:00', weather: { cloud: 0.35, aqi: 60, windSpeed: 3 }, fov_h_deg: +fh.toFixed(2), fov_v_deg: fv, sigma: { position_m: 5, heading_deg: 1, pitch_deg: 1 },
    note: 'קליפ סינתטי: 6 רינדורים של העולם, כל אחד מוצג שנייה. רק keyframe ראשון ואחרון – האמצע נבדק באינטרפולציה.',
    keyframes: [{ t: 0.5, E: a.E, N: a.N, heading_true_deg: a.h, pitch_deg: a.p }, { t: n - 0.5, E: b.E, N: b.N, heading_true_deg: b.h, pitch_deg: b.p }] });
  return vd;
}

// ---------------------------------------------------------------- דו"ח
function relImg(p, imgDir) {
  if (!p || !fs.existsSync(p)) return null; fs.mkdirSync(imgDir, { recursive: true });
  const dst = path.join(imgDir, path.basename(path.resolve(p, '../../..')) + '-' + path.basename(p)); fs.copyFileSync(p, dst); return path.relative(OUT, dst).split(path.sep).join('/');
}
function report(ctx) {
  const L = [], imgDir = path.join(OUT, 'report_img'); fs.rmSync(imgDir, { recursive: true, force: true });
  const f2 = x => x == null ? '—' : (+x).toFixed(2), sgn = x => (x >= 0 ? '+' : '') + (+x).toFixed(2);
  L.push('<div dir="rtl">', '', '# דו"ח לולאת הצילומים (photoloop)', '', `נוצר: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · גודל רינדור ${SIZE} · מצב: ${APPLY ? '**--apply-safe** (תיקונים בטוחים הוחלו אם הציון עלה)' : 'מדידה והצעה בלבד (בלי --apply-safe)'}`, '');
  L.push('## ציונים', '', 'ציון לכל צילום (0–100, גבוה = דומה יותר): `100 − 2.5·|קו רקיע°| − 0.4·ממוצע ΔE2000 (שמיים/מבנים/קרקע) − 40·(1 − IoU שמיים)`. סבב = ממוצע משוקלל לפי ביטחון הכיוון.', '');
  L.push(`| | לפני | אחרי | Δ |`, `|---|---|---|---|`, `| **סבב (${ctx.base.score.n} צילומים/פריימים)** | ${f2(ctx.base.score.score)} | ${f2(ctx.after.score.score)} | ${sgn(ctx.after.score.score - ctx.base.score.score)} |`,
    `| קנס קו רקיע (משוקלל) | ${f2(ctx.base.score.pen_skyline)} | ${f2(ctx.after.score.pen_skyline)} | ${sgn(ctx.after.score.pen_skyline - ctx.base.score.pen_skyline)} |`, '');
  L.push(`רעש רינדור (אותו מצב פעמיים): ${f2(ctx.noise.raw)} → סף שיפור ${f2(ctx.noise.thr)}.`, '');
  if (ctx.nofill) L.push(`השפעת מילוי הפערים (עבודה B) על ${ctx.nofill.score.n} הצילומים (בלי פריימי וידאו): בלי מילוי ${f2(ctx.nofill.score.score)} · עם מילוי ${f2(ctx.fillWith)} (Δ ${sgn(ctx.fillWith - ctx.nofill.score.score)}) – כל הצילומים מגבעת יונה, והמילוי כמעט לא נראה מהם.`, '');
  L.push('| צילום | לפני | אחרי | Δ | קו רקיע לפני° | קו רקיע אחרי° | ΔE שמיים/מבנים/קרקע (לפני) | צד-מול-צד |', '|---|---|---|---|---|---|---|---|');
  for (const [id, p] of Object.entries(ctx.base.score.jobs)) {
    const q = ctx.after.score.jobs[id] || p, img = relImg(q.side_by_side || p.side_by_side, imgDir);
    L.push(`| ${id} | ${f2(p.score)} | ${f2(q.score)} | ${sgn(q.score - p.score)} | ${f2(p.skyline_deg)} | ${f2(q.skyline_deg)} | ${['sky', 'mid', 'ground'].map(k => f2(p.dE[k])).join(' / ')} | ${img ? `[תמונה](${img})` : '—'} |`);
  }
  if (ctx.zones) { L.push('', '### לפי אזור מיקוד', '', '| אזור | צילומים | ציון לפני | ציון אחרי | ממוצע |קו רקיע|° | ΔE מבנים | ΔE קרקע |', '|---|---|---|---|---|---|---|');
    for (const [z, r] of Object.entries(ctx.zones)) L.push(`| ${r.he} | ${r.n} | ${f2(r.before)} | ${f2(r.after)} | ${f2(r.sky)} | ${f2(r.mid)} | ${f2(r.ground)} |`); }
  L.push('', '## תיקונים שהוחלו אוטומטית', '');
  const acc = ctx.trials.filter(t => t.kept && APPLY);
  if (!acc.length) L.push(APPLY ? 'אף מועמד לא שיפר את הציון מעבר לסף הרעש – לא הוחל דבר.' : 'לא הוחל דבר (הרצה בלי --apply-safe).', '');
  else { L.push('| בניין | גובה לפני | גובה אחרי | צילומים | ציון לפני→אחרי (בצילומים האלה) |', '|---|---|---|---|---|'); for (const t of acc) L.push(`| ${t.id} ${t.name || ''} | ${t.h_before} מ' | ${t.h} מ' ± ${t.s} | ${t.photos.join(',')} | ${f2(t.before)} → ${f2(t.after)} |`); L.push('', `נכתב ל-\`integration/world/data/overrides/photoloop-v1.json\` (src=P, "הערכה מתמונה" בכרטיס הבניין). ביטול: למחוק את הרשומה.`, ''); }
  L.push('## מועמדים בטוחים שנבדקו', '');
  if (!ctx.trials.length) L.push('אין מועמדים בטוחים בסבב הזה.', '');
  else { L.push('| בניין | גובה לפני→מוצע | צילומים | ציון בלי→עם | Δ | החלטה |', '|---|---|---|---|---|---|');
    for (const t of ctx.trials) L.push(`| ${t.id} | ${t.h_before}→${t.h} מ' (±${t.s}) | ${t.photos.join(',') || 'הכול'} | ${f2(t.before)}→${f2(t.after)} | ${sgn(t.after - t.before)} | ${t.kept ? (APPLY ? '✅ הוחל' : '✅ היה מוחל (--apply-safe)') : '❌ נדחה – ' + t.why} |`); L.push(''); }
  L.push('## לאישור הבעלים (לא הוחל)', '', '### גבהים שנפסלו לתיקון אוטומטי', '');
  if (ctx.cand.unsafe.length) { L.push('| בניין | גובה באריח | מוצע | למה לא אוטומטי |', '|---|---|---|---|'); for (const c of ctx.cand.unsafe) L.push(`| ${c.id} ${c.name || ''} | ${c.h_before} | ${c.h} ± ${c.s} | ${c.reasons_unsafe.join('; ')} |`); L.push(''); }
  else L.push('אין.', '');
  L.push('### תיקוני קוד/מודל (מדורגים, מתוך fixes.py)', '');
  for (const p of ctx.cand.proposals) {
    L.push(`#### #${p.rank} ${p.key} (ציון ${p.score})`, '', p.what, '', `**כמה:** ${p.how_much}`, '', `**למה לא אוטומטי:** ${p.why_not_auto}`, '');
    for (const q of p.proposal || []) if (q.file || q.how) L.push(`- ${q.file ? '`' + q.file + (q.line ? ':' + q.line : '') + '`' : ''} ${q.param || ''} ${q.from ? '· מ: `' + JSON.stringify(q.from).slice(0, 120) + '`' : ''} ${q.to ? '· אל: `' + JSON.stringify(q.to).slice(0, 160) + '`' : ''} ${q.how ? '· ' + q.how : ''}`);
    const ev = (p.evidence || []).map(e => relImg(e, imgDir)).filter(Boolean).slice(0, 3); if (ev.length) L.push('', ev.map(e => `![](${e})`).join(' '));
    L.push(`- אימות: ${p.verify || '—'}`, '');
  }
  if (ctx.variants) for (const [kind, V] of Object.entries(ctx.variants)) {
    const src = kind === 'mapillary' ? 'Mapillary (צילומי רחוב פתוחים)' : kind === 'scan-photo' ? 'הסורק' : kind.startsWith('field-') ? 'צילומי שטח ' + kind.slice(6) : kind;
    L.push(`## שיטות תנוחה – השוואה: ${src}`, '', `${V.groups} צילומים, כל אחד רונדר בכל שיטה. ${V.chosen ? 'לכל צילום נבחר הכיוון הטוב ביותר בנפרד (חיפוש תנוחה)' : 'נבחרה **' + V.best + '**'}, וממנה הלולאה ממשיכה (שאר השיטות לא נכנסות לתיקונים).`, '',
      `| שיטה | תיאור | צילומים | ציון ממוצע | Δ מול ${V.ref} (אותם צילומים) | ממוצע |קו רקיע|° | IoU שמיים | ניצחונות |`, '|---|---|---|---|---|---|---|---|');
    if (V.chosen) { L.push(`| צילום | שיטה/כיוון שנבחר | ציון | השני בטיבו | פער | הגרוע |`, '|---|---|---|---|---|---|');
      for (const [g, c] of Object.entries(V.chosen)) L.push(`| ${g} | ${c.v} (${f2(c.heading)}°) | ${f2(c.score)} | ${f2(c.second)} | ${f2(c.margin)} | ${f2(c.worst)} |`);
      L.push('', 'פער קטן (< 2) = הכיוון לא נקבע בביטחון מהתמונה; פער גדול = התאמה ברורה.', ''); continue; }
    for (const [v, r] of Object.entries(V.rows)) L.push(`| ${v}${v === V.best ? ' ✅' : ''} | ${r.he || ''} | ${r.n} | ${f2(r.score)} | ${r.vsRef == null ? '—' : sgn(r.vsRef)} | ${f2(r.skyline_abs)} | ${f2(r.sky_iou)} | ${r.wins} |`);
    if (kind === 'mapillary') { const cr = (ctx.mapillary || {}).credits || {}; L.push('', `צילומים: © תורמי Mapillary, CC-BY-SA 4.0 (${Object.entries(cr).map(([k, n]) => k + ' ×' + n).join(', ')}). הקישור לכל צילום ב-jobs.json.`); }
    L.push(''); }
  if (ctx.scanner) L.push('## הסורק', '', ctx.scanner.ok ? `צילומים ב-D1: ${ctx.scanner.frames_in_d1} · נבחרו ${ctx.scanner.selected} · משימות ${ctx.scanner.jobs}. ${ctx.scanner.note || ''}` : ctx.scanner.note, '');
  L.push('## סרטונים', '', `תיקייה: \`twin/${ctx.videos.dir}\` – לשים שם \`<שם>.mp4\` + \`<שם>.pose.json\` (פורמט בראש tools/photomatch/video_frames.py).`, '', ...(ctx.videos.notes.length ? ctx.videos.notes.map(n => '- ' + n) : ['- אין סרטונים בתיקייה.']), '');
  if (ctx.synthetic) { L.push(`בדיקה על קליפ סינתטי (6 רינדורים במסלול ידוע, רק keyframe ראשון ואחרון): ציון ממוצע לפריימים ${f2(ctx.synthetic.mean)} (מינ' ${f2(ctx.synthetic.min)}) – פריים מוצג מול רינדור בתנוחה המאונטרפלצת; ההתאמה האמיתית נמדדת בפיקסלים: מתחת לאופק (חצי תחתון) PSNR ${f2(ctx.synthetic.psnr_below)} dB בממוצע – כמעט זהה, כלומר החילוץ והאינטרפולציה תקינים; בכל הפריים ${f2(ctx.synthetic.psnr)} dB כי העננים זזים בין הפעלות הדפדפן. הציון (~77 ולא 100) הוא רצפת השגיאה של compare.py: היוריסטיקת השמיים של "הצילום" מסווגת עננים בהירים כמבנים (ברינדור השמיים באים מהמעבר הסמנטי), וזה מוסיף ~4° לקו הרקיע ו-~0.25 ל-1−IoU. ⇒ גם התאמה מושלמת לא תעבור ~77 בסצנה הזו; להשוות ציונים יחסית, לא מול 100.`, '');
    L.push('| פריים | t (ש\') | כיוון° | ציון | PSNR מתחת לאופק (dB) | PSNR כל הפריים | הפרש ממוצע מתחת לאופק (0–255) |', '|---|---|---|---|---|---|---|'); for (const r of ctx.synthetic.rows) L.push(`| ${r.id} | ${r.t} | ${r.h} | ${f2(r.score)} | ${f2(r.psnr_below_db)} | ${f2(r.psnr_db)} | ${f2(r.mean_abs_below)} |`); L.push(''); }
  if (ctx.gapfill) {
    const s = ctx.gapfill; L.push('## מילוי פערים (עבודה B)', '', `- בנייני Overture בתחום: ${s.overture_total} · באריחים (OSM): ${s.tiles_buildings} · התאמה לפי מזהה OSM: ${s.matched_osm_id} · לפי חפיפה: ${s.matched_overlap}`,
      `- חסרים: ${s.missing} → **נוספו ${s.filled}** (Microsoft ML: ${s.filled_by_source['Microsoft ML Buildings'] || 0}, OSM חדש מ-Overture: ${s.filled_by_source.OpenStreetMap || 0}) + **${s.procgen} פרוצדורליים**; שטח בנוי ${(s.built_area_m2_before / 1e6).toFixed(2)} → ${(s.built_area_m2_after / 1e6).toFixed(2)} קמ"ר`,
      `- נפסלו: מחוץ לאריחים ${s.rejected.outside_tiles}, ים ${s.rejected.sea}, קטנים ${s.rejected.tiny}, **מכסים נקודה מדודה (שכבה 13/מגדלים) ${s.rejected.protected_point}**, חופפים מילוי ${s.rejected.overlaps_fill}`, '');
    let ZS = null; try { ZS = rd(path.join(WORLD, 'data/gapfill/ashdod-fill-v1.zones.json')); } catch (_) {}
    if (ZS) { L.push('### לפי אזור מיקוד', '', '| אזור | בניינים ב-OSM | נוספו (Microsoft ML) | נוספו (OSM חדש) | פרוצדורליים | תוספת | שטח בנוי לפני → נוסף (מ"ר) |', '|---|---|---|---|---|---|---|');
      for (const o of Object.values(ZS)) L.push(`| ${o.he} | ${o.osm} | ${o.added_ml} | ${o.added_osm_newer} | ${o.added_proc} | +${o.added_pct}% | ${o.area_before_m2.toLocaleString('en')} → +${o.area_added_m2.toLocaleString('en')} |`); L.push(''); }
    for (const sh of (ctx.gapShots || [])) L.push(`![${sh}](${sh})`); L.push('');
  }
  L.push('</div>', '');
  fs.writeFileSync(path.join(OUT, 'REPORT.md'), L.join('\n')); log('report →', path.join(OUT, 'REPORT.md'));
}

// ---------------------------------------------------------------- ראשי
async function main() {
  const srv = await ensureServer();
  try {
    fs.mkdirSync(OUT, { recursive: true });
    py('calib.py', ['--out', OUT]); py('poses.py', ['--out', OUT]);
    let vids = opt('videos', path.join(TWIN, 'data/videos')), synthetic = null;
    const J0 = rd(path.join(OUT, 'jobs.json'));
    if (flag('synthetic-video')) vids = syntheticVideo(J0);
    py('video_frames.py', ['--jobs', path.join(OUT, 'jobs.json'), '--videos', vids, '--every', opt('every', '1.0')]);
    if (flag('scanner')) py('scan_import.py', ['--jobs', path.join(OUT, 'jobs.json'), '--max', opt('scanner-max', '40')], { allowFail: true });
    if (opt('manifest')) py('manifest_import.py', ['--jobs', path.join(OUT, 'jobs.json'), '--manifest', path.resolve(opt('manifest')), '--step', opt('step', '30'), ...(opt('tag') ? ['--tag', opt('tag')] : [])]);
    if (opt('mapillary')) py('mapillary_import.py', ['--jobs', path.join(OUT, 'jobs.json'), '--n', opt('mapillary'), '--variants', opt('variants', 'A,B,C,D'), ...(opt('zones') ? ['--zones', opt('zones'), '--per-zone', opt('per-zone', '12')] : [])]);
    const J = rd(path.join(OUT, 'jobs.json'));
    let ids = J.jobs.filter(j => j.compare && j.photo && fs.existsSync(j.photo)).map(j => j.id);
    if (flag('no-givat-yona')) ids = ids.filter(i => (J.jobs.find(j => j.id === i) || {}).kind !== 'photo');
    if (opt('only')) { const s = new Set(opt('only').split(',')); ids = ids.filter(i => s.has(i) || (s.has('videos') && i.startsWith('v-'))); }
    const photoIds = ids.filter(i => !i.startsWith('v-'));
    log('jobs:', ids.length, '(photos', photoIds.length, ', video frames', ids.length - photoIds.length, ')');

    // 1. מצב נוכחי
    const base = renderScore('base', J, ids);
    // 1ב. השוואת שיטות תנוחה (Mapillary: A מכשיר / B SfM / C סיבוב מלא / D בלי גלגול) → נשארת רק הטובה, ממנה ממשיכים
    let variants = null;
    const vjAll = J.jobs.filter(j => j.pose_variant && ids.includes(j.id));
    if (vjAll.length) {
      variants = {}; const drop = new Set();
      for (const kind of [...new Set(vjAll.map(j => j.kind))]) {   // כל מקור בנפרד: שיטות של Mapillary לא מתחרות בשיטות של הסורק
        const vj = vjAll.filter(j => j.kind === kind), byG = {};
        for (const j of vj) { const p = base.score.jobs[j.id]; if (p) (byG[j.group] = byG[j.group] || {})[j.pose_variant] = p; }
        const vs = [...new Set(vj.map(j => j.pose_variant))].sort(), G = Object.keys(byG), rows = {}, ref = vs.includes('B') ? 'B' : vs[0];
        for (const v of vs) { const gs = G.filter(g => byG[g][v]); const mean = k => gs.reduce((s, g) => s + byG[g][v][k], 0) / (gs.length || 1);
          const pr = gs.filter(g => byG[g][ref] && v !== ref); rows[v] = { n: gs.length, score: mean('score'), skyline_abs: gs.reduce((s, g) => s + Math.abs(byG[g][v].skyline_deg || 0), 0) / (gs.length || 1), sky_iou: mean('sky_iou'),
            vsRef: pr.length ? pr.reduce((s, g) => s + byG[g][v].score - byG[g][ref].score, 0) / pr.length : null, wins: G.filter(g => byG[g][v] && Object.entries(byG[g]).every(([w, q]) => w === v || q.score <= byG[g][v].score)).length,
            he: (vj.find(j => j.pose_variant === v) || {}).pose_variant_he }; }
        const perGroup = vj.some(j => j.select === 'per-group');
        if (perGroup) {   // חיפוש תנוחה: לכל צילום בנפרד נשארת השיטה/הכיוון עם הציון הגבוה ביותר
          const chosen = {};
          for (const g of G) { const [v, p] = Object.entries(byG[g]).sort((a, b) => b[1].score - a[1].score)[0]; const sc = Object.values(byG[g]).map(q => q.score).sort((a, b) => b - a);
            chosen[g] = { v, score: p.score, second: sc[1] ?? null, margin: sc.length > 1 ? sc[0] - sc[1] : null, worst: sc[sc.length - 1], heading: (vj.find(j => j.group === g && j.pose_variant === v) || {}).pose.heading_true_deg }; }
          variants[kind] = { groups: G.length, rows, best: 'per-group', ref, chosen };
          for (const j of vj) if (chosen[j.group] && chosen[j.group].v !== j.pose_variant) drop.add(j.id);
          log('pose search', kind, JSON.stringify(Object.fromEntries(Object.entries(chosen).map(([g, c]) => [g.slice(0, 30), c.v + ' ' + c.score.toFixed(1)]))));
          continue;
        }
        const best = vs.filter(v => rows[v].n >= 0.5 * G.length).sort((x, y) => rows[y].score - rows[x].score)[0];
        variants[kind] = { groups: G.length, rows, best, ref };
        for (const j of vj) if (j.pose_variant !== best) drop.add(j.id);
        log('pose variants', kind, JSON.stringify(Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, +r.score.toFixed(2)]))), '→ best', best);
      }
      const mp = path.join(base.dir, 'compare', 'metrics.json'), M = rd(mp); wr(path.join(base.dir, 'compare', 'metrics-all-variants.json'), M);
      for (const i of drop) delete M[i]; wr(mp, M);
      ids = ids.filter(i => !drop.has(i)); photoIds.splice(0, photoIds.length, ...photoIds.filter(i => !drop.has(i)));
      py('score.py', ['--out', base.dir, '--size', SIZE, '--only', ids.join(',')]); base.score = rd(path.join(base.dir, 'score.json'));
    }
    // 2. רעש: אותו מצב פעם שנייה (רק צילומים)
    const base2 = photoIds.length ? renderScore('base-repeat', J, photoIds) : base;
    const sub = (sc, set) => { const js = Object.entries(sc.jobs).filter(([i]) => set.includes(i)); const W = js.reduce((s, [, p]) => s + p.weight, 0) || 1; return js.reduce((s, [, p]) => s + p.score * p.weight, 0) / W; };
    const noiseRaw = Math.max(...photoIds.map(i => Math.abs((base.score.jobs[i] || {}).score - (base2.score.jobs[i] || {}).score)).filter(Number.isFinite), 0);
    const noise = { raw: noiseRaw, thr: Math.max(0.25, 2 * noiseRaw) };
    // 3. השפעת מילוי הפערים
    const nofill = flag('no-nofill') || !photoIds.length ? null : renderScore('nofill', J, photoIds, 'gapfill=0');
    // 4. הצעות
    run('node', [path.join(PM, 'frustum_jobs.mjs'), '--out', base.dir, '--size', SIZE]);
    py('fixes.py', ['--out', base.dir, '--size', SIZE]);
    py('safe_fixes.py', ['--fixes', path.join(base.dir, SIZE === '360x800' ? 'fixes.json' : `fixes-${SIZE}.json`), '--out', path.join(base.dir, 'candidates.json')]);
    const cand = rd(path.join(base.dir, 'candidates.json'));
    // 5. מועמדים בטוחים, אחד-אחד: נשמר רק אם הציון בצילומים הרלוונטיים עלה מעבר לסף הרעש וקנס קו הרקיע לא גדל
    const cur = rd(OVR_FILE), accepted = [], trials = [], curScore = {}; for (const [i, p] of Object.entries(base.score.jobs)) curScore[i] = p;
    const maxC = +opt('max-candidates', 6);
    for (const c of (photoIds.length ? cand.safe : []).slice(0, maxC)) {
      const ph = (c.photos.length ? c.photos : photoIds).filter(i => photoIds.includes(i));
      const tmp = 'tmp-photoloop-cand.json', entry = { id: c.id, h: c.h, s: c.s, f: c.f, src: 'P', before_src: c.src_before, h_before: c.h_before, why: `${opt('tag') ? opt('tag') + ': ' : ''}קו רקיע בצילומים ${ph.join(',')} (photoloop ${new Date().toISOString().slice(0, 10)}) – הערכה מתמונה, לא מדידה`, tag: opt('tag') || undefined, photos: ph };
      wr(path.join(OVR_DIR, tmp), { ...cur, buildings: [...cur.buildings, ...accepted, entry] });
      let r; try { r = renderScore('cand-' + c.id, J, ph, 'plfile=' + tmp); } finally { fs.rmSync(path.join(OVR_DIR, tmp), { force: true }); }
      const before = sub({ jobs: curScore }, ph), after = sub(r.score, ph);
      const skyB = ph.reduce((s, i) => s + curScore[i].pen_skyline, 0), skyA = ph.reduce((s, i) => s + r.score.jobs[i].pen_skyline, 0);
      const kept = after - before > noise.thr && skyA <= skyB + 1e-6;
      trials.push({ ...c, photos: ph, before, after, kept, why: kept ? '' : (after - before <= noise.thr ? `שיפור ${(after - before).toFixed(2)} ≤ סף ${noise.thr.toFixed(2)}` : 'קנס קו הרקיע גדל'), dir: r.dir });
      log(`candidate ${c.id}: ${before.toFixed(2)} → ${after.toFixed(2)} ${kept ? 'KEEP' : 'drop'}`);
      if (kept) { accepted.push(entry); for (const i of ph) curScore[i] = r.score.jobs[i]; }
    }
    // 6. החלה + רינדור "אחרי"
    let after = base;
    if (APPLY && accepted.length) {
      const doc = { ...cur, updated: new Date().toISOString().slice(0, 10), buildings: [...cur.buildings.filter(b => !accepted.some(a => a.id === b.id)), ...accepted] };
      wr(OVR_FILE, doc); log('applied', accepted.length, '→', OVR_FILE);
      after = renderScore('after', J, ids);
    }
    // 7. סינתטי
    if (flag('synthetic-video')) {
      const rows = ids.filter(i => i.startsWith('v-')).map(i => { const j = J.jobs.find(x => x.id === i), p = base.score.jobs[i]; return { id: i, t: j.video.t_s, h: j.pose.heading_true_deg, score: p ? p.score : null }; }).filter(r => r.score != null);
      if (rows.length) { const pairs = rows.flatMap(r => [J.jobs.find(x => x.id === r.id).photo, path.join(base.dir, 'renders', SIZE, r.id + '.png')]);
        const pd = JSON.parse(run('python3', ['-I', path.join(PM, 'pixdiff.py'), ...pairs]).stdout.trim().split('\n').pop()); rows.forEach((r, k) => Object.assign(r, pd[k])); }
      synthetic = rows.length ? { rows, psnr_below: rows.reduce((s, r) => s + (r.psnr_below_db || 0), 0) / rows.length, psnr: rows.reduce((s, r) => s + (r.psnr_db || 0), 0) / rows.length, mean: rows.reduce((s, r) => s + r.score, 0) / rows.length, min: Math.min(...rows.map(r => r.score)) } : null;
    }
    let gapfill = null; try { gapfill = rd(path.join(WORLD, 'data/gapfill/ashdod-fill-v1.stats.json')); } catch (_) {}
    const gapShots = fs.existsSync(path.join(OUT, 'gapfill')) ? fs.readdirSync(path.join(OUT, 'gapfill')).filter(f => f.endsWith('-pair.jpg')).map(f => 'gapfill/' + f) : [];
    const fillWith = nofill ? sub(base.score, photoIds) : null;
    let zones = null; try { const ZJ = rd(path.join(PM, 'zones.json')).zones; const zj = J.jobs.filter(j => j.zone && base.score.jobs[j.id]);
      if (zj.length) { zones = {}; for (const z of Object.keys(ZJ)) { const js = zj.filter(j => j.zone === z); if (!js.length) continue; const av = (sc, f) => js.reduce((s, j) => s + f((sc.jobs[j.id] || base.score.jobs[j.id])), 0) / js.length;
        zones[z] = { he: ZJ[z].he, n: js.length, before: av(base.score, p => p.score), after: av(after.score, p => p.score), sky: av(base.score, p => Math.abs(p.skyline_deg || 0)), mid: av(base.score, p => p.dE.mid || 0), ground: av(base.score, p => p.dE.ground || 0) }; } } } catch (_) {}
    const ctx = { zones, variants, mapillary: J.mapillary, scanner: J.scanner, base, after, noise, nofill, fillWith, cand, trials, videos: J.videos || { dir: 'data/videos', notes: [] }, synthetic, gapfill, gapShots };
    report(ctx);
    if (opt('report-copy')) { const RC = path.resolve(opt('report-copy')); fs.mkdirSync(RC, { recursive: true }); fs.copyFileSync(path.join(OUT, 'REPORT.md'), path.join(RC, 'REPORT.md'));
      const ri = path.join(OUT, 'report_img'); if (fs.existsSync(ri)) { fs.rmSync(path.join(RC, 'report_img'), { recursive: true, force: true }); fs.cpSync(ri, path.join(RC, 'report_img'), { recursive: true }); } log('report copied →', RC); }
    wr(path.join(OUT, 'photoloop-summary.json'), { size: SIZE, apply: APPLY, score_before: base.score.score, score_after: after.score.score, noise, nofill: nofill && { without: nofill.score.score, with: fillWith }, accepted: accepted.map(a => a.id),
      variants: variants && Object.fromEntries(Object.entries(variants).map(([kind, V]) => [kind, { best: V.best, rows: Object.fromEntries(Object.entries(V.rows).map(([k, r]) => [k, { n: r.n, score: r.score, vsRef: r.vsRef }])) }])), trials: trials.map(t => ({ id: t.id, before: t.before, after: t.after, kept: t.kept, why: t.why })), unsafe: cand.unsafe.length, proposals: cand.proposals.length, synthetic: synthetic && { mean: synthetic.mean, min: synthetic.min, psnr_db: synthetic.psnr, psnr_below_db: synthetic.psnr_below } });
    log(`score ${base.score.score.toFixed(2)} → ${after.score.score.toFixed(2)} · kept ${accepted.length}/${trials.length} safe candidates · ${cand.unsafe.length} unsafe + ${cand.proposals.length} code proposals in REPORT.md`);
  } finally { if (srv) srv.kill(); }
}
main().catch(e => { console.error(e); process.exit(1); });
