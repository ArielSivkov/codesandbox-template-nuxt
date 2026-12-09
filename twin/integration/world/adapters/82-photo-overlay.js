// שכבת צילום שקופה מעל העולם (כלי השוואה, לא גיאומטריה): ‎?photo=<קובץ> מ-twin/data/photos; o = הצג/הסתר, [ ] = שקיפות.
// טיוטת ענן (qwen2.5-coder, t:code-photo-overlay-20261209b), נסקרה ע"י קלוד 09.12.2026. הועבר מ-lab/393 ל-adapters (09.12, א): בדיקות lab הן לפרטי גיאומטריה בלבד.
'use strict';
(function () {
  const name = new URLSearchParams(location.search).get('photo');
  if (!name || !/^[A-Za-z0-9._-]+$/.test(name) || !window.YZW) return;
  let img = null, opacity = 0.5;
  const onKey = (e) => {
    if (!img) return;
    if (e.key === 'o') img.style.display = img.style.display === 'none' ? 'block' : 'none';
    else if (e.key === '[' || e.key === ']') {
      opacity = Math.min(1, Math.max(0, Math.round((opacity + (e.key === ']' ? 0.1 : -0.1)) * 10) / 10));
      img.style.opacity = opacity;
    }
  };
  YZW.register({
    id: 'lab-photo-overlay', order: 393,
    init() {
      img = document.createElement('img');
      img.src = '../../data/photos/' + name;
      img.alt = '';
      Object.assign(img.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', objectFit: 'cover', opacity: String(opacity), zIndex: '50' });
      document.body.appendChild(img);
      document.addEventListener('keydown', onKey);
    },
    dispose() {
      document.removeEventListener('keydown', onKey);
      if (img && img.parentNode) img.parentNode.removeChild(img);
      img = null;
    }
  });
})();
