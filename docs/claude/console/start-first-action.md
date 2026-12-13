# The START FLOW's FIRST-ACTION stage + the placement COMPLETION BARRIER

*(2026-08-12. Not auto-loaded; read when touching the first-action stage of
`ConsoleStartScene.vue`, `startFirstAction.ts`, `startBoardExcursion.ts`, or
the corp-first-action routing in `ConsoleShell.vue` / `consoleTaskRouter.ts`.)*

## The stage — «СТАРТ ПАРТИИ › КОРПОРАЦИЯ › ПЕРВОЕ ДЕЙСТВИЕ»

The corporation's MANDATORY first action (`startGamePrompt.kind ===
'corporationInitialAction'`) is the Game Start Workspace's own FINAL
CONDITIONAL stage — after the preludes, before READY. The standalone confirm
modal (`ConsoleCorpFirstActionConfirm`) never appears inside the start flow
any more; it remains ONLY for the mid-game shape (a merger chain acquiring a
corp that still owes its opening move).

**The discriminator is domain state, never a client latch** (it must survive
a reload): `corpFirstActionInStartFlow(view)` = `generation === 1` —
generation 1 IS the start of the game. ⚠️ Deliberately NOT
`actionsTakenThisGame === 0`: this fork counts the deferred corporation play
and every prelude as taken actions (`Player.incrementActionsTaken` fires in
their own `runWhenEmpty`), so the counter is already past zero when the
first-action prompt stands — a live-game finding that broke the first cut of
this feature. Routing forks on it in FOUR places of the shell, all four the
same test: `startTask` (serves it as a scene task), `shellTask` (excludes it
→ the modal never mounts), `mandatoryBeat` (no announce beat — the workspace
IS the presentation, like every `startSequence` prompt),
`openShellTaskSurface` (no board steering).

**Existence is the server's ledger**: `firstActionOwed(view)` =
`pendingInitialActions` non-empty OR the marked prompt live. The ledger fills
at `playCorporationCard` and drains at the option take — so it is TRUE during
the whole deployment (the journey shows the upcoming chapter from frame one)
and covers the wait for the player's turn, where there is no prompt at all.
**A stage can therefore JOIN a running flow**: a starting corp with no first
action shows no chapter, and the moment a MERGER plays an additional corp
that owes one (`Merger.ts` → `playCorporationCard` → the ledger fills
mid-preludes), «ПЕРВОЕ ДЕЙСТВИЕ» derives into the rail reactively. The rail
marks items that appear AFTER its initial composition (`ConsoleJourneyRail`'s
phases-diff watcher → `--arrived` for one beat): the node scales in and its
connector DRAWS in from the left — a materialization, not a pop; the initial
mount stays silent. ⚠️ NOT a `TransitionGroup`: the track is a
`<template v-for>` interleaving connector+item pairs, and the Vue compiler
REJECTS child keys inside a keyed template fragment («key should be placed
on the template tag») — the first cut shipped exactly that compile error.
Several owed corps resolve SEQUENTIALLY inside the ONE stage: the server
re-raises the marked OrOptions with the remaining corp, `restandFirstAction`
re-stands the standing stage and `swapFirstActionSeat` hands the seat over
(the first corp settles home, the next rises).
A corp with no first action never creates the stage; `deploymentSettled`
additionally requires `!firstActionOwed && firstAct.stage === 'idle'`, so the
flow can never complete around the mandatory action, and never before the
stage's own return beat has physically finished.

**The scene's stage machine** (`firstAct` in `ConsoleStartScene.vue`):
`idle → staging → standing → performing → leaving → idle`, driven by three
watched pure predicates — `firstActionEntryDue` (everything earlier resolved,
nothing mid-air → ENTER), `firstActionLeaveDue` (owed drained AND
`firstActionChainQuiet` → one LEAVE at the end), and the Merger re-stand
(`restandFirstAction` — fired from BOTH the owed-rising and the quiet-rising
edges, because the second corp's prompt can re-arrive while the first one's
chain is still flying).

**The physics reuses the embed-step grammar wholesale**: entry =
`runEmbedSourceEmerge(corp)` (the card rises out of its REAL dock stack into
the source seat — `awayCard` hides the dock face in the same flush) +
`runQueueRelease` + a beat later `runPlayedDockRelease` (the card leaves
FIRST, the shelf dissolves BEHIND it); leave = `runStartEffectReturn` (room
back, then the seat settles home). The briefing panel
(`.con-start__firstact`) renders INSIDE `.con-start__embed` beside the seat,
does NOT title itself (the crumb already says the stage), and yields the zone
to any claim the action opens. Its content is the composer's derivation
(preview → `ActionEffectChip` + `skippedEffectViews` + `placementRow`), off
`/api/corp-first-action-preview` fetched at stage entry.

**A press**: `performFirstAction` submits the or-option (byte-identical to
the radio submit), latched by `firstAct.submitting` (released by the
playerView watcher — a refusal re-arms the standing CTA). A DRAWING action
claims its follow-up in the same press (`claimWorkspaceOutcome('start', …)` +
an immediate `markWorkspaceOutcomeBeatDone` — the source is already
physically staged, no hero beat will fire). Valley Trust's candidates arrive
as the EXISTING preludeSelection flow — a watcher returns the queue+dock for
them (the corp keeps the seat: it IS their source); a picked candidate that
itself draws takes the seat over via a settle-then-arm handoff in
`actByName` (one physical card per seat, never a repaint).

**The WAIT** (multiplayer: the opponent moves first) is the same standing
panel with no CTA: `startWaitMate` (the shared status brain's ACTIVE
player) names whose move it is; the transition to actionable is a paint
change on a standing panel (the state zone reserves its row). The command bar
advertises NO A while waiting (`firstAction: 'waiting'` in
`startSceneCommands`). B = «Свернуть» stays available (the deferred plate's
copy is `startDeferredSummary('awaiting-first-action')`); B is swallowed only
during `staging` and the submit round trip.

**Reload restore**: `startFrameLive` + `startSceneServes` gained the
first-action term (`corpFirstActionInStartFlow && firstActionOwed`), so a
reload during the WAIT (no prompt at all!) or on the live prompt re-mounts
the workspace onto the standing stage — the entry watcher is `immediate` and
plays the same emerge on the fresh dock. The deployment latch counts
`corpFirstAction` beside `startSequence`.

**A first action whose answer is asked in the PARLIAMENT** (TR77 Septem Tribus:redux, 2026-10-25 — «a cube on the
banner of any party»): the confirm submits the or-option as ever; the server's follow-up is a `SelectParty` marked
`bannerPrompt`, and the shell PUSHES a Parliament frame on the start workspace (the Vitor awards precedent, one branch
up in the `party` task route): subject = the corporation, stage «ЗНАМЯ», phase `committed`, the start row's
`frameSteps: {parliament: 'scene'}` handing it the whole scene. The banner mode plays the cube's carry and leaves by its
own hand; `onParliamentFlowComplete` pops the hosted frame and the stage's leave runs off the ledger as for any first
action. Contract: `docs/TURMOIL_REDUX_SEPTEM_TRIBUS.md` §3.

**…and the FIRST ACTION'S PARTY STEP is one predicate** (TR83 The Deimos Group, 2026-10-27 — «add a delegate to any
resolution»): `firstActionPartyStep(wf)` (`consoleTaskRouter.ts` — `bannerPrompt` ∨ `votePrompt.source === 'grant'`) is read
by the rising-edge signal `startPartyStepDue` and by the push; a delegate GRANT stands as the Parliament's VOTE mode inside
the start («СТАРТ ПАРТИИ › THE DEIMOS GROUP › ГОЛОСОВАНИЕ», the section arming `armGrantVoteFlow` itself), the delegate
carried from the seat's RESERVE. The briefing names the vote after the CONFIRM (`delegateGrantFollowUpRow(step, 'confirm')`).
A new first action that asks the Parliament is one more marker in that predicate. Contract:
`docs/TURMOIL_REDUX_THE_DEIMOS_GROUP.md` §4.

**…and a PRELUDE's grant rides the same push — a SERIES too** (P60 Rise to Power, 2026-11-04 — three delegates, each its
own decision): the step names its PRELUDE (`startPreludeGrantOf` — a `party` prompt marked grant, a PRELUDE giver on
`choiceContext`, the PRELUDES phase; never a title), the section's head counts the decision («СТАРТ ПАРТИИ › ВОСХОЖДЕНИЕ К
ВЛАСТИ › ГОЛОСОВАНИЕ · 2 / 3» — `ConsoleParliamentSection.headSeries`, the hand's `grantSeriesShown` reading, latched
through the leave), the vote mode returns to its selection IN PLACE between the decisions (`continueSeriesInPlace` —
host-agnostic; measured: one Parliament node, the door standing in every sample) and the frame pops ONCE after the last
cube. A reload inside the series stands the start back up around the grant (one more row of `startFrameLive`, the P55 / P58
family) — never a Parliament of its own. Stand `console-rise-to-power` A–C.

**A first action the TABLE answers** (TR81 Lotus Innovations, 2026-10-26 — «+2 TR», and the corporation's own data «including
from this»): the preview carries the forecast (`corpFirstActionPreview` → `forecast`), the briefing draws «Сработает» under
the result (`[data-start-firstact-forecast]`, the shared `ConsoleForecastRow`) and R3 opens the «Эффекты» layer as a LEVEL
of the stage (forecast host `'start'`, the room `.con-start__fxhost` right of the seat — the briefing parks, the seat stays;
the crumb gains «· ЭФФЕКТЫ» through `stageRaw`; the bar is the explorer's; the press folds it). The press ARMS the action's
rail half (`startFirstActionRail.ts`) — the rating flies off the seated face's printed TR plates into the score cell and the
corporation answers OUT OF ITS SEAT (the third ATTACHED host of the card-reaction framework,
`docs/claude/console/card-reaction.md` § TR81). `firstActionChainQuiet` waits for the half (`firstActionRailBusy`) and for
the reactor's settle (`cardReactionState.phase`) — the stage never leaves under its own answer.

## The COMPLETION BARRIER (`startBoardExcursion.ts`)

**A ring of markers rides the landing** (TR79 Ferrus Academy — a city, then the player's cube on every free neighbour): the cubes are
set down one by one by the transport BEFORE the commit (`landOwnerCubesInTurn`, the named hold `owner-cube-ring`), while the hero's
transaction still stands (`tilePlacementHolding`) — so the barrier waits for the last cube's contact by construction; nothing new to list.

The pre-existing architectural bug: the workspace yields to a board placement
via `startSceneVisible`'s `!placementActive`, which ends at the SPACE
ANSWER — so the scene popped back between the causally connected parts of one
play (over the tile's commit flight, between the reward transfers and the
bonus reveal, before the Ares hazard prompt).

The fix is a LATCH: `startExcursionEngage` (= `startSceneServes &&
placementActive`) rising → engage; release ONLY when `startExcursionQuiet`
holds — no space asked (raw, incl. a chained second placement held behind the
first tile's cinematic), no `tilePlacementHolding`, no
`isResourceTransferActive`, no `isBoardCardBonusActive`, no reveal
open/pending, no live hand intake, and no follow-up prompt of a kind served
OVER the board (`EXCURSION_BLOCKING_KINDS` — choice / distribute / player /
amount / payment / …). Kinds the START ITSELF serves or HOSTS
(startSequence / corpFirstAction / projectCard / handSelect / colony /
deckSelect) RELEASE the barrier — the scene must be back to host them.

Two deliberate non-signals: the global animation-hold registry and
`isRemotePlacementActive` — the barrier counts only the viewer's own chain,
so another player's cinematic can never wedge it. Every visual signal in the
condition carries its own safety ceiling in its owning module; a pending
prompt holds indefinitely BY DESIGN (answering it is the chain). The release
is confirmed off the synchronous flush (`scheduleStartExcursionRelease` —
nextTick + one frame + re-check), so a one-flush hand-off between two chain
signals can never read as «the chain is over». The latch resets on
`startSceneServes` falling and in the shell's `beforeUnmount`.

`startSceneVisible` consumes it (`!startExcursionHolds`), so the scene's
`yielded` prop covers it for free — `deploymentSettled`, the stage's entry
and leave predicates all already gate on `yielded`.

## THE ROOM IS ONE DERIVED BIT (`firstActionOwnsRoom`)

The briefing beats (`staging` / `standing`) recede the deployment's queue and
«РАЗЫГРАНО»; every other stage state hands them back. It is ONE computed with
ONE watcher — never a release at the entry plus a return on some specific
prompt-watcher, which is what shipped first and broke Valley Trust: the
return's watcher carried a `stage === 'performing'` guard and fired BEFORE
the flush that set that stage, so the room stayed away. The drawn preludes
were then dealt into a receded queue (no visible deal at all) and the chosen
prelude had no measurable shelf to fly to, so it committed in one frame —
both reported as «без анимации».

Two rules the bit encodes: **`performing` gives the room BACK** (the action's
own follow-ups are what need it — the candidates are dealt INTO the queue and
the pick flies to the shelf), and **it never becomes a second writer** — an
embedded reveal claimed by the action recedes/returns the room in the claim's
own phrase, so the bit yields to `embedActive` on both edges. A deal also
never measures a travelling surface: `launchDeal` re-arms while `roomSettling`.

## CLAIMED ≠ PRESENTING (and why the claim is optimistic here)

Everything the first action sets off presents INSIDE this workspace, so the
claim is placed OPTIMISTICALLY: a bespoke action's preview cannot promise the
draw its own follow-up will make (Valley Trust advertises no cards, and the
prelude the player then picks draws its own) — and a missing claim sent that
batch to a standalone full-bleed «Получены карты» over a workspace that had
already let go. The outcome mechanism is built for optimism:
`reconcileWorkspaceOutcome` drops a claim a tick after the response when
nothing turned out to be embeddable.

That makes the second half mandatory: **`embedActive` (claimed) and
`embedPresenting` (on screen) are different questions.** Lifecycle reads the
claim (suppression of standalone presenters, the scene's return, «the
deployment may not settle»); everything about PRESENTATION reads presenting —
the crumb's tail, the room receding, the input guard, the status line, the
briefing's visibility. Keyed on the claim, an optimistic claim emptied the
room and titled it «ДОБОР КАРТ» for a draw that never came, hiding the
candidates it should have been dealing.

**And the flow may not finish inside its own cinematic.** A draw's cards come
off the deck BEFORE its reveal event exists, so `deckDrawHolds()` is part of
both quiet predicates, the submit's round trip counts as chain work, and the
stage's leave is CONFIRMED a tick + a frame later (same contract as the
placement barrier's release).

## AN UNATTRIBUTED DRAW IS THE OPEN WORKSPACE'S

The server names a draw's source from the RUNNING EVENT SCOPE, and a
corporation's first action used to establish none — so Celestic's «reveal
until 2 floater cards» reached the client with **no source at all** and, with
`workspaceClaimsDrawReveal` keyed on a name match, belonged to nobody: a
standalone full-bleed «Получены карты» over a start workspace that was
standing right behind it. Two changes, one on each side:

* **Client (the general rule):** a claim that admits `'draw'` takes a
  SOURCELESS batch. Every presenter that could compete for one is identified
  BY its source (tile / colony / global parameter — still excluded), so «no
  source» means *nothing is known*, never *not ours*. If a workspace is open,
  it hosts the draw; a modal over an open workspace is never the answer.
  ⚠️ This REVERSED a documented line in `consoleWorkspaceOutcome.spec.ts`
  («an unattributed draw is the deck-draw scene's, never a workspace's») —
  the spec now carries the reversal and its reason.
* **Server (attribution quality):** the first action runs inside the
  corporation's own event scope (`beginAction {kind:'corporation'}` …
  `endScope()` in `Player.takeAction`), the same shape a card action uses. Its
  log line heads the journal group, and everything it produces — draws
  included — is attributed to the corporation instead of to nothing.

…and neither of those was enough, because the claim was being dropped before
the cards existed. **«The embed fell» is not «the batch is gone».** A drawn
batch legitimately has NO embedded surface for the whole DEAL: the reveal is
withheld while the cards physically come off the deck (`rawDrawnRevealPending`
is false by design while `deckDrawHolds()`), so the teleport target vanishes
mid-flight and returns when the reveal assembles — ~8 s for Celestic's
reveal-until-2-floaters. The `embed-fell` release fired in that window and
killed the host of a batch that was on its way. It now yields to three
positive signals: the deck is dealing, a reveal is pending, or the SERVER
still holds an unconsumed reveal (`playerView.cardDrawReveals`) — the last one
is authoritative a full cinematic before the client can render anything.

Two more durability terms came out of the same investigation: the start
workspace lives while **its own stage machine** is running (the claim is
transient by design; a frame whose life hangs off it dies in the gap between
«the ledger drained» and «the cards arrived»), and the reconcile keeps a
start claim for the stage's whole span — the same carve-out the colony and
hydro claims already had.

⚠️ **Diagnostics lie too.** `__conColonyDiag.lastRelease` split the release
REASON (one line, `«reason» @ms`) on `\n` and took `slice(1)`, so it always
read empty — two investigation rounds were spent believing «nobody released
it» while the claim was demonstrably gone. It reports the reason verbatim now,
and that is what named `embed-fell` in one look.

## THE HERO SIZE BELONGS TO THE BRIEFING

The seat carries a hero-sized corporation while the briefing is what the
player is looking at. The moment the action opens a step, the SUBJECT moves
to those cards and the seat returns to its context size — a hero-sized
context covers the receiving zone and the «РАЗЫГРАНО» shelf, which is exactly
what it did. Not transitioned: `width` is not animatable by contract and the
inner `zoom` cannot transition with it, so the change rides the room's own
return instead.

## THE STAGE MACHINE LIVES IN MODULE STATE

`consoleStartState.firstAct` (+ `firstActionSeen`), not the scene's `data()`:
a collapse PARKS the frame and `workspaceFrameMounted` counts live frames
only, so the workspace UNMOUNTS — a component-local machine reset on every
restore and re-entered the stage from scratch, replaying the corporation's
rise and the room's recede («РАЗЫГРАНО показывается и сразу исчезает»). On
remount the scene only re-establishes the SEAT and applies the receded pose
INSTANTLY (`poseRoomReceded`), with `.con-start--roomheld` hiding the room by
class until that pose lands, so not even one frame paints.

## THE JOURNEY KNOWS ITS SHAPE UP FRONT

`ClientCard.hasFirstAction` — generated in `export_card_rendering.ts` under
exactly the condition `Player.playCorporationCard` uses to fill the ledger
(`initialAction !== undefined && initialActionText !== undefined`; 33 corps
today). The chapter is therefore in the rail from the first frame of the
deployment for the corporation the player CHOSE, instead of popping in when
the corp lands. Only a MERGER's second corporation — genuinely unknown until
picked — still joins dynamically, with the `--arrived` beat.

## Two defects the stage exposed in surfaces around it

**① The journey rail ate its last stage.** `.con-jrail`'s width is BOTH a
geometry reserve (so a phase exchange never moves the header) AND an
`overflow: hidden` clip. The reserve was 44rem; the deployment's full house
(КОРПОРАЦИЯ + ПРОЕКТЫ + ПРОЛОГИ + ПЕРВОЕ ДЕЙСТВИЕ + ГОТОВО) measures
**44.25rem** at FHD — so the day the conditional stage joined, «ГОТОВО»
silently fell off the right edge. Reserve raised (50rem / 47rem on the ≤1600px
tier, where tightened paddings shave ~2rem), but the real guard is the e2e
assertion that **every rail item is fully inside the rail box** — and the
first-action spec now runs WITH preludes + a buy, because a no-prelude game
fits any reserve and would have watched the bug ship.

**② «Ожидаем других игроков» while waiting for nobody.** The ceremony status
rail printed that string as a blanket fallback for «nothing is focused» — so
every gap of the deployment (a submit round trip, the beat between two stages,
the whole first-action stage) told a SOLO player they were waiting for a bot
that was not moving. A line that names a wait must be able to name WHO:
`startWaitMate(view, live)` returns the first genuinely ACTIVE opponent, and
the rail says «Ожидаем ход игрока X» only then — otherwise it stays silent.

## A DEPLOYMENT IS A SEQUENCE — the next stage may not start over the last one

The stage's entry used to be a LIST of the shapes the previous work can be in:
the prelude prompt, the candidate pick, the sponsor's hosted hand, a hero in
flight, a live reveal, a non-empty queue, `payProjects`, an arriving card. Every
one of those is true, and together they can only ever cover the chains somebody
thought of.

**«Эпатажный спонсор» → «Деловые контакты» was the one nobody had.** The
prelude plays a project from the hand; the project's look-4-keep-2 raises a deck
PICK — a prompt none of those terms names. With the preludes otherwise finished
the stage stood up ON TOP of the four cards the player was choosing between, in
its «wait for your turn» pose, with no way back to them.

So the gate is stated in its GENERAL form, beside the enumerated ones rather
than instead of them (`startFlowOtherPromptStands`): the server asks a player
exactly ONE thing at a time, so **«a prompt is standing and it is not this
stage's own move» IS «the work before this stage is still owed»**, whatever
produced it.

The two edges differ by exactly one prompt — the ordinary ACTION MENU:

* **ENTRY** — the menu is NOT quiet. The start flow is still running, and a
  menu inside it is a bonus window the workspace serves through a stage of its
  own.
* **LEAVE** (`firstActionChainQuiet`) — the menu is the honest END: the game
  proper has begun. Holding the stage for it would leave the workspace standing
  for the rest of the game.

Matching the menu is the ONE sanctioned title check (`actionMenuTitles.ts`: the
server SETS the title from those plain-string constants and the client DETECTS
it from the same module, so i18n never rewrites it — see cross-cutting
invariant 1).

The other half of the same report is in `docs/claude/console/workspace-band.md`
§ ШАГ КОНЧИЛСЯ, ПОТОК — НЕТ: the pick belongs INSIDE the workspace, and once
it does, the stage has an embedded step to see and would have waited anyway.
Both were shipped together, and both are needed — the claim answers «whose is
this artifact», the gate answers «may the next stage start», and a prompt this
workspace cannot host would still hit only the second one.

## THE AWARDS ARE A SCENE STEP OF THIS STAGE (Vitor, 2026-09-05)

Vitor's first action («fund an award for free», `awardFundingPrompt.free`)
used to open the awards surface LATERALLY — `openSheet('awards')` →
`enterWorkspace` → an overlay frame standing OVER the still-painted start:
the MA screen titled itself «НАГРАДЫ» while the start's own «… › КОРПОРАЦИЯ ›
ПЕРВОЕ ДЕЙСТВИЕ» head bled through underneath (the `.con-ma` plate is
translucent by design), the breadcrumb restarted, and the nesting was stated
nowhere — the reported violation of «a workspace is one flow».

Now it is a HOSTED SCENE STEP, the hydro→colonies shape:

* **The registry decides, per PAIR.** `frameSteps` accepts a per-guest record
  (`{awards: 'scene'}` on the start row): the hand/colonies steps keep their
  teleport embed (the deploy zone is their room), while the awards — a
  full-height instrument grid — take the WHOLE scene. The tiles keep the
  exact full-scene composition of the standalone screen; the nesting lives in
  the HEADER only, which is precisely the point of `'scene'`.
* **The door forks structurally.** `openShellTaskSurface`'s awardFunding arm
  pushes a hosted frame when `workspaceHostForStep() === 'start'` (subject +
  `sourceCard` = the corp from `consoleStartState.firstAct.corp`, phase
  `committed` — the or-option is consumed, this step is past its flow's
  commit boundary; anchor `{type:'prompt'}`). Anywhere else (a merger-played
  Vitor mid-game) the lateral door stays.
* **The start hides paint-only** (`startSceneVisible` gains
  `!workspaceHostYieldsScene('start')` — the scene's own `yielded` prop), and
  is deliberately NOT part of `sceneHandedOver`/`pickBridgeActive`: its hide
  fires no transition hooks, and counting it would make the director resolve
  the GUEST's entrance instantly (the awards would pop in instead of playing
  their surface enter).
* **The header is the STACK's.** `ConsoleMaScreen` renders `workspaceStackCrumb()`
  whenever its frame is nested (`СТАРТ ПАРТИИ › VITOR › НАГРАДЫ` →
  `› СОБСТВЕННИК › СПОНСОРСТВО` → amber `ЦЕРЕМОНИЯ`) and publishes its stage +
  subject UP (`setWorkspaceFrameStage/Subject`, base subject = the frame's
  `sourceCard`); the descended award becomes the carried subject, exactly the
  hydro-colonies family law.
* **B = «Свернуть» the WHOLE flow** (`collapseWorkspace` — the park at full
  depth; the board-home restore card + `restoreDeferredTask` bring back
  [start, awards] and re-seat a suspended pre-commit detail from the draft).
  The category bumpers are NOT offered inside the step (a lateral move would
  truncate the very frame the task stands on).
* **The ending is the existing one**: the ceremony plays inside the stage,
  `onMaCeremonyDone` → `leaveWorkspace()` pops ONE frame, the start is
  revealed and finishes its own first-action leave. `firstActionEntryDue` /
  `firstActionChainQuiet` already hold through the step via
  `workspaceFrameHasNested('start')` + `startFlowOtherPromptStands`.

Guard: e2e `console-vitor-award-step.spec.ts` (the live journey — first
action → hosted scene, no start bleed-through, the stack crumb, no bumpers,
the collapse/restore round trip, the descend, the in-stage ceremony, the
start's return and the deployment's conclusion). Unit: «a scene handover is
decided per host-guest PAIR» in `consoleWorkspaceStack.spec.ts`.
⚠️ The spec drives the UI path on purpose: the API seed's restore-entry of
the first-action stage is a known pre-existing stable failure (the 2026-09-03
start cluster — «стадия стоит, тело пустое»), unrelated to this step.

## THE SEAT HAS ONE OWNER — the transition model (2026-09-13)

*(Written BEFORE the rework it governs; the code follows this table.)*

Three state layers, never mixed:

| Layer | Owner | Facts |
| --- | --- | --- |
| **GAME** (authoritative) | server | `pendingInitialActions` (the ledger), `waitingFor` + `promptId`, the tableau, `gameStateVersion` |
| **INTERACTION** (derived) | client, pure | `firstActionOwed` (ledger ∪ live prompt), `firstActionCandidates` (every owed corp whose option is LIVE), `startFlowOtherPromptStands`, the claim (`workspaceOutcomeState`), the yield (placement / excursion) |
| **PRESENTATION** | the scene | `firstAct.stage` + `corp` + `submitting` (module state), THE SEAT (`embedSource*` — one card, one owner), the room latches (`queueReleased` / `playedDockReleased`), the flights in progress |

**Operation identity** = `firstAct.corp` (a corporation owes ONE opening move
per game; a Merger's second corp is a different identity, and the campaign
re-plays a lineage corp in a NEW game). A state re-observed (a watcher
re-firing, a restore, a refresh mid-stage) never restarts the operation: the
seat funnel is idempotent on `(owner, card)` — a seat that already holds the
card, or is flying it, answers the same promise.

**THE SEAT FUNNEL** (`src/client/console/startSeat.ts` — `take(owner, card)` /
`release(owner)`; the two flights, `emergeFlight` and `settleFlight`, are
`ConsoleStartScene`'s, which hands them to it and calls neither): every emerge /
settle of the source seat goes through it, and it refuses a foreign owner. A
take whose seat holds another card settles that one first, in the same
operation (the Merger handover). Owners:
`'effect'` (a queue play's draw — the source card parks in the seat while the
reveal presents), `'firstAction'` (the corporation of the stage),
`'bonus'` (the granting card of the «Фора» window). One flight at a time:
a request that arrives mid-flight is queued behind it (never a second proxy
of the same card), and a request for the card already seated is a no-op.
Every flight carries an episode token; a continuation whose token is stale
applies NOTHING (it only disposes its own proxies).

**EVERY STEP ASKS FOR ITS SOURCE** (2026-12-13). A step that comes on screen in
this workspace — the drawn cards, a pick, a payment, a woken effect — asks the
seat for the card it belongs to (`seatStepSource`, the reaction that also lets
the room go). A draw's own event asked alone before that, at its edge: a payment
has no such event (Galilean Mining's 5 M€), and the event of a project played
from the hand step had passed before the claim came to the start (#412). Nobody
asked, so the card stayed on «РАЗЫГРАНО», and the shelf that waits for its card
to be taken lay over the step. Where the ANSWER asks the play's own question
(`playClaimAnswersFor` — the list the shell's reconciler reads), the hero flies
straight into the seat (`seatFromAnswer`): one flight. A step that stands with
its card still on the shelf after the take is over names itself:
`invariant/start-step:source-unseated`. The surfaces of a step stand clear of
the seat by measuring it (`sourceSeatReservePx`).

**The seat follows the batch (#420).** A second action may draw while the first batch is still on the table; it comes on with
no empty table between. The head and L3 name the batch's own card, so the seat takes that one too (`batchSourceCard`), and a
batch no card of this table drew leaves the seat empty.

**A HAND-OVER IS ONE TURN** (2026-12-01 — the autopilot's `opening-disagree`,
game 170002). The scene says what it serves from what moves and what stands,
and a flush between two writes is a reading of it: a stage begun whose card did
not fly yet, a card landed whose briefing did not stand yet, the same two on
the way back («Фора»'s sub-stage left with B), and a scene mounted with an
entry due that its mount had not asked yet each read as «the start serves
nothing» under a live question. So what takes over is written in
the turn its predecessor ends:
- an operation of the seat says it is STARTING (`starting`, counted as motion)
  in its caller's turn, to the turn its flight starts;
- its END writes what it means: a landing's `seated` (the stage stands) on
  every road to the seat — flown, seated without a flight, or held already; a
  settle's `home` (the sub-stage is gone). Every way the first action comes to
  its seat is `seatFirstAction`;
- an end hands over to the operation that waits next;
- the entry a MOUNT owes is the mount's own beat, to the tick that asks it.

None of it hides a stuck stage. An operation QUEUED behind another says
nothing (behind one that never ends, its stage has to read as serving nothing),
and `staging` itself is no motion: the opening's door still ends it by its
heal. Guards: `tests/console/startSeat.spec.ts` (each hand-over alone, and the
hung queue), `startSeatOneMover.spec.ts` ⑦ (the shape), the bottle's
`replayFirstActionEntry` (the whole entry, and a stuck one).

**The stage machine** (`idle → staging → standing → performing → leaving → idle`):

| From | Event (initiator) | Guard | To | Presentation (seat / room) | Pad + bar owner |
| --- | --- | --- | --- | --- | --- |
| idle | `firstActionEntryDue` rising (scene watcher / mount) | not nested; owed; a corp is known; no other prompt; not yielded; nothing hosted | staging | `seatFirstAction(corp)` (the funnel's `take('firstAction', corp)`) — the emerge flight (a RESTORE re-poses instantly, no flight); the room recedes (`stageOwnsRoom`) | scene; input locked (B swallowed) |
| staging | the seat landed | still staging, same corp | standing | the briefing mounts (CSS enter) | scene; A iff actionable; LB/RB cycle the seated corp when ≥2 are live; B = collapse |
| standing | A (player) | actionable, not submitting | standing + submitting | claim (optimistic), submit | locked (the latch) |
| standing + submitting | the response (transport) | the prompt is gone → | performing | the seat STAYS with the corp (owned); the room comes back for the follow-ups | the follow-up's owner |
| standing + submitting | the response | the prompt still names THIS corp (a refusal) | standing | — | scene |
| standing + submitting | the response | the prompt names ANOTHER owed corp | standing → staging | `swapFirstActionSeat(next)`: settle A, emerge B — one take | scene |
| performing | follow-ups (placement yield, embedded reveal / pick, colony…) | — | performing | the seat is UNTOUCHED by the claim's release (`runStartEffectReturn` settles only an `'effect'`-owned seat) | the follow-up |
| performing | the ledger re-raises a corp (owed ∧ chain quiet, confirmed off-flush) | — | staging (next corp) | `swapFirstActionSeat(next)` — the same one take | scene |
| performing | owed = false ∧ chain quiet (confirmed off-flush) | — | leaving | room return, then the funnel's `release('firstAction')` — the ONE settle home | scene |
| leaving | the settle landed | — | idle | — | `deploymentSettled` → release |
| standing / performing | collapse (B) or unmount | not staging / submitting | (module state kept) | on remount: re-pose the seat, no flight | board |
| any | a refused submit | — | standing (CTA re-armed) | — | scene |

**Reconciliation rules the table encodes:**
1. *Animation completion ≠ action completion.* The stage leaves on the
   INTERACTION facts (ledger drained, chain quiet) and only then plays its
   closing motion; a flight's end never advances the game.
2. *A state update alone never replays a shown animation.* The seat funnel's
   idempotence + the module-state machine + the restore pose (no flight on
   remount) cover refresh, collapse/restore and the watchers' re-fires.
3. *A stale callback changes nothing.* Episode tokens on every flight; the
   `staging → standing` continuation checks the stage AND the corp.
4. *One owner per running sequence.* The stage owns the seat from `staging`
   to the end of `leaving`; the effect flow (claim lifecycle) may settle only
   what it seated. The reported loop («поднялась → телепорт вниз → снова
   поднялась») was exactly two owners writing one seat: the claim's release
   (`embedActive` falling — the reconciler drops the optimistic claim a tick
   after the answer) settled the corporation home while the stage was
   `performing` (measured: the settle flight ran INVISIBLY under the yielded
   scene, so the player came back to an empty seat), and the next stand
   re-emerged it.
5. *A nested prompt pauses the parent with context.* A yield (placement) or
   a hosted step keeps `stage = performing` and the seated corp; the return
   continues at the same stage — never a re-entry from `idle`.
6. *Availability / awaiting / chain complete / visual complete are four facts:*
   `firstActionActionable` (the option is live) · `submitting` (the answer is
   on the wire) · `firstActionChainQuiet` (every follow-up returned) ·
   `seat` flight promise (the motion).
7. *Interruption never leaves a lock.* Every flight is `guarded` (bounded),
   an unmount disposes the proxies and keeps the machine, and the seat
   self-heal (`firstActionSeatMissing`) goes through the funnel too.
8. *Player choice.* With several owed corporations the server's `OrOptions`
   offers one option EACH; the stage seats the first live one and lets the
   player cycle (LB/RB) — never a hard order.

**Server vs client guards.** The server already guards the game: one
prompt at a time, `promptId` / `STALE_PROMPT`, the ledger drained inside
the option's own `andThen`. The client owes only presentation
consistency; nothing here re-submits an action on a re-render or an
animation restart (the submit is the player's A, latched by `submitting`).

## THE QUEUE'S PRELUDE IS A FORECAST DOOR TOO (TR82 Proteus, 2026-10-27)

The focused Prelude of the deployment queue reads «Сработает» on the ceremony status rail (`[data-start-prelude-forecast]`)
off the forecast `prefetchPlayRewards` already fetches (`playForecasts`); R3 opens the SAME layer of host `'start'`
(`startForecast` — the first action's briefing while it stands, else the queue's Prelude; `startFxStage` names the tail
after the stage the door stood on), the bar advertises R3 (`queueEffects`). And the deployment does not settle under a
table's answer still playing on the shelf (PL-1093 — `card-reaction.md` § TR82).

**ONE PLACE, ONE PHRASE ONE LEVEL DEEPER (P79 · DI, the owner's frame of 2026-10-31).** The answer stands ONCE on the
scene — on the rail, for the focused card: the reading line under a queue card carries the verdict only (it had grown a
second `ConsoleForecastRow`, two R3 keys for one fact). The rail is one line of three zones: the name (the one that
ellipsizes) · the state pill (gives way next, its own ellipsis) · the answer (never shrinks): the kicker «⚡ СРАБОТАЕТ» in
quiet tracked caps (TV — the couch floor), the chips ≥ 1.4 × it (`.con-start__prelude-forecast` re-tunes the compact
chip tokens), the ONE R3 key last. R3 opens the SAME layer instance in the QUEUE's space: the room (`.con-start__fxhost`)
takes the lane beside the focused prelude (`--queue` + the two insets of `startQueueFxLane`, measured at the press — the
WIDER side of the hero, the deployment's whole height, so the panel's foot is the rail's top); a lane narrower than 50 rem
takes the explorer's narrow composition (`--narrow` → `.con-efx-forecast-plate()`, the Deck's dossier-as-a-plate — the
composition only, the type stays the profile's). The phrase is the composers' (`consoleForecastFocusMotion`), its outside
parts ARMED by the host (`openForecastHost(…, browse)` → `armForecastDoor`): the rail row's content RELEASES, the queue's
other blocks and the shelf RECEDE on the timeline (never a CSS class with a transition — `con-start--queuefx` is a state
marker only), the panel UNFOLDS from the row's own span seeded on its foot right over the rail (`seedInside` — the clip
never paints outside the panel), the zones cascade; B / R3 — the same timeline back, the row's content returning where the
panel went in. The hero (`[data-forecast-hero]`), the rail, the crumb's root and the bar's frame never move. The first
action keeps its own room and door. Witness: e2e `console-start-forecast-door` (fhd · tv4k · deck).

## THE DEPLOYMENT AT ONE GLANCE (TRP0 · DE, 2026-10-31)

The queue of «СТАРТ ПАРТИИ › ПРОЛОГИ › РОЗЫГРЫШ» is the first screen of every game, and it read as two small cards in a
column of empty glass, with the only reading of «can I play it / will it burn / what does the table answer» living in the
pinned rail for the ONE focused card. Four rules, all static composition — the stage motion (RELEASE → UNFOLD, the hero
flights, the directors, the latches) is untouched:
1. **The size is solved from the box** — `console/startQueueLayout.ts` `startQueueLayout` (pure, spec'd): the queue's box,
   the row's other blocks measured (the bought projects, the campaign rows), a ROW CAPACITY of four (one to four cards share
   ONE geometry — a card that leaves never makes the rest grow; five and more take a second row), the room under every
   card reserved (the A pill, the reading line), the ceiling the natural frame × uiScale. The scene observes
   `.con-start__queue` and publishes `--con-start-qzoom` (+ `.con-start__queue--solved`); never during a hero flight.
2. **A reading line under every corporation / prelude** (`startQueueReading` → `[data-qcard-reading]`,
   `data-qcard-verdict` = playable · waiting · lost · none): the verdict WORD (`Можно разыграть` · what a waiting prelude
   lacks · «Сначала: <пролог>» with exactly one enabler). Never a fact of the face and never the table's answer (P79 · DI
   — it stands once, on the rail; the section above). Absolute under the card's foot, counter-zoomed to root rem, the same
   in every focus state.
3. **The shelf's empty place is a SOCKET** — one hairline in the shelf's tone, no dashed box, no light pool; the same
   geometry (it is the landing a flight measures). The family cap prints no «0».
4. **The hero by size** — the focused card `scale(1.06)` from its foot (the cursor clock), never on a departing card; its
   reading line counter-scales, so no line moves while the cursor walks. The A pill is counter-zoomed to the profile's root
   rem (`.78rem`) once the size is solved — one A, the risk stage's face as before.
Witness: e2e `console-start-queue-scene` (fhd · tv4k · deck).

## A CORPORATION'S REVEAL IS THREE STORIES OF ONE PRESS (PC03 Sagitta, 2026-11-05 — ledger GU)

A corporation whose own play SEARCHES the deck and ANSWERS ITSELF into the row its printed start fills (Sagitta: 31 M€ printed, «draw a card that has no tag», +4 M€ «including this») tells three stories with ONE press, each from its own printed cause, one teller each — and the stand `console-sagitta` (A) pins the order the product already plays:

1. **The printed start** — the hero's wave: «+31» born on the printed M€ square, the productions off the production box; the row reads 0 → 31 on the touchdown. The corporation's own answer is NOT in it (`startBonusGain` / the setup stage read the printed start, the answer is the reaction framework's).
2. **Its own answer** — the corporation rises as the reactor on the start scene and its +4 leaves the EFFECT row's printed «4», one token per M€; the row ticks 31 → 35 per touchdown.
3. **The search** — the deck deals from its pile inside the start's body (`.con-start` — the host never swaps its body), the badge «ВСКРЫТО 4 · ПОЛУЧЕНО 1 · СБРОШЕНО 3 — БЕЗ МЕТОК ✕», the discards to «СБРОШЕННЫЕ» with their tags, the card to the hand on the take.

The server's queue runs the draw BEFORE the payout (`Priority.DRAW_CARDS` < `GAIN_RESOURCE_OR_PRODUCTION`); the console tells the answer first because the reveal is a surface that asks the player (A to take) and its ENTRY waits for the table's answer of the same response (§ prompt admission, `table-answer`) — every frame stays true (the reveal touches no M€ row). No new teller, block or hold was added for this card; a fifth story of the same press must enter through the same doors. While the stories 1–2 play, the crumb already names the search («› ДОБОР КАРТ») over the outcome stage — the P54 grammar of a start draw (the hero presides as «ИСТОЧНИК»).

## A FIRST ACTION THAT DRAWS AND DISCARDS IS ONE PHRASE (PC05 Spire, 2026-11-05 — ledger GW)

«Draw 4 cards, then discard 3 cards» (Spire) asks the discard in the DRAW's own response. The server seals the draw by
the pause it names (`sealCardDrawReveal({kind: 'discard', card})` — the Pluto pair) and marks the discard
(`discardPrompt.source = {kind: 'corporation', card}` — `cardDiscard` names a corporation by ITS kind). The phrase, as
the stand `console-spire` (A · H) pins it:

1. **The briefing names both steps** — the draw chip «+4» and «ДАЛЕЕ · Затем сбросьте 3 карты с руки — любые три, в том
   числе только что взятые» (`firstActionPreview` — the discard is a promised STEP, never pre-collected).
2. **The draw** — dealt from the deck pile INTO the start's body (the press's claim — `claimPlayOutcome`), taken as ONE
   batch, the crumb «СТАРТ ПАРТИИ › SPIRE › ДОБОР КАРТ».
3. **The discard** — only after the take: the start's HAND STEP (the P55 road — `startStepDiscardOf` reads a starting
   corporation beside a prelude), the album in `.con-start__handslot` with every card of the hand, the drawn ones wearing
   «НОВАЯ КАРТА» (`deferredDiscardFresh` armed at the press — the composer's own arm), the crumb «… › SPIRE › СБРОС
   КАРТ», «RT СБРОСИТЬ 3», a full set a NAMED refusal («Лимит 3/3 достигнут — снимите выбор…», `data-hand-set-full`).
4. **The crumb never steps back** — between the take and the album the start OWES the step and names it already
   (`deploymentCrumb.owedStep` — «… › SPIRE › СБРОС КАРТ», never «КОРПОРАЦИЯ › ПЕРВОЕ ДЕЙСТВИЕ» for the gap).
5. **A reload** in the draw or in the discard stands the start back up around its step — `startFrameLive` § 1b (the
   ledger drained at the option take, so § 1 no longer holds; the action phase stands before the PRELUDES gate).

The «ДО» frames (before any client edit) showed the class: the discard was a PLATE over the start («СБРОС КАРТЫ · A
Открыть»), the A presses opened nothing, and a reload lost the step — the predicate of the start's discard step read a
PRELUDE with `kind: 'card'` only. No new block, hold or surface: the step is the P55 step, the mark the composer's.

## Guards

`tests/client/components/console/startFirstAction.spec.ts` (stage model + the
sequence law at both edges),
`console-firstact-lifecycle-probe.spec.ts` (e2e — the seat-owner law on a
real table: a single corporation through the placement excursion, and TWO
owed corporations through Merger in both orders (placement → draw, draw →
placement): one rise per corporation, never two start proxies in the air,
a standing stage never loses its seated card, never stands without its
briefing, and the deployment releases; the in-page recorder prints the
whole timeline — `__conStartDiag` beside the DOM facts — on any red),
`startBoardExcursion.spec.ts` (barrier policy), `consoleCorpFirstAction.spec.ts`
(routing fork + serving surfaces), `consoleStartState.spec.ts` (conditional
journey stages + crumb + deferred copy), `consoleStartUi.spec.ts` (the bar's
first-action states), and e2e `console-corp-first-action.spec.ts` (the stage
end-to-end + a mid-chain-flash witness), `console-reveal-priority.spec.ts`
(the stage never paints under a reveal), `console-community-marker.spec.ts`
(a marker-placement first action through the stage),
`console-sponsor-play-outcome.spec.ts` (the sequence law + the re-homed claim on
a real board: the pick embedded, no stage over it, the first action LAST).
