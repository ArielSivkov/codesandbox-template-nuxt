/* 82-rain-night.js – מצב "לילה גשום באשדוד" (לבקשת אריאל, 02.12.2026, לפי צילומים מהאאודי ב-03:12)
 * הפעלה: ?rain=night בכתובת, או YZRainNight(true) מהקונסול. ביטול: YZRainNight(false).
 * מה עושה: שעה 03:12, גשם כבד ועננות מלאה דרך YZW (מקור האמת של מזג האוויר),
 * ושכבת מסך של שמשה רטובה: טיפות שוברות אור, טיפות שזולגות, ובוקה חם של פנסי רחוב.
 * השכבה מלאה ברכב; ברגל/מסוק – חלשה יותר. לא נוגע בקוד של מודולים אחרים. חסכוני לטלפון (חצי רזולוציה, ~30 פריימים).
 */
(function () {
  'use strict';
  let cv = null, ctx = null, raf = 0, drops = [], bokeh = [], on = false, last = 0;
  const DPR = 0.5;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function seed(w, h) {
    drops = []; bokeh = [];
    const n = Math.round((w * h) / 2600);
    for (let i = 0; i < n; i++) drops.push({ x: rnd(0, w), y: rnd(0, h), r: rnd(1, 3.6), v: 0, slide: Math.random() < 0.08 });
    // בוקה: פנס נתרן חם גדול (כמו בצילום), ועוד אורות רחוב ורמזורים מטושטשים
    bokeh.push({ x: w * 0.55, y: h * 0.22, r: Math.min(w, h) * 0.16, c: [255, 236, 190], a: 0.55, star: true });
    const cols = [[255, 214, 150], [255, 60, 50], [80, 140, 255], [60, 230, 120], [255, 245, 220]];
    for (let i = 0; i < 26; i++) {
      const c = cols[Math.random() < 0.6 ? 0 : (1 + (i % 4))];
      bokeh.push({ x: rnd(0, w), y: rnd(0, h * 0.6), r: rnd(4, 14), c, a: rnd(0.12, 0.35) });
    }
  }

  function resize() {
    if (!cv) return;
    const w = Math.round(innerWidth * DPR), h = Math.round(innerHeight * DPR);
    cv.width = w; cv.height = h; seed(w, h);
  }

  function mode() { return document.body.getAttribute('data-yz-mode') || ''; }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 33) return; last = t;
    const w = cv.width, h = cv.height, m = mode();
    const strength = m === 'car' ? 1 : (m === 'dev' || m === 'present' ? 0 : 0.45);
    cv.style.opacity = strength;
    if (!strength) return;
    ctx.clearRect(0, 0, w, h);
    // ערפל לח ותאורה כתומה של רחוב
    const g = ctx.createRadialGradient(w * 0.55, h * 0.22, 0, w * 0.55, h * 0.22, Math.max(w, h) * 0.7);
    g.addColorStop(0, 'rgba(255,220,160,0.10)'); g.addColorStop(1, 'rgba(10,12,18,0.18)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // בוקה
    ctx.globalCompositeOperation = 'lighter';
    for (const b of bokeh) {
      const flick = b.star ? 1 : 0.85 + Math.sin(t / 900 + b.x) * 0.15;
      const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      rg.addColorStop(0, `rgba(${b.c},${b.a * flick})`); rg.addColorStop(0.6, `rgba(${b.c},${b.a * 0.35 * flick})`); rg.addColorStop(1, `rgba(${b.c},0)`);
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.283); ctx.fill();
      if (b.star) { // קרני כוכב מהשבירה בטיפות
        ctx.strokeStyle = `rgba(${b.c},0.18)`; ctx.lineWidth = 1;
        for (let k = 0; k < 8; k++) { const a = k * 0.785 + t / 8000; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + Math.cos(a) * b.r * 1.6, b.y + Math.sin(a) * b.r * 1.6); ctx.stroke(); }
      }
    }
    // טיפות: גוף כהה-שקוף, ברק בצד הפונה לאור, וטיפות שזולגות
    ctx.globalCompositeOperation = 'source-over';
    for (const d of drops) {
      if (d.slide) { d.v = Math.min(d.v + 0.04, 2.2); d.y += d.v; if (d.y > h + 4) { d.y = -4; d.x = rnd(0, w); d.v = 0; } }
      else if (Math.random() < 0.0008) d.slide = true;
      const near = Math.hypot(d.x - w * 0.55, d.y - h * 0.22) < Math.max(w, h) * 0.3;
      ctx.fillStyle = near ? 'rgba(255,238,200,0.35)' : 'rgba(170,190,210,0.16)';
      ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * (d.slide ? 1.6 : 1.1), 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = near ? 'rgba(255,255,240,0.85)' : 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.35, Math.max(0.5, d.r * 0.3), 0, 6.283); ctx.fill();
      if (d.slide && d.v > 0.6) { ctx.strokeStyle = 'rgba(200,215,230,0.12)'; ctx.lineWidth = d.r * 0.8; ctx.beginPath(); ctx.moveTo(d.x, d.y - d.r); ctx.lineTo(d.x, d.y - d.r - d.v * 9); ctx.stroke(); }
    }
    // טיפות חדשות מגיעות כל הזמן
    if (drops.length < 2200 && Math.random() < 0.6) drops.push({ x: rnd(0, w), y: rnd(0, h), r: rnd(0.8, 2.4), v: 0, slide: false });
  }

  function setOn(v) {
    on = !!v;
    if (on) {
      try { if (window.YZW && YZW.setTime) YZW.setTime({ min: 3 * 60 + 12 }); } catch (e) {}
      try { if (window.YZW && YZW.setWeather) YZW.setWeather({ mode: 'manual', rain: 8, cloud: 1, visibility: 3500, windSpeed: 6, source: 'לילה גשום' }); } catch (e) {}
      if (!cv) {
        cv = document.createElement('canvas'); cv.id = 'yzRainNight';
        cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:15;filter:blur(0.4px);transition:opacity .4s';
        document.body.appendChild(cv); ctx = cv.getContext('2d'); addEventListener('resize', resize);
      }
      resize(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    } else if (cv) {
      cancelAnimationFrame(raf); cv.remove(); cv = null; ctx = null; removeEventListener('resize', resize);
      try { if (window.YZW && YZW.setWeather) YZW.setWeather({ mode: 'live' }); YZW.setTime({ preset: 'now' }); } catch (e) {}
    }
    return on;
  }

  window.YZRainNight = setOn;
  if (/[?&]rain=night\b/.test(location.search)) {
    const go = () => setTimeout(() => setOn(true), 1500); // אחרי שהמארח והמתאמים עולים
    if (document.readyState === 'complete') go(); else addEventListener('load', go);
  }
})();
