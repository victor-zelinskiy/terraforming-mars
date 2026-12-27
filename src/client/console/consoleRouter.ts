/*
 * Console Mode router state + intent bridge (docs/CONSOLE_MODE_CONCEPT.md §5/§13).
 *
 * The console shell's navigation model is Zones → Objects → Commands: this
 * module owns the module-level reactive state (survives console↔desktop
 * toggles) and the intent registration bridge GamepadLayer dispatches
 * through. The actual handling lives in ConsoleShell (it owns the DOM +
 * submission refs); the PURE pieces (section cycling, list stepping) live
 * here for unit tests.
 *
 * Fallback arbitration: the shell CLAIMS an intent only while no iteration-1
 * scope surface is mounted on top (mandatory modal / dialog / draft / …) —
 * in console mode the desktop scope roots (#player-home, overlays) don't
 * exist, so `resolveScope() !== undefined` EXACTLY means "a fallback surface
 * is open"; those intents fall through to the demoted DOM focus engine.
 */

import {reactive} from 'vue';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {AlbumFilter, HandTagFilter} from '@/client/components/console/consoleHandFilter';
import {curtainAsks, loadingScreenState, sceneTransitionInputLocked} from '@/client/console/loadingScreenState';
import {closeOfferedPress, dropOfferedPress, openOfferedPress, openPressDomWitness, pressPictureNow, recordInputTrail, recordVerbAbsorbed, recordVerbPress, takeUnreceivedPress} from '@/client/console/inputEcho';
import {beginPadPress, pressTaker} from '@/client/console/servingOwnerMeasure';
import {judgeSwallow, notePressGotThrough} from '@/client/console/inputGateLaw';
import {absorbedInDispatch, beginInputDispatch, endInputDispatch, noteInputAbsorbed, registerInputAbsorber} from '@/client/console/inputAbsorb';
import {
  registerWorkspaceTaskSetAside,
  closeWorkspaceSheet, workspaceStackSection, workspaceStackSheet, registerBoardWheel,
} from '@/client/console/consoleWorkspaceStack';
import {questionSetAside} from '@/client/console/setAside';
import {pageNow} from '@/client/console/kernel/flowClock';

export type ConsoleSection = 'board' | 'hand' | 'colonies' | 'hydro' | 'parliament';
export type ConsoleSheetId = 'milestones' | 'awards' | 'cardActions' | 'standardProjects';
export type ConsoleConfirmKind = 'pass' | 'convertHeat' | 'convertPlants';
/** P27: which QUICK SELECTOR is open — RT (categories) / LT (basic actions). */
export type ConsoleQuickId = 'actions' | 'basics';

export const CONSOLE_SECTIONS: ReadonlyArray<ConsoleSection> = ['board', 'hand'];


export const consoleState = reactive({
  /**
   * WHERE THE PLAYER IS — a PROJECTION of the workspace stack, never a field.
   *
   * `section` and `sheet` used to be two of the five parallel answers to «where
   * am I», and `consoleState.section = X` was the console's whole navigation
   * vocabulary — a LOSSY verb that could not tell «park this, I want to read
   * the board» from «this flow is finished» from «take me to that screen». All
   * three wrote `'board'`, so every reader re-guessed, and B — the one button
   * whose job is to answer exactly that question — guessed differently from the
   * branch beside it. Navigation now goes through the stack's VERBS
   * (`enterWorkspace` / `goBoardHome` / `collapseWorkspaceStack` / …) and these
   * two are read-only reads of the DEEPEST projecting frame, which is what
   * makes «the player drives the surface they SEE» true by construction rather
   * than by a per-case `…Embedded` flag.
   *
   * Getter-only on purpose: an assignment is a compile error, so a re-introduced
   * `consoleState.section = 'board'` cannot ship.
   */
  get section(): ConsoleSection {
    return workspaceStackSection();
  },
  get sheet(): ConsoleSheetId | undefined {
    return workspaceStackSheet();
  },
  /** Hand grid selection position (per-section memory). */
  handIndex: 0,
  /** Hand tag filter (LT/RT cycle, R3 reset). `'all'` = no narrowing. The BROWSE hand's — a picker never reads it. */
  handTagFilter: 'all' as HandTagFilter,
  /**
   * A PICKER's own chip (select / sale / a composer's pick — P50's polish companion · ledger FD): a tag, «all» or the
   * «pays» preset of a per-tag exchange. Reset to «all» on the picker's entry and on every new question.
   */
  selectTagFilter: 'all' as AlbumFilter,
  /** THE CHIP ROW AS A FOCUSABLE LINE (FD): the focused chip (−1 = the cursor is on the cards). ▲ from the top row enters. */
  filterFocus: -1,
  /** Board selection (space id — stable across re-renders). */
  boardSpaceId: undefined as string | undefined,
  /** Colonies screen selection. */
  colonyIndex: 0,
  /** R3 toggle during placement — inspect ANY cell, not just legal ones. */
  freeRoam: false,
  /**
   * P27: BOARD INSPECTION MODE (L3). On the board home the cells are NOT
   * part of the normal command loop — the player enters inspection
   * explicitly; placement mode keeps its own automatic cell navigation.
   */
  inspecting: false,
  /** P27b: SCALE INSPECTION MODE (R3) — the cursor cycles the track bonuses. */
  scaleInspecting: false,
  /** P27: the focused global-parameter TRACK marker key (scale inspection). */
  trackMarker: undefined as string | undefined,
  /** P27: the open quick selector (RT = categories / LT = basic actions). */
  quick: undefined as ConsoleQuickId | undefined,
  sheetIndex: 0,
  confirm: undefined as ConsoleConfirmKind | undefined,
  /** Sell-patents mode of the hand carousel (A toggles, X confirms). */
  sale: {active: false, selected: [] as Array<string>},
  /**
   * MANDATORY hand-card SELECT mode (server `handSelect` task — discard /
   * reveal / keep / place from the player's own hand). `active` is DERIVED
   * from the task in the shell (not stored); this only holds the transient
   * picks + the "suitable only" filter toggle. A single-card pick submits
   * immediately on A; a multi-card pick toggles here and RT confirms.
   * `suitableOnly` (default on) hides non-candidate hand cards for a narrowed
   * (conditional) prompt — LT toggles it, showing the whole hand for context.
   */
  select: {selected: [] as Array<string>, suitableOnly: true},
  /** True while a fallback (iteration-1) surface owns input — command bar switches its hints. */
  fallbackActive: false,
  /** WHICH fallback scope owns input (lifecycle-aware command-bar naming). */
  fallbackScopeId: '' as string,
  /** ConsoleShell presence (the layer shows the generic hint bar elsewhere). */
  shellMounted: false,
  /** CTS task-host UI state: B defers the task to inspect the board. */
  task: {
    // «SET ASIDE» IS A RECORD OF THE QUESTION (`console/setAside.ts`): what was set aside, since when, owned by the
    // question's scope. This is its read-only projection for every `v-if` — it is raised and lowered through the
    // record's two verbs (`setQuestionAside` · `takeUpQuestion`), never assigned.
    get deferred(): boolean {
      return questionSetAside();
    },
  },
  /**
   * DEFER-DURABLE card-browser picks (buy / draft / target). The task-host
   * component is UNMOUNTED while the task is deferred (B = «Свернуть»), which
   * would otherwise drop its component-local `picks`. This module store
   * survives that remount so a minimize→restore keeps the player's selection —
   * mirroring how the mandatory hand-`select` picks survive a defer→resume.
   * Keyed by the host's `resetKey` (prompt identity + card set): a genuinely
   * new ask / fresh card set carries a different key and rehydrates empty; a
   * same-key remount restores the picks. Cleared after the pick is submitted.
   */
  cardBrowser: {key: '' as string, picks: [] as Array<string>},
});

// The stack's one «is the scene hidden?» answer (`workspaceSceneHidden`) counts the deferred plate too — the stack
// cannot import this module, so the flag is handed over here.
registerWorkspaceTaskSetAside(() => consoleState.task.deferred);

/**
 * Persist the card-browser picks under the host's current reset key so a
 * minimize→restore (which unmounts the task host) can rehydrate them.
 */
export function rememberCardBrowserPicks(key: string, picks: ReadonlyArray<string>): void {
  consoleState.cardBrowser.key = key;
  consoleState.cardBrowser.picks = [...picks];
}

/**
 * Recall the picks stored for `key` — an empty array when the stored key does
 * not match (a genuinely new prompt / card set, or nothing stored).
 */
export function recallCardBrowserPicks(key: string): Array<string> {
  return consoleState.cardBrowser.key === key ? [...consoleState.cardBrowser.picks] : [];
}

/** Drop the persisted card-browser picks (after a submit / on game switch). */
export function clearCardBrowserPicks(): void {
  consoleState.cardBrowser.key = '';
  consoleState.cardBrowser.picks = [];
}

/**
 * Reset transient layers (quick selectors / sheets / confirm / sale) — e.g. on
 * submit / when opening a shell-task surface. NOTE: the mandatory hand-SELECT
 * picks (`select`) are deliberately NOT cleared here — they are server-prompt
 * scoped and must survive a defer→resume (this fn runs inside
 * `openShellTaskSurface`), so they are reset only on a prompt-identity change
 * (the shell's `playerView` watcher) and after a submit.
 */
export function closeConsoleLayers(): void {
  consoleState.quick = undefined;
  // The SHEET half is a stack operation now: pop the sheet-shaped frames and
  // leave whatever full screen stands under them (registry-driven — see
  // `closeWorkspaceSheet`).
  closeWorkspaceSheet();
  consoleState.sheetIndex = 0;
  consoleState.confirm = undefined;
  consoleState.sale.active = false;
  consoleState.sale.selected = [];
}

/**
 * The pick the confirm plate HOSTS (RX35's «where» — `playCardController.acceptConfirm`: the option's card step stands
 * up in the plate's own zone), as the board home's close needs it: whether its answer is already on the wire, and the
 * door's own fold (`cancelClientPick` — nothing was sent).
 */
export type ConfirmHostedPick = {readonly answered: boolean, fold(): void};

/**
 * THE BOARD HOME's LAYERS END WITH ITS TURN (`consoleWorkspaceStack` § THE RETURN TAKES THE SCREEN BACK WHOLE): the
 * quick wheels and the confirm card are what the board home opens over itself — a stack that comes back to the screen
 * (from the board, from the park) takes it back without them (the seed `ap0:154036`: the RT wheel opened on the board
 * stood over the returned start and its Parliament step's beat, and its «Карты» made the hand the beat's own step). The
 * sheets need no line here: they are frames, and a return replaces the live stack — never `closeWorkspaceSheet()` after
 * a return, which would pop a sheet-shaped frame that came BACK. Handed to the stack by the shell's wiring
 * (`registerBoardHomeLayers`), with the pick the plate hosts at that moment.
 *
 * …AND A PICK THE PLATE HOSTS GOES BY ITS OWN LAW, never with the plate's zone pulled out from under it: an UNANSWERED
 * pick folds through its door first (nothing was sent) and the plate closes; an ANSWERED pick keeps its plate — its
 * batch is on the wire and its receive scene plays inside it, and the pick's own settle closes the plate.
 */
export function closeBoardHomeLayers(confirmPick?: ConfirmHostedPick): void {
  consoleState.quick = undefined;
  if (confirmPick?.answered === true) {
    return;
  }
  confirmPick?.fold();
  consoleState.confirm = undefined;
}

// THE WHEEL IS THE BOARD's: a screen entered over it ends it (`enterWorkspace` — the stack cannot import this module).
registerBoardWheel(() => {
  consoleState.quick = undefined;
});

/** PURE: next/prev section in the ring. */
export function cycleSection(current: ConsoleSection, step: 1 | -1): ConsoleSection {
  const idx = CONSOLE_SECTIONS.indexOf(current);
  const next = (idx + step + CONSOLE_SECTIONS.length) % CONSOLE_SECTIONS.length;
  return CONSOLE_SECTIONS[next];
}

/** PURE: clamp-step a list index (no wrap — the edge is felt). */
export function stepIndex(current: number, step: number, length: number): number {
  if (length <= 0) {
    return 0;
  }
  return Math.min(length - 1, Math.max(0, current + step));
}

/**
 * PURE: step across a list that contains non-selectable rows (sheet group
 * headers): move `step` from `current`, landing only on selectable indices;
 * stays put when nothing selectable lies in that direction. `current` may
 * itself be non-selectable (fresh open) — the first move normalizes it.
 */
export function stepSelectable(
  current: number,
  step: -1 | 1 | 0,
  selectable: ReadonlyArray<boolean>,
): number {
  const n = selectable.length;
  if (n === 0) {
    return 0;
  }
  if (step === 0) {
    // Normalize: current if selectable, else the first selectable at/after it, else before it.
    for (let i = Math.min(current, n - 1); i < n; i++) {
      if (selectable[i]) {
        return i;
      }
    }
    for (let i = Math.min(current, n - 1); i >= 0; i--) {
      if (selectable[i]) {
        return i;
      }
    }
    return 0;
  }
  for (let i = current + step; i >= 0 && i < n; i += step) {
    if (selectable[i]) {
      return i;
    }
  }
  return current;
}

// --- intent bridge (GamepadLayer → ConsoleShell) ---------------------------

type ConsoleIntentHandler = (intent: GamepadIntent) => boolean;

/**
 * WHO TAKES THE PAD — a STACK, the LAST to come in front; never one slot.
 *
 * Three owners register: the shell (for the whole game), a pre-game screen's menu pad, and a scene that takes the pad
 * OVER the shell — the campaign map standing inside the endgame workspace installs its own menu pad. In one slot that
 * scene wrote over the shell's handler, and LEAVING it cleared the slot: «B returns to the results» returned the
 * player to a screen that heard nothing — every press dropped, until a reload (found 2026-11-23 by looking for the
 * class the played hero's landing places had just shown; the one e2e that walks the scene reloads right after B).
 * An owner that leaves gives the pad back to the one that stood before it.
 */
const handlers: Array<ConsoleIntentHandler> = [];

export function registerConsoleIntentHandler(fn: ConsoleIntentHandler): () => void {
  handlers.push(fn);
  return () => {
    const at = handlers.lastIndexOf(fn);
    if (at !== -1) {
      handlers.splice(at, 1);
    }
  };
}

/**
 * NON-CONSUMING observers, run before the handler on EVERY intent.
 *
 * The routing handler above is a single owner that surfaces legitimately
 * swallow intents through — which is right for ACTING on input, and wrong for
 * the one thing that must never be swallowed: the falling edge that STOPS
 * something already running. The shared hold-to-confirm gate is the case in
 * point — it reads a button-up as «the player let go», and that edge dying in
 * a swallowing branch meant the ring kept filling after the player released,
 * and an irreversible action fired half a second later. An observer cannot
 * consume, cannot re-order and cannot be starved.
 */
const observers = new Set<(intent: GamepadIntent) => void>();

export function observeConsoleIntents(fn: (intent: GamepadIntent) => void): () => void {
  observers.add(fn);
  return () => {
    observers.delete(fn);
  };
}

/** Returns true when the console shell consumed the intent. */
export function dispatchConsoleIntent(intent: GamepadIntent): boolean {
  // Every dispatch is BRACKETED for the input-absorb ledger (`inputAbsorb.ts`): a gate that swallows this intent on
  // purpose says so during it, and the key bridge's echo reports the press as `absorbed` by name.
  beginInputDispatch();
  let outcome: DispatchOutcome = {taken: false, received: false};
  try {
    outcome = dispatchConsoleIntentInner(intent);
    return outcome.taken;
  } finally {
    const absorbedBy = endInputDispatch();
    // A VERB A GATE SWALLOWED is the arbiter's to count (`inputEcho.verbAbsorbed`): «taken» by the surface's own
    // handler, and answered with nothing — by contract, for as long as the gate's motion plays; for ever, if it never ends.
    // Judged HERE, at the press (`inputGateLaw.ts`): what moved under the gate that took it.
    if (intent.kind === 'press' && (intent.button === 'confirm' || intent.button === 'back')) {
      if (absorbedBy.length > 0) {
        recordVerbAbsorbed(judgeSwallow(absorbedBy));
      } else if (outcome.received) {
        notePressGotThrough();
      }
    }
    // THE TRAIL (`inputEcho.ts`): every press edge and direction of any device, with what became of it — what a
    // defect's evidence prints as «the presses that led here». (A held direction's repeats are one press.)
    if (intent.kind === 'press' || (intent.kind === 'nav' && !intent.repeat)) {
      recordInputTrail(
        intent.kind === 'press' ? intent.button : `nav:${intent.dir}`,
        absorbedBy.length > 0 ? `absorbed by ${absorbedBy.join(',')}` : outcome.received ? 'taken' : 'dropped', pageNow(), pressTaker());
    }
  }
}

/** `taken` — the router's answer (the intent is consumed); `received` — …and a surface that is THERE received it. */
type DispatchOutcome = {taken: boolean, received: boolean};

function dispatchConsoleIntentInner(intent: GamepadIntent): DispatchOutcome {
  takeUnreceivedPress(); // a note left by an intent that was not a verb is not this press's
  beginPadPress(); // (…and so is the rung that took it)
  // The liveness arbiter's witness of «the player is trying»: A / B from any device (`inputEcho.verbPresses`), and
  // whether anybody TOOK it (`verbDropped`).
  const verb = intent.kind === 'press' && (intent.button === 'confirm' || intent.button === 'back');
  // SCENE TRANSITION input gate: while the curtain owns the frame, no
  // gameplay intent may drive the scene underneath (a buffered press could
  // otherwise start the next transition, confirm an invisible prompt, or
  // walk the board mid-reveal). Consumed, not passed through. The curtain's
  // actionable states keep their input: the error state unlocks the gate
  // itself, and the fullscreen-restore prompt exempts it — both buttons ride
  // the demoted DOM focus engine (scope `loadingScreen`), which only runs
  // when nothing here consumed. Observers still run: a falling edge that
  // STOPS something already running must never be swallowed (the
  // hold-to-confirm contract).
  if (sceneTransitionInputLocked() && !loadingScreenState.fullscreenLost) {
    noteInputAbsorbed(SCENE_CURTAIN_ABSORBER);
    for (const observe of observers) {
      observe(intent);
    }
    if (verb) {
      recordVerbPress(true);
    }
    return {taken: true, received: true};
  }
  for (const observe of observers) {
    observe(intent);
  }
  // …AND A CURTAIN THAT FAILED ASKS: the press goes past whatever still stands under it to the curtain's own button (the demoted DOM focus engine,
  // scope `loadingScreen`). The shell of the game that was left took every A for itself, and «Retry» was out of a gamepad's reach for good.
  if (curtainAsks()) {
    return {taken: false, received: false};
  }
  const handler = handlers[handlers.length - 1];
  // (A B — and an A — is judged by what it does: the picture it finds, read BEFORE its handler — `inputEcho.backUnmoved`,
  //  `inputEcho.confirmUnmoved`.)
  const back = intent.kind === 'press' && intent.button === 'back';
  const confirm = intent.kind === 'press' && intent.button === 'confirm';
  const before = back ? pressPictureNow() : undefined;
  // (An A is judged by the PAGE — every mutation from before its handler to its answer: `inputEcho.openPressDomWitness`.)
  const witness = confirm && verb ? openPressDomWitness() : undefined;
  // (…and so is every other button the bar offers, from its press to its release.)
  const offered = intent.kind === 'press' && !verb ? intent.button : undefined;
  if (offered !== undefined) {
    openOfferedPress(offered);
  }
  const taken = handler !== undefined ? handler(intent) : false;
  // …and a press the shell CONSUMED for a surface that was not mounted to receive it was taken by nobody.
  const received = taken && takeUnreceivedPress() === undefined;
  // (A press a gate swallowed ON PURPOSE is the arbiter's — `recordVerbAbsorbed` at the bracket's end — never a verb taken
  //  for nothing: its witness is dropped.)
  const absorbed = absorbedInDispatch();
  if (absorbed) {
    witness?.drop();
  }
  if (verb) {
    recordVerbPress(received, back, before, absorbed ? undefined : witness);
  }
  if (offered !== undefined && (absorbed || !received)) {
    dropOfferedPress(offered);
  }
  if (intent.kind === 'release') {
    closeOfferedPress(intent.button);
  }
  return {taken, received};
}

/** The scene curtain absorbs every gameplay intent while it owns the frame — a gate in front of every surface. */
const SCENE_CURTAIN_ABSORBER = 'scene-curtain';
registerInputAbsorber(SCENE_CURTAIN_ABSORBER, () => sceneTransitionInputLocked() && !loadingScreenState.fullscreenLost,
  {moves: {by: 'unproven', why: 'nobody has read yet what moves under it'}, scope: 'all', global: true});
