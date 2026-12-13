// נגישות בסיסית של הממשק (לולאת הבאגים, סבב 7, 02.12.2026): node integration/tools/test-a11y.js [url]
// במסך הראשי ובכל גיליון (מצבים, הגדרות, תוספים, ביצועים): אין מזהים כפולים, לכל כפתור/קישור/שדה גלוי יש שם נגיש, אין aria-labelledby שבור, לכל תמונה alt.
// נכשל על הקוד הישן: שדה התאריך #yzDate בהגדרות בלי שם נגיש.
const { chromium } = (() => { for (const m of [process.env.PW_MODULE, 'playwright', '/tmp/pw/node_modules/playwright'].filter(Boolean)) { try { return require(m); } catch (e) {} } throw new Error('playwright לא נמצא'); })();
(async () => {
  const base = process.argv[2] || 'http://localhost:8940/world/index.html?auto&nat=0';
  const b = await chromium.launch({ executablePath: process.env.PW_CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '&nointro', { timeout: 120000 }); await p.waitForFunction(() => window.YZW && YZW.world.stats.startMs, null, { timeout: 180000 }); await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => {
    const out = {}, sl = ms => new Promise(r => setTimeout(r, ms));
    const scan = () => { const o = {}, ids = {}; document.querySelectorAll('[id]').forEach(e => ids[e.id] = (ids[e.id] || 0) + 1); o.dupIds = Object.entries(ids).filter(([k, v]) => v > 1).map(([k, v]) => k + '×' + v);
      const name = e => (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim();
      o.noName = [...document.querySelectorAll('button, [role=button], a[href], input:not([type=hidden]), select, textarea')].filter(e => getComputedStyle(e).display !== 'none' && !name(e) && !(e.labels && e.labels.length)).map(e => (e.id ? '#' + e.id : e.tagName + '.' + String(e.className).split(' ')[0]));
      o.noAlt = [...document.querySelectorAll('img:not([alt])')].map(e => (e.src || '').slice(-30));
      o.badAria = [...document.querySelectorAll('[aria-labelledby],[aria-describedby]')].filter(e => ['aria-labelledby', 'aria-describedby'].some(a => e.getAttribute(a) && !document.getElementById(e.getAttribute(a)))).map(e => e.id || e.tagName); return o; };
    out.main = scan();
    for (const s of ['modes', 'settings', 'modules', 'perf']) { YZW.openSheet(s); await sl(700); out[s] = scan(); YZW.closeSheet(); await sl(200); }
    return out; });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  for (const [k, o] of Object.entries(r)) for (const [what, label] of [['dupIds', 'מזהים כפולים'], ['noName', 'בלי שם נגיש'], ['noAlt', 'תמונה בלי alt'], ['badAria', 'aria שבור']]) ok(o[what].length === 0, `${k}: ${label}` + (o[what].length ? ' – ' + o[what].slice(0, 5).join(', ') : ''));
  ok(errs.length === 0, 'בלי שגיאות דף' + (errs.length ? ' – ' + errs[0] : ''));
  await b.close(); console.log(fail ? `נכשלו ${fail}` : 'הכול עבר'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
