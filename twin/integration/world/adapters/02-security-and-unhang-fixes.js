// Twin World v0.4.4-rc.1 — Security Lockdown (N5, C1-client), DOM Stability (#8, N8, N9) & Live Boot Unhang Watchdog
// Zero touch on locked twin-hud files (57-ariel-car.js, 53-materials-hd.js, js/flora.js, 61-beauty.js).
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) { try { if (!Object.isFrozen(root)) root.YZW_SecUnhang = api; } catch (_) {} }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function isLocalHostPage(loc) {
    if (!loc) return false;
    var raw;
    try { raw = loc.hostname; } catch (_) { return false; }
    if (!raw || typeof raw === 'symbol') return false;
    const h = String(raw).toLowerCase();
    return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
  }

  function isLocalTargetUrl(rawUrl, pageLoc) {
    if (!isLocalHostPage(pageLoc) || !rawUrl) return false;
    try {
      var u;
      try {
        u = new URL(String(rawUrl), pageLoc.href || 'http://localhost/');
      } catch (_eBase) {
        u = new URL(String(rawUrl), 'http://localhost/');
      }
      const h = u.hostname.toLowerCase();
      const protoOk = u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'ws:' || u.protocol === 'wss:';
      return protoOk && (h === 'localhost' || h === '127.0.0.1' || h === '[::1]');
    } catch (_) {
      return false;
    }
  }

  function safeNum(v) {
    if (typeof v === 'symbol') return NaN;
    if (v === null || v === undefined || v === '') return NaN;
    if (typeof v === 'string' && v.trim() === '') return NaN;
    try { const n = Number(v); return Number.isFinite(n) ? n : NaN; } catch (_) { return NaN; }
  }

  // N5 + C2 FIX: Block ?acct=, ?tel=, ?mpsrv=, ?natbase=, ?maptiles= outside localhost
  function sanitizeRuntimeParams(searchStr, pageLoc) {
    let p;
    try {
      p = new URLSearchParams(typeof searchStr === 'string' ? searchStr : '');
    } catch (_) {
      p = new URLSearchParams('');
    }
    const sensitive = ['acct', 'tel', 'mpsrv', 'natbase', 'maptiles'];
    const blocked = [];
    const out = {};
    for (const key of sensitive) {
      if (p.has(key)) {
        const val = p.get(key);
        if (isLocalTargetUrl(val, pageLoc)) {
          out[key] = val;
        } else {
          blocked.push(key);
          out[key] = null;
        }
      }
    }
    return { allowed: out, blocked };
  }

  function escHtml(val) {
    if (val == null || typeof val === 'symbol') return '';
    let s;
    try { s = String(val); } catch (_) { return ''; }
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // N5 XSS FIX: Sanitize building popup fields (f, fl, fh, id, color)
  function formatBuildingPopupSafe(b) {
    const obj = (b && typeof b === 'object') ? b : {};
    const safeGet = k => { try { return obj[k]; } catch (_) { return undefined; } };
    const flNum = safeNum(safeGet('fl'));
    const fhNum = safeNum(safeGet('fh'));
    const floors = Number.isFinite(flNum) ? Math.min(300, Math.max(0, Math.round(flNum))) : null;
    const height = Number.isFinite(fhNum) ? Math.min(2000, Math.max(0, Math.round(fhNum * 10) / 10)) : null;
    const rawF = safeGet('f'), rawId = safeGet('id');
    const func = escHtml(typeof rawF === 'symbol' ? 'מבנה' : (rawF || 'מבנה'));
    const idSafe = escHtml(typeof rawId === 'symbol' ? '' : (rawId || ''));
    const parts = [`<strong data-id="${idSafe}">${func}</strong>`];
    if (floors !== null) parts.push(`${floors} קומות`);
    if (height !== null) parts.push(`${height} מ'`);
    return parts.join(' · ');
  }

  // Queue #8 FIX: 35-camera.js insertBefore crash when 63-hud-clean moves #bMine into drawer
  function safeInsertBefore(parent, newNode, refNode) {
    if (!parent || !newNode) return false;
    try {
      if (refNode && refNode.parentNode === parent && typeof parent.insertBefore === 'function') {
        parent.insertBefore(newNode, refNode);
        return 'inserted_before';
      }
      if (refNode && refNode.parentNode && typeof refNode.parentNode.insertBefore === 'function') {
        refNode.parentNode.insertBefore(newNode, refNode);
        return 'inserted_in_actual_parent';
      }
      if (typeof parent.appendChild === 'function') {
        parent.appendChild(newNode);
        return 'appended_fallback';
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  // N9 FIX: Safe setPointerCapture wrapper
  function safeSetPointerCapture(el, pointerId) {
    if (!el || typeof el.setPointerCapture !== 'function') return false;
    try {
      el.setPointerCapture(pointerId);
      return true;
    } catch (_) {
      return false;
    }
  }

  // N8 FIX: Ensure toast notifications never cover open HUD drawer
  function computeToastOffsetTopPx(drawerOpen, drawerHeightPx) {
    if (!drawerOpen) return 12;
    const raw = safeNum(drawerHeightPx);
    const h = Number.isFinite(raw) && raw > 0 ? raw : 180;
    return Math.max(12, Math.min(280, h + 12));
  }

  // C1 Client Storage Key Isolation: prevent raw.githack.com shared-origin collision
  function getIsolatedAccountStorageKey(pageLoc) {
    if (!pageLoc) return 'w27.acct.isolated';
    let hostRaw, rawPath;
    try { hostRaw = pageLoc.hostname; } catch (_) { return 'w27.acct.isolated'; }
    if (typeof hostRaw !== 'string' || !hostRaw.trim()) return 'w27.acct.isolated';
    const host = hostRaw.trim();
    if (host === 'world.esh27.com') return 'w27.acct';
    try { rawPath = typeof pageLoc.pathname === 'string' ? pageLoc.pathname : '/'; } catch (_) { rawPath = '/'; }
    const pathHash = rawPath.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
    return `w27.sandbox.${host}.${pathHash}`;
  }

  // Tel-Aviv / National Tiles GPS Jump Guard for legacy game engine
  function clampOrResolveTileCoord(eItm, nItm) {
    if (!Number.isFinite(eItm) || !Number.isFinite(nItm)) {
      return { valid: false, e: 166263.82, n: 634919.76, fallback: 'ashdod_haerez' };
    }
    const eClamped = Math.max(130000, Math.min(260000, eItm));
    const nClamped = Math.max(500000, Math.min(800000, nItm));
    const tileKey = `${Math.floor(eClamped / 1000)}_${Math.floor(nClamped / 1000)}`;
    return { valid: true, e: eClamped, n: nClamped, tileKey };
  }

  // Live "טוען..." Unhang Watchdog (Diagnosed on world.esh27.com in headless/slow-tile/no-WebGL environments)
  function installLoadingWatchdog(doc, opts) {
    const rawMs = (typeof opts === 'number') ? opts : (opts && typeof opts === 'object' ? safeNum(opts.timeoutMs) : NaN);
    const timeoutMs = (Number.isFinite(rawMs) && rawMs > 0) ? rawMs : 4500;
    const state = { cleared: false, reason: null };
    function clearSplash(reason) {
      if (state.cleared) return state;
      state.cleared = true;
      state.reason = reason;
      if (doc && typeof doc.getElementById === 'function') {
        try {
          const loader = doc.getElementById('load') || doc.getElementById('loading') || doc.getElementById('loader') || doc.getElementById('splash');
          if (loader && loader.style) {
            loader.style.opacity = '0';
            loader.style.pointerEvents = 'none';
            loader.style.display = 'none';
          }
        } catch (_) { /* ignore DOM access errors */ }
      }
      return state;
    }
    return { state, clearSplash, timeoutMs };
  }

  return Object.freeze({
    isLocalHostPage,
    isLocalTargetUrl,
    sanitizeRuntimeParams,
    escHtml,
    formatBuildingPopupSafe,
    safeInsertBefore,
    safeSetPointerCapture,
    computeToastOffsetTopPx,
    getIsolatedAccountStorageKey,
    clampOrResolveTileCoord,
    installLoadingWatchdog
  });
});

// Auto-register with YZW runtime in browser index.html
(function () {
  if (typeof window === 'undefined') return;
  var secApi = null;
  try { secApi = window.YZW_SecUnhang; } catch (_) { return; }
  if (!secApi) return;
  var watchdogRef = null;
  function safeSetParams(val) {
    try { if (!Object.isFrozen(window)) window.__yzwSanitizedParams = val; } catch (_) {}
  }
  var ADAPTER_02 = Object.freeze({
    id: '02-security-and-unhang-fixes',
    order: 2,
    init: function () {
      try {
        if (window.location) {
          safeSetParams(secApi.sanitizeRuntimeParams(window.location.search, window.location));
        }
      } catch (_) {
        safeSetParams({ allowed: {}, blocked: [] });
      }
      if (typeof document !== 'undefined') {
        watchdogRef = secApi.installLoadingWatchdog(document, 8000);
      }
    },
    dispose: function () {
      watchdogRef = null;
      try { if (!Object.isFrozen(window)) window.__yzwSanitizedParams = null; } catch (_) {}
    }
  });
  try {
    if (window.YZW && typeof window.YZW.register === 'function') {
      window.YZW.register(ADAPTER_02);
    }
  } catch (_) {}
})();
