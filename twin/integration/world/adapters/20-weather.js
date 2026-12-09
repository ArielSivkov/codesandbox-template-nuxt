/* מתאם: מחלקת מזג האוויר (swarm/weather/weather.js — ES module, לא זורק על רשת).
 * מצב "חי": getWeather → sampleAt(זמן העולם) → YZW.setWeather (מקור אמת יחיד; המשחק, הצל, הים, הצמחייה והרחפן קוראים משם).
 * ראות → ערפל ליניארי של המשחק (far ≈ ראות, קושמידר 2%); AQI → אובך (מטופל במודול האווירה).
 * פער ממשק (נרשם ביומן): הגשם החזותי של המחלקה (shader, 4000 טיפות) נמצא רק ב-demo.html — לא מיוצא כמודול, לכן הגשם של המשחק נשאר.
 */
(function (root) {
  'use strict';
  let WX = null, data = null, lastSampleT = 0, fetching = false, savedFog = null, gen = 0, lastWorld = null;
  function restoreFog(world) {
    world = world || lastWorld;
    let wwx = null;
    try { wwx = world && world.weather; } catch (_) { wwx = null; }
    if (!savedFog) { if (wwx) try { wwx._baseFog = null; } catch (_) {} return; }
    let f = null;
    try { f = world && world.scene && world.scene.fog; } catch (_) { f = null; }
    if (f) { try { f.far = savedFog.far; f.near = savedFog.near; } catch (_) {} }
    savedFog = null;
    if (wwx) try { wwx._baseFog = null; } catch (_) {}
  }
  function syncFog(world) {
    if (world) lastWorld = world;
    let v = null, f = null, wwx = null, pl = null;
    try { wwx = world && world.weather; v = wwx && wwx.visibility; } catch (_) { return; }
    if (!Number.isFinite(v) || v <= 0 || v >= 15000) { restoreFog(world); return; }
    try { f = world && world.scene && world.scene.fog; } catch (_) { return; }
    if (!f) return;
    const far = Math.max(120, v * 1.0);
    let fFar = NaN, n = NaN;
    try { fFar = f.far; n = f.near; } catch (_) { return; }
    if (!savedFog && Number.isFinite(fFar) && fFar > far) {
      try { pl = world.player; } catch (_) { pl = null; }
      const hiMode = pl && (pl.mode === 'spaceship' || pl.mode === 'jet' || pl.mode === 'dev');
      const baseFar = hiMode && fFar > 2500 ? 1500 : fFar;
      const baseNear = hiMode && fFar > 2500 ? 450 : (Number.isFinite(n) ? n : baseFar * 0.25);
      savedFog = { near: baseNear, far: baseFar };
      try { wwx._baseFog = { near: baseNear, far: baseFar }; } catch (_) {}
    }
    if (savedFog) {
      if (far >= savedFog.far) { restoreFog(world); return; }
      try { f.far = far; f.near = far * 0.25; } catch (_) {}
    }
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { syncFog, restoreFog }; return; }
  if (!root || !root.YZW || typeof root.YZW.register !== 'function') return;
  const LAT = 31.8014, LON = 34.6435;
  async function pull(world) {
    if (fetching || !WX) return; fetching = true;
    const myGen = gen;
    try {
      const r = await WX.getWeather({ lat: LAT, lon: LON, timeoutMs: 8000 });
      if (myGen !== gen || !WX) return;
      data = r.data; const HE = { live: 'חי', cache: 'מטמון', 'stale-cache': 'מטמון ישן', preset: 'ערכה (אין רשת)' };
      if (world && world.weather) {
        world.weather.status = Object.prototype.hasOwnProperty.call(HE, r.status) ? HE[r.status] : String(r.status || '');
        world.weather.liveStatus = r.status;
      }
      if (r.status === 'preset' && YZW && YZW.notice) YZW.notice('מזג אוויר חי לא זמין כרגע — מוצגת ערכה' + (r.error ? ' (' + r.error.code + ')' : ''), { kind: 'info', ms: 3000 });
      apply(world, true);
    } finally { if (myGen === gen) fetching = false; }
  }
  function apply(world, force) {
    if (!WX || !data || !world || !world.weather || !world.clock || world.weather.mode !== 'live') return;
    const t = +world.clock.date; if (!Number.isFinite(t)) return;
    if (!force && Math.abs(t - lastSampleT) < 20 * 60000) return; lastSampleT = t;
    const s = WX.sampleAt(data.hourly, t) || data.current; if (!s) return;
    if (YZW && YZW.setWeather) YZW.setWeather({ windSpeed: +(s.wind_10m_ms || 0).toFixed(1), windFrom: Math.round(s.wind_dir_deg || 0), gust: Number.isFinite(s.wind_10m_ms) && s.wind_10m_ms > 0.5 && Number.isFinite(s.gust_ms) && s.gust_ms > 0 ? Math.max(1.0, Math.min(2.5, s.gust_ms / s.wind_10m_ms)) : 1.3,
      cloud: (s.cloud_cover || 0) / 100, rain: Number.isFinite(s.precip_mm) && s.precip_mm >= 0 ? s.precip_mm : 0, tempC: Number.isFinite(s.temp_c) ? s.temp_c : null, pressureHpa: Number.isFinite(s.pressure_hpa) ? s.pressure_hpa : null, elevM: Number.isFinite(data.elevation_m) ? data.elevation_m : 0, visibility: Number.isFinite(s.visibility_m) && s.visibility_m > 0 ? s.visibility_m : 20000, source: 'Open-Meteo · ' + world.weather.status });
  }
  try {
    root.YZW.register({
      id: 'weather', name: 'מזג אוויר (Open-Meteo, חי/ידני)', dept: 'weather', order: 12,
      async init(world, api) {
        if (!world || !api) return;
        const myGen = ++gen;
        lastWorld = world;
        const mod = await import(new URL('mods/weather/weather.js', location.href).href);
        if (myGen !== gen) return;
        WX = mod;
        api.on('weather-mode', m => { if (myGen !== gen) return; if (m === 'live') pull(world); });
        api.on('env', () => { if (myGen !== gen) return; apply(world, false); syncFog(world); });
        let rawSearch = '';
        try { rawSearch = (typeof location !== 'undefined' && location && location.search) || ''; } catch (_) {}
        if (world.weather && /[?&]live=1/.test(rawSearch)) { try { world.weather.mode = 'live'; } catch (_) {} pull(world); }
        try { if (world.weather) world.weather.attribution = WX.ATTRIBUTION; } catch (_) {}
      },
      update(dt, world) {
        // ראות → ערפל. המשחק קובע fog.far לפי גובה המצלמה; כאן מקטינים כשהראות נמוכה ומשחזרים כשהיא חוזרת לתקינה
        syncFog(world);
      },
      dispose(world) { gen++; fetching = false; lastSampleT = 0; world = world || lastWorld; restoreFog(world); WX = null; data = null; try { if (world && world.weather) world.weather.attribution = null; } catch (_) {} lastWorld = null; },
    });
  } catch (_) {}
})(typeof window !== 'undefined' ? window : globalThis);
