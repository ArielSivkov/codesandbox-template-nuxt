// בדיקת עומס ממושכת (לילה) למצב P2P: כמה שחקנים בדף המעבדה lab/mp-p2p.html, ב-Chrome בלי חלון, דרך הממסר המקומי.
// כל CHURN_S שניות המארח "יוצא" (הדף נסגר) ושחקן חדש נכנס. כל CHECK_S שניות בודקים: כל אחד רואה את כל השאר, וכולם מסכימים מי המארח.
//   node twin/integration/tools/soak-mp-p2p.js [דקות=60] [שחקנים=3]
// משתנים: SOAK_LOG=<קובץ jsonl> · CHROME=<נתיב> · CHURN_S=300 · CHECK_S=15 · TRK=public (ממסרים ציבוריים במקום המקומי)
// שומר זיכרון: אם פנוי פחות מ-600MB – עוצר מסודר (המחשב עם 16GB ובדרך כלל עמוס). רק מודולים מובנים של node 22 (WebSocket מובנה).
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process'), { pathToFileURL } = require('url');
const MIN = +process.argv[2] || 60, N = Math.max(2, Math.min(8, +process.argv[3] || 3));
const CHURN_S = +process.env.CHURN_S || 300, CHECK_S = +process.env.CHECK_S || 15, PUBLIC = process.env.TRK === 'public';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const LOG = process.env.SOAK_LOG || path.join(__dirname, 'soak-mp-p2p.jsonl');
const WORLD = path.join(__dirname, '..', 'world');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = o => { const line = JSON.stringify(Object.assign({ t: new Date().toISOString() }, o)); fs.appendFileSync(LOG, line + '\n'); console.log(line); };

(async () => {
  const { createTracker } = await import(pathToFileURL(path.join(__dirname, '..', '..', 'servers', 'esh27-mp', 'local-tracker.mjs')).href);
  const T = await createTracker({ port: 0, staticDir: WORLD });
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'soak-mp-'));
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--disable-gpu', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => { let b = ''; ch.stderr.on('data', d => { b += d; const m = b.match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); }); setTimeout(() => rej(new Error('chrome did not start')), 20000); });
  const cdp = new WebSocket(wsUrl); await new Promise(r => cdp.onopen = r);
  let seq = 0; const pend = new Map();
  cdp.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const call = (method, params = {}, sessionId) => new Promise(r => { const id = ++seq; pend.set(id, r); cdp.send(JSON.stringify(Object.assign({ id, method, params }, sessionId ? { sessionId } : {}))); });
  const ROOM = 'soak-' + Date.now().toString(36), peers = []; let made = 0;
  async function addPeer() {
    const nick = 'שחקן' + (++made), url = T.http + '/lab/mp-p2p.html?room=' + encodeURIComponent(ROOM) + '&nick=' + encodeURIComponent(nick) + (PUBLIC ? '' : '&trk=' + encodeURIComponent(T.url));
    const { result } = await call('Target.createTarget', { url }); const tid = result.targetId;
    const a = await call('Target.attachToTarget', { targetId: tid, flatten: true });
    peers.push({ nick, tid, sid: a.result.sessionId, born: Date.now() });
  }
  const ev = async (p, expr) => { const r = await call('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, p.sid); return r.result && r.result.result ? r.result.result.value : null; };
  async function snapshot() {
    return Promise.all(peers.map(async p => {
      const v = await ev(p, 'window.LAB && LAB.sock && LAB.sock.info ? JSON.stringify({role: LAB.sock.info().role, host: LAB.sock.info().host, me: LAB.sock.info().id, sees: [...LAB.peers.values()].map(x => x.nm), links: LAB.sock.info().links, closed: LAB.closed || 0}) : null');
      return Object.assign({ nick: p.nick }, v ? JSON.parse(v) : { err: 'no LAB' });
    }));
  }
  const stats = { checks: 0, okChecks: 0, churns: 0, convergeS: [], fails: [] };
  log({ ev: 'start', room: ROOM, minutes: MIN, peers: N, churnS: CHURN_S, tracker: PUBLIC ? 'public' : T.url, freeMB: Math.round(os.freemem() / 1048576) });
  for (let i = 0; i < N; i++) { await addPeer(); await sleep(1500); }
  const end = Date.now() + MIN * 60000; let nextChurn = Date.now() + CHURN_S * 1000, churnAt = 0;
  while (Date.now() < end) {
    await sleep(CHECK_S * 1000);
    const free = os.freemem() / 1048576; if (free < 600) { log({ ev: 'stop-ram', freeMB: Math.round(free) }); break; }
    const s = await snapshot(); stats.checks++;
    const hosts = new Set(s.map(x => x.host)), full = s.every(x => Array.isArray(x.sees) && x.sees.length === peers.length - 1);
    const good = full && hosts.size === 1 && s.filter(x => x.role === 'host').length === 1;
    if (good) { stats.okChecks++; if (churnAt) { stats.convergeS.push(Math.round((Date.now() - churnAt) / 1000)); churnAt = 0; } }
    else { const sinceChurn = churnAt ? (Date.now() - churnAt) / 1000 : 1e9; if (sinceChurn > 60) stats.fails.push({ t: new Date().toISOString(), s }); }
    if (!good) log({ ev: 'diag', links: s.map(x => x.nick + '=' + (x.links || []).join(',')).join(' | ') });
    log({ ev: 'check', good, hosts: hosts.size, sees: s.map(x => x.nick + ':' + (x.sees ? x.sees.length : 'x') + (x.role === 'host' ? '👑' : '')).join(' '), freeMB: Math.round(free) });
    if (Date.now() >= nextChurn) {
      const h = s.find(x => x.role === 'host'), hp = h && peers.find(p => p.nick === h.nick);
      if (hp) { await call('Target.closeTarget', { targetId: hp.tid }); peers.splice(peers.indexOf(hp), 1); }
      await addPeer(); stats.churns++; churnAt = Date.now(); nextChurn = Date.now() + CHURN_S * 1000;
      log({ ev: 'churn', left: hp ? hp.nick : null, joined: peers[peers.length - 1].nick });
    }
  }
  const cs = stats.convergeS.slice().sort((a, b) => a - b);
  log({ ev: 'summary', checks: stats.checks, okChecks: stats.okChecks, okPct: stats.checks ? Math.round(100 * stats.okChecks / stats.checks) : 0, churns: stats.churns, convergeMedianS: cs.length ? cs[cs.length >> 1] : null, convergeMaxS: cs.length ? cs[cs.length - 1] : null, hardFails: stats.fails.length, tracker: T.stats });
  for (const f of stats.fails.slice(0, 5)) log({ ev: 'fail-detail', f });
  try { cdp.close(); } catch (_) {} ch.kill(); await T.stop(); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (_) {}
  process.exit(stats.fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
