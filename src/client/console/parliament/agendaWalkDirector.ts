/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE WALK OF THE AGENDA TRACK — ONE PHRASE for the track's three engines
 * (TR04 Minority Representation, docs/TURMOIL_REDUX_MINORITY_REPRESENTATION.md):
 * the sitting's winner step, the chairman quest's step and a card's «advance
 * N steps» are the same walk with a different N.
 *
 * The phrase, per step k of the record:
 *   LEAD    — the segment k−1 → k lights (`AGENDA_SEGMENT_MS`, ONE segment,
 *             never the whole distance);
 *   LEG     — the marker glides that one segment (the shared marker director's
 *             own phrase: charge on the FIRST leg only — after that the cube
 *             is «in hand»: lift → glide → arrive → lock → pulse);
 *   LANDING — the marker LOCKS on k: the hold moves to {from: k}, the node
 *             blooms, the band grows the step's chip;
 *   REWARD  — only what THIS step pays, and only now that the cube has
 *             touched (parliament law 11): a TR step flies its chip from the
 *             step's node to the rail and the counter ticks on contact; a card
 *             step lets its parked reveal go; an influence step pays nothing
 *             on the spot — the level is READ, the tier ticks it. The next
 *             lead waits for the reward to LAND (a hold, never a timer);
 *   GAP     — `AGENDA_BEAT_GAP_MS` before the next lead;
 * and after the LAST leg: RELEASE (the proxy crossfades onto the real cube)
 * → `onLanded`. For N = 1 this is byte-for-byte the sitting's ПОВЕСТКА beat
 * (lead 150 ms + the shared glide ≈ 1.07 s, then the bonus off the reached
 * step) — the window `console-parliament-sitting-v4.spec.ts` asserts.
 *
 * The DOM is the tier's (`ConsoleParliamentAgenda.playAgendaWalk` measures
 * the rows, owns the proxy, hides the cubes, moves the hold); this file owns
 * the ORDER and the WAITS. Pauses ride the motion clock, never a wall clock;
 * `skip()` is idempotent and ends every wait of the phrase — the tier's own
 * teardown takes the poses to their final state.
 *
 * THE WALK IS A RUN (FREEZE ZERO, stage 3 — every wait bounded and OWNED): `scene:agenda-walk-phrase#n`, opened in
 * the session that stands, and the phrase is a sequence of WAITS OF THAT RUN — the lead and the gap (`AgendaWalkPause`:
 * a declared beat of the motion clock, or the sitting's hurried clock), the leg's glide to its lock and the release
 * (`motion` waits), the step's reward (its report). Whatever ends the run — the walk's landing, its `skip()`, the
 * session leaving under it — ends the wait that stands, and the phrase asks after every one whether the walk still
 * stands. A step's reward that WAITS (a card step's take — `deliverAgendaCardStep`) is a wait of that run too, handed
 * to the reward as `walk`. (The phrase was a function that re-armed itself from the callbacks of its beats: a hurried
 * beat the scene's teardown dropped unfired — `killParliamentFlights` — stalled the walk until its glide hold's
 * ceiling skipped it. The sitting's pause hears that teardown now.)
 */
import {reactive, watch} from 'vue';
import {createFlowSignal, FlowScope, signalled, until} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {motionSpan} from '@/client/console/session/sessionWaits';
import {Color} from '@/common/Color';
import {AgendaAdvanceStep} from '@/common/parliament/ParliamentTypes';
import {markerTimings, reducedMarkerTimings} from '@/client/console/hydroMarker/hydroMarkerModel';
import {consoleMotionMs, consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {pendingRevealEvents} from '@/client/components/drawnCards/drawnCardsState';
import {agendaTrackOnScreen, armBoardCardBonus, boardCardBonusState, isAgendaReveal} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {onIntakeTouchdown} from '@/client/console/handDock/handDeliveryState';
import {agendaCardOwed, markAgendaBonusLanded, markAgendaCardLifted, takeAgendaBonus} from './parliamentRewardBeat';
import {flightNotBegun, runToldTransfers} from '@/client/console/resourceTransfer/toldTransfers';
import {declareStory} from '@/client/console/story/storyBook';

/** What of this module is promised as a flight of tokens (FREEZE ZERO, stage 8): not flown, it is said — by whose it was. */
const AGENDA_WALK_STEP_STORY = declareStory('token:agenda-walk-step', {
  says: 'a step of the Agenda pays: its token leaves the reached step for the rail',
  witness: 'touchdown',
  measured: true,
});

/**
 * THE WALK'S MOTION STATE its holders read (the tier's glide hold, the
 * section's walk hold): a CARD step whose reward is in the PLAYER's hands —
 * the cover has been lifted off the node, the card flies to the viewer, the
 * viewer waits for «Взять», the card flies to the dock — is not animation the
 * walk owns, so the walk's animation holds STAND DOWN for it (a wall clock
 * over a player's reading is a wedge net over nothing) and stand up again
 * for the legs that follow. `awaitingCard` names the step while that take is
 * owed; `undefined` otherwise.
 */
export const agendaWalkMotion = reactive({
  awaitingCard: undefined as number | undefined,
});

/** The segment lead — ONE segment lights before the marker leaves (the sitting's own constant, v4). */
export const AGENDA_SEGMENT_MS = 150;
/** The pause between a step's landed reward and the next lead. */
export const AGENDA_BEAT_GAP_MS = 250;
/** The read after the last landing — the `CARD_EFFECT_READ_MS` class: the result is looked at before the surface leaves. */
export const AGENDA_WALK_READ_MS = 520;
/** The walk's animation hold: the one-step budget, plus one per further step. */
export const AGENDA_WALK_HOLD_BASE_MS = 5000;
export const AGENDA_WALK_HOLD_STEP_MS = 3000;

export type AgendaWalkRecordLike = {
  player: Color;
  from: number;
  to: number;
  steps: ReadonlyArray<AgendaAdvanceStep>;
};

/** ONE leg of the walk: the segment the marker crosses, and what the step it reaches is. */
export type AgendaWalkLeg = {
  index: number;
  from: number;
  to: number;
  /** The marker CHARGES before it leaves (the first leg only — after that the cube is already in hand). */
  charge: boolean;
  last: boolean;
  step: AgendaAdvanceStep;
};

/** THE PLAN (pure): the legs of a record, in order — one per recorded step. */
export function agendaWalkPlan(record: AgendaWalkRecordLike): Array<AgendaWalkLeg> {
  const steps = record.steps.length > 0 ? record.steps : (record.to > record.from ? [{to: record.to}] : []);
  return steps.map((step, index) => ({
    index,
    from: index === 0 ? record.from : steps[index - 1].to,
    to: step.to,
    charge: index === 0,
    last: index === steps.length - 1,
    step,
  }));
}

/** The walk's hold ceiling: the one-step budget, plus one per further step. */
export function agendaWalkHoldMs(record: AgendaWalkRecordLike): number {
  const legs = Math.max(1, agendaWalkPlan(record).length);
  return AGENDA_WALK_HOLD_BASE_MS + AGENDA_WALK_HOLD_STEP_MS * (legs - 1);
}

/**
 * THE BUDGET (pure, base ms): what the phrase costs before any reward — the
 * lead, the marker director's own leg (charge on the first leg only), the
 * gaps between legs. What the storyboards and the specs reason about.
 */
export function agendaWalkBudgetMs(record: AgendaWalkRecordLike, reduced = false): number {
  const t = reduced ? reducedMarkerTimings() : markerTimings();
  const legs = agendaWalkPlan(record);
  let total = 0;
  for (const leg of legs) {
    total += AGENDA_SEGMENT_MS + (leg.charge ? t.chargeMs : 0) + t.liftMs + t.glideMs + t.arriveMinMs + t.lockMs;
    if (!leg.last) {
      total += AGENDA_BEAT_GAP_MS;
    }
  }
  return total + (legs.length > 0 ? t.pulseMs : 0);
}

/**
 * The reward of an INTERMEDIATE step — `done` once it has LANDED (a chip on the rail, a cover released; at once for
 * influence). `walk` is the walk's RUN: what the reward waits for is a wait of it (`deliverAgendaStepReward`'s `walk`),
 * so the walk's end — its skip, the session leaving under it — ends that wait too.
 */
export type AgendaWalkRewardStep = (leg: AgendaWalkLeg, done: () => void, walk: FlowScope) => void;

/** What the tier gives the phrase — the DOM half, one callback per physical act. */
export type AgendaWalkStage = {
  /** The segment the marker is about to cross lights. */
  onLead: (leg: AgendaWalkLeg) => void;
  /** Glide ONE leg; `onLocked` fires when the marker has LOCKED on `leg.to` (the node may bloom, the hold has moved). */
  glide: (leg: AgendaWalkLeg, onLocked: () => void) => void;
  /** After the LAST leg's lock: the proxy crossfades onto the real cube; `onGone` when it has. */
  release: (onGone: () => void) => void;
  /** The reward of an INTERMEDIATE step (`AgendaWalkRewardStep`). */
  rewardStep: AgendaWalkRewardStep;
  /** Every landed step, in order (the band grows). */
  onStep?: (leg: AgendaWalkLeg) => void;
  /** The marker has settled on the last step and the proxy is gone. The LAST step's reward is the caller's. */
  onLanded: () => void;
  /**
   * The clock of the phrase's own pauses (the lead, the gaps between legs) —
   * the motion clock by default; the sitting hands the one «дожать» fires at
   * once (`hurriedParliamentWait`), so a press mid-lead moves the marker NOW,
   * as the sitting's every other wait does.
   */
  pause?: AgendaWalkPause;
};

/**
 * A PAUSE OF THE WALK (the lead before a leg, the gap after a landed reward) as a WAIT of the walk's run (`walk`):
 * `true` — it passed; `false` — the walk ended under it. A declared beat of the motion clock by default; the sitting's
 * is its hurried clock (`hurriedParliamentWait` — «дожать» cuts it, the scene's teardown is heard as it).
 */
export type AgendaWalkPause = (walk: FlowScope, delayMs: number, what: string) => Promise<boolean>;

/** The walk's own pause: a declared beat of its run on the motion clock (the base ms through the console's scale). */
async function motionClockPause(walk: FlowScope, delayMs: number): Promise<boolean> {
  await motionSpan(consoleMotionMs(delayMs), walk);
  return walk.ended === undefined;
}

/**
 * How long ONE physical act of the walk (a leg's glide to its lock, the proxy's release) may stand before the kernel
 * ends it. The tier's glide hold (`agendaWalkHoldMs`) skips a walk that stands long before that: this is the bound of
 * a walk nothing else ended — said by the kernel (`[flow] bound …`), and the walk is over.
 */
const AGENDA_WALK_ACT_NET_MS = 60_000;

/** What a CALLER of the tier's walk hands it (`ConsoleParliamentAgenda.playAgendaWalk`) — the landing, and its clock if it owns one. */
export type AgendaWalkHooks = {
  onLanded: () => void;
  pause?: AgendaWalkPause;
  /**
   * The reward of an INTERMEDIATE step, when the caller owns it (the sitting's КАРЬЕРА beat: a seat other than the
   * viewer's pays nothing onto the viewer's rail, so its steps land with no chip). Default: the ledger's own
   * delivery off the step's node (`deliverAgendaStepReward`, handed the walk's run).
   */
  rewardStep?: AgendaWalkRewardStep;
};

export type AgendaWalkHandle = {
  /** End the walk (idempotent): every wait of its phrase ends — the tier takes the poses to their end. */
  skip: () => void;
  /**
   * SET THE MARKER DOWN on the last step, whatever leg the phrase is in (idempotent): the walk ends, and every step it
   * crossed without reaching gives its reward NOW, in the walk's order — the caller's landing hook gives the last
   * one's alone. A walk with nowhere to glide used to land in silence: the rating of step ⑥ stood held while the card
   * of ⑦ was shown and taken, until the whole play left the screen (#421).
   */
  land: () => void;
  /** The walk has NOT finished (its last leg is not released yet). */
  active: () => boolean;
};

/**
 * RUN the phrase over `stage`. Every wait is a WAIT OF THE WALK's RUN — a pause (`stage.pause`, the motion clock by
 * default), a real callback of the stage (the leg's lock, the release, the reward's landing); nothing here reads the
 * DOM. The lead of the first leg starts in this very call.
 */
export function runAgendaWalk(record: AgendaWalkRecordLike, stage: AgendaWalkStage): AgendaWalkHandle {
  const legs = agendaWalkPlan(record);
  const pause = stage.pause ?? motionClockPause;
  // THE WALK's RUN: done at its landing, cancelled by its skip — and a walk whose run ended under it (the session left)
  // is over: the wait that stands ends with it, the phrase paces no dead screen.
  const run = consoleSessionScope().open('scene', 'agenda-walk-phrase');
  run.detail = `${record.player} ${record.from}→${record.to}`;
  /** The legs whose reward has been asked of the stage — the rest of them are owed by whoever ends the walk early. */
  let given = 0;
  /** A wait came AND the walk still stands (a run ended in the very stretch that met it plays nothing more). */
  const stands = (came: boolean): boolean => came && run.ended === undefined;
  const finish = (): void => {
    if (run.ended !== undefined) {
      return;
    }
    run.end();
    stage.onLanded();
  };
  /** The phrase, leg by leg: `true` — the last leg has been released (the walk lands); `false` — it ended under it. */
  const play = async (): Promise<boolean> => {
    for (const leg of legs) {
      stage.onLead(leg);
      if (!stands(await pause(run, AGENDA_SEGMENT_MS, `the lead of the segment ${leg.from}→${leg.to}`))) {
        return false;
      }
      // THE LEG: the marker glides ONE segment and LOCKS on its step — a motion of the stage, armed before it starts.
      const locked = createFlowSignal();
      const lock = run.wait(signalled(`the marker glides ${leg.from}→${leg.to} and locks`, locked, 'motion'), {bound: {ms: AGENDA_WALK_ACT_NET_MS}});
      stage.glide(leg, () => locked.emit());
      if (!stands((await lock).status === 'met')) {
        return false;
      }
      stage.onStep?.(leg);
      if (leg.last) {
        // THE RELEASE: the proxy crossfades onto the real cube — the walk has landed once it is gone.
        const gone = createFlowSignal();
        const released = run.wait(signalled('the proxy crossfades onto the real cube', gone, 'motion'), {bound: {ms: AGENDA_WALK_ACT_NET_MS}});
        stage.release(() => gone.emit());
        return stands((await released).status === 'met');
      }
      // The next segment waits for THIS step's reward to land — the cause before the effect, a hold, never a clock. Its
      // motions are its own rows (a chip's flight); a card step's take is the PLAYER's (`deliverAgendaCardStep`, a wait
      // of this run too): the walk waits for the report as long as it stands, and its end ends this wait.
      const rewarded = createFlowSignal();
      const reward = run.wait(signalled(`the reward of step ${leg.to} has landed`, rewarded), {bound: 'player', accepts: run});
      given = leg.index + 1;
      stage.rewardStep(leg, () => rewarded.emit(), run);
      if (!stands((await reward).status === 'met')) {
        return false;
      }
      if (!stands(await pause(run, AGENDA_BEAT_GAP_MS, `the gap after step ${leg.to}`))) {
        return false;
      }
    }
    return true;
  };
  if (legs.length === 0) {
    finish();
  } else {
    void play().then((landed) => {
      if (landed) {
        finish();
      } else if (run.ended === undefined) {
        // (An act's bound ended it — the kernel said which: the walk is over, its owner's hold recovers the poses.)
        run.end({how: 'expired', bound: 'an act of the walk outlived its bound'});
      }
    }, (error: unknown) => {
      if (run.ended === undefined) {
        console.warn(`[parliament] agenda walk ${run.detail}: the phrase threw — ended`, error);
        run.end({how: 'failed', error});
      }
    });
  }
  return {
    skip: () => {
      // (The tier tears its director down on every ending, the landing among them — `finishAgendaGlide`: said as that.)
      if (run.ended === undefined) {
        run.end({how: 'cancelled', reason: 'the walk\'s director was torn down (skip)'});
      }
    },
    land: () => {
      if (run.ended !== undefined) {
        return;
      }
      run.end({how: 'cancelled', reason: 'the marker was set down on the walk\'s last step'});
      // (On a run that is over: a card step is let go to the standard draw, a chip flies off its node — or ticks.)
      for (const leg of legs.filter((crossed) => !crossed.last && crossed.index >= given)) {
        stage.rewardStep(leg, () => {}, run);
      }
    },
    active: () => run.ended === undefined,
  };
}

/**
 * THE DEFAULT REWARD OF A STEP — what the ledger owes for it, delivered from
 * the step's own node on `root`: a TR step's chip leaves the step's printed
 * rating glyph for the rail (the counter ticks on contact —
 * `markAgendaBonusLanded(step)` releases exactly that step's hold); a CARD
 * step arms the cover scene off THIS node now that the marker has LOCKED on
 * it, and `done` fires when the card has LANDED in the dock
 * (`deliverAgendaCardStep`); nothing owed → nothing flies. An unmeasurable
 * step releases the hold at once (honestly late, never lost). `generation`
 * undefined accepts any owed entry of the step (the tier's own watcher path).
 * `walk` — the run of the walk whose step this is (an intermediate step's, from
 * `AgendaWalkRewardStep`): a card step's wait is ITS wait, and ends with it. A
 * step delivered after the walk has landed (its last) names none: its wait is
 * the session's.
 */
export function deliverAgendaStepReward(root: HTMLElement, generation: number | undefined, step: number, done: () => void, walk?: FlowScope): void {
  const bonus = takeAgendaBonus(generation, step);
  if (bonus === undefined) {
    done();
    return;
  }
  if (bonus.kind === 'card') {
    deliverAgendaCardStep(step, done, walk);
    return;
  }
  if (bonus.spec === undefined) {
    markAgendaBonusLanded(step);
    done();
    return;
  }
  const node = root.querySelector<HTMLElement>(`.con-parl__step[data-step="${step}"] .con-parl__step-res`) ??
    root.querySelector<HTMLElement>(`.con-parl__step[data-step="${step}"]`);
  const r = node?.getBoundingClientRect();
  if (r === undefined || r.width < 2) {
    // ITS OWN hold alone: the steps after it have rewards of their own to show.
    flightNotBegun(AGENDA_WALK_STEP_STORY, 'not-measured', `step ${step}: the track shows no such step to be born on`);
    markAgendaBonusLanded(step);
    done();
    return;
  }
  void runToldTransfers(AGENDA_WALK_STEP_STORY, `step ${step}`, {
    specs: [bonus.spec],
    source: {point: {x: r.left + r.width / 2, y: r.top + r.height / 2}},
    arrival: 'auto',
    onArrive: () => markAgendaBonusLanded(step),
  }).then(done, done);
}

/**
 * THE CARD STEP'S REWARD (TR37 — the card step in the MIDDLE of a walk, and
 * the same path for a card step LAST): the marker has LOCKED on `step`, so
 * the cover scene is ARMED off that very node NOW — «the marker sat on k» is
 * the scene's signal, never «the track has settled» (TR04's «honestly late»).
 * The scene lifts the cover, flies it to the viewer, the viewer waits for
 * «Взять», the card flies into the dock — and `done` fires on that TOUCHDOWN
 * (the next leg waits for the reward to LAND, as a TR step's waits for its
 * chip to touch the rail; the owner's decision 4). Every wait is a real
 * signal: the dock's touchdown of one of THIS batch's cards, the ledger's
 * entry leaving the queue (the touchdown, a flush, the registry's ceiling),
 * the scene's own end. Nothing to lift (an empty deck dealt no card), no
 * track on screen, reduced motion, another scene owning the layer, or a walk
 * already over → released at once, honestly — the standard draw presents what
 * there is.
 *
 * THE STEP IS A WAIT OF THE WALK's RUN (FREEZE ZERO, stage 3 — every wait
 * bounded and OWNED): `task:agenda-card-step#n` in `walk` (the session's for a
 * step delivered after the walk), and everything it arms — the touchdown's
 * listener, the scene's watcher, the «awaiting the card» mark the walk's holds
 * stand down for — goes with it. It ends on the card's landing (`done`) or with
 * the walk (its skip, a session that left under it): then the step's entry is
 * let go — the walk that owed it plays no more, and whoever holds the batch
 * presents it, honestly late, never lost. (Its watchers once outlived the walk:
 * `awaitingCard` stood after a skip with the walk's glide hold stood down.)
 * While the card stands before the PLAYER the wait has no clock (`bound:
 * 'player'` — they read it as long as they like, while the walk stands to take
 * it); the motions around the take are bounded by the ledger's own ceiling.
 */
function deliverAgendaCardStep(step: number, done: () => void, walk: FlowScope | undefined): void {
  // THIS step's batch: a walk with two card steps deals two batches, each named by its step (a legacy batch with no
  // step is any step's).
  const batch = pendingRevealEvents().find((e) => isAgendaReveal(e.source) && e.cards.length > 0 &&
    (e.source?.type !== 'agenda' || e.source.step === undefined || e.source.step === step));
  if (batch === undefined || !agendaTrackOnScreen() || consoleReducedMotionActive() || boardCardBonusState.active || walk?.ended !== undefined) {
    markAgendaBonusLanded(step);
    done();
    return;
  }
  const names = batch.cards.map((c) => c.name);
  const scope = (walk ?? consoleSessionScope()).open('task', 'agenda-card-step');
  scope.detail = `step ${step}`;
  armBoardCardBonus({kind: 'agenda-step', step, landed: true});
  agendaWalkMotion.awaitingCard = step;
  // The take's mark falls with the step, whichever way it ends (unless a later step has raised its own).
  scope.defer(() => {
    if (agendaWalkMotion.awaitingCard === step) {
      agendaWalkMotion.awaitingCard = undefined;
    }
  });
  // THE TOUCHDOWN: one of the batch's cards landed in the dock — the step's reward has LANDED.
  const offTouchdown = onIntakeTouchdown((name) => {
    if (names.includes(name)) {
      markAgendaBonusLanded(step);
    }
  });
  scope.defer(offTouchdown);
  // The scene ended before its cover lifted (no measurable node, its own safety): the park may not outlive the
  // scene — lifted or not, the batch is free for the standard draw to present, and the walk still waits for the
  // card to land.
  const stopScene = watch(() => boardCardBonusState.active, (active) => {
    if (!active) {
      markAgendaCardLifted(step);
    }
  }, {flush: 'sync'});
  scope.defer(stopScene);
  // The entry leaves the queue — by the touchdown above, by a flush (the section unmounts, the motion is cut), or
  // by the registry's ceiling: the walk goes on either way, never earlier. Told in the very call that settles it
  // (`onSettle`), as the watcher it replaces did: the step reports in the touchdown's own stretch (the walk's own wait for
  // that report then arms the gap in its continuation).
  void scope.wait(until('the card of the walk\'s step has landed in the dock', () => !agendaCardOwed(step)), {
    bound: 'player',
    accepts: walk ?? scope,
    onSettle: (result) => {
      const landed = result.status === 'met';
      if (!landed) {
        // The walk is over under its step (skipped, or its session left): the step's entry is let go.
        markAgendaBonusLanded(step);
      }
      scope.end();
      if (landed) {
        done();
      }
    },
  });
}
