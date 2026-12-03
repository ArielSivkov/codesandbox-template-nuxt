// D1 מדומה לבדיקות: SQLite אמיתי (node:sqlite) מאחורי הממשק של D1 (prepare/bind/run/first/all).
// אוכף את גבול D1 המתועד – 2,000,000 בייט לערך ולשורה (developers.cloudflare.com/d1/platform/limits) – וסופר שאילתות.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
export const D1_LIMIT = 2000000;
const size = (v) => (v instanceof Uint8Array ? v.byteLength : typeof v === 'string' ? Buffer.byteLength(v) : 8);
export function makeD1() {
  const db = new DatabaseSync(':memory:');
  const st = { queries: 0, failWhen: null, maxBound: 0, log: [] };
  const exec = (sql, args, mode) => {
    st.queries++;
    st.log.push(sql.slice(0, 40));
    if (st.failWhen && st.failWhen(sql, args)) throw new Error('D1_ERROR: simulated failure');
    const a = args.map((v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v === undefined ? null : v));
    let row = 0;
    for (const v of a) { const n = size(v); st.maxBound = Math.max(st.maxBound, n); row += n; if (n > D1_LIMIT) throw new Error('D1_ERROR: string or blob too big: SQLITE_TOOBIG'); }
    if (/^\s*INSERT/i.test(sql) && row > D1_LIMIT) throw new Error('D1_ERROR: string or blob too big: SQLITE_TOOBIG (row)');
    // Translate D1 numbered placeholders (?1, ?2, ...) to positional ? for Node 22 node:sqlite compatibility
    let execSql = sql, execArgs = a;
    if (/\?\d+/.test(sql)) {
      const mapped = [];
      execSql = sql.replace(/\?(\d+)/g, (_, idx) => { const k = Number(idx) - 1; mapped.push(k >= 0 && k < a.length ? a[k] : null); return '?'; });
      execArgs = mapped;
    }
    const s = db.prepare(execSql);
    if (mode === 'run') { s.run(...execArgs); return { success: true }; }
    if (mode === 'first') return s.get(...execArgs) ?? null;
    return { results: s.all(...execArgs) };
  };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => exec(sql, args, 'run'),
    first: async () => exec(sql, args, 'first'),
    all: async () => exec(sql, args, 'all')
  });
  return { DB: { prepare: (sql) => stmt(sql) }, raw: db, st };
}
// מופע טרי של הוורקר (משתני המודול – d1Ready והמטמון – מתאפסים), עם אפשרות לשבור בכוונה שורה בקוד
let seq = 0;
export async function loadWorker(mutate) {
  let src = fs.readFileSync(new URL('./worker_v3.js', import.meta.url), 'utf8');
  if (mutate) { const out = mutate(src); if (out === src) throw new Error('mutation did not change the worker source'); src = out; }
  return (await import('data:text/javascript;base64,' + Buffer.from(src + '\n//' + (++seq)).toString('base64'))).default;
}
export const sha = async (u8) => Buffer.from(await crypto.subtle.digest('SHA-256', u8)).toString('hex');
export function bytes(n, seed = 1) { const u = new Uint8Array(n); let x = seed >>> 0 || 1; for (let i = 0; i < n; i++) { x = (x * 1664525 + 1013904223) >>> 0; u[i] = x >>> 24; } return u; }
