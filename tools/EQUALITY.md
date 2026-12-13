# Player–AI equality audit

The table records the paths found during review. It is an audit of shared mechanics, with known differences below. Difficulty shifts the distribution of five hidden judgement levels. No economic or combat multipliers were found.

## Actions

| Action | Player | Computer nations | Same function / rule |
|---|---|---|---|
| Declare war | Nation panel button | Strategic plans (`aiStrategy` → `planStep`), refused ultimatums, coalitions, secession wars | `declareWar`: +2 infamy without a cause for war, −50 relations, allies, guarantors, leagues and federations may join |
| Make peace / terms | Peace window (province picker, subject, gold), peace conference, surrender | `aiPeaceTalks`, `offerToPlayer` | `warAssess` → `peaceVerdict` → `makePeace`; terms from `bestTerms`/`pickProvinces` |
| Separate peace | Independent belligerent | Independent belligerent | `makePeace` removes only the bound group (`boundGroup`, `endHostilities`) |
| Alliance | Propose (180-day cooldown after refusal) | `aiAllyCheck`, plan stages; AIs propose to the player (`allianceOfferModal`) | `allyAccepts`, `formAlliance` (max 3 allies) |
| Guarantee | Button | `aiDiplo` (`giveGuarantee`) | `giveGuarantee`/`dropGuarantee`; a player guarantor is asked to join the defence like an ally |
| Military access | Ask / give up / answer requests | `aiAskAccess` | `accessWillAccept`, `grantAccess`, `endAccess` |
| Gift gold | Button | `aiDiplo` gifts | `payGold` with ledger reason `gift` |
| Gift or release land | Give-land window | `aiGive` | `giftWhy`/`giveBlock` (18-month cooldown per partner, no capital, not at war), `giveMove`, `releaseProvince` |
| Ultimatum (gold or province) | Ultimatum window with adviser estimate | `aiCoerce` (against anyone, player included) | `ultimatumAllowed` → `sendUltimatum` → `ultimatumReply`/`ultBalance` → `ultAccepted`/`ultRefused`; same cooldowns, infamy and coercion |
| Demand tribute / vassalage | Buttons | `aiDependency` | `subAskAllowed` (730 days), `demandSubject`, `subjectScore` |
| Offer / ask for protection | Buttons | `aiDependency` | `offerProtection`, `seekProtection`, `becomeSubject` |
| Leave an overlord | Declare independence / stop tribute | `subjectMonth` (low loyalty, odds) | Non-vassals use `leaveProtection`. Vassals fight via `declareWar(...,'force')` |
| Switch overlord | Via protection requests | `subjectMonth` | `SWITCH_GAP` (10 years) for both |
| Ask overlord for aid | Gold and troop requests for all three types | `aiAskOverlord` (invaded → troops, broke → gold) | `overlordAid` → player choice or `overlordGives` (loyalty, relations, treasury, honour, shared war); 180-day cooldown |
| Annex a vassal | Button | `aiMonth` (loyal vassals, after a warning to a player vassal) | `annex` (infamy by size) |
| Confederation / federation | Found, ask to join, leave, vote on unification | `aiOrgs` | `makeOrg`, `admitMember`, `leaveOrg`, `orgMonth`. AI evaluates mutual affinity. The player supplies their own vote. |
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

The continuation removed hard intelligence cutoffs on economic policies, guarantees, closing transit, retreats, counterattacks and revising marches. War preparation can now approach a human ally, and trade, protection, league defence and aid have player prompts. A guarantee no longer produces two calls to defend one country.

The army estimate uses observations and a population proxy for unobserved reserves. The deterministic check adds a hidden army and confirms the estimate stays unchanged until spying reveals it. Sea-zone lists use visibility checks. AI air missions now contribute to vision. This does not certify every intelligence path. In particular, global strength, naval reach, access to statistics and local tactical routines still merit review. Computer vision can lag by five days.

The following differences remain relevant when comparing campaigns.

- **Allies' call to arms.** When the player's ally or guaranteed nation is attacked, the player gets a choice window. A computer ally joins by its own judgement (85% for allies of the defender, 50% for allies of the attacker, guarantors by honour and intelligence).
- **Sealift.** A player fleet that has warships is used for sealift only if the player marked it "available". A computer government decides for its own fleets. Player armies are never split automatically; the player gets a shortfall message and a "split off N units" button instead. Computer armies split themselves when transports are short.
- **Coalitions.** Coalitions form among computer neighbours of an aggressor. The player is never drafted into one, but can declare war on the same aggressor freely.
- **Peace-window feedback.** The player sees whether proposed terms would be accepted (`peaceVerdict`). A computer government evaluates the same verdict internally.
- **Advisers' estimates** in the ultimatum window use the player's own view, which is the same estimate a computer government makes for itself.

- **Political decisions.** Coalition membership, proposals to found organisations, offensive calls to allies and the warning before player annexation are asymmetric. The player uses preset gold amounts in the peace window. AI calculates amounts directly.
- **Aid.** A player overlord chooses whether to send aid. Computer overlords use a willingness calculation. Both use `deliverAid`.

## Difficulty
`aiIQ` is drawn once per nation (an average of three random draws, saved with the game). On easy the draw is shifted down by 0.12 (more governments judge poorly), on hard up by 0.12. Nothing else depends on `difficulty`. Search the code for `difficulty` to verify.
