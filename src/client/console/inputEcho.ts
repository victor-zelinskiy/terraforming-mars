/**
 * @console-shared LIVE — console native stands on this file.
 *
 * INPUT ECHO — counters at the ONE keyboard→intent seam (consoleKeyBridge).
 *
 * Every RECOGNIZED console key event (press and release edges alike) is
 * counted with its OUTCOME, so an external driver (the e2e suite) can tell
 * «the press was delivered and consumed» apart from «the press was swallowed»
 * apart from «the press never mapped to anything» — three states that used to
 * be indistinguishable from the outside and each of which has produced its
 * own class of silent test failure (a visible button eating A during a
 * `submitting` re-arm, a disabled wheel slot, a key sent before the bridge
 * installed).
 *
 * Deliberately DEPENDENCY-FREE and non-reactive: the bridge is imported by
 * surfaces all over the app (menu screens included), so this module must not
 * drag the game-transport graph in behind it (a static import chain reaching
 * a webpack-chunk consumer silently zeroes mochapack spec files). Readers
 * poll; nothing watches.
 *
 * Published as `window.__conInputEcho` (a function returning a fresh
 * snapshot) by the key bridge's install — present wherever keyboard input is,
 * including pre-game menus. The in-game aggregate probe (`window.__conReady`,
 * `e2eReadiness.ts`) folds this snapshot in.
 */
import {nextTick} from 'vue';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {flowClock, pageNow} from '@/client/console/kernel/flowClock';
import {pageStarvedNow, watchFrames} from '@/client/console/kernel/frameWitness';

/**
 * `absorbed` — the console TOOK the press on purpose and did nothing with it (a deliberate gate — the decision's settle,
 * a batch still landing, a take in flight; `inputAbsorb.ts`): consumed, but not acted on. The gates are named in
 * `last.absorbedBy`, so a driver waits for exactly them and presses again.
 */
export type InputEchoOutcome = 'consumed' | 'absorbed' | 'system' | 'unconsumed' | 'update-gate';

export type InputEchoEvent = {code: string, kind: string, outcome: InputEchoOutcome, at: number, absorbedBy?: Array<string>};

export type InputEchoSnapshot = {
  /** Every recognized console key event — the driver's «did my key arrive at all». */
  seq: number;
  /** PRESS edges alone (keyboard only — the driver's echo). */
  presses: number;
  /**
   * The two VERBS every live surface must answer — A (confirm) and B (back) — pressed on ANY device (counted at the
   * router, `dispatchConsoleIntent`, which both the key bridge and the gamepad layer go through). The liveness
   * arbiter counts THESE: an optional verb with nothing to do (X on a panel with nothing to inspect, an arrow against a
   * ring's wall) is an honest no-op, never a wedge (the false «presses-no-effect» on the pass-confirm panel, 2026-10-31).
   */
  verbPresses: number;
  /** …of those, the ones NO handler took (`dispatchConsoleIntent` answered false) — the deaf screen's signature. */
  verbDropped: number;
  /**
   * …and the B presses a handler DID take. B is never an honest no-op on a frame standing past its commit (it collapses
   * it — `backVerbFor`), so a taken B that changed nothing there is the OTHER deaf screen: a surface whose own handler
   * swallows the verb while nothing is in flight (the chairman quest's leaked beat, 2026-11-07). The arbiter counts these
   * only on such a frame (`LivenessSample.backJudged`).
   */
  backTaken: number;
  /**
   * …of those, the ones that CHANGED NOTHING, judged by the press itself: the picture the B found (read before its
   * handler) against the picture after the render that answers it (`setPressPictureProbe`). The arbiter's 1 Hz look
   * cannot tell a dead B from a quick one — the box's game 45 (2026-11-28): a colony step past its commit, the player
   * taking a colony with A and letting it go with «B Назад» inside the second, every look landing on the same state:
   * «stall (presses-no-effect) … holder: deaf», and eight rungs of the ladder over a screen that answered every press.
   * Without a probe every taken B counts, as before.
   */
  backUnmoved: number;
  /**
   * …and the A presses a handler TOOK, judged by the PAGE itself (`openPressDomWitness`): `confirmMoved` — something of
   * the document changed from the press to its answer (the press's own task and two painted frames); `confirmUnmoved` —
   * nothing did. The supervisor's picture (the stack, the bar, the focus) is the B's instrument: an A answers below it —
   * a card picked is a class on its slot, a card flying is a tween's style — and judged by it, answering presses read
   * «unanswered» (contract 2's first draft, withdrawn on the bottle's seven files). The liveness arbiter does not count
   * these; the supervisor's contract of the unanswered intent does, per question (`supervisor/unansweredIntent.ts`).
   */
  confirmMoved: number;
  confirmUnmoved: number;
  /**
   * …and the taken A presses the page could NOT judge: its answer window was a page that did not paint (hidden, behind
   * another window, starved — the frame witness, `kernel/frameWitness.ts`). A press answered by a flight shows nothing
   * there; it is neither moved nor unmoved, never «taken for nothing» (the nightly monkey's hidden pass on main, 130
   * lines of the unanswered intent where the bottle, whose page paints, named none).
   */
  confirmUnproven: number;
  /**
   * …and the same presses BOOKED PER VERB: the A the bar offered, enabled, at the press (its `data-cmd-label`, read by
   * the page's witness before the handler) — and every OTHER button the bar offered enabled (`<button>|<label>`: X, Y, the
   * triggers, the sticks — `openOfferedPress`). Contract 2's judge reads a promise per verb (`unansweredIntent.ts`).
   */
  takenByVerb: Record<string, {unmoved: number, moved: number}>;
  /**
   * …and the A / B presses a DELIBERATE GATE swallowed (`inputAbsorb.ts` — the router's own bracket says which). A gate
   * is a transient by its nature: it stands over something in flight (a batch landing, a take's turn, a settle
   * window). The arbiter counts these toward «presses with no effect» on ANY screen: while the gate's motion plays the
   * picture moves and the count resets; a gate that swallows over a still picture is a gate that will never open (the
   * reveal's take turn waiting for an `animationend` that did not come — stage 6, the autopilot's sixth game).
   */
  verbAbsorbed: number;
  /** …of those, the ones a gate took with nothing of its own moving (`inputGateLaw.judgeSwallow`): each one counts. */
  verbAbsorbedStill: number;
  /** …and the ones taken under a gate nobody has read yet: the arbiter's look judges them. */
  verbAbsorbedUnproven: number;
  consumed: number;
  system: number;
  unconsumed: number;
  updateGate: number;
  /** Presses a deliberate gate swallowed (`absorbed`). */
  absorbed: number;
  last?: InputEchoEvent;
  /** The last PRESS edge (a key press is down + up — `last` is usually the release; a driver reads this). */
  lastPress?: InputEchoEvent;
  /** The router's trail as one line (`inputTrailLine` — snapshot only): a red names WHICH presses led to it. */
  trail?: string;
};

const state: InputEchoSnapshot = {
  seq: 0,
  presses: 0,
  verbPresses: 0,
  verbDropped: 0,
  backTaken: 0,
  backUnmoved: 0,
  confirmMoved: 0,
  confirmUnmoved: 0,
  confirmUnproven: 0,
  takenByVerb: {},
  verbAbsorbed: 0,
  verbAbsorbedStill: 0,
  verbAbsorbedUnproven: 0,
  consumed: 0,
  system: 0,
  unconsumed: 0,
  updateGate: 0,
  absorbed: 0,
};

export function recordInputEcho(code: string, kind: string, outcome: InputEchoOutcome, absorbedBy?: ReadonlyArray<string>): void {
  state.seq++;
  if (kind === 'press') {
    state.presses++;
  }
  switch (outcome) {
  case 'consumed': state.consumed++; break;
  case 'system': state.system++; break;
  case 'unconsumed': state.unconsumed++; break;
  case 'update-gate': state.updateGate++; break;
  case 'absorbed': state.absorbed++; break;
  }
  state.last = {code, kind, outcome, at: pageNow(), ...(absorbedBy !== undefined && absorbedBy.length > 0 ? {absorbedBy: [...absorbedBy]} : {})};
  if (kind === 'press') {
    state.lastPress = state.last;
  }
}

/**
 * THE PRESS WAS ROUTED TO A SURFACE THAT IS NOT THERE. The shell's router decides who owns the pad from the game's
 * state (`padRouterController.handleIntent`) and hands the intent to that surface's own handler; a surface the state
 * says owns the pad but that is not MOUNTED receives nothing. The router still consumes the intent (nothing may act
 * under an owned pad) — and says here that nobody received it, so the verb is counted DROPPED (`verbDropped`, the deaf
 * screen's signature) instead of taken. Read and cleared by the dispatch that is in progress.
 */
let unreceivedBy: string | undefined;

export function noteUnreceivedPress(surface: string): void {
  unreceivedBy = surface;
}

/** The surface the dispatch in progress was routed to and that was not there (`undefined` — somebody received it). */
export function takeUnreceivedPress(): string | undefined {
  const by = unreceivedBy;
  unreceivedBy = undefined;
  return by;
}

/** The picture a press is judged against (the supervisor's — the stack, the bar, the focus); `undefined` at rest. */
let pressPicture: (() => string) | undefined;

/** The supervisor registers the picture probe at its start and withdraws it at its stop (`undefined`). */
export function setPressPictureProbe(probe: (() => string) | undefined): void {
  pressPicture = probe;
}

/** The picture NOW — read by the router BEFORE a B's handler runs (`undefined` without a probe). */
export function pressPictureNow(): string | undefined {
  try {
    return pressPicture?.();
  } catch {
    return undefined;
  }
}

/**
 * A/B reached the console router (any device) — see `verbPresses`; `taken` = a handler consumed it. `before` — the
 * picture a taken press found (`pressPictureNow`, read before its handler): the press is judged after the render that
 * answers it (a B toward `backUnmoved`, an A toward `confirmMoved` / `confirmUnmoved`).
 */
export function recordVerbPress(taken: boolean, back = false, before?: string, witness?: PressDomWitness): void {
  state.verbPresses++;
  if (!taken) {
    state.verbDropped++;
    witness?.drop();
  } else if (!back) {
    witness?.judge((verdict) => {
      if (verdict === 'moved') {
        state.confirmMoved++;
      } else if (verdict === 'unmoved') {
        state.confirmUnmoved++;
      } else {
        state.confirmUnproven++;
      }
      // (…booked under the A the bar OFFERED, enabled, at this press — never the one that stands when the judge looks.)
      bookVerb(witness.offered, verdict);
    });
  } else if (back) {
    state.backTaken++;
    const probe = pressPicture;
    if (before === undefined || probe === undefined) {
      state.backUnmoved++;
      return;
    }
    void nextTick(() => {
      let after: string | undefined;
      try {
        after = probe();
      } catch {
        after = undefined;
      }
      if (after === before) {
        state.backUnmoved++;
      }
    });
  }
}

function bookVerb(offered: string | undefined, verdict: PressVerdict): void {
  if (offered !== undefined && verdict !== 'unproven') {
    const book = state.takenByVerb[offered] ?? {unmoved: 0, moved: 0};
    state.takenByVerb[offered] = verdict === 'moved' ? {...book, moved: book.moved + 1} : {...book, unmoved: book.unmoved + 1};
  }
}

/**
 * THE OTHER BUTTONS THE BAR OFFERS (stage 9: «a press that was taken and changed nothing is judged for every button»). A lit
 * «X Осмотреть» is the same promise as a lit A. Never B (its own judge: `backUnmoved`) and never the bumpers (a ring's wall is
 * an honest no-op). The window closes at the button's RELEASE, never two frames after the press: a tap and a hold are told
 * apart there, and a player's thumb takes a tenth of a second.
 */
const OFFERED_BUTTONS: ReadonlyArray<string> = ['secondary', 'inspect', 'triggerL', 'triggerR', 'stickL', 'stickR'];
const offeredPresses = new Map<string, PressDomWitness>();

/** A press of `button` is coming — its witness stands from before the handler (nothing when the bar does not offer it). */
export function openOfferedPress(button: string): void {
  dropOfferedPress(button); // (a release that never came: another press begins)
  if (!OFFERED_BUTTONS.includes(button) || offeredVerbNow(button) === undefined) {
    return;
  }
  const witness = openPressDomWitness(button);
  if (witness !== undefined) {
    offeredPresses.set(button, witness);
  }
}

/** …it was taken by nobody, or swallowed by a gate: not a verb taken for nothing. */
export function dropOfferedPress(button: string): void {
  offeredPresses.get(button)?.drop();
  offeredPresses.delete(button);
}

/** …and the button is let go: the press is judged after the frames that answer it. */
export function closeOfferedPress(button: string): void {
  const witness = offeredPresses.get(button);
  offeredPresses.delete(button);
  witness?.judge((verdict) => bookVerb(witness.offered === undefined ? undefined : `${button}|${witness.offered}`, verdict));
}

/** The page's witness of ONE press: its verdict after the answer's frames, or dropped (the press was taken by nobody). */
export type PressVerdict = 'moved' | 'unmoved' | 'unproven';
export type PressDomWitness = {
  judge(done: (verdict: PressVerdict) => void): void,
  drop(): void,
  /** The A the bar offered, ENABLED, when the press came (its `data-cmd-label`) — `undefined`: no A, or a disabled one. */
  readonly offered?: string,
};

/**
 * A VIEW WITH A STRIP OF ITS OWN, standing over the shell's bar: the card viewer (`.con-zoom` — a `<dialog>` on the top
 * layer; the one-owner law's `OWN_STRIP_RUNGS`, `servingOwnerMeasure.ts`). While it stands every press is its, and the
 * shell's bar under it keeps the commands of the screen beneath — promises to presses the viewer does not let through.
 */
const OWN_STRIP_VIEWS = '.con-zoom';

/**
 * THE A OFFERED TO THE PRESS COMING NOW — the A of the strip that STANDS, read before the handler: the viewer's own A
 * when a view with a strip of its own stands (`[data-cmd="confirm"]` in it — `aria-disabled` when blocked), else the
 * shell's bar (`ConsoleCommandBar`'s `data-cmd-label`). A disabled A carries its reason and promises nothing; a viewer
 * with no A of its own promises nothing to A at all (a read-only viewer's A is a no-op by its own contract).
 *
 * (The nightly monkey on main, run 48079689991: five of nine `unanswered-intent` lines were A's pressed in a read-only
 * viewer that X or L3 had opened — `perform:or`, `play-card:or` ×2, `select:colony`, `to-the-research:option` — each
 * booked under the bar the viewer covered. The one-owner law already reads those presses as `bar-look:zoom`.)
 */
function offeredVerbNow(button: string): string | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const view = document.querySelector(OWN_STRIP_VIEWS);
  if (view !== null) {
    const own = view.querySelector(`[data-cmd="${button}"]`);
    return own !== null && own.getAttribute('aria-disabled') !== 'true' ? own.getAttribute('data-cmd-label') ?? undefined : undefined;
  }
  const cmd = document.querySelector(`.con-cmdbar__cmd[data-cmd="${button}"]`);
  return cmd !== null && !cmd.classList.contains('con-cmdbar__cmd--disabled') ? cmd.getAttribute('data-cmd-label') ?? undefined : undefined;
}

/**
 * THE PAGE WITNESSES AN A (contract 2, its second form): from BEFORE the press's handler, every mutation of the document
 * — a node, an attribute (a class, a tween's style), a text — is the press doing something; the verdict is read after
 * the render that answers it and two painted frames of the kernel's clock (a press whose answer is a flight starts it in
 * that window). Conservative by construction: anything else moving the page in that window (another tween, a ticking
 * number) reads «moved» — a miss, never a false line. `undefined` where there is no document to watch.
 *
 * A PAGE THAT DOES NOT PAINT CANNOT ANSWER A PRESS ON SCREEN — the law every judge of the page keeps (the frame witness,
 * `kernel/frameWitness.ts`): a press whose window the page did not paint — or that stood while the page was starved —
 * and that moved nothing is UNPROVEN, never «unmoved».
 */
export function openPressDomWitness(button = 'confirm'): PressDomWitness | undefined {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined' || document.body === null) {
    return undefined;
  }
  // THE VERB OFFERED AT THIS PRESS (the strip that stands) — read before its handler: the press is booked under it.
  const offered = offeredVerbNow(button);
  let moved = false;
  const observer = new MutationObserver(() => {
    moved = true;
  });
  observer.observe(document.body, {subtree: true, childList: true, attributes: true, characterData: true});
  const painted = watchFrames();
  const settle = (): boolean => {
    if (observer.takeRecords().length > 0) {
      moved = true;
    }
    observer.disconnect();
    return moved;
  };
  return {
    judge: (done) => {
      void nextTick(() => flowClock().nextFrame(() => flowClock().nextFrame(() => {
        const starved = painted.starved() ?? pageStarvedNow();
        painted.stop();
        done(settle() ? 'moved' : starved !== undefined ? 'unproven' : 'unmoved');
      })));
    },
    drop: () => {
      painted.stop();
      observer.disconnect();
    },
    offered,
  };
}

/**
 * A / B was swallowed by a deliberate gate (the router's bracket named it) — see `verbAbsorbed`. `verdict` — what moved
 * under that gate at the press (`inputGateLaw.judgeSwallow`).
 */
export function recordVerbAbsorbed(verdict: 'moving' | 'still' | 'unproven'): void {
  state.verbAbsorbed++;
  if (verdict === 'still') {
    state.verbAbsorbedStill++;
  } else if (verdict === 'unproven') {
    state.verbAbsorbedUnproven++;
  }
}

/**
 * THE TRAIL — THE PRESSES THAT LED HERE (FREEZE ZERO · part A). The counters above say HOW MANY; a freeze is read by
 * WHICH, in what order and how fast: the chairmanship wedged on «A, then A again 0.9 s later» — found only by
 * bisecting presses by hand, because the event carried a count. The router (`dispatchConsoleIntent` — every device)
 * notes each PRESS edge and each direction with what became of it; a defect's evidence prints the last of them with
 * their age (`inputTrailLine`). Semantic verbs only (`confirm`, `nav:down`) — a text field never reaches the router.
 */
export type InputTrailHow = 'taken' | 'dropped' | string;
const TRAIL_MAX = 24;
const trail: Array<{at: number, what: string, how: InputTrailHow, by?: string}> = [];
/** Every press edge and direction the router ever saw — a count that only grows («did the player touch anything»). */
let trailCount = 0;

/** How many press edges and directions the router has seen, of any device (`livenessOscillation`: a spell is untouched while this stands). */
export function inputTrailCount(): number {
  return trailCount;
}

/** The trail's word for an intent: a PRESS edge or a direction (a held direction's repeats are one press); `undefined` — not a touch of its own. */
export function trailWordOf(intent: GamepadIntent): string | undefined {
  if (intent.kind === 'press') {
    return intent.button;
  }
  return intent.kind === 'nav' && !intent.repeat ? `nav:${intent.dir}` : undefined;
}

/**
 * A TOUCH OF THE SYSTEM CARD. It is owned ABOVE the console's router, so its presses never came to the trail — and the judges that ask «did the player
 * touch anything» read a player opening it, walking its settings and closing it as a screen that moves by itself (`livenessOscillation`; the pilot's
 * game 600434).
 */
export function noteSystemTouch(intent: GamepadIntent): void {
  const what = trailWordOf(intent);
  if (what !== undefined) {
    recordInputTrail(what, 'taken', pageNow(), 'system');
  }
}

export function recordInputTrail(what: string, how: InputTrailHow, at: number = pageNow(), by?: string): void {
  trailCount++;
  trail.push({at, what, how, ...(by === undefined ? {} : {by})});
  if (trail.length > TRAIL_MAX) {
    trail.shift();
  }
}

/**
 * The trail as one line, oldest first: `confirm −14.2s · nav:down −13.9s · back −12.0s (dropped) · confirm −3.1s
 * (absorbed by decision-settle) · confirm −1.0s → section:colonies`. A taken press names the rung that took it, when the
 * pad's ladder named one.
 * Presses older than `maxAgeMs` are another story's and are left out.
 */
export function inputTrailLine(now: number = pageNow(), maxAgeMs = 120_000): string {
  return trail
    .filter((press) => now - press.at <= maxAgeMs)
    .map((press) => `${press.what} −${(Math.max(0, now - press.at) / 1000).toFixed(1)}s${press.how !== 'taken' ? ` (${press.how})` : press.by === undefined ? '' : ` → ${press.by}`}`)
    .join(' · ');
}

export function inputEchoSnapshot(): InputEchoSnapshot {
  const takenByVerb: Record<string, {unmoved: number, moved: number}> = {};
  for (const [label, book] of Object.entries(state.takenByVerb)) {
    takenByVerb[label] = {...book};
  }
  return {...state, takenByVerb, last: state.last === undefined ? undefined : {...state.last},
    lastPress: state.lastPress === undefined ? undefined : {...state.lastPress}, trail: inputTrailLine()};
}

/** Idempotent; called from the key bridge's install so the probe exists
 *  exactly where keyboard input does. */
export function installInputEchoProbe(): void {
  if (typeof window === 'undefined') {
    return;
  }
  (window as unknown as {__conInputEcho?: () => InputEchoSnapshot}).__conInputEcho = inputEchoSnapshot;
}

export function resetInputEchoForTest(): void {
  unreceivedBy = undefined;
  trail.splice(0);
  trailCount = 0;
  state.seq = 0;
  state.presses = 0;
  state.verbPresses = 0;
  state.verbDropped = 0;
  state.backTaken = 0;
  state.backUnmoved = 0;
  state.confirmMoved = 0;
  state.confirmUnmoved = 0;
  state.confirmUnproven = 0;
  state.takenByVerb = {};
  [...offeredPresses.keys()].forEach(dropOfferedPress);
  state.verbAbsorbed = 0;
  state.verbAbsorbedStill = 0;
  state.verbAbsorbedUnproven = 0;
  state.consumed = 0;
  state.system = 0;
  state.unconsumed = 0;
  state.updateGate = 0;
  state.absorbed = 0;
  state.last = undefined;
  state.lastPress = undefined;
}
