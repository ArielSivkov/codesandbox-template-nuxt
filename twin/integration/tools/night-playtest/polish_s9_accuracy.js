'use strict';
// Stage 9 (POLISH): בדיקת דיוק והצגת גבהים/מקורות/± עבור רחוב הארז + שדרות נורדאו 13 (פגישת אריאל 14/12), ו-"משוער" בכל מקום שלא נמדד.
const fs = require('fs');
const path = require('path');
const { launchBrowser, startStaticServer } = require('./_pw');

const WORLD_DIR = path.resolve(__dirname, '..', '..', 'world');
const OUT_JSON = path.join(__dirname, 'POLISH_S9_ACCURACY.json');
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const HAEREZ_IDS = ['w543568893', 'w543568901', 'w543568900', 'w543568894', 'w543568899', 'w543568897'];
const NORDAU_IDS = ['w543861575', 'w236834134', 'w101969276', 'w101969277', 'w543861576'];

(async () => {
  const { server, port } = await startStaticServer(WORLD_DIR);
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errs.push('CONSOLE: ' + m.text()); });

  const findings = [];
  const cards = { haerez: [], nordau: [], syntheticSources: [] };

  try {
    await page.goto(`http://127.0.0.1:${port}/?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0, null, { timeout: 35000 });
    await page.waitForTimeout(800);

    const inspectIds = async (ids, groupName, shotId, shotFile) => {
      for (const id of ids) {
        const res = await page.evaluate(bid => {
          const b = YZW.world.data.buildingById(bid);
          if (!b) return { id: bid, missing: true };
          YZW.world.G27.showCard(b);
          const card = document.getElementById('card');
          const txt = card ? card.innerText : '';
          const rows = {};
          card.querySelectorAll('table tr').forEach(tr => {
            const tds = tr.querySelectorAll('td');
            if (tds.length >= 2) rows[tds[0].textContent.trim()] = tds[1].textContent.trim();
          });
          const ovr = (window.YZ_BOVR && window.YZ_BOVR[bid]) || null;
          return {
            id: bid,
            missing: false,
            h: +b.h.toFixed(2),
            sigma: +b.sigma.toFixed(2),
            floors: b.floors,
            fl: b.fl, fh: b.fh,
            src: b.src, conf: b.conf,
            hasOvr: !!ovr,
            ovrNote: ovr && ovr.note ? ovr.note : '',
            rowHeight: rows['גובה'] || '',
            rowSource: rows['מקור הגובה'] || '',
            rowFloors: rows['קומות'] || '',
            rowAddr: rows['כתובת'] || '',
            cardHasEstimatedQty: txt.includes('משוער'),
            cardHasOvrNote: !!(ovr && ovr.note && txt.includes(ovr.note.slice(0, 24))),
          };
        }, id);
        cards[groupName].push(res);

        if (res.missing) {
          findings.push({ group: groupName, id, issue: 'BUILDING_NOT_LOADED' });
          continue;
        }
        // Check ± displayed
        if (!res.rowHeight.includes('±')) findings.push({ group: groupName, id, issue: 'MISSING_PLUS_MINUS', rowHeight: res.rowHeight });
        // Check Hebrew source (not single raw letter)
        if (!res.rowSource || res.rowSource.length <= 2) findings.push({ group: groupName, id, issue: 'RAW_OR_EMPTY_SOURCE', rowSource: res.rowSource, src: res.src });
        // Check "משוער" shown on height row whenever NOT measured (src not M or O, or conf >= 2)
        const isMeasured = (res.src === 'M' || res.src === 'O') && res.conf <= 1;
        if (!isMeasured && !res.rowHeight.includes('משוער')) {
          findings.push({ group: groupName, id, issue: 'UNMEASURED_MISSING_ESTIMATED_TAG', src: res.src, conf: res.conf, rowHeight: res.rowHeight });
        }
        // Check Sean GIS layer-13 provenance note shown when override exists
        if (res.hasOvr && res.ovrNote && !res.cardHasOvrNote) {
          findings.push({ group: groupName, id, issue: 'PROVENANCE_NOTE_NOT_DISPLAYED', ovrNote: res.ovrNote });
        }
        if (id === shotId) {
          await page.waitForTimeout(150);
          await page.screenshot({ path: path.join(SHOTS_DIR, shotFile), type: 'jpeg', quality: 68 });
        }
      }
    };

    await inspectIds(HAEREZ_IDS, 'haerez', 'w543568899', 's9_card_haerez.jpg');
    await inspectIds(NORDAU_IDS, 'nordau', 'w543861575', 's9_card_nordau.jpg');

    // Synthetic check across ALL non-measured height source codes (D, F, G, V, S, P, L, H, R, N, B)
    for (const srcCode of ['R', 'N', 'B', 'D', 'F', 'G', 'V', 'S', 'P', 'L', 'H']) {
      const r = await page.evaluate(sc => {
        const base = YZW.world.data.buildingById('w543568893');
        const fake = Object.assign({}, base, { id: 'synth_' + sc, src: sc, conf: 2, h: 14.5, sigma: 3.5 });
        YZW.world.G27.showCard(fake);
        const rows = {};
        document.getElementById('card').querySelectorAll('table tr').forEach(tr => {
          const tds = tr.querySelectorAll('td');
          if (tds.length >= 2) rows[tds[0].textContent.trim()] = tds[1].textContent.trim();
        });
        return { src: sc, rowHeight: rows['גובה'] || '', rowSource: rows['מקור הגובה'] || '' };
      }, srcCode);
      cards.syntheticSources.push(r);
      if (!r.rowHeight.includes('משוער')) {
        findings.push({ group: 'synthetic', src: srcCode, issue: 'UNMEASURED_SRC_MISSING_ESTIMATED', rowHeight: r.rowHeight });
      }
    }

    await page.evaluate(() => YZW.world.G27.closeCard && YZW.world.G27.closeCard());
    const faults = await page.evaluate(() => YZW.faults.slice());
    if (faults.length || errs.length) findings.push({ group: 'global', issue: 'ERRORS', faults, errs });

    const out = { ts: new Date().toISOString(), findingsCount: findings.length, cards, findings };
    fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2));
    console.log(JSON.stringify({ findingsCount: findings.length, haerezCount: cards.haerez.length, nordauCount: cards.nordau.length, findings }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
