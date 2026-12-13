# Era of Empires: 13-pitch overhaul, development progress

- **Branch:** `overhaul/13-pitches`. `main` is untouched.
- **Plan:** see the "Plan" section below. The detailed working plan lives with the session; this file is the hand-over record.

## How to run
- **Play:** `node tools/serve.mjs`, then open http://localhost:8080. Any static file server works, because the game is plain static files.
- **Headless simulation (AI-only spectator campaign):**
  - `node tools/sim.mjs --map europe --years 40 --seed 1 [--start today|random] [--out result.json] [--quiet]`
  - The harness runs the game's own `<script>` from `index.html` in a Node `vm` with DOM stubs and a seeded `Math.random`.
  - The human player is a dead "Observer" nation, so every country is AI.
  - It reports:
    - performance (ms per day and per month, heap);
    - wars (durations, end reasons);
    - new states (count, size, survival, growth);
    - subjects, coherence of borders;
    - the **treasury invariant**: total gold must equal the starting gold plus every ledger entry; `treasuryDrift` must be 0.
  - `--html tools/baseline/index.main.html` runs the original game for comparison. Generate that file with `git show main:index.html > tools/baseline/index.main.html`.
- **Baseline results** of the original game: `tools/baseline/*.json`.

## Status per pitch
| # | Pitch | Status |
|---|---|---|
| 2 | Gold transactions | In progress: ledger (`addGold`/`payGold`), top bar always current, refunds, modal-dismiss fix |
| 10 | Performance | Not started |
| 1 | Premature peace | Not started |
| 11 | Naval movement and transport | Not started |
| 4 | Strategic AI | Not started |
| 7 | Territorial objectives | Not started |
| 3 | Ultimatums | Not started |
| 5 | Vassalage and protectorates | Not started |
| 6 | Revolutions | Not started |
| 9 | Confederations and federations | Not started |
| 8 | Geographic trade | Not started |
| 12 | Player–AI equality | Not started |
| 13 | Encyclopedia | Not started |

## Decisions log
- **Single-file game kept.** The simulation code stays in `index.html`, inside its IIFE. The harness reaches internals with an injected `eval` hook, so the game needed no restructuring for testing.
- **Every gold change goes through `addGold(n,v,why)` or `payGold(from,to,amt,why)`.**
  - `n.led` is the ledger for the current month. `ledgerRoll` at the end of `monthTick` moves it to `n.ledL` and derives `n.inc` and `n.exp` from the recurring items (`LED_REC`).
  - The top bar's gold tooltip shows the ledger.
- **Saves are versioned** with `G.ver` and `SAVE_VER`. `migrateSave()` runs on load. New systems push default-setting functions into `MIGRATE`.
- **Refunds.** Construction, ships or planes lost because the province was lost refund 50%. Land given away voluntarily refunds nothing, so gifting can't be used as an exploit.
- **Modals are queued.** Clicking the backdrop or pressing Escape runs the first button's action (decline), so `G.pending` can no longer get stuck.

## Original problems found (with locations in the original `index.html`)
See the "Problems found" section of the final report (kept up to date below as work proceeds).
- **Top-bar gold went stale.** It refreshed only after a day tick, so Market sales or gifts made while paused looked as if they did nothing (`uiTick`/`updateTop`).
- **Peace logs printed the demanded gold, not the paid gold** (`makePeace`).
- **Construction, ships and planes vanished without a refund** when their province was lost.
- **Clicking a modal's backdrop left `G.pending=true` forever.** That blocked all later AI peace offers, events and demands. The flag was even saved.
- **`vac` and `golden` dropped below 0** (decreasing by 30 from 1825 and 3650), so they could never trigger again.
- **"Keep watching" (spectating) after defeat crashed in `declareWar`** (`nations[-1].guar`).
- **Dead armies were never removed from `G.divs`.** After 5 years: 1,050 entries, 245 of them alive.

## Next steps
See the status table.
