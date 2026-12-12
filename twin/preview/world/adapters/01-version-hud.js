(function () {
  'use strict';

  var DEFAULT_VERSION_INFO = {
    product: 'עולם 27',
    semver: '0.6.0',
    build_number: 35,
    commit: '',
    branch: '',
    released_at: '',
    commit_source: 'default',
    environment: 'production',
    budgets: {
      scene_max_triangles: 250000,
      scene_max_draw_calls: 120
    },
    highlights: [
      'איחוד מלא: v0.4.7 + מרתון SpaceX/Starlink (HR-01..09) + A27 בינה בונה שעה 83',
      '1,584 לווייני Starlink LEO, כיפת RF, נחיתת G-FOLD (1.24 ס"מ) ורשת חירום 12 צמתים',
      'תג גרסה חי לפי הקומיט והענף הרץ + שער תקציב 250k משולשים / 120 קריאות ציור'
    ]
  };

  var SEMVER_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
  var SHA_REGEX = /^[0-9a-f]{7,40}$/i;

  function isValidSemVer(ver) {
    return typeof ver === 'string' && SEMVER_REGEX.test(ver.trim());
  }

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

  function formatBadgeLabel(info) {
    var v = (info && info.semver) || DEFAULT_VERSION_INFO.semver;
    var b = (info && info.build_number) ? ' · #' + info.build_number : '';
    var cRaw = info && info.commit ? String(info.commit).slice(0, 7) : '';
    var c = cRaw ? ' (' + cRaw + ')' : (info && info.branch ? ' (' + String(info.branch).slice(0, 10) + ')' : '');
    return 'v' + v + b + c;
  }

  function evaluateTelemetryHealth(metrics, budgets) {
    var b = budgets || DEFAULT_VERSION_INFO.budgets;
    var tris = Number(metrics.triangles || 0);
    var calls = Number(metrics.drawCalls || 0);
    var fps = Number(metrics.fps || 60);
    var warnings = [];
    if (tris > b.scene_max_triangles) warnings.push('חריגת משולשים (' + tris + ' > ' + b.scene_max_triangles + ')');
    if (calls > b.scene_max_draw_calls) warnings.push('חריגת קריאות ציור (' + calls + ' > ' + b.scene_max_draw_calls + ')');
    if (fps > 0 && fps < 24) warnings.push('קצב פריימים נמוך (' + fps.toFixed(0) + ' FPS)');
    return {
      status: warnings.length === 0 ? 'green' : (warnings.length === 1 ? 'amber' : 'red'),
      warnings: warnings
    };
  }

  var S = {
    badgeEl: null,
    panelEl: null,
    panelOpen: false,
    frames: 0,
    accSec: 0,
    fps: 60,
    lastMetrics: { fps: 60, triangles: 0, drawCalls: 0 },
    lastDot: '🟢 ',
    hasFpsSample: false,
    info: DEFAULT_VERSION_INFO
  };

  function syncMetaTag(info) {
    if (typeof document === 'undefined' || !document.head) return;
    var m = document.querySelector('meta[name="w27-ver"]');
    if (!m) {
      m = document.createElement('meta');
      m.setAttribute('name', 'w27-ver');
      document.head.appendChild(m);
    }
    var label = 'v' + (info.semver || DEFAULT_VERSION_INFO.semver) +
      (info.build_number ? '#' + info.build_number : '') +
      (info.commit ? '@' + String(info.commit).slice(0, 7) : '') +
      (info.branch ? '[' + info.branch + ']' : '');
    m.setAttribute('content', label);
  }

  function refreshDom() {
    if (S.badgeEl) {
      S.badgeEl.textContent = S.lastDot + formatBadgeLabel(S.info) +
        (S.hasFpsSample ? ' · ' + S.lastMetrics.fps.toFixed(0) + 'fps' : '');
      S.badgeEl.setAttribute('data-commit', String(S.info.commit || ''));
      S.badgeEl.setAttribute('data-branch', String(S.info.branch || ''));
      S.badgeEl.setAttribute('data-source', String(S.info.commit_source || ''));
    }
    if (S.panelOpen && S.panelEl) {
      var health = evaluateTelemetryHealth(S.lastMetrics, S.info.budgets);
      S.panelEl.innerHTML = renderPanelHtml(S.info, S.lastMetrics, health);
    }
    syncMetaTag(S.info);
  }

  function createDomHud(info) {
    if (typeof document === 'undefined' || !document.body) return;
    var badge = document.createElement('button');
    badge.type = 'button';
    badge.id = 'yzw-version-badge';
    badge.dir = 'rtl';
    badge.setAttribute('aria-label', 'פרטי גרסה ומדדי ביצועים');
    badge.style.cssText = [
      'position:fixed',
      'top:8px',
      'left:8px',
      'z-index:9990',
      'padding:4px 9px',
      'border-radius:999px',
      'border:1px solid rgba(255,255,255,0.22)',
      'background:rgba(12,18,28,0.88)',
      'color:#e8f5e9',
      'font:600 11px/1.2 system-ui,-apple-system,sans-serif',
      'letter-spacing:0.2px',
      'cursor:pointer',
      'touch-action:manipulation',
      'user-select:none'
    ].join(';');
    badge.textContent = '🟢 ' + formatBadgeLabel(info);
    badge.setAttribute('data-commit', String(info.commit || ''));
    badge.setAttribute('data-branch', String(info.branch || ''));
    badge.setAttribute('data-source', String(info.commit_source || ''));

    // תג הגרסה מתרחב ל-186px כשמופיע "60fps" ורק בטלפון צר הוא כיסה את ☰ / "⋯" בפס העליון (לולאת באגים סבב 6):
    // עד 411px רוחב (412 = Pixel 7 נכנס שלם) הוא נחתך בנקודות לפני הפס (הפס מתחיל ב-100vw−230 לכל היותר); הגרסה והמספר נשארים גלויים, ובלחיצה נפתח הפאנל המלא.
    if (!document.getElementById('yzw-version-narrow')) {
      var narrow = document.createElement('style'); narrow.id = 'yzw-version-narrow';
      narrow.textContent = '@media (max-width:411px){#yzw-version-badge{max-width:calc(100vw - 230px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}';
      document.head.appendChild(narrow);
    }

    var panel = document.createElement('div');
    panel.id = 'yzw-version-panel';
    panel.dir = 'rtl';
    panel.style.cssText = [
      'display:none',
      'position:fixed',
      'top:38px',
      'left:8px',
      'width:min(310px, calc(100vw - 16px))',
      'z-index:9991',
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
      panel.style.display = S.panelOpen ? 'block' : 'none';
      if (S.panelOpen) refreshDom();
    });

    document.body.appendChild(badge);
    document.body.appendChild(panel);
    S.badgeEl = badge;
    S.panelEl = panel;
    syncMetaTag(info);
  }

  function cleanText(s) {
    return String(s == null ? '' : s).replace(/[<>&]/g, '');
  }

  function renderPanelHtml(info, metrics, health) {
    var b = (info && info.budgets) || DEFAULT_VERSION_INFO.budgets;
    var items = (info.highlights || []).map(function (h) {
      return '<li style="margin-bottom:3px;">' + cleanText(h) + '</li>';
    }).join('');
    return (
      '<div style="font-weight:700;font-size:13px;margin-bottom:4px;">' +
      cleanText(info.product || 'עולם 27') + ' · v' + cleanText(info.semver) +
      ' (Build #' + Number(info.build_number || 0) + ')</div>' +
      '<div style="color:#94a3b8;font-size:11px;margin-bottom:8px;">ענף: ' +
      cleanText(info.branch || 'מקומי') + ' · קומיט: ' +
      cleanText((info.commit || '—').slice(0, 7)) +
      (info.released_at ? ' · ' + cleanText(info.released_at) : '') +
      (info.commit_source ? ' · מקור: ' + cleanText(info.commit_source) : '') + '</div>' +
      '<div style="background:rgba(255,255,255,0.06);padding:6px 8px;border-radius:8px;margin-bottom:8px;font-size:11px;">' +
      '⚡ <b>FPS:</b> ' + metrics.fps.toFixed(0) +
      ' · 📐 <b>משולשים:</b> ' + metrics.triangles.toLocaleString('en-US') + '/' + Number(b.scene_max_triangles || 250000).toLocaleString('en-US') +
      ' · 🎨 <b>Draw Calls:</b> ' + metrics.drawCalls + '/' + Number(b.scene_max_draw_calls || 120) +
      (health.warnings.length ? '<div style="color:#fbbf24;margin-top:4px;">⚠️ ' + cleanText(health.warnings.join(' | ')) + '</div>' : '') +
      '</div>' +
      '<div style="font-weight:600;margin-bottom:3px;">מה נכנס בגרסה הזו:</div>' +
      '<ul style="margin:0;padding-right:16px;color:#cbd5e1;font-size:11.5px;">' + items + '</ul>'
    );
  }

  var ADAPTER_SPEC = {
    id: 'studio-version-hud',
    order: 1,
    init: function () {
      var custom = (typeof window !== 'undefined' && window.YZW_VERSION) ? window.YZW_VERSION : null;
      var loc = (typeof location !== 'undefined') ? location : null;
      S.info = resolveRuntimeVersion(DEFAULT_VERSION_INFO, custom, loc);
      createDomHud(S.info);
      if (typeof window !== 'undefined') {
        window.YZW_VersionHUD = {
          getVersionInfo: function () { return S.info; },
          formatBadgeLabel: function () { return formatBadgeLabel(S.info); },
          evaluateTelemetryHealth: function (m) { return evaluateTelemetryHealth(m || S.lastMetrics, S.info.budgets); },
          refreshLiveCommit: function () {
            var fn = typeof fetch === 'function' ? fetch.bind(window) : null;
            return refreshLiveCommitFromGitHub(S.info, fn, refreshDom);
          }
        };
      }
      if (S.info.git_host && !S.info.git_host.isSha && typeof fetch === 'function') {
        refreshLiveCommitFromGitHub(S.info, fetch.bind(window), refreshDom);
      }
    },
    update: function (dt, world) {
      S.frames += 1;
      S.accSec += (dt && dt > 0 && dt < 1) ? dt : 0.016;
      if (S.accSec < 0.5) return;

      S.fps = S.frames / S.accSec;
      S.frames = 0;
      S.accSec = 0;
      S.hasFpsSample = true;

      var renderInfo = world && world.renderer && world.renderer.info && world.renderer.info.render;
      var st = world && world.stats;
      var tris = (st && Number(st.tris) > 0) ? Number(st.tris) : (renderInfo ? Number(renderInfo.triangles || 0) : 0);
      var calls = (st && Number(st.calls) > 0) ? Number(st.calls) : (renderInfo ? Number(renderInfo.calls || 0) : 0);
      var metrics = {
        fps: S.fps,
        triangles: tris,
        drawCalls: calls
      };
      S.lastMetrics = metrics;
      var health = evaluateTelemetryHealth(metrics, S.info.budgets);
      S.lastDot = health.status === 'green' ? '🟢 ' : (health.status === 'amber' ? '🟡 ' : '🔴 ');

      refreshDom();
    },
    dispose: function () {
      if (S.badgeEl && S.badgeEl.parentNode) S.badgeEl.parentNode.removeChild(S.badgeEl);
      if (S.panelEl && S.panelEl.parentNode) S.panelEl.parentNode.removeChild(S.panelEl);
      S.badgeEl = null;
      S.panelEl = null;
      S.panelOpen = false;
      S.hasFpsSample = false;
    }
  };

  if (typeof window !== 'undefined' && window.YZW && typeof window.YZW.register === 'function') {
    window.YZW.register(ADAPTER_SPEC);
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      ADAPTER_SPEC: ADAPTER_SPEC,
      DEFAULT_VERSION_INFO: DEFAULT_VERSION_INFO,
      isValidSemVer: isValidSemVer,
      isGitSha: isGitSha,
      parseGitHostRef: parseGitHostRef,
      resolveRuntimeVersion: resolveRuntimeVersion,
      refreshLiveCommitFromGitHub: refreshLiveCommitFromGitHub,
      formatBadgeLabel: formatBadgeLabel,
      formatVersionBadge: formatBadgeLabel,
      evaluateTelemetryHealth: evaluateTelemetryHealth
    };
  }
})();
