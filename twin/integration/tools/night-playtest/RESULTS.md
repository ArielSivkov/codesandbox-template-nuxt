# Night Playtest Results (Stage A – Standard)

## Round 2026-12-02 02:46:32 — 6/15 (40%)
- URL: `http://127.0.0.1:8948/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 109.6MB → 141.8MB (1.29×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 30.44s | limit < 20s (startHeap=109.6MB) |  |
| walk_10s | PASS | 1.16m | from (-1509.0,244.2) to (-1509.4,245.3) ?at=164756,634161 |  |
| car_10s | FAIL | 0.02m / dark 100% | ?at=164752,634160 | shots/2026-12-02T02-44-16_car-fail.jpg |
| drone_30m | FAIL | peak=3.3m -> end=5.2m | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="30 מ׳ מעל הים (משוער)" ?at=164751,634158 | shots/2026-12-02T02-44-54_drone-fail.jpg |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | FAIL | dark=100% uniform=100% | ?at=164751,634158 | shots/2026-12-02T02-45-25_bigeye-fail.jpg |
| globe_back | FAIL | on=false -> back=globe | labels=[{"vis":true,"scale":0.1},{"vis":true,"scale":0.1}] | shots/2026-12-02T02-45-54_globe-fail.jpg |
| spaceship_5km | FAIL | alt=35m uniform=100% | brake S: 0->0 km/h (brakeOk=false) ?at=164751,634158 | shots/2026-12-02T02-46-04_spaceship-fail.jpg |
| spaceship_brake_f11 | FAIL | 0 -> 0 km/h | Finding 11 check: KeyS must slow spaceship | shots/2026-12-02T02-46-04_spaceship-fail.jpg |
| gate_jaffa | FAIL | ok=false ground=undefinedm | why=out-of-bounds ?at=164751,634158 | shots/2026-12-02T02-46-16_gate-jaffa-fail.jpg |
| chess | FAIL | newGame=true stoodUp=false | no-chess-button |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 109.6MB -> 141.8MB (1.29x) | limit < 1.5x |  |
## Round 2026-12-02 02:54:04 — 8/16 (50%)
- URL: `http://127.0.0.1:8948/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84.5MB → 89MB (1.05×) · Faults: 2 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 43.07s | limit < 20s (startHeap=84.5MB) |  |
| walk_10s | FAIL | 0.66m | from (-1509.0,244.2) to (-1509.2,244.8) ?at=164756,634161 | shots/2026-12-02T02-51-24_walk-fail.jpg |
| car_10s | FAIL | 1.99m / dark 11.7% | ?at=164749,634154 | shots/2026-12-02T02-51-55_car-fail.jpg |
| drone_30m | FAIL | peak=4.3m -> end=6.6m | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="30 מ׳ מעל הקרקע" ?at=164749,634153 | shots/2026-12-02T02-52-25_drone-fail.jpg |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.4% uniform=8.4% | ?at=164749,634153 | shots/2026-12-02T02-52-46_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=walk alt=30m uniform=8.2% | brake S: 0->16.8 km/h ?at=164749,634153 | shots/2026-12-02T02-53-25_spaceship-fail.jpg |
| spaceship_brake_f11 | FAIL | 0 -> 16.8 km/h | Finding 11 check: KeyS must slow spaceship | shots/2026-12-02T02-53-25_spaceship-fail.jpg |
| gate_jaffa | FAIL | ok=false ground=undefinedm | why=out-of-bounds ?at=164749,634153 | shots/2026-12-02T02-53-32_gate-jaffa-fail.jpg |
| chess | FAIL | newGame=true stoodUp=false | no-chess-button |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | FAIL | faults=2 | [{"id":"maritime","phase":"אתחול","msg":"Failed to fetch dynamically imported module: http://127.0.0.1:8948/world/mods/maritime/maritime.js","t":13231},{"id":"aviation","phase":"אתחול","msg":"אתחול: חריגת זמן 25 ש׳","t":39299}] |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84.5MB -> 89MB (1.05x) | limit < 1.5x |  |
## Round 2026-12-02 02:58:25 — 13/16 (81%)
- URL: `http://127.0.0.1:59732/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 96.6MB → 124.3MB (1.29×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 33.45s | limit < 20s (startHeap=96.6MB) |  |
| walk_10s | PASS | 4.55m | from (-1509.0,244.2) to (-1510.8,248.4) ?at=164754,634158 |  |
| car_10s | PASS | 2.18m / dark 11.8% | ?at=164750,634156 |  |
| drone_30m | FAIL | peak=3m -> end=5.1m | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="30 מ׳ מעל הקרקע" ?at=164749,634154 | shots/2026-12-02T02-57-11_drone-fail.jpg |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.5% uniform=9.3% | ?at=164749,634154 | shots/2026-12-02T02-57-28_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=21.7% | brake S: 10.8->10.8 km/h ?at=164750,634156 | shots/2026-12-02T02-57-57_spaceship-fail.jpg |
| spaceship_brake_f11 | FAIL | 10.8 -> 10.8 km/h | Finding 11 check: KeyS must slow spaceship | shots/2026-12-02T02-57-57_spaceship-fail.jpg |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164750,634156 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 96.6MB -> 124.3MB (1.29x) | limit < 1.5x |  |
## Round 2026-12-02 10:26:16 — 16/16 (100%)
- URL: `http://127.0.0.1:61354/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 121.4MB → 115.6MB (0.95×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 17.54s | limit < 20s (startHeap=121.4MB) |  |
| walk_10s | PASS | 7.7m | from (-1509.0,244.2) to (-1512.0,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 9.11m / dark 2.4% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=23.9% uniform=20.9% | ?at=164746,634146 | shots/2026-12-02T10-25-41_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1429.2->1353.6 km/h ?at=164548,633693 |  |
| spaceship_brake_f11 | PASS | 1429.2 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164533,633660 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 121.4MB -> 115.6MB (0.95x) | limit < 1.5x |  |
## Round 2026-12-02 12:34:26 — 15/16 (94%)
- URL: `http://127.0.0.1:60761/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 108.2MB → 123.5MB (1.14×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 29.66s | limit < 20s (startHeap=108.2MB) |  |
| walk_10s | PASS | 7.7m | from (-1509.0,244.2) to (-1512.0,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 9.11m / dark 2.4% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=30.5m -> end=18.4m (sim 4.9s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=2% uniform=9.7% | ?at=164746,634146 | shots/2026-12-02T12-33-52_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1418.4->1364.4 km/h ?at=164548,633693 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1364.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164548,633693 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 108.2MB -> 123.5MB (1.14x) | limit < 1.5x |  |
## Round 2026-12-02 13:47:48 — 16/16 (100%)
- URL: `http://127.0.0.1:57442/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 127.2MB → 123MB (0.97×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 13.7s | limit < 20s (startHeap=127.2MB) |  |
| walk_10s | PASS | 8.24m | from (-1509.0,244.2) to (-1512.3,251.8) ?at=164753,634154 |  |
| car_10s | PASS | 15.67m / dark 3.2% | ?at=164743,634140 |  |
| drone_30m | PASS | peak=32.6m -> end=20.5m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164743,634138 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.3% uniform=8.2% | ?at=164743,634138 | shots/2026-12-02T13-47-00_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1364.4 km/h ?at=164419,633398 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1364.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164379,633308 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 127.2MB -> 123MB (0.97x) | limit < 1.5x |  |
## Round 2026-12-02 14:34:51 — 14/16 (88%)
- URL: `http://127.0.0.1:51303/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 134MB → 176MB (1.31×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 35.97s | limit < 20s (startHeap=134MB) |  |
| walk_10s | PASS | 3.47m | from (-1509.0,244.2) to (-1510.4,247.4) ?at=164755,634159 |  |
| car_10s | FAIL | 1.99m / dark 11.9% | ?at=164750,634155 | shots/2026-12-02T14-33-15_car-fail.jpg |
| drone_30m | PASS | peak=32.1m -> end=19.9m (sim 5.1s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164749,634153 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.2% uniform=18.5% | ?at=164749,634153 | shots/2026-12-02T14-34-20_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=18.4% | brake S: 1407.6->1342.8 km/h ?at=164538,633670 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164538,633670 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 134MB -> 176MB (1.31x) | limit < 1.5x |  |
## Round 2026-12-02 14:59:43 — 14/16 (88%)
- URL: `http://127.0.0.1:56668/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 113.8MB → 145.9MB (1.28×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 34.38s | limit < 20s (startHeap=113.8MB) |  |
| walk_10s | PASS | 4.1m | from (-1509.0,244.2) to (-1510.6,248.0) ?at=164754,634158 |  |
| car_10s | FAIL | 1.38m / dark 13% | ?at=164750,634156 | shots/2026-12-02T14-58-06_car-fail.jpg |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164750,634153 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=8.8% | ?at=164749,634153 | shots/2026-12-02T14-59-16_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164566,633734 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164566,633734 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 113.8MB -> 145.9MB (1.28x) | limit < 1.5x |  |
## Round 2026-12-02 15:32:40 — 15/16 (94%)
- URL: `http://127.0.0.1:61816/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 117.8MB → 145.7MB (1.24×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 24.33s | limit < 20s (startHeap=117.8MB) |  |
| walk_10s | PASS | 8.87m | from (-1509.0,244.2) to (-1512.5,252.3) ?at=164752,634154 |  |
| car_10s | PASS | 9.11m / dark 13.7% | ?at=164746,634147 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=8.5% | ?at=164746,634145 | shots/2026-12-02T15-32-07_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1342.8 km/h ?at=164519,633626 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164504,633594 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 117.8MB -> 145.7MB (1.24x) | limit < 1.5x |  |
## Round 2026-12-02 16:21:57 — 15/16 (94%)
- URL: `http://127.0.0.1:65168/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 85.1MB → 140.8MB (1.65×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 15.87s | limit < 20s (startHeap=85.1MB) |  |
| walk_10s | PASS | 8.96m | from (-1509.0,244.2) to (-1512.6,252.4) ?at=164752,634154 |  |
| car_10s | PASS | 9.12m / dark 2.4% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.7% uniform=9.4% | ?at=164746,634147 | shots/2026-12-02T16-21-06_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.7% | brake S: 1418.4->1353.6 km/h ?at=164307,633143 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164295,633115 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | FAIL | 85.1MB -> 140.8MB (1.65x) | limit < 1.5x |  |
## Round 2026-12-02 16:52:08 — 14/16 (88%)
- URL: `http://127.0.0.1:51960/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 92.6MB → 98.1MB (1.06×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 27.07s | limit < 20s (startHeap=92.6MB) |  |
| walk_10s | PASS | 4.1m | from (-1509.0,244.2) to (-1510.6,248.0) ?at=164754,634158 |  |
| car_10s | PASS | 4.54m / dark 0% | ?at=164749,634153 |  |
| drone_30m | PASS | peak=32.3m -> end=20.2m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634151 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.6% uniform=8.9% | ?at=164748,634151 | shots/2026-12-02T16-50-50_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=18.3% | brake S: 1407.6->1353.6 km/h ?at=164334,633204 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164297,633120 |  |
| chess | FAIL | newGame=true moved=false stoodUp=false | sit-timeout |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 92.6MB -> 98.1MB (1.06x) | limit < 1.5x |  |
## Round 2026-12-02 17:06:44 — 16/16 (100%)
- URL: `http://127.0.0.1:62505/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 85.6MB → 105.1MB (1.23×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 12.83s | limit < 20s (startHeap=85.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 11.93m | from (-1509.0,244.2) to (-1513.7,255.1) ?at=164751,634151 |  |
| car_10s | PASS | 15.47m / dark 6.3% | ?at=164743,634140 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164743,634138 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.7% uniform=8.7% | ?at=164742,634138 | shots/2026-12-02T17-05-45_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164353,633249 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164316,633162 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 85.6MB -> 105.1MB (1.23x) | limit < 1.5x |  |
## Round 2026-12-02 17:10:51 — 15/16 (94%)
- URL: `http://127.0.0.1:62260/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84.7MB → 108.2MB (1.28×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 27.23s | limit < 20s (startHeap=84.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.54m | from (-1509.0,244.2) to (-1511.2,249.3) ?at=164754,634157 |  |
| car_10s | PASS | 8.02m / dark 4.7% | ?at=164747,634148 |  |
| drone_30m | PASS | peak=32.6m -> end=20.5m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=23.1% uniform=20.6% | ?at=164746,634146 | shots/2026-12-02T17-10-15_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164548,633693 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164548,633693 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84.7MB -> 108.2MB (1.28x) | limit < 1.5x |  |
## Round 2026-12-02 18:39:41 — 16/16 (100%)
- URL: `http://127.0.0.1:52321/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.3MB → 103MB (1.25×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 13.76s | limit < 20s (startHeap=82.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.78m | from (-1509.0,244.2) to (-1512.5,252.3) ?at=164753,634154 |  |
| car_10s | PASS | 11.49m / dark 15% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634143 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.2% uniform=8.5% | ?at=164745,634143 | shots/2026-12-02T18-39-13_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.7% | brake S: 1418.4->1321.2 km/h ?at=164490,633560 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1321.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164478,633534 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.3MB -> 103MB (1.25x) | limit < 1.5x |  |
## Round 2026-12-02 19:14:45 — 14/16 (88%)
- URL: `http://127.0.0.1:56553/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.1MB → 99.7MB (1.23×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 39.26s | limit < 20s (startHeap=81.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.61m | from (-1509.0,244.2) to (-1512.0,251.2) ?at=164753,634155 |  |
| car_10s | PASS | 4.27m / dark 13.7% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.3m -> end=20.1m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.7% uniform=8.9% | ?at=164747,634149 | shots/2026-12-02T19-13-45_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=19% | brake S: 1407.6->1321.2 km/h ?at=164478,633534 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1321.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164478,633534 |  |
| chess | FAIL | newGame=true moved=false stoodUp=false | sit-timeout |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.1MB -> 99.7MB (1.23x) | limit < 1.5x |  |
## Round 2026-12-02 19:19:34 — 15/16 (94%)
- URL: `http://127.0.0.1:51396/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.2MB → 95.9MB (1.18×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 29.88s | limit < 20s (startHeap=81.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 3.52m / dark 11.8% | ?at=164750,634156 |  |
| drone_30m | PASS | peak=32.2m -> end=20.1m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164750,634154 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.7% uniform=8.2% | ?at=164750,634154 | shots/2026-12-02T19-18-20_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=16% | brake S: 1418.4->1353.6 km/h ?at=164251,633014 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164205,632909 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.2MB -> 95.9MB (1.18x) | limit < 1.5x |  |
## Round 2026-12-02 20:19:19 — 15/16 (94%)
- URL: `http://127.0.0.1:49995/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.2MB → 98MB (1.21×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 30.97s | limit < 20s (startHeap=81.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.72m | from (-1509.0,244.2) to (-1511.3,249.4) ?at=164754,634157 |  |
| car_10s | PASS | 3.99m / dark 15.7% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.1m -> end=19.9m (sim 5.1s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.7% uniform=8.6% | ?at=164748,634149 | shots/2026-12-02T20-18-19_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=15.9% | brake S: 1418.4->1342.8 km/h ?at=164333,633202 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164191,632878 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.2MB -> 98MB (1.21x) | limit < 1.5x |  |
## Round 2026-12-02 20:47:13 — 16/16 (100%)
- URL: `http://127.0.0.1:62007/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.4MB → 105.2MB (1.29×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 13.53s | limit < 20s (startHeap=81.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.32m | from (-1509.0,244.2) to (-1512.7,252.7) ?at=164752,634153 |  |
| car_10s | PASS | 12.76m / dark 14.4% | ?at=164745,634144 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634142 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=8.7% | ?at=164744,634142 | shots/2026-12-02T20-46-44_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.7% | brake S: 1407.6->1323.9 km/h ?at=164521,633631 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1323.9 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164521,633631 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.4MB -> 105.2MB (1.29x) | limit < 1.5x |  |
## Round 2026-12-02 21:19:24 — 15/16 (94%)
- URL: `http://127.0.0.1:64853/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 79.7MB → 103.5MB (1.3×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 27.41s | limit < 20s (startHeap=79.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.7m | from (-1509.0,244.2) to (-1512.0,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 3.72m / dark 11.2% | ?at=164749,634155 |  |
| drone_30m | PASS | peak=32.4m -> end=20.2m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164749,634153 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=8.8% | ?at=164749,634153 | shots/2026-12-02T21-18-35_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=18.6% | brake S: 1407.6->1342.8 km/h ?at=164412,633383 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164373,633293 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 79.7MB -> 103.5MB (1.3x) | limit < 1.5x |  |
## Round 2026-12-02 21:22:49 — 15/16 (94%)
- URL: `http://127.0.0.1:51369/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.7MB → 101.8MB (1.25×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 27.23s | limit < 20s (startHeap=81.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 12.76m / dark 14.4% | ?at=164745,634144 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634142 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.5% uniform=7.6% | ?at=164744,634142 | shots/2026-12-02T21-22-17_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1332 km/h ?at=164475,633527 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164448,633464 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.7MB -> 101.8MB (1.25x) | limit < 1.5x |  |
## Round 2026-12-02 21:25:51 — 16/16 (100%)
- URL: `http://127.0.0.1:52287/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.2MB → 104.4MB (1.27×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 11.36s | limit < 20s (startHeap=82.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.95m | from (-1509.0,244.2) to (-1513.0,253.3) ?at=164752,634153 |  |
| car_10s | PASS | 11.49m / dark 14.9% | ?at=164746,634146 |  |
| drone_30m | PASS | peak=32.5m -> end=20.3m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.4° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.4% uniform=7.8% | ?at=164745,634144 | shots/2026-12-02T21-25-18_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.7% | brake S: 1407.6->1321.2 km/h ?at=164518,633625 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1321.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164510,633607 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.2MB -> 104.4MB (1.27x) | limit < 1.5x |  |
## Round 2026-12-02 22:37:52 — 15/16 (94%)
- URL: `http://127.0.0.1:53983/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.1MB → 100.2MB (1.24×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 34.86s | limit < 20s (startHeap=81.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 10.4m | from (-1509.0,244.2) to (-1513.1,253.7) ?at=164752,634152 |  |
| car_10s | PASS | 9.12m / dark 2.5% | ?at=164746,634147 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.8% uniform=8.9% | ?at=164746,634145 | shots/2026-12-02T22-36-56_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1375.2 km/h ?at=164436,633436 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1375.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164396,633345 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.1MB -> 100.2MB (1.24x) | limit < 1.5x |  |
## Round 2026-12-02 23:12:28 — 16/16 (100%)
- URL: `http://127.0.0.1:58512/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 80.9MB → 100.7MB (1.24×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 11.01s | limit < 20s (startHeap=80.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.78m | from (-1509.0,244.2) to (-1512.5,252.3) ?at=164753,634154 |  |
| car_10s | PASS | 13.96m / dark 12.3% | ?at=164744,634143 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634140 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.3% uniform=10% | ?at=164744,634141 | shots/2026-12-02T23-11-43_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1353.6 km/h ?at=164531,633655 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164517,633622 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 80.9MB -> 100.7MB (1.24x) | limit < 1.5x |  |
## Round 2026-12-03 00:24:52 — 14/16 (88%)
- URL: `http://127.0.0.1:57448/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 78MB → 96.7MB (1.24×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 29.3s | limit < 20s (startHeap=78MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.16m | from (-1509.0,244.2) to (-1511.8,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 4.08m / dark 11.5% | ?at=164750,634155 |  |
| drone_30m | PASS | peak=32.2m -> end=20m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164749,634153 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.2% uniform=18.6% | ?at=164749,634153 | shots/2026-12-03T00-23-29_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=18.4% | brake S: 1418.4->1342.8 km/h ?at=164380,633309 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164354,633250 |  |
| chess | FAIL | newGame=true moved=false stoodUp=false | sit-timeout |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 78MB -> 96.7MB (1.24x) | limit < 1.5x |  |
## Round 2026-12-03 01:05:41 — 16/16 (100%)
- URL: `http://127.0.0.1:63436/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.2MB → 103MB (1.25×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 14.76s | limit < 20s (startHeap=82.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.77m | from (-1509.0,244.2) to (-1512.9,253.2) ?at=164752,634153 |  |
| car_10s | PASS | 13.96m / dark 12.2% | ?at=164744,634143 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634141 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=24.9% uniform=22.2% | ?at=164744,634141 | shots/2026-12-03T01-05-12_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.7% | brake S: 1407.6->1321.2 km/h ?at=164503,633590 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1321.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164503,633590 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.2MB -> 103MB (1.25x) | limit < 1.5x |  |
## Round 2026-12-03 02:15:59 — 15/16 (94%)
- URL: `http://127.0.0.1:56107/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.7MB → 104.4MB (1.26×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 30.81s | limit < 20s (startHeap=82.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 4.96m / dark 14.6% | ?at=164746,634147 |  |
| drone_30m | PASS | peak=30.2m -> end=17.9m (sim 4.9s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=15.2% | ?at=164746,634146 | shots/2026-12-03T02-15-10_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=15.6% | brake S: 1418.4->1321.2 km/h ?at=164449,633468 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1321.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164422,633406 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.7MB -> 104.4MB (1.26x) | limit < 1.5x |  |
## Round 2026-12-03 02:19:57 — 15/16 (94%)
- URL: `http://127.0.0.1:58359/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 85.1MB → 105.3MB (1.24×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 21.02s | limit < 20s (startHeap=85.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.25m | from (-1509.0,244.2) to (-1511.9,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 5.37m / dark 13.5% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=29.6m -> end=17.3m (sim 4.7s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=9.9% | ?at=164748,634149 | shots/2026-12-03T02-19-05_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=21.6% | brake S: 1418.4->1354.5 km/h ?at=164536,633666 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1354.5 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164536,633666 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 85.1MB -> 105.3MB (1.24x) | limit < 1.5x |  |
## Round 2026-12-03 02:38:40 — 16/16 (100%)
- URL: `http://127.0.0.1:50265/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.1MB → 102.3MB (1.25×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.18s | limit < 20s (startHeap=82.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.23m | from (-1509.0,244.2) to (-1512.7,252.7) ?at=164752,634153 |  |
| car_10s | PASS | 13.96m / dark 11.9% | ?at=164744,634143 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634141 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.6% uniform=9.5% | ?at=164744,634141 | shots/2026-12-03T02-38-08_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1332 km/h ?at=164475,633526 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164468,633510 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.1MB -> 102.3MB (1.25x) | limit < 1.5x |  |
## Round 2026-12-03 04:33:12 — 15/16 (94%)
- URL: `http://127.0.0.1:58815/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 80.9MB → 112.2MB (1.39×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | FAIL | 27s | limit < 20s (startHeap=80.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.8m | from (-1509.0,244.2) to (-1511.7,250.4) ?at=164753,634156 |  |
| car_10s | PASS | 6.17m / dark 12.8% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=7.8% | ?at=164747,634149 | shots/2026-12-03T04-31-40_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=14.5% | brake S: 1396.8->1256.4 km/h ?at=164371,633289 |  |
| spaceship_brake_f11 | PASS | 1396.8 -> 1256.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164305,633139 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 80.9MB -> 112.2MB (1.39x) | limit < 1.5x |  |
## Round 2026-12-03 05:19:17 — 16/16 (100%)
- URL: `http://127.0.0.1:53037/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 87.2MB → 104.9MB (1.2×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.55s | limit < 20s (startHeap=87.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.35m | from (-1509.0,244.2) to (-1511.5,250.0) ?at=164753,634156 |  |
| car_10s | PASS | 8.2m / dark 11.3% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.2% uniform=8.8% | ?at=164747,634148 | shots/2026-12-03T05-18-50_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164549,633695 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164534,633662 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 87.2MB -> 104.9MB (1.2x) | limit < 1.5x |  |
## Round 2026-12-03 05:55:33 — 16/16 (100%)
- URL: `http://127.0.0.1:53788/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77MB → 104MB (1.35×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.64s | limit < 20s (startHeap=77MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.32m | from (-1509.0,244.2) to (-1512.7,252.7) ?at=164752,634153 |  |
| car_10s | PASS | 9.11m / dark 2.4% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.5m -> end=20.3m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.7% uniform=7.4% | ?at=164746,634147 | shots/2026-12-03T05-55-02_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1407.6->1342.8 km/h ?at=164519,633628 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164491,633563 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77MB -> 104MB (1.35x) | limit < 1.5x |  |
## Round 2026-12-03 06:15:48 — 16/16 (100%)
- URL: `http://127.0.0.1:52301/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 75.3MB → 104MB (1.38×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.26s | limit < 20s (startHeap=75.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.89m | from (-1509.0,244.2) to (-1511.7,250.5) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.4% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=8.3% | ?at=164747,634149 | shots/2026-12-03T06-15-19_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164549,633696 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164549,633696 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 75.3MB -> 104MB (1.38x) | limit < 1.5x |  |
## Round 2026-12-03 06:38:01 — 16/16 (100%)
- URL: `http://127.0.0.1:54988/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.4MB → 99.8MB (1.21×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.18s | limit < 20s (startHeap=82.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.16m | from (-1509.0,244.2) to (-1511.8,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.4% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.7% uniform=8.3% | ?at=164747,634149 | shots/2026-12-03T06-37-29_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164520,633630 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164506,633598 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.4MB -> 99.8MB (1.21x) | limit < 1.5x |  |
## Round 2026-12-03 06:55:33 — 16/16 (100%)
- URL: `http://127.0.0.1:60028/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77.5MB → 106.7MB (1.38×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 10.81s | limit < 20s (startHeap=77.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.42m | from (-1509.0,244.2) to (-1512.3,251.9) ?at=164753,634154 |  |
| car_10s | PASS | 13.16m / dark 13% | ?at=164744,634143 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634141 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.5% uniform=9.3% | ?at=164744,634141 | shots/2026-12-03T06-55-03_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164531,633655 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164517,633622 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77.5MB -> 106.7MB (1.38x) | limit < 1.5x |  |
## Round 2026-12-03 07:15:54 — 16/16 (100%)
- URL: `http://127.0.0.1:59590/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 80.9MB → 102.9MB (1.27×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.93s | limit < 20s (startHeap=80.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.09m | from (-1509.0,244.2) to (-1511.0,248.9) ?at=164754,634157 |  |
| car_10s | PASS | 8.2m / dark 11.5% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=9% | ?at=164746,634146 | shots/2026-12-03T07-15-25_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164533,633660 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164523,633635 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 80.9MB -> 102.9MB (1.27x) | limit < 1.5x |  |
## Round 2026-12-03 07:47:33 — 16/16 (100%)
- URL: `http://127.0.0.1:53732/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 70.4MB → 101.6MB (1.44×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.82s | limit < 20s (startHeap=70.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.18m | from (-1509.0,244.2) to (-1511.0,249.0) ?at=164754,634157 |  |
| car_10s | PASS | 8.2m / dark 11.6% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.2m -> end=20.1m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=22% uniform=19.4% | ?at=164746,634146 | shots/2026-12-03T07-46-56_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164511,633608 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164483,633544 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 70.4MB -> 101.6MB (1.44x) | limit < 1.5x |  |
## Round 2026-12-03 08:21:20 — 16/16 (100%)
- URL: `http://127.0.0.1:61420/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 88.2MB → 102.5MB (1.16×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.81s | limit < 20s (startHeap=88.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.09m | from (-1509.0,244.2) to (-1511.0,248.9) ?at=164754,634157 |  |
| car_10s | PASS | 7.15m / dark 13% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.1m -> end=19.9m (sim 5.1s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.1% uniform=18.1% | ?at=164747,634148 | shots/2026-12-03T08-20-51_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164549,633695 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164549,633695 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 88.2MB -> 102.5MB (1.16x) | limit < 1.5x |  |
## Round 2026-12-03 08:46:38 — 16/16 (100%)
- URL: `http://127.0.0.1:60347/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 85.6MB → 104.3MB (1.22×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.85s | limit < 20s (startHeap=85.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 6.17m / dark 14.6% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.6% uniform=7.7% | ?at=164748,634149 | shots/2026-12-03T08-46-06_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164542,633680 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164542,633680 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 85.6MB -> 104.3MB (1.22x) | limit < 1.5x |  |
## Round 2026-12-03 09:20:02 — 16/16 (100%)
- URL: `http://127.0.0.1:55160/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.5MB → 106.4MB (1.31×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.48s | limit < 20s (startHeap=81.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.63m | from (-1509.0,244.2) to (-1511.2,249.4) ?at=164754,634157 |  |
| car_10s | PASS | 8.2m / dark 11.6% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.3m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.6% uniform=7.5% | ?at=164746,634146 | shots/2026-12-03T09-19-30_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164519,633627 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164491,633563 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.5MB -> 106.4MB (1.31x) | limit < 1.5x |  |
## Round 2026-12-03 09:54:24 — 16/16 (100%)
- URL: `http://127.0.0.1:55282/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.7MB → 104MB (1.26×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.99s | limit < 20s (startHeap=82.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.24m | from (-1509.0,244.2) to (-1512.3,251.8) ?at=164753,634154 |  |
| car_10s | PASS | 10.27m / dark 13.2% | ?at=164746,634146 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=9% | ?at=164746,634144 | shots/2026-12-03T09-53-52_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164533,633658 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164504,633593 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.7MB -> 104MB (1.26x) | limit < 1.5x |  |
## Round 2026-12-03 10:17:31 — 16/16 (100%)
- URL: `http://127.0.0.1:61617/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 76.9MB → 104MB (1.35×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.86s | limit < 20s (startHeap=76.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.16m | from (-1509.0,244.2) to (-1511.8,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.3% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.3m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.1% uniform=18.1% | ?at=164747,634147 | shots/2026-12-03T10-17-01_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1332 km/h ?at=164506,633597 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164506,633597 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 76.9MB -> 104MB (1.35x) | limit < 1.5x |  |
## Round 2026-12-03 10:53:23 — 16/16 (100%)
- URL: `http://127.0.0.1:54403/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 73.4MB → 102.7MB (1.4×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.94s | limit < 20s (startHeap=73.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.81m | from (-1509.0,244.2) to (-1511.3,249.5) ?at=164754,634156 |  |
| car_10s | PASS | 6.02m / dark 14.8% | ?at=164748,634152 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634150 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.6% uniform=9.1% | ?at=164748,634150 | shots/2026-12-03T10-52-41_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1418.4->1342.8 km/h ?at=164411,633380 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164385,633320 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 73.4MB -> 102.7MB (1.4x) | limit < 1.5x |  |
## Round 2026-12-03 11:25:56 — 16/16 (100%)
- URL: `http://127.0.0.1:64435/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 88.5MB → 106.7MB (1.21×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.56s | limit < 20s (startHeap=88.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 4.46m | from (-1509.0,244.2) to (-1510.8,248.3) ?at=164754,634158 |  |
| car_10s | PASS | 7.15m / dark 13.4% | ?at=164747,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=9% | ?at=164746,634146 | shots/2026-12-03T11-25-22_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164534,633660 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164496,633574 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 88.5MB -> 106.7MB (1.21x) | limit < 1.5x |  |
## Round 2026-12-03 11:51:01 — 16/16 (100%)
- URL: `http://127.0.0.1:58134/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 86.9MB → 105.8MB (1.22×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8s | limit < 20s (startHeap=86.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.8m | from (-1509.0,244.2) to (-1511.7,250.4) ?at=164753,634156 |  |
| car_10s | PASS | 7.15m / dark 13.4% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=9.6% | ?at=164747,634148 | shots/2026-12-03T11-50-29_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164549,633695 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164549,633695 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 86.9MB -> 105.8MB (1.22x) | limit < 1.5x |  |
## Round 2026-12-03 12:20:08 — 16/16 (100%)
- URL: `http://127.0.0.1:64289/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.2MB → 104MB (1.46×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.07s | limit < 20s (startHeap=71.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.26m | from (-1509.0,244.2) to (-1511.5,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 5.4m / dark 13.7% | ?at=164748,634152 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634150 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=8.6% | ?at=164748,634150 | shots/2026-12-03T12-19-38_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164550,633697 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164535,633664 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.2MB -> 104MB (1.46x) | limit < 1.5x |  |
## Round 2026-12-03 12:51:28 — 15/16 (94%)
- URL: `http://127.0.0.1:58303/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 70.9MB → 106.9MB (1.51×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.83s | limit < 20s (startHeap=70.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.72m | from (-1509.0,244.2) to (-1511.3,249.4) ?at=164754,634157 |  |
| car_10s | PASS | 7.15m / dark 13.3% | ?at=164747,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.8% uniform=19.3% | ?at=164746,634146 | shots/2026-12-03T12-50-57_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1364.4 km/h ?at=164562,633726 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1364.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164562,633726 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | FAIL | 70.9MB -> 106.9MB (1.51x) | limit < 1.5x |  |
## Round 2026-12-03 12:54:19 — 16/16 (100%)
- URL: `http://127.0.0.1:55950/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.4MB → 105.2MB (1.47×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.99s | limit < 20s (startHeap=71.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.09m | from (-1509.0,244.2) to (-1511.0,248.9) ?at=164754,634157 |  |
| car_10s | PASS | 7.32m / dark 12.9% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=7.6% | ?at=164747,634147 | shots/2026-12-03T12-53-44_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164520,633628 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164510,633607 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.4MB -> 105.2MB (1.47x) | limit < 1.5x |  |
## Round 2026-12-03 14:25:53 — 16/16 (100%)
- URL: `http://127.0.0.1:50802/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.9MB → 106.5MB (1.3×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.12s | limit < 20s (startHeap=81.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.09m | from (-1509.0,244.2) to (-1511.0,248.9) ?at=164754,634157 |  |
| car_10s | PASS | 8.2m / dark 11.6% | ?at=164746,634147 |  |
| drone_30m | PASS | peak=32.4m -> end=20.2m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=9.2% | ?at=164746,634145 | shots/2026-12-03T14-25-21_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164519,633626 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164519,633626 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.9MB -> 106.5MB (1.3x) | limit < 1.5x |  |
## Round 2026-12-03 14:50:56 — 16/16 (100%)
- URL: `http://127.0.0.1:54065/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.3MB → 105.5MB (1.48×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.05s | limit < 20s (startHeap=71.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.63m | from (-1509.0,244.2) to (-1511.2,249.4) ?at=164754,634157 |  |
| car_10s | PASS | 7.15m / dark 13.5% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=20.6% uniform=17.7% | ?at=164747,634149 | shots/2026-12-03T14-50-26_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164549,633696 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164535,633663 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.3MB -> 105.5MB (1.48x) | limit < 1.5x |  |
## Round 2026-12-03 16:43:40 — 16/16 (100%)
- URL: `http://127.0.0.1:50271/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84.4MB → 118MB (1.4×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.9s | limit < 20s (startHeap=84.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.33m | from (-1509.0,244.2) to (-1512.3,251.8) ?at=164753,634154 |  |
| car_10s | PASS | 10.47m / dark 14.1% | ?at=164746,634146 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=2% uniform=9.1% | ?at=164745,634144 | shots/2026-12-03T16-43-09_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1364.4 km/h ?at=164547,633691 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1364.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164547,633691 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84.4MB -> 118MB (1.4x) | limit < 1.5x |  |
## Round 2026-12-03 17:31:07 — 16/16 (100%)
- URL: `http://127.0.0.1:54492/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 83.1MB → 104.3MB (1.26×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.69s | limit < 20s (startHeap=83.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 4.55m | from (-1509.0,244.2) to (-1510.8,248.4) ?at=164754,634158 |  |
| car_10s | PASS | 8.2m / dark 11.4% | ?at=164746,634147 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=8.8% | ?at=164746,634145 | shots/2026-12-03T17-30-35_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164533,633659 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164510,633607 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 83.1MB -> 104.3MB (1.26x) | limit < 1.5x |  |
## Round 2026-12-03 18:37:39 — 16/16 (100%)
- URL: `http://127.0.0.1:64387/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 87.2MB → 105.8MB (1.21×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.34s | limit < 20s (startHeap=87.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.25m | from (-1509.0,244.2) to (-1511.9,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 8.2m / dark 11.5% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.1% uniform=18.3% | ?at=164747,634148 | shots/2026-12-03T18-37-11_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164520,633629 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164506,633597 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 87.2MB -> 105.8MB (1.21x) | limit < 1.5x |  |
## Round 2026-12-03 19:24:31 — 16/16 (100%)
- URL: `http://127.0.0.1:52773/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72MB → 107.5MB (1.49×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 10.98s | limit < 20s (startHeap=72MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.09m | from (-1509.0,244.2) to (-1511.0,248.9) ?at=164754,634157 |  |
| car_10s | PASS | 6.17m / dark 14.8% | ?at=164748,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=8.4% | ?at=164747,634148 | shots/2026-12-03T19-24-00_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1418.4->1353.6 km/h ?at=164549,633695 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164535,633662 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72MB -> 107.5MB (1.49x) | limit < 1.5x |  |
## Round 2026-12-03 19:49:20 — 16/16 (100%)
- URL: `http://127.0.0.1:59566/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84.6MB → 111.3MB (1.32×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.24s | limit < 20s (startHeap=84.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.62m | from (-1509.0,244.2) to (-1511.6,250.3) ?at=164753,634156 |  |
| car_10s | PASS | 6.17m / dark 14.9% | ?at=164748,634152 |  |
| drone_30m | PASS | peak=32.1m -> end=20m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634150 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=8.3% | ?at=164748,634150 | shots/2026-12-03T19-48-51_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164535,633664 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164535,633664 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84.6MB -> 111.3MB (1.32x) | limit < 1.5x |  |
## Round 2026-12-03 20:22:00 — 16/16 (100%)
- URL: `http://127.0.0.1:58956/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84MB → 105.6MB (1.26×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.84s | limit < 20s (startHeap=84MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.79m | from (-1509.0,244.2) to (-1512.1,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.3% | ?at=164747,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.6% uniform=18.8% | ?at=164746,634146 | shots/2026-12-03T20-21-27_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1407.6->1342.8 km/h ?at=164534,633660 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164519,633628 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84MB -> 105.6MB (1.26x) | limit < 1.5x |  |
## Round 2026-12-03 20:55:38 — 16/16 (100%)
- URL: `http://127.0.0.1:57607/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84.5MB → 103.2MB (1.22×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.43s | limit < 20s (startHeap=84.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.41m | from (-1509.0,244.2) to (-1512.7,252.8) ?at=164752,634153 |  |
| car_10s | PASS | 9.11m / dark 2.3% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.3m -> end=20.2m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0.4% uniform=7.8% | ?at=164746,634146 | shots/2026-12-03T20-55-05_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1332 km/h ?at=164491,633563 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164463,633499 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84.5MB -> 103.2MB (1.22x) | limit < 1.5x |  |
## Round 2026-12-03 21:21:59 — 16/16 (100%)
- URL: `http://127.0.0.1:60469/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 89.3MB → 109.3MB (1.22×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.62s | limit < 20s (startHeap=89.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.71m | from (-1509.0,244.2) to (-1511.7,250.4) ?at=164753,634156 |  |
| car_10s | PASS | 6.01m / dark 13.8% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.3m -> end=20.1m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=8.3% | ?at=164747,634147 | shots/2026-12-03T21-21-30_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1342.8 km/h ?at=164548,633694 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164548,633694 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 89.3MB -> 109.3MB (1.22x) | limit < 1.5x |  |
## Round 2026-12-03 22:01:05 — 16/16 (100%)
- URL: `http://127.0.0.1:59400/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.9MB → 103.6MB (1.26×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.69s | limit < 20s (startHeap=81.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.79m | from (-1509.0,244.2) to (-1512.1,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 7.49m / dark 12.6% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.6m -> end=20.5m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.3° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=8.6% | ?at=164746,634146 | shots/2026-12-03T22-00-34_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1342.8 km/h ?at=164533,633660 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164533,633660 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.9MB -> 103.6MB (1.26x) | limit < 1.5x |  |
## Round 2026-12-03 22:33:58 — 16/16 (100%)
- URL: `http://127.0.0.1:52281/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 83MB → 102.2MB (1.23×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.38s | limit < 20s (startHeap=83MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.7m | from (-1509.0,244.2) to (-1512.0,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.3% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=9.4% | ?at=164747,634148 | shots/2026-12-03T22-33-19_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1342.8 km/h ?at=164534,633662 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164527,633646 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 83MB -> 102.2MB (1.23x) | limit < 1.5x |  |
## Round 2026-12-04 00:35:16 — 16/16 (100%)
- URL: `http://127.0.0.1:65024/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 73.7MB → 100.9MB (1.37×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.28s | limit < 20s (startHeap=73.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.72m | from (-1509.0,244.2) to (-1511.3,249.4) ?at=164754,634157 |  |
| car_10s | PASS | 7.15m / dark 13.5% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=8% | ?at=164747,634148 | shots/2026-12-04T00-34-47_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1418.4->1332 km/h ?at=164520,633629 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164506,633597 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 73.7MB -> 100.9MB (1.37x) | limit < 1.5x |  |
## Round 2026-12-04 01:00:52 — 16/16 (100%)
- URL: `http://127.0.0.1:50267/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.2MB → 101.7MB (1.25×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.82s | limit < 20s (startHeap=81.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.35m | from (-1509.0,244.2) to (-1511.5,250.0) ?at=164753,634156 |  |
| car_10s | PASS | 8.2m / dark 11.4% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=9.9% | ?at=164747,634147 | shots/2026-12-04T01-00-22_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164548,633694 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164536,633666 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.2MB -> 101.7MB (1.25x) | limit < 1.5x |  |
## Round 2026-12-04 02:09:30 — 16/16 (100%)
- URL: `http://127.0.0.1:58318/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 69.8MB → 102.4MB (1.47×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.26s | limit < 20s (startHeap=69.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.7m | from (-1509.0,244.2) to (-1512.0,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 6.98m / dark 12.9% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.2m -> end=20m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.2% uniform=18.5% | ?at=164746,634146 | shots/2026-12-04T02-08-58_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.8% | brake S: 1418.4->1332 km/h ?at=164519,633628 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164519,633628 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 69.8MB -> 102.4MB (1.47x) | limit < 1.5x |  |
## Round 2026-12-04 03:01:08 — 16/16 (100%)
- URL: `http://127.0.0.1:62810/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 81.7MB → 104.1MB (1.27×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.15s | limit < 20s (startHeap=81.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.62m | from (-1509.0,244.2) to (-1511.6,250.3) ?at=164753,634156 |  |
| car_10s | PASS | 7.15m / dark 12.9% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2% uniform=8.8% | ?at=164747,634148 | shots/2026-12-04T03-00-37_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1418.4->1342.8 km/h ?at=164520,633629 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164507,633600 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 81.7MB -> 104.1MB (1.27x) | limit < 1.5x |  |
## Round 2026-12-04 04:04:17 — 16/16 (100%)
- URL: `http://127.0.0.1:51115/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77.4MB → 99.5MB (1.29×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.48s | limit < 20s (startHeap=77.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.62m | from (-1509.0,244.2) to (-1511.6,250.3) ?at=164753,634156 |  |
| car_10s | PASS | 8.2m / dark 11.5% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.8% uniform=9.7% | ?at=164747,634147 | shots/2026-12-04T04-03-45_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1407.6->1342.8 km/h ?at=164520,633628 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164505,633596 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77.4MB -> 99.5MB (1.29x) | limit < 1.5x |  |
## Round 2026-12-04 06:16:07 — 16/16 (100%)
- URL: `http://127.0.0.1:64764/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.6MB → 106.7MB (1.49×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.07s | limit < 20s (startHeap=71.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 6.33m / dark 13% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2% uniform=8.9% | ?at=164747,634147 | shots/2026-12-04T06-15-35_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164563,633728 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164563,633728 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.6MB -> 106.7MB (1.49x) | limit < 1.5x |  |
## Round 2026-12-04 06:54:32 — 16/16 (100%)
- URL: `http://127.0.0.1:50764/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 78.9MB → 103.3MB (1.31×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.95s | limit < 20s (startHeap=78.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 7.15m / dark 13.3% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=9.2% | ?at=164747,634148 | shots/2026-12-04T06-54-00_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1337.4 km/h ?at=164513,633613 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1337.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164513,633613 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 78.9MB -> 103.3MB (1.31x) | limit < 1.5x |  |
## Round 2026-12-04 07:25:46 — 16/16 (100%)
- URL: `http://127.0.0.1:58439/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 80MB → 100.1MB (1.25×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.78s | limit < 20s (startHeap=80MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.25m | from (-1509.0,244.2) to (-1511.9,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.5% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.1% uniform=18.1% | ?at=164747,634148 | shots/2026-12-04T07-25-15_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1353.6 km/h ?at=164534,633662 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164520,633629 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 80MB -> 100.1MB (1.25x) | limit < 1.5x |  |
## Round 2026-12-04 07:51:49 — 16/16 (100%)
- URL: `http://127.0.0.1:50865/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 83.6MB → 109.2MB (1.31×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.42s | limit < 20s (startHeap=83.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.79m | from (-1509.0,244.2) to (-1512.1,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 7.32m / dark 11.2% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.3m -> end=20.2m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=9.5% | ?at=164746,634146 | shots/2026-12-04T07-51-22_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1418.4->1342.8 km/h ?at=164548,633693 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164548,633693 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 83.6MB -> 109.2MB (1.31x) | limit < 1.5x |  |
## Round 2026-12-04 08:06:27 — 16/16 (100%)
- URL: `http://127.0.0.1:57624/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 75.1MB → 102MB (1.36×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.97s | limit < 20s (startHeap=75.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.9m | from (-1509.0,244.2) to (-1511.3,249.6) ?at=164754,634156 |  |
| car_10s | PASS | 6.17m / dark 14.6% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.8% uniform=8.2% | ?at=164748,634149 | shots/2026-12-04T08-05-55_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1418.4->1342.8 km/h ?at=164521,633630 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164521,633630 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 75.1MB -> 102MB (1.36x) | limit < 1.5x |  |
## Round 2026-12-04 08:22:37 — 16/16 (100%)
- URL: `http://127.0.0.1:64122/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 76.7MB → 103.1MB (1.34×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.6s | limit < 20s (startHeap=76.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.62m | from (-1509.0,244.2) to (-1511.6,250.3) ?at=164753,634156 |  |
| car_10s | PASS | 8.2m / dark 11.6% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2% uniform=8.9% | ?at=164746,634146 | shots/2026-12-04T08-22-07_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164548,633693 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164519,633627 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 76.7MB -> 103.1MB (1.34x) | limit < 1.5x |  |
## Round 2026-12-04 08:36:03 — 16/16 (100%)
- URL: `http://127.0.0.1:49861/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 76.8MB → 103.8MB (1.35×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.73s | limit < 20s (startHeap=76.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.16m | from (-1509.0,244.2) to (-1511.8,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 7.49m / dark 12.6% | ?at=164746,634147 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.8% uniform=18.7% | ?at=164746,634145 | shots/2026-12-04T08-35-32_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1418.4->1332 km/h ?at=164519,633626 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164504,633594 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 76.8MB -> 103.8MB (1.35x) | limit < 1.5x |  |
## Round 2026-12-04 08:45:18 — 16/16 (100%)
- URL: `http://127.0.0.1:60846/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.8MB → 105.2MB (1.45×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.79s | limit < 20s (startHeap=72.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.72m | from (-1509.0,244.2) to (-1511.3,249.4) ?at=164754,634157 |  |
| car_10s | PASS | 8.2m / dark 11.8% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.7% uniform=9.3% | ?at=164747,634147 | shots/2026-12-04T08-44-49_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164548,633694 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164548,633694 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.8MB -> 105.2MB (1.45x) | limit < 1.5x |  |
## Round 2026-12-04 08:59:33 — 16/16 (100%)
- URL: `http://127.0.0.1:53387/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 76.9MB → 104.9MB (1.36×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 10.37s | limit < 20s (startHeap=76.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.7m | from (-1509.0,244.2) to (-1512.0,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.4% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=9.1% | ?at=164747,634148 | shots/2026-12-04T08-59-01_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1342.8 km/h ?at=164506,633597 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164492,633565 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 76.9MB -> 104.9MB (1.36x) | limit < 1.5x |  |
## Round 2026-12-04 09:25:40 — 16/16 (100%)
- URL: `http://127.0.0.1:56160/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.5MB → 106.6MB (1.49×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.55s | limit < 20s (startHeap=71.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.42m | from (-1509.0,244.2) to (-1512.3,251.9) ?at=164753,634154 |  |
| car_10s | PASS | 14.09m / dark 12% | ?at=164744,634141 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164743,634139 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=9.5% | ?at=164743,634139 | shots/2026-12-04T09-25-12_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=15.6% | brake S: 1407.6->1310.4 km/h ?at=164488,633556 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1310.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164474,633524 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.5MB -> 106.6MB (1.49x) | limit < 1.5x |  |
## Round 2026-12-04 09:38:10 — 16/16 (100%)
- URL: `http://127.0.0.1:58451/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.3MB → 104.9MB (1.45×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.39s | limit < 20s (startHeap=72.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.71m | from (-1509.0,244.2) to (-1511.7,250.4) ?at=164753,634156 |  |
| car_10s | PASS | 9.3m / dark 0.9% | ?at=164746,634147 |  |
| drone_30m | PASS | peak=32.5m -> end=20.3m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=8.3% | ?at=164746,634145 | shots/2026-12-04T09-37-40_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.8% | brake S: 1418.4->1332 km/h ?at=164519,633627 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164519,633627 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.3MB -> 104.9MB (1.45x) | limit < 1.5x |  |
## Round 2026-12-04 09:49:35 — 16/16 (100%)
- URL: `http://127.0.0.1:49352/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77.2MB → 109.5MB (1.42×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.09s | limit < 20s (startHeap=77.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.24m | from (-1509.0,244.2) to (-1512.3,251.8) ?at=164753,634154 |  |
| car_10s | PASS | 12.76m / dark 13.8% | ?at=164745,634144 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634142 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=9.2% | ?at=164744,634142 | shots/2026-12-04T09-49-05_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1342.8 km/h ?at=164532,633656 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164532,633656 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77.2MB -> 109.5MB (1.42x) | limit < 1.5x |  |
## Round 2026-12-04 10:01:35 — 16/16 (100%)
- URL: `http://127.0.0.1:55629/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 83.5MB → 105.1MB (1.26×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.31s | limit < 20s (startHeap=83.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 10.4m | from (-1509.0,244.2) to (-1513.1,253.7) ?at=164752,634152 |  |
| car_10s | PASS | 9.11m / dark 2.5% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.3m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2% uniform=9.5% | ?at=164746,634146 | shots/2026-12-04T10-01-06_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1418.4->1342.8 km/h ?at=164533,633660 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164519,633627 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 83.5MB -> 105.1MB (1.26x) | limit < 1.5x |  |
## Round 2026-12-04 10:12:52 — 16/16 (100%)
- URL: `http://127.0.0.1:61570/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.7MB → 105.8MB (1.28×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.13s | limit < 20s (startHeap=82.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.41m | from (-1509.0,244.2) to (-1512.7,252.8) ?at=164752,634153 |  |
| car_10s | PASS | 9.11m / dark 1.3% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.4m -> end=20.2m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.7% uniform=9.3% | ?at=164746,634146 | shots/2026-12-04T10-12-23_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.7% | brake S: 1396.8->1321.2 km/h ?at=164505,633595 |  |
| spaceship_brake_f11 | PASS | 1396.8 -> 1321.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164491,633562 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.7MB -> 105.8MB (1.28x) | limit < 1.5x |  |
## Round 2026-12-04 10:26:08 — 16/16 (100%)
- URL: `http://127.0.0.1:57718/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77.6MB → 104.6MB (1.35×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.96s | limit < 20s (startHeap=77.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.33m | from (-1509.0,244.2) to (-1512.3,251.8) ?at=164753,634154 |  |
| car_10s | PASS | 11.49m / dark 14.6% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634143 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.4% uniform=9.4% | ?at=164745,634143 | shots/2026-12-04T10-25-39_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1418.4->1342.8 km/h ?at=164518,633625 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164504,633592 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77.6MB -> 104.6MB (1.35x) | limit < 1.5x |  |
## Round 2026-12-04 10:38:36 — 16/16 (100%)
- URL: `http://127.0.0.1:53517/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 70.2MB → 103.9MB (1.48×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.61s | limit < 20s (startHeap=70.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.62m | from (-1509.0,244.2) to (-1511.6,250.3) ?at=164753,634156 |  |
| car_10s | PASS | 6.82m / dark 13.3% | ?at=164748,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=20.8% uniform=17.8% | ?at=164747,634148 | shots/2026-12-04T10-38-07_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1407.6->1342.8 km/h ?at=164549,633695 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164535,633662 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 70.2MB -> 103.9MB (1.48x) | limit < 1.5x |  |
## Round 2026-12-04 10:48:50 — 16/16 (100%)
- URL: `http://127.0.0.1:53703/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.1MB → 107MB (1.48×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.89s | limit < 20s (startHeap=72.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 6.33m / dark 15.2% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.3% uniform=18% | ?at=164747,634148 | shots/2026-12-04T10-48-22_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.6% | brake S: 1407.6->1321.2 km/h ?at=164506,633597 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1321.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164506,633597 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.1MB -> 107MB (1.48x) | limit < 1.5x |  |
## Round 2026-12-04 10:58:55 — 16/16 (100%)
- URL: `http://127.0.0.1:65443/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77.5MB → 104.6MB (1.35×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.61s | limit < 20s (startHeap=77.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.87m | from (-1509.0,244.2) to (-1512.5,252.3) ?at=164752,634154 |  |
| car_10s | PASS | 9.12m / dark 13.5% | ?at=164746,634147 |  |
| drone_30m | PASS | peak=32.7m -> end=20.5m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=8.2% | ?at=164746,634145 | shots/2026-12-04T10-58-26_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164519,633626 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164519,633626 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77.5MB -> 104.6MB (1.35x) | limit < 1.5x |  |
## Round 2026-12-04 11:10:14 — 16/16 (100%)
- URL: `http://127.0.0.1:51124/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77.1MB → 107.4MB (1.39×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.32s | limit < 20s (startHeap=77.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.78m | from (-1509.0,244.2) to (-1512.5,252.3) ?at=164753,634154 |  |
| car_10s | PASS | 11.49m / dark 14.6% | ?at=164745,634144 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634142 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=21.8% uniform=18.6% | ?at=164744,634142 | shots/2026-12-04T11-09-44_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1332 km/h ?at=164532,633656 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164517,633624 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77.1MB -> 107.4MB (1.39x) | limit < 1.5x |  |
## Round 2026-12-04 11:19:04 — 16/16 (100%)
- URL: `http://127.0.0.1:49973/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 78.2MB → 106MB (1.36×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.99s | limit < 20s (startHeap=78.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.15m | from (-1509.0,244.2) to (-1512.2,251.7) ?at=164753,634154 |  |
| car_10s | PASS | 8.2m / dark 11.6% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.4m -> end=20.3m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.9% uniform=8.8% | ?at=164746,634146 | shots/2026-12-04T11-18-34_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1418.4->1342.8 km/h ?at=164548,633693 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164533,633660 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 78.2MB -> 106MB (1.36x) | limit < 1.5x |  |
## Round 2026-12-04 11:27:22 — 16/16 (100%)
- URL: `http://127.0.0.1:54710/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.4MB → 102.1MB (1.24×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.94s | limit < 20s (startHeap=82.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.86m | from (-1509.0,244.2) to (-1512.9,253.2) ?at=164752,634153 |  |
| car_10s | PASS | 11.49m / dark 14.4% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634143 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.5% uniform=9.5% | ?at=164745,634143 | shots/2026-12-04T11-26-53_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164532,633657 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164532,633657 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.4MB -> 102.1MB (1.24x) | limit < 1.5x |  |
## Round 2026-12-04 11:40:58 — 15/16 (94%)
- URL: `http://127.0.0.1:59559/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.3MB → 109.6MB (1.52×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.6s | limit < 20s (startHeap=72.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.15m | from (-1509.0,244.2) to (-1512.2,251.7) ?at=164753,634154 |  |
| car_10s | PASS | 10.47m / dark 13.7% | ?at=164746,634146 |  |
| drone_30m | PASS | peak=32.1m -> end=19.9m (sim 5.1s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2.1% uniform=8.6% | ?at=164745,634144 | shots/2026-12-04T11-40-30_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1332 km/h ?at=164533,633658 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164518,633626 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | FAIL | 72.3MB -> 109.6MB (1.52x) | limit < 1.5x |  |
## Round 2026-12-04 11:44:09 — 15/16 (94%)
- URL: `http://127.0.0.1:63295/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 70.5MB → 105.6MB (1.5×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 10.01s | limit < 20s (startHeap=70.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.89m | from (-1509.0,244.2) to (-1511.7,250.5) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.3% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=0% uniform=8.3% | ?at=164747,634147 | shots/2026-12-04T11-43-38_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164520,633629 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164506,633596 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | FAIL | 70.5MB -> 105.6MB (1.5x) | limit < 1.5x |  |
## Round 2026-12-04 11:47:12 — 16/16 (100%)
- URL: `http://127.0.0.1:53585/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.7MB → 104MB (1.45×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.38s | limit < 20s (startHeap=71.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 7.32m / dark 12.8% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.3m -> end=20.1m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.8% uniform=10% | ?at=164747,634147 | shots/2026-12-04T11-46-42_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.6% | brake S: 1418.4->1332 km/h ?at=164491,633564 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164491,633564 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.7MB -> 104MB (1.45x) | limit < 1.5x |  |
## Round 2026-12-04 11:58:23 — 16/16 (100%)
- URL: `http://127.0.0.1:49168/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.8MB → 105.4MB (1.47×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.2s | limit < 20s (startHeap=71.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.43m | from (-1509.0,244.2) to (-1511.9,251.0) ?at=164753,634155 |  |
| car_10s | PASS | 8.2m / dark 11.2% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.1m -> end=19.9m (sim 5.1s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=1.8% uniform=10% | ?at=164746,634147 | shots/2026-12-04T11-57-53_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1332 km/h ?at=164505,633596 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164477,633532 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.8MB -> 105.4MB (1.47x) | limit < 1.5x |  |
## Round 2026-12-04 12:34:13 — 16/16 (100%)
- URL: `http://127.0.0.1:52026/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77.8MB → 104.4MB (1.34×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.59s | limit < 20s (startHeap=77.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.77m | from (-1509.0,244.2) to (-1512.9,253.2) ?at=164752,634153 |  |
| car_10s | PASS | 10.27m / dark 13.6% | ?at=164746,634146 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34.2° / night=-31.2° |  |  |
| big_eye | PASS | dark=2% uniform=9% | ?at=164746,634144 | shots/2026-12-04T12-33-45_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.6% | brake S: 1407.6->1332 km/h ?at=164519,633626 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164506,633596 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77.8MB -> 104.4MB (1.34x) | limit < 1.5x |  |
## Round 2026-12-05 23:40:40 — 16/16 (100%)
- URL: `http://127.0.0.1:65148/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.8MB → 105.2MB (1.47×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 13.12s | limit < 20s (startHeap=71.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 4.64m | from (-1509.0,244.2) to (-1510.8,248.5) ?at=164754,634158 |  |
| car_10s | PASS | 5.26m / dark 14.8% | ?at=164748,634151 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634149 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.8% uniform=7.9% | ?at=164748,634149 | shots/2026-12-05T23-40-11_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.2% | brake S: 1418.4->1364.4 km/h ?at=164579,633763 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1364.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164564,633730 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.8MB -> 105.2MB (1.47x) | limit < 1.5x |  |
## Round 2026-12-06 00:05:09 — 16/16 (100%)
- URL: `http://127.0.0.1:55878/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.6MB → 105.5MB (1.45×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.65s | limit < 20s (startHeap=72.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.52m | from (-1509.0,244.2) to (-1512.0,251.1) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.3% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.9% uniform=8.4% | ?at=164747,634148 | shots/2026-12-06T00-04-37_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1353.6 km/h ?at=164520,633629 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164506,633597 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.6MB -> 105.5MB (1.45x) | limit < 1.5x |  |
## Round 2026-12-06 01:04:00 — 16/16 (100%)
- URL: `http://127.0.0.1:63151/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.1MB → 106.4MB (1.48×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.88s | limit < 20s (startHeap=72.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.25m | from (-1509.0,244.2) to (-1511.9,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 7.67m / dark 10.3% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.3m -> end=20.1m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.8% uniform=9.4% | ?at=164747,634147 | shots/2026-12-06T01-03-33_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.5% | brake S: 1407.6->1332 km/h ?at=164534,633661 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164520,633628 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.1MB -> 106.4MB (1.48x) | limit < 1.5x |  |
## Round 2026-12-06 01:42:16 — 16/16 (100%)
- URL: `http://127.0.0.1:53494/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84MB → 107.6MB (1.28×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.46s | limit < 20s (startHeap=84MB, gc-settled 10s) |  |
| walk_10s | PASS | 10.4m | from (-1509.0,244.2) to (-1513.1,253.7) ?at=164752,634152 |  |
| car_10s | PASS | 11.49m / dark 14.5% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634143 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=2.1% uniform=8.5% | ?at=164745,634143 | shots/2026-12-06T01-41-49_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1342.8 km/h ?at=164532,633657 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164518,633624 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84MB -> 107.6MB (1.28x) | limit < 1.5x |  |
## Round 2026-12-06 02:32:32 — 16/16 (100%)
- URL: `http://127.0.0.1:51107/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 78.5MB → 105.1MB (1.34×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.95s | limit < 20s (startHeap=78.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.86m | from (-1509.0,244.2) to (-1512.9,253.2) ?at=164752,634153 |  |
| car_10s | PASS | 11.49m / dark 14.3% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634143 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=22% uniform=18.7% | ?at=164745,634143 | shots/2026-12-06T02-32-04_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1407.6->1353.6 km/h ?at=164561,633723 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164561,633723 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 78.5MB -> 105.1MB (1.34x) | limit < 1.5x |  |
## Round 2026-12-06 03:01:24 — 16/16 (100%)
- URL: `http://127.0.0.1:58993/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.4MB → 103.6MB (1.43×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.61s | limit < 20s (startHeap=72.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.96m | from (-1509.0,244.2) to (-1512.6,252.4) ?at=164752,634154 |  |
| car_10s | PASS | 11.49m / dark 14.4% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.6m -> end=20.5m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634143 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=2.2% uniform=8.8% | ?at=164745,634143 | shots/2026-12-06T03-00-57_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.8% | brake S: 1407.6->1321.2 km/h ?at=164518,633624 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1321.2 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164505,633595 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.4MB -> 103.6MB (1.43x) | limit < 1.5x |  |
## Round 2026-12-06 03:53:13 — 16/16 (100%)
- URL: `http://127.0.0.1:63092/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.7MB → 101.7MB (1.4×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.82s | limit < 20s (startHeap=72.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.51m | from (-1509.0,244.2) to (-1512.4,252.0) ?at=164753,634154 |  |
| car_10s | PASS | 14.09m / dark 11.9% | ?at=164744,634142 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634140 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=0.5% uniform=7.9% | ?at=164744,634140 | shots/2026-12-06T03-52-46_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=15.6% | brake S: 1407.6->1310.4 km/h ?at=164502,633589 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1310.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164502,633589 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.7MB -> 101.7MB (1.4x) | limit < 1.5x |  |
## Round 2026-12-06 04:31:10 — 16/16 (100%)
- URL: `http://127.0.0.1:62055/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 74.6MB → 100.9MB (1.35×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.79s | limit < 20s (startHeap=74.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.42m | from (-1509.0,244.2) to (-1512.3,251.9) ?at=164753,634154 |  |
| car_10s | PASS | 15.47m / dark 2.9% | ?at=164743,634141 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164743,634139 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=2.3% uniform=9.2% | ?at=164743,634139 | shots/2026-12-06T04-30-44_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=15.6% | brake S: 1386->1299.6 km/h ?at=164474,633524 |  |
| spaceship_brake_f11 | PASS | 1386 -> 1299.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164474,633524 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 74.6MB -> 100.9MB (1.35x) | limit < 1.5x |  |
## Round 2026-12-06 05:13:23 — 16/16 (100%)
- URL: `http://127.0.0.1:51290/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 73.8MB → 105.5MB (1.43×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.11s | limit < 20s (startHeap=73.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.34m | from (-1509.0,244.2) to (-1511.9,250.9) ?at=164753,634155 |  |
| car_10s | PASS | 8.2m / dark 10.9% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.1m -> end=19.9m (sim 5.2s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634147 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=21.1% uniform=17.9% | ?at=164746,634147 | shots/2026-12-06T05-12-52_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.6% | brake S: 1408.5->1332.9 km/h ?at=164521,633631 |  |
| spaceship_brake_f11 | PASS | 1408.5 -> 1332.9 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164492,633566 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 73.8MB -> 105.5MB (1.43x) | limit < 1.5x |  |
## Round 2026-12-06 05:53:33 — 15/16 (94%)
- URL: `http://127.0.0.1:49281/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.1MB → 107.9MB (1.5×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 4.85s | limit < 20s (startHeap=72.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.62m | from (-1509.0,244.2) to (-1511.6,250.3) ?at=164753,634156 |  |
| car_10s | PASS | 9.3m / dark 1.5% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.3m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=0% uniform=8.2% | ?at=164746,634145 | shots/2026-12-06T05-53-05_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1332 km/h ?at=164505,633595 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164505,633595 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | FAIL | 72.1MB -> 107.9MB (1.5x) | limit < 1.5x |  |
## Round 2026-12-06 05:56:04 — 16/16 (100%)
- URL: `http://127.0.0.1:57500/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 73.5MB → 108.1MB (1.47×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.08s | limit < 20s (startHeap=73.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.25m | from (-1509.0,244.2) to (-1511.9,250.8) ?at=164753,634155 |  |
| car_10s | PASS | 9.12m / dark 2.4% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=0.5% uniform=8.7% | ?at=164746,634146 | shots/2026-12-06T05-55-38_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.7% | brake S: 1407.6->1332 km/h ?at=164533,633660 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164527,633646 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 73.5MB -> 108.1MB (1.47x) | limit < 1.5x |  |
## Round 2026-12-06 06:32:15 — 16/16 (100%)
- URL: `http://127.0.0.1:63415/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.6MB → 103.4MB (1.42×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.24s | limit < 20s (startHeap=72.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.71m | from (-1509.0,244.2) to (-1511.7,250.4) ?at=164753,634156 |  |
| car_10s | PASS | 10.47m / dark 13.6% | ?at=164746,634146 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=34° / night=-31.1° |  |  |
| big_eye | PASS | dark=2% uniform=9.3% | ?at=164745,634144 | shots/2026-12-06T06-31-42_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1407.6->1342.8 km/h ?at=164533,633658 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164533,633658 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.6MB -> 103.4MB (1.42x) | limit < 1.5x |  |
## Round 2026-12-07 11:44:47 — 15/16 (94%)
- URL: `http://127.0.0.1:58152/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 68.3MB → 105.2MB (1.54×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 15.54s | limit < 20s (startHeap=68.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.09m | from (-1509.0,244.2) to (-1511.0,248.9) ?at=164754,634157 |  |
| car_10s | PASS | 3.3m / dark 11.6% | ?at=164750,634155 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164749,634153 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.9° / night=-31.1° |  |  |
| big_eye | PASS | dark=20.1% uniform=16.8% | ?at=164749,634153 | shots/2026-12-07T11-44-17_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=18.4% | brake S: 1407.6->1342.8 km/h ?at=164537,633667 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164537,633667 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | FAIL | 68.3MB -> 105.2MB (1.54x) | limit < 1.5x |  |
## Round 2026-12-07 11:47:39 — 16/16 (100%)
- URL: `http://127.0.0.1:57278/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 71.7MB → 105.1MB (1.47×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8s | limit < 20s (startHeap=71.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.89m | from (-1509.0,244.2) to (-1511.7,250.5) ?at=164753,634155 |  |
| car_10s | PASS | 7.15m / dark 13.1% | ?at=164747,634150 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164747,634148 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.9° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.9% uniform=8.8% | ?at=164747,634148 | shots/2026-12-07T11-47-10_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.3% | brake S: 1407.6->1353.6 km/h ?at=164549,633695 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164549,633695 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 71.7MB -> 105.1MB (1.47x) | limit < 1.5x |  |
## Round 2026-12-07 16:31:43 — 16/16 (100%)
- URL: `http://127.0.0.1:63646/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 73MB → 106.1MB (1.45×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.97s | limit < 20s (startHeap=73MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.33m | from (-1509.0,244.2) to (-1512.3,251.8) ?at=164753,634154 |  |
| car_10s | PASS | 17.11m / dark 13.1% | ?at=164742,634138 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164742,634136 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.9° / night=-31.1° |  |  |
| big_eye | PASS | dark=0% uniform=8% | ?at=164742,634136 | shots/2026-12-07T16-31-15_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.6% | brake S: 1407.6->1332 km/h ?at=164515,633618 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164473,633521 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 73MB -> 106.1MB (1.45x) | limit < 1.5x |  |
## Round 2026-12-07 17:26:57 — 16/16 (100%)
- URL: `http://127.0.0.1:57299/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84.5MB → 103.1MB (1.22×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.68s | limit < 20s (startHeap=84.5MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.69m | from (-1509.0,244.2) to (-1512.4,252.2) ?at=164753,634154 |  |
| car_10s | PASS | 10.27m / dark 13.3% | ?at=164746,634146 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.9° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.9% uniform=9% | ?at=164746,634144 | shots/2026-12-07T17-26-29_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1418.4->1335.6 km/h ?at=164538,633669 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1335.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164523,633637 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84.5MB -> 103.1MB (1.22x) | limit < 1.5x |  |
## Round 2026-12-07 20:00:49 — 16/16 (100%)
- URL: `http://127.0.0.1:63986/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 79.7MB → 103.9MB (1.3×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.53s | limit < 20s (startHeap=79.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 10.31m | from (-1509.0,244.2) to (-1513.1,253.7) ?at=164752,634152 |  |
| car_10s | PASS | 9.11m / dark 1.2% | ?at=164746,634148 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634145 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.9° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.7% uniform=9.4% | ?at=164746,634146 | shots/2026-12-07T20-00-22_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.4% | brake S: 1418.4->1342.8 km/h ?at=164548,633693 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164548,633693 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 79.7MB -> 103.9MB (1.3x) | limit < 1.5x |  |
## Round 2026-12-07 20:59:33 — 16/16 (100%)
- URL: `http://127.0.0.1:61525/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.8MB → 107MB (1.47×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.38s | limit < 20s (startHeap=72.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.42m | from (-1509.0,244.2) to (-1512.3,251.9) ?at=164753,634154 |  |
| car_10s | PASS | 12.76m / dark 12.3% | ?at=164744,634142 |  |
| drone_30m | PASS | peak=32.6m -> end=20.5m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634140 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.9° / night=-31.1° |  |  |
| big_eye | PASS | dark=2.1% uniform=9.1% | ?at=164744,634140 | shots/2026-12-07T20-59-05_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1407.6->1332 km/h ?at=164517,633622 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164517,633622 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.8MB -> 107MB (1.47x) | limit < 1.5x |  |
## Round 2026-12-08 17:07:17 — 16/16 (100%)
- URL: `http://127.0.0.1:56940/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.1MB → 104.7MB (1.45×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 5.46s | limit < 20s (startHeap=72.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.24m | from (-1509.0,244.2) to (-1512.3,251.8) ?at=164753,634154 |  |
| car_10s | PASS | 11.49m / dark 14.7% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634143 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=2.3% uniform=8.6% | ?at=164745,634143 | shots/2026-12-08T17-06-41_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1343.7 km/h ?at=164548,633693 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1343.7 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164548,633693 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.1MB -> 104.7MB (1.45x) | limit < 1.5x |  |
## Round 2026-12-08 18:21:45 — 16/16 (100%)
- URL: `http://127.0.0.1:63830/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.2MB → 106.4MB (1.29×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.99s | limit < 20s (startHeap=82.2MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.32m | from (-1509.0,244.2) to (-1512.7,252.7) ?at=164752,634153 |  |
| car_10s | PASS | 14.09m / dark 11.8% | ?at=164744,634142 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634140 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.7% uniform=9.8% | ?at=164744,634140 | shots/2026-12-08T18-21-14_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.6% | brake S: 1418.4->1353.6 km/h ?at=164517,633622 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164488,633557 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.2MB -> 106.4MB (1.29x) | limit < 1.5x |  |
## Round 2026-12-08 18:45:05 — 16/16 (100%)
- URL: `http://127.0.0.1:62376/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 82.1MB → 104.4MB (1.27×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.17s | limit < 20s (startHeap=82.1MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.96m | from (-1509.0,244.2) to (-1512.6,252.4) ?at=164752,634154 |  |
| car_10s | PASS | 14.32m / dark 12.2% | ?at=164744,634142 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164744,634140 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=0.8% uniform=9.5% | ?at=164743,634140 | shots/2026-12-08T18-44-36_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.7% | brake S: 1418.4->1308.6 km/h ?at=164486,633552 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1308.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164486,633552 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 82.1MB -> 104.4MB (1.27x) | limit < 1.5x |  |
## Round 2026-12-08 21:35:23 — 16/16 (100%)
- URL: `http://127.0.0.1:64339/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 79.9MB → 105.4MB (1.32×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.11s | limit < 20s (startHeap=79.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.23m | from (-1509.0,244.2) to (-1512.7,252.7) ?at=164752,634153 |  |
| car_10s | PASS | 11.49m / dark 14.4% | ?at=164746,634146 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634144 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=2.1% uniform=9% | ?at=164745,634144 | shots/2026-12-08T21-34-54_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1332 km/h ?at=164533,633658 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164504,633593 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 79.9MB -> 105.4MB (1.32x) | limit < 1.5x |  |
## Round 2026-12-08 22:34:15 — 16/16 (100%)
- URL: `http://127.0.0.1:65151/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 75.4MB → 103.2MB (1.37×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 12.82s | limit < 20s (startHeap=75.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 2.93m | from (-1509.0,244.2) to (-1510.1,246.9) ?at=164755,634159 |  |
| car_10s | PASS | 3.97m / dark 11.5% | ?at=164750,634156 |  |
| drone_30m | PASS | peak=19.9m -> end=7.8m (sim 3.2s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164749,634154 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.9% uniform=10% | ?at=164749,634154 | shots/2026-12-08T22-33-36_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=23% | brake S: 1429.2->1407.6 km/h ?at=164610,633836 |  |
| spaceship_brake_f11 | PASS | 1429.2 -> 1407.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164610,633836 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 75.4MB -> 103.2MB (1.37x) | limit < 1.5x |  |
## Round 2026-12-08 23:18:54 — 16/16 (100%)
- URL: `http://127.0.0.1:49672/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 84.6MB → 106.6MB (1.26×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 12.63s | limit < 20s (startHeap=84.6MB, gc-settled 10s) |  |
| walk_10s | PASS | 3.92m | from (-1509.0,244.2) to (-1510.5,247.8) ?at=164754,634158 |  |
| car_10s | PASS | 3.62m / dark 10.2% | ?at=164749,634154 |  |
| drone_30m | PASS | peak=27.2m -> end=15m (sim 4.4s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164749,634152 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=0% uniform=7.6% | ?at=164749,634152 | shots/2026-12-08T23-18-23_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=18.3% | brake S: 1418.4->1353.6 km/h ?at=164565,633732 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164565,633732 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 84.6MB -> 106.6MB (1.26x) | limit < 1.5x |  |
## Round 2026-12-09 00:02:12 — 15/16 (94%)
- URL: `http://127.0.0.1:51221/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 77.8MB → 104.6MB (1.34×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 14.7s | limit < 20s (startHeap=77.8MB, gc-settled 10s) |  |
| walk_10s | PASS | 4.46m | from (-1509.0,244.2) to (-1510.8,248.3) ?at=164754,634158 |  |
| car_10s | FAIL | 0.4m / dark 12.6% | ?at=164751,634158 | shots/2026-12-09T00-00-08_car-fail.jpg |
| drone_30m | PASS | peak=19.9m -> end=7.8m (sim 3.2s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164750,634156 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.8% uniform=9.9% | ?at=164750,634156 | shots/2026-12-09T00-01-34_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=20.8% | brake S: 1418.4->1386 km/h ?at=164581,633770 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1386 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164581,633770 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 77.8MB -> 104.6MB (1.34x) | limit < 1.5x |  |
## Round 2026-12-09 00:06:05 — 16/16 (100%)
- URL: `http://127.0.0.1:52287/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 73.7MB → 105.3MB (1.43×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 12.72s | limit < 20s (startHeap=73.7MB, gc-settled 10s) |  |
| walk_10s | PASS | 5.54m | from (-1509.0,244.2) to (-1511.2,249.3) ?at=164754,634157 |  |
| car_10s | PASS | 3.26m / dark 11.2% | ?at=164749,634154 |  |
| drone_30m | PASS | peak=27.7m -> end=15.6m (sim 4.4s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164749,634152 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.9% uniform=9.2% | ?at=164749,634152 | shots/2026-12-09T00-05-19_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1530m uniform=18.2% | brake S: 1418.4->1353.6 km/h ?at=164565,633732 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1353.6 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164565,633732 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 73.7MB -> 105.3MB (1.43x) | limit < 1.5x |  |
## Round 2026-12-09 01:24:30 — 16/16 (100%)
- URL: `http://127.0.0.1:49821/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 72.4MB → 106.1MB (1.47×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 8.14s | limit < 20s (startHeap=72.4MB, gc-settled 10s) |  |
| walk_10s | PASS | 6.17m | from (-1509.0,244.2) to (-1511.4,249.9) ?at=164754,634156 |  |
| car_10s | PASS | 4.54m / dark 0% | ?at=164749,634153 |  |
| drone_30m | PASS | peak=32.1m -> end=20m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164748,634151 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=1.7% uniform=8.3% | ?at=164748,634151 | shots/2026-12-09T01-24-02_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=17.7% | brake S: 1418.4->1310.4 km/h ?at=164498,633578 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1310.4 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164470,633515 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 72.4MB -> 106.1MB (1.47x) | limit < 1.5x |  |
## Round 2026-12-09 02:16:38 — 16/16 (100%)
- URL: `http://127.0.0.1:56391/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 85.3MB → 106MB (1.24×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 6.65s | limit < 20s (startHeap=85.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 8.69m | from (-1509.0,244.2) to (-1512.4,252.2) ?at=164753,634154 |  |
| car_10s | PASS | 12.76m / dark 14.1% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.3m -> end=20.2m (sim 5.2s/3.7s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634142 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=2.1% uniform=8.5% | ?at=164745,634142 | shots/2026-12-09T02-16-11_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.8% | brake S: 1407.6->1332 km/h ?at=164491,633562 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1332 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164491,633562 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 85.3MB -> 106MB (1.24x) | limit < 1.5x |  |
## Round 2026-12-09 03:05:52 — 16/16 (100%)
- URL: `http://127.0.0.1:60561/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 79.3MB → 107.6MB (1.36×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 7.37s | limit < 20s (startHeap=79.3MB, gc-settled 10s) |  |
| walk_10s | PASS | 9.05m | from (-1509.0,244.2) to (-1512.6,252.5) ?at=164752,634154 |  |
| car_10s | PASS | 11.49m / dark 14.5% | ?at=164745,634145 |  |
| drone_30m | PASS | peak=32.5m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164745,634143 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.8° / night=-31.1° |  |  |
| big_eye | PASS | dark=2.2% uniform=8.9% | ?at=164745,634143 | shots/2026-12-09T03-05-21_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.6% | brake S: 1418.4->1342.8 km/h ?at=164537,633668 |  |
| spaceship_brake_f11 | PASS | 1418.4 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164537,633668 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 79.3MB -> 107.6MB (1.36x) | limit < 1.5x |  |
## Round 2026-12-12 19:03:25 — 16/16 (100%)
- URL: `http://127.0.0.1:56507/world/index.html?auto&tier=medium&nat=0&nointro`
- Heap: 83.9MB → 106.7MB (1.27×) · Faults: 0 · Console errors: 0

| Check | Result | Metric | Detail | Shot |
|---|---|---|---|---|
| load | PASS | 9.76s | limit < 20s (startHeap=83.9MB, gc-settled 10s) |  |
| walk_10s | PASS | 7.7m | from (-1509.0,244.2) to (-1512.0,251.3) ?at=164753,634155 |  |
| car_10s | PASS | 8.38m / dark 10.9% | ?at=164747,634149 |  |
| drone_30m | PASS | peak=32.6m -> end=20.4m (sim 5.3s/3.6s) | walkHud="30 מ׳ מעל הים (משוער)" vs droneStart="0 מ׳ מעל הקרקע" ?at=164746,634146 |  |
| alt_unit_f10 | PASS | walk="מ׳ מעל הים (משוער)" / drone="מ׳ מעל הקרקע" | Finding 10 check: drone shows AGL unit |  |
| day_night | PASS | noon=33.6° / night=-31° |  |  |
| big_eye | PASS | dark=21.4% uniform=18.4% | ?at=164746,634147 | shots/2026-12-12T19-02-55_bigeye-check.jpg |
| globe_back | PASS | on=true -> back=walk israelVis=true | labels=[{"vis":true,"scale":0.05},{"vis":true,"scale":0.05}] |  |
| spaceship_5km | PASS | mode=spaceship alt=1529m uniform=18.5% | brake S: 1407.6->1342.8 km/h ?at=164534,633661 |  |
| spaceship_brake_f11 | PASS | 1407.6 -> 1342.8 km/h | Finding 11 check: KeyS must slow spaceship |  |
| gate_jaffa | PASS | ok=false ground=undefinedm | nat=0 local mode: out-of-bounds as expected (Betzalel Finding 1 tested online) ?at=164525,633642 |  |
| chess | PASS | newGame=true moved=true stoodUp=true |  |  |
| compare | PASS | opened=true active=true closed=true |  |  |
| faults_0 | PASS | faults=0 |  |  |
| console_0 | PASS | errors=0 |  |  |
| heap | PASS | 83.9MB -> 106.7MB (1.27x) | limit < 1.5x |  |
