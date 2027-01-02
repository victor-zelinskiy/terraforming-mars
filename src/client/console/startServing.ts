/*
 * @console-shared LIVE — console native stands on this file.
 *
 * «ЧТО СЕЙЧАС ОБСЛУЖИВАЕТ СТАРТ» — the ONE honest answer the game-start workspace gives about itself (the owner's
 * reliability iteration, 2026-10-28: «стартовый розыгрыш — самый забагованный экран; поломанные состояния лечатся
 * только перезаходом»).
 *
 * THE DEFECT CLASS THIS CLOSES. The start scene is a full-bleed surface that stays MOUNTED for the whole opening, and
 * every guard that asks «is the live prompt served?» used to read «`.con-start` is rendered» as YES (the leak
 * detector's `SERVING_SURFACES`). So a scene standing EMPTY over a live question — no queue item, no stage panel, no
 * hosted step, nothing moving — was invisible to every guard, to the stranded self-heal and to every e2e: the field
 * report of 2026-10-28 (Strategic Base Planning → a colony on Triton → the scene stood blank, crumb «КОРПОРАЦИЯ ›
 * ПЕРВОЕ ДЕЙСТВИЕ», while the server waited for the prelude's CITY, held behind an admission block) was exactly that,
 * and the player's only way out was a reload.
 *
 * The scene now states WHAT it serves (`startServesOf`, published as `data-start-serves` on its root and mirrored into
 * `consoleStartState.serves`), the detector counts the scene only when the answer names a surface, and the shell's
 * start watchdog names a scene that serves NOTHING while the server asks (`[start-stranded]`, with the admission block
 * and the scene's own blockers — the line a field export carries) and heals it.
 *
 * Pure: no DOM, no Vue, no timers — spec'd under the server runner (`tests/console/startServing.spec.ts`).
 */
import type {AdmissionBlock} from '@/client/console/consolePromptAdmission';

/**
 * What the scene is serving RIGHT NOW:
 *  - `yielded`  — the shell hides it (a board placement, a scene guest, a park): it serves nothing ITSELF — whoever it
 *                 yielded to must;
 *  - `wizard`   — the setup wizard's panes (picks, the summary) or the wait for the other seats;
 *  - `step`     — a step it HOSTS stands in it (the sponsor's hand, a prelude's colony grid, a Parliament scene step);
 *  - `beat`     — something moves on it: the materialization, a hero landing, a queue arrival, a seat flight, a deal,
 *                 a hand delivery, a stage's own entry / leave — a bounded beat, never a strand by itself; and the TAIL
 *                 of its own story, when nothing else is left on it (`ownStory`);
 *  - `outcome`  — an embedded outcome (a reveal, a deck pick) presents in its zone;
 *  - `stage`    — the first-action / bonus-action panel stands;
 *  - `risk`     — the prelude-risk stage stands;
 *  - `queue`    — the deployment queue offers a press (a card, the payment, the campaign's plates);
 *  - `none`     — NOTHING: no press, no panel, no step, nothing moving. With a live question that is a strand.
 */
export type StartServes = 'yielded' | 'wizard' | 'step' | 'beat' | 'outcome' | 'stage' | 'risk' | 'queue' | 'none';

export type StartServingSignals = {
  mode: 'wizard' | 'ceremony',
  /** The shell's `yielded` prop — the scene does not paint. */
  yielded: boolean,
  /** A frame stands ON the start (a hosted step). */
  nestedStep: boolean,
  /** The ceremony's own flow is in a transition (`materializing` · `completing` · `releasing` · …), not at rest. */
  flowBeat: boolean,
  /** Something moves on the scene (hero · queue arrival · seat flight · deal · delivery · reveal not yet embedded). */
  motion: boolean,
  /** An embedded outcome presents in the start's zone. */
  outcomePresenting: boolean,
  /** The first-action or the bonus-action panel stands. */
  stagePanel: boolean,
  /** A stage is between its beats (`staging` · `performing` · `leaving`) — its own bounded motion. */
  stageTransit: boolean,
  /** The prelude-risk stage stands. */
  risk: boolean,
  /** How many queue items offer a press. */
  focusables: number,
  /**
   * THE START STANDS FOR ITS OWN STORY's TAIL: «Head Start»'s gain owed or in the air (`startBonusGain.bonusGainStands`).
   * The deployment may not settle under it (the tokens come out of the scene's own shelf), so with nothing left to press
   * the scene is on a beat, bounded by the gain's own due.
   *
   * SAID BY THE SCENE, once, for every reader (#119, the bottle's game 268002). The director (#324) and the strand's
   * judge each knew the tail by a term of their own, the scene went on answering `none`, and the readers of its answer
   * itself (the leak detector's witness, through it the foreground watchdog) found the shell claiming the foreground for
   * a start that serves nothing: three passes, and every claim and animation hold of the screen was expired under it.
   */
  ownStory: boolean,
};

/** WHAT THE SCENE SERVES — the first truthful answer, in the order the screen would show it. PURE. */
export function startServesOf(s: StartServingSignals): StartServes {
  if (s.yielded) {
    return 'yielded';
  }
  if (s.mode === 'wizard') {
    return 'wizard';
  }
  if (s.nestedStep) {
    return 'step';
  }
  if (s.outcomePresenting) {
    return 'outcome';
  }
  if (s.stagePanel) {
    return 'stage';
  }
  if (s.risk) {
    return 'risk';
  }
  if (s.flowBeat || s.motion || s.stageTransit) {
    return 'beat';
  }
  if (s.focusables > 0) {
    return 'queue';
  }
  return s.ownStory ? 'beat' : 'none';
}

/** Does this answer name a surface the PLAYER can act on / watch (the leak detector's «served»)? */
export function startServesSomething(serves: StartServes | undefined): boolean {
  return serves !== undefined && serves !== 'none' && serves !== 'yielded';
}

/**
 * DOES THE START PRESENT SOMETHING — its claim of the foreground (the shell's lease), by the very answer its witness
 * reads (the leak detector's, and through it the foreground watchdog's). Claimed because the start STANDS, it was a
 * claim with nothing rendered whenever another seat was moving: the start serves nothing then, rightly, while the feed
 * shows its cards one at a time. The second card's wait was read as a stall: every claim was expired, the animation
 * holds too, and the cards that hold the flow were acknowledged (the Steam Machine, `console-start-held-placement`: 6
 * of 10 runs on clean main; `replayStartWaitLease`).
 *
 * With a live question the claim stays whatever the start serves: a start that serves nothing over a question is a
 * strand, and its witness has to see it. A scene not mounted yet has given no answer, and claims as before.
 *
 * `handedOver` — it has YIELDED, and another frame stands over it: that frame has the screen, and what is asked under it is asked behind it (the draft's
 * receipt read over an opening not yet over, the gate's else19 2027-01-02: three seconds of it, and the watchdog expired the start's claim). PURE.
 */
export function startPresents(serves: StartServes | undefined, asked: boolean, handedOver = false): boolean {
  if (serves === 'yielded' && handedOver) {
    return false;
  }
  return asked || serves === undefined || startServesSomething(serves);
}

/**
 * THE BLOCKS A START MAY NOT PAINT OVER. A server placement is the board's question — the start cannot host it, so its
 * own rising edge (`placementActive`) is what makes the scene step aside. When the placement is ADMITTED late, the
 * scene stood over it for the whole wait, serving nothing: and these blocks belong to the BOARD or to the table, not
 * to anything the start shows — a foreign tile owed to the board (it waits for a board the player can SEE: the start
 * covering it is the deadlock's other half), the board's scale story, the mandatory announcement (its plate stands
 * on the board). For them the start steps aside at once and the grid lights when the block falls. The start's OWN
 * scenes keep it standing — a hero landing on its shelf, a reveal embedded in it, a card arriving in the dock from its
 * rows, a discard, a blocking cinematic (`presentation` counts the start's own blocking holds too) — those blocks are
 * the start's beat; a wait on one of them that outlives its scene is the watchdog's (`startStranded`).
 */
export const START_YIELDS_FOR_PLACEMENT_BLOCKS: ReadonlySet<AdmissionBlock> = new Set<AdmissionBlock>([
  'remote-landing', 'board-story', 'announce-gate',
]);

/**
 * MUST THE START STEP ASIDE FOR A HELD SERVER PLACEMENT? The server asks the viewer a board placement, it is not live
 * yet, the start hosts no step of its own (a placement asked INSIDE a hosted step is that step's), and what holds it is
 * not one of the start's own scenes. PURE.
 */
export function startYieldsForHeldPlacement(s: {
  placementAsked: boolean,
  placementLive: boolean,
  nestedStep: boolean,
  block: AdmissionBlock | undefined,
}): boolean {
  return s.placementAsked && !s.placementLive && !s.nestedStep &&
    s.block !== undefined && START_YIELDS_FOR_PLACEMENT_BLOCKS.has(s.block);
}

/**
 * THE START WATCHDOG'S VERDICT (pure): a live question the start does not serve, while nothing else serves it either.
 * `promptLive` — the server asks the viewer something that is not optional; `servedElsewhere` — a surface other than
 * the start stands for it (the shell's task host, a section, the board's live placement, a hand pick, a park).
 */
export function startStranded(s: {serves: StartServes | undefined, promptLive: boolean, servedElsewhere: boolean}): boolean {
  return s.promptLive && !s.servedElsewhere && s.serves === 'none';
}

/**
 * WHAT A HOSTED STEP SERVES, as the watchdog reads it (pure). A step serves only the question a frame of it answers:
 * one left standing past its own prompt (a colony grid after its build, the server already asking the next thing)
 * serves NOTHING — a strand dressed as a step. EXCEPT while the step is IN TRANSIT: its own bounded entry or leave
 * (the hand lifting out of the dock, or gathering back into it after the pick that ended it) is a BEAT — the same law
 * the scene states for its own stages («a stage's own entry / leave — a bounded beat, never a strand by itself»).
 * A machine four times slower stretches that leave past the watchdog's confirm, and the watchdog named a leaving
 * step «the start serves nothing» six runs of eight (CI's CPU x4 pass, `hydro-terminal-surge`, 2026-11-17).
 *
 * AND EXCEPT THE PLAYER'S OWN LOOK (`consoleWorkspaceStack.hostCarriesPlayersLook`): a browse layer the player walked
 * into over the start — the colony rail, opened from the scene — is no step of the start's and was never opened for a
 * question; it answers none BY DESIGN, it is on screen, and B closes it. What the start waits for there is the
 * PLAYER (who is waited for decides the wait): it serves their look, and ends when they close it.
 */
export function hostedStepServes(s: {
  serves: StartServes | undefined,
  /** A frame of the stack answers the live question's kind — or the step is the start's own. */
  stepAnswers: boolean,
  /** The hosted step is on its own entry / leave episode right now. */
  inTransit: boolean,
  /** What stands on the start is the player's own look — browse layers they walked into, on screen. */
  playersLook?: boolean,
}): StartServes | undefined {
  if (s.serves !== 'step' || s.stepAnswers || s.playersLook === true) {
    return s.serves;
  }
  return s.inTransit ? 'beat' : 'none';
}

/**
 * THE STRAND's LEVEL DOOR (FREEZE ZERO, stage 2b — `levelDoor.ts`). The watchdog's cure — the scene's own doors
 * (`healStrand`), then the router's (`reopenStartStep`), then the yield — is right as a function of what stands: a
 * strand (`startStranded`) with nothing in flight. It was executed on two timers, 2.5 s each (the «start watchdog»,
 * retired with stage 2b → 7), so a player sat five seconds in front of an empty opening before the question reached
 * a surface. By level it is two openings of one door: the heal when the strand has stood quiet for the bar, the
 * yield when it STILL stands quiet for the bar again.
 *
 * WHY TWELVE FRAMES AND A QUARTER OF A SECOND — the STRAND-DOOR track's readings (CI, 2026-11-23: the 81 specs that
 * walk the opening — run 45085737951 in milliseconds, 45088611068 in frames): every long strand of a healthy table is
 * BUSY (1.25 s under the owed conclusion's beat, 0.79 s, 0.31 s behind the stage gate); a healthy strand stands
 * quiet for ONE painted frame at the most — the 184 – 207 ms ones were the scene's own mount, a single long frame,
 * and are a beat now (`ConsoleStartScene.sceneUp`). Twelve frames is twelve times the longest healthy quiet.
 */
export const START_STRAND_DOOR_QUIET_FRAMES = 12;
export const START_STRAND_DOOR_QUIET_MS = 250;
