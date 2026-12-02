// בדיקות Q13 — מצב סריקה בקטעי וידאו קצרים וחופפים (1–3 ש׳) ב-scan_esh27_v3.html:
//   node twin/scan/test-video-clip.js --unit     (בדיקות יחידה טהורות ללא דפדפן, רץ ב-ci.sh unit)
//   node twin/scan/test-video-clip.js            (בדיקות יחידה + דפדפן Playwright מלא)
//   node twin/scan/test-video-clip.js --break    (שבירות מכוונות לוידוא שהבדיקות תופסות כל שבר)
'use strict';
const fs = require('fs');
const path = require('path');

const HTML0 = fs.readFileSync(path.join(__dirname, 'scan_esh27_v3.html'), 'utf8');
const SW = fs.readFileSync(path.join(__dirname, 'scan_sw.js'), 'utf8');
const KEY = 'TESTKEY_vclip_13';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function extractCore(html) {
  const m = /\/\/ VIDEO-CLIP-CORE-BEGIN[\s\S]*?\/\/ VIDEO-CLIP-CORE-END/.exec(html);
  if (!m) throw new Error('VIDEO-CLIP-CORE block not found in scan_esh27_v3.html');
  return new Function(
    m[0] + '\nreturn { VIDEO_CLIP_CFG, clampClipSec, clampClipFps, rgbaToGray, lumaSharpness, frameMad, computeOverlapScore, selectBestSlotFrame, evaluateClipSession };'
  )();
}

function makePatternGray(w, h, shiftX = 0, shiftY = 0, blur = false) {
  const g = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = x + shiftX;
      const sy = y + shiftY;
      // Rich non-repeating architectural-like texture
      const v =
        (((sx * 17 + sy * 31) % 23 < 11 ? 185 : 55) +
          ((Math.floor(sx / 4) + Math.floor(sy / 4)) % 2 === 0 ? 45 : -30) +
          ((sx * sx + sy * 7) % 37)) &
        255;
      g[y * w + x] = Math.max(0, Math.min(255, v));
    }
  }
  if (!blur) return g;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const yy = Math.max(0, Math.min(h - 1, y + dy));
          const xx = Math.max(0, Math.min(w - 1, x + dx));
          s += g[yy * w + xx];
          c++;
        }
      }
      out[y * w + x] = Math.round(s / c);
    }
  }
  return out;
}

function runUnitSuite(html, check) {
  const C = extractCore(html);
  check(C.clampClipSec(0) === 1 && C.clampClipSec(2) === 2 && C.clampClipSec(9) === 3, 'אורך קטע נתחם ל-1..3 שניות');
  check(C.clampClipFps(1) === 2 && C.clampClipFps(4) === 4 && C.clampClipFps(30) === 8, 'קצב פריימים נתחם ל-2..8fps');

  // RGBA -> Gray
  const rgba = new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255]);
  const gr = C.rgbaToGray(rgba, 2, 1);
  check(gr[0] >= 250 && gr[1] === 0, 'המרת RGBA לגווני אפור מדויקת');

  // Sharpness distinguishes crisp vs blurred vs flat
  const W = 64, H = 48;
  const sharp = makePatternGray(W, H, 0, 0, false);
  const blurry = makePatternGray(W, H, 0, 0, true);
  const flat = new Uint8Array(W * H).fill(128);
  const sSharp = C.lumaSharpness(sharp, W, H);
  const sBlur = C.lumaSharpness(blurry, W, H);
  const sFlat = C.lumaSharpness(flat, W, H);
  check(sSharp > sBlur * 3 && sSharp > 100 && sFlat === 0, `מדד חדות מבדיל חד (${sSharp}) מטושטש (${sBlur}) ומשטח אחיד (${sFlat})`);

  // MAD
  const shifted = makePatternGray(W, H, 2, 0, false);
  check(C.frameMad(sharp, sharp) === 0 && C.frameMad(sharp, shifted) > 20, `הפרש MAD בין פריימים (זהה=0, מוזז=${C.frameMad(sharp, shifted)})`);

  // Overlap score: identical = 1.0, shifted overlap high, inverted/unrelated low
  const ow = 32, oh = 24;
  const a = makePatternGray(ow, oh, 0, 0, false);
  const bShift = makePatternGray(ow, oh, 2, 1, false);
  const bInv = new Uint8Array(a.map((v) => 255 - v));
  const ovSame = C.computeOverlapScore(a, a, ow, oh, 4);
  const ovShift = C.computeOverlapScore(a, bShift, ow, oh, 4);
  const ovBad = C.computeOverlapScore(a, bInv, ow, oh, 4);
  check(ovSame.score === 1 && ovSame.overlapPct === 100, `חפיפה זהה = ${ovSame.overlapPct}%`);
  check(ovShift.score >= 0.7 && ovShift.dx === -2 && ovShift.dy === -1, `חפיפה עם הזזה (2,1) זוהתה: ${ovShift.overlapPct}% (dx=${ovShift.dx}, dy=${ovShift.dy})`);
  check(ovBad.score < 0.35, `סצנה לא חופפת מקבלת ציון נמוך (${ovBad.overlapPct}%)`);

  // Sharp-slot selection: picks sharpest, drops static duplicate mid-clip, preserves anchor
  const pick1 = C.selectBestSlotFrame([
    { gray: blurry, sharpness: sBlur, id: 'b' },
    { gray: sharp, sharpness: sSharp, id: 's' },
    { gray: flat, sharpness: 0, id: 'f' }
  ], null, { isAnchor: false });
  check(pick1.keep && pick1.chosen.id === 's' && !pick1.blurWarning, 'בחירת הפריים החד ביותר בחלון הזמן');

  const pickStatic = C.selectBestSlotFrame([{ gray: sharp, sharpness: sSharp, id: 'dup' }], sharp, { isAnchor: false });
  check(!pickStatic.keep && pickStatic.reason === 'static-duplicate', 'פריים כפול בעמידה מסונן באמצע קטע');

  const pickAnchor = C.selectBestSlotFrame([{ gray: sharp, sharpness: sSharp, id: 'anc' }], sharp, { isAnchor: true });
  check(pickAnchor.keep, 'עוגן תחילת/סוף קטע נשמר תמיד גם בעמידה');

  // Session continuity evaluation
  const evGood = C.evaluateClipSession([
    { id: 'c1', keptFrames: 8, sharpFrames: 8, overlapPrev: null },
    { id: 'c2', keptFrames: 8, sharpFrames: 7, overlapPrev: { overlapPct: 78 } }
  ]);
  const evGap = C.evaluateClipSession([
    { id: 'c1', keptFrames: 8, sharpFrames: 8, overlapPrev: null },
    { id: 'c2', keptFrames: 8, sharpFrames: 8, overlapPrev: { overlapPct: 22 } }
  ]);
  check(evGood.readyForRecon && evGood.allBridged && evGood.minOverlapPct === 78, 'הערכת סשן חופף מאשרת מוכנות לשחזור');
  check(!evGap.allBridged && !evGap.readyForRecon, 'סשן עם נתק חפיפה (22%) נדחה בהערכת הסשן');
}

async function runBrowserSuite(html, check) {
  const { chromium } = require(process.env.PW || 'playwright');
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  try {
    const ctx = await browser.newContext({
      geolocation: { latitude: 31.7905, longitude: 34.6402, accuracy: 4 },
      permissions: ['geolocation', 'camera'],
      viewport: { width: 380, height: 800 }
    });
    const uploads = [];
    const foreign = [];
    const errors = [];
    ctx.on('request', (rq) => {
      const u = rq.url();
      if (!/^https:\/\/scan\.esh27\.com\//.test(u) && !/^(blob|data):/.test(u)) foreign.push(u);
    });
    await ctx.route('https://scan.esh27.com/**', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
      if (u.pathname === '/sw.js') return route.fulfill({ status: 200, contentType: 'application/javascript', body: SW });
      if (u.pathname === '/api/profile') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, active: false, limits: { inlineMaxBytes: 1800000, maxFrameBytes: 24000000 } }) });
      }
      if (u.pathname === '/api/upload') {
        const body = req.postDataBuffer() || Buffer.alloc(0);
        let meta = {};
        try { meta = JSON.parse(Buffer.from(req.headers()['x-meta'] || '', 'base64url').toString()); } catch (_) {}
        uploads.push({ session: u.searchParams.get('session'), name: u.searchParams.get('name'), bytes: body.length, meta });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, storage: 'd1', chunks: 0 }) });
      }
      return route.fulfill({ status: 204, body: '' });
    });

    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('https://scan.esh27.com/?k=' + KEY);
    await page.waitForFunction(() => { const v = document.getElementById('camVideo'); return v && v.videoWidth > 0; }, null, { timeout: 15000 });
    await sleep(600);

    // 1. Toggle Video Clip mode ON via chip button
    check(!(await page.$eval('#videoClipBar', (e) => e.classList.contains('on'))), 'כבוי בברירת מחדל (לא מפריע לצילום רגיל)');
    await page.$eval('#videoClipBtn', (b) => b.click());
    await sleep(200);
    check(await page.$eval('#videoClipBar', (e) => e.classList.contains('on')), 'לחיצה על "וידאו קצר" פותחת את פס הקטעים');
    check((await page.textContent('#spacingPill')).includes('קטע 2 ש׳'), 'תג הריווח מראה מצב קטע: ' + (await page.textContent('#spacingPill')).trim());

    // 2. Choose 1s duration and record clip #1
    await page.$eval('.vc-dur-btn[data-vc-sec="1"]', (b) => b.click());
    await sleep(150);
    check((await page.textContent('#spacingPill')).includes('קטע 1 ש׳'), 'בחירת אורך קטע 1 ש׳ מעדכנת את התצוגה');
    await page.$eval('#vcRecordBtn', (b) => b.click());
    const t0 = Date.now();
    while (uploads.filter((u) => u.meta.videoClip).length < 2 && Date.now() - t0 < 12000) await sleep(150);
    await sleep(1600); // wait for clip #1 to finish & upload all kept frames

    const c1 = uploads.filter((u) => u.meta.videoClip && u.meta.videoClip.clipIndex === 0);
    check(c1.length >= 2 && c1.length <= 4, `קטע #1 העלה ${c1.length} פריימים חדים (2–4 לקטע של 1 ש׳ @4fps)`);
    check(c1[0].meta.videoClip.isAnchor === 'start' && c1[c1.length - 1].meta.videoClip.isAnchor === 'end', 'לקטע #1 יש עוגני start ו-end לשחזור');
    check(c1.every((u) => u.meta.reason === 'video-clip' && u.meta.capture.fallback === 'video-clip' && u.meta.capture.bytes === u.bytes && u.meta.videoClip.candidatesChecked >= 1), 'כל פריים בקטע מתויג video-clip עם meta אמיתי ובדיקת חדות');

    // 3. Live inter-clip overlap pill & ghost anchor active before clip #2
    await sleep(600);
    const ovText = (await page.textContent('#vcOverlapPill')).trim();
    check(/חפיפה \d+%/.test(ovText), 'מד חפיפה חי לקטע הקודם פעיל: ' + ovText);

    // 4. Record clip #2 and verify bridge overlapPrev links to clip #1
    await page.$eval('#vcRecordBtn', (b) => b.click());
    const t1 = Date.now();
    while (uploads.filter((u) => u.meta.videoClip && u.meta.videoClip.clipIndex === 1).length < 2 && Date.now() - t1 < 12000) await sleep(150);
    await sleep(1600);

    const c2 = uploads.filter((u) => u.meta.videoClip && u.meta.videoClip.clipIndex === 1);
    const bridge = c2[0] && c2[0].meta.videoClip && c2[0].meta.videoClip.overlapPrev;
    check(c2.length >= 2 && bridge && bridge.clipId === c1[0].meta.videoClip.clipId && bridge.overlapPct >= 55, `קטע #2 מגושר לקטע #1 (חפיפה ${bridge ? bridge.overlapPct : 0}%)`);
    check(new Set(uploads.map((u) => u.name)).size === uploads.length, 'אין דריסת שמות קבצים בין קטעים');

    // 5. URL activation ?vclip=1&vsec=3 scrubs params and activates 3s mode
    const p2 = await ctx.newPage();
    p2.on('pageerror', (e) => errors.push(String(e)));
    await p2.goto('https://scan.esh27.com/?k=' + KEY + '&vclip=1&vsec=3');
    await sleep(700);
    check(!/vclip=|vsec=/.test(p2.url()) && (await p2.$eval('#videoClipBar', (e) => e.classList.contains('on'))) && (await p2.textContent('#spacingPill')).includes('קטע 3 ש׳'), 'פתיחה עם ?vclip=1&vsec=3 מפעילה קטע 3 ש׳ ומנקה את הכתובת');
    await p2.close();

    check(foreign.length === 0, 'אין בקשות רשת חיצוניות' + (foreign.length ? ': ' + foreign[0] : ''));
    check(errors.length === 0, 'אין שגיאות JS' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await ctx.close();
  } finally {
    await browser.close();
  }
}

const BREAKS = [
  ['מדד החדות מחזיר 0 תמיד', 'unit', (s) => s.replace('return +Math.max(0, sum2 / count - mean * mean).toFixed(2);', 'return 0;')],
  ['מדד החפיפה מחזיר 100% גם לסצנה שונה', 'unit', (s) => s.replace('var score = Math.max(0, zncc) * (1 - 0.35 * shiftFrac);', 'var score = 1;')],
  ['עוגן קטע נזרק בעמידה', 'unit', (s) => s.replace('if (!isAnchor && prevKeptGray && mad < minMad) {', 'if (prevKeptGray && mad < minMad) {')],
  ['meta.videoClip לא מצורף לצילום', 'browser', (s) => s.replace('if (opt.videoClip) meta.videoClip = opt.videoClip;', '')],
  ['חפיפה לקטע הקודם לא נרשמת בעוגן ההתחלה', 'browser', (s) => s.replace('if (isFirst && ac.overlapPrev) vcMeta.overlapPrev = ac.overlapPrev;', '')]
];

(async () => {
  const unitOnly = process.argv.includes('--unit');
  const doBreak = process.argv.includes('--break');
  if (doBreak) {
    let bad = 0;
    for (const [name, kind, mut] of BREAKS) {
      if (unitOnly && kind !== 'unit') continue;
      const broken = mut(HTML0);
      if (broken === HTML0) { console.log('❌ השבירה לא שינתה את הקוד: ' + name); bad++; continue; }
      const failed = [];
      const chk = (ok, m) => { if (!ok) failed.push(m); };
      try {
        if (kind === 'unit') runUnitSuite(broken, chk);
        else await runBrowserSuite(broken, chk);
      } catch (e) { failed.push('חריגה: ' + String(e.message || e).slice(0, 80)); }
      console.log((failed.length ? '✅ נתפס: ' : '❌ לא נתפס: ') + name + ' [' + kind + ']' + (failed.length ? ' → ' + failed[0].slice(0, 75) : ''));
      if (!failed.length) bad++;
    }
    process.exit(bad ? 1 : 0);
  }
  let fail = 0;
  const check = (ok, m) => { console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) fail++; };
  console.log('— Q13 video-clip unit —');
  runUnitSuite(HTML0, check);
  if (!unitOnly) {
    console.log('— Q13 video-clip browser —');
    await runBrowserSuite(HTML0, check);
  }
  console.log(fail ? '❌ נכשלו ' + fail : 'הכול עבר');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
