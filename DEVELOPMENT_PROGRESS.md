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
| # | Pitch | Status | Where in index.html |
|---|---|---|---|
| 2 | Gold transactions | Done: ledger (`addGold`/`payGold`, `LEDGER`), top bar always current with a tooltip, refunds, modal-dismiss fix, reparations (`G.debts`) | TREASURY section, `monthTick`, `updateTop` |
| 10 | Performance | Done (first pass): dead-army compaction (`compactDivs`), control-versioned `provsOf` (`markCtrl`/`G.ctrlV`), cached neighbours/reach/navy/security, cached sea routes (`zoneTree`), supply buffers, staggered diplomacy (`diploTurn`). Still to do: `rebuildOwnership` throttling, `findPath` buffers, frame budget | various |
| 1 | Premature peace | Done: no timer peace, per-pair separate peace (`w.sep`), leader re-election (`pruneWar`), judgement-based `warAssess`/`peaceVerdict`, capitulation per occupier | WAR & PEACE section |
| 11 | Naval transport | Done: sealift (`liftTick`, `startLift`, `d.lift`, `f.job`), short-crossing exception (`HOP_KM`/`HOP_GAP`, `hopPlan`), AI transports (`aiNavy`, `aiAmph`), animation sync (`FREE_SEA_KM`, overshoot carry, beach position) | army sea movement section |
| 3 | Ultimatums | Done: `ultBalance` (projected threat, defenders, stake, pride, memory), coercion reputation, credible-threat casus belli, AI coerces anyone (`aiCoerce`) | "ultimatums: one judgement" section |
| 5 | Dependency | Done: `subjectScore`, `securityNeed`, `projPower`/`reachParts` (landmass-aware), voluntary protectorates, overlord switching, loyalty from protection (`subjectMonth`), player actions | "dependency" section |
| 6 | Revolutions | Done: `G.sep`, movements (`G.moves`), demands (autonomy/reform/suppress), revolts (`breakaway`), civil wars, foreign support (`G.sepAid`) | SEPARATISM section |
| 9 | Organisations | Done: `G.orgs` confederations/federations, `affinity`, `orgMonth`, `aiOrgs`, `confCall`, map mode | POLITICAL ORGANISATIONS section |
| 12 | Player–AI equality | Mostly done: difficulty = judgement only (`aiIQ` shift), unified alliance acceptance, AI gifts/alliance offers to the player. Audit table still to write (`tools/EQUALITY.md`) | |
| 4 | Strategic AI | Partly done: personality (`persona`), memory (`memo`), war judgement. Still to do: explicit strategic plans with stages and adaptation; front-based operations | |
| 7 | Territorial objectives | Partly done: `provValue`, `pickProvinces`. Still to do: AI war goals from province value; player peace province picker | |
| 8 | Geographic trade | Not started (routes still abstract; `tradeValueAt`/`marketAccess` are stubs) | |
| 13 | Encyclopedia | Not started | |

## Harness counters
- `G.tally` counts events (ultimatums, subjects, movements, revolts, organisations…). `G.navStat` counts sealift steps. `sim.mjs` prints both.
- `tools/probe.mjs map years seed "expr"` runs a campaign and evaluates an expression. Set `HTML=path` to run another build.

## Decisions log
- **Single-file game kept.** The simulation code stays in `index.html`, inside its IIFE. The harness reaches internals with an injected `eval` hook, so the game needed no restructuring for testing.
- **Every gold change goes through `addGold(n,v,why)` or `payGold(from,to,amt,why)`.**
  - `n.led` is the ledger for the current month. `ledgerRoll` at the end of `monthTick` moves it to `n.ledL` and derives `n.inc` and `n.exp` from the recurring items (`LED_REC`).
  - The top bar's gold tooltip shows the ledger.
- **Saves are versioned** with `G.ver` and `SAVE_VER`. `migrateSave()` runs on load. New systems push default-setting functions into `MIGRATE`.
- **Refunds.** Construction, ships or planes lost because the province was lost refund 50%. Land given away voluntarily refunds nothing, so gifting can't be used as an exploit.
- **Modals are queued.** Clicking the backdrop or pressing Escape runs the first button's action (decline), so `G.pending` can no longer get stuck.

- **Difficulty** changes only the distribution of hidden AI intelligence (`aiIQ`). No income, combat, research or recruiting bonuses for anyone.
- **Reach and projection.** Land reach needs the same landmass and is measured from the nearest owned province. Overseas projection is capped by naval strength (`projPower`). Used by ultimatums, dependency, organisations and security.

## Original problems found (with locations in the original `index.html`)
See the "Problems found" section of the final report (kept up to date below as work proceeds).
- **Top-bar gold went stale.** It refreshed only after a day tick, so Market sales or gifts made while paused looked as if they did nothing (`uiTick`/`updateTop`).
- **Peace logs printed the demanded gold, not the paid gold** (`makePeace`).
- **Construction, ships and planes vanished without a refund** when their province was lost.
- **Clicking a modal's backdrop left `G.pending=true` forever.** That blocked all later AI peace offers, events and demands. The flag was even saved.
- **`vac` and `golden` dropped below 0** (decreasing by 30 from 1825 and 3650), so they could never trigger again.
- **"Keep watching" (spectating) after defeat crashed in `declareWar`** (`nations[-1].guar`).
- **Dead armies were never removed from `G.divs`.** After 5 years: 1,050 entries, 245 of them alive.

- **Free sea transport** let any army cross any sea with no ships (`seaTick`). Drawing moved such armies at 216 km/day while the simulation moved them at 16.2, causing the forward-and-snap-back loop.
- **Opposed landings drew the army at its embarkation coast** (`land()` keeps `d.prov` there), so it jumped back across the sea.
- **AI diplomacy ran only when `G.day%30<4` at month start,** so it fired in bursts of a few months and then not at all for half a year.
- **Rebel states started with 0 food and manpower** and no technology (`initNation` ran before land was assigned); rebellions were capped at 20 provinces.
- **The hard and easy difficulty levels changed AI income, combat, research and recruiting,** and set war thresholds aimed specifically at the player.

## Next steps
1. Strategic AI plans (pitch 4) and AI war goals from province value (pitch 7).
2. Geographic trade network and map mode (pitch 8).
3. Encyclopedia (pitch 13).
4. Long multi-seed runs, browser test, `tools/EQUALITY.md`, final report.
