// Compute per-photo sRGB, luminance diff, and CIE76 ΔE for all reference photos in twin/data/photos/
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('C:/27Devs/spectra-graph-core/frontend/node_modules/playwright');

function srgbToLab(r, g, b) {
  const f = u => { u /= 255; return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); };
  const rl = f(r), gl = f(g), bl = f(b);
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) / 1.0;
  const z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;
  const g2 = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const fx = g2(x), fy = g2(y), fz = g2(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function deltaE(rgb1, rgb2) {
  const a = srgbToLab(...rgb1), b = srgbToLab(...rgb2);
  return +Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]).toFixed(2);
}

function luma(rgb) {
  return +(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]).toFixed(1);
}

(async () => {
  const twinRoot = path.resolve(__dirname, '..', '..', '..');
  const pdir = path.join(twinRoot, 'data', 'photos');
  const sdir = path.join(__dirname, 'shots');
  const photos = fs.readdirSync(pdir).filter(f => f.endsWith('.jpg')).sort();
  const simFiles = {
    night: path.join(sdir, 'stageb_ref_night_haerez.jpg'),
    day: path.join(sdir, 'stageb_ref_day_haerez.jpg'),
    golden: path.join(sdir, 'stageb_ref_golden_haerez.jpg'),
    dusk: path.join(sdir, 'stageb_ref_dusk_haerez.jpg'),
    scan: path.join(sdir, 'stageb_ref_scan1835.jpg'),
  };

  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    const page = await browser.newPage();
    async function meanRgb(filePath) {
      const b64 = fs.readFileSync(filePath).toString('base64');
      return await page.evaluate(url => new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas'); c.width = 128; c.height = 128;
          const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 128, 128);
          const d = ctx.getImageData(0, 0, 128, 128).data;
          let r = 0, g = 0, b = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          res([+(r / n).toFixed(1), +(g / n).toFixed(1), +(b / n).toFixed(1)]);
        };
        img.onerror = rej;
        img.src = url;
      }), 'data:image/jpeg;base64,' + b64);
    }

    const simNight = await meanRgb(simFiles.night);
    const simDay = await meanRgb(simFiles.day);
    const simGolden = fs.existsSync(simFiles.golden) ? await meanRgb(simFiles.golden) : null;
    const simDusk = fs.existsSync(simFiles.dusk) ? await meanRgb(simFiles.dusk) : null;
    const simScan = await meanRgb(simFiles.scan);
    const out = { simNight, simDay, simGolden, simDusk, simScan, rows: [] };

    for (const fn of photos) {
      const rgb = await meanRgb(path.join(pdir, fn));
      const isNight = fn.startsWith('night-');
      const sim = isNight ? simNight : (simDusk || simGolden || simDay);
      const preset = isNight ? 'night (הארז)' : (simDusk ? 'dusk 17:05 (הארז)' : (simGolden ? 'golden (הארז)' : 'noon/day (הארז)'));
      const de = deltaE(rgb, sim);
      const dY = +(luma(sim) - luma(rgb)).toFixed(1);
      const deNoon = isNight ? null : deltaE(rgb, simDay);
      const deGolden = (!isNight && simGolden) ? deltaE(rgb, simGolden) : null;
      out.rows.push({ fn, preset, rgb, sim, yPhoto: luma(rgb), ySim: luma(sim), dY, de, deNoon, deGolden });
      console.log(`${fn} | ${preset} | photo=${JSON.stringify(rgb)} | sim=${JSON.stringify(sim)} | dY=${dY} | dE=${de}${deNoon != null ? ` (noon=${deNoon}, golden=${deGolden})` : ''}`);
    }
    fs.writeFileSync(path.join(__dirname, 'PHOTO_DE_RESULTS.json'), JSON.stringify(out, null, 2), 'utf8');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
