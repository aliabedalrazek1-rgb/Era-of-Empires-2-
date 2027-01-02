# Era of Empires: 13-pitch overhaul, development progress

- **Branch:** `overhaul/13-pitches`. `main` is untouched.
- **Plan:** The detailed original plan is external. This file records the implementation and verification against the 13 pitches.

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
  - `--html /tmp/eoe-main.html` runs the original game for comparison. Generate that file with `git show 0c3395e:index.html > /tmp/eoe-main.html`.
- **Baseline results** of the original game: `tools/baseline/*.json`.

## Review after handover 23621aa

The checkout began at 0c3395e. The development branch was fetched and verified against 23621aa before editing. The handover already contained the strategic planner, trade, peace picker, equality audit and encyclopedia.

| Pitch | Implementation and evidence | Remaining qualification |
|---|---|---|
| 1. War termination | Separate peace, leader replacement, judgement and capitulation. Adjacent supplied relief can avert collapse and triggers a counterattack. | Recovery model is local. |
| 2. Treasury | Ledger, immediate market feedback, fractional arrears and defaults. Tested a 49.75 payment on a 50 settlement. | The original has no ledger, so its drift output is meaningless. |
| 3. Ultimatums | Cooldowns, reach, stake, allies, coercion memory, diminishing payments and credible cause. | AI selects favourable demands. Acceptance is high in that sample. |
| 4. Strategic AI | Five levels, staged plans, partners, preparation, objectives, recovery and reconsideration after reversals. | Partial. Economic and diplomatic choices are less coordinated than conquest. |
| 5. Subjects | Protection offers, demands, switches, aid, loyalty, annexation and exit. | Subject networks can become extensive. |
| 6. Political evolution | Autonomy, reform, suppression, defections and civil wars. Verified growth and survival of some breakaways. | No claims about centuries of stability. |
| 7. Territory | Ranked objectives and province-specific peace terms. Crossing value now uses the correct index. | Border coherence varies with seed. |
| 8. Trade | Land and sea routes, detours, tolls, border closures, cuts, restoration and Trade overlay. | Maritime search considers up to three ports per side. |
| 9. Organisations | Confederations, federations, admission and departure, league defence and optional unification. | Natural unification was not established in the runs. |
| 10. Performance | Compaction, indexed ports, path and supply buffer reuse, frame budget and bounded trace. | A single expensive simulation day can still delay input. |
| 11. Naval movement | Short crossings, capacity, fleet reservations, withdrawal and progress across zone boundaries. | Automated checks cover state and movement arithmetic. No frame-by-frame visual guarantee. |
| 12. Equality | Shared controls and expanded AI capabilities. See tools/EQUALITY.md. | Partial. Some political decisions and intelligence paths remain asymmetric. |
| 13. Encyclopedia | 45 searchable sections. Checked internal links, generated values, prices, supply, subjects, war and transport. | No exhaustive line-by-line certification. |

## Harness counters
- `G.tally` counts events (ultimatums, subjects, movements, revolts, organisations…). `G.navStat` counts sealift steps. `sim.mjs` prints both.
- `tools/probe.mjs map years seed "expr"` runs a campaign and evaluates an expression. Set `HTML=path` to run another build.

## Decisions log
- **Simulation remains inline.** The simulation code stays in `index.html`, inside its IIFE. The harness reaches internals with an injected `eval` hook, so the game needed no restructuring for testing.
- **Every gold change goes through `addGold(n,v,why)` or `payGold(from,to,amt,why)`.**
  - `n.led` is the ledger for the current month. `ledgerRoll` at the end of `monthTick` moves it to `n.ledL` and derives `n.inc` and `n.exp` from the recurring items (`LED_REC`).
  - The top bar's gold tooltip shows the ledger.
- **Saves are versioned** with `G.ver` and `SAVE_VER`. `migrateSave()` runs on load. New fields also use lazy defaults on first use. Reload resets stale modal and visibility state.
- **Refunds.** Construction, ships or planes lost because the province was lost refund 50%. Land given away voluntarily refunds nothing, so gifting can't be used as an exploit.
- **Modals are queued.** Clicking the backdrop or pressing Escape runs the first button's action (decline), so `G.pending` can no longer get stuck.

- **Difficulty** changes only the distribution of hidden AI intelligence (`aiIQ`). No income, combat, research or recruiting bonuses for anyone.
- **Reach and projection.** Land reach needs the same landmass and is measured from the nearest owned province. Overseas projection is capped by naval strength (`projPower`). Used by ultimatums, dependency, organisations and security.

## Original problems found (with locations in the original `index.html`)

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

## Problems corrected during the continuation

- The toolbar covered Start game on narrower screens. Map modes now scroll horizontally. Frame processing also yields after a long tick and stops for decisions.
- Peace discarded shortfalls below five gold and rounded away fractional balances. Every positive balance is carried until paid, cancelled or defaulted.
- Preparation could continue against a new ally or a target that no longer owned the objectives. Failed preparations now leave a memory of the balance of power. Improved odds can reopen a plan early. Regaining strength or losing an objective changes the pressure to settle.
- The player could get two calls for the same guarantee, lose league cohesion without a choice, and could not respond to certain AI diplomatic proposals. Aid, trade, protection, league defence and federation voting now include decisions. Protectorates have their own status and exit controls.
- Revolts used separatism after it had been cleared. The calculation now uses pre-revolt unrest. Inherited technology modifiers are applied immediately, and peaceful release now assigns land before calculating population-based resources.
- Province pairs were being queried as single province IDs, missing strait tolls. Shipping now finds alternative routes around hostile zones without altering the ordinary navigation cache. Cut routes keep their last drawable path but earn nothing.
- Redirecting short crossings bypassed transport requirements. Withdrawal now seeks passage instead of granting free ships. Reserved, occupied and damaged fleets receive explicit capacity checks.
- Exact hidden army values were being multiplied by noise. Estimates now use sightings and population. Several low intelligence levels had no access to certain policies, guarantees and tactical choices.

## Follow-up verification

Run from the repository root with Node 24. No package install is required.

```sh
node tools/verify.mjs
git show 0c3395e:index.html > /tmp/eoe-main.html
node tools/sim.mjs --html /tmp/eoe-main.html --map europe --years 40 --seed 1 --out /tmp/base.json
node --expose-gc tools/sim.mjs --memory --map europe --years 40 --seed 1 --out /tmp/europe.json
node --expose-gc tools/sim.mjs --memory --map europe --years 20 --seed 2 --out /tmp/second.json
node tools/sim.mjs --map world --years 2 --seed 3 --out /tmp/world.json
node tools/compare.mjs /tmp/base.json /tmp/europe.json /tmp/second.json /tmp/world.json
```

- 16 isolated scenarios passed, plus 32 days with fog on every map. The tests use the game closure and never open player storage.
- Chromium, fresh profiles, local static server. Used a temporary evaluation hook to inspect state, choose countries, generate saves and accelerate days. New Game at 1100×740 was blocked by the map toolbar before the fix. Afterwards Start game worked. Sold 10 iron while paused, checked the exact quote and immediate gold change, toggled Trade and Political, ran at 4× and paused. Searching “transport” returned six sections. France selected a neighbour via Diplo, declared war and demanded 800 gold immediately. The preview explained why the offer would fail. Submission left the war active and recorded a cooldown.
- A day-65 save generated with original main loaded as version 2. Advanced 65 days, saved separately, refreshed and continued at day 130 with the same nation and no pending modal. Both slots remained. No personal saves accessed. Cloud storage requires the external host and was not tested.
- A controlled Chromium crossing sampled the canvas renderer at four fractions per day. All 120 samples were monotonic over a 29-day fleet trip with a passenger. This checks one route, not every battle or animation.
- The initial 60-year Europe seed 2 handover run recorded 114 revolts, two civil wars, 166 new states and 104 survivors. It is diagnostic history, not a result for the final code.
- A paired 40-year Europe seed 1 comparison before the last trade and fog corrections averaged 17.634 → 13.033 ms/day and 213.60 → 204.58 ms/month. Final yearly snapshot had 9,492 → 226 army records, of which 259 → 220 were living. Main-land share was 0.842 → 0.840. Node processes shared CPU and campaign histories diverged. Wall times are indicative. The snapshot is taken every 365 days. End-reason counters include capitulations that also lead to a peace, so do not sum them as distinct wars.
- After strait corrections, the 20-year Europe seed 2 run recorded 108 ended wars, six over 900 days, 79 planned wars, 16 revolts, one civil war, 35 organisations and 56 landings. Annual post-GC heap rose from 30.1 to 36.4 MB, with 3.3 to 3.4 MB of array buffers. The two-year World seed 3 run averaged 31.3 ms/day and 426 ms/month. Both had zero measured treasury drift.

### Release run, Europe seed 1

Forty years on the final code completed without a simulation exception or measured treasury drift. Annual retained JS heap after collection went from 30.0 MB to 37.7 MB. Array buffers went from 3.3 MB to 3.4 MB. There were 234 army records for 216 live armies in the last yearly sample. Mean day time was 8.503 ms, p95 was 15.89 ms, and the slowest day was 607.9 ms. Mean month processing took 130.47 ms. This run had less CPU contention than the paired benchmark above.

- 181 wars ended, median 62 days, eight over 900 days. The trace shows Syria abandoning a plan after diplomacy changed, the UK obtaining four of six objectives against Ireland, and Azerbaijan settling without gains against Armenia. There were 134 planned declarations and 175 order cancellations. The 443 aborted preparations indicate continued churn.
- 182 of 213 selected ultimatums succeeded. This does not measure success against arbitrary targets. The run saw 36 leagues and three federations, 145 trade reroutes between modes, 119 cuts and 130 landings.
- 37 revolts, 63 new states overall and 43 survivors. None reached 20 controlled provinces in this seed. The seed 2 run had three. Main-land share fell to 0.801 versus 0.842 on main, with 2.09 versus 1.71 exclaves per nation. Territorial value is implemented, but this comparison does not demonstrate more coherent borders.

## Strategic AI, borders and equal rules follow-up

Baseline for this pass is development commit `08f3202`. No map or save format changes.

- Conquest candidates now account for the army that can reach the target and the likely support of allies. Defence pacts count a prospective participant once. Countries already fighting do not start a second conquest plan. Once a plan is chosen its objectives persist through reviews while still owned by the target.
- Governments can spend gold on spies before committing. They budget for a reserve, raise the recruitment budget, position troops near intended gains, build transports for sea plans and give the planned landing coast priority. In a stalled advance with losses, rising exhaustion or debt, a government can narrow the war goal to held provinces and seek peace. This does not impose a time limit on wars.
- A shared province selector grows bids using ownership, current claims, important ports, objectives, cost and the consequences of disconnecting the other country. A skipped province can become desirable when a neighbouring province has been added. Unconnected holdings remain possible. AI gifts and releases focus on exposed holdings and unrest. Players retain manual province selection. Capitulation, civil war and revolt can still break up regions.
- The equality audit in `tools/EQUALITY.md` covers calls to war, organisation invitations, funded uprisings, coalition membership, military access, custom peace payments and approximate sightings. The in-game manual describes the new decisions and costs.

### Reproducing the comparisons

Use Node 24. The baseline uses the same harness and map data as the new version.

```sh
git show 08f3202:index.html > /tmp/previous.html
node tools/verify.mjs
node --expose-gc tools/sim.mjs --memory --html /tmp/previous.html --map europe --years 100 --seed 1 --out /tmp/base100.json
node --expose-gc tools/sim.mjs --memory --map europe --years 100 --seed 1 --out /tmp/next100.json
node --expose-gc tools/sim.mjs --memory --html /tmp/previous.html --map europe --years 80 --seed 2 --out /tmp/base80.json
node --expose-gc tools/sim.mjs --memory --map europe --years 80 --seed 2 --out /tmp/next80.json
node --expose-gc tools/sim.mjs --memory --fog --map europe --years 15 --seed 7 --out /tmp/lastfog.json
node tools/compare.mjs /tmp/base100.json /tmp/next100.json /tmp/base80.json /tmp/next80.json /tmp/lastfog.json
```

- The 28 focused scenarios and 32 days under fog on each of 16 maps passed. These include synthetic tests for cutting a corridor, buying a remote claim, a stalled offensive, spy expenses, hidden naval forces, outer sightings, refusal consequences and stale calls.
- Chromium, local server, isolated profiles. Used an in-memory hook for country selection and to trigger diplomatic situations. As France, joined Algeria’s attack against Austria, then in a fresh scenario declined defence with an overlapping guarantee. The alliance ended, relations fell by 40 and there was one prompt. In separate scenarios accepted a league invitation and opted into a coalition against Belgium. Declared war through Diplomacy, saw a validation error for −7 gold, requested 817 instead and confirmed rejection plus cooldown. A generated legacy save loaded at day 65, advanced to 130, saved in a second slot and reopened at day 130 without a pending decision. No user storage was accessed.
- The final 15-year fog run had 59 wars end, with median duration 61 days, 122 scouting missions during preparations, 39 planned declarations, 71 aborted preparations and zero measured treasury drift. France initially courted Poland against Germany, switched to Italy, scouted, allied with Slovenia, massed forces and settled with one of six aims. Belarus repeatedly reconsidered Ukraine and Latvia. This is evidence of linked decisions and also a warning that changes of mind can still be frequent. The log retains only the first 400 plan entries.

### Paired results on Europe

| Measure | Seed 1 previous, 100 years | Seed 1 revised | Seed 2 previous, 80 years | Seed 2 revised |
|---|---:|---:|---:|---:|
| Final largest-region share | 71.6% | 82.7% | 73.7% | 83.8% |
| Mean annual largest-region share | 78.4% | 91.9% | 80.2% | 88.5% |
| Final extra regions per country | 1.93 | 1.43 | 1.83 | 1.27 |
| Conquest plans | 1,782 | 655 | 1,102 | 714 |
| Aborted preparations | 1,174 | 229 | 712 | 250 |
| Planned declarations | 393 | 230 | 246 | 245 |
| Wars ended | 576 | 330 | 399 | 350 |
| Ended wars lasting over 900 days | 24 | 13 | 23 | 11 |
| Revolts | 159 | 82 | 117 | 91 |
| Civil wars | 8 | 6 | 4 | 3 |
| New states | 250 | 138 | 198 | 152 |
| Mean ms per day | 26.05 | 23.13 | 27.79 | 26.40 |
| Final post-GC heap in MB | 44.4 | 40.6 | 41.2 | 40.1 |

The share counts the provinces in each country's largest connected region divided by all provinces of countries with at least three. Islands count as separate regions unless linked by map adjacency. Annual samples are taken every 365 days. Neither geography metric measures the strategic value of an island. All five reported runs finished without exceptions or measured treasury drift. Day times include month processing. Processes shared CPU and experienced different loads, so the timings cannot isolate an engine speedup.

The long runs started once the strategic, territorial and ally-call changes were in place. Subsequent player interactions and fog refinements were checked separately with the final code. A five-year seed 1 replay matched all non-timing fields in the yearly console output. The long runs used full visibility and an inactive observer. The 15-year fog run used the final gameplay code.

Both samples improved on connectivity, with fewer aborted preparations. The histories diverged, especially in seed 1, where there were markedly fewer wars and new states. Some of the border improvement could reflect less political upheaval. Narrowing a stalled offensive was observed once in seed 1 and never in seed 2. The scenario test verifies its effects, but these campaigns give little evidence for its impact on typical wars. Two seeds on one map cannot establish balance across all scenarios.

## Voluntary agreements and political maps

At d638580, nations could demand submission, impose subject terms at peace or request a protectorate. The request path lacked full vassalage. In Chromium, Belgium under French protection kept its ordinary colour and a subject summary misidentified the relationship. Control Mode omitted the corresponding action. Organisations recoloured members.

The security review now compares keeping current terms with seeking allies, guarantees, tribute, protection or vassalage. Full voluntary vassalage includes relief in current defensive wars, subject to diplomatic constraints. The recipient can decline. A periodic review weighs deterrence, actual help, loyalty and affordability before a non-vassal leaves. Players and computer nations share the signing and intervention rules. Control Mode can edit all three relationships and both organisation types.

The Organisations layer keeps national and subject fills. It stitches external arcs and clips each outline to its own territory. Ownership and membership changes invalidate boundaries. Occupation changes alone reuse them. In one Chromium Europe sample, ten occupation refreshes averaged 0.33 ms each versus 23.04 ms per full ownership rebuild. This measures individual operations, not sustained frame rate. A large annexation can still cause a slow frame.

### Verification

- Run `node tools/verify.mjs` for 52 scenarios including first-month fog checks on all 16 maps, decisions at five judgement levels, defensive intervention, tax transfers, peace, boundary changes and graph serialisation.
- Run `node --expose-gc tools/sim.mjs --memory --map europe --years 20 --seed 4` or change the final options to `--years 12 --seed 7 --fog`. The pacts array tracks accepted voluntary requests including changes of terms. It excludes demands and peace settlements.

| Europe run | Tribute | Protection | Vassalage | Previously independent among vassal requests | Mean ms/day | Treasury drift |
|---|---:|---:|---:|---:|---:|---:|
| 20 years | 6 | 5 | 5 | 2 | 7.23 | 0 |
| 12 years with fog | 7 | 13 | 5 | 3 | 12.41 | 0 |

All ten accepted vassal requests occurred during wars. Liechtenstein sought German help against Italy. With fog, Algeria sought Spanish help against Morocco. Some choices remain uncertain, particularly under fog where Azerbaijan chose Georgia despite having more raw army power. These are two histories, insufficient to estimate frequencies across maps. Runs overlapped with browser work and month-end simulation spikes remain.

Chromium checks covered requesting vassalage and renegotiating, assigning a protectorate, inspecting map modes, changing membership and ownership, and restoring groups and subjects. A separate main-branch save loaded on day 65, ran to day 130 and reloaded.
In a controlled invasion, AI Belgium requested vassalage from player-controlled France. Accepting the request entered France into the defensive war against Germany.

## Leader-coloured organisation bands

The Organisations layer now draws a solid inward band in the leader’s national colour beneath rivers, province lines and national borders. At 3.3× fit the band extends about 8 CSS pixels inward. A repeating tile adds staggered dots roughly 2 pixels across at 6-pixel intervals to federal territory outside the leader. A leadership change updates the eligible territory while reusing the perimeter. Changing the colour replaces only the pattern. Legacy hue values are ignored.

All 53 checks in `node tools/verify.mjs` passed. Chromium testing on Europe covered a French league including Spain, Portugal and Sweden alongside a German federation including Poland, Austria, Denmark and Ireland. Checks included 1.45× to 7× fit, unit counters, changing leadership to Poland, recolouring the new leader and reloading the save with both groups and a protectorate.

A sample of 30 panning redraws at 1440 × 920 and 3.3× fit with a synchronous canvas readback measured a median of 134 ms versus 139 ms before the change. The 90th percentile was 208 ms versus 204 ms. This sample measures full redraws in headless Chromium and cannot predict hardware-accelerated frame rates.

## Map readability and country navigation

- **Army opacity.** A slider on the left edge (`settings.unitOpacity`, saved with the other settings) fades armies, fleets, air wings, battle markers and movement arrows. Selected forces stay solid. At 0% they are not drawn but remain clickable.
- **Country references.** Messages embed `cref(nation)` tokens (nation id plus the name at the time). `el()` and `modal()` turn them into links and `plain()` strips them. New messages that name a country must use `cref()`, never `.name`.
- **Navigation.** `goCountry(id)` centres on the capital's landmass, highlights it and shows a read-only card. Inside a request window it moves the window aside; Escape returns to it without answering.
- **Search.** Top bar, or press `/`.
- **Saves.** `SAVE_VER` 3. Plain-text logs in older saves are linked once on load where the name is unambiguous.
- Checked with `tools/verify.mjs` (53 passes), a 20-year Europe seed 2 comparison with identical outcomes, and Chromium at 1280×800 and 375×812. Not checked on a physical phone.

## Performance overhaul

Reference builds: main `0c3395e`, development `de269aa`. Test laptop: i5-1135G7, Iris Xe, 8 GB, 1920×1080 at 125%. Browser figures are single 8–10 s runs in real Chrome with a throwaway profile. Free memory was only 0.3–1 GB, so expect some noise between runs.

**Cause.** Every change on the map, and every pan or zoom frame, re-traced the whole map and cost 110–285 ms in Chrome's shared GPU process. Main has this flaw too. `de269aa` also made month turns 3–5 times dearer than main, run as one block (up to about 1 s in the browser on World).

| World, 2 years, seed 1, fog | main | `de269aa` | Now |
|---|---:|---:|---:|
| 1×: fps / p99 frame | 33 / 383 ms | 34 / 317 ms | 58.5 / 18.6 ms |
| 1×: GPU process, share of one core | 101% | 108% | 20% |
| 8×: fps / p95 / longest frame | 9 / 383 / 1533 ms | 13 / 233 / 1433 ms | 59 / 17 / 34 ms |
| Drag, paused: fps / p95 frame | 3.6 / 450 ms | 4.8 / 300 ms | 58 / 17 ms |
| Drag at 8×: fps / p95 frame | 2.6 / 500 ms | 3.9 / 567 ms | 41 / 50 ms |
| Zoom, paused: fps / p95 frame | 4.7 / 316 ms | 5.5 / 300 ms | 54 / 33 ms |

| Other runs | main | `de269aa` | Now |
|---|---:|---:|---:|
| Europe, 5 years, processor slowed 4×, 8×: fps | 7.4 | 11.6 | 45.7 |
| World, 6 years, 8×: fps / longest frame | not run | not run | 58.6 / 33 ms |
| World month turn, headless median | 86 ms | 211 ms | 106 ms |

At 8× the new build simulates 24–25 days per second on World, the speed's design rate, when pop-ups are answered at once. `tools/perf.mjs` now waits a second before answering one, as a person would, so its days/s figure is lower. Answering within a few milliseconds completes the pending turn in one block (about 60–110 ms); this caused the hitches reported earlier.

**Changes, none intended to alter game results**
- `mapraster.js` paints 512 px map tiles in a worker and repaints only tiles whose provinces changed (`489bd32`).
- Labels, badges and counters are stamped from a sprite sheet. Labels sit on a layer that slides with the map and is rebuilt only when `labelSig()` changes (`9463541`).
- Fog vision, land bids, subject lists and similar lookups do less work for the same answer (`7729735`, `44682ef`).
- A turn can pause between frames (`b8c5ec6`). Clicks, keys, orders and saves finish a pending turn first.
- Units are redrawn only when something visible moves a pixel (`10182ad`).

**Visible trade-offs.** Map and nation names are briefly stretched during a zoom and sharpen when it settles. New building badges can appear up to 0.25 s late.

**Behaviour.** `tools/trace.mjs` compares full daily state, random-number count and logged decisions with `de269aa`. No difference was found in any of the 52 campaigns run on `9463541`:

| Set | Days | Decisions |
|---|---:|---:|
| All 16 maps, fog on and off, seed 5, 3 years, pausing at every possible point | 35,072 | 1,981,900 |
| Europe and World at each of the five judgement levels, 2 years | 7,310 | 488,285 |
| Europe 12 years, World 6 years | 6,575 | 360,366 |
| Random nations on Europe, Asia and Africa, seeds 6 and 7, 3 years | 6,576 | 152,323 |
| Player country present, Europe and World, 2 years | 1,462 | 95,393 |

**Other checks**
- `tools/verify.mjs`: 59 pass, including brute-force checks of the fast lookups and interrupted turns.
- Saves made by main and `de269aa` (Europe and World) load with identical state, then play another year exactly as they do in `de269aa`. Saving or loading during a turn is safe. A new save opens in `de269aa`.
- Screenshots of all 12 map modes on Europe and World match `de269aa` apart from text shifted by up to a pixel.
- After play, dragging, occupation, transfers, subjects, fog and opacity changes, the picture equals a full repaint. This was repeated with no background worker, at 375×812 and after a resize.
- Real clicks in Chrome: new game, army orders while running, tabs, search, save, load, Control Mode painting. No errors.

**Limits**
- Memory did not meet the target. Over 4–10 years on Europe, Chrome used about 100–200 MB more than main or `de269aa`. JavaScript memory is level with `de269aa` and was nearly flat by year 10. The extra is the painter's copy of the map and the prepared pictures.
- When Windows runs out of memory the game can still stall. One such run froze for 23 s and did not repeat with memory free.
- Dragging at 8× on World misses the 20 ms target (p95 50 ms).
- Month turns cost about a quarter more in total than on main, now spread over frames.
- Not run: World beyond 6 years, 6× slowdown, weaker hardware, a physical phone.

### Fog shading during camera movement

**Cause.** While a map tile is still being painted, the stretched whole-map picture shows in its place, but fog had no such stand-in. Fog vanished from every newly exposed area while panning and from the whole view while zooming, then reappeared tile by tile. The tile store reduced in `a9cd6fc` made panning back repaint more often.

**Fix.**
- The painter keeps a small fog picture of the whole map (`fogOverview` in `mapraster.js`).
- After the first full paint (400–850 ms, in the background) it repaints only the patches around provinces whose fog changed. Measured on real daily changes: 1–47 ms.
- `drawMap` draws the matching part of that picture into each fog tile not yet painted, so every spot is shaded exactly once.
- No clip is used: rectangle clips cost about 10 fps while zooming.

**Checks**
- Test copies drew the fog bright red with the map off, and each frame checked about 600 points inside fogged and visible provinces in Chrome on World.
- Points showing the wrong shade, mean per frame:

| | `a9cd6fc` | Now |
|---|---:|---:|
| Zooming, fast and slow, paused and at 8× | 82–96% | 0.2–0.5% |
| Fast panning | 8.2% | 0.2% |

- The worst single frame was 5.7%, at fog edges or where vision had just changed.
- Speed was the same within noise. Zooming averaged 57.5 fps against 57.3 over four alternating runs each; panning and 8× were level.
- Memory over 4 years on Europe was also level.
- `tools/verify.mjs` passes all 59 checks. The simulation is untouched.

## My Sphere map mode and organic diplomacy

Baseline: `2545607`. My Sphere was committed alone in `8136aad`. `tools/trace.mjs` found that commit plays exactly like the baseline.

### My Sphere
A map mode after Political that shows only the player's own political world. It reuses the scene → worker tile pipeline: only the per-nation fill, stripes and organisation list differ, so `sceneDiff` repaints only the nations whose look changed.

| Who | Look |
|---|---|
| You | Your national colour and a thin cream outline (`S.me` in `mapraster.js`) |
| Your vassals / protectorates / tributaries | Light tint of your colour / pale neutral-and-your-colour tint / neutral with your stripes |
| Your overlord, and its other subjects | The overlord's full colour; fellow subjects tinted in the overlord's colour, never yours |
| Allies | A cool grey-green, never a tint of your colour |
| Your organisation | Neutral interiors with the existing leader band (and federal dots); only your organisation is drawn, and the legend names its leader |
| Everyone else | One muted neutral; borders, names, capitals, occupation stripes and fog are unchanged |

- A compact legend lists only the entries that apply.
- `sphereSig()` covers only the nations tied to the player. It is checked every 150 ms and repaints when a tie, leader or colour changes, including after load.
- Fog is untouched, and the mode shows only relationships already public in the Subjects and Organisations modes.
- Headless on World at year 2, the scene builds in 0.17 ms (Political 0.27 ms) and `sphereSig()` costs about 0.001 ms.

### What made blocs form too fast (measured on the baseline)
On Europe seed 1, 63 of 74 countries were in an organisation or subordinate within 3 years; on World, 106 of 235 were in organisations by year 2. The causes:
1. **Affinity alone decided membership.** Shared identity plus similar temperament already passed the confederation bar, so neighbours joined on their first diplomatic turn and then churned.
2. **Leaving was nearly a coin toss.** The test was low affinity, low cohesion and a 25% chance, not a judgement of value.
3. **Every larger neighbour counted as a threat.** A fixed hostility floor of 0.3 gave a small state next to any large one a security need of about 1.5, enough to choose tribute.
4. **Protectorates and tributaries almost never left.** Loyalty dominated the exit test.
5. **A confederation could never become a federation.**

### Changes (`index.html`)
- **One judgement for organisations.** `orgValue` weighs:
  - for: real help against the nation's own danger beyond what its side already covers, trade, kinship and trust (down-weighted), and influence for an ambitious leader;
  - against: lost sovereignty (much more in a federation), the dangers and current wars of partners it may have to defend (shared across the league's strength), fear of a dominant or untrusted member, and small personality-scaled noise.
- **Where the judgement is used.**
  - Founding grows a partner set one at a time while the founder gains and every partner gains.
  - A joiner must gain, and `admissionVote` has each member weigh what the newcomer adds and brings (`admitValue`). A federation leader must also agree.
  - The same functions answer the player's proposals and requests.
  - A change of status needs a clear gain (`ORG_GAIN`).
- **Staying and leaving.**
  - Each member's judgement is a slow moving average, and honour raises the bar for leaving.
  - What was given up weighs less with years of membership (`o.jd`, `orgYears`), and an honourable member discounts a partner's current war.
  - Walking out is remembered by the members left behind (`memo` `deserted`, stronger if one was at war). Computer nations and the player are treated alike.
  - The player is never removed automatically.
- **Confederation → federation.**
  - On its own diplomatic turn, a computer-led league's leader may propose it when it judges a federation clearly better.
  - Every member votes by the same judgement, both forms evaluated as fresh commitments, so age alone never tips it. Unanimity converts the league; any refusal leaves it as it was, with nothing else following.
  - The question returns only after the league changes or after 10 years (at least 3).
  - A player member gets a modal and may refuse. A player leader can propose it from a member's panel.
  - Members who want a federation can still leave and found one through the normal reviews.
- **Threat perception.** The hostility floor is `0.12 + 0.22 × caution` of the observer. Conduct, coercion, grievances and relations still add to it.
- **Subjects.**
  - Protectorates and tributaries re-judge their ties with the same terms used to enter them, so a protected state leaves once its danger passes and stays while it lasts.
  - An overlord's record with its subjects (`subRep`: help given, land lost, revolts) and its current commitments enter the trust and willingness terms.
  - A vassal revolt counts help from the overlord's current enemies.
- **Speed.** Army and side strengths are held for the length of one judgement (`judging`), and nothing changes armies during one. `tools/trace.mjs` showed the change exact on 8 campaigns (371,864 decisions).
- **Harness.** `G.dipLog` records decisions with their components when the harness creates it. `sim.mjs` and `compare.mjs` report organisation timing and sizes, federation conversions, voluntary departures, war peak sizes and outcomes by political category.

### Campaigns, baseline → new
Same seeds; 40 years on Europe and Africa (the most fragmented large map), 20 on World. Two processes at a time.

| Run | In org at year 3 | Subjects at end | Unaffiliated at end | Largest war | Wars of 10+ nations |
|---|---:|---:|---:|---:|---:|
| Europe 1 | 31 → 19 | 80 → 58 | 8 → 22 | 37 → 19 | 31 → 19 |
| Europe 2 | 35 → 24 | 73 → 67 | 11 → 10 | 23 → 24 | 13 → 26 |
| Europe 3 | 32 → 21 | 75 → 56 | 11 → 16 | 26 → 18 | 22 → 24 |
| Africa 1 | 34 → 14 | 89 → 82 | 18 → 27 | 21 → 30 | 34 → 34 |
| Africa 2 | 34 → 22 | 79 → 68 | 16 → 30 | 23 → 19 | 24 → 29 |
| Africa 3 | 34 → 27 | 78 → 58 | 12 → 24 | 29 → 19 | 34 → 21 |
| World 1 | 110 → 46 | 112 → 76 | 65 → 86 | 17 → 12 | 17 → 13 |
| World 2 | 101 → 54 | 110 → 79 | 69 → 84 | 14 → 15 | 10 → 16 |

- **Organisations** form gradually and grow by admission: 11–59 members at year 10, 18–52 at the end. The largest reached 12 members (Europe 3).
- **Departures.** 55–108 voluntary departures per campaign. The components were evenly split between sovereignty, partners' burdens and fear of domination (Europe 3).
- **Conversions.** A league became a federation in 3 of 8 campaigns. Federations founded directly fell to 0–4 (baseline 1–10).
- **Independence stays viable.** Countries never in a bloc or subordinate survived at 11/15, 13/14, 61/73 and similar rates, and at least one reached the top ten incomes in 4 campaigns. Overlords remain the richest group in every campaign.
- **Every run** has zero treasury drift and no errors.
- **Decision traces** read plausibly. Examples:
  - Czechia founds a league with Germany for security against a real threat (security 1.08 against sovereignty 0.50).
  - Lebanon declines Iraq out of fear of domination.
  - In a Romanian-led league, Bulgaria refuses federation because it would cost 1.57 in sovereignty, so the league stays as it is.
  - Ireland leaves British protection once it faces no danger.
  - Armenia leaves a league with Azerbaijan out of fear.

### Checks
- **`node tools/verify.mjs`: 72 pass.** These are the 59 earlier checks plus:
  - six My Sphere checks: independent player, subjects, both organisation kinds as leader and member, player as each kind of subject, overlaps and changes, save/load;
  - seven diplomacy checks: proud versus threatened state, player proposals judged like computer ones, a newcomer at war, leaving with hysteresis, tenure and desertion, federation trust and fear, unanimous deepening with a refusal changing nothing and a player modal, and protectorate exit.
- **Old saves.** A save written by `2545607` loads, plays 3 more years without error, and My Sphere builds on it. New fields are lazy, so `SAVE_VER` is unchanged.
- **Chrome.** Checked in the in-app browser on Europe: independent France, vassal/protectorate/tributary/ally/league, France as a tributary inside a federation, and fog while panning at 8×. No console errors.

### Performance
- **Headless.** Timings varied up to threefold between identical runs on the test laptop as its load changed, so only back-to-back pairs are comparable.
  - Function profile, World 3 years, alternating builds:
    - whole run 9.7–10.1 s (new) against 12.6–15.7 s (baseline);
    - organisation decisions 439–445 ms against 398–494 ms;
    - security decisions 491–540 ms against 611–820 ms;
    - monthly organisation review 113–120 ms against 232–380 ms.
  - The quietest paired campaign: World 5 years 8.11 against 8.30 ms/day; Europe 10 years 3.95 against 3.41 ms/day.
- **Memory.** After garbage collection the game state after 10 years on Europe is 35 MB in both builds. The higher heap figure the simulation prints is a reading taken without collection, and it varied between runs.
- **Browser.** Paired Chrome runs (`tools/perf.mjs`) could not be completed. Free memory on the laptop was 0.1–1 GB because of other applications, and the profiler aborted for lack of memory twice. One World pass finished before the abort, under paging:
  - 8×: new 58 fps against 52;
  - drag at 8×: 38 against 43;
  - zoom at 8×: 27 against 42, with a 1.1 s paging stall.

  These figures are not reliable. Rendering in Political mode is unchanged code; My Sphere differs only in the scene's fills and one outline.

### Limits
- Wars reaching 10+ nations rose in 4 campaigns and fell in 3. The cause of each participant's entry was not measured, so discretionary war joins were left unchanged.
- Province revolts rose on World (7 → 27, 17 → 25) and on Africa 2. Not investigated.
- Membership is still short on average. Many leagues are pairs that form against a danger and part when it passes.
- Browser performance, memory over years in Chrome, and a physical phone were not measured in this round.

## Protectorate stripes, one Political map, war-ending audit

### Map (`mapraster.js`, `index.html`, `manual.js`)
- **Protectorates** keep their own colour under thick diagonal stripes in the protector's colour: 6.6 px wide, 30 px apart, against 2.2 px and 10 px for a tributary, so three times as thick with the same share of land covered. The shield marker stays. A protectorate's fill is no longer a blend, so the four kinds read apart: independent (plain), vassal (lighter tint of the overlord's colour), tributary (thin stripes), protectorate (thick stripes). Tributary stripes are unchanged.
- The scene carries `prot` beside `trib` (`S.prot[nation]` is the protector's colour, drawn in every mode whose base is the national fill, My Sphere included, where the stripes sit on the muted tone and use the player's or the overlord's colour). Both sit in the per-nation signature, so a change repaints only that nation's provinces.
- **Political and Organisations are one mode.** Political now draws national colours, subjects, occupation, leader-coloured bands, federation dots, the leader ring and the organisation name together. The Organisations button and mode are gone. My Sphere, Subjects and the other modes are separate and unchanged. The Political legend lists the markings; the encyclopedia (map modes, symbols, organisations) matches.
- The band painter sorts provinces and arcs by organisation in one pass, so its cost does not grow with the number of organisations. On World with 53 organisations a full repaint took 1.2 s with the new painter and 0.7–1.4 s with the old one (noisy; the laptop's load varied). Tiles are painted in the worker as before.

### War-ending audit
- **What ends a war.** Only `pruneWar`, reached from `endHostilities` (a peace) and from a nation's destruction. Peace comes from `makePeace`: the AI's `aiPeaceTalks`, capitulation, or the player. There is no timer, and nothing else removes a war, a participant or an occupation.
- **Instrumented campaigns** (every `pruneWar` end recorded with its call stack, every occupation that vanished while the war went on checked): Europe 15 years seeds 1–3, Africa 10–12 years seeds 1–3, World 4 years. Every war ended by peace through the AI's talks, by capitulation, or by destruction. Durations ran from the day of declaration to 3,715 days. Each occupation that changed hands during a war was an army's capture (traced on two cases).
- **Two defects found and fixed.**
  - A revolt or civil war could carry off land an enemy held in a war, ending that occupation without a settlement (Africa seed 3: 6 of 13 provinces). A revolt now leaves enemy-held land with its legal owner, and a civil war's region is grown only over land its country controls.
  - Annexing a vassal reset control of its land to the overlord even where an enemy held it. It now stays with the enemy while the war lasts, and returns by the peace as before.
- **Reasons are now stated.** A peace logs how long the war lasted and why the side that gave in did (capital lost, share of people occupied, army worn down, exhaustion, empty treasury, too few men, collapse, or that neither side expected to gain). The player is told when a war they were fighting is over, and a destroyed enemy's log line says the war against it is over.
- **Left unchanged on purpose.** About 9% of AI peaces (23–28 per 15 years on Europe) come on the day the war is declared: a much stronger side settles for gold before any fighting, because the weaker side's judgement counts paper strength at least 30% on day one. They are agreements the weaker side's own judgement accepts, not a timer or a state fault. No minimum length was added, because the brief forbids prolonging wars arbitrarily.
- Campaign results with the same seeds were identical before and after the log and annexation changes (Europe seed 1: 74 wars, same causes and lengths).

### Checks
- `node tools/verify.mjs`: 77 pass (72 earlier, one merged-Political check, one check for a war surviving subject, organisation and leadership changes and a save/load, one for annexation and one for revolts, one for the peace log and the war-over notice).
- Chrome (in-app browser, Europe and World): Political showed protectorates, tributaries, vassals, a federation and a confederation together with their legend; My Sphere showed the player's protectorate with thick stripes and its legend; fog on; no console errors.

## Federation politics, negotiated independence and an even 8× date

Two commits on `overhaul/13-pitches`:
- **A, performance only.** It is identical to `c00a36f` in a seeded replay.
- **B, the political mechanics.**

### Why the date moved unevenly at 8× (measured, `c00a36f`)
- **Real Chrome** (World, fog, France, 8×, 20 s, `tools/perf.mjs` cadence report):
  - 15.3 days/s instead of 25;
  - 14 pauses waiting on pop-ups;
  - three month-turn stalls of 318–469 ms, with 237–391 ms of script inside each.
- **What happens in a month turn.** It is a resumable job that the frame loop spreads over 12–18 frames. The date cannot advance until it ends, so the days owed pile up. At most 8 of them were then released in a single frame. The result is several days, a pause, then a burst.
- **Profile of the month under fog.** Most of the time is AI vision: `computeVision` calls `blocOf` for every nation pair, and scans every division of every friendly nation. `seenArmyPower`/`perceivedSide` come next. Without fog the month is spread over many functions (`aiSteps` ≈ 73 ms).

### Commit A (no change in outcome)
- `frame()` scheduler:
  - while a turn is pending, the simulation gets the frame's spare time (the measured frame period, minus drawing, minus 2.5 ms; 4–12 ms) instead of a flat 12 ms;
  - days owed after a turn are released at up to 2.5× the speed over the following frames, not 8 at once.

  No day is skipped and the speed is not lowered.
- `computeVision`:
  - the bloc of every nation is built once per change in nations (`blocArr`);
  - the friendly set is a byte array;
  - only friendly nations' divisions are visited.
- `guarOf`: one guarantor map, rebuilt when a guarantee or a nation changes (`guarV`, `natV`).
- Monthly morale: the garrison test reads the province's division list directly.
- **Proof.** `tools/trace.mjs` was run against `c00a36f` on Europe and World, 3 years each, seeds 1–2, fog on and off. All 8 campaigns are identical: 8,768 days, 539,448 logged decisions, the full state and random-number count.

### Commit B: politics inside federations (`index.html`, `manual.js`, `tools/EQUALITY.md`)
These mechanics apply only to federations. Confederation code paths are unchanged, apart from the shared war-entry guard below.

Every decision goes through the same functions for the player and for computer nations. It is taken on the nation's own diplomatic turn, or when something happens.

**Permission (`fedPermit`, `fedGate`, `vGate`).**
- A member may ask its leader for leave for:
  - a war of its own;
  - an alliance with an outsider;
  - a federal campaign (`joint`).
- A computer leader weighs:
  - its grievance and plans against the target;
  - its own security need;
  - the odds of both sides, counting the target's likely helpers (`ultDefenders`, `aiOutlook`);
  - its own wars and commitments;
  - trust in the member;
  - its character.
- It never allows a war on its ally or friend, nor an alliance with a nation hostile to it.
- A player leader answers in the Diplomacy tab within 60 days; silence means no. A refusal is remembered by the member (`fedNo`) and counts against the leader's record.
- **Obligations in a permitted war.** The member fights it alone: the leader and the other members are not added. Anyone else who attacks the member still faces the whole federation, because `declareWar` redirects the attack to the leader.
- Computer members now plan their own wars and seek allies through the existing planners. They ask first; the player is asked as leader, and the plan waits for the answer.

**Federal wars stay binding.**
- Followers are added to the leader's wars as before.
- A member may defy only for grave reasons (`defyValue`):
  - the war is against its ally or kin;
  - its homeland is in danger elsewhere;
  - it is exhausted;
  - it has long been dissatisfied.

  These must outweigh an honour-, trust- and fear-scaled bar of about 1. A second pass lets several members refuse together at a slightly lower cost each.
- Defiance costs up to 12 cohesion, a grievance and a mark in the record. The leader then answers through `secessionResponse(…,'defiance')`: let it pass, denounce, or expel. Members that stay lose their alliance with the target.
- Autonomy won in a compromise (`o.excuse`, 10 years) exempts a member from wars the leader starts. Collective defence still holds.

**Leadership (`leadCred`, `startBid`, `resolveBid`).**
- Standing is built from:
  - army share and readiness;
  - income share;
  - navy;
  - the core members' trust;
  - reputation (infamy, coercion);
  - the record `o.rec`: help when members were attacked, members left alone, wars that wore them out, refused requests.
- A member starts a challenge or an autonomy bid when ambition, its standing against the leader, and the federation's discontent make it worthwhile. The other members answer in confidence by their own interests.
- The leader learns of it only when it is declared, or when a loyal member warns it.
- With enough support (more than the opposition and at least 40% of the weighted federation) the leader concedes, compromises (autonomy) or resists. Resisting worsens the supporters' view of the federation. A challenge never starts a war.
- Succession, when a leader leaves or dies, goes to the member with the most standing among the three strongest.

**Leaving (`fedDeparture`, `secessionResponse`, `reunifyWar`).**
- The old rule let only a computer member's departure trigger a war, on a 40% roll. It is replaced by one judgement for every leaver, the player included. It weighs:
  - the power and income lost;
  - whether the leaver borders the leader;
  - a departure during the federation's war;
  - the leaver's justified grievances;
  - the odds and the leader's other commitments;
  - character.
- Outcomes: peace, hostility, compensation demanded by ultimatum, or a war to restore the union.
- In that war (`internal`) no member is added automatically. Each decides for itself whether to join, stay out, or leave and defend the leavers. Leavers defend each other.
- A member that fears war first tries to negotiate its release.
- Members already at their own point of leaving go together.
- No war is ever declared between members of one federation, except that internal war against those who have left. The reference allowed this through ordinary conquest plans (Saudi Arabia/Marbraia, Tanzania/Malawi, Mexico in the seeded runs).

**Independence by agreement (`keepValue`, `freeValue`, `releaseReply`, `executeRelease`).**
- Federation members, vassals, protectorates and tributaries can negotiate the end of the tie, from either side, for nothing or for a whole amount of gold that the player names.
- **The leader or overlord** weighs:
  - dues;
  - the member's army against its own danger;
  - land;
  - for a federation, the member's share of what the union is worth to the leader (all of it for the last partner);
  - less the cost of defending the member and the risk that it turns away anyway;
  - how badly it needs gold (`goldUtil`).

  It refuses at any price if the member would side with its enemies.
- **The member** weighs:
  - sovereignty and grievances;
  - the protection it loses;
  - what leaving alone would cost (free for tributaries and protectorates; for vassals, its revolt odds; for members, the expected `secessionResponse`);
  - the gold it actually holds.
- One counter-offer is made per round, never above the earlier ask. A failed round can be retried only after a real change, or after years.
- A computer leader or overlord offers release itself when the estimated payment exceeds `keepValue` by a margin, even when keeping the member is worth something. It offers release for nothing when keeping the member costs more than it gives.
- **Execution** re-checks that:
  - the tie still stands;
  - the two are not at war;
  - the amount is a whole number of at least 0;
  - the payer can afford it.

  It then pays through `payGold(…,'release')` (ledger *Independence settlements*) and ends the tie, both in the same step. Land, wars and treaties are untouched. Leaving a league stays free.

**Reconsideration without fixed cooldowns (`polSig`, `polAllowed`).** A request, bid or negotiation records a signature of the situation:
- the leader;
- the member count;
- the power-ratio bucket;
- the trust bucket;
- both sides' wars;
- overlords;
- exhaustion.

It may be raised again after 150 days if the signature has changed. Otherwise it waits 730 + 1100 × caution days. Each nation has a 60-day gap between initiatives.

**Interface.**
- **Diplomacy panel.**
  - For a member: "Ask leave to declare war…", "Propose alliance" (sent to the leader), and "Propose a federal campaign".
  - For the player as leader, on a member's panel: its requests with Approve/Deny, its autonomy status, and "Offer independence…".
  - "Negotiate independence…" toward one's own leader or overlord.
  - "Offer independence for gold…" on a subject's panel.
- **Subject panel:** "Negotiate independence…".
- **Organisation panel:** "Challenge for the leadership", "Seek autonomy", "Propose leaving together…", "Negotiate independence…" and "Leave organisation". Leaving a federation goes through the leader's answer.
- Pop-ups cover the leader's answer to a challenge, departure or defiance; a fellow member's confidential approach; an invitation to leave together; and a release offer with a counter-offer.

**Size.**
- Every new decision is linear in the number of members:
  - totals are computed once per decision;
  - trust is taken over the 12 strongest members;
  - each member is compared only between challenger and incumbent;
  - no per-pair tables are added.
- The monthly organisation turn now also yields within a very large body: every 800 member pairs, every 40 member judgements, and before federation politics. These yields only split the work across frames.
- A 139-member federation now does its month in chunks of at most 18 ms, against a single 54–64 ms block before.

### Seeded campaigns, `c00a36f` → final (`camp.mjs` in the session scratchpad: spectator campaigns, war sides checked every 30 days)

| Campaign | Errors | Treasury drift | Federation members at war with each other / nation on both sides | Federations (median years, largest) | Leagues | Political events (final build) |
|---|---|---|---|---|---|---|
| Europe 1, 40 y | 0 / 0 | 0 / 0 | 3 checks (Saudi Arabia–Marbraia) / 0 | 1 (1.3 y, 2) / 0 | 35 / 43 | 380 release offers weighed, 29 releases (12 paid) |
| Europe 2, 40 y | 0 / 0 | 0 / 0 | 0 / 0 | 3 (4.2 y, 3) / 3 (7.8 y, 5) | 32 / 28 | 25 permission requests (13 granted: 6 alliances, 7 campaigns), 11 bids (1 declared → autonomy), 2 joint exits, 26 vassal releases |
| Africa 1, 40 y | 0 / 0 | 0 / 0 | 3 checks (Tanzania–Malawi) / 0 | 4 (15.5 y, 6) / 5 (5.7 y, 6) | 40 / 51 | 52 permission requests (21 granted), 1 declared bid, 1 reunification war, 44 releases (20 paid) |
| World 1, 20 y | 0 / 0 | 0 / 0 | 1 check (Mexico–Free Mexico) / 0 | 2 (1.6 y, 3) / 4 (1.4 y, 4) | 45 / 45 | 18 permission requests, 3 bids, 1 succession, 51 releases (21 paid) |

Figures in the four columns before the last are reference / final.

- An earlier final-build run showed one overlord at war with its own vassal (Botswana–Angola), with the vassal pulled onto both sides. `declareWar` now refuses a war between an overlord and its own subject. It also checks `sideOK` for every vassal and protectorate it adds.
- **Founded-federation test.** Three federations of a power and three to four friendly neighbours were founded on day 1 (`fedstab.mjs`, Europe seed 1, 30 years).
  - The first version of these mechanics dissolved them within months, through members leaving together and leaders selling members for gold. The cause was found and corrected: co-leavers must already be at their own point of leaving, and `keepValue` counts the union.
  - After the correction: 5.7 y, still open after 30 y, and 0.2 y, against 19.7 y, 21 y and 1 y on `c00a36f`. The members that leave at once were forced into a federation they value at about −1 (lost sovereignty), and they leave the reference federation too.

### Real Chrome, 8× (`tools/perf.mjs`, World, fog on, France, 1 year in, 20 s; throwaway profile, one browser at a time, ref/new/ref/new)

| Build | fps | days/s | date gap p50 / p95 / max (ms) | month stalls > 150 ms | pop-up waits | frame JS p95 |
|---|---|---|---|---|---|---|
| `c00a36f` run 1 | 52.3 | 14.6 | 32 / 79 / 733 | 3 | 13 | 22.9 |
| final run 1 | 56.3 | 14.1 | 33 / 67 / 541 | 2 | 15 | 20.3 |
| `c00a36f` run 2 | 58.9 | 15.6 | 34 / 68 / 399 | 3 | 14 | 16.5 |
| final run 2 | 55.7 | 14.0 | 34 / 59 / 360 | 2 | 15 | 18.9 |

- No multi-day burst was seen in either build in this scenario. The visible unevenness is the month-turn pause.
- The final build shortened the long gaps and had one month stall fewer per 20 s.
- Days per second were about 5% lower. Both builds are held well below 25 days/s by pop-up waits (13–15 in 20 s, each stopping the clock), and the final build had one or two more of them. This is not separated from noise.
- **Memory.** JS heap at the end was 19–28 MB (reference) and 30–36 MB (final).
- **Limits of this measurement.**
  - Free memory was only 0.4–0.55 GB during the runs (other browsers open), with heavy paging on the first pair (5–7 k page-ins). These are indications, not precise figures.
  - Commit A alone was not measured in Chrome, only proven identical in outcome.
  - A long Chrome run over several in-game years was not made.

### Checks
- `node tools/verify.mjs`: 85 pass, the 77 earlier checks and 8 new ones:
  - **permission from a computer leader:** granted and refused; the leader stays out; outsiders still face the federation; reconsideration only after a change;
  - **the player as leader:** approve, deny with memory, an alliance needing leave;
  - **binding federal wars:** autonomy excuses a member; defiance has its consequences; no one sits on both sides;
  - **leadership:** a rich, trusted smaller member wins; a weak bid lapses unseen; autonomy; succession by standing;
  - **departures:** player and computer members get the same judgement; a joint exit; a reunification war with each member's own choice;
  - **release by agreement:** paid and refused offers, counter-offers, invalid amounts (−5, NaN, 1.5, more than the treasury, Infinity), a re-check after the tie ends, an exact treasury, the hard refusal, a confederation leaving for free;
  - **a computer leader's paid offer** while keeping the member is worth something;
  - **a 60-member federation:** fast; saved and loaded in the middle of a bid; resolved after loading.
- **In-app browser**, Europe as Belgium in a federation led by France:
  - the member's Diplomacy and organisation buttons;
  - a release negotiated at 100 gold, countered at 230 and accepted: exactly 230 gold moved, booked as *Independence settlements*, relations +15;
  - as France, the leader: a member's war request approved (it fought alone, France stayed out), a member's departure with the leader's four answers, a leadership challenge conceded;
  - no console errors.
- No saved game was written. Tests run in the game closure, on a separate local port and with throwaway Chrome profiles.

### Limits
- Federations remain rare in spectator campaigns (0–5 per run), so most of the internal politics was exercised by tests and by founded federations rather than by organic ones.
- Leaders now negotiate the release of vassals more often (25–51 releases per campaign, about 40% paid). The change in the number of subjects over a campaign was not measured.
- The monthly organisation review is still quadratic in membership (pairwise affinity, existing code). It is now split across frames, but a 139-member federation still costs about 47 ms per month in total.
- The Chrome comparison was taken under memory pressure; see above.


## Informal peace talks, counteroffers and agreements

### Why
The peace window printed "They will accept / refuse" for every combination of terms, so a player could find an enemy's exact threshold without negotiating, and "Best they would accept" printed that threshold. Computer nations always opened at the other side's exact maximum and signed at once.

### Mechanics (`index.html`, after `bestTerms`)
- **The hidden judgement is unchanged.** `peaceVerdict`, `warAssess`, `peaceCost`, `pickProvinces`/`landBid` and `makePeace` stay the source of truth. `bestTerms` is now `askTerms` with the budget taken from the giver's will (same result); only the computer's own planning uses it.
- **Informal exchange (`talkAsk`).** One side puts terms to the other. The answer is acceptance in principle, a counter-offer, a refusal, or a break-off. It has reasons in words and never a number. Nothing is penalised, no truce or hostility changes, and the war goes on.
- **What the giver says (`peaceReply`, `stanceOf`, `composeTerms`).**
  - *Red lines* come from the same assessment: its capital while it still holds the field, subject status when it values sovereignty and is not desperate, land it expects to retake, and heavy provinces (ports, resources) weighed by `provValue` against the rest of the pool.
  - Thresholds move with urgency (`pressure`), military leverage (`ratio`) and personality (`ambition`, `caution`, `vengeance`) and with grievance.
  - A counter can substitute: more gold (even more than first asked) for a province it will not give, other provinces, or a lesser subject tie. How much of its limit it puts forward depends on urgency, leverage and character. It is not a fixed share.
  - A counter is always acceptable to its own judgement and never costs more than what was asked.
- **What the gainer says (`gainerReply`, `gainerNeed`).** The test is the one `aiPeaceTalks` already used (gain against `-will`, or high `pressure`), with the share it needs set by character and urgency, and capped by what infamy and the land held let it ask for.
- **Opening positions (`openingTerms`).** From the proposer's own reading of the war (`warAssess` on itself, with a deterministic read error that shrinks with intelligence), never from the other side's hidden state. The player's **Suggest settlement** uses the same estimate. So the ask can fall short of, or beyond, what the other side would give.
- **Pre-talk read (`diploRead`).** Only what the proposer can see: the capital, occupation shares, the army it can see, treasury sign, war age, partners still fighting, and the war score.
- **Agreement (`agreementCheck`, `concludeAgreement`).** Agreed terms stand for 90 days. Only a material change undoes them: an agreed province changed hands, a capital changed hands, the subject tie is no longer possible, the offer lapsed, or (for a computer giver) its position turned past `peaceVerdict` margin −14. The window then says why. Conclusion goes through `makePeace`, so payment, reparations and treasuries are unchanged. A province agreed to two nations goes to whichever concludes first; the second is told it is no longer held.
- **Exploit prevention, with no fixed cooldown.**
  - Break-off comes from *probing* (tiny changes to a refused demand, +0.75; exact repeats, +1), *insincere demands* far beyond what the war justifies (+1), or *no movement* (3 exchanges that neither move toward the other side nor change what is asked).
  - Reasonable, constructive bargaining adds nothing.
  - A break-off lasts until `warSig` (occupation, capitals, force ratio, enemy counts, debt) changes.
  - Insincerity costs 2 relations once.
  - Only a **formal proposal** keeps the old cost (−5 relations, 30 days); the peace conference is formal.
- **Computer nations (`aiTalk`, `aiPeaceTalks`).** A winner opens with `openingTerms` and a loser with `composeTerms` from its own stance. They keep bargaining while it moves: the gainer reads the refusals in the answer and asks again without the refused land and subject status. White peace between two willing nations, capitulation and the strategic planner are untouched. Impasses cost nothing; a new attempt waits for the next 25-day talk turn and for the situation to change.
- **To the player.** `offerToPlayer` keeps *Accept* and *Decline* (formal refusal) and adds *Negotiate…*. The player then bargains from the other side, giving less, with the computer nation answering by the same gainer rule.
- **State.** `G.talks[rk(a,b)]` = `{a,b,fr,np,sig,brk,hist[≤5],agr}`: plain arrays, at most one per war pair, pruned when the war ends and monthly. Old saves have no `G.talks` and load unchanged.

### Interface (`peaceModal`, `conferenceModal`, diplomacy panel)
- One window with a status line (No talks / Talks under way / Counteroffer on the table / Agreed in principle / Talks broken off), the read, the last four exchanges, the same province list, subject buttons and gold controls (presets and custom), and the buttons *Sound them out*, *Suggest settlement*, *Formal proposal*, *Surrender…*, with *Accept counteroffer*, *Use as my terms* and *Conclude peace* when they apply.
- The live "will accept/refuse" line and "Best they would accept" are gone. The conference lists the read instead of verdicts. The diplomacy button shows *(agreed)* or *(counteroffer)*.
- Manual: **Making peace** updated, **Negotiating peace** added. `tools/EQUALITY.md` notes the parity.

### Checks
- `node tools/verify.mjs`: 97 pass, the 85 earlier and 12 new:
  - counters are acceptable and never above the ask;
  - capital refused, with land and gold offered, and gold preferred to a key province;
  - a confident enemy concedes nothing;
  - conclusion with exact treasuries;
  - material and immaterial changes, with reasons and no penalty;
  - probing and break-off until the war changes;
  - constructive bargaining without frustration;
  - computer–computer talks that never pause a war;
  - a computer winner answering the player;
  - two agreements on one province, and invalid gold amounts;
  - save/load, and an old save without `G.talks`;
  - capitulation and white peace.
- Two earlier checks depended on the *order* in which hidden intelligence is first drawn (`aiIQ` is lazy and shared). One diplomacy check now fixes the intelligence of its subject nation (`T.iq=3`, which is what it needs); the new checks fix intelligence and character. No assertion was loosened.
- **Browser** (the in-app browser, a throwaway game; no save written): Europe as France against Germany. *Suggest settlement* → *Sound them out* → counter (Germany refused Munich, Hamburg and Duisburg; "too valuable to it, including a port it needs") → *Accept counteroffer* → *Conclude peace*: the five provinces moved, the log said why, the talk was cleared. As the defender, Germany's demand arrived with *Negotiate…*; a smaller reply made it stand by its terms, and *Accept their terms* concluded an agreement. No console errors.

### Seeded campaigns (spectator, `a8d3c64` → this build)

| Run | Errors / drift | Wars ended: peace / capitulation | Median / p90 war length (days) | Wars over 900 days |
|---|---|---|---|---|
| Europe 1, 20 y | 0 / 0 | 92 / 23 → 102 / 40 | 61 / 213 → 61 / 123 | 2 → 1 |
| Europe 2, 20 y | 0 / 0 | 103 / 25 → 86 / 30 | 61 / 122 → 90 / 153 | 0 → 0 |
| Europe 3, 20 y | 0 / 0 | 99 / 32 → 92 / 30 | 61 / 153 → 90 / 151 | 2 → 0 |
| World 1, 12 y | 0 / 0 | 152 / 64 → 183 / 63 | 64 / 183 → 90 / 151 | 4 → 1 |

- Computer–computer talks per campaign: about 900 started, 390–415 ending in peace. The rest were refusals (the giver thinks it is winning, 150–200) or impasses.
- Median length moved from 61–64 to 90–91 days, with lower tails (fewer very long wars). Capitulations were unchanged in three of four runs and rose in Europe 1. Red lines now stop a loser giving up its capital before it collapses. This is a result of the design, not a limit set on it.
- A first version stalled too often. Two causes were fixed: a winner's need could exceed what infamy let it ask for, and a winner did not drop a refused province or subject status from its next ask. Both were found by counting stalls by cause.

### Performance
- Time inside computer talks: 135 ms over 10 simulated years (487 talks), about 1% of the run; all of `aiPeaceTalks` 217 ms.
- Europe seed 2, 10 y, alone on the machine (`--memory`): reference 3.70 and 2.85 ms/day, new 3.78 and 3.82 ms/day; heap 65 MB against 72–73 MB. The runs are not paired in outcome (the campaigns diverge), and the second pair differed more than the talks can explain, so neither figure is attributed to the talks. `G.talks` holds at most one small record per war pair.
- No change to the 8× scheduler, vision or fog code. No Chrome run was made, since nothing on the frame path changed.

### Limits
- Probing is bounded, not impossible: a few exchanges still give a coarse idea of a position, as in real talks.
- A player-as-giver counter from a computer winner can equal its own first demand ("stands by its terms").
- Only one agreement per pair; a subject nation's own talks go through its leader as before.
- The AI reads reasons only for provinces and subject status. It does not re-bargain gold.


## Gold bargaining and a paired 8× browser comparison

### Gold in the talks (`index.html`)
- **Preference for gold (`goldMix`).** A gainer takes part of what it asks as gold according to character and need. A greedy government, one short of money, or one with little use for the land at stake leans to gold; an ambitious one wants land. Land the other side has refused raises it. The payer's means (`goldCap`) limit it.
- **Asking (`askTerms(…, skip, mix)`).** Takes the gold share first, then land, then a subject tie, then tops up with gold. Without `skip` or `mix` it behaves as before, so `bestTerms` and the planner are unchanged.
- **Computer–computer (`aiTalk`).** A refused province or subject tie is replaced by gold (the share rises), a counter that offers more gold in place of land raises it further, and "it cannot pay that much" lowers the gold share and moves the rest to land. Asks never exceed what the payer can hold.
- **Giver side (`peaceReply`, `composeTerms`).** Already put gold in place of refused land. It now also flags a demand beyond its means so the gainer reduces gold.
- **Computer gainer answering the player (`gainerReply`).** It builds on the player's offer. It adds gold in the share it prefers (limited by the player's treasury), then further land. The reply says "wants more compensation in gold" or "also wants land". The counter must itself satisfy the gainer's rule, and otherwise the reply is a refusal. (A first version returned counters it would not accept itself; `talkStallC` rose from about 15 to about 100 per campaign, and was found by that counter and fixed.)
- **Checks.** 100 pass, 97 earlier + 3 new:
  - character sets the gold share, and refused land is replaced by gold within the budget;
  - a payer that cannot pay is asked for less gold, never above its means;
  - a computer gainer builds on the player's offer with gold or land, and the treasuries stay exact.
- **Campaigns** (Europe, 20 y, three seeds): 0 errors and 0 drift. Peace/capitulation: seed 1 103/29, seed 2 101/39. Median war length is 62–91 days, as before the change. Computer talks: about 800–1000 per campaign, with about 40–45% ending in peace.

### 8× in real Chrome, `a8d3c64` against this build (`tools/perf.mjs`, World, fog on, France, 1 year in, 20 s, 1280×720, throwaway profile, one browser at a time)
The machine has 7.9 GB, with about 0.45–0.5 GB free, and other programs open. Runs that paged heavily (page-ins above ~15 000/s, fps 10–31, stalls of 12–15 s) were set aside, whichever build they hit. They hit both builds in a way that did not depend on the build.

| Run (clean only) | fps | days/s | date gap p50 / p95 / max (ms) | stalls > 150 ms (month) |
|---|---|---|---|---|
| `a8d3c64` 1 | 45.7 | 12.6 | 33 / 70 / 576 (a 1450 ms max in run 2) | 3 (2) |
| `a8d3c64` 2 | 44.6 | 12.4 | 33 / 65 / 1451 | 8 (2) |
| `a8d3c64` 3 | 45.8 | 12.4 | 31 / 82 / 550 | 7 (2) |
| `a8d3c64` 4 | 38.3 | 10.8 | 33 / 57 / 2009 | 3 (2) |
| new 1 | 51.3 | 13.5 | 33 / 67 / 390 | 3 (1) |
| new 2 | 56.1 | 14.0 | 34 / 61 / 350 | 2 (1) |
| new 3 | 48.1 | 12.3 | 33 / 61 / 1857 | 4 (1) |

- **Date progression.** 10.8–12.6 days/s for the reference and 12.3–14.0 for the new build. No burst in either. Both are held under 25 days/s by pop-up waits, as before.
- **Month-end freezes.** The p95 date gap was 57–82 ms for the reference and 61–67 ms for the new build. Month stalls above 150 ms were 1–2 per 20 s in both. The largest single gaps (up to ~2 s) occurred in both builds, mostly in runs with some paging.
- **Responsiveness.** Frame p95 interval 33 ms in both, with p99 of 34–167 ms for the reference and 34–67 ms for the new build. Frame JS p95 was 19–22 ms in both.
- **RAM** (sum of the browser's own processes, sampled every 2.5 s): reference peak working set 669 MB and private 421 MB, late 516 MB and 320 MB; new peak 691 MB and 444 MB, late 523 MB and 336 MB. That is about 3% more working set and 5% (16–23 MB) more private memory. The builds' campaigns diverge in a year (240 against 238 nations, a different number of wars), so this cannot be attributed to talks. JS heap was 19–51 MB (reference) and 25–33 MB (new), mostly noise. A repeat pair was lost to memory pressure.
- **Conclusion.** No sign of a slower date, longer month freezes or worse responsiveness. A small memory increase is possible but is within the run-to-run spread on this machine and is not separable from the divergent campaign.
- **Limits.** The sample is small (3–4 clean runs per build, one map, one nation); the machine's free memory was low, so paired runs were taken one browser at a time and the paged ones dropped; "priv" in the tool's own line read 0 in most runs (the process query failed), so total RAM comes from the separate sampler above.


## Two-sided peace treaties

### Why
When the player opened peace talks they could only demand; offering something (land, gold, submission) was possible only when answering an AI demand.

### Mechanics (`index.html`)
- **Terms.** `{provs,sub,gold}` is what the giver `b` gives the gainer `a`; new `{rprovs,rsub,rgold}` is what `a` gives `b`. `normTerms` always fills both; old saved terms and talk history without them read as empty (`hasRev`, `sameLand`).
- **Valuation, not a new model.** `peaceCost` is now the cost to `b` net of `recvValue` (land weighted by its own `provValue`, claims and ports; gold by its income and `goldUtil`; a subject tie by its ambition). `gainOf` is the gainer's gain net of `lossCost` (its loss, with a sovereignty premium). `peaceVerdict`, `peaceReply`, `gainerOK`, `gainerReply`, `talkAsk`, `agreementCheck` use them, so the military, strategic, geographic and personality assessments are unchanged.
- **Validity (`validTerms`).** Both sides subjects of each other, an overlord already present, offered land not held by the other side or all of the offerer's land, gold above the payer's means, or subject ties the map does not allow: refused, with a reason. `makePeace` validates before changing anything and returns null otherwise.
- **Execution (`makePeace`).** Land both ways, subject tie, and one net gold payment (shortfall becomes reparations from the actual payer). Log and memories cover both sides.
- **AI.** A giver short of room may ask for compensation (`compTerms`: keep the land if the player makes up the difference in gold) or keep a held province for conceding more (`composeTerms` swap). Land it would not simply give can be bought for a premium (`stanceOf.cross`). A computer gainer trims what it is asked to give (`gainerReply`) and may offer gold for refused land (`aiBuy`). Capital and subject red lines cannot be bought. Mixed deals are conditional on character and means (about 1% of computer peaces); one-sided and white peace are unchanged.
- **Interface (`peaceModal`).** Two sections, *You offer* and *You demand*, each with provinces, subject tie and gold (presets and custom). Subject choices are exclusive across sections. Invalid combinations are explained and the send buttons are disabled. All earlier buttons and history are kept.

### Checks
- `node tools/verify.mjs`: all 100 earlier scenarios pass, plus 9 new (treasuries, net payment and reparations, invalid combinations changing nothing, valuation, buying land, compensation counters, trimming, save/load with an old structure, one-sided still works).
- Campaigns (Europe, 15 y, seeds 1–3): no errors; 2, 3 and 4 mixed peaces among about 280–380 computer peaces.
- Browser (throwaway game, France–Germany): *You offer* Lille and 100 gold, *You demand* Munich → agreed in principle → concluded: provinces swapped, gold 900→800, no console errors.
- 8× (`tools/perf.mjs`, World, fog, 20 s, one browser at a time): reference 40.7 fps, 11.1 days/s, one 2.8 s gap (paging); new 57.5 fps, 14.0 days/s, max gap 0.2 s. Heap 31 vs 47 MB, a single sample, not separable from noise. Nothing on the frame path changed.

### Limits
- Mixed deals between computer nations are rare by design. The AI does not yet open a war ask with an offer of its own. It offers only in answer to a refusal.
- Provinces offered must be land the other side already holds, as for demands.

## War & Sphere map mode and a memory-led performance pass

Baseline: `dbb7e53`.

### War & Sphere (`index.html`, `manual.js`)
A map mode after My Sphere. It is My Sphere with the player's wars on top; My Sphere itself is unchanged.

| Who | Look |
|---|---|
| You | Your national colour and the cream outline |
| At war with you (`G.enemies`, which already accounts for separate peace) | Red `#c23b30` |
| Fighting beside you | Green `#45a047`: on your side of a war you are still fighting, and itself still at war with someone on the other side. Allies, subjects, organisation members and anyone else qualify only by that test |
| Beside you in one war, against you in another | Amber `#e0a12a` |
| Everyone else | Their My Sphere look: subjects, overlord, allies not fighting (grey-green), organisation (band, dots), others muted |

- **Kept:** subject stripes, crowns, organisation bands and dots, occupation stripes, borders, the player outline, names and fog. A subject's stripes are darkened only where their colour would not show on red or green.
- **Updates:** `sphereSig()` adds each of the player's wars (members, alive, separate-peace count). It is checked every 150 ms, as for My Sphere, so the map and legend follow joins, exits, separate peace, capitulation, political changes and dead nations.
- **Fog:** only declared wars, which everyone knows, are read.
- **Cost:** no new cache or picture. It reuses `sceneDiff`, which repaints only the nations whose look changed.
- **Legend:** counts of each group. The encyclopedia's map-modes table has a row for it.

### What actually caused the lag (measured on `dbb7e53`)
- **Memory.**
  - The map painter handed each new picture to the page as a software bitmap: tiles, the whole-map overview and the fog overview.
  - Chrome uploads such a bitmap for every draw, and keeps the uploaded copy in its image transfer cache.
  - At 8× the fog overview is repainted up to 10 times a second, and tiles and the overview are repainted after border changes.
  - Chrome's memory dump (`memory-infra`), World, 1 year in, 20 s at 8×: `gpu/transfer_cache` 165 MB in the GPU process, mirrored as `cc/image_memory` 166 MB in the page. The GPU process's private memory was 607 MB, and the browser's total about 1 GB.
  - Over four minutes of real play it kept growing (GPU process 354 → 708 MB).
  - On this 8 GB laptop, free memory was 0.3–0.9 GB because of other browsers. That made Windows page (thousands of page-ins/s), and caused the freezes of 0.5–3 s seen in this and earlier sessions.
- **Not the cause.**
  - At 8× the main thread was idle 48% of the time.
  - Without pop-ups, the date advanced at about 28 days/s (gap mean 35 ms) apart from one month turn of 250–320 ms.
  - The lower days/s figures in every report come from pop-ups stopping the clock. The profiler answers each after 1 s, as a person would.
  - GC took 1–4% of the time.
  - The month turn's cost is spread across many AI functions (security choices, organisations, strategy), with no single hotspot.
  - The JS heap is level at about 25–50 MB, including over 12–25 simulated years headless.
- **Panning at 8×.** Rebuilding the label layer cost about 100 ms per second of dragging. Fleet visibility checks built full fleet statistics for every fleet, every frame.

### Changes
- **Pictures stay on the graphics card** (`index.html` `slotNew`/`putPic`/`picCanvas`, `mapraster.js`).
  - The worker sends pixels (`getImageData`, transferred), not bitmaps.
  - The page writes them once with `putImageData` into canvases it keeps: tiles into pages of eight 512 px slots (a repainted tile reuses its slot; an empty page is released), and the overview, fog overview and minimap into one canvas each.
  - The fog overview sends only the part it repainted.
  - Nothing goes through the transfer cache any more. The tile cap and sizes are unchanged.
  - Painting on the page (no worker) still works.
- **Labels while dragging.** When only a drag has carried the view past the label picture's margin, the new picture is laid out further along the drag, so a steady drag rebuilds it about half as often. The picture is the same size and is drawn the same way.
- **`onlySubs(f)`** replaces `fstats(f).sub===fstats(f).n` in `seeLevel`. It gives the same answer and allocates nothing. It is called for every fleet in every frame and by AI estimates.

### Checks
- `node tools/verify.mjs`: **113 pass**, the 109 earlier checks and 4 new:
  - War & Sphere roles and scene: a non-participating ally and an organisation member keep their My Sphere look; a protectorate fighting is green with its stripes; the leader band is kept;
  - separate peace, a war on two fronts (amber), peace, leaving a war and a dead nation all update roles and the signature;
  - stripes darkened on a matching fill, and My Sphere unchanged by wars;
  - `onlySubs` matches `fstats` on every fleet and on edge cases.
- `tools/trace.mjs` against `dbb7e53`: Europe and World, seeds 1–2, fog on and off, 3 years each: **8/8 identical** (8,768 days, 566,757 decisions, full state and random-number count).
- **Pixels** (Chrome, Europe, four views in Political, My Sphere and Subjects modes, fog on): the same as `dbb7e53` apart from at most 13 colour channels, each off by 1 (fog alpha rounding through `getImageData`).
- **In-app browser, Europe with fog, playing France.**
  - Germany attacking France and its side; Italy and the Netherlands in a second war; a protectorate, a tributary that made separate peace, an ally that did not join, and a confederation partner.
  - Red, green, amber, stripes and band were drawn as specified.
  - After a peace with Italy and a separate peace for Belgium, the legend and map followed on the next frame.
  - No console errors.

### Real Chrome, long sessions at 8× (`dbb7e53` against this build)
- **Setup.**
  - Real GPU, 1536×864 at 125%, throwaway profile, one browser at a time, fog on, France, a fresh campaign.
  - Pop-ups are answered after 1 s.
  - Every 20 s window starts with 4 s of dragging and zooming.
  - Memory is the private memory of all the browser's processes.
  - The script is `longrun.mjs` in the session scratchpad.
- **Memory pressure.** Free memory on the laptop was 0.29–1.2 GB throughout because of other open browsers, so some windows paged in both builds.

| | World ref | World new | Europe ref | Europe new |
|---|---:|---:|---:|---:|
| Length (in-game days) | 4 min (3,985) | 4 min (4,076) | 3 min (2,799) | 3 min (2,837) |
| Browser private memory, min–max (last) | 766–1,155 MB (1,050) | **632–721 MB (701)** | 830–1,259 MB (926) | **665–722 MB (666)** |
| GPU process, min–max | 354–708 MB | **275–296 MB** | 399–833 MB | **292–335 MB** |
| JS heap | 20–52 MB | 21–50 MB | 24–51 MB | 17–40 MB |
| fps, mean of windows (worst window) | 55.8 (47.5) | 57.9 (47.8) | 56.4 (44.1) | 58.7 (55.7) |
| Windows with a frame over 300 ms | 7 of 11 | 3 of 12 | 1 of 9 | 0 of 9 |
| Longest frame | 1,333 ms | 2,100 ms (first window, paging) | 4,383 ms | 216 ms |
| Date gap p95 without pop-ups | 65 ms | 57 ms | 59 ms | 57 ms |
| Days per second, with pop-up waits | 15.6 | 16.1 | 14.5 | 14.7 |

- **Memory.** The reference grows with play, mostly in the GPU process. The new build stays flat, 330–540 MB lower at the end of the World session.
- **Freezes.** Long frames came with paging in both builds. They are rarer and shorter in the new build, but the first World window still had a 2.1 s freeze while Windows was paging.
- **Speed and cadence.** Date cadence and days per second are level; the simulation is unchanged.
- **Short paired runs** (`tools/perf.mjs`, World, 15 s) were dominated by paging (2,000–19,000 page-ins/s) and are not reported as a comparison.

### Limits
- **Month turn.** World costs about 160 ms headless and 250–320 ms in Chrome, spread across frames. The date still pauses that long once a month. It is spread over many AI functions; behaviour-preserving changes there would gain little, and skipping or deferring that work would change decisions.
- **Pop-ups.** At 8× there are about 13–16 per 20 s for France in a busy World. Each stops the clock until answered, by design. This limits real days per second more than any cost.
- **Paging.** With under 0.5 GB free, Windows can still freeze any build for seconds. The game's own footprint is now about 0.7 GB in Chrome, from about 1–1.25 GB.
- **Not measured:** a physical phone, sessions longer than 4 minutes (about 11 in-game years), or other maps in Chrome. All 16 maps pass the headless check.

## Surrender exploit fix
- **Problem.** The peace window's Surrender button called `makePeace(e,P,{prov:true})`: peace was forced on the winner with only the occupied land conceded, so a player could end any war after losing one province. Computer nations had no such path. Their losers already go through `aiPeaceTalks`/`aiTalk`, and collapse goes through `checkCapitulation`, which is unchanged.
- **Fix.** The button now calls `surrenderTo(e)`, which sends the occupied land as an offer through `talkAsk(e,player,{prov:true},player)`, the existing talk machinery (`gainerReply`, `gainerNeed`, `gainerOK`). The winner accepts when its own reading of the war is satisfied, otherwise counters with its own terms (any land, gold, subject tie), or refuses and the war continues. A counter is shown in a window with "Fight on" and "Accept their terms". Acceptance goes through `concludeAgreement`, with the usual validity check. Repeated offers use the same patience and breaking-off limits as other talks.
- **Cost.** No new per-tick code, no new state and no save changes. It runs only when the player clicks.
- **Tests** (`tools/verify.mjs`, three scenarios): an ambitious winner does not accept a one-province surrender, names its own terms and concluding them ends the war; a satisfied winner accepts, and capitulation still works; repeated offers run out patience. Probe: ambition .9 with one or two provinces held asked for 700–1,530 gold on top; ambition .1 accepted. All 116 verify checks pass.
- **Performance.** Headless Europe, 8 years, seed 1: 3.06 vs 2.77 ms/day, treasury drift 0 in both. The path is not on the simulation loop, so no 8× difference is expected. No Chrome run was made.
- **Limits.** The winner's counter only asks for what the existing term builders produce. A winner that "refuses" gives its reasons but no counter. Wars between computer nations were not changed, because they never had a surrender path.

## Peacetime land purchases and sales
- **What.** Provinces can be sold or bought for gold in peace, by the player and by computer nations. Free gifts and releases are unchanged. The player uses *Sell land…* / *Buy land…* in the province panel; the other side accepts, counters with its own price or refuses.
- **Valuation, no list price.** `sellRead` / `buyRead` build on the existing `provValue`, `goldUtil`, `cutsLand`, separatism, overextension, personality and relations. The price scale is the nation's own income, so each government values the same province differently. Need lowers a seller's price. A comfortable seller refuses land that matters to its security (port, forts, rival border, capital approach), and a buyer is limited by its spare treasury and overextension.
- **Rules.** `dealWhy` reuses `giveBlock` (capital, war, 3-province minimum). `landReply` answers a price; `landOffer` adds a limit on probing (4 non-accepted offers per pair opens a 120-day pause, saved in `G.landNo`). `landDeal` is the one place gold and land move: checks first, then `addGold` both ways (ledger `land`) and `giveMove`, so borders, control, armies and map redraw follow the existing gift path.
- **AI.** `aiLand` runs inside `aiDiplo` (every fourth month per nation) and returns at once unless the nation has a motive: financial pressure or overextension (sell), or spare gold and ambition or greed (buy). It looks at no more than three border provinces and uses a per-pair 365-day pause (`G.landAt`). Computer pairs settle in at most two exchanges with the same replies; offers to the player arrive as a modal (accept, decline, counter). Nothing is forced or scheduled.
- **Save compatibility.** New state is two lazily created Maps on `G`, which the existing save encoder handles. Old saves load unchanged.
- **Tests** (`tools/verify.mjs`, five scenarios): exact treasuries and one-step transfer, refusals for capital, war and unaffordable deals; need, security and buyer differences; reply bounds and probing limit; a pressed AI sells to a richer neighbour while a comfortable one does not; save and load. 121 checks pass. A 10-year headless Europe run (seed 3) produced 24 deals among about 70 nations. Treasury drift stayed 0.
- **Test harness.** Each scenario now starts from a fixed random stream, and the two-year campaign scenario runs last. Before this a later treaty scenario depended on the random numbers and state that earlier campaigns left behind, and failed when an earlier scenario's course changed.
- **Name clash caught.** A first draft named a helper `landWhy`, which already exists for amphibious landings and silently replaced it. It is now `dealWhy`.
- **Performance.** Headless Europe, 10 years, seed 1, two runs each: 2.0 and 2.3 ms/day before, 2.7 and 2.2 after. That is within run-to-run noise. The new code runs only on clicks and in the existing four-monthly diplomacy turn, and stops early without a motive. No Chrome 8× run was made.
- **Limits.** AI trades only with direct neighbours. Several-province deals are limited to the chosen province and up to three connected ones. A price countered by a computer nation reveals its reserve to within its greed margin; the probing limit bounds this. The modal was checked in the browser (opening, offering, a refusal and the sell list), but an accepted player deal was tested through functions, not by clicking.


## Recovery, restoration and small-state prosperity (`b78bf04` → this build)

Six commits on `overhaul/13-pitches`: harness metrics (`1212122`), unrestricted land transfers (`150e423`), economic recovery (`e8e1b7d`), commercial capacity (`d636ceb`), stateless nations (`ab0e8d1`), rebel arsenals (`d3472e9`), and a final commit with the exile calibration, a path-search speed-up and documentation.

What is **in the code**, **in tests** and **observed in campaigns** is kept apart below.

### Why: what kept a defeated state trapped (measured, `tools/collapse.mjs`)
The probe takes Belarus (Europe, seed 1) down to two provinces with −600 gold, a 1,200-gold debt to the taker, one infantry unit, morale .08 and exhaustion .75, then logs every morale and ledger term monthly under four policies.
- **Reparations ignored the payer's means.** `payGold` pays nothing from a negative treasury, so every instalment was missed. The debt defaulted within about 7 months under every policy, which gave the creditor a cause for war. A rebel or the creditor then finished the state within 1.2–1.5 years. This was the main trap; income itself recovered quickly.
- **The debt morale penalty was a cliff**: the full 10 points as soon as gold fell below −max(30, 4 months' income), so a tiny deficit counted as bankruptcy.
- **The computer raised taxes whenever it was in debt**, lowering morale further, and **never built barracks**, so it could not rebuild an army where it needed one.
- **The collapse penalty (`vac`) always ran its full five years**, even after the state had stabilised.
- **Trade capacity was size-gated**: route slots were 1 + provinces/10 (at most 4), and yield was capped at 25% of the nation's own income.
- **The extinction exploit**: `checkCapitulation` deleted every debt when a nation died.

### What changed (in the code)
- **Land transfers** (`giveBlock`, `dealWhy`, `sellRead`, `buyRead`, `moveCapital`, `giveMove`, `provPicker`). Only ownership, control, land and peace are checked. Capitals, last provinces, whole countries and disconnected sets can be sold or given. The capital moves to the most populous core province. Judgement replaces the old rules: capital, split-country and sovereignty premiums; a whole-country sale only by a government in real distress, to a friend or kin, and never by a proud one. Buyers discount land far away or overseas. Computer governments never offer their capital unless their own valuation says so.
- **Economic recovery.**
  - Instalments come from the treasury or, when it is overdrawn, from the month's surplus.
  - Debt morale is graded (`debtStrain`).
  - `vac` ends early after a stable year.
  - `aiTax` weighs revenue against loyalty and caution, and computer nations build barracks.
  - Government loans (`loanReply`, `borrowReply`, `makeLoan`, `aiLoan`): the lender's spare gold, its read of the risk (`creditRisk`, misread by weaker governments) and its interest in the borrower set the rate or a refusal.
  - Restructuring (`restructReply`, `restructure`, `askRestructure`): the creditor stretches or defers a debt only when it expects to recover more than from a default, and charges for the wait. Nothing is forgiven by rule.
- **Commercial capacity** (`commerce`, `routeCap`, `prodBase`, `routeYield`, market fees in `tradeSteps`, industrial districts in `industrySteps`, `specWhy`, the build pipeline, `aiTrade`, `aiIndustry`). Route slots and yield come from ports, railway junctions, factories, passing trade and commercial districts, with one slot per 12 provinces. Yield is drawn from both partners' non-trade production, so trade cannot feed on itself, and is bounded by the partner's output. Commercial districts take fees from trade actually passing them. Industrial districts earn with iron and coal prices. The computer seeks routes and commercial investment by value and judgement instead of an 8% coin flip. The same rules apply to every size.
- **Stateless nations** (`goExile`, `exileMonth`, `exileQuarter`, `sponsorReply`, `exileOrganise`, `callUprising`, `uprisingRisk`, `aiExile`, `reviveNation`, `restoreByLand`, `exileFor`, `exilePanel`).
  - **Who goes into exile.** A nation whose homeland (core and original provinces) still follows it goes into exile. Starting support depends on how much of the homeland shares its identity, how long it stood, morale, and how it fell (a sale keeps 35% of the support a conquest would, a gift 45%), × 0.7 per earlier fall.
  - **What it keeps.** Its treasury, including a negative one. Debts and claims are suspended rather than deleted, so `debtMonth` skips them. It also keeps relations, memories, `ae`, exhaustion (decaying while abroad) and technology. Arsenals drop to a quarter.
  - **Support.** It moves toward what unrest in the homeland bears, minus what has settled, fades after 8 years abroad, and the movement dissolves below 5%. An exile changes the homeland only through paid organisers (like `sepAid`), so support cannot feed on itself. It can call only on a movement that has already made demands its rulers refused.
  - **Actions:**
    - sponsor: a stipend, a risk of discovery, and half of it owed back on return;
    - organise;
    - uprising: only where a movement already exists, with a risk from readiness, garrisons, the ruler's situation and the exile's own support; a failure costs support and cools the region;
    - buy land back through the ordinary `landReply`/`landDeal`.
  - **Restoration.** Revolts and civil wars in a homeland with a strong claim restore the exile instead of founding a new state. Restoration revives the same object with no founding grant and only the land won or bought.
  - **The player** can lead the movement after defeat (`G.exileP`; `isAI` excludes it) and governs again on restoration.
- **Rebel arsenals.** A breakaway region now takes the same population share of the parent's equipment as of its treasury (at most half), instead of a flat 15%.
- **Trade path search** (`tradeLandPath`, `trEdge`, `routeOpen`). The extra routes made path search the largest new cost, so it was made cheaper without changing results:
  - heap swaps use plain temporaries instead of array destructuring;
  - each province's static edge costs (distance over terrain, river crossings) are built once per map;
  - whether a controller blocks the pair is asked once per search.

  Byte-identical results were checked on 4-year Europe seed 1 and 5-year Europe seed 2. An open route is now re-planned yearly instead of every 180 days, and at once when it breaks. A route planned on day 0 was being re-planned the next month (`planAt||…` treated 0 as never), which is fixed with `??`.
- **Harness.**
  - `sim.mjs` reports rebellion, recovery-tier and concentration metrics, every exiled nation's outcome, and small-state earnings.
  - `collapse.mjs` is the probe described above.
  - `verify.mjs` now restarts the random stream that `rnd()` is bound to before each scenario. Before this, a scenario's outcome depended on how many draws earlier scenarios had made, which is how a borderline treaty test began failing when unrelated code changed.

### Checks (in tests)
`node tools/verify.mjs`: 139 scenarios pass. Before this work 121 passed; one existing assertion was changed on purpose (capital sales are now allowed).

New scenarios:
- capital sale moves the government;
- disconnected and large deals;
- whole-country sale refused by a comfortable seller and accepted by a desperate friend, with gold conserved;
- gifting the last province ends the state;
- loans, surplus payment and default;
- restructuring accepted and refused by the creditor's interest;
- recovery rules;
- trade capacity for a coastal and a landlocked small state;
- route yield bounds and no self-feeding;
- specialisation build, cost, duration and conquest refund;
- exile with suspended debts, and extinction without a following;
- **sell everything → buy back → sell again**: same nation, debts, `ae` and exhaustion kept, no founding grant, lower support after the second fall;
- uprisings: refused where the homeland movement has made no demands yet; premature against ready risk, failure cost, success at war with the holder;
- a homeland revolt restoring the exile, and a weak claim founding a new state;
- dissolution with debts removed, and save/load in exile;
- the player leading an exile and governing again;
- an open trade route kept month to month and re-planned only after a year.

### Browser check (in-app browser, hook build, Europe, Belgium)
I used the province panel's Sell land… and chose Whole country (the picker listed the capital and every province). Germany countered with 120 gold, which I accepted. The game-over dialog offered "Lead the movement in exile" (21% support after a sale). The exile panel showed how the state fell, support, the homeland held by Germany, treasury and the five actions, with the uprising disabled and its reason shown. Buy land back for Gent at 190 gold was accepted, and Belgium was restored with capital Gent, gold 246 → 56 and no army. A loan request to France was refused ("the repayments could not be carried") because the restored state had no income yet. The encyclopedia renders the new sections without undefined values, and the console had no errors.

### Campaigns (observed: Europe 40 y, Africa 30 y, World 20 y, seed 1, spectator, `--memory`)
All on the final build, against `b78bf04`; no errors; treasury drift 0 in every run. One seed per map, so single numbers are indicative, not statistically settled.

| | Europe 40 y | Africa 30 y | World 20 y |
|---|---|---|---|
| Revolts (before → after) | 65 → 68 | 33 → 40 | 27 → 37 |
| Revolts that restored an exile | 3 | 8 | 4 |
| Exiles formed / restored by buying land | 45 / 11 | 42 / 11 | 65 / 4 |
| Uprisings called by exiles (failed) | 3 (0) | 7 (0) | 4 (1) |
| Nations that collapsed (≥60% below peak) | 50 → 39 | 36 → 33 | 51 → 42 |
| … of them stabilised / partly recovered / back to 80% of peak | 24/14/1 → 25/13/5 | 12/10/1 → 12/11/2 | 31/24/3 → 15/12/1 |
| … of them died | 54 → 26 | 31 → 19 | 48 → 54 |
| Rebel states alive after 5 / 10 years | 37/54, 17/38 → 47/58, 40/51 | 23/28, 14/22 → 17/30, 11/23 | 16/20, 8/10 → 23/27, 12/14 |
| Largest nation's share of provinces (start → end) | .243 → .179 vs .242 → .134 | .074 → .079 vs .074 → .062 | .168 → .104 vs .168 → .095 |
| Government loans / restructurings | 36 / 113 | 15 / 80 | 36 / 134 |
| Land deals | 58 → 115 | 52 → 110 | 72 → 144 (2 whole-country sales) |

What this shows and does not show:
- **Recovery is possible and usually partial.** In Europe 5 collapsed states regained 80% of their peak, against 1 before. Most that survived only stabilised or partly recovered. In the World run fewer collapsed states recovered than before. Campaigns diverge early, so this is not evidence of a decline.
- **Restoration is uncommon.** In Europe 39 nations went into exile and 12 were ever restored (Liechtenstein fell three times and returned twice, each time with lower support). Of the 39, 8 were alive at the end, 26 were still in exile and the rest had dissolved. Restorations came mostly by buying back a province, rarely by uprising.
- **Revolts are at the baseline level.** An earlier draft of the exile let support feed itself through the homeland's unrest. It produced 88–95 revolts in Europe and 41–46 restorations by revolt, an artefact rather than a feature. Exiles now influence the homeland only through paid organisers, and can only call on a movement whose demands were refused. With these two corrections revolts returned to close to the baseline.
- **Small states.** No state of 1–5 provinces reached the top 20 by income in these runs. The best were rank 28–54: Hesvelen (Africa, 4 provinces, income 220, about a fifth from trade) and Syria (World, 5 provinces, 345, a third from trade and tolls). Small states are richer per province than before, but the large states use the same rules with more ports and factories. The ceiling is real but rarely reached by the computer.
- **Armies are larger** (Europe ends with 435 divisions against 316) because nations have more income from trade and recover from debt. This is also the main source of the extra simulation time.


### Performance
Headless (Node, same machine, runs alternated, nothing else running):

| Run | Baseline | This build |
|---|---|---|
| Europe 15 y, ms per day (two pairs) | 2.90, 2.85 | 3.27, 3.98 |
| Europe 15 y, ms per month turn | 41.6, 41.0 | 49.9, 60.9 |
| Europe 15 y, p95 month turn | 76, 73 | 100, 117 |
| Europe 40 y, ms per day | 3.8 | 7.2 |
| Africa 30 y, ms per day | 4.3 | 5.2 |
| World 20 y, ms per day | 8.3 | 11.8 |
| World 3 y, total CPU profile | 8.7 s | 9.1 s |

A CPU profile of the 40-year Europe run grows from 53 s to 76 s. About 2.2 s of that is trade path search, which was 4–5× its old cost before the changes above. Most of the rest is the ordinary military code (daily army steps, navies, pathfinding, army strength), which grows with the larger armies of a richer world. No function dominates the increase. Peak heap was lower in all three campaigns (Europe 103 → 61 MB).

Real Chrome 8× (`tools/perf.mjs`, World, fog on, France, 2 years in, 12 s, 1280×720, throwaway profile, one browser at a time, three paired runs):
- Frame rate 53–60 fps against 58–60, no long tasks, p95 frame interval 17 ms in both.
- Month stalls (a day taking over 150 ms) 0 in every run of this build, against 4 in each baseline run. The worst date gap was 87 ms against 542 ms.
- **Days per second** were 12.5 and 13.2 against 17.8 and 18.2. The harness answers a question to the player after 1 second, and the per-day script cost is the same (7.6–8.0 against 7.7 ms). Excluding the time a question was on screen, this build runs 30–31 days/s against 25–26.
  - The difference comes from the campaign. In this build's seeded campaign France is at war with Suriname by year 2, and the existing peace-offer window (unchanged code) asks every month.
  - Over the 2-year setup both builds put a similar number of questions to the player: 15 against 18, 3 of them the new trade proposals.
- The machine had about 0.5–1 GB of free memory (8 GB total, the user's Edge windows open). Two runs stopped at the harness's 300 MB safety limit, so only the speed-8 scenario was measured. Pan and zoom at 8× were not compared.

### Limits
- **Not tuned to targets.** Nothing guarantees recovery or restoration. Both depend on income base, neighbours, creditors' interest and the homeland's unrest, so most collapses end at stabilisation or worse.
- **Small-state prosperity is possible but rare in practice.** The computer does not plan long-term commercial strategies. It takes routes and commercial investment by value when they come up.
- **Simplifications in exile.**
  - An exile has no army, fleet or diplomacy beyond sponsorship, organising, uprisings and buy-back. It cannot ally, declare war or sign treaties.
  - Its relations and memories are kept but not changed while abroad.
  - A sponsor's support is one stipend, not military aid.
- **The player in exile.** Exile was checked in the browser through a sale and a buy-back. An uprising was tested through functions, not by clicking.
- **Performance.** The simulation per day is 15–90% slower than `b78bf04` depending on map and length. Most of this comes from larger armies and more trade routes, not from one hot spot. At 8× the game kept a steady frame rate and had no month stalls. The longest browser session measured was 12 s at year 2. A long session at 8× late in a campaign was not measured, because the machine had too little free memory.
- **Campaign evidence** is one seed per map. Differences of a few nations between runs are within the spread of divergent campaigns.

### Phase checklist
- [x] Harness metrics and baseline (`1212122`)
- [x] Unrestricted voluntary transfers (`150e423`)
- [x] Economic recovery: graded debt strain, surplus payment, loans, restructuring (`e8e1b7d`)
- [x] Commercial capacity and specialisation (`d636ceb`)
- [x] Stateless nations and restoration (`ab0e8d1`)
- [x] Rebel arsenals (`d3472e9`)
- [x] Exile calibration, path-search speed-up, manual, equality table, campaigns and browser checks (this commit)

## Performance, small-state prosperity and geopolitical verification (`ca20711` → this build)

The evidence below is kept in three groups: what is **in the code**, what was **shown in controlled scenarios** (`tools/verify.mjs`, `tools/smallstate.mjs`) and what was **seen in campaigns** (`tools/sim.mjs`, one seed per map).

### Performance (`de4e5d0`, which preserves behaviour exactly)
- **Profile.** In a 40-year Europe campaign, `ca20711` used 113 s of CPU against 77 s for `b78bf04`. The growth came from several places:
  - trade route planning: `routePlan` 6.4 → 11.8 s, of which the land path search went 4.9 → 8.3 s;
  - inlined military code in `daySteps`: +4.5 s;
  - `divsAt` called from `sepMonth`: +1.3 s;
  - `sepMonth` itself: +1.6 s.

  The world had also grown: 414 divisions against 267 at year 40, more nations and more routes. Most of the regression is genuine extra complexity rather than one inefficient spot.
- **In the code:**
  - The trade A\* search stops once the next node's estimated cost passes the cost limit. This is safe because the heuristic is consistent.
  - The search caches its heuristic per node and keeps neighbour lists with the edge cache.
  - `routeOpen` skips repeated owners along a route.
  - `sepMonth` uses the garrison index instead of scanning divisions.
  - The per-division daily loop is a plain function that can resume where it paused.
  - The recruitment queue no longer allocates a new list every day.
- **Measured:**
  - **Identical outcomes.** Every comparison ended in the same final state hash as `ca20711`. `tools/pairbench.mjs` also hashed both worlds every 30 days and found no difference, including over years 26–29 after a 25-year lead-in.
  - **40-year Europe, separate processes:**
    - 6.33 → 5.76 ms/day;
    - month turns 95.5 → 86.3 ms;
    - worst day 1232 → 424 ms.
  - **Paired, lockstep in one process:**
    - years 9–11: time ratio 0.93, month turns 68.6 → 61.5 ms, worst day 206 → 127 ms;
    - mature years 26–29: ratio 0.94, with no gain in month turns.
- **Browser, 8×, Europe, France, against `ca20711`.** One run per build, on a machine with only 450–650 MB of free memory and heavy paging. The worlds diverge, so this compares typical play, not identical states.

  | Campaign | Build | days/s | fps | longest frame interval |
  |---|---|---|---|---|
  | Early (year 1) | `ca20711` | 12.0 | 41.6 | 900 ms |
  | Early (year 1) | this build | 12.4 | 56.2 | 50 ms |
  | Mature (year 15) | `ca20711` | 13.2 | 50 | — |
  | Mature (year 15) | this build | 16.1 | 53.3 | — |

  Panning at 8× in the mature campaign gave 11.5 against 15.8 days/s, with about 40 fps in both builds. Isolated stalls of 0.5–1 s occur in both builds; they line up with page-ins, not with game code. The date gap's 95th percentile is 54–100 ms in both. Heap is 23–30 MB in both.
- **Conclusion.** About 6–9% of the simulation cost was recovered without changing the game, and the worst stalls of month turns are gone. The rest of the slowdown against `b78bf04` is the larger, busier world, which I did not cut down. **The regression is not fully resolved in headless ms/day.** In the browser at 8× the date keeps pace no worse than `ca20711` in these runs.

### Small-state prosperity (`1ac725a`)
- **In the code:**
  - **Ports of call.** A sea route shares part of its goods (`TRADE.call`) with the commercial harbours along the sea zones it crosses.
  - **Goods handled for others.** Goods of other nations passing through a nation's commercial provinces raise its trade base by `TRADE.hand`×√(goods). This works for land states too.
  - **Route acceptance by earnings.** A trading nation accepts a route if the route earns it something. It refuses only when the route would take its last free slot for less than half its average route. Size no longer decides acceptance.
  - **The AI looks wider for partners.** It considers the 24 largest economies with sea access.
  - **Building reserves scale with spending,** so a small treasury can still build.
  - **Commercial states keep leaner armies in peacetime.**
  - **Soldiers eat.** A hungry state at peace stands troops down, and recruits no more than its food can feed.
  - **Credit risk.** A borrower much stronger than its lender, and not its ally, is read as a riskier debtor, because it could cancel the debt by war.
  - **The AI lends idle wealth** (`aiLend`).

  These rules apply to every nation and give no bonus for size. A first calibration raised world income by 27% after 10 years. It was moderated to about +6% (trade +12%, tolls +16%).
- **Scenarios (Europe, seed 1, 20 years):**

  | State | Policy | Income | Rank | Outcome |
  |---|---|---|---|---|
  | Malta, before | AI | — | — | A one-division army cost 8 against 5 tax. Later it raised 11 units and starved (population 205 → 115). |
  | Malta | AI | 5 → 37 | ~56/94 | Population stable, 4.8k gold hoarded. It never lends: it has no allies or neighbours. |
  | Malta | skilled, no army | 57 (excluding loan receipts) | 47 | 16k treasury, owed 29k. |
  | Luxembourg (landlocked) | AI | 36 | 43 | Rank reached by year 4, then **conquered** by about year 5: a failure case. |

  At the start the top-20 income threshold is 84, rising to 225–460 by year 20.
- **Campaigns:**
  - Small commercial states earn well: Serbia (1 province, 76 a month, mostly trade and tolls) and Free Turkey (2 provinces, 93).
  - **No state with three provinces or fewer reached the world's top 20 income.** "Extraordinarily wealthy" is possible in relative terms (top half, large treasuries), but it was not seen at the very top.

### Rebellions and civil wars (`939d771`)
- **Evidence, 40-year Europe, `ca20711`:**
  - 68 revolts, median 3 provinces, largest 10 (16% of the parent);
  - **no civil wars.**

  Instrumentation showed why. National average morale below 30% happened 5 times in 25 years, and only 3 times together with the required strain. Broad regional despair was common, but 71 of 84 such checks fell during a war, which the rule did not count.
- **In the code.** A civil war can now also start when a region holding 40% or more of the people is below 30% morale while the state is at war, worn out, under debt strain or without its capital. This path is slower (10% per check, against 25% for national despair). The other limits are unchanged: 16 or more provinces, a seat far from the capital, a group of at least 4, at most 45% of provinces, one civil war per ten years. Small revolts are untouched.
- **Scenario.** A broad disaffected region rises against a state at war. The same region at peace and solvent does not rise. The size of the rising is bounded.
- **Campaigns:**
  - **Europe, 40 years:** 60 revolts and 3 civil wars.
    - Germany lost the Republic of Paris: 32 provinces, peaking at 50. After 5 years it held 36 against Germany's 69.
    - Ukraine lost Rostov, which grew from 8 to 35 provinces while Ukraine fell to 2.
    - Poland lost Kyiv: 19 provinces, 44% of Poland.
    - 27 of 41 new states were alive after 10 years.
    - The largest nation's share of land fell from 22% to 12%.
  - **World, 30 years:** 32 revolts and 7 civil wars, against 47 revolts and none before the change.
    - Chile lost Córdoba: 22 provinces with 37 defecting units, peaking at 38.
    - Thailand lost Guangzhou, from 10 provinces to a peak of 26.
    - Ethiopia lost Khartoum: 20 provinces.
    - Bolivia lost São Paulo: 10 provinces.

    There were no errors and treasury drift was 0. The top-5 share of land was 0.30, against 0.31 before.
- **Organic decline.** Empires shrank and fragmented through civil war, revolts and conquest, with no scripted collapse. Organisations rose and fell in membership; the World run ended with 18 organisations.

### Defeat, features and saves
Military rules, surrender and occupation are unchanged. The new rules apply equally to the player and the AI, apart from AI choices such as lending and army leanness. New state fields are created on demand, so older saves load. The regression suite passes 145 of 145, with 6 new scenarios.

### Limitations
- **The ledger counts loan principal repaid as income,** so a heavy lender's income figure is inflated. `tools/smallstate.mjs` reports income both with and without loan receipts.
- **AI Malta hoards gold:** it has no one nearby it trusts enough to lend to.
- **One seed per map,** and one browser run per build on a machine short of memory.
- **Debt-motivated war is rare.** `debtMotive` adds the value of a cancelled debt to a conquest plan against the creditor only when repayments are crushing (strain or service above ~15% of income), the odds are favourable, and the ruler's honour and caution do not resist; it also pays a trust cost. No debt war occurred in 10-year Europe or World runs (seed 1).

### Phase checklist
- [x] Profile and exact optimisations (`de4e5d0`)
- [x] Small-state commerce, credit, fed armies (`1ac725a`)
- [x] Civil war from broad regional crisis (`939d771`)
- [x] World and browser verification, this record (this commit)


### Paid military service and debt-motivated war
- **Debt war** (`debtMotive`, a term in `coaConquest`): a debtor with crushing repayments adds the value of a cancelled debt to a winnable conquest plan against its creditor, less a trust cost; honour and caution resist. Rare by design: none in 10-year Europe and World runs.
- **Paid military service** replaces an earlier manpower-sale draft. A client at war hires a provider that joins the client's war on its side and commands its own army. Terms: target, 6/12/24 months, upfront and/or monthly. Both player and AI propose, counter, accept and breach through the same functions (`mercWhy`, `mercQuote`, `mercReply`, `mercSign`, `mercMonth`, `mercEnd`). Details are in the encyclopedia entry *Paid military service*.
  - **Existing diplomacy comes first:** nothing is charged that an alliance, guarantee, league, federation or subject tie already owes; federation leave, truces, friends on the other side, and a provider's other contracts are respected; a provider with a contract cannot ally with or guarantee its target.
  - **Breach:** refund of the unserved upfront plus 25%, or arrears plus 25% of the rest, as a debt; a cause for war, a lasting grievance and a two-year bar.
  - **Cost control:** no search of the world. Clients look at their own wars; providers at existing wars whose side is in need (`warNeed`, cached monthly); a failed search is not repeated for 45–60 days; a refused pair waits months.
  - **Evidence:** `tools/verify.mjs` 156 of 156 (8 new scenarios: refusals, money and war participation, term and peace, provider breach, client default, pricing and counters, AI initiative, save round trip and old save). 10-year campaigns, seed 1: Europe 5 contracts (3 completed, 2 provider breaches); World 25–28 (about 21 completed, 7 breaches); treasury drift 0; World 10.3–10.9 ms/day against 9.8–11.2 for the build before (machine noise about 10%).
  - **A first version of the AI search cost about 25% of World time** (a scan of every division per quote, and pricing wars that needed no help); both were removed.


## Interest-free loans and foreign investment

### What changed
- **No interest anywhere.** `loanReply` returns the principal and an equal monthly instalment; there is no rate, percentage fee, late surcharge or stretch surcharge. Restructuring (`restructReply`) no longer adds anything to the debt for the wait; the creditor weighs only the chance of recovering the principal. `lendInterest`, rate negotiation, the rate input in the loan window and the rate in every message are gone. Reparations and the 25% breach penalty of a paid-service contract are unchanged (they are not loans).
- **Lending still pays the lender, in another way.** With no interest, a lender's value is the tie to the borrower (`lendTies`: alliance or bloc, overlordship, a common enemy, relations, kinship, trade partners it would lose, a neighbour in trouble) less the expected loss (`creditRisk`, scaled by caution) and the years its gold is tied up. A stranger refuses; an ally, partner or neighbour in need is lent to. The old random gate on `aiLend` was removed, so a lender acts when a real reason exists. `borrowReply` no longer prices a rate: a borrower takes credit it needs and can carry.
- **Older saves.** `SAVE_VER` is 4. `migrateLoans` (run by `migrateSave`) rebuilds the principal of an interest-bearing loan from its instalment and term (preferring a round sum), counts everything repaid so far against the principal, and keeps only what remains of it. A loan already repaid beyond its principal is cleared. It is idempotent and never raises a balance.
- **Foreign investment** (`G.invs`, `INV_*`, the block after `aiLoan` in `index.html`). A government pays for 1 to 3 civilian factories in another country, for 5, 10 or 20 years, and takes 10% to 80% of what each factory actually earns.
  - The cost goes into the host's ordinary construction queue (`G.builds` entries tagged `inv`); the host keeps the land and the factory. The claim starts when the factory is finished.
  - Each month, after the industry pass credits the host (`n.civGold`), `invMonth` moves the agreed share of each factory's own earnings (`invEarn`, the same formula the industry pass uses, including the industrial-district bonus) from host to investor through `addGold` (ledger keys `invest`, `invret`). The sum paid out can never exceed what the host was credited for its factories that month, so no gold is created and the treasury invariant holds.
  - Ends: term over (host keeps the factory); occupation pays nothing meanwhile; destruction (bombing, earthquake) or a changed owner ends it, except that an investor which takes the province owns the factory outright; war between investor and host ends it (a grievance is remembered); a host or investor that dies ends it. A province lost before the factory is finished refunds half to the investor.
  - The old random event "Foreign investors" no longer takes a slice of income: accepting gives a factory whose earnings are shared 50% with private investors for ten years (`inv: -1`; the share leaves the economy).
- **Both sides price the same quote** (`invQuote`): the investor's hurdle (`invHurdle`: more with free factory space at home, with caution, less with greed or a real tie) and the risk it reads (`invRisk`, a yearly chance of losing the claim: war, despair, morale, a small host, a stronger hostile neighbour, past seizures); the host's need for capital (`invNeed`: dear when short of gold, at war, in despair, arming). A deal exists only if the investor's least share is below the host's greatest. Size confers nothing: a full country with idle gold goes abroad because it has nothing better to build; one with free space needs a high return.
- **Computer behaviour** (`aiInvest`, from `aiDiplo`): one pass a month (`invMarket`) lists governments with idle gold and those short of capital; `aiInvest` dismisses most with a lookup and prices at most six partners. Proposals to the player (`invProposeToPlayer`) come only if the player could accept, and not twice within 540 days from the same government. An investor with money at stake in a target counts that against a conquest plan (`invAtRisk`). The commerce share that leans a government's army (`cs`) counts investment returns.
- **Interface.** Nation panel: Offer investment… and Seek investment…; Diplomacy tab: Foreign investment; Industry tab: shows what is paid to or received from foreign investors; encyclopedia: *Loans and restructuring* rewritten, new *Foreign investment*; `tools/EQUALITY.md` rows added.

### Evidence
- `tools/verify.mjs`: **168 of 168** (156 before; 12 new scenarios): interest gone for every term, principal-only repayment and exact books; conversion of old saves (fresh, part-repaid, over-repaid, reparations untouched, idempotent); lending needs a reason (stranger refuses, ally lends, defaulter refused, idle treasury still lends); investment accounting through the construction queue; share of real earnings with a balanced ledger and the proceeds bound; occupation, changed owner, investor takes the province, destruction, war, dead host, expiry; profitable, unprofitable and lost outcomes; exploits (self, enemy, bad shares, poor investor, foreign-ownership cap, a swap of stakes); AI deals and non-deals (flush host, poor investor, war, hostile pair, plotting pair, domestic alternative, caution, war risk); proposals to the player not repeated; save/load with construction in flight; the event.
- `tools/uismoke.mjs` (real Chrome): the invest, seek, borrow and lend windows, the buttons on the nation panel, the Diplomacy list, four months running, no script errors.
- 10-year campaigns, seed 1, before to after: **Europe** loans 34 to 75, restructures 30 to 21, 24 investment agreements (49 stakes live at the end; 15 lost, 6 of them to war between the pair); **World** loans 185 to 250, restructures 51 to 56, 44 agreements (63 live; 26 ended: 10 because the investor itself died, 11 host lost, 5 war). Treasury drift 0 in all. Among the investors are one- to four-province states (Malta, Belgium, Denmark, Taiwan) and 20 to 50-province ones. Measured loss rate of a stake: 0.01 to 0.12 a year depending on the run, against a mean predicted 0.04 to 0.06 (`tools/invprobe.mjs`).
- **Performance.** Headless, 10 years, 4 runs each, ms per day: Europe original 3.60, new 3.46, new with `aiInvest` stubbed 3.59; World 9.85, 9.79, 8.88. Run-to-run spread on this machine is about 15%, larger than any difference. Function timers (`tools/invcost.mjs`, World 10 years, with timer overhead): `aiInvest` including its monthly market pass 0.38 ms/day of about 10.5 (under 4%), `aiLend` 0.09, `loanReply` 0.08, `invMonth` 0.007. A first version cost three times as much (a sort that recomputed despair, repeated quotes); it was fixed with monthly cached figures and cheap bounds before any pricing. Real Chrome at 8× (`tools/perf.mjs`, World, 3 years, 12 s samples, three samples each): speed8 12.4/12.8/12.0 days a second against 12.4/12.7/19.2 for the original (the 19.2 is an outlier); fps 56.8/51.4/48.8 against 59.2/56.3/48.5; panning at 8× 10.1/10.4/10.2 against 13.6/11.1/10.9 days a second, fps 40.6/34.4/41.2 against 51.5/42.2/35.6. Private memory 639 to 729 MB against 630 to 689 MB, sampled JS heap 34 to 39 MB against 26 to 29 MB. The samples overlap, but the new build is not demonstrably equal: panning at 8× may be a little slower and the sampled heap a few MB higher. Not isolated further.

### Limitations
- A stake is lost if the province changes hands for any reason other than the investor taking it, including a voluntary sale or gift by the host; there is no inheritance by a successor state, and none when the investor itself is annexed (the host then keeps the factory).
- Investor and host are not asked about a stake at war time: war between them ends it. As with debts, this gives a host a motive to fight its investor; nothing in the AI weighs that motive yet (honour and the loss of trust apply as for any war).
- Hosts choose the sites; an investor cannot name a province. Early buy-out, resale of a claim and renegotiation are not offered.
- Agreements are limited to civilian factories, with at most two to a province and three to an agreement.
- AI pricing of risk is a fit to the measured loss rate in these campaigns (Europe, World), not an independent forecast; the real rate differs between runs by a factor of ten.
- One seed per map was used for the long runs and one machine for the browser run.


## Pending requests and war endings (branch `fix/diplomacy-freedom-war-endings`, from `3a5a27f`)

### Diplomatic interface: root cause and fix
- **Root cause.** One window (`#modal`) served every question. To let the player look at a country, a link inside it moved the window aside ("peek") but at the same time set `$('game').inert = true`, which switched off every button, tab and panel in the game screen; only the map and a read-only country card still worked. Escape, and a click outside the window, *answered* the question (they ran the first button, usually Decline or Refuse), and `modal()` queued any new window behind the open one, so anything the player opened while a request stood was invisible.
- **Fix: one mechanism for every window.** A window can be **set aside** (`dockModal`): its contents (DOM nodes, typed amounts, chosen terms) are moved intact into a small tray under the top bar and the whole game stays usable. `undock` puts them back exactly. Set aside by the *Set aside* button, Escape, a click outside, or a country name in the window. `modal()`, the queue and every existing caller are unchanged; a window opened while another is in the tray shows at once. There is no longer any `inert`, `peek` or `peeking` code.
- **Decisions.** A window is a *decision* (`modalCur.decision`) when `G.pending` is set for it, or when its title is one of the requests that do not set `G.pending` (`ASK_TITLE`: calls to war, vassal and federation requests, coalition and support invitations, and so on). Escape and a click outside **set a decision aside, never answer it**. Ordinary windows still close with Escape.
- **Time.** `held()` (modal showing, or a decision waiting in the tray) replaces `$('modal').hidden` in the frame loop; it is two property reads. The speed buttons and Space refuse to start time while a decision waits ("A request is waiting for your answer"). `syncSpeed` shows pause.
- **Safety.** Setting aside, reopening and using other panels answer nothing, duplicate nothing and overwrite nothing: the same window object is shown again. Answers still run the original handlers, which re-check their conditions (`valid()`, `atWar`, `sign()` and so on). `resetModals()` clears the tray on load, new game and return to the menu. Fog of war is untouched (the country card and nation panel use the existing fog rules).
- **Not done.** A reopened offer whose circumstances changed is not redrawn; its handler simply does nothing or refuses with a message.

### War endings: audit
- **Method.** `tools/warends.mjs` records every removal of a nation from a war's side with the chain of functions that caused it, checks the invariant "removed only if dead, or no live opponent it still fights", and tallies how wars end. Europe 8 years and World 6 and 8 years (seed 1): **no nation left a war while it still had a live opponent it fought**, in about 1,000 removals; every removal came from `aiPeaceTalks > makePeace` (negotiated or white peace) or `checkCapitulation > makePeace`; no war ended by time. The 13-pitch design (pair-wise `w.sep`, `boundGroup`, `pruneWar`) holds.
- **Confirmed bug: premature capitulation.** `checkCapitulation` spared a nation that had lost its capital and under 22% of its people's land only if supplied forces *next to the capital* could retake it. Armies elsewhere, supplies and strength were ignored. In World (`tools/capprobe.mjs`) nations capitulated with large forces still in the field: Egypt after 29 days with 8 armies (3 ready), 4,400 strength against 9,500 and 17,800 gold; Senegal after 15 days with 5 armies at 7,400 strength against 14,200; Mozambique with 7 supplied armies.
- **Fix.** `canResist(id)`: a nation does not capitulate while its supplied, organised land armies (`fieldForce`: supply at least `lowSup`, organisation at least 35%, fleets and broken armies excluded) are worth at least `RULES.resist` (25%) of the combined strength of its enemies. Its government still judges peace like any other (`aiPeaceTalks`), so wars are not made endless; once the armies are broken, cut off or too weak it capitulates as before. Same rule for player and computer; it runs only for nations already at the capitulation threshold, every five days.
- **Intentional endings kept:** negotiated peace and separate peace (an independent ally or coalition leader ending its own war ends nobody else's); capitulation; a binding peace by an overlord (vassal, protectorate) or by a federation leader for its members; destruction of a nation; a paid-service contract ending (the provider stops fighting its foe; the client's war goes on); federal defiance and secession (a member leaves a leader's war at a cost).
- **Explanations.** `exitReason`/`warNote`: when a war you fought in ends, or you are taken out of one that continues, the Log now says which of: peace you made, your capitulation or the enemy's, a binding peace by your overlord or federation leader (naming them), a destroyed nation, a contract ending, or nobody left that you were fighting; and who the war continues between. A subject bound by its overlord's peace is also told when it stays at war with others.

### Evidence
- `tools/verify.mjs`: **173 of 173** (168 before; 5 new scenarios: coalition leader's peace leaves every other pair fighting; vassal bound by its overlord's peace and told why; player left out of a continuing war; destroyed enemy named; capitulation held back by a supplied army and resumed when it is unsupplied).
- `tools/uipending.mjs` (real Chrome, real mouse and key events through the DevTools protocol, 37 checks): a call to war; Escape and click-outside set it aside; real clicks on tabs, map modes, zoom, the map, search and the enemy's card and nation panel; speed buttons and Space do not start time; the date stays fixed; Reopen restores identical contents; following a country link sets it aside; Join the war answers once and leaves nothing in the tray; a loan draft keeps its typed amount; an ordinary window still closes with Escape; a peace offer is set aside, reopened and not declined by Escape; no script errors.
- `tools/uismoke.mjs` still passes.

### Performance (real Chrome on the development machine, World, seed 1, 3 years, fog on, 12 s samples)
Method. `tools/perf.mjs` (windowless Chrome on the real GPU, Intel Iris Xe) against a checkout of `3a5a27f` (`ref`). Two comparisons were made. (1) `work` against `ref`: the shipped build; its campaigns differ from `ref` after the capitulation change (more wars alive at day 1095: 4 against 2), so this mixes code and game content. (2) `variant` against `ref`: the shipped build with only the capitulation rule switched off. `tools/sim.mjs` (4 years Europe, seed 1) gave **identical results for `ref` and `variant` on all 16 metric groups, including the full AI decision tally**, so the new code is simulation-neutral, and the browser runs of `variant` and `ref` play the same campaign. Runs alternated in order to cancel drift. The machine is short of memory (about 450 MB free with the browser running) and the harness aborts a sample below 300 MB, which cost several samples of the later builds.
- **work against ref** (first alternating run, one sample each, ref then work): speed 8× 58.8 against 59.9 fps, 13.3 days/s both; panning paused 55.3 against 59.9; panning at 8× 50.1 against 55.4 fps (12.2 against 13.0 days/s); zooming at 8× 37.7 against 40.4. Two more samples each (work, ref, ref, work): speed 8× 49.4 / 53.2 (work) against 55.4 / 58.8 (ref); panning at 8× 46.3 / 48.8 against 52.1 / 53.0; zooming at 8× 37.2 against 38.8 / 41.9. **Inconclusive**: the ranges overlap and each build has both the best and the worst samples; I cannot separate any difference from this machine's noise.
- **variant against ref** (same campaign, all runs pooled, alternating order): speed 8× median 56.1 fps (n=4, range 53.8–57.5) against 57.9 (n=10, range 40.6–59); panning at 8× median 45.3 (n=6, range 25.2–52.5) against 45.6 (n=11, range 32.9–52.6); days/s 13.2 against 13.2 and 12.3 against 12.0; p99 frame interval 33.9 against 33.4 and 50.0 against 49.9; sampled JS heap median 30.1 against 29.4 MB and 31.9 against 33.0 MB; browser private memory 650–770 MB in both. **No systematic difference.** Worst single frames (max interval, ms) are noisier than any difference: the median of the maxima was higher for `variant` (567 against 216 at 8×, n=4) but `ref` itself had samples of 1,033 and 1,100 ms; I cannot say the tail is unchanged, only that I could not show it worse.
- **Pending-request interaction** (`tools/uiperf.mjs`, World, 40 cycles of: call to war appears, country link followed, tabs switched, request reopened, refused; frames timed in the page): ref 930 frames, interval p50 16.7, p95 19.6, p99 33.8, 8 frames over 34 ms, heap 15.7 to 16.5 MB; work 947 frames, p50 16.7, p95 17.2, p99 33.6, 6 over; reversed order: work p95 21.3, p99 50.4, 15 over; ref p95 19.2, p99 49.8, 10 over (each run also had one multi-second machine stall in both builds). No growth in heap from opening and setting aside windows.
- **Why nothing should differ:** the frame loop gains one `held()` call in place of `$('modal').hidden`; the peek paths in pointer handling were removed; layout runs `placeDock` with the existing 250 ms `layoutGame` (two style writes). The war changes run on events (a peace, a nation leaving) and, for capitulation, only for nations already at the capitulation threshold every five days.
- **Not measured:** monthly-turn stalls separately from the day cadence, Europe in real Chrome, and any machine other than this one. The tail (worst-frame) comparison is not settled.

### Limitations
- A request set aside is a window like any other: it is not redrawn if the world changes while it waits; answering re-checks it.
- The capitulation threshold (25% of enemy strength) is a judgement, not measured against campaigns beyond the Europe and World runs above; the fix removes the confirmed cases (supplied armies of half the enemy's strength capitulating at once), it does not claim every capitulation is now ideal.
- The call to war (and similar windows that do not set `G.pending`) is recognised by its title (`ASK_TITLE`); a new request type needs adding there or must set `G.pending`.
- `tools/trace.mjs` (bit-exact state comparison) reports a difference at day 0 even for a build compared with itself on this machine; equality was shown with `tools/sim.mjs` metrics instead.

### Follow-up: date-pacing investigation (no code change)
Reported: dates freeze and advance unevenly in the build at `3d2b678`. A date freeze is the monthly turn: the date waits until it finishes, in slices of 4 to 12 ms per frame, so freeze length is the month's cost divided by the slice budget.
- **Reproduced once, in one campaign.** World, seed 1, 8 years, 30 s at 8×: shipped build 6 month stalls (worst date gap 2,141 ms, worst frame 1,433 ms); same campaign with the capitulation rule switched off ("variant", identical to the baseline's world): 0 stalls, worst gap 118 ms. Month-turn cost in Chrome (`tools/monthcost.mjs`, 12 months): baseline 142 to 165 ms median, shipped 201 to 275 ms. A second shipped-build run had 8 month stalls (worst gap 656 ms) with smooth frames.
- **Not the new code.** CPU profiles of both: `canResist` 0 ms, `checkCapitulation` 57 against 52 ms, layout and modal cost equal (`tools/modalcost.mjs`: opening a window 0.2 ms in both). The extra month cost is spread evenly over every AI function (securityCalc, aiOutlook, seenArmyPower and so on, each about 35% more), which means a heavier world state (578 armies, 187 fleets, 9 wars at the sample date against 515, 166 and 4), not a hot spot.
- **Identical saves give identical pacing** (`tools/savecmp.mjs`: one Chrome profile, one 8-year World save loaded by each build, 40 s at 8×): ref, variant and work 28 to 29 month freezes each, date gap p95 53 ms and p99 510 to 570 ms in all; days/s 21.4 / 21.0 / 20.7. Europe at 4× from a save: ref and work p50 gap 100 ms, 4 to 5 freezes of about 300 ms each; one run of the shipped build had a single 3.2 s stall (frame max 3,182 ms), not repeated in the second run; the machine was short of memory.
- **Headless, four seeds, 8 years, World:** ms per day 8.0 to 9.2 (baseline) against 7.6 to 9.2 (shipped); month p95 187 to 229 against 168 to 236. No systematic difference.
- **Conclusion.** Nothing in the interface, notification or capitulation code was found to cost time. The one reproduced worsening follows a different campaign state, which the capitulation rule can produce (fewer nations destroyed, more armies alive), and it appeared in one campaign of two tried (World seed 1 yes; headless seeds 1 to 4 no). It is not proven that the rule makes worlds heavier in general, and it is not proven that it does not. Open: whether the player's own save hits a heavy state.
- **Turn steps are already fine-grained** (`tools/stepcost.mjs`, 200 days of an 8-year World campaign): no uninterruptible step over 25 ms in either build, so a date freeze is the month's total work spread over frames, not one long step. Giving a long turn a larger share of each frame (tried: 24 ms after 4 frames) did not shorten freezes on a saved 8-year World game (stalled time 16.9 s and 18.1 s against 15.1 s and 16.4 s for the baseline in 40 s) and was reverted.
- **Capitulation rule switched off by default** (`RULES.resistOn:false`) after the player still saw freezes with it on. The surviving-army rule (`canResist`) and its test remain; set `resistOn:true` to enable it. Interface and war-ending explanations are unchanged.
- **Freeze log** (`index.html?diag`): when the date waits over 250 ms, a box shows how long, how much of it was simulation, frames, slowest frame, heap, wars and divisions. First headless 3-year World run showed single frames of 0.4 to 2.4 s with only about 10 ms of simulation in them, which points at the page being stalled outside the simulation (memory pressure or garbage collection) in those cases, not the month turn. Needs a run on the player's own machine to confirm.
- **Capitulation rule back on** (`RULES.resistOn:true`). Same 8-year World save, 30 s at 8×, baseline against this build, two runs each: days/s 18.3 and 19.5 against 18.5 and 18.3; stalled time 13.3 s and 12.0 s against 13.1 s and 13.3 s; date gap p95 60 to 82 ms against 70 to 81 ms. Within run-to-run noise. The player's own freeze log showed single ~800 ms frames with under 12 ms of simulation, which is not the game's turn; compare `?diag` on `/index.html` and `/baseline/index.html` to see whether the old version does the same on that machine.

## Territory preview and map selection (branch `fix/diplomacy-freedom-war-endings`)
Baseline: tag `baseline-pre-territory-ui` = `6583280`.

### What it is
One shared layer (`TERRITORY PREVIEW AND MAP SELECTION` in `index.html`) used by every territorial window. A window attaches a config to itself (`modalCur.terr`): selectable `sides` (the same checkboxes as its list, so list and map cannot disagree), or fixed `gain`/`lose` provinces for incoming offers. Province ids only.
- **Colours** (drawn on the existing overlay canvas): green = you receive, red = you give up, dashed blue-white outline = eligible while selecting, yellow outline = hovered/inspected. Mixed two-way treaties show green and red together.
- **Names**: every province name in a list is a link. Hover = yellow; click = window set aside and camera moved. "Focus on all" frames every involved province.
- **Selection** is an explicit mode ("Pick on the map" / "Select on the map"): the window is set aside (existing tray, contents kept), clicks on eligible provinces toggle them, other clicks inspect as usual, right-click orders are off, panning and zoom work, Esc leaves. "Clear selection", "Back to the agreement".
- **Wired into:** peace (two-sided, including the counteroffer shown on request), surrender offer and their terms, buy and sell land, giving land (plus "show what releasing would create"), buy land back, ultimatums sent and received, incoming peace offers and land offers (inspect only; Counter… opens the selectable window). Incoming offers stay decisions in the tray; looking at the map answers nothing.
- **Fog of war:** provinces the player cannot see are not drawn or clickable; the bar says how many are hidden.
- No eligibility rule, valuation, AI or save data changed.

### Cost when idle
`TS.on` is false unless a territorial window is showing or set aside; the frame loop and overlay only test that flag. Event-driven only: no scan or cache; highlights are redrawn on the overlay canvas, culled to the view. `modal()`/`closeModal()`/`renderDock()` each call `terrSync()`, which returns at once when nothing territorial is open.

### Evidence
- `tools/verify.mjs` 173 of 173; `tools/uipending.mjs` and `tools/uismoke.mjs` pass.
- `tools/uiterr.mjs` (real Chrome, real mouse/keys, Europe): list/map sync both ways, select and deselect, multiple provinces, ineligible and right-click change nothing, pan in selection mode, clear, focus, two-sided peace, incoming demand and land offer inspected unanswered, counteroffer editing, ultimatum, give land, fog, cancel leaves nothing; no script errors.
- **Performance, World seed 1, 2 years, `tools/perf.mjs`, baseline against this build, alternating order, 10 s samples:** at 8× fps 34.4 and 43.1 (baseline) against 48.1 and 51.8; days/s 9.5 and 10.5 against 10.1 and 13.1; date-gap p95 82.6 and 93.5 ms against 67.2 and 65.9 ms; worst date gap 2,245 and 974 ms against 85 and 102 ms. Panning at 8×: 29.5 and 16.1 against 55.5 and 42.9 fps. Zoom at 8× 33.8 and 27.9 against 32.3. **This only shows no regression was seen; the differences favour the new build but are machine noise (very low free memory, one aborted third round), so parity is not claimed beyond that.**
- **Not measured:** `tools/terrperf.mjs` (cost with selection active, heap growth over open/select/close cycles) was written; its first run was disturbed by AI requests and the second set was stopped because it was loading the machine. Cost while a selection is active is therefore **unmeasured**, as is memory growth.

### Limitations
- Queued windows get their preview only when shown (via `modal` opts `shown`).
- Peace conference "keep what I hold" has no map preview. Counteroffer history rows are not individually previewable; only the latest counteroffer is.

## Foreign sphere viewer and allies of both sides (branch `fix/diplomacy-freedom-war-endings`)

Baseline before this work: `20bdd15` (tag `baseline-pre-sphere-viewer`).

### Sphere viewer
- `View their sphere` on the country card and the nation panel; the map key names the nation and has `Return to My Sphere`. It stays until the player returns, presses a map mode button, starts or loads a game, or the nation disappears.
- Same rendering path as My Sphere: `sphereWho()` replaces `player` in `sphereInfo`, `sphereOrgIndex`, `sphereSig` and the key. War & Sphere is always the player's. Nothing is saved; no fog or game state is read differently or changed.

### Allies of both sides (`conflictOf` to `conflictModal`, called from `callPartners`)
- Applies when a nation is allied with the attacker and allied with, or guarantor of, the target or the protected nation. It is asked once: defend, neutral or attack. Other calls are unchanged.
- Computer nations compare three scores (character, alliance age, relations, trust, grievances, remembered betrayals, infamy and closeness of each side, recognised cause, strength, reach, exhaustion, debt, other wars and commitments). There is no dice roll; a small seeded error shrinks with intelligence.
- Not offered: defence against a young truce with the attacker or a contract binding them; attack for vassals and protectorates, against a league partner, a young truce, a service contract, or without a federation leader's leave.
- Neutral: -20 relations and an `abandoned` memory with the defender; the tie ends if relations, trust and grievance no longer support it or it was abandoned before. Support: -60 (-35 with a recognised cause), `betrayed` memory, ties end; without a cause other allies think less of it.
- `recomputeEnemies` ends any ordinary alliance between nations actively fighting, on every route into war; older saves are cleaned on load. Federation members keep theirs until they have chosen to fight or defy.

### Evidence
- `node tools/verify.mjs`: all pass, including 11 new scenarios. Headless Chrome at 1280x760 and a 390x780 touch viewport: view, pan and zoom, inspect, return, three-way question, set aside, reopen, answer; no page errors.
- `tools/perf.mjs`, Europe, fog on, 15 s, `20bdd15` then this build: speed8 59.4 / 59.4 fps, 16 / 16 days/s, date gap p95 63 / 55 ms; pan8 55.9 / 55.6 fps; speed8 in My Sphere 56.8 / 59.1 fps. JS heap 24-28 MB and private memory 633-701 MB in both. Month-boundary stalls the same or fewer.

### Limitations
- One run each on a laptop with little free memory (paging up to 3,700 pages/s); single-frame maxima of 230-400 ms appear in both builds and are not meaningful.
- Score weights are checked by scenarios, not by long campaigns; how often each choice occurs in play is not measured.
- A league member allied with the attacker, with no alliance or guarantee to the target, still uses the older league call.
- An ally of the attacker bound to nobody on the defending side except through a co-defender (a coalition or league partner) gets the ordinary call; that alliance then ends if they fight.

## Several spheres at once (same branch, from `6801881`)

- `View Sphere` in the top bar (an icon below 760 px) shows the sphere of the country last clicked on the map or looked up.
- `spheres` holds `{id, colour slot}`, at most 6. Empty or one entry draws exactly as before; two or more use `manyInfo()`: full colour for the nation, shades for subjects and overlord, organisation bands, and stripes (`S.over`) only for subject or overlord ties in a further sphere. Allies keep the single-sphere grey; `sphereTags()` names the shown nations each is allied with, in their colours, under its name (`allyNote`, drawn after the unit icons). The key lists the spheres with remove buttons and adds the clicked country or the player.
- On phones the map key is hidden while a country card is open: it covered the card's buttons (already so in `6801881`).
- No state is saved and nothing in the simulation reads it. Work is done on selection and on the existing 150 ms signature check only.

### Evidence
- `node tools/verify.mjs`: 185 pass. Headless Chrome at 1280x760, 834x1112 and 390x780 touch: no page errors. One phone run failed at adding a second sphere; three later runs passed and it was not reproduced.
- `tools/perf.mjs`, Europe, 12 s, `6801881` then this build: speed8 in My Sphere 29.5 / 30.4 fps, 13.7 / 15 days/s; pan8 43.5 / 52.3 fps. The machine was paging heavily (more in the first run), so this shows no regression, not a gain. `buildScene` measured 0.09 ms with one sphere and with six; painting cost of the extra stripes was not measured separately.
- `manual.js` and `mapraster.js` are loaded with `?v=11` so a browser that cached old files fetches new ones; raise it when they change.
- The note under an ally's name is IM Fell English in a brightened shade of each sphere colour with a black outline; its size follows the country name (`min(8.5, 0.3 × name size)`, hidden below 5 px).
- Unions map mode (`unionInfo`, `unionSig`, `unionLegend`): each federation and confederation filled in its leader's colour, members' subjects paler or striped, others muted. It opens on the player's union; `unionPick` (View Union button, key chips, Add all; no limit) holds the chosen ones. Each shown member's `sphereInfo` subjects and allies are drawn, not its overlord. View only.

## Capitulation leaves the terms to the victor (branch `fix/diplomacy-freedom-war-endings`)

### What was wrong
`checkCapitulation` called `makePeace` for every enemy of a collapsed nation, handing each the land it occupied and ending the war, whether or not the victor wanted to go on.

### What it does now
- Capitulation is a state, `n.capit = {d, cap, to, claimed}`, saved with the nation (older saves simply have none). No war ends and no land moves.
- The capitulated nation does not fight the enemies in `to`: its armies halt and neither defend against nor attack them, its fleets and wings take no part, and it raises no new armies. It still counts as at war.
- Each victor sets its own terms through `makePeace`; the loser's judgement and broken-off talks no longer apply (`capitBad` checks only that terms can be carried out).
- The victor holding most of the country (until the first such settlement) may claim unoccupied land and set its status. Others may claim what they hold. Gold is capped at what the loser can pay (`goldCap`).
- Computer victors decide at once with `capitTerms`: everything they hold, war-goal land, more for ambition and grievance, gold for greed, a subject tie for ambition, trimmed by the existing infamy restraint. An ambitious non-leading victor with an unmet war goal may press on for up to 180 days.
- The state lapses when the wars it was made in end, or when the lost capital is taken out of enemy hands in the fighting.
- Audit of other exits (`tools/warends.mjs`, Europe 8 years, seed 1): no nation left a war while it still had a live opponent it fought. Negotiated, separate and white peace, binding overlord and federation peace, federal defiance, contract endings and destruction are unchanged.

### Evidence
- `tools/verify.mjs` 196 of 196 (9 new scenarios). `tools/uiterr.mjs` passes. A one-off real-Chrome run set terms for a capitulated enemy through to complete annexation with no script errors.
- Europe, 8 years, seeds 1 and 2, headless, previous build against this one: 6.0 and 4.0 ms/day against 4.7 and 3.7 (campaigns diverge, so indicative only); no capitulation left open at the end.

### Limitations
- Computer victors can now annex land they had not occupied. In the two campaigns above 2 and 3 fewer nations survived 8 years than before; two seeds are too few to say how much of that is this change.
- A player victor who never sets terms keeps the beaten nation disarmed and at war for as long as the player likes.
- Armies halted abroad stay where they are until a peace sends them home.
- The peace window for a capitulated enemy still shows the "You offer" section.

## Subjugating an overlord: each subject settled separately

- A nation with subjects can now become a vassal, protectorate or tributary (peace, capitulation, demand, offer, request). Each of its subjects is passed to the new overlord as a direct subject of any kind, or released. Default is release.
- A subject capitulated to the new overlord has no say; any other judges for itself and becomes independent if it refuses. A player subject is freed, then asked.
- Negotiated peace: each subject that would pass over adds `SUBC[kind] × 0.3–0.8` (by population beside its old overlord) to the price.
- One level of overlords: a nation with an overlord cannot gain subjects, including by releasing land (it can still free it).
- Behaviour changes beyond the request: subjects bound to the loser in the war are now covered by its peace even when released (before, they were freed first and stayed at war); restriction messages name the reason.
- Computer choice is `handoverPick` (dues, army, frontier, ambition, war goal against administrative burden, caution, honour); consent is `handoverView`. Both run only on a settlement.
- Evidence: `tools/verify.mjs` 206 of 206 (10 new); `tools/uismoke.mjs` clean; dialogs checked in a browser at desktop and 375 px. World map at 8× from an identical start: 13.0 vs 13.1 days/s. New functions: about 5 ms of 5.5 s in a profiled year.
- Paired runs from one 3-year world save (8×, 40 s, four pairs): 16.7–19.4 days/s against the baseline’s 17.1–21.2, about 7% lower on average with wide scatter; month-end pauses over 150 ms equal (26–29) in both. The same 360 days without rendering took 3.65–3.97 s against 4.01–4.22 s (the campaigns diverge after the first month), so the rendered gap is not explained by simulation cost.
- `tools/savecmp.mjs` does not resume after a pausing event (its resume branch is unreachable): these runs used a corrected copy.
- Not changed: the scenario editor can still set chains of overlords. Baseline: tag `baseline-before-mixed-settlements` (8ac7081).

## Forced transfer of foreign subjects (branch `fix/diplomacy-freedom-war-endings`, from `44c760c`)

### What it does
- `terms.xfer={subjectId:kind}` (peace, talks, capitulation): the loser's subject passes to the victor; the loser stays sovereign. `terms.sub` can also target a subject itself when its overlord is not resisting the victor (`peaceTie`). No nesting, old tie ends first, `SUB_REACH` still applies.
- Consent: a capitulated subject has none; another must be willing (`transferView`) or the clause is invalid; the player is freed, then asked.
- Price (`xferCost`): heavier tie × subject weight × overlord's honour and ability to still protect it. An honourable overlord not under pressure refuses outright for a subject it can fully protect. Only the leading victor may dictate it after capitulation.
- Consequences (`lostSubject`): relations, trust, `seized` memory and grievance, infamy; `prevLord` (saved) makes recovery cheaper. `seized` counts in `expansionThreat`. No scripted wars or coalitions.
- AI (`transferPick`, inside `askTerms` and `capitTerms`): dues, army, frontier, ambition against burden, former overlord's strength, own infamy, caution, honour. No quota. Runs only when a settlement is weighed.
- Not added: peacetime demand for another's subject (peace settlements only).

### Evidence
- `tools/verify.mjs` 214 of 214 (8 new). `tools/uiterr.mjs` and `tools/uismoke.mjs` pass; peace window checked in headless Chrome.
- AI use in 25-year runs: 7 (Europe seed 1), 9 (Europe seed 2), 9 (Africa seed 1) subjects taken.
- Headless paired runs (`pairbench`): 5.45 → 5.35 ms/day (Europe seed 1, 8 y), 5.17 → 5.35 (seed 2, 6 y). Worlds diverge at day 1019 / 449, so later years compare different campaigns.
- Heap after 25 years: 42.4/41.9/41.5 MB before, 42.3/42.9/40.7 after.
- Real Chrome, 8×, Europe seed 1, three 20 s samples each: 13.6/18.5/19.7 days/s before, 12.8/18.5/19.9 after. One machine, one run order.

### Limits
- Balance of prices and AI appetite is untuned beyond these runs.
- Baseline: `44c760c`.
