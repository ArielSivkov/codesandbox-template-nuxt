# WORLD27 twin — recursive 100 rounds log

Method (from `twin/integration/tools/mutate.js`): each round is **one mutation or one check**. A mutation plants a deliberate bug in
`twin/integration/world/…` (listed in `twin/integration/tools/mutations.json`) and runs the node tests; at least one must fail
("נתפס" = caught). A surviving mutation gets a guard test (`test-guards-*.js`, wired into `ci.sh unit`). A check is a measurement or
a test-suite audit; a failure found becomes a fix. Run one mutation: `node twin/integration/tools/mutate.js --only <id>`.

> Note (cloud run, 20.12.2026): this file did not exist on the branch — the laptop session (local_cddff444) kept it locally and never
> committed it. Rounds 1–22 below are rebuilt from commit messages 683e4f5, eff37b1, 47ec357 and from `mutations.json`; detail is thinner
> than the original.

| # | kind | target | result | caught by / fix |
|---|------|--------|--------|-----------------|
| 1 | check | `ci.sh` line endings | deb79c5 saved ci.sh as CRLF (breaks bash on Linux) | back to LF + `.gitattributes` + `test-sh-lf.js` |
| 2 | check | version tag | 62-telemetry read an empty `ver` (nothing stamped the commit into the DOM) | 01-version-hud stamps `data-commit` + meta `w27-ver`; test-version-budget #9 |
| 3 | — | (not recorded in commits) | — | — |
| 4–16 | mutation ×13 | half-w, itm-fe, itm-k0, host-tie, host-oldest, room-key, room-nfc, nick-bidi, nick-len, pc-bounds, pc-lat, ver-stale, trk-open | 4 survived: itm-k0, room-nfc, pc-bounds, pc-lat | `test-guards-r4.js` kills all 4; `mutate.js` harness built |
| 17–22 | mutation ×6 | local-host, local-page, asphalt-clamp, lamp-edge, flora-fade, room-re | 3 survived: local-host, local-page, lamp-edge (+ lamp-edge was a real bug: 3 lamps on tile seams) | `test-guards-r4b.js`; asphalt-clamp & flora-fade marked `known` |

## Cloud run 20.12.2026 (session in Anthropic cloud, 4 CPU / 15 GB)

Baseline at 47ec357: `mutate.js` all 19 → 17 caught + 2 known (3m34s). `ci.sh browser` green. `ci.sh unit` red only because the container
lacked shapely/pyproj/scipy (installed; not a repo bug).

| # | kind | target | result | caught by / fix |
|---|------|--------|--------|-----------------|
| 23 | check | `test-night-fixes.js` (2,412 checks, excluded from CI and from mutate.js) | **8 failing** on Linux, silently | rounds 24–26 |
| 24 | check→fix | F163: studio-release-gate | `47-power-centers.js` (deb79c5) shipped forbidden `backdrop-filter:blur(4px)` (60 FPS mobile rule) → gate `ok:false` | removed; gate ok, test-power-centers green |
| 25 | check→fix | F702c: procgen 3 copies | department source `twin/procgen/js/procgen.js` lacked round-21 lamp-edge fix (only the 2 world copies had it); procgen was not in sync-copies | copied; `sync-copies.js` manifest now `procgen/js/procgen.js` → both worlds (53 copies, 0 diffs) |
| 26 | check→fix | F779/F780 (6 checks) | spawned `py` (Windows launcher only) → always failed on Linux | `PY` picks py/python3/python; 2,412/2,412 pass |
| 27 | check→fix | `pipeline/tests/test_frame_offset.py` (2 tests) | regex expected `{ dE:` but code is `Object.freeze({ dE:` (values all agree: 1507.82/757.76) | regex accepts optional `Object.freeze(` |
| 28 | check→fix | `test_haerez_scorecard::saved_is_current` | haerez-look merge added 2 livestreet overrides (w101969909, w543568901) without regenerating the scorecard | regenerated `groundtruth/haerez_scorecard.json` (+2 ids only); pytest 114 pass |
| 29 | wiring | CI + mutate harness | test-night-fixes now in `ci.sh unit` and in mutate.js TOOLS (more killing power for adapters 14/15/20/41/72/77/81 that had no node test in the harness) | `ci.sh unit` EXIT 0 |
| 30 | check→fix | `git status` after tests | tracked `__pycache__/*.pyc` rewritten on every run | `PYTHONDONTWRITEBYTECODE=1` in ci.sh, `-B` for the `-I` python calls in test-night-fixes |
