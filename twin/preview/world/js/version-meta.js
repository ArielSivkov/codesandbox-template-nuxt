/* version-meta.js — נוצר אוטומטית ע"י twin/integration/tools/version-stamp.js (לא להקשיח קומיט ישן ידנית) */
(function (root) {
  'use strict';
  var meta = Object.freeze({
  "product": "עולם 27 – העולם התאום ולוח היזם",
  "semver": "0.7.7",
  "build_number": 44,
  "commit": "b77f10e",
  "branch": "claude/world-077-heights",
  "released_at": "2026-12-13",
  "commit_source": "git-head",
  "environment": "candidate",
  "budgets": {
    "scene_max_triangles": 250000,
    "scene_max_draw_calls": 120
  }
});
  if (root) root.YZW_VERSION = meta;
  if (typeof module === 'object' && module && module.exports) module.exports = meta;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
