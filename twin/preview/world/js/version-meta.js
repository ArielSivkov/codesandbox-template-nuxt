/* version-meta.js — נוצר אוטומטית ע"י twin/integration/tools/version-stamp.js (לא להקשיח קומיט ישן ידנית) */
(function (root) {
  'use strict';
  var meta = Object.freeze({
  "product": "עולם 27 – העולם התאום ולוח היזם",
  "semver": "0.7.0",
  "build_number": 37,
  "commit": "b9c3926",
  "branch": "claude/world-upgrade-1412",
  "released_at": "2026-12-12",
  "commit_source": "git-head",
  "environment": "production-ready",
  "budgets": {
    "scene_max_triangles": 250000,
    "scene_max_draw_calls": 120
  }
});
  if (root) root.YZW_VERSION = meta;
  if (typeof module === 'object' && module && module.exports) module.exports = meta;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
