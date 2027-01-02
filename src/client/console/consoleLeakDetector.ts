/*
 * CONSOLE LEAK DETECTOR — CTS phase T0 (docs/CONSOLE_MODE_CONCEPT.md §CTS-7).
 *
 * Makes mixed/broken input states VISIBLE instead of silent. Two checks,
 * run on a light 1 s interval while console mode is active:
 *
 * 1. STRANDED PROMPT (the production bug class behind "only the pill is
 *    visible"): the server is waiting for input, the console does NOT
 *    serve it natively, and NO surface (a console task / scene) is
 *    actually rendered. → `state.stranded` drives the
 *    honest guard panel in ConsoleShell + a one-shot console.warn.
 *
 * 2. STALLED FOREGROUND (`consoleForegroundWatchdog`): the console claims the
 *    foreground is occupied, but nothing is RENDERED to justify it and the
 *    player is demonstrably blocked (queued events that cannot be delivered
 *    and/or a live prompt). Unlike check 1 this one ACTS — it expires the
 *    stale claims so the queue drains and the held prompt mounts. It runs
 *    BEFORE check 1's early-returns on purpose: the freeze it exists for lives
 *    exactly where the stranded guard is disarmed by contract (a held announce
 *    gate counts as "served", so that case produced no guard at all).
 *
 * (The desktop-surface telemetry pass retired with the desktop DOM in the
 * desktop-removal waves — there is no desktop surface left to report.)
 *
 * Check 1 is read-only; check 2 shares its single querySelector pass and
 * writes only presentation state, never game state. Stops with the shell.
 */

import {reactive} from 'vue';
import {consoleSessionScope, sessionState} from '@/client/console/session/consoleSession';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ConsoleTask, taskFor, SHELL_NATIVE_KINDS, SHELL_SECTION_KINDS} from '@/client/console/consoleTaskRouter';
import {inputTitleText} from '@/client/console/turnIntents';
import {translateMessage, translateText} from '@/client/directives/i18n';
import {Message} from '@/common/logs/Message';
import {govScaleFocusState} from '@/client/console/consoleGovScaleFocus';
import {blockingAnimationHoldCount, isAnimationHoldActive} from '@/client/components/presentation/animationHold';
import {boardBeatParkPending, boardBeatParkState} from '@/client/console/boardBeatPark';
import {isConsoleHandPickActive} from '@/client/console/consoleHandPick';
import {decisionPromptStamp, effectDecisionState} from '@/client/console/effectDecision/effectDecisionState';
import {announceIsBlind, isMandatoryGateHeld} from '@/client/console/consoleMandatoryGate';
import {sittingRiseOwed} from '@/client/console/parliament/sittingRise';
import {sittingAskResolution} from '@/client/console/promptSource';
import {agendaReactionOf} from '@/client/console/parliament/agendaReaction';
import {sittingTailVenusBonusOf} from '@/client/console/parliament/consoleSittingFlow';
import {resetForegroundWatchdog, runForegroundWatchdog} from '@/client/console/consoleForegroundWatchdog';
import {pageStarvedNow} from '@/client/console/kernel/frameWitness';
import {consoleParliamentUi} from '@/client/console/parliament/consoleParliamentFlow';
import {stackServes, workspaceFrameHasNested, workspaceFrameKnown, workspaceFrameRenders, workspaceHostForStep, workspaceFrameSelector, workspaceKindSpec, workspaceLateralBackTarget, workspacePageOver, workspaceStackCollapsed, workspaceStackState, workspaceSurfacesFor, workspaceVerbTrail, yieldedStackServes, WorkspaceFrameKind, workspaceStackStand} from '@/client/console/consoleWorkspaceStack';
import {ALL_WORKSPACE_KINDS, BEAT_SURFACES, OWNER_SURFACES, SCREEN_SHADOW_CONFIRM_TICKS, ScreenCurePlan, ScreenOwner, ScreenShadowFinding, ScreenShadowStreak, advanceScreenShadowStreak, expectedScreenOwners, noteScreenShadowPass, planScreenCure, recordScreenShadowFinding, screenCureArmed, screenShadowKey, screenShadowLog, screenCurePlanText, screenPromptShape, screenPromptToken, screenShadowVerdict, screenCureArming} from '@/client/console/screenDirector';
import {StartServes, startServesSomething} from '@/client/console/startServing';
import {ownershipDigest, QuestionFacts, questionFactsDigest, servingOwnerOf} from '@/client/console/servingOwner';
import {noteOwnerEdgeLook, notePromptFlagsLook, noteServingOwnerLook} from '@/client/console/servingOwnerMeasure';
import {invariantBroken} from '@/client/diagnostics/invariant';
import {submitInFlight} from '@/client/console/session/pressState';
import {pageLeaves} from '@/client/console/loadingScreenState';
import {advanceHeldByNobody, HeldStreak, holdHasAMover, NO_HELD_STREAK} from '@/client/console/heldByNobody';
import {pageNow} from '@/client/console/kernel/flowClock';

/** Any of these rendered = SOME surface is serving the prompt. */
const SERVING_SURFACES: ReadonlyArray<string> = [
  'dialog[open]',
  // The CONSOLE-native reveal overlay (drawn cards / deck-check result / another
  // player's reveal). While it is up it OWNS the foreground — any pending prompt
  // is legitimately held BEHIND it (e.g. the Pluto draw+discard: the reveal
  // shows the drawn card, then the hand section serves the discard).
  '.con-reveal',
  // The full-screen START SCENE owns the foreground for the whole opening. It
  // can stay up while the underlying prompt is already the NEXT step held behind
  // it — the corp-bonus reveal running over the action menu (Polyphemos, no
  // preludes) or over Merger's 42 M€ payment. Any such prompt is legitimately
  // served behind the scene (mirrors `.con-reveal`).
  '.con-start',
  '.con-task-host', // CTS task host (T1 primitives / T2 cards / T3 payment)
  '.con-govsupport', // the dedicated Government Support (WGT) briefing panel
  // The Action Center (ДЕЙСТВИЯ КАРТ) — also the "select an action to repeat"
  // surface (ProjectInspection / Viron reuse it in repeat mode). Registered so
  // a repeat pick (source composer v-show-hidden underneath) is never stranded.
  '.con-cardactions',
  '.con-prodloss', // the dedicated production-loss surface (Ares hazard penalty)
  // The DRAW & SELECT surface («посмотри N карт колоды, оставь K»). It also
  // outlives its own prompt on purpose — the picks are still flying into the
  // hand dock — so it is a serving surface for that window too.
  '.con-deckpick',
  // The three that used to fall through to the DESKTOP modal: Stormcraft's
  // spend-heat and the Venus alt-track bonus share the `.con-lanes` chassis;
  // the planetary-event thresholds have their own root.
  '.con-lanes',
  '.con-ares',
  // NOTE: a DEFERRED task is handled by the `consoleTaskDeferred` early-return in
  // runLeakDetection, NOT by a serving surface. The legacy always-on amber chip
  // (`.con-banner--deferred`) that this list used to match no longer exists — it
  // was unified into the `.con-mandatory` card, which is deliberately HIDDEN while
  // the player browses the journal / a sheet / an inspection, so it cannot be
  // relied on as the deferred task's serving node. See setConsoleTaskDeferred.
  // PRESENTATION FLOW: while the compact AI-turn card / the «Разбор хода»
  // review is the foreground item, the mandatory task surfaces intentionally
  // hold off — the holding card / review IS the serving surface for that beat.
  '.con-notif--holding',
  '.con-bot-review',
  // The PLAYED-CARD HERO scene: a follow-up prompt committed at the landing
  // stays intentionally held through the short result beat — the hero stage
  // (mounted for the whole transaction) is the serving surface for it.
  '.con-played-hero',
  // The PATENT-SALE trade-terminal scene: the follow-up prompt committed at
  // the payout chip's touchdown stays held through the short settle — the
  // sale stage (mounted for the whole transaction) serves it.
  '.con-sale-hero',
  // The TILE-PLACEMENT hero: a follow-up prompt committed at the landing
  // stays held through the reward beat (printed bonuses paying out) — the
  // placement stage serves it for that window.
  '.con-tileplace',
  // The MARS NOMADS move: a follow-up prompt committed at the touchdown (an
  // ocean/temperature placement bonus) stays held through the reward +
  // restore beats — the hop stage serves it for that window.
  '.con-nomadmove',
  // The DECK-DRAW scene: the reveal modal is deliberately WITHHELD while the
  // cards are still coming off the deck, so a prompt committed alongside the
  // draw has no modal for that window — the draw stage (mounted for the whole
  // scene) is what serves it.
  '.con-deckdraw',
  // The EFFECT DECISION screen — it stands in for the task host on a marked
  // optional decision, so it is that prompt's serving surface.
  '.con-decision',
  // The MARSBOT ATTACK modal — it stands in for the generic card browser on a
  // marked hostile-effect prompt, so it is that prompt's serving surface.
  '.con-botattack',
  // The CARD-DISCARD scene: the discard answer closes the hand section while
  // the condemned cards are still flying to the pile, so a follow-up prompt
  // committed at the landing has no surface for that window — the discard
  // stage (mounted for the whole transaction) is what serves it.
  '.con-discard',
  // ANIMATION HOLDS (animationHold.ts): the viewer's OWN milestone/award
  // coronation and the terraformed scene's title plate (TR70 — the scene
  // holds mandatory surfaces for its bounded phrase, so the plate IS the
  // serving surface for a prompt committed alongside it, e.g. the claim's
  // payment or the finale's announce).
  '.con-macere',
  '.con-terraformed',
  // MANDATORY ANNOUNCEMENT (consoleMandatoryGate): while an interruptive prompt
  // is announced-not-opened, this card is its serving surface (B opens it). The
  // `isMandatoryGateHeld()` early-return above already covers the held state
  // even when the card isn't rendered (mid-animation); this is belt-and-braces.
  '.con-mandatory',
];

/**
 * Kind-SPECIFIC serving surfaces that are NOT a workspace.
 *
 * Every WORKSPACE that serves a prompt is derived from the registry
 * (`workspaceSurfacesFor` — a new workspace is a row there and nothing else;
 * this list is invisible to the compiler and would fail only at runtime, as an
 * amber guard over a screen that works perfectly). What stays here is exactly
 * what has no frame of its own:
 *  · `.con-composer--play` — the play-card pre-select composer, a PHASE of the
 *    hand's frame rather than a workspace;
 *  · `.con-sheet` — the generic bottom sheet;
 *  · `.con-composer--corpfirst` — the corporation first-action confirm modal;
 *  · `.con-draftwait` — the optional draft re-pick's calm banner.
 * (`.con-played` is NOT a serving surface any more — the `tableauPick` mode
 * that once handed a play's pick to the «Разыграно» overlay is gone
 * (`consolePlayCardComposer.ts`: both composers descend into the embedded
 * step; «Разыграно» is a BROWSING surface only). Keeping it here let a
 * stuck `projectCard` prompt hide behind an open «Разыграно» — audit п.25.)
 */
const EXTRA_KIND_SURFACES: Partial<Record<string, ReadonlyArray<string>>> = {
  // `.con-task` — the GENERIC shape (wave 2) is served by ConsoleTaskHost.
  projectCard: ['.con-sheet', '.con-composer--play', '.con-task'],
  corpFirstAction: ['.con-composer--corpfirst'],
  draftWait: ['.con-draftwait'],
  // THE FINALE's OFFER (RX35 — the law replaces the greenery, the plants buy data): no cell is asked, so no board
  // pick serves it — the finale context's offer stage does, the bar's A answering it (CI's autopilot on
  // `6ba4e117ff`, game 539: the offer stood with no surface at all, `stall (unserved) · holder: stranded`).
  choice: ['.con-context__finale[data-finale-stage="offer"]'],
};

/**
 * The guard panel reads a prompt's title exactly as every serving surface
 * does: a `Message` gets its parameters substituted and the translation's
 * plural groups resolved («Добавьте 2 делегатов на резолюцию»), a plain
 * string is looked up. Reading `message.message` raw shipped the template
 * itself («Добавьте ${0} {делегата|делегатов|делегатов} на резолюцию») on
 * the one surface whose whole job is to be honest about a prompt. A COPY is
 * translated, so the detector's pass never rewrites the model's own message.
 */
export function strandedTitleOf(title: string | Message | undefined): string {
  if (title === undefined) {
    return '';
  }
  if (typeof title === 'string') {
    return title === '' ? '' : translateText(title);
  }
  return translateMessage({...title});
}

export type StrandedPrompt = {
  inputType: string,
  taskKind: string,
  /** Translated prompt title (best effort — for the guard panel). */
  title: string,
};

export const leakDetectorState = reactive({
  /** A prompt with NO serving surface — drives the guard panel. */
  stranded: undefined as StrandedPrompt | undefined,
  /** A prompt surface MOUNTED but painted over by a full-bleed scene
   *  (`surface ← scene`) — dev evidence (check 3), never a mask. */
  covered: undefined as string | undefined,
});

/**
 * A prompt must be detected unserved on THIS MANY CONSECUTIVE passes before the
 * guard is actually shown — the guard is a DEV safety net for a GENUINELY stuck
 * prompt, and a WORKING console case can momentarily have no serving surface
 * during a hand-off (a drawn-cards reveal dismissing while the hand section
 * mounts, a section switch, a modal swap). Those transitions resolve in well
 * under one tick, so they never accumulate consecutive unserved passes; a truly
 * stranded prompt stays unserved every pass and still surfaces (~1 extra tick
 * later). The player must NEVER see the guard flash for a supported case.
 */
const STRANDED_CONFIRM_TICKS = 2;
/** The prompt key we've been counting unserved passes for + the streak. */
let unservedKey = '';
let unservedStreak = 0;
/**
 * …AND ALL THE LOOKS OF ONE COUNT ARE OVER ONE STACK (`workspaceStackStand`). The passes are a second apart; a player who folds
 * a workspace and takes it back inside that second begins a NEW hand-over, with its own time to stand its surface up. Added
 * together, two openings of a sitting's zone were «two seconds with no surface», and the plate of a dead screen flashed over
 * a question that worked (the bottle's opening 500065, 2026-12-26).
 */
let lookedOverStack = '';

/** Reset the stranded state + the debounce streak (a served / absent prompt). */
function clearStranded(): void {
  leakDetectorState.stranded = undefined;
  unservedKey = '';
  unservedStreak = 0;
}

/**
 * Live mirror of the shell's `consoleState.task.deferred`. A task the player
 * DELIBERATELY set aside (pressed B) is NEVER "stranded": its serving surface is
 * the unified mandatory-prompt card (`.con-mandatory`), summoned back with B on
 * the board home — but that card is intentionally SUPPRESSED while the player
 * browses the journal / a sheet / a quick selector / an inspection
 * (mandatoryAnnounceVisible gates on section==='board' && !journalState.open &&
 * sheet===undefined && …), so the DOM legitimately has NO serving node then.
 * Without this mirror the detector would false-positive the deferred prompt as
 * stranded (e.g. defer the 2nd Established-Methods std project, open the journal
 * → the guard flashes over a working game). Mirrors the isMandatoryGateHeld()
 * input; kept in sync by ConsoleShell. Module-level so it survives the App-level
 * playerkey remount.
 */
let consoleTaskDeferred = false;
export function setConsoleTaskDeferred(deferred: boolean): void {
  consoleTaskDeferred = deferred;
}

/**
 * Live mirror of the shell's `enterWorkspaceAfterHandoff` — a workspace entry the player PRESSED for (the plate's A
 * into the sitting / the draft) that waits for the screen handoff (`screenHandoff.ts`: a reveal not taken, a foreign
 * tile landing, a card into the dock). The beat is acknowledged (the gate no longer holds), the frame is not up yet,
 * and some of those reasons raise no animation hold (a parked landing holds nothing) — the prompt is served by the
 * entry that is owed, bounded by the director's ceiling. Without the mirror the amber guard reads the gap as a strand.
 */
let consoleTaskHandoffPending = false;
export function setConsoleTaskHandoffPending(pending: boolean): void {
  consoleTaskHandoffPending = pending;
}

/**
 * Live mirror of the shell's `taskSpacePending` — a task-host CHOICE whose
 * player-picked branch is a nested `SelectSpace`, now being answered on the
 * REAL BOARD in placement mode (`onTaskSpacePick` → `onTaskSpacePicked`).
 *
 * For that window the shell deliberately unmounts EVERY task surface (the
 * ConsoleTaskHost, the Government Support panel and the production-loss
 * surface all carry `taskSpacePending === undefined` in their `v-if`), because
 * the board IS the surface. But `waitingFor` is still the OrOptions, so
 * `taskFor` keeps classifying it as `choice` — NOT the shell-native `space`
 * kind — and no `SERVING_SURFACES` entry matches placement mode (`.con-board`
 * is always mounted, and `.con-board--live` also covers free inspection, so
 * neither can be registered without masking a genuine strand). Result before
 * this mirror: ~2 s into every such placement the amber guard covered a
 * perfectly working board.
 *
 * The case that shipped it: the FINAL GREENERY prompt ('Place any final
 * greenery from plants' — a `space` option + "Don't place a greenery"), where
 * the player necessarily spends longer than the debounce hunting for a cell.
 * Same shape as the World Government ocean. Mirrors the isConsoleHandPickActive()
 * rationale: a client-side hand-off to another surface is a SERVING beat.
 */
let consoleTaskSpacePlacement = false;
/** The finale's offer stage on the board's context panel (`finaleStageOf` · `offer`) — the board's branch of its `or`. */
const FINALE_OFFER_STAGE = '.con-context__finale[data-finale-stage="offer"]';
export function setConsoleTaskSpacePlacement(active: boolean): void {
  consoleTaskSpacePlacement = active;
}

/** The base list joined once — a selector LIST is ONE document traversal. */
const SERVING_SURFACES_JOINED = SERVING_SURFACES.join(',');

/**
 * Is ANY surface that could justify a foreground claim actually rendered? One
 * querySelector pass, shared by the stranded check and the foreground watchdog
 * (they ask the same DOM question for different reasons, so they must never be
 * able to disagree about the answer).
 *
 * PERF: this runs at 1 Hz for the whole session, and the per-selector form was
 * ~30 separate full-document traversals per tick (cost grows with the DOM,
 * which only grows over a long game). One `querySelectorAll` over the joined
 * list is a single traversal; layout presence is then read off the (usually
 * 0-2) matches. Checking EVERY match of the list — not just the document-first
 * per selector — is deliberate and strictly more correct: a hidden twin
 * earlier in the DOM must not mask a rendered serving surface.
 */
/**
 * THE START SCENE COUNTS ONLY FOR WHAT IT SERVES (the reliability iteration of 2026-10-28, `startServing.ts`). The
 * scene is mounted for the whole opening, so «`.con-start` is rendered» said nothing about whether it answers the live
 * question — and a scene standing EMPTY over one (Strategic Base Planning's city held behind its colony) was «served»
 * for the whole hang. Its own verdict (`data-start-serves`) decides: a press, a panel, a hosted step, a beat do; `none`
 * and `yielded` (it handed the screen to someone else — who must serve) do not. Every other surface is unaffected.
 */
function startSceneServes(el: Element): boolean {
  return !el.classList.contains('con-start') || startServesSomething(el.getAttribute('data-start-serves') as StartServes | null ?? undefined);
}

function anyServingSurfaceRendered(task: ConsoleTask | undefined): boolean {
  const joined = task === undefined ? SERVING_SURFACES_JOINED : [
    SERVING_SURFACES_JOINED,
    ...workspaceSurfacesFor(task.kind),
    ...(EXTRA_KIND_SURFACES[task.kind] ?? []),
  ].join(',');
  for (const el of document.querySelectorAll(joined)) {
    // A WARMED surface — mounted invisible AHEAD of its frame (the hosted Parliament, PL-127) — has layout but
    // serves nothing yet; counting it would let a stranded prompt hide behind a surface the player cannot see.
    if ((el as HTMLElement).getClientRects().length > 0 && !(el as HTMLElement).hasAttribute('data-surface-warm') &&
        startSceneServes(el)) {
      return true;
    }
  }
  return false;
}

/**
 * 3. COVERED PROMPT — the surfaces that stand in for a live question, and the
 * full-bleed scenes that can paint over them.
 *
 * «A surface is rendered» is what the stranded check asks, and it is not the
 * player's question: a band can be mounted, own the pad and answer every press
 * while a scene of the SAME layer, later in the shell, is painted over it. That
 * was the field blocker of 2026-10-18 (the seven «Корпоративные архивы» cards
 * after B → A, and after a reload), and the stranded check called it served —
 * `.con-start` is itself a serving surface. The answer is stacking order, read
 * deterministically (never a hit test: a pass-through wrapper would read as
 * covered): two subtrees of `.con-root`, the scene's z-index higher, or equal
 * and later in the document.
 */
const PROMPT_SURFACES: ReadonlyArray<string> = [
  '.con-task-host', '.con-deckpick', '.con-decision', '.con-lanes', '.con-ares',
  '.con-govsupport', '.con-prodloss', '.con-botattack',
];
const COVERING_SCENES: ReadonlyArray<string> = ['.con-start', '.con-endgame', '.con-draftws'];
const COVERED_CONFIRM_TICKS = 2;
let coveredKey = '';
let coveredStreak = 0;

/** The element's subtree root directly under `.con-root` (the stacking siblings), or undefined. */
function rootChildOf(el: Element): HTMLElement | undefined {
  let node: Element | null = el;
  while (node !== null && node.parentElement !== null) {
    if (node.parentElement.classList.contains('con-root')) {
      return node as HTMLElement;
    }
    node = node.parentElement;
  }
  return undefined;
}

function zOf(el: HTMLElement): number {
  const z = Number.parseInt(getComputedStyle(el).zIndex, 10);
  return Number.isFinite(z) ? z : 0;
}

/** Is this scene PAINTED over the surface (visible, under its centre, above it in stacking order)? */
function sceneCovers(scene: HTMLElement, surface: HTMLElement): boolean {
  if (scene.contains(surface)) {
    return false; // embedded — the scene is its host, not its cover
  }
  const st = getComputedStyle(scene);
  if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.5) {
    return false;
  }
  const r = surface.getBoundingClientRect();
  const s = scene.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  if (cx < s.left || cx > s.right || cy < s.top || cy > s.bottom) {
    return false;
  }
  const a = rootChildOf(surface);
  const b = rootChildOf(scene);
  if (a === undefined || b === undefined || a === b) {
    return false;
  }
  const za = zOf(a);
  const zb = zOf(b);
  if (zb !== za) {
    return zb > za;
  }
  return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

/**
 * …AND A WORKSPACE THAT STANDS OVER ANOTHER (an overlay of the stack): it came up to be looked at, and the scene it came up over may paint on a layer
 * above it. The colonies over the opening answered a discard nobody could see (#580), and no line said so — the list above knew the question's own
 * bands only. (Those of the central band: a sheet has a layer of its own, above the scenes.)
 */
function overlaySurfaces(): Array<string> {
  return workspaceStackState.frames.filter((frame) => frame.overlay).map((frame) => `.con-main ${workspaceFrameSelector(frame.kind)}`);
}

/** The first prompt surface that is mounted but painted over, as `surface ← scene`, or undefined. */
export function coveredPromptSurface(): string | undefined {
  for (const surfaceSel of [...PROMPT_SURFACES, ...overlaySurfaces()]) {
    for (const surface of document.querySelectorAll<HTMLElement>(surfaceSel)) {
      if (surface.getClientRects().length === 0) {
        continue;
      }
      for (const sceneSel of COVERING_SCENES) {
        for (const scene of document.querySelectorAll<HTMLElement>(sceneSel)) {
          if (sceneCovers(scene, surface)) {
            return `${surfaceSel} ← ${sceneSel}`;
          }
        }
      }
    }
  }
  return undefined;
}

/**
 * WHY A LIVE QUESTION MAY STAND WITH NO SURFACE RIGHT NOW — one list, read by the stranded check (any reason clears it)
 * and by the SCREEN SHADOW (a reason makes a disagreement `held`, never a finding). `anyHold` is the one difference:
 * the stranded check counts every animation hold (a hand intake renders into the always-on dock), the shadow only the
 * BLOCKING ones — a notification-only hold is a story, and «a decision never waits on a story» (the liveness law).
 */
/**
 * THE SITTING HOLDS ITS LAW's QUESTION — while it RISES, and while its frame is known: before its step is reached (the
 * walk plays its beats in front of the stage and opens the step at its page) and while that step STANDS in its zone.
 * NOT once the step's door is open on the live stage and the question's own FRAME — the workspace the registry declares
 * for it: the hand for the law's discard, the colonies for the winner's free colony — stands nowhere on the sitting:
 * the frame that answers is gone, and the sitting does not hold the question, it waits for it with nothing coming (the
 * build's attack, its probe A: the board-home unwind cut the hosted discard — «Парламент B Свернуть», the function
 * «hand@parliament» with no hold, fifteen seconds with nothing moving and no line, because a Parliament was KNOWN). The
 * strand is then named, and the question's own door is the wait graph's (`question-open`). A sitting off the live stack
 * (parked, aside for the board) answers through its park's record and its yield, as before.
 */
function sittingHoldsItsAsk(task: ConsoleTask | undefined): boolean {
  if (sittingRiseOwed()) {
    return true;
  }
  if (!workspaceFrameKnown('parliament')) {
    return false;
  }
  if (!workspaceFrameRenders('parliament')) {
    return true;
  }
  const frameStep = task !== undefined && ALL_WORKSPACE_KINDS.some((kind) => workspaceKindSpec(kind).serves.includes(task.kind));
  return !(frameStep && consoleParliamentUi.fieldStanding && !workspaceFrameHasNested('parliament'));
}

function promptHeldReason(view: PlayerViewModel, task: ConsoleTask | undefined, opts: {anyHold: boolean}): string {
  const wf = view.waitingFor;
  if (wf === undefined) {
    return 'no-prompt';
  }
  // AN OPTIONAL INPUT IS NOT A DEMAND (the draft re-pick, a sitting's early close — the owner, 2026-10-28): nothing is
  // asked of the player, so no surface is owed. The surface that OFFERS it (the sitting's reward page) is a courtesy,
  // and a courtesy with nowhere to stand is no strand — «В заседании от вас ничего не требуется — недоступен в
  // консольном режиме» was this guard reading the early close as a demand.
  if (wf.optional === true) {
    return 'optional';
  }
  // THE PLAYER's ANSWER IS ON THE WIRE — the question is HELD BY ITS SUBMIT (`pressState.submitInFlight`). A press
  // may take its own surface down for the flight («Завершить свою партию» drops the finale's pick; a pick's album
  // closes): until the submit ends the view still carries the answered question, nothing else can be answered (the
  // funnel is busy), and the wait is the submit machine's — bounded by its own silence and presentation bounds, ended
  // by every road. The ONE generic row behind the per-press ones kept here by hand (`pick-answered` below is its first
  // instance): without it a merely LATE answer — no fault at all — filed `stranded-prompt/choice` at +1.5 s of the
  // flight, a defect line over a healthy game (FREEZE ZERO, the family of #119 — the skeptic's probe, 2026-11-28).
  if (submitInFlight()) {
    return 'submit';
  }
  // The Government Support scale-focus choreography intentionally shows NO surface for a beat — the panel closes
  // (`closing`, WGT prompt still live) then the board scale animates while the next modal is held (`holding`).
  if (govScaleFocusState.holding || govScaleFocusState.closing) {
    return 'gov-scale-focus';
  }
  // A critical premium animation (a prelude tile / resource flight, the card intake into the dock, the card deal, a
  // reveal / ceremony beat) owns the foreground for its bounded lifetime — any pending prompt is legitimately held
  // BEHIND it (e.g. the corp first-action confirm waits out the prelude and intake cinematics; a placement follow-up
  // waits out the reward beat). The named animation STAGES are already listed in SERVING_SURFACES, but the
  // 'notification-only' holds (hand intake / deal) render into the always-on dock, which has no dedicated serving node
  // — so the stranded check treats ANY active hold as a legitimate serving beat. A genuinely stranded prompt still
  // persists after the hold releases (bounded by the 35 s ceiling) and surfaces then.
  if (opts.anyHold ? isAnimationHoldActive() : blockingAnimationHoldCount() > 0) {
    return 'animation-hold';
  }
  // THE SCALE BONUS WAITS FOR ITS STEP'S STORY (P89 · DZ): the alternative Venus board's bonus band is held by the
  // admission's `board-story` block while the board-beat park still owes (or drains) the scale's story on a board in
  // plain view — bounded by the park's own 30 s safety.
  if (task?.kind === 'venusBonus' && (boardBeatParkPending() || boardBeatParkState.draining)) {
    return 'board-story';
  }
  // The MANDATORY ANNOUNCEMENT GATE (consoleMandatoryGate) is deliberately holding an interruptive prompt CLOSED — it
  // is announced (the top card + the chip status) and opens only on the player's press (B). While held the prompt
  // legitimately has no open surface; the announcement / chip serve it.
  if (isMandatoryGateHeld()) {
    return 'announce-gate';
  }
  // THE SITTING HOSTS ITS LAW'S QUESTIONS (`WORKSPACE_KINDS.parliament`: «a pick, a take, a tile are STEPS of the
  // sitting: hosted in its stage zone, never served by name»). A question the enacted law asks this seat has no
  // surface of its own until the sitting's walk reaches its stop — before the frame stands it is held by the
  // `stage-gate` block while the sitting RISES (`sittingRise.ts`, bounded by `SITTING_RISE_NET_MS`), and once the
  // frame stands the walk plays the beats in front of it and opens the step at its page (bounded by the sitting's own
  // stage ceilings). On a slow renderer either window outlasts the confirm streak (CI run 40194963188: RX40's take,
  // «externalDraw has NO serving surface» over a standing Parliament at rest between beats). A parked sitting is the
  // park's case below; a law's question with no sitting rising or known still strands as usual.
  // …and a table's answer to a step of the Career the Parliament walked (TR78 — the quest, the sitting, a law): its
  // flow's stage hosts it once the step's bonus has landed, the same window.
  // …and the Venus bonus the seat's own rewarded Venus step earned (P89 · ledger EJ): the reward page hosts it once its
  // field opens, the same window.
  const career = agendaReactionOf(wf);
  const venusTail = wf.venusBonusPrompt !== undefined && sittingTailVenusBonusOf(wf, view.game?.parliament?.phase, view.thisPlayer?.color);
  if ((sittingAskResolution(wf) !== undefined || (career !== undefined && career.reason !== 'card') || venusTail) &&
      sittingHoldsItsAsk(task)) {
    return 'sitting';
  }
  // A live CLIENT HAND PICK (consoleHandPick) is a serving beat by construction: the bridge exists ONLY while a
  // composer or the task host is holding a prompt and has handed the card choice to the hand overlay, hiding itself
  // for the pick's lifetime. The hand IS that prompt's surface — and matching `.con-hand` per kind would be wrong,
  // because the player can also open the hand freely over a genuinely stranded prompt.
  if (isConsoleHandPickActive()) {
    return 'hand-pick';
  }
  // …and the beat right AFTER such a pick, when the album was the decision itself (`directPick`): its answer is on
  // the wire and the answered prompt stands until the server moves past it — deliberately with no surface (re-opening
  // the album would ask the question twice). Bounded by the prompt's serial: the next prompt, or a refusal, ends it.
  if (effectDecisionState.pickAnsweredAt !== '' && effectDecisionState.pickAnsweredAt === decisionPromptStamp(view)) {
    return 'pick-answered';
  }
  // A task the player DEFERRED (B = set it aside) is never stranded — see setConsoleTaskDeferred. The unified
  // mandatory-prompt card is its serving surface and returns on B, but it is deliberately hidden while the player
  // browses off the board home, so there is no serving DOM node to match then.
  if (consoleTaskDeferred) {
    return 'deferred';
  }
  // A PARKED WORKSPACE STACK is the same fact stated structurally: the frames that serve this prompt are alive, merely
  // hidden while the player reads the board, and the board-home card is their door. Deliberately only while PARKED: a
  // frame that is supposed to be on screen and is not is exactly the strand this detector exists to shout about.
  if (task !== undefined && workspaceStackCollapsed() && stackServes(task.kind)) {
    return 'parked';
  }
  // …and a stack that stepped ASIDE for the board (a sitting away for another seat's tile of the law — PL-764): its
  // frames come back with the landing's end, and they serve this prompt the whole trip.
  if (task !== undefined && yieldedStackServes(task.kind)) {
    return 'yielded';
  }
  // …and THE PLAYER's OWN LATERAL LOOK over the question's home (#214 — the bottle's autopilot game 806): a reversible
  // overlay opened from the wheel (`browse`, B closes it) stands over the frame the question belongs to, and the
  // router's own rule makes B ONE level — back to that frame (`workspaceLateralBackTarget`). The opening's city had
  // asked «which production to lose» with «Колонии» already open over the start: the board's surface does not paint
  // under the overlay, and three passes later this filed a strand that one B answered. Bounded by the player's own B —
  // the moment the overlay closes, a surface that still does not stand IS stranded. (An overlay that serves the
  // question itself is never this excuse — `workspaceLateralBackTarget` names no target then.) The ONE function's
  // `lateral` fact is the same idea for a PLACEMENT alone (`wiringController.lateralLook`); widened to this predicate,
  // it makes this row redundant — the judges' «read the one function» slice deletes it then.
  if (task !== undefined && workspaceLateralBackTarget(task.kind) !== undefined) {
    return 'lateral';
  }
  // …and an entry the player pressed for that waits for the screen handoff (see setConsoleTaskHandoffPending).
  if (consoleTaskHandoffPending) {
    return 'handoff';
  }
  // A task's nested SelectSpace branch being answered ON THE BOARD (the final greenery, the WGT ocean): the shell
  // unmounts every task surface for the placement's lifetime — the board serves it. See setConsoleTaskSpacePlacement.
  if (consoleTaskSpacePlacement) {
    return 'task-on-board';
  }
  return '';
}

/**
 * 4. THE SCREEN SHADOW (`screenDirector.ts`, phase 0) — the shell's half of the input: is the question the START's
 * (the start director judges the opening), and which admission block holds the prompt's surface ('' = none).
 */
export type ScreenShadowContext = {
  startOwned: boolean,
  admission: string,
  /** The facts of the question for the ONE function's measure (`servingOwnerMeasure.ts` — stage 2; stats only). */
  facts?: Omit<QuestionFacts, 'task'>,
  /** THE CLIENT's OWN QUESTION, when one stands (a payment / a pick the player's composer raised) — the function's task then. */
  question?: ConsoleTask,
  /** The prompt surfaces' own conditions that hold right now, by the pad's names (stage 2 ③ — the measure's, read by nothing else). */
  flags?: ReadonlyArray<string>,
  /**
   * THE SURFACES THAT PAINT AND SERVE NOTHING — a presence finishing or held, by the shell's own word: the deck
   * pick's OUTGOING beat (`deckPickOutgoing` — the picks flying, the played card rising out of it), a series' VISIT
   * kept standing between its questions (`seriesHeldVisit` · `seriesHeldDecision` — inert, the pad absorbed). The
   * probe reads the DOM and cannot tell them from a surface that serves: read as «present» they were the measure's
   * standing `EXTRA:admission` (nine looks of the whole suite, CI 2026-11-22 — `console-board-of-directors` ×5,
   * `console-ecotec` ×4), and for the shadow an `agree` with a surface that was answering nothing.
   */
  presences?: ReadonlyArray<ScreenOwner>,
  /** The function's answer and its facts as they stood at the LAST reactive edge of those facts (stage 2 ③ — the measure's). */
  edge?: {answer: string, facts: string},
  /** The announce gate's beat: none · announced but not yet presented · PRESENTED (its plate / beacon owed on screen). */
  announce?: 'none' | 'pending' | 'presented',
  /**
   * AN OUTCOME CLAIM HOLDS THE QUESTION FOR ITS OWN STAGE (`routerController.taskHeldForWorkspace` while a claim
   * stands): the flow that asked for the question renders it NOWHERE until its zone is in the DOM and its execution
   * beat has had its time — then embeds it. For that window the question has no surface BY DESIGN and whatever paints
   * is the claim's own host; the shadow read it as `misserved` (a foreign workspace over the question), and the wait
   * graph, by the same omission, as a dead end it reopened under the live claim (CI 2026-11-14,
   * `console-venus-orbital-survey` «the purchase is EMBEDDED»). The SAME two facts the graph reads
   * (`supervisorController.shellWaitNodes`): the hold is the claim's, bounded by the claim's own bound.
   */
  claimHeld?: boolean,
  /**
   * HOW LONG THE PRESENTED ANNOUNCE HAS HAD NO PLATE, on the gate's own clock (ms; 0 = the plate stands; undefined =
   * the supplier keeps no clock). A cover younger than the beacon's dwell is the announce changing form, not a door
   * nobody can see (`consoleMandatoryGate.announceIsBlind`).
   */
  announceCoveredMs?: number,
  /**
   * THE PLAYER'S OWN SURFACE STANDS OVER A LIVE PLACEMENT ('' = none; else the workspace's kind): the wheels keep
   * working while a cell is being picked (the hand, the Parliament, the info — to look before placing), and a
   * workspace opened there in its reversible phase (`browse`) takes the pad by the router's own rule — B is one press
   * back to the cells. That is the player's doing, bounded by their own B; the shadow read it as `misserved` (a
   * foreign surface over the board's question) and filed a defect for a look at one's own hand (FREEZE ZERO — the
   * monkey in the bottle, seed `fz1` · `parliament-skyscrapers-enact`, confirmed in a real browser; cut down by the
   * shrink to «A · RT · A»).
   */
  lateral?: string,
};

/**
 * WHAT HOLDS THE QUESTION, for the shadow's verdict — '' = nothing does, and a missing surface is a finding. ONE
 * order: a BLIND announce is never a hold (its door cannot be seen); then the detector's own reasons
 * (`promptHeldReason`), the outcome claim's hold, the player's own lateral surface over a placement, the shell's
 * admission block. PURE.
 */
export function screenShadowHeldBy(input: {blind: string, hold: string, claimHeld: boolean, admission: string, lateral?: string}): string {
  if (input.blind !== '') {
    return '';
  }
  if (input.hold !== '') {
    return input.hold;
  }
  if (input.claimHeld) {
    return 'claim';
  }
  if (input.lateral !== undefined && input.lateral !== '') {
    return `lateral:${input.lateral}`;
  }
  return input.admission !== '' ? `admit:${input.admission}` : '';
}
let screenShadowContext: (() => ScreenShadowContext) | undefined;
/** The stand of a question held by nobody, look by look (`heldByNobody.ts`). */
let heldStreak: HeldStreak = NO_HELD_STREAK;
export function registerScreenShadowContext(supplier: (() => ScreenShadowContext) | undefined): void {
  screenShadowContext = supplier;
}

/**
 * A surface PAINTS when it has a box, is not a warm (pre-mounted) layer, and is not LEAVING: a surface whose leave
 * plays (`data-motion-leaving` — `surfaceMotionDirector.surfaceLeaveHook`, as long as the leave and no longer) answers
 * no pointer and no press; it is the screen letting go of it, never an owner standing (CI #138, bottle game 1188: the
 * task host set aside by B, caught by one look inside its 130 ms release — twice, a second apart — read as a settled
 * «EXTRA: the hold says aside, the surface paints»).
 */
function paints(el: Element): boolean {
  return (el as HTMLElement).getClientRects().length > 0 && !(el as HTMLElement).hasAttribute('data-surface-warm') &&
    !(el as HTMLElement).hasAttribute('data-motion-leaving') && startSceneServes(el);
}

/**
 * The probe's selectors, built once: every workspace root (shared roots once — the stack tells their kinds apart), the
 * play composer (a phase of the hand), every surface of its own, every beat. ONE document traversal per pass over the
 * joined list (the detector's own perf law — its per-selector form was ~30 traversals a second for the whole session),
 * the matches classified by `matches()` — a test on the few painted nodes, never another traversal.
 */
let probeSelectors: ReadonlyArray<string> | undefined;
let probeJoined = '';
function screenProbeSelectors(): ReadonlyArray<string> {
  if (probeSelectors === undefined) {
    probeSelectors = [...new Set([
      ...ALL_WORKSPACE_KINDS.map((k) => workspaceFrameSelector(k)),
      '.con-composer--play',
      ...Object.values(OWNER_SURFACES),
      ...BEAT_SURFACES,
    ])];
    probeJoined = probeSelectors.join(',');
  }
  return probeSelectors;
}

/** What PAINTS now: the serving owners (a workspace only while its frame renders AND its root paints) and the beats. */
function screenProbe(): {present: Array<ScreenOwner>, beats: Array<string>} {
  const selectors = screenProbeSelectors();
  const painted = new Set<string>();
  for (const el of document.querySelectorAll(probeJoined)) {
    if (!paints(el)) {
      continue;
    }
    for (const sel of selectors) {
      if (!painted.has(sel) && el.matches(sel)) {
        painted.add(sel);
      }
    }
  }
  const present: Array<ScreenOwner> = ALL_WORKSPACE_KINDS.filter((k) => painted.has(workspaceFrameSelector(k)) && workspaceFrameRenders(k));
  if (!present.includes('hand') && painted.has('.con-composer--play')) {
    present.push('hand');
  }
  for (const [owner, selector] of Object.entries(OWNER_SURFACES) as Array<[ScreenOwner, string]>) {
    if (painted.has(selector)) {
      present.push(owner);
    }
  }
  return {present, beats: BEAT_SURFACES.filter((sel) => painted.has(sel))};
}

/** The workspaces entitled to a kind beyond the table — the registry's defaults and every frame's earned serves. */
function workspacesServing(kind: ConsoleTask['kind']): Array<WorkspaceFrameKind> {
  const out = new Set<WorkspaceFrameKind>();
  for (const k of ALL_WORKSPACE_KINDS) {
    if (workspaceKindSpec(k).serves.includes(kind)) {
      out.add(k);
    }
  }
  for (const frame of [...workspaceStackState.frames, ...workspaceStackState.parked]) {
    if (frame.serves.includes(kind)) {
      out.add(frame.kind);
    }
  }
  return [...out];
}

/**
 * THE HOST OF THE FLOW a question is a step of — the stack's own answer (`workspaceHostForStep`), and only while the
 * flow is IN PROGRESS: a host that hosts 'always' (the card centre) also hosts in BROWSE, where nothing the player did
 * asked the question — a mandatory prompt arriving over a browsed list is not that list's step.
 */
function flowHost(): WorkspaceFrameKind | undefined {
  const host = workspaceHostForStep();
  const top = workspaceStackState.frames[workspaceStackState.frames.length - 1];
  return host === undefined || top === undefined || top.phase === 'browse' ? undefined : host;
}

let screenStreak: ScreenShadowStreak = {signature: '', ticks: 0};

/**
 * STEP 4, PREPARED — the cure's EXECUTOR is the shell's (the doors are its methods); the detector plans, logs, and
 * hands an ARMED plan over. `screenShadowStanding` is the confirmed finding still standing (its streak unbroken) —
 * the liveness rung `screen-director` reads it.
 */
export type ScreenCureExecutor = (plan: ScreenCurePlan, by: 'shadow' | 'liveness') => string;
let screenCureExecutor: ScreenCureExecutor | undefined;
export function registerScreenCureExecutor(executor: ScreenCureExecutor | undefined): void {
  screenCureExecutor = executor;
}
export const screenShadowStanding: {finding?: ScreenShadowFinding, plan?: ScreenCurePlan, signature: string} = {signature: ''};

function clearScreenShadowStanding(): void {
  screenShadowStanding.finding = undefined;
  screenShadowStanding.plan = undefined;
  screenShadowStanding.signature = '';
}

/**
 * Apply (armed) or name (dry run) the standing plan. Returns what was DONE ('' = nothing on screen changed). The dry run
 * logs its plan once per caller and finding (`[screen-shadow] cure-plan …`) — the evidence step 4's gates read.
 */
const plannedOnce = new Set<string>();
export function runScreenCure(by: 'shadow' | 'liveness'): string {
  const {finding, plan} = screenShadowStanding;
  if (finding === undefined || plan === undefined) {
    return '';
  }
  const name = screenCurePlanText(plan);
  // (THE SHADOW OBSERVES — `screenCureArming.shadowActs`: an armed plan is the arbiter's to execute, unless a stand
  // armed it by the URL.)
  const observes = by === 'shadow' && !screenCureArming.shadowActs;
  if (observes || !screenCureArmed(plan) || screenCureExecutor === undefined) {
    const key = `${by}|${screenShadowStanding.signature}`;
    if (!plannedOnce.has(key)) {
      plannedOnce.add(key);
      console.warn(`[screen-shadow] cure-plan «${name}» by ${by} (dry run — ${observes && screenCureArmed(plan) ? 'the shadow observes: the plan is the arbiter\'s' : 'not armed'}) for «${finding.prompt}» — ` +
        `${finding.kind}, expected «${finding.expected.join('|')}», on screen «${finding.present.join('|') || 'nothing'}»`);
    }
    return '';
  }
  const did = screenCureExecutor(plan, by);
  if (did === '') {
    return '';
  }
  finding.cure = `cure:${name}`;
  console.warn(`[screen-shadow] cure «${name}» by ${by} for «${finding.prompt}»: ${did}`);
  clearScreenShadowStanding();
  screenStreak = {signature: '', ticks: 0};
  return `${name}: ${did}`;
}

function runScreenShadow(view: PlayerViewModel | undefined, task: ConsoleTask | undefined): void {
  const wf = view?.waitingFor;
  if (view === undefined || wf === undefined || task === undefined) {
    screenStreak = advanceScreenShadowStreak(screenStreak, '');
    clearScreenShadowStanding();
    return;
  }
  const ctx = screenShadowContext?.();
  const shape = screenPromptShape(task);
  // Out of the judge's scope → counted, and no DOM probe spent on it (the 1 Hz pass runs the whole session).
  if (ctx === undefined || ctx.startOwned || typeof expectedScreenOwners(task) === 'string') {
    const verdict = screenShadowVerdict({task, startOwned: ctx?.startOwned ?? false, frameServes: [], held: '', present: [], beats: []});
    noteScreenShadowPass(shape, ctx === undefined ? {kind: 'none', scope: 'no-context'} : verdict);
    screenStreak = advanceScreenShadowStreak(screenStreak, '');
    clearScreenShadowStanding();
    return;
  }
  const hold = promptHeldReason(view, task, {anyHold: false});
  const probed = screenProbe();
  const beats = probed.beats;
  // (A presence that serves nothing is not «present» — the shell's word, `ScreenShadowContext.presences`.)
  const present = ctx.presences === undefined || ctx.presences.length === 0 ? probed.present : probed.present.filter((owner) => !ctx.presences?.includes(owner));
  // A BLIND announce: the gate holds a decision it has already PRESENTED, and neither its plate nor the chip's beacon
  // paints — the question waits behind a door nobody can see (the Lagrange Observatory field lock, 2026-11-02).
  // …judged on the ANNOUNCE's own clock: a plate covered for less than the beacon's dwell is the announce changing
  // form — three looks of this pass are not three seconds of that (`announceIsBlind`).
  const blind = announceIsBlind({
    held: hold === 'announce-gate', presented: ctx.announce === 'presented', platePaints: beats.includes('.con-mandatory'),
    beaconPaints: [...document.querySelectorAll('.con-status__beacon')].some((el) => paints(el)), coveredMs: ctx.announceCoveredMs,
  }) ? 'announce-gate' : '';
  const verdict = screenShadowVerdict({
    task,
    startOwned: false,
    frameServes: workspacesServing(task.kind),
    host: flowHost(),
    over: workspacePageOver(),
    // (The board's branch of the question: a task's nested placement answered on the board — and the finale's offer
    // under a law that replaces the greenery, which the finale session answers on the board's context panel.)
    boardBranch: consoleTaskSpacePlacement || document.querySelector(FINALE_OFFER_STAGE) !== null,
    held: screenShadowHeldBy({blind, hold, claimHeld: ctx.claimHeld === true, admission: ctx.admission, lateral: ctx.lateral}),
    blind,
    present,
    beats,
  });
  noteScreenShadowPass(shape, verdict);
  // A QUESTION HELD BY NOBODY (`heldByNobody.ts` — #419): the host workspace paints, so every verdict above agrees.
  const held = advanceHeldByNobody(heldStreak, {
    prompt: screenPromptToken(task, wf.promptId), held: ctx.facts?.claimHeld === true, claimed: ctx.claimHeld === true,
    moving: isAnimationHoldActive() || submitInFlight() || beats.length > 0 || holdHasAMover(hold), aside: ctx.facts?.aside === true || consoleTaskDeferred, starved: pageStarvedNow() !== undefined,
  });
  heldStreak = {prompt: held.prompt, looks: held.looks};
  if (held.broken && ctx.facts !== undefined) {
    invariantBroken('question:held-by-nobody', `«${shape}» is held for a place of its workspace for ${held.looks} looks, no claim answers for it and nothing plays — ` +
      questionFactsDigest({task: ctx.question ?? task, ...ctx.facts}));
  }
  // THE ONE FUNCTION, MEASURED on the same look (stage 2 — counted, never judged, never said).
  if (ctx.facts !== undefined) {
    try {
      // (What the shadow made of the same look, WITH its reason — a hold the function's facts do not know yet is named by it.)
      const shadow = verdict.kind === 'held' ? `held:${verdict.reason}` : verdict.kind === 'beat' ? `beat:${verdict.beats.join('+')}` :
        verdict.kind === 'agree' ? `agree:${verdict.basis}` : verdict.kind;
      const facts = {task: ctx.question ?? task, ...ctx.facts};
      const ownership = servingOwnerOf(facts);
      noteServingOwnerLook(shape, ownership, present, shadow, () => questionFactsDigest(facts));
      if (ctx.edge !== undefined) {
        // READ PAST THE FLUSH. The edge's own watcher is flushed with the render; a look taken inside the very task in
        // which a fact moved (a client pick opening under the pass) read the old edge beside the new answer and
        // called it a latch — four of 4 253 looks of the whole suite, every one «+ scene hand-pick», none of them a
        // latch (the once-a-second audit, which reads after the flush, never fired). A microtask queued here runs
        // behind the flush already queued by that move: the measure then holds the cache to what a cache can know.
        void Promise.resolve().then(() => {
          const late = screenShadowContext?.();
          if (late?.edge === undefined || late.facts === undefined) {
            return;
          }
          const lateFacts = {task: late.question ?? task, ...late.facts};
          noteOwnerEdgeLook(shape, late.edge, {answer: ownershipDigest(servingOwnerOf(lateFacts)), facts: questionFactsDigest(lateFacts)});
        });
      }
      if (ctx.flags !== undefined) {
        // (The frames standing above the owner's own — the steps of its flow.)
        const depth = ownership.asked ? facts.frames.indexOf(ownership.owner as WorkspaceFrameKind) : -1;
        const law = notePromptFlagsLook(shape, ownership, ctx.flags, depth === -1 ? [] : facts.frames.slice(depth + 1), () => questionFactsDigest(facts));
        // THE ONE-OWNER LAW, LOUD (stage 2 ③ — the prompt surfaces are derived from the function): on a SETTLED look
        // the function names an owner whose surface has nothing to draw, or a prompt surface stands that it does not
        // name. Neither can happen by construction; if one does, somebody hears of it — once per look that stands so.
        if (law.startsWith('flag-MISS')) {
          invariantBroken('serving-owner:unserved', `the function says «${ownership.asked ? ownership.owner : 'nobody'}» serves «${shape}» and its surface does not stand — ${questionFactsDigest(facts)}`);
        } else if (law.startsWith('flag-EXTRA')) {
          invariantBroken('serving-owner:second-surface', `«${law.split(':').slice(2).join(':')}» stands for «${shape}» beside the function's answer «${ownershipDigest(ownership)}» — ${questionFactsDigest(facts)}`);
        }
      }
    } catch {
      // A measure never breaks the pass it rides.
    }
  }
  if (verdict.kind !== 'unserved' && verdict.kind !== 'misserved') {
    screenStreak = advanceScreenShadowStreak(screenStreak, '');
    clearScreenShadowStanding();
    return;
  }
  const prompt = screenPromptToken(task, wf.promptId);
  const signature = `${verdict.kind}|${present.join(',')}|${prompt}|${blind}`;
  screenStreak = advanceScreenShadowStreak(screenStreak, signature);
  if (screenStreak.signature !== screenShadowStanding.signature) {
    clearScreenShadowStanding();
  }
  if (screenStreak.ticks !== SCREEN_SHADOW_CONFIRM_TICKS) {
    return;
  }
  // STEP 4, PREPARED: the cure is PLANNED through the owner's existing door — and only executed when its verb is armed.
  const plan = planScreenCure({
    kind: verdict.kind,
    expected: verdict.expected,
    present,
    routerDoor: SHELL_SECTION_KINDS.has(task.kind),
    parkServes: workspaceStackCollapsed() && workspaceStackState.parked.some((fr) => fr.serves.includes(task.kind)),
    deferred: consoleTaskDeferred,
    blind,
  });
  const finding: ScreenShadowFinding = {
    kind: verdict.kind, expected: verdict.expected, present, prompt, at: pageNow(), cure: `plan:${screenCurePlanText(plan)}`,
    ...(blind !== '' ? {blind} : {}),
  };
  if (recordScreenShadowFinding(finding)) {
    const frames = workspaceStackState.frames.map((fr) => fr.kind);
    const parked = workspaceStackState.parked.map((fr) => fr.kind);
    console.warn(`[screen-shadow] ${verdict.kind} — expected «${verdict.expected.join('|')}», on screen «${present.join('|') || 'nothing'}» for «${prompt}» ` +
      JSON.stringify({...finding, wf: wf.type, frames, parked, admission: ctx.admission, collapsed: workspaceStackCollapsed()}));
  }
  // The STORED record (a finding seen before is kept once) — the cure's outcome is written on it.
  screenShadowStanding.finding = screenShadowLog.findings.find((x) => screenShadowKey(x) === screenShadowKey(finding)) ?? finding;
  screenShadowStanding.plan = plan;
  screenShadowStanding.signature = signature;
  runScreenCure('shadow');
}

const warned = new Set<string>();

function warnOnce(key: string, message: string): void {
  if (!warned.has(key)) {
    warned.add(key);
    console.warn(`[console-leak-detector] ${message}`);
  }
}

/** One detection pass (exported for tests; DOM-dependent parts no-op under JSDOM). */
export function runLeakDetection(view: PlayerViewModel | undefined, heldBy: string = heldByNow()): void {
  if (typeof document === 'undefined') {
    return;
  }
  // A PAGE THAT LEAVES IS JUDGED BY NOBODY: the player looks at its curtain, and the table under it is not theirs any more.
  if (pageLeaves()) {
    clearStranded();
    clearScreenShadowStanding();
    screenStreak = {signature: '', ticks: 0};
    coveredStreak = 0;
    return;
  }
  const wf = view?.waitingFor;
  const task: ConsoleTask | undefined = view === undefined ? undefined : taskFor(view);
  const stack = workspaceStackStand();
  if (stack !== lookedOverStack) {
    lookedOverStack = stack;
    unservedStreak = 0;
    coveredStreak = 0;
    screenStreak = {signature: '', ticks: 0};
  }

  // 2. STALLED FOREGROUND — the self-heal, run FIRST and unconditionally.
  //
  // It must be evaluated BEFORE the stranded check's early-returns, because the
  // freeze this exists for lives exactly where those returns disarm the guard:
  // a held announce gate reports "served" by contract, so a claim that is up
  // with nothing rendered behind it produced no guard, no prompt and a pinned
  // «events queued» chip until the player reloaded the page. The DOM evidence
  // is the same querySelector pass the stranded check already needs, so this
  // costs one shared computation, not a second clock.
  const served = anyServingSurfaceRendered(task);
  runForegroundWatchdog({surfaceRendered: served, promptLive: wf !== undefined, pageStarved: pageStarvedNow(), answerInFlight: submitInFlight()});

  // 2b. THE ONE-BATCH INVARIANT — dev evidence, never a mask. At most ONE
  // card batch may be VISIBLE in the working scene per frame: a deck pick
  // still showing candidate cards and a reveal already showing its own is
  // exactly the overlap the scene lease exists to make unexpressible
  // (`ConsoleShell.cardStageExitBusy`). This detector pass is 1 Hz — it will
  // not catch every frame, but a lease regression is a STATE, not a flash,
  // and one warning with both batch identities beats a silent screenshot.
  const pickCard = document.querySelector<HTMLElement>('.con-deckpick [data-deckpick-slot]');
  const revealCard = document.querySelector<HTMLElement>('.con-reveal [data-zoom-slot]');
  // (A stage in its LEAVE is no second stage: it paints through its dissolve under the one that takes its place — `data-motion-leaving`, for exactly that long.)
  if (pickCard !== null && revealCard !== null &&
      pickCard.offsetParent !== null && revealCard.offsetParent !== null &&
      pickCard.closest('[data-motion-leaving]') === null && revealCard.closest('[data-motion-leaving]') === null) {
    console.warn('[console-leak-detector] BATCH OVERLAP: a deck pick and a reveal are both showing cards',
      pickCard.getAttribute('data-deckpick-slot'), revealCard.getAttribute('data-zoom-slot'));
  }

  // 3. COVERED PROMPT — a live question whose surface is mounted UNDER a
  // full-bleed scene. Evidence only (the shell's own yield is the cure —
  // `standalonePromptSurfaceStands`); debounced like the stranded guard, so a
  // hand-off frame never reports.
  const covered = wf === undefined ? undefined : coveredPromptSurface();
  if (covered === undefined) {
    coveredKey = '';
    coveredStreak = 0;
    leakDetectorState.covered = undefined;
  } else {
    const key = `${wf?.type ?? ''}|${covered}`;
    coveredStreak = key === coveredKey ? coveredStreak + 1 : 1;
    coveredKey = key;
    if (coveredStreak >= COVERED_CONFIRM_TICKS) {
      leakDetectorState.covered = covered;
      warnOnce(`covered:${key}`,
        `COVERED PROMPT: waitingFor "${wf?.type ?? ''}" (task kind "${task?.kind ?? 'unknown'}") — its surface is mounted but painted over (${covered})`);
    }
  }

  // 4. THE SCREEN SHADOW — read only: a sustained disagreement is logged, nothing on screen changes.
  runScreenShadow(view, task);

  // 1. Stranded prompt.
  if (view === undefined || wf === undefined) {
    clearStranded();
    return;
  }
  // Every reason a live question may legitimately stand with no surface (`promptHeldReason` — ONE list with the
  // screen shadow; here any animation hold counts).
  // …AND A SCENE THE ONE FUNCTION NAMES (`servingOwnerOf` — `scene:concluding:draft`, a hand-over): the question's owner stands in turn behind it, by a hold
  // with an end of its own. The list above was written before the function and did not know its scenes: a draft's closing beat over a question answered
  // up to on another device was called a question with no screen (the pilot's game 314024).
  if (promptHeldReason(view, task, {anyHold: true}) !== '' || heldBy.startsWith('scene:')) {
    clearStranded();
    return;
  }
  // …and the door the shell itself keeps shut before it (the board's story first, a foreign tile, a card still leaving): the shadow has read it as
  // «held» from the start, and this guard put its panel over a question that was a second away (the pilot's game 600318). A door that
  // never opens is the arbiter's to name (`block:<name>`).
  if ((screenShadowContext?.().admission ?? '') !== '') {
    clearStranded();
    return;
  }
  // Only the shell's OWN surfaces need no dedicated host; every task-host
  // kind must actually RENDER `.con-task-host` (checked below) — a host
  // that fails to mount is a stranded prompt, not a success.
  if (task !== undefined && SHELL_NATIVE_KINDS.has(task.kind)) {
    clearStranded();
    return;
  }
  if (served) {
    clearStranded();
    return;
  }
  // Unserved — but a supported case can transiently have no surface mid-hand-off
  // (reveal→hand section, section switch). DEBOUNCE: only show the guard once
  // the SAME prompt has been unserved for several consecutive passes; a real
  // transition resolves before the next pass, so its streak never builds up.
  const key = `${wf.type}|${inputTitleText(wf.title) ?? ''}`;
  unservedStreak = key === unservedKey ? unservedStreak + 1 : 1;
  unservedKey = key;
  if (unservedStreak < STRANDED_CONFIRM_TICKS) {
    // Not yet confirmed — keep the guard hidden (clear any stale one) and wait.
    leakDetectorState.stranded = undefined;
    return;
  }
  const stranded: StrandedPrompt = {
    inputType: wf.type,
    taskKind: task?.kind ?? 'unknown',
    title: strandedTitleOf(wf.title),
  };
  if (leakDetectorState.stranded?.inputType !== stranded.inputType) {
    warnOnce(`stranded:${stranded.inputType}`,
      `STRANDED PROMPT: waitingFor "${stranded.inputType}" (task kind "${stranded.taskKind}") has NO serving surface in console mode` +
        // WHO LET IT GO — the stack's own verb trail (CI #224: a stranded question whose frame left with no word; the class
        // is read off the head of the line, the trail rides behind it).
        // …and WHAT KEEPS ITS SURFACE OFF, in the shell's own word (`taskHostHeldBy` — the hold, or the owner the function names instead).
        ` · held by ${heldBy || 'nobody'} · verbs: ${workspaceVerbTrail() || 'none'}`);
  }
  leakDetectorState.stranded = stranded;
}

/** The detector's stop — an owned tick of the session. */
let timer: (() => void) | undefined;
/** The shell's word on what keeps the question's own surface off (given with the start, taken back with the stop). */
let heldByNow: () => string = () => '';

export function startConsoleLeakDetector(getView: () => PlayerViewModel | undefined, heldBy: () => string = () => ''): void {
  if (timer !== undefined || typeof window === 'undefined') {
    return;
  }
  heldByNow = heldBy;
  runLeakDetection(getView());
  timer = consoleSessionScope().every(1000, 'the leak detector\'s tick', () => runLeakDetection(getView()));
}

export function stopConsoleLeakDetector(): void {
  if (timer !== undefined && typeof window !== 'undefined') {
    timer();
    timer = undefined;
  }
  heldByNow = () => '';
  clearStranded();
  leakDetectorState.covered = undefined;
  coveredKey = '';
  coveredStreak = 0;
  consoleTaskDeferred = false;
  consoleTaskSpacePlacement = false;
  resetForegroundWatchdog();
  clearScreenShadowStanding();
  screenStreak = {signature: '', ticks: 0};
  heldStreak = NO_HELD_STREAK;
  plannedOnce.clear();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('console-leak-detector', stopConsoleLeakDetector, 450);
