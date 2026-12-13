(function () {
  'use strict';

  var DEFAULT_VERSION_INFO = Object.freeze({
    product: 'עולם 27',
    semver: '0.7.3',
    build_number: 40,
    commit: '88f9ac1',
    branch: 'twin-world',
    released_at: '2026-12-13',
    environment: 'production',
    budgets: Object.freeze({
      scene_max_triangles: 250000,
      scene_max_draw_calls: 120
    }),
    highlights: Object.freeze([
      '🏖 חוף הנמל לפי צילומי 12.12: רצועת חול 120 מ\' (לא דשא), מדף כורכר ובריכות, חומת הנמל, זרקורים, סוכות, מבני טיילת (משוער)',
      '🗺 מצב אזורי: חוף הדרום – אשדוד, אשקלון, קריית מלאכי וקריית גת (47 אלף בניינים, קריאת ציור אחת)',
      '🔎 מודיעין עירוני אשדוד: ספוטים, אתרי בנייה, תכנון, קרקעות, התחדשות ופרסומי עירייה – מקור לכל פריט',
      'מה שלא אומת מסומן "לא אומת"; מיקום משוער מסומן ≈ ושקוף',
      '📍 100 מוקדי הכוח במדינה · 👥 מרובה משתתפים חינמי בלי שרת (?mpnet=p2p)'
    ])
  });

  var SEMVER_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

  var SHA_REGEX = /^[0-9a-f]{7,40}$/i;

  function isValidSemVer(ver) {
    return typeof ver === 'string' && SEMVER_REGEX.test(ver.trim());
  }

  // תג גרסה אמיתי (ag/q6-version-budget): commit מה-URL או מ-version-meta; בלי קריאה ל-GitHub בזמן ריצה
  function isGitSha(ref) {
    return typeof ref === 'string' && SHA_REGEX.test(ref.trim());
  }

  function parseGitHostRef(loc) {
    if (!loc) return null;
    var host = String(loc.hostname || '').toLowerCase();
    var pathname = String(loc.pathname || '');
    var m = null;

    if (host === 'raw.githack.com' || host === 'rawcdn.githack.com' || host === 'raw.githubusercontent.com') {
      m = pathname.match(/^\/([^/]+)\/([^/]+)\/(.+?)\/twin(?:\/|$)/);
      if (m) {
        var ref = decodeURIComponent(m[3]);
        return { host: host, owner: m[1], repo: m[2], ref: ref, isSha: isGitSha(ref) };
      }
    }
    if (host === 'cdn.jsdelivr.net') {
      m = pathname.match(/^\/gh\/([^/]+)\/([^/@]+)@(.+?)\/twin(?:\/|$)/);
      if (m) {
        var ref2 = decodeURIComponent(m[3]);
        return { host: host, owner: m[1], repo: m[2], ref: ref2, isSha: isGitSha(ref2) };
      }
    }
    return null;
  }

  function resolveRuntimeVersion(baseInfo, customInfo, loc) {
    var base = baseInfo || DEFAULT_VERSION_INFO;
    var merged = Object.assign({}, base, customInfo || {});
    merged.budgets = Object.assign(
      { scene_max_triangles: 250000, scene_max_draw_calls: 120 },
      base.budgets || {},
      (customInfo && customInfo.budgets) || {}
    );
    if (customInfo && customInfo.commit) {
      merged.commit = String(customInfo.commit).slice(0, 7).toLowerCase();
      merged.commit_source = customInfo.commit_source || 'version-meta';
    }

    var parsed = parseGitHostRef(loc);
    if (parsed) {
      merged.git_host = parsed;
      if (parsed.isSha) {
        merged.commit = parsed.ref.slice(0, 7).toLowerCase();
        merged.commit_full = parsed.ref.toLowerCase();
        merged.commit_source = 'url-sha';
      } else {
        var prevBranch = merged.branch;
        merged.branch = parsed.ref;
        if (!prevBranch || prevBranch !== parsed.ref) {
          merged.commit_source = 'url-branch';
          merged.commit_stale_branch = true;
        } else {
          merged.commit_source = 'url-branch+meta';
        }
      }
    }
    return merged;
  }

  function encodeGitRefPath(ref) {
    return String(ref || '').split('/').map(encodeURIComponent).join('/');
  }

  function refreshLiveCommitFromGitHub(info, fetchFn, onUpdate) {
    if (!info || !info.git_host || info.git_host.isSha || typeof fetchFn !== 'function') {
      return Promise.resolve(info);
    }
    var gh = info.git_host;
    var url = 'https://api.github.com/repos/' + encodeURIComponent(gh.owner) + '/' +
      encodeURIComponent(gh.repo) + '/commits/' + encodeGitRefPath(gh.ref);
    try {
      return Promise.resolve(fetchFn(url, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store'
      })).then(function (res) {
        if (!res || !res.ok) return info;
        return res.json();
      }).then(function (data) {
        if (data && isGitSha(data.sha)) {
          info.commit = String(data.sha).slice(0, 7).toLowerCase();
          info.commit_full = String(data.sha).toLowerCase();
          info.commit_source = 'github-api';
          info.commit_stale_branch = false;
          var dt = data.commit && ((data.commit.committer && data.commit.committer.date) || (data.commit.author && data.commit.author.date));
          if (dt) info.released_at = String(dt).slice(0, 10);
          if (typeof onUpdate === 'function') onUpdate(info);
        }
        return info;
      }).catch(function () {
        return info;
      });
    } catch (_) {
      return Promise.resolve(info);
    }
  }

  // התג בתצוגה המקדימה הציג קומיט ישן: version-meta.js מוטבע לפני הקומיט, ולכן תמיד מפגר בקומיט אחד.
  // ה-Worker מגיש כל קובץ עם כותרת x-esh27-version ("v0.7.0 · #37 ea8d63b") לפי ה-COMMIT שהוא מושך מ-GitHub.
  function parseVersionHeader(h) {
    if (typeof h !== 'string' || h.length > 200) return null;
    var m = h.match(/(?:^|\s)([0-9a-f]{7,40})\s*$/i);
    return m ? m[1].toLowerCase() : null;
  }

  function refreshCommitFromServerHeader(info, fetchFn, onUpdate) {
    if (!info || typeof fetchFn !== 'function' || (info.git_host && info.git_host.isSha)) return Promise.resolve(info);
    try {
      return Promise.resolve(fetchFn('js/version-meta.js', { method: 'HEAD', cache: 'no-store' })).then(function (res) {
        var h = res && res.ok && res.headers && typeof res.headers.get === 'function' ? res.headers.get('x-esh27-version') : null;
        var sha = parseVersionHeader(h);
        if (sha) {
          info.commit = sha.slice(0, 7);
          if (sha.length > 7) info.commit_full = sha;
          info.commit_source = 'server-header';
          info.commit_stale_branch = false;
          if (typeof onUpdate === 'function') onUpdate(info);
        }
        return info;
      }).catch(function () { return info; });
    } catch (_) {
      return Promise.resolve(info);
    }
  }

  function formatBadgeLabel(info) {
    var v = (info && typeof info.semver === 'string' && info.semver.trim()) ? info.semver.trim() : DEFAULT_VERSION_INFO.semver;
    var bn = (info && (typeof info.build_number === 'number' || typeof info.build_number === 'string') && Number.isFinite(Number(info.build_number)) && Number(info.build_number) > 0) ? Number(info.build_number) : 0;
    var b = bn ? ' · #' + bn : '';
    var c = (info && typeof info.commit === 'string' && info.commit.trim()) ? ' (' + info.commit.trim().slice(0, 7) + ')' : '';
    return 'v' + v + b + c;
  }

  function escHtml(v) {
    if (v == null || typeof v === 'symbol') return '';
    var s;
    try { s = String(v); } catch (_) { return ''; }
    return s.replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function safeNum(v) {
    if (typeof v === 'symbol' || v == null) return NaN;
    try { return Number(v); } catch (_) { return NaN; }
  }

  function evaluateTelemetryHealth(metrics, budgets) {
    var m = (metrics && typeof metrics === 'object') ? metrics : {};
    var b = (budgets && typeof budgets === 'object') ? budgets : DEFAULT_VERSION_INFO.budgets;
    var maxTrisRaw = safeNum(b.scene_max_triangles);
    var maxCallsRaw = safeNum(b.scene_max_draw_calls);
    var maxTris = Number.isFinite(maxTrisRaw) && maxTrisRaw > 0 ? maxTrisRaw : DEFAULT_VERSION_INFO.budgets.scene_max_triangles;
    var maxCalls = Number.isFinite(maxCallsRaw) && maxCallsRaw > 0 ? maxCallsRaw : DEFAULT_VERSION_INFO.budgets.scene_max_draw_calls;
    var rawTris = safeNum(m.triangles);
    var rawCalls = safeNum(m.drawCalls);
    var rawFps = m.fps === undefined ? 60 : safeNum(m.fps);
    var tris = Number.isFinite(rawTris) && rawTris >= 0 ? rawTris : 0;
    var calls = Number.isFinite(rawCalls) && rawCalls >= 0 ? rawCalls : 0;
    var fps = Number.isFinite(rawFps) && rawFps >= 0 ? rawFps : 60;
    var warnings = [];
    if (tris > maxTris) warnings.push('חריגת משולשים (' + tris + ' > ' + maxTris + ')');
    if (calls > maxCalls) warnings.push('חריגת קריאות ציור (' + calls + ' > ' + maxCalls + ')');
    if (fps > 0 && fps < 24) warnings.push('קצב פריימים נמוך (' + fps.toFixed(0) + ' FPS)');
    return {
      status: warnings.length === 0 ? 'green' : (warnings.length === 1 ? 'amber' : 'red'),
      warnings: warnings
    };
  }

  var S = {
    world: null,
    badgeEl: null,
    panelEl: null,
    panelOpen: false,
    keyFn: null,
    frames: 0,
    accSec: 0,
    fps: 60,
    gen: 0,
    info: DEFAULT_VERSION_INFO
  };

  function safeClose(fn) { try { fn(); } catch (_) { /* */ } }
  function closeOtherPanels() {
    if (typeof window !== 'undefined') {
      if (window.YZW && typeof window.YZW.closeSheet === 'function') safeClose(function () { window.YZW.closeSheet(); });
      if (window.YZAcct && typeof window.YZAcct.close === 'function') safeClose(function () { window.YZAcct.close(); });
      if (window.YZMP && typeof window.YZMP.close === 'function') safeClose(function () { window.YZMP.close(); });
      if (window.ESH27UnifiedSuite && typeof window.ESH27UnifiedSuite.closeHud === 'function') safeClose(function () { window.ESH27UnifiedSuite.closeHud(); });
      if (window.G27NPC && window.G27NPC.ui && typeof window.G27NPC.ui.close === 'function') safeClose(function () { window.G27NPC.ui.close(); });
    }
    if (typeof document !== 'undefined') {
      ['menu', 'env', 'mine', 'card'].forEach(function (id) {
        var e = document.getElementById(id);
        if (e) e.style.display = 'none';
      });
      if (document.body && document.body.classList) document.body.classList.remove('yz-card-open');
      var mr = document.getElementById('yzMore');
      var mb = document.getElementById('yzMoreB');
      if (mr && mr.classList) mr.classList.remove('open');
      if (mb) { if (mb.classList) mb.classList.remove('on'); if (typeof mb.setAttribute === 'function') mb.setAttribute('aria-expanded', 'false'); }
    }
  }

  function renderNow() {
    if (!S.panelEl) return;
    var renderInfo = S.world && S.world.renderer && S.world.renderer.info && S.world.renderer.info.render;
    var metrics = {
      fps: S.fps || 60,
      triangles: renderInfo ? Number(renderInfo.triangles || 0) : 0,
      drawCalls: renderInfo ? Number(renderInfo.calls || 0) : 0
    };
    var health = evaluateTelemetryHealth(metrics, S.info.budgets);
    S.panelEl.innerHTML = renderPanelHtml(S.info, metrics, health);
  }

  function closePanel() {
    S.panelOpen = false;
    if (S.panelEl) S.panelEl.style.display = 'none';
  }

  function syncMetaTag(info) {
    try {
      if (typeof document === 'undefined' || !document.head) return;
      var m = document.querySelector('meta[name="w27-ver"]');
      if (!m) { m = document.createElement('meta'); m.setAttribute('name', 'w27-ver'); document.head.appendChild(m); }
      m.setAttribute('content', 'v' + (info.semver || DEFAULT_VERSION_INFO.semver) + (info.build_number ? '#' + info.build_number : '') +
        (info.commit ? '@' + String(info.commit).slice(0, 7) : '') + (info.branch ? '[' + info.branch + ']' : ''));
    } catch (_) {}
  }

  function createDomHud(info) {
    if (typeof document === 'undefined' || !document.body) return;
    ['yzw-version-badge', 'yzw-version-panel'].forEach(function (id) {
      var old = document.getElementById(id);
      if (old && old.parentNode) old.parentNode.removeChild(old);
    });
    var badge = document.createElement('button');
    badge.type = 'button';
    badge.id = 'yzw-version-badge';
    badge.dir = 'rtl';
    badge.setAttribute('aria-label', 'פרטי גרסה ומדדי ביצועים');
    badge.style.cssText = [
      'position:fixed',
      'top:calc(env(safe-area-inset-top) + 214px)',
      'left:8px',
      'z-index:14',
      'padding:4px 9px',
      'border-radius:999px',
      'border:1px solid rgba(255,255,255,0.22)',
      'background:rgba(12,18,28,0.88)',
      'color:#e8f5e9',
      'font:600 10.5px/1.25 system-ui,-apple-system,sans-serif',
      'letter-spacing:0.2px',
      'max-width:calc(100vw - 16px)',
      'overflow:hidden',
      'text-overflow:ellipsis',
      'white-space:nowrap',
      'cursor:pointer',
      'touch-action:manipulation',
      'user-select:none'
    ].join(';');
    badge.textContent = '🟢 ' + formatBadgeLabel(info);
    // 0.7.1: הוחזר מ-ag/q6-version-budget (נפל במיזוג 0.7.0): קומיט/ענף/מקור כמאפיינים + <meta name="w27-ver">
    badge.setAttribute('data-commit', String(info.commit || '')); badge.setAttribute('data-branch', String(info.branch || '')); badge.setAttribute('data-source', String(info.commit_source || ''));
    syncMetaTag(info);

    // תג הגרסה לא מכסה את ☰ בטלפון צר (עד 411px): נחתך בנקודות (ag/q4-offset, לולאת באגים סבב 6)
    try { if (!document.getElementById('yzw-version-narrow')) { var narrow = document.createElement('style'); narrow.id = 'yzw-version-narrow';
      narrow.textContent = '@media (max-width:411px){#yzw-version-badge{max-width:calc(100vw - 230px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}';
      (document.head || document.documentElement).appendChild(narrow); } } catch (_) {}

    var panel = document.createElement('div');
    panel.id = 'yzw-version-panel';
    panel.dir = 'rtl';
    panel.style.cssText = [
      'display:none',
      'position:fixed',
      'top:calc(env(safe-area-inset-top) + 56px)',
      'left:8px',
      'width:min(310px, calc(100vw - 16px))',
      'max-height:calc(100dvh - 68px)',
      'overflow-y:auto',
      'z-index:42',
      'padding:12px',
      'border-radius:12px',
      'border:1px solid rgba(255,255,255,0.18)',
      'background:rgba(12,18,28,0.92)',
      'color:#f1f5f9',
      'font:400 12px/1.45 system-ui,-apple-system,sans-serif',
      'box-shadow:0 10px 28px rgba(0,0,0,0.45)'
    ].join(';');

    badge.addEventListener('click', function () {
      S.panelOpen = !S.panelOpen;
      if (S.panelOpen) {
        closeOtherPanels();
        renderNow();
      }
      panel.style.display = S.panelOpen ? 'block' : 'none';
    });

    document.body.appendChild(badge);
    document.body.appendChild(panel);
    S.badgeEl = badge;
    S.panelEl = panel;
    stampIdentity(info);
  }

  // הקומיט חשוף ל-DOM: data-commit על התג ו-<meta name="w27-ver"> (62-telemetry קורא ממנו; בלעדיו ver ריק תמיד).
  function stampIdentity(info) {
    if (typeof document === 'undefined' || !info) return;
    var commit = typeof info.commit === 'string' ? info.commit : '';
    try {
      if (S.badgeEl) {
        S.badgeEl.setAttribute('data-commit', commit);
        S.badgeEl.setAttribute('data-source', String(info.commit_source || ''));
      }
      var head = document.head || document.documentElement;
      var m = document.querySelector('meta[name="w27-ver"]');
      if (!m && head) { m = document.createElement('meta'); m.setAttribute('name', 'w27-ver'); head.appendChild(m); }
      if (m) m.setAttribute('content', formatBadgeLabel(info));
    } catch (_) {}
  }

  function renderPanelHtml(info, metrics, health) {
    var inf = (info && typeof info === 'object') ? info : DEFAULT_VERSION_INFO;
    var met = (metrics && typeof metrics === 'object') ? metrics : { fps: 60, triangles: 0, drawCalls: 0 };
    var hl = (health && typeof health === 'object' && Array.isArray(health.warnings)) ? health : { warnings: [] };
    var fpsN = safeNum(met.fps), trisN = safeNum(met.triangles), callsN = safeNum(met.drawCalls);
    var fps = Number.isFinite(fpsN) ? fpsN : 60;
    var tris = Number.isFinite(trisN) ? trisN : 0;
    var calls = Number.isFinite(callsN) ? callsN : 0;
    var list = Array.isArray(inf.highlights) ? inf.highlights : [];
    var items = list.map(function (h) {
      return '<li style="margin-bottom:3px;">' + escHtml(h) + '</li>';
    }).join('');
    var warnHtml = hl.warnings.length ? '<div style="color:#fbbf24;margin-top:4px;">⚠️ ' + hl.warnings.map(escHtml).join(' | ') + '</div>' : '';
    return (
      '<div style="font-weight:700;font-size:13px;margin-bottom:4px;">' +
      escHtml(inf.product || 'עולם 27') + ' · v' + escHtml(inf.semver || DEFAULT_VERSION_INFO.semver) +
      ' (Build #' + (Number.isFinite(safeNum(inf.build_number)) ? safeNum(inf.build_number) : 0) + ')</div>' +
      '<div style="color:#94a3b8;font-size:11px;margin-bottom:8px;">ענף: ' +
      escHtml(inf.branch || 'twin-world') + ' · קומיט: ' +
      escHtml(inf.commit && typeof inf.commit !== 'symbol' ? String(inf.commit).slice(0, 7) : '') + ' · ' +
      escHtml(inf.released_at || '') + '</div>' +
      '<div style="background:rgba(255,255,255,0.06);padding:6px 8px;border-radius:8px;margin-bottom:8px;font-size:11px;">' +
      '⚡ <b>FPS:</b> ' + fps.toFixed(0) +
      ' · 📐 <b>משולשים:</b> ' + tris.toLocaleString('en-US') +
      ' · 🎨 <b>Draw Calls:</b> ' + calls +
      warnHtml +
      '</div>' +
      '<div style="font-weight:600;margin-bottom:3px;">מה נכנס בגרסה הזו:</div>' +
      '<ul style="margin:0;padding-right:16px;color:#cbd5e1;font-size:11.5px;">' + items + '</ul>'
    );
  }

  var ADAPTER_SPEC = Object.freeze({
    id: 'studio-version-hud',
    order: 1,
    init: function (world, api) {
      ADAPTER_SPEC.dispose();
      var myGen = ++S.gen;
      S.world = world || null;
      var custom = (typeof window !== 'undefined' && window.YZW_VERSION && typeof window.YZW_VERSION === 'object' && !Array.isArray(window.YZW_VERSION)) ? window.YZW_VERSION : null;
      try { S.info = resolveRuntimeVersion(DEFAULT_VERSION_INFO, custom, typeof location !== 'undefined' ? location : null); } catch (_) { S.info = Object.assign({}, DEFAULT_VERSION_INFO, custom || {}); }
      if (!S.info.budgets || typeof S.info.budgets !== 'object' || Array.isArray(S.info.budgets)) S.info.budgets = DEFAULT_VERSION_INFO.budgets;
      if (!Array.isArray(S.info.highlights)) S.info.highlights = DEFAULT_VERSION_INFO.highlights;
      createDomHud(S.info);
      if (typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:$/.test(location.protocol || '')) {
        refreshCommitFromServerHeader(S.info, function (u, o) { return fetch(u, o); }, function () {
          if (myGen !== S.gen || !S.badgeEl) return;
          try { S.badgeEl.textContent = formatBadgeLabel(S.info); } catch (_) {}
          stampIdentity(S.info);
        });
      }
      if (api && typeof api.on === 'function') api.on('mode', function () { if (myGen !== S.gen) return; closePanel(); });
      if (typeof window !== 'undefined') {
        S.keyFn = function (e) { if (e && (e.code === 'Escape' || e.key === 'Escape') && S.panelOpen) { closePanel(); e._yzHandled = true; if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation(); } };
        if (typeof window.addEventListener === 'function') window.addEventListener('keydown', S.keyFn, true);
        try {
          window.YZW_VersionHUD = {
            getVersionInfo: function () { return Object.assign({}, S.info, { budgets: Object.assign({}, S.info.budgets), highlights: S.info.highlights.slice() }); },
            formatBadgeLabel: function () { return formatBadgeLabel(S.info); },
            closePanel: closePanel,
            evaluateTelemetryHealth: function (m) { return evaluateTelemetryHealth(m || {}, S.info.budgets); }   // 0.7.1: הוחזר מ-q6 (test-budget-gate)
          };
        } catch (_) {}
      }
    },
    update: function (dt, world) {
      S.frames += 1;
      var dtN = safeNum(dt);
      S.accSec += (Number.isFinite(dtN) && dtN > 0 && dtN < 1) ? dtN : 0.016;
      if (S.accSec < 0.5) return;

      S.fps = S.frames / S.accSec;
      S.frames = 0;
      S.accSec = 0;

      var renderInfo = null;
      try { renderInfo = world && world.renderer && world.renderer.info && world.renderer.info.render; } catch (_) { renderInfo = null; }
      var metrics = {
        fps: S.fps,
        triangles: renderInfo ? (Number.isFinite(safeNum(renderInfo.triangles)) ? safeNum(renderInfo.triangles) : 0) : 0,
        drawCalls: renderInfo ? (Number.isFinite(safeNum(renderInfo.calls)) ? safeNum(renderInfo.calls) : 0) : 0
      };
      var health = evaluateTelemetryHealth(metrics, S.info.budgets);
      var dot = health.status === 'green' ? '🟢 ' : (health.status === 'amber' ? '🟡 ' : '🔴 ');

      if (S.badgeEl) {
        try { S.badgeEl.textContent = dot + formatBadgeLabel(S.info) + ' · ' + metrics.fps.toFixed(0) + 'fps'; } catch (_) {}
      }
      if (S.panelOpen && S.panelEl) {
        try { S.panelEl.innerHTML = renderPanelHtml(S.info, metrics, health); } catch (_) {}
      }
    },
    dispose: function () {
      S.gen++;
      closePanel();
      if (S.keyFn && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        safeClose(function () { window.removeEventListener('keydown', S.keyFn, true); });
        S.keyFn = null;
      }
      if (S.badgeEl && S.badgeEl.parentNode) safeClose(function () { S.badgeEl.parentNode.removeChild(S.badgeEl); });
      if (S.panelEl && S.panelEl.parentNode) safeClose(function () { S.panelEl.parentNode.removeChild(S.panelEl); });
      S.badgeEl = null;
      S.panelEl = null;
      S.panelOpen = false;
      S.world = null;
      S.frames = 0;
      S.accSec = 0;
      S.fps = 60;
      if (typeof window !== 'undefined') safeClose(function () { if (window.YZW_VersionHUD) window.YZW_VersionHUD = null; });
    }
  });

  if (typeof window !== 'undefined') {
    safeClose(function () { if (window.YZW && typeof window.YZW.register === 'function') window.YZW.register(ADAPTER_SPEC); });
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Object.freeze({
      ADAPTER_SPEC: ADAPTER_SPEC,
      DEFAULT_VERSION_INFO: DEFAULT_VERSION_INFO,
      isValidSemVer: isValidSemVer,
      isGitSha: isGitSha,
      parseGitHostRef: parseGitHostRef,
      resolveRuntimeVersion: resolveRuntimeVersion,
      refreshLiveCommitFromGitHub: refreshLiveCommitFromGitHub,
      parseVersionHeader: parseVersionHeader,
      refreshCommitFromServerHeader: refreshCommitFromServerHeader,
      stampIdentity: stampIdentity,
      formatBadgeLabel: formatBadgeLabel,
      formatVersionBadge: formatBadgeLabel,
      evaluateTelemetryHealth: evaluateTelemetryHealth
    });
  }
})();
