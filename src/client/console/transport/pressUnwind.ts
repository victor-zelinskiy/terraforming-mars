/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A PRESS THAT DID NOT LAND UNWINDS WHAT WAS ARMED FOR IT (architecture v2 —
 * docs/claude/console/architecture-v2/PLAN.md §5 · L1, §11).
 *
 * A press ARMS things before its answer exists: a scene that will play it (the tile's hero, the colony's cube, the
 * fleet), a commit beat, a pick's seal, a held row. When the server REFUSES the answer or the network loses it, the
 * move did not happen — every one of those must unwind with no trace, or it claims the NEXT answer as its own.
 *
 * That used to be a battery of twenty-five calls inside the transport (`abortAllConsoleTransactions`): a scene module
 * that was not on the list kept its arm after a refusal until its private safety fired, seconds later, over a world
 * that had not moved. Now a module that arms for a press DECLARES its unwind, and RAISES it beside the arm itself:
 *
 *   const pressArm = onPressUnlanded('colony-build', abortColonyBuild, 200);
 *   export function armColonyBuild(…) { …; pressArm.raise(); }
 *
 * and the transport says one thing on a refusal / a lost answer — `unwindUnlandedPress({submit, answered})`: the unwinds
 * THAT submit's press raised, in order, each on its own (one that throws is said and the pass goes on). The same form
 * as the session's `sessionState` / `leaveConsoleSession` — a list in somebody else's file became declarations beside
 * their owners.
 *
 * AN UNWIND UNDOES ONLY WHAT ITS OWN PRESS ARMED (FREEZE ZERO — issue #255). Many flows outlive the press that began
 * them: a colony bonus that pays a ledger row by row, a trade whose own bonus asks for a discard, a marker parked at a
 * stop that asks, a purchase with a payment after it. The pass used to run EVERY unwind on EVERY unlanded press,
 * «whoever made it», so a refused answer in the MIDDLE of such a flow undid the whole of it: the payout an accepted
 * action had begun was reset, the hand that served its discard closed over a question the server still asked, and the
 * composer offered an action already made. So an arm has an OWNER — the submit its press makes — exactly as a latch of
 * a press has (`session/pressState.ts`):
 *
 *  · `raise()` — said wherever the module arms FOR A PRESS, every time, in the task that makes the submit. It waits
 *    for that press's ticket (the transport announces every ticket synchronously — `onSubmitTicket`) and is the
 *    ticket's from there. A module whose arm also serves scenes no press made raises it only for the press; a press
 *    that sends its answer later (a beat, a flight) raises it where it SENDS;
 *  · `raiseForAnswer()` — for what the ANSWER arms while its submit is presented (a gate's scene): it is that live
 *    submit's. With no submit live (a view of the poll) it is nobody's;
 *  · a submit that did not land unwinds ITS arms and no others; however else it ends (`applied`, `staged`,
 *    `abandoned` — the move was made, its view is here or comes by another road), its arms are let go, not unwound;
 *  · A PRESS MADE WHILE ANOTHER IS ON ITS WAY ARMS NOTHING. The funnel will refuse it, and a second arm of the same
 *    module would overwrite the first one's plan long before that refusal: giving the owner back could not bring the
 *    plan back. So every arm asks `mayArm()` BEFORE ITS FIRST WRITE, and the refused ticket (`accepted: false`) has
 *    nothing to undo. Raised all the same, it stays the first press's, and is said;
 *  · …AND A REFUSED ARM IS SAID (`[invariant] press-arm-refused:<label>`). Every door asks `pressMayBeSent()` before its
 *    first write (`pressGate.ts`), so a press made while an answer is on its way never reaches an arm. An arm that
 *    meets a busy funnel is therefore either a door that did not ask, or an arm made a task AFTER its own press was
 *    sent (a reaction — a `watch` on the press's state): the funnel is busy with THAT press, and the refusal drops what
 *    it armed for it without a word (CI's T07, 2026-12-02: the staged vote's action commit, armed by a scheduler job
 *    after the vote's POST — no commit, no price off the rail). Not said of a `{withoutPress: true}` declaration;
 *  · what a press arms for an answer that ANOTHER press will send (a pick answered before its payment step) and what
 *    no press arms at all (a landing ritual) is `disown()`ed: nobody's, until the door that sends it raises it;
 *  · raised with NO submit made in the same task → it is nobody's, and that is said (`[invariant] press-arm:<label>`):
 *    left waiting, it would be taken by a later press, and that press's refusal would undo it. (Not said of a
 *    declaration that is often made with no press by design — `{withoutPress: true}`: an outcome's claim, adopted from
 *    a view. It is nobody's all the same, and one adopted while an answer is on its way leaves nothing of that
 *    answer's press to undo: it replaced what that press had claimed.)
 *
 * `at` IS THE UNWIND'S PLACE IN THE PASS (lower first; the order is the battery's own — a trade recalls its fleet
 * before its reward transaction, a placement's hero before its two-phase flow). Two unwinds never share a place or a
 * label, and every declaration is raised somewhere (`tests/console/pressUnwind.spec.ts`). An unwind is IDEMPOTENT and a
 * no-op when nothing of its module is armed.
 *
 * No imports of the console's scene modules on purpose: every one of them imports this file, and the transport imports
 * them. The session (`consoleSession`, for the reset) and the ticket's types and listeners don't lead back here.
 */
import {shallowRef} from 'vue';
import {onSubmitTicket} from '@/client/console/transport/submitTicket';
import {sessionState} from '@/client/console/session/consoleSession';
import {invariantBroken} from '@/client/diagnostics/invariant';
import type {FlowScope} from '@/client/console/kernel/flowScope';

/**
 * WHICH press did not land, and HOW. `submit` — the submit's own id (`SubmitTicket.id`). `answered: false` — the move
 * was NOT made as far as the page can know: the server refused it, the network lost the request, or no answer came at
 * all. `answered: true` — the server's answer ARRIVED and could not be applied (it would not parse, the presenter
 * threw): THE MOVE WAS MADE, and the truth is being fetched again. A scene's arm unwinds either way (nothing of this
 * press will play it); but what WAITS FOR THE ANSWER — an awaiting hand-off, an outcome's claim — is rolled back only
 * in the first case: in the second the answer is still coming, by the re-fetch's road, and resolves them as any answer
 * does.
 */
export type UnlandedPress = {submit: string, answered: boolean};

/** A declared unwind, as the module that arms holds it. */
export type PressArm = {
  /** MAY A PRESS ARM NOW? Asked before the arm's first write: not while another submit is on its way. */
  mayArm(): boolean,
  /** THE MODULE ARMED FOR A PRESS — beside the arm, in the task that makes the submit. It becomes that submit's. */
  raise(): void,
  /** THE ANSWER ARMED IT (a gate's scene, while its submit is presented). It is that live submit's. */
  raiseForAnswer(): void,
  /** What stands now is no press's (another scene's, or an answer some later press will send). */
  disown(): void,
  /**
   * RAISED FOR A PRESS THAT HAS SENT NOTHING (yet): still the press being made — no submit adopted it — while a transport
   * stands to make one. The fact the task's sweep says as `press-arm:<label>`; asked by its OWN module in the press's task
   * to take back what a press that sends nothing armed (#323). With no transport standing no press is made: `false`.
   */
  unsent(): boolean,
};

/** Raised, its press has not reached the transport yet. */
const COMING = Symbol('the press being made');

type PressUnwind = {
  label: string,
  unwind: () => void,
  at: number,
  answerWaits: boolean,
  /** Its raise is often made with no press, by design: an orphan is let go in silence. */
  withoutPress: boolean,
  /** Whose arm stands: the submit's id, the press being made, or nobody's. */
  owner: string | typeof COMING | undefined,
};
const unwinds: Array<PressUnwind> = [];
/** The submit on the wire or being presented (the funnel takes one at a time). */
let liveSubmit: string | undefined;
let sweepArmed = false;
/**
 * What the transport lends: would it take a press right now, and the run of the submit that keeps it busy (what moves
 * under the gate that takes a press meanwhile). `undefined`: no transport stands, and no press can be made. (A ref: an
 * automatic answer reads the check in a computed, and one read before the transport stood would never be asked again.)
 */
const funnel = shallowRef<{free(): boolean, run?: () => FlowScope | undefined} | undefined>(undefined);

/**
 * WOULD THE FUNNEL TAKE A PRESS NOW? The one check: an arm asks it as `mayArm()`, a press door as `pressMayBeSent()`,
 * an automatic answer by its name. REACTIVE.
 */
export function pressCanBeTaken(): boolean {
  return funnel.value === undefined || funnel.value.free();
}

/**
 * MAY AN ANSWER NOBODY PRESSES GO OUT NOW? With no transport standing a press cannot be made, so the check above calls the funnel free; an
 * AUTOMATIC answer is made by a computed's edge, and a page opened on its question reaches that edge as the shell is set up, before the
 * transport starts. It was sent into nothing («game transport used before startGameTransport»), the edge never came again, and the game stood
 * on a question the console had «no surface» for. The funnel is a ref: the edge comes when the transport stands. REACTIVE.
 */
export function automaticAnswerMayLeave(): boolean {
  return funnel.value !== undefined && funnel.value.free();
}

/** The submit that keeps presses back — its run (`pressGate.ts`). */
export function runKeepingPressesBack(): FlowScope | undefined {
  return funnel.value?.run?.();
}

/** Declare what a module unwinds when a press it armed for does not land (once; raise it beside the arm). */
export function onPressUnlanded(label: string, unwind: () => void, at: number, options: {withoutPress?: boolean} = {}): PressArm {
  return declare({label, unwind, at, answerWaits: false, withoutPress: options.withoutPress === true, owner: undefined});
}

/**
 * …and what WAITS FOR THE ANSWER (an awaiting hand-off, an outcome's claim): unwound only when no answer is coming
 * (`UnlandedPress.answered === false`). The same pass, the same order, the same rule of one label and one place.
 */
export function onPressUnanswered(label: string, unwind: () => void, at: number, options: {withoutPress?: boolean} = {}): PressArm {
  return declare({label, unwind, at, answerWaits: true, withoutPress: options.withoutPress === true, owner: undefined});
}

function declare(entry: PressUnwind): PressArm {
  // Declared again (a surface that mounts again, HMR, a spec's fresh bundle): the newest unwind stands, and an arm
  // that stands keeps its owner — a surface that came back while its press was on the wire still owes its unwind.
  const standing = unwinds.findIndex((other) => other.label === entry.label);
  if (standing >= 0) {
    entry.owner = unwinds[standing].owner;
    unwinds.splice(standing, 1);
  }
  unwinds.push(entry);
  unwinds.sort((a, b) => a.at - b.at);
  // (By label, never by this object: an older handle raises the declaration that stands.)
  const own = (owner: PressUnwind['owner']): void => {
    const live = unwinds.find((other) => other.label === entry.label);
    if (live !== undefined) {
      live.owner = owner;
    }
  };
  return {
    mayArm: () => {
      if (pressCanBeTaken()) {
        return true;
      }
      if (!entry.withoutPress) {
        invariantBroken(`press-arm-refused:${entry.label}`, 'asked to arm while a submit is on its way — a door that did not ask first ' +
          `(\`pressMayBeSent\`), or an arm made a task after its own press was sent: what it would arm for that press is lost · from ${callerOfArm()}`);
      }
      return false;
    },
    raise: () => {
      if (pressCanBeTaken()) {
        own(COMING);
        armSweep();
      } else if (entry.withoutPress) {
        own(undefined); // (adopted while an answer is on its way: what its press had claimed is replaced)
      } else {
        invariantBroken(`press-arm:${entry.label}`, 'armed while another submit was on its way — its press is refused, and the module asked nobody (`mayArm`)');
      }
    },
    raiseForAnswer: () => {
      if (liveSubmit !== undefined) {
        own(liveSubmit);
      }
    },
    disown: () => own(undefined),
    unsent: () => funnel.value !== undefined && unwinds.find((other) => other.label === entry.label)?.owner === COMING,
  };
}

/**
 * WHO ASKED — the frames above the arm (its module, the function that called it, and the one before), so a refused arm
 * is found from its record alone: `armActionCommit@consoleActionCommit.ts:211 < playCommitBeat@ConsoleActionComposer.vue:6654
 * < …`. Words for a reader only, never part of the invariant's id (the class stays one issue).
 */
function callerOfArm(): string {
  const frames = (new Error().stack ?? '').split('\n').slice(1)
    .map((line) => /at (?:([^\s(]+) )?\(?(?:.*[\\/])?([^\\/?:()]+)(?:\?[^:]*)?:(\d+):\d+\)?/.exec(line.trim()))
    .filter((m): m is RegExpExecArray => m !== null && !/^pressUnwind\.[jt]s$/.test(m[2]))
    .slice(0, 4)
    .map((m) => `${m[1] ?? '<anonymous>'}@${m[2]}:${m[3]}`);
  return frames.join(' < ') || 'no stack';
}

/** A raise with no press: let go at the task's end, and said (see the header). */
function armSweep(): void {
  if (sweepArmed) {
    return;
  }
  sweepArmed = true;
  void Promise.resolve().then(() => {
    sweepArmed = false;
    for (const entry of unwinds) {
      if (entry.owner === COMING) {
        entry.owner = undefined;
        if (entry.withoutPress || funnel.value === undefined) {
          continue;
        }
        invariantBroken(`press-arm:${entry.label}`, 'raised for a press, and no submit was made in the same task — it is nobody\'s: a later press would have undone it');
      }
    }
  });
}

/**
 * THE TRANSPORT STARTS AND STOPS (its own word): while it stands it says whether it would take a press now — its ONE
 * busy check, never a copy of it. With none standing no press can be made, so a raise without one is let go in silence
 * (a scene played on its own); while it stands, it is a broken rule of the module, and is said.
 */
export function pressesCanBeMade(free: (() => boolean) | undefined, run?: () => FlowScope | undefined): void {
  funnel.value = free === undefined ? undefined : {free, run};
}

/** Run the arms of one owner, in order, each on its own. */
function unwindOwnedBy(owner: PressUnwind['owner'], answered: boolean): void {
  for (const entry of [...unwinds]) {
    if (entry.owner !== owner || (entry.answerWaits && answered)) {
      continue;
    }
    entry.owner = undefined;
    try {
      entry.unwind();
    } catch (error) {
      console.warn(`[transport] the unwind «${entry.label}» threw after an unlanded press`, error);
    }
  }
}

/** THE OWNER OF AN ARM IS ITS PRESS's SUBMIT: bound when the transport takes the press, let go when the submit ends. */
onSubmitTicket((ticket) => {
  if (!ticket.accepted) {
    return; // the funnel was busy: that press armed nothing (`mayArm`), and the submit that keeps it busy has its arms
  }
  liveSubmit = ticket.id;
  for (const entry of unwinds) {
    if (entry.owner === COMING) {
      entry.owner = ticket.id;
    }
  }
  const ended = (): void => {
    if (liveSubmit === ticket.id) {
      liveSubmit = undefined;
    }
    for (const entry of unwinds) {
      if (entry.owner === ticket.id) {
        entry.owner = undefined;
      }
    }
  };
  void ticket.settled.then(ended, ended);
});

/**
 * The press did not land (refused, failed, lost — or answered unreadably): the unwinds ITS submit's press raised run,
 * in order, each on its own. What another press armed — an earlier one that landed, or one being made — stands.
 */
export function unwindUnlandedPress(press: UnlandedPress): void {
  unwindOwnedBy(press.submit, press.answered);
}

/**
 * THE GAME SCREEN LEAVES: an arm goes with its game. Its module is reset by the same pass, so nothing is left to unwind;
 * the submit that ends later finds no arm of its own, and nothing the next game arms is that submit's.
 */
function resetPressUnwinds(): void {
  liveSubmit = undefined;
  sweepArmed = false;
  for (const entry of unwinds) {
    entry.owner = undefined;
  }
}
sessionState('press-unwind', resetPressUnwinds, 669);

/** The declared unwinds, in the order of the pass, and whether an arm of each stands (diagnostics; a spec). */
export function declaredPressUnwinds(): Array<{label: string, at: number, armed: boolean}> {
  return unwinds.map(({label, at, owner}) => ({label, at, armed: owner !== undefined}));
}
