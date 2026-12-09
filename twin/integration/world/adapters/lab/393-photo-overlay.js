// lab-photo-overlay – cloud draft (qwen2.5-coder, t:code-photo-overlay-20261209b), reviewed by Claude 09.12.2026.
// ?photo=<filename> overlays the photo over the canvas: o = toggle, [ ] = opacity.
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
