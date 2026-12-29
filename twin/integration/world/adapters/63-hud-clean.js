/* 63-hud-clean.js – ממשק נקי (לבקשת אריאל, 23.11.2026)
 * בשורה העליונה נשארים רק: מצב + ⋯ (עוד) + ☰. כל שאר הכפתורים (⭐ ☀ 🔊 🧩 👤 🏠 מצלמה) עוברים למגירת "עוד", עם שם ליד כל אחד.
 * פסי המידע (צמחייה/פנסים/בניינים…) מוסתרים כברירת מחדל – כפתור ℹ במגירה מציג אותם.
 * מונה FPS מוסתר (?fps=1 מציג). תג האיכות ליד השעה מוסתר. סרגל העין הגדולה – שורה אחת.
 * לא נוגע בקוד של מודולים אחרים: רק מזיז את הכפתורים שלהם (המטפלים שלהם נשארים). ?hud=old מבטל הכול.
 */
(function () {
  if (typeof location === 'undefined' || typeof document === 'undefined') return;
  if (typeof window !== 'undefined') { try { if (window.__yzHudClean) return; } catch (_) {} }
  let rawSearch = '';
  try { rawSearch = location.search || ''; } catch (_) { return; }
  if (/[?&]hud=old\b/.test(rawSearch)) return;
  if (typeof window !== 'undefined') { try { window.__yzHudClean = true; } catch (_) {} }
  const qs = new URLSearchParams(rawSearch);
  // #bMine נשאר ב-#top (מוסתר): מודולים אחרים עושים insertBefore(…, bMine) – העברה שלו הפילה את מודול המצלמה (צוות אדום א1/א2)
  const KEEP = new Set(['mode', 'bMenu', 'yzMoreB', 'bMine']);
  const NAMES = { bMine: 'הנכסים שלי', bEnv: 'זמן ומזג אוויר', yzSnd: 'קול', yzMods: 'מודולים וביצועים', yzAcct: 'חשבון ודמות', yzHome: 'השכונה שלי', yzCam: 'מבט מצלמה' };

  if (document.head && !document.getElementById('yzHudCleanCss')) {
    const st = document.createElement('style'); st.id = 'yzHudCleanCss';
    st.textContent = `
#top{flex-wrap:nowrap!important}
#top #bMine{display:none!important}
#yzMoreB{font-size:17px;min-width:42px}
#yzMore{position:fixed;z-index:32;top:calc(env(safe-area-inset-top) + 54px);right:8px;width:min(320px,calc(100vw - 150px));max-height:calc(100dvh - 68px);overflow-y:auto;display:none;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;background:rgba(12,20,32,.95);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:8px;box-shadow:0 10px 26px #000a}
#yzMore.open{display:grid}
@media (max-width:440px){#yzMore{grid-template-columns:1fr;width:min(215px,calc(100vw - 148px));max-height:calc(100vh - 110px);overflow-y:auto}}
#yzMore .btn{width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px;justify-content:flex-start;min-height:42px;font-size:13px}
#yzMore .btn .lbl{display:inline!important}
#yzMore .btn[data-name]::after{content:attr(data-name);font-size:12px;color:#cfd9e4}
body[data-yz-mode=dev]:not(.yz-info) #yzHUDp{display:none!important}
body.yz-info #yzHUDp{top:calc(env(safe-area-inset-top) + 56px)!important}
#yzBadge span:not(:first-child):not(.sh){display:none}
#yzDevBar{flex-wrap:nowrap!important;overflow-x:auto;justify-content:flex-start!important;scrollbar-width:none;padding-bottom:2px}
#yzDevBar::-webkit-scrollbar{display:none}
#yzDevBar>*{flex:0 0 auto}
#yzDevBar:has(#yzSrch[style*="block"]){flex-wrap:wrap!important}
#yzDevBar #yzSrch{flex:1 1 100%}
#mm{cursor:pointer}
body.inside #yzMore,body.yz-ovl #yzMore,body.yz-clean #yzMore,body.yz-clean #yzMoreB,body.yz-map-open #yzMore,body.yz-cmp #yzMore,body.yz-chess #yzMore{display:none!important}
`;
    try { document.head.appendChild(st); } catch (_) {}
  }

  const fps = document.getElementById('fps');
  if (fps && qs.get('fps') !== '1') fps.classList.add('hidden');
  let obsNm = null, obsTop = null, onKey = null, onDown = null;

  function build() {
    const top = document.getElementById('top'); if (!top || !document.body) return false;
    let more = document.getElementById('yzMore');
    if (!more) {
      more = document.createElement('div'); more.id = 'yzMore'; more.setAttribute('role', 'menu'); document.body.appendChild(more);
      const b = document.createElement('button'); b.className = 'btn'; b.id = 'yzMoreB'; b.textContent = '⋯'; b.setAttribute('aria-label', 'עוד'); b.setAttribute('aria-expanded', 'false');
      const shut = () => { more.classList.remove('open'); b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); };
      b.onclick = e => { if (e && typeof e.stopPropagation === 'function') e.stopPropagation(); const o = more.classList.toggle('open'); if (o) { try { if (window.YZW && YZW.closeSheet) YZW.closeSheet(); } catch (_) { /* */ } try { if (window.YZAcct && YZAcct.close) YZAcct.close(); } catch (_) { /* */ } try { if (window.YZMP && YZMP.close) YZMP.close(); } catch (_) { /* */ } try { if (window.YZW_VersionHUD && YZW_VersionHUD.closePanel) YZW_VersionHUD.closePanel(); } catch (_) { /* */ } try { if (window.ESH27UnifiedSuite && ESH27UnifiedSuite.closeHud) ESH27UnifiedSuite.closeHud(); } catch (_) { /* */ } try { if (window.G27NPC && G27NPC.ui && G27NPC.ui.close) G27NPC.ui.close(); } catch (_) { /* */ } ['menu', 'env', 'mine', 'card', 'npcDlg'].forEach(id => { const x = document.getElementById(id); if (x) x.style.display = 'none'; }); document.body.classList.remove('yz-card-open'); } b.setAttribute('aria-expanded', o ? 'true' : 'false'); b.classList.toggle('on', o); };
      const bm = document.getElementById('bMenu');
      top.insertBefore(b, bm && bm.parentNode === top ? bm : null);
      const info = document.createElement('button'); info.className = 'btn'; info.id = 'yzInfoB'; info.textContent = 'ℹ'; info.dataset.name = 'פסי מידע';
      info.onclick = () => { const on = document.body.classList.toggle('yz-info'); info.classList.toggle('on', on); try { localStorage.setItem('yz.info', on ? '1' : '0'); } catch (e) { /* */ } };
      try { if (localStorage.getItem('yz.info') === '1') { document.body.classList.add('yz-info'); info.classList.add('on'); } } catch (e) { /* */ }
      more.appendChild(info);
      const mine = document.createElement('button'); mine.className = 'btn'; mine.id = 'yzMineP';
      const syncMine = () => { const n = document.getElementById('nMine'); mine.textContent = '⭐ הנכסים שלי ' + (n ? n.textContent : ''); };
      mine.onclick = () => { const b0 = document.getElementById('bMine'); if (b0) b0.click(); }; syncMine();
      const nm = document.getElementById('nMine'); if (nm && typeof MutationObserver === 'function') { obsNm = new MutationObserver(syncMine); obsNm.observe(nm, { childList: true, characterData: true, subtree: true }); }
      more.appendChild(mine);
      // לחיצה על כפתור במגירה סוגרת אותה (חוץ מ-ℹ וקול, שמחליפים מצב)
      more.addEventListener('click', e => { const t = e.target && e.target.closest ? e.target.closest('button') : null; if (t && t.id !== 'yzInfoB' && t.id !== 'yzSnd') shut(); });
      if (typeof addEventListener === 'function') addEventListener('keydown', onKey = e => { if (!e) return; if (typeof e.stopImmediatePropagation !== 'function') e.stopImmediatePropagation = () => {}; if (e.code === 'Escape' && more.classList.contains('open')) { shut(); e._yzHandled = true; e.stopImmediatePropagation(); } }, true);
      document.addEventListener('pointerdown', onDown = e => { if (!e) return; if (more.classList.contains('open') && !more.contains(e.target) && e.target !== b) { shut(); e._yzDismissed = true; } }, true);
    }
    for (const el of [...top.children]) {
      if (KEEP.has(el.id) || el.tagName !== 'BUTTON') continue;
      if (Object.prototype.hasOwnProperty.call(NAMES, el.id) && !el.querySelector('.lbl')) el.dataset.name = NAMES[el.id];
      more.appendChild(el);
    }
    return true;
  }

  const t = setInterval(() => {
    if (!build()) return; clearInterval(t);
    const top = document.getElementById('top');
    if (top && typeof MutationObserver === 'function') { obsTop = new MutationObserver(() => build()); obsTop.observe(top, { childList: true }); }
  }, 50);
  const tEnd = setTimeout(() => clearInterval(t), 20000);
  if (typeof addEventListener === 'function') { try { addEventListener('pagehide', () => {
    try { clearInterval(t); } catch (_) {} try { clearTimeout(tEnd); } catch (_) {}
    if (onKey) { try { if (typeof removeEventListener === 'function') removeEventListener('keydown', onKey, true); } catch (_) {} onKey = null; }
    if (onDown) { try { document.removeEventListener('pointerdown', onDown, true); } catch (_) {} onDown = null; }
    if (obsNm) { try { obsNm.disconnect(); } catch (_) {} obsNm = null; }
    if (obsTop) { try { obsTop.disconnect(); } catch (_) {} obsTop = null; }
    if (typeof window !== 'undefined') { try { window.__yzHudClean = false; } catch (_) {} }
  }); } catch (_) {} }
})();
