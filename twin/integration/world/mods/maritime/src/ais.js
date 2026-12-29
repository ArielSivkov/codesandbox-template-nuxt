/* ESH27 twin — maritime / ais.js — LIVE ship data: adapter interface + fixture adapter.
 *
 * NOTHING HERE IS LIVE. The sandbox has no network; only FixtureAIS works. Every adapter exposes
 * `status` ∈ {'fixture','connecting','live','stale','offline','error'} and the UI must show it.
 *
 * Sources researched (23.11.2026) — see README.txt for the full comparison:
 *   aisstream.io   free WebSocket API, API key via GitHub login; "Direct browser connections are not permitted" →
 *                  must run through OUR server (worker/proxy). Up to 3 connections per IP / account. Commercial use
 *                  not addressed on the home page → ask before production use.
 *   MarineTraffic  (Kpler) paid plans; API access only in Enterprise ("contact us"); terrestrial + satellite.
 *   VesselFinder   paid credits API.   Global Fishing Watch: non-commercial licence (fishing vessels).
 *
 * Vessel record (normalised): { mmsi, name, lat, lon, sog (kn), cog (deg true), heading (deg true|null),
 *   type ('cargo'|'tanker'|'passenger'|'pleasure'|'tug'|'other'), length (m|null), ts (ms UTC), src }
 */

export const AIS_STATUS_HE = Object.freeze({
  fixture: 'נתוני AIS לדוגמה (קובץ קבוע) – לא חי',
  connecting: 'מתחבר לשרת AIS…', live: 'AIS חי דרך השרת שלנו', stale: 'AIS – הנתונים ישנים', offline: 'AIS לא זמין – מוצג מצב לדוגמה', error: 'שגיאת AIS',
});

/** AIS ship type code (ITU-R M.1371) → our class */
export function shipClass(code) {
  if (typeof code !== 'number' || !Number.isFinite(code)) return 'other';
  if (code >= 70 && code <= 79) return 'cargo';
  if (code >= 80 && code <= 89) return 'tanker';
  if (code >= 60 && code <= 69) return 'passenger';
  if (code === 36 || code === 37) return 'pleasure';
  if (code === 31 || code === 32 || code === 52) return 'tug';
  return 'other';
}

/** dead reckoning on a flat local frame (fine for minutes and a few km) */
export function deadReckon(v, tMs) {
  if (!v || !Number.isFinite(v.lat) || !Number.isFinite(v.lon)) return { lat: 0, lon: 0 };
  const lat0 = Math.max(-90, Math.min(90, v.lat));
  const lon0 = (((v.lon + 180) % 360) + 360) % 360 - 180;
  const rawDt = (Number.isFinite(tMs) && Number.isFinite(v.ts)) ? (tMs - v.ts) / 1000 : 0;
  const dt = Math.max(0, Math.min(600, rawDt));
  const sog = (Number.isFinite(v.sog) && v.sog > 0) ? Math.min(100, v.sog) : 0;
  const sp = sog * 0.514444, c = (Number.isFinite(v.cog) ? (v.cog % 360) : 0) * Math.PI / 180;
  const dN = Math.cos(c) * sp * dt, dE = Math.sin(c) * sp * dt;
  const cosLat = Math.max(1e-4, Math.cos(Math.max(-89.9, Math.min(89.9, lat0)) * Math.PI / 180));
  const lat = Math.max(-90, Math.min(90, lat0 + dN / 111320));
  const lon = (((lon0 + dE / (111320 * cosLat) + 180) % 360) + 360) % 360 - 180;
  return { lat, lon };
}

const MAX_VESSELS = 2000;

/** base class: subclasses call this._emit(list) */
export class AISAdapter {
  constructor() { this.status = 'offline'; this.listeners = new Set(); this.vessels = new Map(); this.lastUpdate = 0; }
  on(fn) { if (typeof fn !== 'function') return () => {}; this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(list, status) {
    if (Array.isArray(list)) {
      for (const v of list) {
        if (!v || typeof v !== 'object') continue;
        let mmsi;
        try { mmsi = v.mmsi; } catch { continue; }
        if (mmsi == null || typeof mmsi === 'symbol') continue;
        if (!this.vessels.has(mmsi) && this.vessels.size >= MAX_VESSELS) {
          const oldest = this.vessels.keys().next().value;
          if (oldest !== undefined) this.vessels.delete(oldest);
        }
        this.vessels.set(mmsi, v);
      }
    }
    if (typeof status === 'string' && status) this.status = status;
    this.lastUpdate = Date.now();
    const snap = [...this.vessels.values()];
    for (const fn of [...this.listeners]) { try { fn(snap, this.status); } catch {} }
  }
  get label() {
    if (typeof this.status === 'string' && Object.prototype.hasOwnProperty.call(AIS_STATUS_HE, this.status)) return AIS_STATUS_HE[this.status];
    return (this.status == null || typeof this.status === 'symbol') ? '' : String(this.status);
  }
  get isLive() { return this.status === 'live'; }
  start() {} stop() {}
}

/** Replays a fixture file. Timestamps are re-based to "now" so dead reckoning moves the ships; always status 'fixture'. */
export class FixtureAIS extends AISAdapter {
  constructor(fixture, opts) { super(); this.fixture = fixture || { t0: 0, vessels: [] }; this.now = (opts && typeof opts.now === 'function') ? opts.now : () => Date.now(); this.status = 'fixture'; }
  start() {
    let rawT0 = Date.now();
    try { const n = this.now(); if (typeof n === 'number' && Number.isFinite(n)) rawT0 = n; } catch {}
    const t0 = rawT0, fx = (this.fixture && typeof this.fixture === 'object') ? this.fixture : {};
    const base = (typeof fx.t0 === 'number' && Number.isFinite(fx.t0)) ? fx.t0 : 0;
    const raw = Array.isArray(fx.vessels) ? fx.vessels : [];
    const list = raw.filter(v => v && typeof v === 'object').map(v => ({ ...v, ts: t0 + (((typeof v.ts === 'number' && Number.isFinite(v.ts)) ? v.ts : base) - base), src: 'fixture' }));
    this._emit(list, 'fixture');
  }
}

/**
 * Design only (cannot be tested here): our server keeps the aisstream.io key and re-publishes a filtered,
 * rate-limited feed for the Ashdod box on wss://<our-worker>/ais. The browser NEVER sees the key.
 * Upstream subscription message (aisstream.io documented shape):
 *   { "APIKey": "<server-side secret>", "BoundingBoxes": [[[31.70, 34.45], [31.95, 34.72]]],
 *     "FilterMessageTypes": ["PositionReport", "ShipStaticData"] }
 * Our server → browser message: { "t": <ms>, "vessels": [ <normalised records> ] } every ≤ 10 s.
 */
export class ServerProxyAIS extends AISAdapter {
  constructor(url, opts) {
    super();
    const o = (opts && typeof opts === 'object') ? opts : {};
    this.url = url;
    this.WS = o.WebSocketImpl !== undefined ? o.WebSocketImpl : globalThis.WebSocket;
    this.staleMs = (Number.isFinite(o.staleMs) && o.staleMs > 0) ? o.staleMs : 120e3;
  }
  start() {
    this.stop();
    if (typeof this.url !== 'string' || !/^wss?:\/\//i.test(this.url) || typeof this.WS !== 'function') { this.status = 'offline'; this._emit([], 'offline'); return; }
    this.status = 'connecting';
    try {
      const ws = this.ws = new this.WS(this.url);
      ws.onmessage = ev => { if (this.ws !== ws || !ev || typeof ev.data !== 'string') return; try { const m = JSON.parse(ev.data); if (m && Array.isArray(m.vessels)) this._emit(m.vessels.filter(v => v && typeof v === 'object').map(v => ({ ...v, src: 'live' })), 'live'); } catch { /* ignore bad frame */ } };
      ws.onerror = () => { if (this.ws !== ws) return; this._emit([], 'error'); };
      ws.onclose = () => { if (this.ws !== ws) return; if (this.status !== 'error') this._emit([], 'offline'); };
      this.timer = setInterval(() => { if (this.ws !== ws) return; if (this.status === 'live' && Date.now() - this.lastUpdate > this.staleMs) this._emit([], 'stale'); }, 5000);
    } catch { this._emit([], 'error'); }
  }
  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      try { ws.onmessage = ws.onerror = ws.onclose = null; } catch {}
      try { ws.close(); } catch {}
    }
  }
}
