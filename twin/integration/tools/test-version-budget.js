#!/usr/bin/env node
/**
 * test-version-budget.js — בדיקת יחידה לתג הגרסה האמיתי ולשער התקציב (משימה 6 בתור)
 * רצה ב-ci.sh unit (פחות משנייה, בלי דפדפן) וב-ci.sh canary.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const TWIN_DIR = path.resolve(__dirname, '../..');
const VERSION_JSON_PATH = path.join(TWIN_DIR, 'VERSION.json');
const VERSION_META_PATH = path.join(TWIN_DIR, 'integration/world/js/version-meta.js');
const HUD_PATH = path.join(TWIN_DIR, 'integration/world/adapters/01-version-hud.js');
const INDEX_PATH = path.join(TWIN_DIR, 'integration/world/index.html');

const stampMod = require('./version-stamp.js');
const gateMod = require('./budget-gate.js');
const hudMod = require(HUD_PATH);

let passed = 0;
async function check(name, fn) {
  await fn();
  console.log('ok   ' + name);
  passed++;
}

(async () => {
  // 1. אימות VERSION.json ו-version-meta.js (בלי c0dec4f, תקציבים 250k/120, קומיט אמיתי מההיסטוריה)
  await check('version-stamp --check עובר (קומיט אמיתי מההיסטוריה, בלי c0dec4f)', () => {
    const res = stampMod.stamp({ check: true });
    assert.strictEqual(res.ok, true, 'שגיאות אימות גרסה: ' + res.errors.join(' | '));
    assert.notStrictEqual(res.meta.commit, 'c0dec4f');
    assert.match(res.meta.commit, /^[0-9a-f]{7}$/i);
  });

  // 2. 01-version-hud.js נקי מקומיט קשיח ישן ומ-backdrop-filter
  await check('01-version-hud.js נקי מ-c0dec4f ומ-backdrop-filter', () => {
    const src = fs.readFileSync(HUD_PATH, 'utf8');
    assert.strictEqual(/c0dec4f/i.test(src), false, 'נמצא c0dec4f קשיח ב-01-version-hud.js');
    assert.strictEqual(/backdrop-filter\s*:/i.test(src), false, 'נמצא backdrop-filter אסור ב-01-version-hud.js');
    assert.strictEqual(/^\s*(import|export)\s+/m.test(src), false, 'תחביר ES module אסור במתאם קלאסי');
  });

  // 3. סדר הטעינה ב-index.html: version-meta.js נטען לפני 01-version-hud.js
  await check('index.html טוען js/version-meta.js לפני adapters/01-version-hud.js', () => {
    const html = fs.readFileSync(INDEX_PATH, 'utf8');
    const iMeta = html.indexOf('js/version-meta.js');
    const iHud = html.indexOf('adapters/01-version-hud.js');
    assert.ok(iMeta > 0 && iHud > 0 && iMeta < iHud, `סדר טעינה שגוי (${iMeta} מול ${iHud})`);
  });

  // 4. version-meta.js רץ בסביבת דפדפן נקייה ומגדיר window.YZW_VERSION
  await check('version-meta.js רץ ב-VM ומגדיר window.YZW_VERSION תקין', () => {
    const src = fs.readFileSync(VERSION_META_PATH, 'utf8');
    const win = {};
    vm.runInNewContext(src, { window: win });
    assert.ok(win.YZW_VERSION && hudMod.isValidSemVer(win.YZW_VERSION.semver));
    assert.match(win.YZW_VERSION.commit, /^[0-9a-f]{7}$/i);
    assert.notStrictEqual(win.YZW_VERSION.commit, 'c0dec4f');
    assert.strictEqual(win.YZW_VERSION.budgets.scene_max_triangles, 250000);
    assert.strictEqual(win.YZW_VERSION.budgets.scene_max_draw_calls, 120);
  });

  // 5. פענוח כתובת ריצה: raw.githack / rawcdn / raw.githubusercontent / jsdelivr / localhost
  await check('פענוח SHA ישיר מ-raw.githack.com (קומיט הענף ללא צורך ברשת)', () => {
    const p = hudMod.parseGitHostRef({
      hostname: 'raw.githack.com',
      pathname: '/ArielSivkov/codesandbox-template-nuxt/550a8cd97c633e8435ed5f09019d171a2669dd97/twin/integration/world/index.html'
    });
    assert.ok(p && p.isSha === true && p.owner === 'ArielSivkov' && p.repo === 'codesandbox-template-nuxt');
    const info = hudMod.resolveRuntimeVersion(hudMod.DEFAULT_VERSION_INFO, { semver: '0.6.0', build_number: 35, commit: '1111111', branch: 'other' }, {
      hostname: 'raw.githack.com',
      pathname: '/ArielSivkov/codesandbox-template-nuxt/550a8cd97c633e8435ed5f09019d171a2669dd97/twin/integration/world/index.html'
    });
    assert.strictEqual(info.commit, '550a8cd');
    assert.strictEqual(info.commit_source, 'url-sha');
    assert.strictEqual(hudMod.formatBadgeLabel(info), 'v0.6.0 · #35 (550a8cd)');
  });

  await check('פענוח ענף עם לוכסן (ag/q6-version-budget) + עדכון חי מ-GitHub API ונפילה שקטה באופליין', async () => {
    const loc = {
      hostname: 'rawcdn.githack.com',
      pathname: '/ArielSivkov/codesandbox-template-nuxt/ag/q6-version-budget/twin/integration/world/index.html'
    };
    const info = hudMod.resolveRuntimeVersion(hudMod.DEFAULT_VERSION_INFO, { semver: '0.6.0', build_number: 35, commit: '550a8cd', branch: 'ccr-6ce940d5-5tmzd0' }, loc);
    assert.strictEqual(info.branch, 'ag/q6-version-budget');
    assert.ok(info.git_host && info.git_host.isSha === false && info.git_host.ref === 'ag/q6-version-budget');

    let fetchedUrl = '';
    let updated = false;
    await hudMod.refreshLiveCommitFromGitHub(info, async (url) => {
      fetchedUrl = url;
      return {
        ok: true,
        async json() {
          return { sha: 'deadbeef1234567890abcdef1234567890abcdef', commit: { committer: { date: '2026-12-02T14:00:00Z' } } };
        }
      };
    }, () => { updated = true; });

    assert.strictEqual(fetchedUrl, 'https://api.github.com/repos/ArielSivkov/codesandbox-template-nuxt/commits/ag/q6-version-budget');
    assert.strictEqual(updated, true);
    assert.strictEqual(info.commit, 'deadbee');
    assert.strictEqual(info.commit_source, 'github-api');
    assert.strictEqual(info.released_at, '2026-12-02');

    // כשל רשת באופליין – לא זורק ולא דורס
    await hudMod.refreshLiveCommitFromGitHub(info, async () => { throw new Error('offline'); }, () => {
      throw new Error('לא אמור להיקרא בכשל');
    });
    assert.strictEqual(info.commit, 'deadbee');
  });

  await check('פענוח jsDelivr + localhost (ללא קריאת API ב-localhost)', async () => {
    const pJsd = hudMod.parseGitHostRef({
      hostname: 'cdn.jsdelivr.net',
      pathname: '/gh/ArielSivkov/codesandbox-template-nuxt@bezalel/playtest-fix/twin/integration/world/index.html'
    });
    assert.ok(pJsd && pJsd.ref === 'bezalel/playtest-fix' && pJsd.isSha === false);

    const localInfo = hudMod.resolveRuntimeVersion(hudMod.DEFAULT_VERSION_INFO, { semver: '0.6.0', build_number: 35, commit: '550a8cd', branch: 'ag/q6-version-budget' }, {
      hostname: 'localhost',
      pathname: '/world/index.html'
    });
    assert.strictEqual(localInfo.git_host, undefined);
    assert.strictEqual(localInfo.commit, '550a8cd');
    let called = false;
    await hudMod.refreshLiveCommitFromGitHub(localInfo, async () => { called = true; return { ok: true, json: async () => ({}) }; });
    assert.strictEqual(called, false, 'אסור לקרוא ל-GitHub API ב-localhost');
  });

  // 6. שער התקציב: 250k משולשים / 120 קריאות ציור
  await check('שער התקציב (budget-gate.js): עובר בגבול, נכשל מעל 250k משולשים / 120 קריאות ציור או על דגימה 0', () => {
    const caps = gateMod.loadBudgetCaps(VERSION_JSON_PATH);
    assert.strictEqual(caps.maxTris, 250000);
    assert.strictEqual(caps.maxCalls, 120);

    // בתוך התקציב + בדיוק על הגבול
    assert.strictEqual(gateMod.evaluateBudget({ tris: 195048, calls: 89 }, caps).ok, true);
    assert.strictEqual(gateMod.evaluateBudget({ tris: 250000, calls: 120 }, caps).ok, true);

    // חריגת משולשים בלבד
    const overTris = gateMod.evaluateBudget({ tris: 250001, calls: 89 }, caps);
    assert.strictEqual(overTris.ok, false);
    assert.strictEqual(overTris.violations.length, 1);
    assert.strictEqual(overTris.violations[0].metric, 'triangles');

    // חריגת קריאות ציור בלבד
    const overCalls = gateMod.evaluateBudget({ tris: 195000, calls: 121 }, caps);
    assert.strictEqual(overCalls.ok, false);
    assert.strictEqual(overCalls.violations.length, 1);
    assert.strictEqual(overCalls.violations[0].metric, 'drawCalls');

    // חריגה כפולה (מדידת baseline של tier=medium: 395,705 / 155)
    const overBoth = gateMod.evaluateBudget({ tris: 395705, calls: 155 }, caps);
    assert.strictEqual(overBoth.ok, false);
    assert.strictEqual(overBoth.violations.length, 2);

    // דגימה שבורה (0 / NaN) חייבת להיכשל
    assert.strictEqual(gateMod.evaluateBudget({ tris: 0, calls: 0 }, caps).ok, false);
    assert.strictEqual(gateMod.evaluateBudget({ tris: NaN, calls: 50 }, caps).ok, false);
  });

  // 7. evaluateTelemetryHealth ב-01-version-hud.js תואם לשער 250k / 120
  await check('evaluateTelemetryHealth מתריע מעל 250k משולשים ו-120 קריאות ציור', () => {
    const okH = hudMod.evaluateTelemetryHealth({ fps: 60, triangles: 195000, drawCalls: 89 });
    assert.strictEqual(okH.status, 'green');
    assert.strictEqual(okH.warnings.length, 0);

    const triH = hudMod.evaluateTelemetryHealth({ fps: 60, triangles: 260000, drawCalls: 89 });
    assert.strictEqual(triH.status, 'amber');
    assert.ok(triH.warnings.some(w => /משולשים/.test(w)));

    const bothH = hudMod.evaluateTelemetryHealth({ fps: 60, triangles: 260000, drawCalls: 125 });
    assert.strictEqual(bothH.status, 'red');
    assert.strictEqual(bothH.warnings.length, 2);
  });

  // 9. סבב 2 (RECURSIVE-100): הקומיט נחשף ל-DOM כ-<meta name="w27-ver"> (הטלמטריה קוראת משם; לפני התיקון ver היה ריק תמיד)
  await check('stampIdentity כותב meta w27-ver עם הקומיט ומעדכן אותו במקום ליצור כפילות', async () => {
    const metas = [];
    const mk = () => { const m = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }; return m; };
    const prev = global.document;
    global.document = {
      head: { appendChild: m => metas.push(m) },
      createElement: mk,
      querySelector: sel => (/w27-ver/.test(sel) ? (metas[0] || null) : null)
    };
    try {
      hudMod.stampIdentity({ semver: '0.7.0', build_number: 37, commit: 'ea8d63b' });
      assert.strictEqual(metas.length, 1);
      assert.strictEqual(metas[0].attrs.name, 'w27-ver');
      assert.ok(/ea8d63b/.test(metas[0].attrs.content));
      hudMod.stampIdentity({ semver: '0.7.0', build_number: 37, commit: '1234567' });
      assert.strictEqual(metas.length, 1);
      assert.ok(/1234567/.test(metas[0].attrs.content));
    } finally { global.document = prev; }
  });

  // 8. הקומיט מכותרת ה-Worker גובר על version-meta המפגר (v0.7.0 הציג 81a4853 במקום ea8d63b)
  await check('parseVersionHeader + refreshCommitFromServerHeader מעדכנים קומיט מכותרת x-esh27-version', async () => {
    assert.strictEqual(hudMod.parseVersionHeader('v0.7.0 · #37 ea8d63b'), 'ea8d63b');
    assert.strictEqual(hudMod.parseVersionHeader('v0.7.0 · #37'), null);
    assert.strictEqual(hudMod.parseVersionHeader(null), null);
    assert.strictEqual(hudMod.parseVersionHeader('x'.repeat(300) + ' ea8d63b'), null);
    const info = { commit: '81a4853', commit_source: 'version-meta' };
    const fakeFetch = (u, o) => {
      assert.strictEqual(o.method, 'HEAD');
      return Promise.resolve({ ok: true, headers: { get: k => (k === 'x-esh27-version' ? 'v0.7.0 · #37 ea8d63b' : null) } });
    };
    let called = 0;
    await hudMod.refreshCommitFromServerHeader(info, fakeFetch, () => { called++; });
    assert.strictEqual(info.commit, 'ea8d63b');
    assert.strictEqual(info.commit_source, 'server-header');
    assert.strictEqual(called, 1);
    assert.ok(/\(ea8d63b\)/.test(hudMod.formatBadgeLabel(Object.assign({ semver: '0.7.0', build_number: 37 }, info))));
    const keep = { commit: '81a4853' };
    await hudMod.refreshCommitFromServerHeader(keep, () => Promise.resolve({ ok: true, headers: { get: () => null } }));
    assert.strictEqual(keep.commit, '81a4853');
    await hudMod.refreshCommitFromServerHeader(keep, () => Promise.reject(new Error('net')));
    assert.strictEqual(keep.commit, '81a4853');
    const pinned = { commit: 'aaaaaaa', git_host: { isSha: true } };
    await hudMod.refreshCommitFromServerHeader(pinned, fakeFetch);
    assert.strictEqual(pinned.commit, 'aaaaaaa');
  });

  console.log(`תג גרסה + שער תקציב: ${passed}/${passed} בדיקות יחידה עברו.`);
})().catch(e => {
  console.error('FAIL', e && e.stack ? e.stack : e);
  process.exit(1);
});
