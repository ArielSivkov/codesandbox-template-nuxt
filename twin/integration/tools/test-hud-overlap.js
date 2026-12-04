// כפתורי המסך לא מכוסים בטלפון (לולאת הבאגים, 02.12.2026; ממצא השומר הראשון): node integration/tools/test-hud-overlap.js [url]
// בשני גדלי טלפון (360×800, Pixel 7 412×915): מה שגלוי במרכז כל כפתור קבוע (#top, המפה הקטנה, הקפיצה/הירידה) הוא הכפתור עצמו,
// ולא תווית צפה (SpaceX, גרסה) שיושבת מעליו. נכשל על הקוד הישן: תווית ה-SpaceX ב-left:172px כיסתה את מצב התנועה, "⋯" ו-☰.
const { chromium } = (() => { for (const m of [process.env.PW_MODULE, 'playwright', '/tmp/pw/node_modules/playwright'].filter(Boolean)) { try { return require(m); } catch (e) {} } throw new Error('playwright לא נמצא'); })();
(async () => {
  const base = process.argv[2] || 'http://localhost:8940/world/index.html?auto&nat=0';
  const b = await chromium.launch({ executablePath: process.env.PW_CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  for (const [w, h] of [[360, 800], [390, 844], [412, 915], [800, 360], [915, 412], [320, 568]]) {   // לאורך ולרוחב; 320×568 = הטלפון הקטן ביותר
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '&nointro', { timeout: 120000 });
    await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs && document.getElementById('yzw-spacex-a27-pill'), null, { timeout: 180000 });
    await p.waitForFunction(() => /fps/.test((document.getElementById('yzw-version-badge') || {}).textContent || ''), null, { timeout: 40000 }).catch(() => {});   // התג מתרחב כשמופיע "60fps" – בודקים אחרי שהגיע לרוחבו המלא
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => {
      const nm = e => (e.id ? '#' + e.id : e.tagName.toLowerCase()) + ' "' + (e.textContent || '').trim().slice(0, 14) + '"';
      const els = [...document.querySelectorAll('#top button, #top .btn, #mm, #bA, #bB')], covered = [], checked = [];
      for (const el of els) { const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (r.width < 20 || r.height < 20 || cs.display === 'none' || cs.visibility === 'hidden') continue;
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) continue;
        checked.push(nm(el)); const t = document.elementFromPoint(cx, cy);
        if (t && t !== el && !el.contains(t) && !t.contains(el)) covered.push(nm(el) + ' ← ' + nm(t)); }
      const pill = document.getElementById('yzw-spacex-a27-pill'), pr = pill.getBoundingClientRect();
      // תוויות המפתחים (גרסה, SpaceX) לא יושבות זו על זו ולא על כפתורי הפס העליון (לרוחב: pill ב-left:172px ישב על תג הגרסה ברוחב 186)
      const lab = ['yzw-version-badge', 'yzw-spacex-a27-pill'].map(i => document.getElementById(i)).filter(Boolean), over = [];
      const ov = (a, b) => { const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return x > 4 && y > 4; };
      for (let i = 0; i < lab.length; i++) { const a = lab[i].getBoundingClientRect(); for (let j = i + 1; j < lab.length; j++) if (ov(a, lab[j].getBoundingClientRect())) over.push(nm(lab[i]) + ' × ' + nm(lab[j]));
        for (const el of document.querySelectorAll('#top button, #top .btn')) { const c = getComputedStyle(el); if (c.display !== 'none' && ov(a, el.getBoundingClientRect())) over.push(nm(lab[i]) + ' × ' + nm(el)); } }
      return { covered, over, checked, pillOn: getComputedStyle(pill).display !== 'none' && pr.width > 0 && pr.right <= innerWidth && pr.bottom <= innerHeight };
    });
    ok(r.checked.length >= 3, `${w}×${h}: נבדקו ${r.checked.length} כפתורים קבועים (${r.checked.join(', ')})`);
    ok(r.covered.length === 0, `${w}×${h}: אף כפתור לא מכוסה` + (r.covered.length ? ' – ' + r.covered.join(' | ') : ''));
    ok(r.over.length === 0, `${w}×${h}: תוויות המפתחים לא חופפות זו לזו ולכפתורי הפס` + (r.over.length ? ' – ' + r.over.join(' | ') : ''));
    ok(r.pillOn, `${w}×${h}: תווית ה-SpaceX עדיין נגישה בתוך המסך (הוזזה, לא הוסתרה)`);
    if (h > w) {   // משוב אריאל 04.12: לוחות HUD פתוחים (זמנים, סוכנים, קו) ירדו על פס הרוח/הגובה וזה על זה
      const n = await p.evaluate(() => document.querySelectorAll('#yzHUDp>div').length);
      for (let i = 0; i < n; i++) { await p.evaluate(i => { const d = document.querySelectorAll('#yzHUDp>div')[i]; if (d) d.click(); }, i); await p.waitForTimeout(300); }
      await p.waitForTimeout(700);
      const q = await p.evaluate(() => { const hud = document.getElementById('hud'), hr = hud.getBoundingClientRect(), ds = [...document.querySelectorAll('#yzHUDp>div')];
        const open = ds.filter(d => !d.classList.contains('c')).length, low = Math.max(0, ...ds.map(d => d.getBoundingClientRect().bottom));
        return { n: ds.length, open, low: Math.round(low), hudTop: Math.round(hr.top), hudOn: hud.offsetParent !== null }; });
      ok(q.n < 2 || q.open <= 1, `${w}×${h}: אחרי נגיעה בכל ${q.n} לוחות ה-HUD – לכל היותר אחד פתוח (${q.open})`);
      ok(!q.hudOn || q.low <= q.hudTop, `${w}×${h}: הלוחות נגמרים מעל פס הרוח/הגובה (תחתית ${q.low} ≤ ${q.hudTop})`);
    }
    ok(errs.length === 0, `${w}×${h}: בלי שגיאות דף` + (errs.length ? ' – ' + errs[0] : ''));
    await ctx.close();
  }
  await b.close(); console.log(fail ? `נכשלו ${fail}` : 'הכול עבר'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
