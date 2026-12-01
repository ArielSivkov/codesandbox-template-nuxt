// השומר – סיור אוטומטי בעולם (02.12.2026, בקשת אריאל: "בינה שחיה בתוך המשחק, מצלמת ומחפשת באגים").
//   node integration/tools/shomer/patrol.js [base-url] [out-dir] [--local-tiles] [--strict]
// מה הסיור עושה: עולה לעולם בגודל טלפון (360×800), עובר בנקודת הפתיחה ובכל שערי הכניסה (adapters/69-gates.js),
//   ובכל תחנה: מצלם, בודק שהדמות על הקרקע ולא בתוך בניין, שהאריחים נטענו, שאין שגיאות דף, ושכפתורי המסך לא מכוסים.
// מה יוצא: <out>/report.json, <out>/report.md (עברית, ממוין לפי חומרה), <out>/shots/*.png, וצילום "מהאוויר" אחד.
// מה הסיור לא יודע: הוא רואה בעיבוד תוכנה (איטי, לא כמו טלפון) – קצב התמונות נרשם אבל לא נשפט; הוא לא שומע, ולא יודע אם כיף.
// --local-tiles: האריחים הארציים מוגשים מקומית רק לאזור ירושלים → 404 על אריחים אחרים אינו ממצא.
// --strict: קוד יציאה 1 כשיש ממצא "חוסם" (לשער ב-CI). בלי זה: קוד 0 תמיד, חוץ מקריסת הסיור עצמו (2).
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('/tmp/pw/node_modules/playwright'); } })();
const fs = require('fs'), path = require('path');
const ITM = require('../../world/js/itm.js'), GATES = require('../../world/adapters/69-gates.js');
const args = process.argv.slice(2), flags = new Set(args.filter(a => a.startsWith('--'))), pos = args.filter(a => !a.startsWith('--'));
const BASE = pos[0] || 'http://localhost:8940/world/index.html?globe=0', OUT = pos[1] || '/tmp/shomer/out';
const LOCAL = flags.has('--local-tiles'), STRICT = flags.has('--strict');
const SEV = { block: 'חוסם', major: 'חמור', minor: 'קל' };

(async () => {
  fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
  const t00 = Date.now(), findings = [], stops = [];
  const add = (sev, where, what, evidence) => findings.push({ sev, where, what, evidence: evidence || '' });
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  let pageErrs = [], conErrs = [], http = [];
  p.on('pageerror', e => pageErrs.push((e.message || String(e)).slice(0, 200) + ' @ ' + ((e.stack || '').split('\n')[1] || '').trim().slice(0, 140)));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) conErrs.push(m.text().slice(0, 200)); });
  p.on('response', r => { const s = r.status(); if (s < 400) return; const u = r.url(); if (LOCAL && /\/il\/tiles\//.test(u)) return; http.push(s + ' ' + u.replace(/^https?:\/\/[^/]+/, '').slice(0, 120)); });

  // ---------- עלייה
  await p.goto(BASE + '&auto&nointro', { waitUntil: 'domcontentloaded', timeout: 120000 });
  const up = await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs && window.G27, null, { timeout: 180000 }).then(() => true, () => false);
  if (!up) { add('block', 'עלייה', 'העולם לא עלה תוך 3 דקות', (await p.evaluate(() => (document.getElementById('lerr') || {}).textContent || (document.getElementById('lmsg') || {}).textContent || '').catch(() => '')));
    await p.screenshot({ path: path.join(OUT, 'shots', '00-boot-failed.png') }).catch(() => {}); }
  const hasGates = up && await p.evaluate(() => !!window.YZGates);
  if (up && !hasGates) add('block', 'עלייה', 'מודול השערים (YZGates) לא נטען', '');

  const measure = () => p.evaluate(async () => {
    const S = G27.S, W = G27.W, x = S.p.x, z = S.p.z, R = YZW.world.renderer.info.render;
    const f0 = R.frame, t0 = performance.now(); await new Promise(r => setTimeout(r, 2000)); const fps = (R.frame - f0) / ((performance.now() - t0) / 1000);
    let bld = 0; for (const t of W.tiles.values()) if (t.blds) bld += t.blds.length;
    // כפתורי המסך: האם מה שנמצא במרכז כל כפתור גלוי הוא הכפתור עצמו (ולא חלון אחר שמכסה אותו)
    const covered = []; const els = [...document.querySelectorAll('button, [role=button], .btn, #mm, #mode, #joy, #bMenu, #bEnv, #bA, #bB')];
    const seen = new Set();
    for (const el of els) { if (seen.has(el)) continue; seen.add(el); const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (r.width < 24 || r.height < 24 || cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) continue;
      if (el.closest('#menu, #env, #card, #mine, #load')) continue;   // חלונות שנפתחים לפי בקשה – לא חלק מהמסך הקבוע
      const top = document.elementFromPoint(cx, cy); if (!top || top === el || el.contains(top) || top.contains(el)) continue;
      const nm = e => (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') + ' "' + (e.textContent || '').trim().slice(0, 18) + '"';
      covered.push(nm(el) + ' ← מכוסה על ידי ' + nm(top)); }
    return { E: x + W.OX, N: W.OY - z, y: S.p.y, ground: Math.max(W.H(x, z), 0), inB: !!W.buildingAt(x, z), tiles: W.tiles.size, bld, pending: W.pending(), fps: +fps.toFixed(1),
      calls: YZW.world.stats.calls, tris: YZW.world.stats.tris, mode: YZW.mode(), covered: covered.slice(0, 8) };
  });
  const flush = where => { for (const e of pageErrs) add('block', where, 'שגיאת דף', e); for (const e of [...new Set(conErrs)].slice(0, 4)) add('minor', where, 'שגיאה במסוף', e);
    for (const h of [...new Set(http)].slice(0, 5)) add('major', where, 'קובץ לא נטען', h); pageErrs = []; conErrs = []; http = []; };
  const judge = (st, where) => {
    if (st.inB) add('block', where, 'הדמות בתוך בניין', `מיקום ${Math.round(st.E)}/${Math.round(st.N)}`);
    if (st.y < st.ground - 3) add('block', where, 'הדמות מתחת לקרקע', `y=${st.y.toFixed(1)} קרקע=${st.ground.toFixed(1)}`);
    else if (st.mode === 'walk' && st.y > st.ground + 5) add('major', where, 'הדמות מרחפת מעל הקרקע', `y=${st.y.toFixed(1)} קרקע=${st.ground.toFixed(1)}`);
    if (st.pending > 0) add('major', where, 'אריחים עוד בטעינה אחרי ההמתנה', `ממתינים: ${st.pending}`);
    if (st.bld === 0) add('major', where, 'אין אף בניין באריחים הטעונים', `אריחים: ${st.tiles}`);
    for (const c of st.covered) add('major', where, 'כפתור מכוסה במסך טלפון', c);
  };
  const shot = async name => { const f = path.join('shots', name + '.png'); await p.screenshot({ path: path.join(OUT, f) }).catch(() => {}); return f; };

  if (up) {
    // ---------- תחנה 0: נקודת הפתיחה (אשדוד)
    await p.waitForTimeout(2500); const st = await measure(); st.id = 'home'; st.name = 'נקודת הפתיחה (אשדוד)'; st.shot = await shot('00-home');
    judge(st, st.name); flush(st.name); stops.push(st);
    // ---------- השערים
    if (hasGates) for (const [i, g] of GATES.GATES.entries()) {
      const where = GATES.label(g);
      const res = await p.evaluate(id => Promise.race([YZGates.go(id), new Promise(r => setTimeout(() => r({ ok: false, why: 'timeout-30s' }), 30000))]), g.id).catch(e => ({ ok: false, why: 'evaluate: ' + e.message.slice(0, 80) }));
      await p.waitForTimeout(2500); const s = await measure().catch(e => null);
      if (!s) { add('block', where, 'המדידה נכשלה אחרי הקפיצה', ''); flush(where); continue; }
      s.id = g.id; s.name = where; s.gate = res; s.shot = await shot(String(i + 1).padStart(2, '0') + '-' + g.id);
      const r = ITM.wgs84ToItm(g.lat, g.lon), e = ITM.itmToSample(r.E, r.N); s.dist = +Math.hypot(s.E - e.E, s.N - e.N).toFixed(1);
      if (!res || !res.ok) add('block', where, 'השער נכשל', JSON.stringify(res).slice(0, 160));
      else { if (!res.loaded) add('major', where, 'השער נפתח לפני שהאזור נטען', `המתנה ${res.waitMs} מ"ש`); else if (res.waitMs > 8000) add('minor', where, 'השער איטי', `${res.waitMs} מ"ש`);
        if (s.dist > 40) add('block', where, 'נחתנו רחוק מהשער', `${s.dist} מ'`);
        if (g.city === 'jerusalem' && !(s.ground > 550 && s.ground < 900)) add('block', where, 'גובה הקרקע לא מתאים לירושלים', `${s.ground.toFixed(0)} מ'`); }
      judge(s, where); flush(where); stops.push(s);
    }
  } else flush('עלייה');
  await b.close();

  // ---------- דוח
  // אותו ממצא בכמה תחנות = ממצא אחד עם רשימת התחנות (כפתור מכוסה חוזר בכל תחנה – זה באג אחד, לא תשעה)
  const order = { block: 0, major: 1, minor: 2 }, uniq = new Map();
  for (const f of findings) { const k = f.sev + '|' + f.what + '|' + f.evidence; if (!uniq.has(k)) uniq.set(k, { sev: f.sev, what: f.what, evidence: f.evidence, where: [] }); const u = uniq.get(k); if (!u.where.includes(f.where)) u.where.push(f.where); }
  const merged = [...uniq.values()].sort((a, c) => order[a.sev] - order[c.sev] || c.where.length - a.where.length);
  const n = k => merged.filter(f => f.sev === k).length;
  const rep = { v: 1, at: new Date().toISOString(), base: BASE, local_tiles: LOCAL, secs: Math.round((Date.now() - t00) / 1000), stops, findings: merged, counts: { block: n('block'), major: n('major'), minor: n('minor') } };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(rep, null, 1));
  const L = [];
  L.push('# השומר – דוח סיור', '', `${rep.at} · ${rep.secs} שניות · ${stops.length} תחנות · טלפון 360×800, עיבוד תוכנה`, '',
    `**${rep.counts.block} חוסמים · ${rep.counts.major} חמורים · ${rep.counts.minor} קלים**`, '');
  if (!merged.length) L.push('סיור שקט: לא נמצא שום ממצא.', '');
  else { L.push('## ממצאים', ''); let i = 1; for (const f of merged) { const w = f.where.length === stops.length && stops.length > 1 ? 'בכל התחנות' : f.where.length > 2 ? f.where.length + ' תחנות' : f.where.join(' + ');
    L.push(`${i++}. **${SEV[f.sev]}** · ${w} · ${f.what}${f.evidence ? ' — `' + f.evidence.replace(/`/g, "'") + '`' : ''}`); } L.push(''); }
  L.push('## תחנות', '', '| תחנה | מרחק מהשער | קרקע (מ\') | אריחים | בניינים | קצב תמונות* | קריאות ציור | צילום |', '|---|---|---|---|---|---|---|---|');
  for (const s of stops) L.push(`| ${s.name} | ${s.dist === undefined ? '–' : s.dist + " מ'"} | ${s.ground.toFixed(0)} | ${s.tiles} | ${s.bld} | ${s.fps} | ${s.calls} | ${s.shot} |`);
  L.push('', '\\* קצב התמונות נמדד בעיבוד תוכנה בלי כרטיס מסך – הוא לא מייצג טלפון, ונרשם רק כדי לראות שינוי בין לילה ללילה.', '',
    'מה הסיור לא בודק: מראה (יופי, נאמנות לתמונות), קול, תחושת משחק, וטלפון אמיתי.', '');
  fs.writeFileSync(path.join(OUT, 'report.md'), L.join('\n'));
  console.log(`השומר: ${stops.length} תחנות · ${rep.counts.block} חוסמים · ${rep.counts.major} חמורים · ${rep.counts.minor} קלים · דוח: ${path.join(OUT, 'report.md')}`);
  process.exit(STRICT && rep.counts.block ? 1 : 0);
})().catch(e => { console.error('השומר קרס:', e); process.exit(2); });
