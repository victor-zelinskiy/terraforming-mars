/*
 * @console-shared LIVE — console native stands on this file.
 *
 * «ДЕЛЕГАТЫ» — THE PHRASE of a card's rally of neutral delegates (Turmoil
 * Redux TR31 Nationalist Movement): FOUR BEATS on ONE pose, in the card's
 * printed order, each cube from its real source to its real place, nothing
 * ticking before its cause:
 *
 *   VOTES   — one cube per neutral vote of the record, from the common supply
 *             on the bench (`[data-parl-neutral-cube]`) to its own place on
 *             the card's ribbon (`[data-seq]`); the pool's count drops on the
 *             LIFT-OFF, the cube shows and the tally ticks on the TOUCHDOWN —
 *             and the WINNING marker moves on the touchdown of the cube that
 *             moved it (decision 6). One after another (`RALLY_CUBE_GAP_MS`
 *             after each landing);
 *   SUPPORT — one cube per area that takes one, from the supply to the next
 *             free place of the party's plaque (`flySupport`'s addresses); an
 *             area that takes NONE is READ on its plaque for a beat (the named
 *             zero in the quiet register) and no cube flies;
 *   COUNT   — the RECOUNT: every neutral cube in use is MARKED in the table's
 *             order (the ribbons by slot, then the six plaques' places — the
 *             record's `counted`, never the live table), the kicker's number
 *             growing by one per mark; one mark per beat of the motion clock,
 *             fourteen marks inside ≈ 1.7 s;
 *   COIN    — ONE «+N M€» born at the kicker's counter, flying to the rail's
 *             M€ row (`flyRailReward` — the row held since the answer, ticking
 *             on the touchdown with its delta chip);
 * then the READ (`RALLY_READ_MS`) and `onDone`. A rally whose card pays no recount
 * (`recount: false` — the Prelude campaigns, TRP2…: one party's area filled) has
 * no COUNT and no COIN: the READ follows the last area.
 *
 * THE PHRASE IS ONE RUN (FREEZE ZERO, stage 3 — every wait bounded and owned): `scene:neutral-rally-phrase#n`, opened
 * inside the rally's own run (`neutralRallyRun` — derived from the record). EVERY wait of it is a row of that run:
 *  · a pause between two acts is a declared beat on the motion clock (`motionSpan` of the run's scope) — never a wall
 *    clock, and over at once when the run ends;
 *  · a cube in the air is `scope.wait(signalled(…), {bound})`, armed BEFORE the flight is asked for and met by the
 *    flight's ending: its touchdown (a drop settles it too), and the silent teardown of every Parliament flight
 *    (`killParliamentFlights` — heard through `parliamentFlightsTornDown`; it forgets the flight's own waiter). A cube
 *    whose flight ended without a touchdown still leaves the supply and stands at its place: the record is the truth;
 *  · the coin is `scope.wait(settled(…), {bound})` over its flight's promise.
 * The run ends by its own read (`onDone` comes after it), by `skip()` (the section's hold expiring, its unmount, a
 * cut), by a newer phrase, by the rally's record being reset, and with its session — and whatever ends it ends every
 * wait of it in the same stroke: nothing of a phrase acts after its end, and nothing of it is left standing.
 *
 * The DOM half is handed in (`NeutralRallyStage`): the section measures the
 * places and flies the cubes; this file owns the ORDER and the WAITS, so the
 * unit tests drive the phrase with a stage of callbacks.
 */
import {ParliamentRallyModel, ParliamentRallySupportModel, ParliamentRallyVoteModel} from '@/common/models/ParliamentModel';
import {ReduxParty, ResolutionInstanceId} from '@/common/parliament/ParliamentTypes';
import {consoleMotionMs, consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {TransferPoint} from '@/client/console/resourceTransfer/resourceTransferModel';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {createFlowSignal, FlowScope, settled, signalled} from '@/client/console/kernel/flowScope';
import {createFlowRun} from '@/client/console/session/flowRun';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {motionSpan} from '@/client/console/session/sessionWaits';
import {Rect} from './consoleParliamentVoteMotion';
import {CUBE_FLIGHT_MS, parliamentFlightsTornDown} from './parliamentFlights';
import {SUPPORT_CUBE_STAGGER_MS} from './consoleParliamentModel';
import {neutralRallyRun, rallyPlaceKey, rallyVoteKey} from './neutralRally';

/** The breath between a cube's touchdown and the next cube's launch. */
export const RALLY_CUBE_GAP_MS = 140;
/** The breath between the last area and the first mark of the recount. */
export const RALLY_COUNT_LEAD_MS = 260;
/** One mark of the recount — fourteen inside ≈ 1.7 s (decision 5). */
export const RALLY_COUNT_TICK_MS = 120;
/** The read after the coin's touchdown — the `CARD_EFFECT_READ_MS` class. */
export const RALLY_READ_MS = 520;
/** The rally's animation hold: a base, plus one per cube flown and per mark counted. */
export const RALLY_HOLD_BASE_MS = 6000;
export const RALLY_HOLD_ITEM_MS = 700;
/**
 * How long past a cube's own flight its wait may stand before its bound ends it (`motionCeilingMs(CUBE_FLIGHT_MS)` +
 * this): the flight's ending is the wait's honest end — a touchdown, a drop, the scene's teardown. Past this nothing
 * answered (a flight whose landing was lost): the cube stands at its place, the phrase goes on, and the kernel says it.
 */
export const RALLY_CUBE_BOUND_SLACK_MS = 4000;
/**
 * The coin's last bound — the rally hold's own base (`motionCeilingMs` of it): the transfer framework ends its flights
 * by its own safeties long before. Past it the rail answered nothing: the read follows, and the kernel says it.
 */
export const RALLY_COIN_BOUND_MS = RALLY_HOLD_BASE_MS;

/** ONE item of the recount, in the order it is marked. */
export type RallyCountItem =
  | {kind: 'vote', key: string, instance: ResolutionInstanceId, seq: number}
  | {kind: 'place', key: string, party: ReduxParty, place: number};

/**
 * THE RECOUNT'S ORDER (pure): the record's `counted` flattened — every neutral vote by slot in the table's order, then
 * every area's places. Empty for a rally that pays no recount (`recount: false`): nothing is marked.
 */
export function rallyCountOrder(record: Pick<ParliamentRallyModel, 'counted'> & {recount?: boolean}): Array<RallyCountItem> {
  const out: Array<RallyCountItem> = [];
  if (record.recount === false) {
    return out;
  }
  for (const slot of record.counted.votes) {
    for (const seq of slot.seqs) {
      out.push({kind: 'vote', key: rallyVoteKey(slot.instance, seq), instance: slot.instance, seq});
    }
  }
  for (const area of record.counted.support) {
    for (let place = 1; place <= area.count; place++) {
      out.push({kind: 'place', key: rallyPlaceKey(area.party, place), party: area.party, place});
    }
  }
  return out;
}

/** The rally's hold ceiling: the base, plus one per cube and per mark. */
export function neutralRallyHoldMs(record: Pick<ParliamentRallyModel, 'votes' | 'support' | 'counted'> & {recount?: boolean}): number {
  const cubes = record.votes.length + record.support.reduce((n, s) => n + s.gained, 0);
  return RALLY_HOLD_BASE_MS + RALLY_HOLD_ITEM_MS * (cubes + rallyCountOrder(record).length);
}

/**
 * THE BUDGET (pure, base ms): what the phrase costs before the coin — the
 * cube flights (`cubeMs` each, the caller's constant), the gaps, the areas'
 * reads, the recount's ticks. What the storyboards and the specs reason about.
 */
export function neutralRallyBudgetMs(record: Pick<ParliamentRallyModel, 'votes' | 'support' | 'counted'> & {recount?: boolean}, cubeMs: number): number {
  let total = record.votes.length * (cubeMs + RALLY_CUBE_GAP_MS);
  for (const entry of record.support) {
    total += entry.gained > 0 ? entry.gained * (cubeMs + RALLY_CUBE_GAP_MS) : SUPPORT_CUBE_STAGGER_MS;
  }
  if (record.recount !== false) {
    total += RALLY_COUNT_LEAD_MS + rallyCountOrder(record).length * RALLY_COUNT_TICK_MS;
  }
  return total;
}

/** What the section gives the phrase — the DOM half, one callback per physical act. Every measure is made at the launch. */
export type NeutralRallyStage = {
  /** The common supply's place on the bench (the source of every cube). */
  pool: () => Rect | undefined;
  /** The ribbon place of a neutral vote (`[data-instance] [data-seq]`). */
  votePlace: (vote: ParliamentRallyVoteModel) => Rect | undefined;
  /** The `place`-th socket of `party`'s plaque. */
  supportPlace: (party: ReduxParty, place: number) => Rect | undefined;
  /**
   * FLY one neutral cube; `onLanded` on the touchdown (and on any other ending that settles the flight's waiter — a
   * drop), `onLifted` when the proxy stands over the source. Returns the flight's id (undefined = settled on the spot).
   */
  fly: (from: Rect | undefined, to: Rect | undefined, onLanded: () => void, onLifted: () => void) => string | undefined;
  /** The kicker's counter — where the coin is born. */
  coinOrigin: () => TransferPoint | undefined;
  /** FLY the coin from `origin` to the rail; resolves when the row has ticked. */
  coin: (origin: TransferPoint | undefined) => Promise<unknown>;
  onBeat: (beat: 'votes' | 'support' | 'count' | 'coin' | 'read') => void;
  onLifted: () => void;
  onVoteLanded: (vote: ParliamentRallyVoteModel) => void;
  onSupportLanded: (entry: ParliamentRallySupportModel) => void;
  onSupportRead: (entry: ParliamentRallySupportModel) => void;
  onCounted: (item: RallyCountItem) => void;
  /** A flight could not be measured — named, never silent. */
  onDegraded: (why: string) => void;
  /** The read is over. */
  onDone: () => void;
};

export type NeutralRallyHandle = {
  /** End THIS phrase's run (idempotent): every wait of it ends with it; the flights already in the air are the caller's. */
  skip: () => void;
  active: () => boolean;
  /** The flights launched so far (the caller drops them on an abort). */
  flights: ReadonlyArray<string>;
};

/**
 * THE PHRASE'S RUN — one at a time: a phrase begun over a standing one ends it first (two phrases never share a beat).
 * Its owner is the rally's run (`neutralRallyRun` — the record's own life), the session's when no record stands (a
 * phrase played by hand). Nothing of the phrase outlives its scope, so its end has nothing to bring to rest: the
 * record's holds are the record's (its reset), the section's hold the section's.
 */
const phraseRun = createFlowRun('neutral-rally-phrase', {owner: () => neutralRallyRun.scope ?? consoleSessionScope()});

/** How a cube's flight ended, as its wait hears it. */
type CubeEnding = 'landed' | 'torn down';

/**
 * THE PHRASE: votes → support → the recount → the coin → the read. Each wait is
 * a wait of the phrase's run — a cube's ending, the coin's promise, a beat on
 * the motion clock; nothing here is a timer.
 */
export function runNeutralRally(record: ParliamentRallyModel, stage: NeutralRallyStage): NeutralRallyHandle {
  const scope = phraseRun.begin(`#${record.seq}`);
  const flights: Array<string> = [];
  /** End this phrase's own run — never a newer one's. */
  const endOwn = (cut: boolean): void => {
    if (phraseRun.scope === scope) {
      phraseRun.end(cut ? {how: 'cancelled', reason: 'the rally was cut'} : {how: 'done'});
    }
  };
  void playNeutralRallyPhrase(record, stage, scope, flights).then((ended) => {
    // THE RUN ENDS BEFORE THE STAGE HEARS IT: a host that reads `active()` from `onDone` reads it over.
    if (ended && scope.ended === undefined) {
      endOwn(false);
      stage.onDone();
    }
  }, (error: unknown) => {
    // A phrase that threw is over, said once — the host ends the flow rather than wait out its hold's ceiling.
    if (scope.ended === undefined) {
      console.warn(`[parliament] rally #${record.seq}: the phrase threw — ended`, error);
      if (phraseRun.scope === scope) {
        phraseRun.end({how: 'failed', error});
      }
      stage.onDone();
    }
  });
  return {
    skip: () => endOwn(true),
    active: () => scope.ended === undefined,
    flights,
  };
}

/**
 * The phrase's body on its run's `scope`. Resolves `true` when the phrase reached its end (the read, or a coin that
 * failed — the host ends the flow), `false` when the run ended under it (nothing more is played).
 */
async function playNeutralRallyPhrase(record: ParliamentRallyModel, stage: NeutralRallyStage, scope: FlowScope<'scene'>, flights: Array<string>): Promise<boolean> {
  const reduced = consoleReducedMotionActive();
  const live = (): boolean => scope.ended === undefined;
  /**
   * ONE cube, from the supply to its place — a wait of the run, armed BEFORE the flight is asked for (a flight settled
   * on the spot — nothing measurable, reduced motion — meets it at once). `false`: the run ended under it.
   */
  const flyCube = async (from: Rect | undefined, to: Rect | undefined, what: string): Promise<boolean> => {
    if (!reduced && (from === undefined || to === undefined)) {
      stage.onDegraded(from === undefined ? `${what}: the neutral supply has no measurable place` : `${what}: no measurable place`);
    }
    let lifted = false;
    const lift = (): void => {
      if (!lifted && live()) {
        lifted = true;
        stage.onLifted();
      }
    };
    const ending = createFlowSignal<CubeEnding>();
    // The scene's teardown forgets the flight's own waiter: the wait hears the teardown itself (taken off on its settle).
    const unhear = parliamentFlightsTornDown.once(() => ending.emit('torn down'));
    const landing = scope.wait(signalled(`a neutral cube lands — ${what}`, ending, 'motion'), {
      bound: {ms: motionCeilingMs(CUBE_FLIGHT_MS) + RALLY_CUBE_BOUND_SLACK_MS},
      onSettle: () => unhear(),
    });
    const id = stage.fly(from, to, () => ending.emit('landed'), lift);
    if (id !== undefined) {
      flights.push(id);
    }
    await landing;
    if (!live()) {
      return false;
    }
    // A flight that ended with no touchdown (torn down with the scene's flights, or never heard of within its bound)
    // still took its cube off the supply: the record is the truth, the flight only its story.
    lift();
    return true;
  };

  // ── beat 1: the votes, in the record's order — a breath after each touchdown ──
  stage.onBeat('votes');
  for (const vote of record.votes) {
    if (!await flyCube(stage.pool(), stage.votePlace(vote), `vote ${vote.resolution}`)) {
      return false;
    }
    stage.onVoteLanded(vote);
    await motionSpan(consoleMotionMs(RALLY_CUBE_GAP_MS), scope);
    if (!live()) {
      return false;
    }
  }
  if (record.votes.length === 0) {
    await motionSpan(consoleMotionMs(0), scope);
    if (!live()) {
      return false;
    }
  }

  // ── beat 2: the areas, in the record's order — an area that takes none is READ for a beat ──
  stage.onBeat('support');
  for (const entry of record.support) {
    if (entry.gained <= 0) {
      stage.onSupportRead(entry);
      await motionSpan(consoleMotionMs(SUPPORT_CUBE_STAGGER_MS), scope);
    } else {
      for (let n = 0; n < entry.gained; n++) {
        if (!await flyCube(stage.pool(), stage.supportPlace(entry.party, entry.current + n + 1), `support ${entry.party}`)) {
          return false;
        }
        stage.onSupportLanded(entry);
      }
      await motionSpan(consoleMotionMs(RALLY_CUBE_GAP_MS), scope);
    }
    if (!live()) {
      return false;
    }
  }

  if (record.recount !== false) {
    await motionSpan(consoleMotionMs(RALLY_COUNT_LEAD_MS), scope);
    if (!live()) {
      return false;
    }
    // ── beat 3: the recount, one mark per beat ──
    stage.onBeat('count');
    for (const item of rallyCountOrder(record)) {
      stage.onCounted(item);
      await motionSpan(consoleMotionMs(RALLY_COUNT_TICK_MS), scope);
      if (!live()) {
        return false;
      }
    }
    // ── beat 4: the coin ──
    stage.onBeat('coin');
    const coin = await scope.wait(settled('the rally\'s coin reaches the rail', stage.coin(stage.coinOrigin()), 'motion'),
      {bound: {ms: motionCeilingMs(RALLY_COIN_BOUND_MS)}});
    if (!live()) {
      return false;
    }
    if (coin.status === 'met' && !coin.value.ok) {
      // A coin that failed ends the phrase where it stands — no read over a row that never ticked.
      return true;
    }
  }

  // ── the read, the phrase's last beat ──
  stage.onBeat('read');
  await motionSpan(consoleMotionMs(RALLY_READ_MS), scope);
  return live();
}
