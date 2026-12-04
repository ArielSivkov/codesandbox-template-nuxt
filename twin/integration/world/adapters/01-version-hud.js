(function () {
  'use strict';

  var DEFAULT_VERSION_INFO = {
    product: 'עולם 27',
    semver: '0.6.1',
    build_number: 36,
    // commit: בכוונה ריק. גיבוב קבוע בקוד היה מתיישן (הציג c0dec4f על כל ענף חדש). הפריסה מזריקה את ה-commit האמיתי:
    //   window.YZW_VERSION = { commit: '<sha>' }  (סקריפט לפני הטעינה). בלי הזרקה – התג מציג רק גרסה ומספר בנייה, בלי גיבוב.
    commit: '',
    branch: 'twin-world',
    released_at: '2026-12-04',
    environment: 'production',
    budgets: {
      scene_max_triangles: 250000,
      scene_max_draw_calls: 120
    },
    highlights: [
      'חזית הכניסה ברחוב הארז: ארגזי תריס, אינטרקום, מספר בית, מרזב ושטיח (lab/150–155, משוער)',
      'הקומיט נקרא אוטומטית מהכתובת – כל עדכון מציג גיבוב אחר בתג'
    ]
  };

  var SEMVER_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

  function isValidSemVer(ver) {
    return typeof ver === 'string' && SEMVER_REGEX.test(ver.trim());
  }

  // בלי הזרקה: הקומיט נקרא מהכתובת עצמה (raw.githack.com/<user>/<repo>/<sha40>/...), כך שכל עדכון מציג מזהה אחר.
  function commitFromUrl(href) {
    var m = /\/([0-9a-f]{40})\//i.exec(String(href || ''));
    return m ? m[1].toLowerCase() : '';
  }

  function formatBadgeLabel(info) {
    var v = (info && info.semver) || DEFAULT_VERSION_INFO.semver;
    var b = (info && info.build_number) ? ' · #' + info.build_number : '';
    var c = (info && info.commit) ? ' · ' + String(info.commit).slice(0, 7) : '';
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
    world: null,
    badgeEl: null,
    panelEl: null,
    panelOpen: false,
    keyFn: null,
    frames: 0,
    accSec: 0,
    fps: 60,
    info: DEFAULT_VERSION_INFO
  };

  function closeOtherPanels() {
    if (typeof window !== 'undefined') {
      if (window.YZW && typeof window.YZW.closeSheet === 'function') window.YZW.closeSheet();
      if (window.YZAcct && typeof window.YZAcct.close === 'function') window.YZAcct.close();
      if (window.YZMP && typeof window.YZMP.close === 'function') window.YZMP.close();
      if (window.ESH27UnifiedSuite && typeof window.ESH27UnifiedSuite.closeHud === 'function') window.ESH27UnifiedSuite.closeHud();
    }
    if (typeof document !== 'undefined') {
      ['menu', 'env', 'mine'].forEach(function (id) {
        var e = document.getElementById(id);
        if (e) e.style.display = 'none';
      });
      var mr = document.getElementById('yzMore');
      var mb = document.getElementById('yzMoreB');
      if (mr) mr.classList.remove('open');
      if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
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

  function createDomHud(info) {
    if (typeof document === 'undefined' || !document.body) return;
    var badge = document.createElement('button');
    badge.type = 'button';
    badge.id = 'yzw-version-badge';
    badge.dir = 'ltr'; // ltr: בטלפון צר החיתוך בנקודות נופל על ה-fps בסוף, לא על הגרסה בהתחלה (היה rtl וחתך את 'v0.6.1')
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

    // תג הגרסה מתרחב ל-186px כשמופיע "60fps" ורק בטלפון צר הוא כיסה את ☰ / "⋯" בפס העליון (לולאת באגים סבב 6):
    // עד 411px רוחב (412 = Pixel 7 נכנס שלם) הוא נחתך בנקודות לפני הפס (הפס מתחיל ב-100vw−230 לכל היותר); הגרסה והמספר נשארים גלויים, ובלחיצה נפתח הפאנל המלא.
    var narrow = document.createElement('style'); narrow.id = 'yzw-version-narrow';
    narrow.textContent = '@media (max-width:411px){#yzw-version-badge{display:block;text-align:left;max-width:calc(100vw - 230px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}';
    document.head.appendChild(narrow);

    var panel = document.createElement('div');
    panel.id = 'yzw-version-panel';
    panel.dir = 'rtl';
    panel.style.cssText = [
      'display:none',
      'position:fixed',
      'top:38px',
      'left:8px',
      'width:min(310px, calc(100vw - 16px))',
      'max-height:calc(100dvh - 50px)',
      'overflow-y:auto',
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
  }

  function renderPanelHtml(info, metrics, health) {
    var items = (info.highlights || []).map(function (h) {
      return '<li style="margin-bottom:3px;">' + String(h).replace(/[<>&]/g, '') + '</li>';
    }).join('');
    return (
      '<div style="font-weight:700;font-size:13px;margin-bottom:4px;">' +
      String(info.product || 'עולם 27').replace(/[<>&]/g, '') + ' · v' + String(info.semver).replace(/[<>&]/g, '') +
      ' (Build #' + Number(info.build_number || 0) + ')</div>' +
      '<div style="color:#94a3b8;font-size:11px;margin-bottom:8px;">ענף: ' +
      String(info.branch || 'twin-world').replace(/[<>&]/g, '') + ' · קומיט: ' +
      String(info.commit || '').slice(0, 7).replace(/[<>&]/g, '') + ' · ' +
      String(info.released_at || '').replace(/[<>&]/g, '') + '</div>' +
      '<div style="background:rgba(255,255,255,0.06);padding:6px 8px;border-radius:8px;margin-bottom:8px;font-size:11px;">' +
      '⚡ <b>FPS:</b> ' + metrics.fps.toFixed(0) +
      ' · 📐 <b>משולשים:</b> ' + metrics.triangles.toLocaleString('en-US') +
      ' · 🎨 <b>Draw Calls:</b> ' + metrics.drawCalls +
      (health.warnings.length ? '<div style="color:#fbbf24;margin-top:4px;">⚠️ ' + health.warnings.join(' | ') + '</div>' : '') +
      '</div>' +
      '<div style="font-weight:600;margin-bottom:3px;">מה נכנס בגרסה הזו:</div>' +
      '<ul style="margin:0;padding-right:16px;color:#cbd5e1;font-size:11.5px;">' + items + '</ul>'
    );
  }

  var ADAPTER_SPEC = {
    id: 'studio-version-hud',
    order: 1,
    init: function (world, api) {
      S.world = world || null;
      var custom = (typeof window !== 'undefined' && window.YZW_VERSION) ? window.YZW_VERSION : null;
      S.info = Object.assign({}, DEFAULT_VERSION_INFO, custom || {});
      if (!S.info.commit && typeof location !== 'undefined') S.info.commit = commitFromUrl(location.href);
      createDomHud(S.info);
      if (api && typeof api.on === 'function') api.on('mode', closePanel);
      if (typeof window !== 'undefined') {
        S.keyFn = function (e) { if (e && (e.code === 'Escape' || e.key === 'Escape') && S.panelOpen) { closePanel(); e._yzHandled = true; } };
        window.addEventListener('keydown', S.keyFn);
        window.YZW_VersionHUD = {
          getVersionInfo: function () { return S.info; },
          formatBadgeLabel: function () { return formatBadgeLabel(S.info); },
          closePanel: closePanel
        };
      }
    },
    update: function (dt, world) {
      S.frames += 1;
      S.accSec += (dt && dt > 0 && dt < 1) ? dt : 0.016;
      if (S.accSec < 0.5) return;

      S.fps = S.frames / S.accSec;
      S.frames = 0;
      S.accSec = 0;

      var renderInfo = world && world.renderer && world.renderer.info && world.renderer.info.render;
      var metrics = {
        fps: S.fps,
        triangles: renderInfo ? Number(renderInfo.triangles || 0) : 0,
        drawCalls: renderInfo ? Number(renderInfo.calls || 0) : 0
      };
      var health = evaluateTelemetryHealth(metrics, S.info.budgets);
      var dot = health.status === 'green' ? '🟢 ' : (health.status === 'amber' ? '🟡 ' : '🔴 ');

      if (S.badgeEl) {
        // טלפון צר (≤411px): רק גרסה + קומיט (בלי #בנייה ו-fps, שנשארים בפאנל), כדי ששניהם ייכנסו שלמים ב-130px.
        var narrowNow = typeof window !== 'undefined' && window.innerWidth <= 411;
        S.badgeEl.textContent = narrowNow ? dot + 'v' + S.info.semver + (S.info.commit ? ' ' + String(S.info.commit).slice(0, 7) : ' #' + S.info.build_number)
          : dot + formatBadgeLabel(S.info) + ' · ' + metrics.fps.toFixed(0) + 'fps';
      }
      if (S.panelOpen && S.panelEl) {
        S.panelEl.innerHTML = renderPanelHtml(S.info, metrics, health);
      }
    },
    dispose: function () {
      closePanel();
      if (S.keyFn && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('keydown', S.keyFn);
        S.keyFn = null;
      }
      if (S.badgeEl && S.badgeEl.parentNode) S.badgeEl.parentNode.removeChild(S.badgeEl);
      if (S.panelEl && S.panelEl.parentNode) S.panelEl.parentNode.removeChild(S.panelEl);
      S.badgeEl = null;
      S.panelEl = null;
      S.panelOpen = false;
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
      formatBadgeLabel: formatBadgeLabel,
      formatVersionBadge: formatBadgeLabel,
      commitFromUrl: commitFromUrl,
      evaluateTelemetryHealth: evaluateTelemetryHealth
    };
  }
})();
