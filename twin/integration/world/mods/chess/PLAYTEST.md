# Chess mentor bot playtest

Run: `node tools/playtest-chess.js 20 80 8 1` (20 games per bot, at most 80 plies, reference depth 8, seed 1). Pure node, no LLM.
Opponent: the `mid` level (depth 4, noise 35). The mentor analyses every bot move at depth 6 (`ANALYSE` + `explain`), the same as the UI.
The reference is a separate `ANALYSE` at depth 8 on the same position. That is a deeper search by the same engine, not ground truth.
Machine: the CI container, node, single thread. These are not phone numbers.

Bots: **weak** plays a random legal move 35% of the time and otherwise depth 1 with noise 120. **strong** plays depth 5 with no noise.

## Numbers (measured)

| | weak | strong |
|---|---|---|
| bot moves analysed | 388 | 790 |
| results | 20 lost | 1 won, 19 hit the 80-ply cap |
| exceptions / illegal states / malformed feedback | 0 | 0 |
| mentor latency p50 / p95 / max (ms) | 29.4 / 96.2 / 448.9 | 23.2 / 76.5 / 222.4 |
| of that, `explain` p50 / p95 (ms) | 0.1 / 0.5 | 0.1 / 0.2 |
| categories best/great/good/inacc/mistake/blunder | 93/77/76/75/26/41 | 618/106/47/15/3/1 |
| reference (depth 8) categories | 91/72/67/81/32/45 | 533/113/92/40/8/4 |
| "blunder" vs reference: TP/FP/FN | 38/3/7 | 1/0/3 |
| "blunder" precision / recall | **92.7% / 84.4%** | 100% / 25% (n=4) |
| "mistake or worse" precision / recall | 94.0% / 81.8% | 100% / 33.3% (n=12) |
| principles fired | hanging 67, development 55, centre 22, allows-mate 13, missed-capture 6, missed-check 2, king-safety 2, none 221 | development 71, centre 37, king-safety 19, hanging 3, pawn-structure 1, none 659 |
| first line: distinct / total, same as the previous move | 201/388, 23 | 125/790, 241 |
| witty lines shown, same as the previous one | 198, 0 | 246, 0 |

## Coaching check

**What it does well (measured):**
- It catches real blunders. Against the depth-8 reference, 38 of the weak bot's 45 blunders were flagged, and 38 of the 41 flags were right.
- When it calls a blunder it names a concrete reason. "Hanging" fired 67 times and "allows mate" 13 times. Each one names the piece, the square and the refuting move.
- It is fast enough. Most of the time is the search, which runs in a Worker in the UI. The text itself takes under 1 ms.
- It is stable: 1,178 analyses with 0 exceptions.

**Where it is weak (measured):**
- **"I don't know why" is common.** For the weak bot, 221 of 388 moves (57%) carry no principle. This count includes good moves. On weak moves the mentor often falls back to "the engine preferred X, no clear principle".
- **Small and medium errors by a good player get missed.** The strong bot made 12 mistakes or worse by the reference, and the mentor flagged 4 of them. Depth 6 does not see what depth 8 sees. Recall in that band is low, though n is small.
- **Repetition with a good player.** For the strong bot, 241 of 790 first lines (31%) matched the previous move's line. Most of these are the plain "this is exactly the engine's move" line, which the mentor now gives on a quiet best move instead of an empty card. The witty line never repeats back to back, but the factual line does.
- **Principles are opening-heavy.** Development, centre and king safety only fire up to move 12. In the middlegame and endgame the only principles are tactical ones (hanging, mate, capture, check) plus pawn structure.

## Bugs found and fixed
1. A quiet best move produced an empty feedback card (title only, no lines). The playtest caught this as malformed feedback. Fixed, with a test using a K+P endgame Kd4.
2. While the witty pool was being added: a good move with principle `development`/`centre` would have drawn a "you didn't develop" joke. The pool is now keyed by principle only for inaccuracy or worse, and by category otherwise. A test covers it.

## Not verified
- Human players. These are bots only. Real coaching value and whether the jokes land are untested.
- Latency on phones. The numbers above are node on a server, and the browser test measured about 300 ms on SwiftShader.
- The depth-8 reference is the same engine and not an external engine.
