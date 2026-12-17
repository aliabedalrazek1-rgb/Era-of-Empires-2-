# Player–AI equality audit

The table records the paths found during review. It is an audit of shared mechanics, with known differences below. Difficulty shifts the distribution of five hidden judgement levels. No economic or combat multipliers were found.

## Actions

| Action | Player | Computer nations | Same function / rule |
|---|---|---|---|
| Declare war | Nation panel button | Strategic plans (`aiStrategy` → `planStep`), refused ultimatums, coalitions, secession wars | `declareWar`: +2 infamy without a cause for war, −50 relations, allies, guarantors, leagues and federations may join |
| Make peace / terms | Peace window (province picker, subject, gold), peace conference, surrender | `aiPeaceTalks`, `offerToPlayer` | `warAssess` → `peaceVerdict` → `makePeace`; terms from `bestTerms`/`pickProvinces` |
| Separate peace | Independent belligerent | Independent belligerent | `makePeace` removes only the bound group (`boundGroup`, `endHostilities`) |
| Alliance | Propose (180-day cooldown after refusal) | `aiAllyCheck`, plan stages; AIs propose to the player (`allianceOfferModal`) | `allyAccepts`, `formAlliance` (max 3 allies) |
| Guarantee | Give or request | `aiDiplo`, `considerSecurity` | `askGuarantee`, `giveGuarantee`/`dropGuarantee`; a player guarantor is asked to join the defence like an ally |
| Military access | Ask / give up / answer requests | `aiAskAccess` | `accessWillAccept`, `grantAccess`, `endAccess` |
| Gift gold | Button | `aiDiplo` gifts | `payGold` with ledger reason `gift` |
| Gift or release land | Give-land window (any ticked provinces, capital and whole country included) | `aiGive` (its own judgement keeps the capital) | `giftWhy`/`giveBlock` (18-month cooldown per partner, own and control, not at war), `giveMove` (moves the capital with `moveCapital`; the last province ends the state through `fallen`), `releaseProvince` |
| Buy or sell land | Sell/Buy land windows (any provinces, disconnected, up to the whole country) | `aiLand`, `aiLandTalk`; a desperate government may offer its whole country | `dealWhy`, `sellRead` (capital, split-country and sovereignty premiums; whole-country sale only in distress to a friend or kin), `buyRead` (reach discounts), `landReply`, `landDeal` |
| Loans | Request loan… / Offer loan… | `aiLoan` (borrower in need asks; a rich lender offers) | `loanReply`, `borrowReply`, `makeLoan`; repaid and defaulted in `debtMonth` |
| Paid military service (hire or sell an army in a war) | Diplomacy: Hire army… / Offer army… (term, upfront and monthly sums; accept a counter); Military contracts list to end one | `aiMercHire` (client at war and not winning; first calls an idle bound ally), `aiMercOffer` (a provider short of money or greedy, over existing wars), from `aiDiplo`; modal proposals to the player | `mercWhy` (existing duties and commitments), `mercQuote`, `mercReply`, `mercSign`, `mercMonth`, `mercEnd`; payments by `payGold`, breaches as `addDebt` plus `ultCB` |
| Restructure a debt | Debts and loans section: Ask to stretch / Ask to defer a year | `askRestructure` before a default | `restructReply` (creditor's expected value), `restructure` |
| Commercial investment | Province build buttons (port, Commercial district, Industrial district, Return to farmland) | `aiIndustry` by value, character and judgement noise | `specWhy`, `buildErr`, `build`; capacity and yield from `commerce`, `routeCap`, `routeYield` |
| Government in exile | “Lead the movement in exile” after defeat; exile panel (sponsor, organise, uprising, buy back, disband) | `aiExile` on the quarterly exile turn | `goExile`, `exileQuarter`, `askSponsor`/`sponsorReply`, `exileOrganise`, `callUprising`/`uprisingRisk`, `landDeal` to an exile → `restoreByLand`; `isAI` excludes the exiled player |
| Fund an exiled government | Exile's panel: Fund this movement | asked by computer exiles (`aiExile`) | `sponsorReply`/`sponsorExile`, stipend and discovery in `exileMonth` |
| Ultimatum (gold or province) | Ultimatum window with adviser estimate | `aiCoerce` (against anyone, player included) | `ultimatumAllowed` → `sendUltimatum` → `ultimatumReply`/`ultBalance` → `ultAccepted`/`ultRefused`; same cooldowns, infamy and coercion |
| Demand tribute / vassalage | Buttons | `aiDependency` | `subAskAllowed` (730 days), `demandSubject`, `subjectScore` |
| Offer protection | Nation panel | `aiDependency` | `offerProtection`, `becomeSubject` |
| Offer tribute, request protection or full vassalage, renegotiate or switch | Nation panel and consent dialogue | `securityChoice` and `considerSecurity` | `pactBlock`, `seekProtection`, `acceptProtection`. Same reach, cooldown and defensive intervention rules. AI recipients use `patronWilling`. |
| Leave an overlord | Declare independence / stop tribute | `subjectMonth` (low loyalty, odds) | Non-vassals use `leaveProtection`. Vassals fight via `declareWar(...,'force')` |
| Switch overlord | Via protection requests | `subjectMonth` | `SWITCH_GAP` (10 years) for both |
| Ask overlord for aid | Gold and troop requests for all three types | `aiAskOverlord` (invaded → troops, broke → gold) | `overlordAid` → player choice or `overlordGives` (loyalty, relations, treasury, honour, shared war); 180-day cooldown |
| Annex a vassal | Button | `aiMonth` (loyal vassals, after a warning to a player vassal) | `annex` (infamy by size) |
| Confederation / federation | Found, ask to join, leave, propose turning a league you lead into a federation, vote on deepening and unification | `aiOrgs`, `orgSteps` (leaving, `tryDeepen`) | `makeOrg`, `admitMember`, `leaveOrg`, `proposeDeepen`, `orgMonth`. Computer nations answering a proposal use `orgValue`, the same judgement they use for their own decisions. Admission uses `admissionVote` for either controller. The player supplies their own votes and is never moved or removed automatically. |
| Federation permission (own war, outside alliance, federal campaign) | Diplomacy buttons ask the leader; as leader, Approve/Deny in the Diplomacy tab (60 days, silence = no) | `planStep`, alliance seeking, ally calls (`vGate` → `fedGate`) | `fedPermit` judges for a computer leader; `vResolve` carries out the player's answer; `sideOK` for every war entry |
| Defy a federal war | Choice window on declaration | `fedDefiance` (two passes) | `defyValue`, `defy` → `secessionResponse(…,'defiance')` |
| Leadership challenge / autonomy | Organisation panel; asked in confidence by modal; as leader, a choice window | `fedMemberTurn` | `startBid`, `bidStance`, `resolveBid`, `bidOutcome`; succession by `pickFedLeader` |
| Leave a federation | Leave buttons (`playerLeaveOrg`), leave together (`playerJointExit`) | `orgSteps` → `fedDeparture` | `secessionResponse` for every departure, `reunifyWar` with each member's own `reunifyStance` |
| Independence by agreement | Diplomacy/subject/organisation panels, custom gold amount, counter-offers | `aiReleaseOffers`, `aiSeekRelease`, `tryRelease` | `keepValue`, `freeValue`, `releaseReply`, `executeRelease` (re-checked; `payGold(…,'release')`) |
| Trade route | Open from Diplomacy | `aiTrade` | `routeWhy`, `routeAccepts`, `openRoute`, paths/tolls in `tradeMonth` |
| Close borders to a nation's trade | Button | `aiTrade` (bitter enemies) | `toggleTransit` |
| Fund separatists | Button | `aiSepAid` | `toggleSepAid`, `sepMonth` (cost, discovery chance) |
| Answer a separatist movement | Choice window | `aiAnswerMove` | `answerMove` (autonomy / reform / suppress) |
| Spies | Button | `aiSpies` | `sendSpies`, `spyCost` |
| Recruit, build, research, ships, planes | Panels | `aiMonth`, `aiIndustry`, `aiNavy`, `aiAir` | `recruit`, `build`, `startResearch`, ship/plane builders: same costs and times |
| Move armies overseas | One-click order | `aiAmph`, plan stages | `startLift`/`liftTick`/`hopPlan`: same transports, room, `HOP_KM`/`HOP_GAP` limit |
| Settle | Settle mode | `aiMonth` | `settle`, `settleCost` |
| Events | Choice window | Random choice | `eventsMonth`: the same `RULES.eventChance` (8%) for everyone; before this it was 11% for the player and 5% for AIs |

## Information (fog of war)
- AI estimates of enemy strength go through fog-aware functions: `perceivedSide`, `aiOutlook`, `seenArmyPower`, `aiSeenDef` and `aiSeaThreat` (sea threats only when the zone is visible).
- Spies reveal the same information to AIs as to the player.
- Strategic plans use `projPower`/`warSideFor`, which use the planner's own view (`aiOutlook`) of the target's side.

## Verification and remaining differences

The planner keeps a set of intended provinces during preparation. Its defence estimate counts each prospective participant once, even with overlapping obligations. Attacking allies contribute according to their reach and estimated willingness. Both sides pay the usual spy cost. When fog is on, the ranking of distant potential partners starts with population instead of a list sorted by hidden army power.

- **Military estimates.** Full visibility gives the actual force. Outer sightings use a common estimate below five units and round larger counts to the nearest five. Local attack, retreat and relief decisions use these estimates. At the national level, unseen reserves are estimated from population. Overseas power projections distinguish observers, and spies invalidate cached estimates. Hidden fleets no longer supply targets for naval air missions.
- **Calls to war.** Each eligible ally gets one decision, even if also a guarantor or league partner. Defence takes priority over an offensive call. Declining defence breaks the alliance and costs 40 relations. Declining a guarantee withdraws it and costs 25. Declining an attack costs 5 and keeps the alliance. Both controllers use the same consequences. Computer governments weigh trust, hostility, distance, current wars, exhaustion and debt. A player chooses from a prompt.
- **Diplomacy.** Voluntarily breaking an alliance costs 10 relations. Alliance offers to a player observe the 180-day delay. Military access requests have a 365-day delay and consent adds 5 relations. A player may help found a federation or league, enter a funded uprising, or opt into a coalition. Accepted coalition membership commits either controller to eligible wars while it lasts.
- **Peace.** Both sides may specify whole gold amounts. The player can enter a custom amount or use a preset. The peace window and AI use the same offer evaluation. Rejected proposals to or from the player cost 5 relations and impose a 30-day delay on the proposer. AI governments use internal evaluations to avoid sending unacceptable offers to one another.
- **Two-sided peace.** Terms carry what the gainer gives as well (`rprovs`, `rsub`, `rgold`). The player and computer nations use the same `validTerms`, `peaceCost` (net of what the giver receives, `recvValue`), `gainOf` (net of what the gainer gives, `lossCost`) and `makePeace` (one payment, whole or nothing).
- **Peace talks.** Player and computer nations bargain through the same functions (`talkAsk`, `peaceReply`, `gainerReply`, `composeTerms`, `openingTerms`). A government answers a proposal with acceptance in principle, a counter-offer built from its own interests, or a reasoned refusal. The player's "Suggest settlement" and a computer nation's opening ask both come from the proposer's own `warAssess`, never from the other side's hidden state. An agreement stands for 90 days and is undone only by a material change (`agreementCheck`). Probing, repetition and exchanges without movement end talks until the situation of the war changes; only a *formal* refusal costs relations and 30 days.
- **Sealift.** A player fleet with warships needs explicit permission for sealift. The player chooses how to split armies when room is short. Computer governments make these choices automatically.
- **Remaining differences.** Computer vision can lag by five days. Intelligence and strategic projections are estimates. This audit does not establish parity for every statistic, pathfinding decision, budget or tactical order. A player vassal receives a warning before AI annexation. Computer governments still choose when to approach other computer governments and can evaluate willingness before sending an offer. Human decisions use prompts. There is no test here of every overlapping diplomatic obligation.

Run `node tools/verify.mjs` for the deterministic checks, including a hidden fleet, outer-range combat estimates, intervention on either side, rejection costs, stale calls, paid scouting and the effects of a stalled campaign. Use `--fog` with `tools/sim.mjs` to exercise limited visibility in a spectator campaign.

## Difficulty
`aiIQ` is drawn once per nation (an average of three random draws, saved with the game). On easy the draw is shifted down by 0.12 (more governments judge poorly), on hard up by 0.12. Nothing else depends on `difficulty`. Search the code for `difficulty` to verify.
