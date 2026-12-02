#!/usr/bin/env node
// migrate_d1_to_gcs.mjs – מעביר פריימי סורק מ-D1 ל-GCS. לא מוחק כלום, רק מדווח אילו שורות ב-D1 בטוחות למחיקה.
//   SCAN_EXPORT_URL        כתובת וורקר הייצוא (https://...)
//   SCAN_EXPORT_KEY_FILE   נתיב לקובץ שמכיל את המפתח הראשי (EXPORT_KEY). המפתח לא מודפס ולא נכתב לשום קובץ.
//   GCS_SA_FILE            נתיב ל-JSON של חשבון השירות esh27-storage-writer
//   GCS_BUCKET             ברירת מחדל esh27-scans
//   PROGRESS_FILE          ברירת מחדל ./migrate-progress.json (אפשר להפעיל שוב: ממשיך מאיפה שנעצר)
//   REPORT_FILE            ברירת מחדל ./migrate-report.json
//   ONLY_SESSION           אופציונלי: סשן אחד בלבד (להרצת ניסיון)
// הרצה: node twin/servers/tools/migrate_d1_to_gcs.mjs
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { createGcs, sha256Hex, gcsName, parseGcsPath } from '../lib/gcs.js';

const SESSION_LIMIT = 200, FRAME_LIMIT = 2000;   // תקרות של וורקר הייצוא: אם מגיעים אליהן, ייתכן שיש עוד
export async function migrate({ exportUrl, exportKey, gcs, progressFile, reportFile, fetch: f = fetch, only = '', log = console.log }) {
  const base = exportUrl.replace(/\/$/, ''), H = { 'X-Key': exportKey };
  const getJson = async (path) => { const r = await f(base + path, { headers: H }); if (!r.ok) throw new Error(`export ${path.split('?')[0]} -> ${r.status}`); return r.json(); };
  const progress = existsSync(progressFile) ? JSON.parse(readFileSync(progressFile, 'utf8')) : { done: {}, failed: {} };
  const save = () => { writeFileSync(progressFile + '.tmp', JSON.stringify(progress, null, 1)); renameSync(progressFile + '.tmp', progressFile); };
  const sj = await getJson('/sessions'), warnings = [];
  if ((sj.sessions || []).length >= SESSION_LIMIT || (sj.hq || []).length >= SESSION_LIMIT) warnings.push(`רשימת הסשנים הגיעה לתקרה (${SESSION_LIMIT}); ייתכנו סשנים ישנים שלא נראים. הריצו שוב אחרי ניקוי, או הרחיבו את הוורקר.`);
  const sessions = [...new Set([...(sj.sessions || []), ...(sj.hq || [])].map(s => s.session))].filter(s => !only || s === only);
  let moved = 0, skipped = 0, failed = 0;
  for (const session of sessions) {
    const fj = await getJson('/frames?session=' + encodeURIComponent(session));
    if (fj.n >= FRAME_LIMIT) warnings.push(`הסשן ${session} הגיע לתקרת ${FRAME_LIMIT} פריימים; ייתכן שיש עוד.`);
    for (const fr of fj.frames) {
      const key = gcsName(session, fr.name);
      if (progress.done[key]) { skipped++; continue; }
      try {
        const r = await f(`${base}/frame?session=${encodeURIComponent(session)}&name=${encodeURIComponent(fr.name)}`, { headers: H });
        if (!r.ok) throw new Error('download ' + r.status);
        const bytes = new Uint8Array(await r.arrayBuffer()), sha = await sha256Hex(bytes);
        if (!bytes.length) throw new Error('empty frame');
        if (fr.byte_size && bytes.length !== fr.byte_size) throw new Error(`size ${bytes.length} != ${fr.byte_size}`);
        await gcs.putObject(key, bytes, (r.headers.get('Content-Type') || 'image/jpeg'));
        const back = await gcs.getObject(key);   // אימות: קוראים בחזרה מהענן ומשווים sha256
        if (!back || await sha256Hex(back) !== sha) throw new Error('sha256 mismatch after upload');
        let meta = {}; try { meta = JSON.parse(fr.meta_json || '{}'); } catch (_) { /* meta שבור: מתעלמים */ }
        progress.done[key] = { sha256: sha, bytes: bytes.length, gcs: gcs.path(key), at: new Date().toISOString(), hadGcsPath: !!parseGcsPath(meta.gcs_path, gcs.bucket), kind: session.startsWith('hq_') ? 'hq' : 'scan_frames' };
        delete progress.failed[key]; moved++;
      } catch (e) { progress.failed[key] = String(e.message || e).slice(0, 200); failed++; log(`נכשל ${key}: ${progress.failed[key]}`); }
      save();
    }
  }
  const verified = Object.entries(progress.done).map(([k, v]) => ({ key: k, ...v }));
  const report = { generatedAt: new Date().toISOString(), moved, skipped, failed, warnings, note: 'דוח בלבד: הסקריפט לא מוחק שום דבר. "deletable" = הועלה ל-GCS ו-sha256 אומת בקריאה חוזרת.',
    deletable: verified.map(v => ({ session: v.key.split('/')[0], name: v.key.slice(v.key.indexOf('/') + 1), kind: v.kind, bytes: v.bytes, gcs: v.gcs, sha256: v.sha256 })),
    deletableBytes: verified.reduce((s, v) => s + v.bytes, 0), notDeletable: Object.entries(progress.failed).map(([k, why]) => ({ key: k, why })) };
  writeFileSync(reportFile, JSON.stringify(report, null, 1)); save();
  log(`הועברו ${moved}, דולגו (כבר הועברו) ${skipped}, נכשלו ${failed}. בטוחים למחיקה מ-D1 (אחרי אישור ידני): ${report.deletable.length} שורות, ${(report.deletableBytes / 1048576).toFixed(1)}MB. דוח: ${reportFile}`);
  warnings.forEach(w => log('אזהרה: ' + w));
  return report;
}
if (import.meta.url === new URL(process.argv[1], 'file://').href) {
  const e = process.env, need = (k) => { if (!e[k]) { console.error('חסר משתנה סביבה ' + k); process.exit(2); } return e[k]; };
  const exportKey = readFileSync(need('SCAN_EXPORT_KEY_FILE'), 'utf8').trim();
  const gcs = createGcs(readFileSync(need('GCS_SA_FILE'), 'utf8'), { bucket: e.GCS_BUCKET || 'esh27-scans' });
  migrate({ exportUrl: need('SCAN_EXPORT_URL'), exportKey, gcs, progressFile: e.PROGRESS_FILE || './migrate-progress.json', reportFile: e.REPORT_FILE || './migrate-report.json', only: e.ONLY_SESSION || '' })
    .then(r => process.exit(r.failed ? 1 : 0)).catch(err => { console.error('נעצר:', String(err.message || err).replace(exportKey, '***')); process.exit(1); });
}
