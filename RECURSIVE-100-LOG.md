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
| 31 | mutation | wanted-ceil (66-wanted levelOf floor) | caught | test-mp.js |
| 32 | mutation | wanted-chain (no ×1.5 repeat-offense) | caught | test-mp.js |
| 33 | mutation | wanted-cool (decay counts cooldown) | caught | test-mp.js |
| 34 | mutation | wanted-foot (no ×2 decay on foot) | caught | test-mp.js |
| 35 | mutation | wanted-cap (heat above 5 stars) | caught | test-mp.js |
| 36 | mutation | far-sea (41-far: land ≤2 m treated as sea) | **survived** | test-guards-r5.js |
| 37 | mutation | far-box (visible sea box size 0) | **survived** | test-guards-r5.js |
| 38 | mutation | wx-clear (20-weather: 15 km+ visibility keeps fog) | caught | test-night-fixes.js (in harness since r29) |
| 39 | mutation | wx-restore (fog never restored) | caught | test-night-fixes.js |
| 40 | mutation | gps-maxacc (>50 m fixes accepted) | caught | test-gpslock.js |
| 41 | mutation | gps-weight (no 1/σ² weighting) | **survived** | test-guards-r5.js |
| 42 | mutation | gps-cut (far-from-best fixes not filtered) | caught | test-gpslock.js |
| 43 | mutation | rf-fspl (72: 10·log instead of 20·log) | **survived** | test-guards-r5.js (Friis 168.84 dB @ 550 km/12 GHz) |
| 44 | mutation | fo-rebase (77: floating origin never rebases) | **survived** | test-guards-r5.js |
| 45 | mutation | dc-dyn (14: InstancedMesh/Points/Line merged) | **survived** | test-guards-r5.js |
| 46 | mutation | dc-name (14: Ariel's car merged into static batch) | **survived** | test-guards-r5.js |
| 47 | mutation | dc-emis (14: glowing lamp material baked to vertex colour) | **survived** | test-guards-r5.js |
| 48 | mutation | dc-transp (14: transparent material merged as opaque) | **survived** | test-guards-r5.js |
| 49 | mutation | lido-itm (81: railing 100 m west) | **survived** | test-guards-r5.js |
| 50 | mutation | lido-cap (81: sea governor draw budget 999) | caught | test-night-fixes.js |

Rounds 31–50 total: 20 mutations, 10 caught by existing tests (2 only because round 29 put test-night-fixes in the harness), 10 survived →
all 10 killed by new `test-guards-r5.js` (22 checks, wired into `ci.sh unit`). Re-check: `mutate.js --only <10 ids>` → 10/10 caught (26 s).
| 51 | check→fix | `ci.sh browser` at branch tip | **red**: budget gate 144/120 draw calls, peak 261k/250k triangles; gate canary crashed (`YZW_VersionHUD.evaluateTelemetryHealth is not a function` – only the node export had it); chess + compare tests red | `evaluateTelemetryHealth` added to `window.YZW_VersionHUD` (+ preview copy via sync-copies) |
| 52 | check (browser) | new `tools/drawcall-survey.js` (360×800, tier=low, FCP/LCP, per-group draw calls in frustum) | FCP ≈150 ms, startMs ≈1.5–2.0 s, **140–144 calls**; by group: lab-* 57 calls / 13.7k tris, world tiles 25, vegetation 25 (one InstancedMesh per species×LOD), maritime 16, buildings 12 | measurement tool kept in repo |
| 53 | check→fix | coalescer name filter `/water/` | locks static `lab-water-towers` / `lab-haerez-water-meters` (false positive) | `/water(?![-_ ]?(towers?|meters?))/`; guard in r5. Effect at start view: 0 calls (towers off-screen) |
| 54 | improvement (browser) | coalescer skips every InstancedMesh → lab props never merged | 14-coalescer now expands small static plain-colour `lab-*` InstancedMesh (no instanceColor / DynamicDrawUsage / chess / agents / emissive / map / transparency, ≤256 inst, ≤20k verts) into its vertex-colour buckets; handle drops itself if a lab adapter leaves the scene | **144 → 103–106 draw calls** (3 runs each); screenshot diff 0.56 % px (wind arrow, joystick, badge 🔴→🟡); `test-guards-r6.js` (17 checks, real three.min.js) |
| 55 | check→fix | chess footprint check `calls === 3` | c9d8ae2 (haerez-look, packet 033) deliberately added a 4th mesh (plaza) | test now `≤ 4` (lab rule, same as test-lab-drawcalls) |
| 56 | check→fix | compare test: `elementHandle.click: Element is not attached` | sheet re-renders between `$()` and `click()` | click by selector |
| 57 | check→**bug fix** | compare auto-capture spacing (≥15°) | saved pairs at 125° and 130°: `C.last.heading` was taken at the trigger, the saved frame's heading one rAF later – during a turn they differ | `C.last` updated with the heading/position actually saved (69-compare.js) |
| 58 | check→fix | compare exit check | only diff was a transient `yz-toast-open` body class at the "before" snapshot | snapshot ignores that class; test-compare-world all pass |

After round 58: `ci.sh browser` **18/18 green** (first time on this branch tip). Budget gate: 103/120 draw calls, 199,950/250,000 triangles (median of 5 frames, tier=low).
(Lesson: don't edit `ci.sh` while it runs — bash reads the script incrementally; the run reported a bogus syntax error at the end. All 18 steps had already passed; `bash -n` is clean.)
| 59 | mutation | dc-labskip (chess/agents baked) | caught | test-guards-r6.js |
| 60 | mutation | dc-labcolor (instanceColor baked) | caught | test-guards-r6.js |
| 61 | mutation | dc-labpartial (un-baked owner hidden anyway) | caught | test-guards-r6.js (new case: lone prop with unique material must stay visible) |
| 62 | mutation | dc-labdetach (ghost batch after lab adapter dispose) | caught | test-guards-r6.js (new case: `tick` after removing the adapter group) |
| 63 | mutation | dc-labdyn (DynamicDrawUsage baked) | caught | test-guards-r6.js |
| 64 | mutation | dc-labvis (prop under hidden group baked) | caught | test-guards-r6.js |
| 65 | mutation | pose-short (compass smoothing the long way round) | caught | test-compare-pose.js |
| 66 | mutation | pose-tau (big turn smoothed 10× slower) | caught | test-compare-pose.js |
| 67 | mutation | cov-mins (auto-capture without 1 s gap) | caught | test-compare-cov.js |
| 68 | mutation | geo-area (present/geo polygon area ×2) | caught | test-night-fixes.js |
| 69 | mutation | geo-rot (polygon rotation skewed) | caught | test-night-fixes.js |
| 70 | mutation | geo-pip (point-in-polygon inverted) | caught | test-night-fixes.js |
| 71 | mutation | gate-yaw (gate view faces N/S flipped) | caught | test-gates.js |
| 72 | mutation | hud-health (browser HUD loses evaluateTelemetryHealth, round 51) | **survived** (only the browser test saw it) | static check added to test-guards-r6.js → caught |
| 73 | check (browser) | start view blocked by a huge trunk | raycast: `veg-near-BRAC` 9 m ahead = *Brachychiton rupestris* (Queensland bottle tree, trunk 1.5–2.5 m) – botanically right, **not a bug** | none |
| 74 | check (browser) | tier=high / tier=medium draw calls | high 167 calls / 342–456k tris (tier budget 300/500k: ok); **medium 160 > its own 150 budget**; 120-call studio gate only exercised at tier=low | → round 90 |
| 75 | mutation | map-mpp (map metres-per-pixel ×½) | caught | test-map2d.js |
| 76 | mutation | map-bucket (height bucket rounded) | caught | test-night-fixes.js |
| 77 | mutation | phys-g (foot gravity back to 22) | ~~caught~~ **survived** (corrected in round 97) | test-guards-r7.js |
| 78 | mutation | phys-accum (fixed-step accumulator uncapped) | ~~caught~~ **survived** (corrected in round 97) | test-guards-r7.js |
| 79 | mutation | gis-off (MAPI north offset sign) | ~~caught~~ **survived** (corrected in round 97) | test-guards-r7.js |
| 80 | mutation | gis-cell (height grid cell rounded) | ~~caught~~ **survived** (corrected in round 97) | equivalent mutant → `known` |
| 81 | mutation | sea-budget (sea governor budget 980) | ~~caught~~ **survived** (corrected in round 97) | test-guards-r7.js |
| 82 | mutation | itm-inv (ITM→sample inverse sign) | caught | test-night-fixes.js |
| 83 | mutation | skirt-idw (terrain skirt IDW power 1) | ~~caught~~ **survived** (corrected in round 97) | test-guards-r7.js |
| 84 | mutation | ekf-dt (GNSS EKF accepts 25 s step) | ~~caught~~ **survived** (corrected in round 97) | test-guards-r7.js |
| 85 | mutation | globe-lat (globe latitude unclamped) | caught | test-night-fixes.js |
| 86 | mutation | car-y (Ariel's car window line under belt line) | caught | test-night-fixes.js |
| 87 | mutation | mp-rate (multiplayer sends every frame (no 5 Hz)) | caught | test-mp-relay.js |
| 88 | mutation | mp-stale (vanished player never removed) | caught | test-night-fixes.js |
| 89 | mutation | pg-lampspc (main-road lamps 4× denser) | caught | test-night-fixes.js |
| 75–89 note | | First reported 15/15 caught. **Wrong for 7**: I edited `vegetation/vegetation.js` (round 90) while this batch ran, and test-night-fixes checks the copies are in sync, so it failed for that reason, not because of the mutation. The clean full run (round 97) shows 8 real catches, 7 survivors | | |
| 90 | improvement (browser) | vegetation far impostors: one InstancedMesh per species (up to 16 calls) | `vegetation/vegetation.js`: ONE far InstancedMesh for all species; per-instance `aSp` (species index) + `uSp[]` uniform (size, aspect, centre); atlas cell from index; synced to both worlds | tier=low **103–106 → 87–88 calls**; tier=medium **160 → 148** (now inside its 150 budget); eye mode 158 → 139; same 277 far trees, screenshot diff 0.11 % px; module "worst view" 32 → 17 calls, same tris |
| 91 | wiring | vegetation module test (`vegetation/test/vegetation.test.mjs`) was not in `ci.sh` | added to `ci.sh unit` + new case "one far mesh for all species" (passes on new code, fails on old) | 10/10 |
| 92 | check (static) | `texture_max_px: 1024` (VERSION.json) | 54 images in integration/world; over 1024: `tex-hd/2048/asphalt_{c,n}.jpg` (loaded **only at tier=high** by 53-materials-hd), `far/far_ov.png` (2048 mask, data not colour), earth_day/night 2k (globe/far view); the rest are lab review screenshots. The budget is not enforced by any test | finding only (decide: exempt high tier/globe in VERSION.json, or downscale) |
| 93 | check (browser) | `js_heap_max_mb: 65` | heap after GC: 21.6 MB at start, 31.4 MB after walk→car→eye→walk→drone→walk | ok (48 % of budget) |
| 94 | check (browser) | leak: 3 full mode cycles | 31.6 → 32.1 → 32.2 MB (levels off), 184 geometries / 76 textures | no leak |
| 95 | check | `lab_prop_max_triangles 20000`, `vehicle_max_triangles 6000` | biggest lab prop 2,304 (promenade bollards); Ariel's car 4,316 | ok |
| 96 | check (browser) | "peak" triangles (gate saw 261k peak at the tip) | not a one-frame spike: with a still camera, triangles **drift 199k → 245–250k within ~60 frames** as world tiles refine (`tile_164_633` +19k, `tile_165_634` +15k, `tile_165_633` +15k; buildings kit −6k). Draw calls stay 88–91. The gate samples at ~3.5 s and passes; a later sample sits at the 250k cap; host.js's own low-tier budget is 150k | **top next step**: tile LOD/refinement budget at tier=low |
| 97 | harness (full) | `mutate.js` over all 68 mutations, clean tree | 61 caught, **7 survived** (phys-g, phys-accum, gis-off, gis-cell, sea-budget, skirt-idw, ekf-dt → round 75–89 rows corrected); laptop's 2 "known" survivors **asphalt-clamp and flora-fade are now caught** (test-night-fixes, since round 29) → `known` removed | `test-guards-r7.js` (10 checks) kills 6; gis-cell marked `known` = equivalent (queryNearest scans ±ceil(r/32) cells, half-cell shift never loses a record). Re-run of the 9: 8 caught + 1 known |
| 98 | wiring (browser) | tier=medium had no gate | `drawcall-survey.js --max-calls N` (+ fails on JS errors); new `ci.sh browser` step: tier=medium ≤ 172 calls (host.js medium budget 150 × its 1.15 alert factor). Finding: medium **triangles** 325–364k vs host medium budget 250k (+45 %, the host's own `budget` event fires) – not gated, next step | — |
| 99 | check (full CI) | `ci.sh unit` + `ci.sh browser` on the final tree | **unit EXIT 0; browser 19/19 EXIT 0** – budget gate tier=low 91/120 calls, 220,854/250,000 tris; tier=medium 140 ≤ 172 | — |
| 100 | wrap-up | summary + `CLOUD-RUN-STATUS.md` | see below | — |

## Cloud run 20.12 summary

**Rounds done:** 23–100 (78 rounds) in about 2 h 5 min (00:26 → ~02:31 UTC), in a cloud container (4 CPU / 15 GB). Branch `claude/world-recursive-100` only; nothing merged, deployed or sent.

**State at the end:** `ci.sh unit` green; `ci.sh browser` **19/19 green** (it was **red at the start**: 144/120 draw calls, gate canary crash, chess + compare tests). Mutation harness: **68 mutations → 67 caught + 1 known** (gis-cell, an equivalent mutant; nothing else survives). The laptop's 2 "known" survivors (asphalt-clamp, flora-fade) are now caught.

**What improved**
- Draw calls at the start view, tier=low: **144 → 88–91** (studio gate 120). Two real changes:
  - round 54: the draw-call coalescer (adapters/14) now bakes small, static, plain-colour `lab-*` InstancedMesh props into its vertex-colour batches (−40 calls; screenshot unchanged);
  - round 90: vegetation far impostors are now one InstancedMesh for all species instead of one per species (−15 calls; medium tier 160 → 140–148, now inside host.js's medium budget of 150).
- Bug fixed: compare-mode auto-capture saved pairs only ~5° apart while turning (round 57).
- Release-gate fix: `backdrop-filter` removed from 47-power-centers (round 24).
- procgen department copy had missed the round-21 lamp fix; procgen is now in sync-copies (round 25).
- Tests that never ran, or always failed, now run in CI: test-night-fixes (2,412 checks; 8 had always failed on Linux), vegetation module test (10 cases). Stale tests fixed: pipeline frame-offset regex, haerez scorecard, chess footprint, compare click/toast.
- New guards: test-guards-r5 (22 checks), r6 (19, real three.min.js), r7 (10). New tool: `tools/drawcall-survey.js` (FCP/LCP, draw calls by group, `--max-calls`), plus a tier=medium step in `ci.sh browser`.
- Measured and OK: heap 22 → 32 MB after 3 mode cycles, levelling off (budget 65, no leak); car 4,316 tris (budget 6k); biggest lab prop 2,304 (budget 20k); FCP ≈ 120–180 ms; startMs ≈ 1.5–2.6 s (SwiftShader).

**What failed / honest notes**
- My first report for rounds 77–84 was wrong (7 mutations marked caught). I edited vegetation.js while that batch ran, so the sync check failed, not the mutation. The clean full run in round 97 found this; the rows are corrected and the 6 real survivors are now killed.
- One browser CI run ended in a bogus bash syntax error because I edited `ci.sh` while it ran; all steps had passed. Lesson noted above.
- Round 76 was folded into the 15-mutation batch (75–89), one mutation per round, same as 31–50.

**Next steps (for HQ / Ariel)**
1. **Triangles at tier=low drift 199k → 245–250k** within ~60 frames, as tiles switch buildings to detailed LOD (round 96). It's at the 250k cap, and host.js's own low budget is 150k. Decide on a hi-LOD tile budget for tier=low before the gate starts flaking.
2. tier=medium triangles are 325–364k vs host medium budget 250k (round 98); only calls are gated.
3. `texture_max_px: 1024` isn't enforced; 2048 asphalt (tier=high only) and the 2k earth textures exceed it (round 92). Exempt them in VERSION.json or downscale.
4. The version badge still shows `81a4853 · claude/world-upgrade-1412` from build metadata; restamp it when this branch is merged (not done here: no deploy).
5. Remaining per-adapter draw calls at the start view: world tiles ~25, maritime ~16, buildings kit ~8–12 (drawcall-survey shows them).
