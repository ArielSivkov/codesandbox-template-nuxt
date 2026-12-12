#!/usr/bin/env node
/**
 * version-stamp.js — מחולל ובודק מטא־דאטה אמיתי של גרסה וקומיט (משימה 6 בתור)
 *
 * שימוש:
 *   node twin/integration/tools/version-stamp.js          → כותב integration/world/js/version-meta.js ומעדכן VERSION.json + סנכרון ל-preview
 *   node twin/integration/tools/version-stamp.js --check  → בודק ש-VERSION.json ו-version-meta.js תואמים, בלי c0dec4f, ועם קומיט אמיתי מההיסטוריה
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const TWIN_DIR = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(TWIN_DIR, '..');
const VERSION_JSON_PATH = path.join(TWIN_DIR, 'VERSION.json');
const VERSION_META_JS_PATH = path.join(TWIN_DIR, 'integration/world/js/version-meta.js');
const STALE_PLACEHOLDER_COMMIT = 'c0dec4f';

function runGit(args, cwd) {
  try {
    return execFileSync('git', args, { cwd: cwd || REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (_) {
    return '';
  }
}

function readGitMeta(repoRoot) {
  const cwd = repoRoot || REPO_ROOT;
  const envSha = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '';
  const envBranch = process.env.CF_PAGES_BRANCH || process.env.GITHUB_REF_NAME || '';
  const rawSha = envSha || runGit(['rev-parse', 'HEAD'], cwd);
  const shortSha = rawSha ? rawSha.slice(0, 7).toLowerCase() : '';
  let branch = envBranch || runGit(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
  if (branch === 'HEAD') branch = 'detached';
  const commitDate = runGit(['show', '-s', '--format=%cs', 'HEAD'], cwd) || new Date().toISOString().slice(0, 10);
  const commitCountRaw = runGit(['rev-list', '--count', 'HEAD'], cwd);
  const commitCount = /^\d+$/.test(commitCountRaw) ? Number(commitCountRaw) : null;
  return {
    commit: shortSha,
    commit_full: rawSha ? rawSha.toLowerCase() : '',
    branch: branch || 'unknown',
    released_at: commitDate,
    commit_count: commitCount,
    source: envSha ? 'ci-env' : (shortSha ? 'git-head' : 'fallback')
  };
}

function isCommitAncestorOfHead(commit, repoRoot) {
  if (!commit || !/^[0-9a-f]{7,40}$/i.test(commit)) return { checked: true, ok: false, reason: 'invalid-sha' };
  const cwd = repoRoot || REPO_ROOT;
  const head = runGit(['rev-parse', 'HEAD'], cwd);
  if (!head) return { checked: false, ok: true, reason: 'no-git' };
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], { cwd, stdio: 'ignore' });
    return { checked: true, ok: true, reason: 'ancestor' };
  } catch (e) {
    // בשיבוט רדוד (shallow clone) ב-CI ייתכן שהקומיט המוטבע נמצא מחוץ לעומק השיבוט
    const shallow = runGit(['rev-parse', '--is-shallow-repository'], cwd);
    if (shallow === 'true') return { checked: false, ok: true, reason: 'shallow-clone' };
    return { checked: true, ok: false, reason: 'not-ancestor' };
  }
}

function buildVersionMeta(versionJson, gitMeta) {
  const budgets = Object.assign(
    { scene_max_triangles: 250000, scene_max_draw_calls: 120 },
    (versionJson && versionJson.budgets) || {}
  );
  const semver = (versionJson && versionJson.semver) || '0.6.0';
  const buildNumber = Number((versionJson && versionJson.build_number) || 35);
  return {
    product: (versionJson && versionJson.product) || 'עולם 27 – העולם התאום ולוח היזם',
    semver,
    build_number: buildNumber,
    commit: (gitMeta && gitMeta.commit) || (versionJson && versionJson.commit) || '',
    branch: (gitMeta && gitMeta.branch) || (versionJson && versionJson.branch) || '',
    released_at: (gitMeta && gitMeta.released_at) || (versionJson && versionJson.released_at) || '',
    commit_source: (gitMeta && gitMeta.source) || 'version-meta',
    environment: (versionJson && versionJson.environment) || 'production-ready',
    budgets: {
      scene_max_triangles: Number(budgets.scene_max_triangles || 250000),
      scene_max_draw_calls: Number(budgets.scene_max_draw_calls || 120)
    }
  };
}

function renderVersionMetaJs(meta) {
  const json = JSON.stringify(meta, null, 2);
  return [
    '/* version-meta.js — נוצר אוטומטית ע"י twin/integration/tools/version-stamp.js (לא להקשיח קומיט ישן ידנית) */',
    '(function (root) {',
    "  'use strict';",
    '  var meta = Object.freeze(' + json + ');',
    '  if (root) root.YZW_VERSION = meta;',
    "  if (typeof module === 'object' && module && module.exports) module.exports = meta;",
    "})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));",
    ''
  ].join('\n');
}

function stamp(opts) {
  const o = opts || {};
  const checkOnly = Boolean(o.check);
  const versionJsonPath = o.versionJsonPath || VERSION_JSON_PATH;
  const metaJsPath = o.metaJsPath || VERSION_META_JS_PATH;
  const repoRoot = o.repoRoot || REPO_ROOT;

  const vJson = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));

  if (!checkOnly) {
    const gitMeta = o.gitMeta || readGitMeta(repoRoot);
    if (!gitMeta.commit || gitMeta.commit === STALE_PLACEHOLDER_COMMIT) {
      throw new Error('לא נמצא קומיט git אמיתי להטבעה');
    }
    vJson.commit = gitMeta.commit;
    vJson.branch_head_commit = gitMeta.commit;
    vJson.branch = gitMeta.branch;
    vJson.released_at = gitMeta.released_at;
    fs.writeFileSync(versionJsonPath, JSON.stringify(vJson, null, 2) + '\n', 'utf8');

    const meta = buildVersionMeta(vJson, gitMeta);
    fs.mkdirSync(path.dirname(metaJsPath), { recursive: true });
    fs.writeFileSync(metaJsPath, renderVersionMetaJs(meta), 'utf8');

    if (o.sync !== false) {
      const syncCopies = require('./sync-copies.js');
      syncCopies.run(false);
    }
    return { ok: true, meta, errors: [] };
  }

  const errors = [];
  if (!fs.existsSync(metaJsPath)) {
    errors.push('חסר קובץ ' + path.relative(TWIN_DIR, metaJsPath));
    return { ok: false, meta: null, errors };
  }

  delete require.cache[require.resolve(metaJsPath)];
  const meta = require(metaJsPath);

  if (!meta || typeof meta !== 'object') errors.push('version-meta.js לא מייצא אובייקט');
  if (!meta.commit || !/^[0-9a-f]{7,40}$/i.test(meta.commit)) errors.push('קומיט לא תקין ב-version-meta.js: ' + meta.commit);
  if (meta.commit === STALE_PLACEHOLDER_COMMIT) errors.push('קומיט קשיח ישן (' + STALE_PLACEHOLDER_COMMIT + ') עדיין ב-version-meta.js');
  if (vJson.commit === STALE_PLACEHOLDER_COMMIT) errors.push('קומיט קשיח ישן (' + STALE_PLACEHOLDER_COMMIT + ') עדיין ב-VERSION.json');
  if (meta.commit !== vJson.commit) errors.push('חוסר תאימות commit: version-meta.js=' + meta.commit + ' מול VERSION.json=' + vJson.commit);
  if (meta.semver !== vJson.semver) errors.push('חוסר תאימות semver: version-meta.js=' + meta.semver + ' מול VERSION.json=' + vJson.semver);
  if (Number(meta.build_number) !== Number(vJson.build_number)) errors.push('חוסר תאימות build_number: ' + meta.build_number + ' מול ' + vJson.build_number);
  if (!meta.budgets || meta.budgets.scene_max_triangles !== 250000 || meta.budgets.scene_max_draw_calls !== 120) {
    errors.push('תקציב לא תקין ב-version-meta.js (נדרש 250000 משולשים / 120 קריאות ציור)');
  }
  if (!vJson.budgets || vJson.budgets.scene_max_triangles !== 250000 || vJson.budgets.scene_max_draw_calls !== 120) {
    errors.push('תקציב לא תקין ב-VERSION.json (נדרש 250000 משולשים / 120 קריאות ציור)');
  }

  const anc = isCommitAncestorOfHead(meta.commit, repoRoot);
  if (!anc.ok) {
    errors.push('הקומיט ' + meta.commit + ' אינו חלק מהיסטוריית הענף הנוכחי (' + anc.reason + ')');
  }

  return { ok: errors.length === 0, meta, ancestorCheck: anc, errors };
}

module.exports = {
  STALE_PLACEHOLDER_COMMIT,
  readGitMeta,
  isCommitAncestorOfHead,
  buildVersionMeta,
  renderVersionMetaJs,
  stamp
};

if (require.main === module) {
  const check = process.argv.includes('--check');
  const res = stamp({ check });
  if (check) {
    if (res.ok) {
      console.log(`גרסה תקינה: v${res.meta.semver} #${res.meta.build_number} (${res.meta.commit}) · ענף ${res.meta.branch} · תקציב ${res.meta.budgets.scene_max_triangles}/${res.meta.budgets.scene_max_draw_calls}`);
      process.exit(0);
    } else {
      console.error('כשל באימות גרסה:\n  ' + res.errors.join('\n  '));
      process.exit(1);
    }
  } else {
    console.log(`הוטבע: v${res.meta.semver} #${res.meta.build_number} (${res.meta.commit}) · ענף ${res.meta.branch}`);
  }
}
