#!/usr/bin/env node
// מזג אוויר: משתנים מצטברים של Open-Meteo נדגמים לפי המרווח שהם מתארים (10.12.2026).
// מקור: תיעוד Open-Meteo Forecast API (open-meteo.com/en/docs, טבלת hourly):
//   precipitation  – "Preceding hour sum"  – "Total precipitation (rain, showers, snow) sum of the preceding hour"
//   wind_gusts_10m – "Preceding hour max"  – "Gusts at 10 meters above ground as a maximum of the preceding hour"
//   temperature_2m / wind_speed_10m / cloud_cover / visibility – "Instant"
//   current – "Current conditions are based on 15-minutely weather model data"; precipitation ב-15 דק' – "Preceding 15 minutes sum"
// הרשומה בזמן b מתארת את (b−1h, b]; בזמן t בתוך המרווח הגשם והמשבים = של b (מדרגה), והעולם מקבל מ"מ/שעה.
// נכשל על הקוד הקודם (אינטרפולציה ליניארית בין a ל-b → הגשם והמשבים הוקדמו בחצי שעה בממוצע; current בלי המרת מרווח).
'use strict';
const path = require('path'), { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '../..');
let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.log('✗ ' + m); } else console.log('✓ ' + m); };
const near = (a, b, e = 1e-9) => a != null && Math.abs(a - b) <= e;

(async () => {
  for (const rel of ['weather/weather.js', 'integration/world/mods/weather/weather.js', 'preview/world/mods/weather/weather.js']) {
    const W = await import(pathToFileURL(path.join(ROOT, rel)).href);
    const H = 3600;  // שניות
    const t0 = 1765360800;   // 10.12.2025 10:00 UTC (unixtime)
    // שלוש שעות: יבש עד 10:00, 4 מ"מ בין 10:00 ל-11:00, 0 בין 11:00 ל-12:00; משבים 5 → 14 → 6
    const json = { latitude: 31.8, longitude: 34.64, utc_offset_seconds: 0, elevation: 20,
      hourly_units: { wind_speed_10m: 'm/s', wind_gusts_10m: 'm/s', precipitation: 'mm' },
      hourly: { time: [t0, t0 + H, t0 + 2 * H], temperature_2m: [18, 20, 19], wind_speed_10m: [3, 5, 4], wind_direction_10m: [270, 280, 290],
        wind_gusts_10m: [5, 14, 6], cloud_cover: [20, 80, 40], precipitation: [0, 4, 0], visibility: [20000, 8000, 15000], pressure_msl: [1012, 1011, 1012], is_day: [1, 1, 1] },
      current_units: { wind_speed_10m: 'm/s', wind_gusts_10m: 'm/s', precipitation: 'mm', interval: 'seconds' },
      current: { time: t0 + 1800, interval: 900, temperature_2m: 19, wind_speed_10m: 4, wind_direction_10m: 275, wind_gusts_10m: 9, cloud_cover: 50,
        precipitation: 0.5, visibility: 12000, pressure_msl: 1011, is_day: 1 } };
    const d = W.normalizeOpenMeteo(json);
    const at = s => W.sampleAt(d.hourly, (t0 + s) * 1000);
    // 10:15 – בתוך השעה הגשומה (10:00–11:00): 4 מ"מ/שעה, לא 1 (אינטרפולציה)
    ok(near(at(900).precip_mm, 4), `${rel}: 10:15 בתוך שעת הגשם → 4 מ"מ/שעה (היה ${0 + 4 * 0.25} באינטרפולציה); קיבלנו ${at(900).precip_mm}`);
    ok(near(at(3300).precip_mm, 4), `${rel}: 10:55 → 4 מ"מ/שעה`);
    // 11:30 – השעה היבשה (11:00–12:00): 0, לא 2
    ok(near(at(H + 1800).precip_mm, 0), `${rel}: 11:30 בשעה היבשה → 0 (היה 2 באינטרפולציה); קיבלנו ${at(H + 1800).precip_mm}`);
    ok(near(at(H).precip_mm, 4), `${rel}: בדיוק 11:00 = סוף שעת הגשם → 4`);
    // משבים: מקסימום השעה שמכילה את t
    ok(near(at(900).gust_ms, 14), `${rel}: משב 10:15 = מקסימום 10:00–11:00 = 14 (היה 7.25); קיבלנו ${at(900).gust_ms}`);
    ok(near(at(H + 1800).gust_ms, 6), `${rel}: משב 11:30 = 6 (היה 10)`);
    ok(at(H + 1800).gust_ms >= at(H + 1800).wind_10m_ms, `${rel}: משב ≥ רוח ממוצעת`);
    // משתנים רגעיים נשארים ליניאריים
    ok(near(at(1800).temp_c, 19) && near(at(1800).wind_10m_ms, 4) && near(at(1800).cloud_cover, 50) && near(at(1800).visibility_m, 14000),
      `${rel}: טמפרטורה/רוח/עננות/ראות (Instant) – ליניארי באמצע השעה`);
    // כיוון רוח דרך הווקטור (לא נשבר)
    ok(Math.abs(at(1800).wind_dir_deg - 276.3) < 1, `${rel}: כיוון רוח באמצע השעה ≈ 276° (וקטורי); קיבלנו ${at(1800).wind_dir_deg.toFixed(1)}`);
    // current: 0.5 מ"מ ב-15 דק' = 2 מ"מ/שעה
    ok(near(d.current.precip_mm, 2), `${rel}: current – 0.5 מ"מ ב-900 ש' → 2 מ"מ/שעה; קיבלנו ${d.current.precip_mm}`);
    // בלי interval – לא מניחים מרווח
    const j2 = JSON.parse(JSON.stringify(json)); delete j2.current.interval;
    ok(near(W.normalizeOpenMeteo(j2).current.precip_mm, 0.5), `${rel}: current בלי interval – נשאר 0.5 (לא מניחים)`);
  }
  // SIM.fromOpenMeteo (מתג 'מזג אוויר חי' בתפריט) – אותה המרה, בשלושת העותקים
  for (const rel of ['integration/world/js/sim.js', 'game/js/sim.js', 'preview/world/js/sim.js']) {
    const g = { window: {} }; global.window = g.window;
    delete require.cache[require.resolve(path.join(ROOT, rel))];
    let SIM; try { SIM = require(path.join(ROOT, rel)); } catch (e) { SIM = null; }
    SIM = SIM && SIM.fromOpenMeteo ? SIM : (global.SIM || g.window.SIM);
    if (!SIM || !SIM.fromOpenMeteo) { ok(false, `${rel}: SIM.fromOpenMeteo לא נטען`); continue; }
    const c = { time: '2026-12-10T12:15', interval: 900, wind_speed_10m: 4, wind_direction_10m: 270, wind_gusts_10m: 8, cloud_cover: 50, precipitation: 0.5 };
    ok(near(SIM.fromOpenMeteo({ current: c }).rain, 2), `${rel}: SIM.fromOpenMeteo – 0.5 מ"מ ב-15 דק' → 2 מ"מ/שעה`);
    const c2 = { ...c }; delete c2.interval;
    ok(near(SIM.fromOpenMeteo({ current: c2 }).rain, 0.5), `${rel}: SIM.fromOpenMeteo בלי interval – 0.5`);
  }
  console.log(`\n${n - fail}/${n} עברו`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
