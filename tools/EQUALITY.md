# Player–AI equality audit

**Rule:** every action open to the player is open to computer nations through the **same function**, and the reverse. Acceptance and outcomes are judged by the same rules whoever is involved. Difficulty changes only the hidden judgement quality of computer governments (`aiIQ`), never their income, combat, research, recruiting or targeting.

"Same function" below names the code path both sides go through, in `index.html` unless noted.

## Actions

| Action | Player | Computer nations | Same function / rule |
|---|---|---|---|
| Declare war | Nation panel button | Strategic plans (`aiStrategy` → `planStep`), refused ultimatums, coalitions, secession wars | `declareWar`: +2 infamy without a cause for war, −50 relations, the same allies, guarantors, leagues and federations join |
| Make peace / terms | Peace window (province picker, subject, gold), peace conference, surrender | `aiPeaceTalks`, `offerToPlayer` | `warAssess` → `peaceVerdict` → `makePeace`; terms from `bestTerms`/`pickProvinces` |
| Separate peace | Any member of a war | Any member of a war | `makePeace` removes only the bound group (`boundGroup`, `endHostilities`) |
| Alliance | Propose (180-day cooldown after refusal) | `aiAllyCheck`, plan stages; AIs propose to the player (`allianceOfferModal`) | `allyAccepts`, `formAlliance` (max 3 allies) |
| Guarantee | Button | `aiDiplo` (`giveGuarantee`) | `giveGuarantee`/`dropGuarantee`; a player guarantor is asked to join the defence like an ally |
| Military access | Ask / give up / answer requests | `aiAskAccess` | `accessWillAccept`, `grantAccess`, `endAccess` |
| Gift gold | Button | `aiDiplo` gifts | `payGold` with ledger reason `gift` |
| Gift or release land | Give-land window | `aiGive` | `giftWhy`/`giveBlock` (18-month cooldown per partner, no capital, not at war), `giveMove`, `releaseProvince` |
| Ultimatum (gold or province) | Ultimatum window with adviser estimate | `aiCoerce` (against anyone, player included) | `ultimatumAllowed` → `sendUltimatum` → `ultimatumReply`/`ultBalance` → `ultAccepted`/`ultRefused`; same cooldowns, infamy and coercion |
| Demand tribute / vassalage | Buttons | `aiDependency` | `subAskAllowed` (730 days), `demandSubject`, `subjectScore` |
| Offer / ask for protection | Buttons | `aiDependency` | `offerProtection`, `seekProtection`, `becomeSubject` |
| Leave an overlord | Declare independence / stop tribute | `subjectMonth` (low loyalty, odds) | Independence war via `declareWar(...,'force')` |
| Switch overlord | Via protection requests | `subjectMonth` | `SWITCH_GAP` (10 years) for both |
| Ask overlord for aid | Gold / troops buttons | `aiAskOverlord` (invaded → troops, broke → gold) | `overlordAid` → `overlordGives` (loyalty, relations, treasury, honour, shared war); 180-day cooldown |
| Annex a vassal | Button | `aiMonth` (loyal vassals, after a warning to a player vassal) | `annex` (infamy by size) |
| Confederation / federation | Found, invite, ask to join, leave | `aiOrgs` | `makeOrg`, `joinWanted`, `askJoinOrg`, `leaveOrg`, `orgMonth` |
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

## Deliberate remaining differences (player control, not advantage)
- **Allies' call to arms.** When the player's ally or guaranteed nation is attacked, the player gets a choice window. A computer ally joins by its own judgement (85% for allies of the defender, 50% for allies of the attacker, guarantors by honour and intelligence).
- **Sealift.** A player fleet that has warships is used for sealift only if the player marked it "available". A computer government decides for its own fleets. Player armies are never split automatically; the player gets a shortfall message and a "split off N units" button instead. Computer armies split themselves when transports are short.
- **Coalitions.** Coalitions form among computer neighbours of an aggressor. The player is never drafted into one, but can declare war on the same aggressor freely.
- **Peace-window feedback.** The player sees whether proposed terms would be accepted (`peaceVerdict`). A computer government evaluates the same verdict internally.
- **Advisers' estimates** in the ultimatum window use the player's own view, which is the same estimate a computer government makes for itself.

## Difficulty
`aiIQ` is drawn once per nation (an average of three random draws, saved with the game). On easy the draw is shifted down by 0.12 (more governments judge poorly), on hard up by 0.12. Nothing else depends on `difficulty`. Search the code for `difficulty` to verify.
