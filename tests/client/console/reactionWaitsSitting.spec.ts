import {expect} from 'chai';
import {reactive} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {Resource} from '@/common/Resource';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import type {ParliamentPhaseModel} from '@/common/models/ParliamentModel';
import {clearPanelRewardHold, heldStock, registerPlayersScreenProbe} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {cardReactionTellsTableAnswer, resetCardReactions, seedCardReactionHolds, snapshotRailHolds} from '@/client/console/cardReaction/cardReactionDirector';
import {cardReactionState} from '@/client/console/cardReaction/cardReactionStage';
import {resetReactionIdentity} from '@/client/console/cardReaction/reactionIdentity';
import {resetReactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {activeAnimationHoldWaits, AnimationHold, beginAnimationHold, registerAnimationHoldSupplier, registerPlayerCanAnswerProbe, unregisterAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {parliamentWorldBeatState} from '@/client/console/parliament/parliamentWorldBeat';
import {noteSittingWalkAtEnd, noteSittingWalkStep, resetSittingWalkOwed, sittingKeyOf, sittingStillOwesBeats, sittingWalkState} from '@/client/console/parliament/sittingWalkOwed';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {ceilingStats} from '@/client/console/waitGraph/ceilingWait';
import {enterWorkspace, resetWorkspaceStack, yieldStackForStagedPlay} from '@/client/console/consoleWorkspaceStack';
import {Phase} from '@/common/Phase';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/** The clocks a row waits on — the kernel's and GSAP's, driven by the row (`motionClock`), never the wall's. */
let motion: MotionClock;

/*
 * #260 — THE CHAIN'S WAITS BEFORE A CARD'S ANSWER (the nightly E2E of 2026-12-02, `console-terraforming-deal` (D), the
 * timing project): the card's record rode the sitting's response; the chain's generic blocking wait ran out at 12 s over
 * a SUCCESSION of the sitting's own scenes (its stages, its transfer, the board's scale story — 12.1 s without a gap),
 * and its sitting wait, reading the stages' hold LABELS, was passed in the gap of the sitting's trip to the board — the
 * card's +4 was told under the returning sitting's reward and results.
 *
 * Read here on the real director (a real chain, the page's clock and the kernel's frames driven by hand):
 *   (A) the generic wait's budget runs from the last CHANGE of the blocking scenes — a succession is progress; one set
 *       unchanged for the whole budget is said, naming that set; a succession that never stops ends on the hard bound;
 *   (B) a reaction THE SITTING CAUSED waits for the sitting's WALK (`parliament/sittingWalkOwed.ts`) — never its labels —
 *       BEFORE the generic wait; its own clock stands still while the sitting waits for the PLAYER, and its budget runs
 *       from the walk's last step; a reaction whose cause came before the sitting is told at once; the wait falls with
 *       its owner (the phase, the seat, the session).
 */
const BLUE = 'blue';

/** A record the sitting caused (its root is the political phase) — or, `caused: false`, one whose cause came before it. */
function record(seq: number, caused = true): CardReactionRecord {
  return {seq, root: caused ? {category: 'political-phase'} : {}, owner: BLUE, kind: 'card', card: CardName.TERRAFORMING_DEAL, channel: 'card-played',
    printedEffect: 0, impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 2, to: BLUE}]};
}

/** A political phase at its end (`done` — the renewal and the results are pages), this seat sitting in it. */
const PHASE = {generation: 5, final: false, step: 'done', summary: {seq: 3}, closed: [] as Array<string>, outcomes: []};
/** The sitting's key, by the one derivation the walk uses. */
const SITTING = sittingKeyOf(PHASE as unknown as ParliamentPhaseModel);

function view(reactions: ReadonlyArray<CardReactionRecord>, sitting: boolean | 'closed'): PlayerViewModel {
  const phase = sitting === 'closed' ? {...PHASE, closed: [BLUE]} : PHASE;
  const parliament = sitting === false ? undefined : {players: [{color: BLUE, participates: true}], phase};
  return {id: 'p-viewer', thisPlayer: {color: BLUE, tableau: []}, game: {cardReactions: reactions, parliament}} as unknown as PlayerViewModel;
}

describe('the chain\'s waits before a card\'s answer — a succession is progress, the sitting is read by its walk (#260)', function() {
  beforeEach(() => {
    motion = installMotionClock();
  });
  // (A hundred-odd seconds of the page's clock, driven a quarter second to a frame.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);
  const realNow = performance.now;
  const realWarn = console.warn;
  let clock: ManualFlowClock;
  let ahead = 0;
  let hitsBefore = 0;
  let warned: Array<string> = [];
  const holds: Array<AnimationHold> = [];

  /** `seconds` of the page's clock, a quarter second to a frame. */
  const pass = async (seconds: number): Promise<void> => {
    for (let i = 0; i < seconds * 4; i++) {
      ahead += 250;
      clock.advance(16);
      await motion.advance(2);
    }
  };
  const frames = async (until: () => boolean): Promise<boolean> => {
    for (let i = 0; i < 200 && !until(); i++) {
      clock.advance(16);
      await motion.advance(2);
    }
    return until();
  };
  /** The page's clock passes, a quarter second to a frame, until `cond` holds (at most `seconds`). */
  const until = async (cond: () => boolean, seconds: number): Promise<boolean> => {
    for (let i = 0; i < seconds * 4 && !cond(); i++) {
      await pass(0.25);
    }
    return cond();
  };
  const ended = (): Array<string> => ceilingStats.recent.slice(ceilingStats.recent.length - (ceilingStats.hits - hitsBefore))
    .map((hit) => hit.id).filter((id) => id.startsWith('card-reaction:'));
  /** The chain stands in its waits. */
  const blocked = (): boolean => cardReactionState.phase === 'waiting';
  /** …waiting on another's story (the sitting moving) — or on the player. */
  const onOther = (): boolean => blocked() && cardReactionState.waitingOnOther;
  const onPlayer = (): boolean => blocked() && cardReactionState.waitingOnPlayer !== '';
  const hold = (label: string): AnimationHold => {
    const h = beginAnimationHold(label);
    holds.push(h);
    return h;
  };

  beforeEach(() => {
    // (A clean start, whatever ran before this file: a rail reward's DECLARED answers left behind by another spec are
    //  taken by the next seed, which then reads this spec's record as a host's and starts no chain.)
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    clearPanelRewardHold();
    resetSittingWalkOwed();
    parliamentWorldBeatState.away = false;
    registerPlayerCanAnswerProbe(undefined);
    resetWorkspaceStack();
    clock = createManualClock(0);
    setFlowClock(clock);
    ahead = 0;
    // (The page's clock is the test's alone — never the machine's own time beside it: a bound read here is exact.)
    const base = realNow.call(performance);
    performance.now = () => base + ahead;
    ceilingStats.recent.splice(0);
    hitsBefore = ceilingStats.hits;
    warned = [];
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.warn = realWarn;
    holds.splice(0).forEach((h) => h.release());
    performance.now = realNow;
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    clearPanelRewardHold();
    resetSittingWalkOwed();
    parliamentWorldBeatState.away = false;
    registerPlayerCanAnswerProbe(undefined);
    resetWorkspaceStack();
    setFlowClock(undefined);
  });

  async function seed(seq: number, sitting: boolean | 'closed', caused = true): Promise<void> {
    seedCardReactionHolds(view([], sitting), view([record(seq, caused)], sitting), snapshotRailHolds());
    expect(await frames(() => cardReactionState.phase === 'waiting'), `the chain waits (phase ${cardReactionState.phase})`).eq(true);
  }

  // ── (A) the generic wait ──────────────────────────────────────────────────────────────────────────────────────────

  afterEach(() => {
    motion.uninstall();
  });

  it('(A) three different scenes back to back for 14 s: nothing is said, and the chain goes on once the last has ended', async () => {
    const first = hold('remote-landing-test');
    await seed(801, false);
    await pass(5);
    // (The chain's one hold says which scene it waits out: the feed counts its age from the last of them, #415.)
    expect(cardReactionState.waitsOut).eq('remote-landing-test');
    const second = hold('payout-wave-test');
    await pass(1);
    first.release();
    await pass(5);
    expect(cardReactionState.waitsOut, 'another scene').eq('payout-wave-test');
    expect(activeAnimationHoldWaits().find((wait) => wait.label === 'card-reaction')?.movedAt, '…is another step').to.be.a('number');
    const third = hold('scale-story-test');
    second.release();
    await pass(3.5);
    expect(blocked(), 'still waiting for the third scene').eq(true);
    third.release();
    expect(await frames(() => !blocked()), 'the chain goes on').eq(true);
    expect(ended(), 'no wait ended on a bound').deep.eq([]);
  });

  it('(A, control) one scene standing unchanged past the budget is said — the line NAMES the set that stood', async () => {
    hold('stuck-scene-test');
    await seed(802, false);
    await pass(1);
    const step = activeAnimationHoldWaits().find((wait) => wait.label === 'card-reaction')?.movedAt;
    await pass(10);
    expect(activeAnimationHoldWaits().find((wait) => wait.label === 'card-reaction')?.movedAt, 'one scene — no step').eq(step);
    expect(ended(), 'inside the budget').deep.eq([]);
    await pass(2);
    expect(ended(), 'past the budget').deep.eq(['card-reaction:blocking-quiet']);
    const line = warned.find((w) => w.includes('ceiling card-reaction:blocking-quiet')) ?? '';
    expect(line, 'the set that stood unchanged, and the budget that ended it').to.include('stuck-scene-test').and.include('its budget of 12000 ms');
  });

  it('(A, control) a succession that never stops ends on the hard bound, never before', async () => {
    let current = hold('scene-test-0');
    await seed(803, false);
    for (let i = 1; i <= 19; i++) {
      await pass(2);
      const next = hold(`scene-test-${i}`);
      current.release();
      current = next;
    }
    expect(ended(), '38 s of a succession').deep.eq([]);
    for (let i = 20; i <= 22; i++) {
      await pass(2);
      const next = hold(`scene-test-${i}`);
      current.release();
      current = next;
    }
    expect(ended(), 'past the hard bound').deep.eq(['card-reaction:blocking-quiet']);
  });

  // ── (A) the player's time (#303) ──────────────────────────────────────────────────────────────────────────────────
  //   The monkey's `parliament-biodome-enact` (seed d20261206): the one blocking hold that stood was the sitting's owed
  //   rewards (`parliament-reward-owed` — it waits for the walk, the walk for this seat's answer), and the generic wait
  //   spent its budget over the player's reading. A hold that says it is the player's right now is no motion.

  /** A supplier hold like the sitting's owed rewards: blocking, declared the player's, with its present-tense word. */
  const playersHold = (label: string, state: {on: boolean, players: boolean}): void => {
    registerAnimationHoldSupplier(label, () => state.on, {
      waitsFor: 'player',
      heldForPlayer: () => (state.players ? 'the walk stands on this seat\'s answer' : undefined),
    });
    suppliers.push(label);
  };
  const suppliers: Array<string> = [];
  afterEach(() => {
    suppliers.splice(0).forEach((label) => unregisterAnimationHoldSupplier(label));
  });

  it('(A) THE PLAYER\'S TIME: a blocking hold that waits for the player stands 30 s — nothing is said, and the chain goes on once it lets go', async () => {
    const state = reactive({on: true, players: true});
    playersHold('reward-owed-test', state);
    await seed(804, false);
    await pass(30);
    expect(blocked(), 'the chain still waits for the hold').eq(true);
    expect(ended(), 'the player\'s reading is never a ceiling').deep.eq([]);
    state.on = false;
    expect(await frames(() => !blocked()), 'the hold let go — the chain goes on').eq(true);
    expect(ended()).deep.eq([]);
  });

  it('(A, control) the same hold whose own word says it is a MOTION (a record in the air) is said past the budget', async () => {
    const state = reactive({on: true, players: false});
    playersHold('reward-flying-test', state);
    await seed(805, false);
    await pass(13);
    expect(ended(), 'past the budget').deep.eq(['card-reaction:blocking-quiet']);
  });

  it('(A, control) while the player CANNOT answer, the player\'s hold is a motion like any other — said past the budget', async () => {
    registerPlayerCanAnswerProbe(() => false);
    const state = reactive({on: true, players: true});
    playersHold('reward-owed-deaf-test', state);
    await seed(806, false);
    await pass(13);
    expect(ended(), 'past the budget').deep.eq(['card-reaction:blocking-quiet']);
  });

  it('(A, control) the player\'s hold BESIDE a scene that does not end: the scene is a motion — said past the budget', async () => {
    const state = reactive({on: true, players: true});
    playersHold('reward-owed-beside-test', state);
    hold('stuck-beside-test');
    await seed(807, false);
    await pass(13);
    expect(ended(), 'past the budget').deep.eq(['card-reaction:blocking-quiet']);
  });

  // ── (B) the sitting, by its walk ──────────────────────────────────────────────────────────────────────────────────

  it('(B) the sitting stands with no stage label: the chain waits, and goes on only once the walk has played the LAST page', async () => {
    await seed(811, true);
    await pass(8);
    expect(onOther() || onPlayer(), 'the walk has not played its last page — the chain waits, whatever the labels').eq(true);
    noteSittingWalkAtEnd(SITTING, 4);
    await pass(1);
    expect(blocked(), 'one page short of the end is not the end').eq(true);
    noteSittingWalkAtEnd(SITTING, 5);
    expect(await frames(() => !blocked()), 'the walk is at its end — the chain goes on').eq(true);
    expect(ended(), 'no wait ended on a bound').deep.eq([]);
  });

  it('(B) THE ORDER: the sitting is waited for BEFORE the generic wait — its own scenes never spend that wait\'s budget', async () => {
    // One scene of the sitting stands unchanged for 14 s (its reward page, say) while the walk moves on under it.
    const scene = hold('sitting-scene-test');
    await seed(812, true);
    for (let i = 0; i < 7; i++) {
      await pass(2);
      noteSittingWalkStep(SITTING);
    }
    noteSittingWalkAtEnd(SITTING, 5);
    scene.release();
    expect(await frames(() => !blocked()), 'the chain goes on').eq(true);
    expect(ended(), 'the generic wait never stood over the sitting\'s own scene').deep.eq([]);
  });

  it('(B) THE PLAYER\'S TIME: the sitting waits for the player (its plate, its stage folded) — 100 s, nothing said, the feed not held', async () => {
    await seed(813, true);
    await pass(100);
    expect(onPlayer(), `the chain waits ON THE PLAYER (waitingOnPlayer «${cardReactionState.waitingOnPlayer}»)`).eq(true);
    expect(ended(), 'the player\'s time is never a ceiling').deep.eq([]);
    noteSittingWalkAtEnd(SITTING, 5);
    expect(await frames(() => !blocked()), 'the walk is at its end — the chain goes on').eq(true);
  });

  /*
   * …AND THE RAIL DOES NOT WAIT WITH IT (2026-12-27 — six of the sixty games with an evening beside them: the money, the rating and the points of a
   * sitting that had paid stood behind the game for as long as the player read their hand).
   */
  describe('(B) the rows a reaction is to pay, while the sitting waits for the player', () => {
    const money = (): number => heldStock(Resource.MEGACREDITS);
    afterEach(() => registerPlayersScreenProbe(undefined));

    it('before its door: they are kept for a breath, then the rail tells the truth; the card still rises when its turn comes', async () => {
      await seed(831, true);
      await pass(9);
      expect({held: money(), onPlayer: onPlayer()}, 'a breath').deep.eq({held: 2, onPlayer: true});
      await pass(2);
      expect({held: money(), waits: blocked()}).deep.eq({held: 0, waits: true});
      noteSittingWalkAtEnd(SITTING, 5);
      expect(await frames(() => !blocked()), 'the walk is at its end — the chain goes on').eq(true);
      expect(money(), 'and nothing is paid twice').eq(0);
      expect(ended()).deep.eq([]);
    });

    it('a player who left for a screen of their own has skipped it: a glance is shorter, and past it the reaction goes with its rows', async () => {
      const own = reactive({screen: undefined as string | undefined});
      registerPlayersScreenProbe(() => own.screen);
      await seed(832, true);
      await pass(2);
      own.screen = 'card-actions';
      await pass(1.5);
      own.screen = undefined;
      await pass(1);
      expect(money(), 'a glance').eq(2);
      own.screen = 'card-actions';
      await pass(3);
      expect(money()).eq(0);
      noteSittingWalkAtEnd(SITTING, 5);
      expect(await frames(() => cardReactionState.phase === 'idle'), 'nothing is left to play').eq(true);
      expect(cardReactionState.runs, 'and nothing was').eq(0);
      expect(ended()).deep.eq([]);
    });

    it('CONTROL: a sitting that MOVES keeps them, however long its stages are', async () => {
      const own = reactive({screen: 'card-actions' as string | undefined});
      registerPlayersScreenProbe(() => own.screen);
      const stage = hold('parliament-sitting:verdict');
      await seed(833, true);
      await pass(20);
      expect(money()).eq(2);
      stage.release();
    });
  });

  it('(B) the budget runs from the WALK\'s last step: a stage label that changes keeps it; one that stands past it is said', async () => {
    let label = hold('parliament-sitting:verdict');
    await seed(814, true);
    for (const next of ['enact/agenda', 'enact/support', 'enact/enact', 'reward']) {
      await pass(10);
      const h = hold(`parliament-sitting:${next}`);
      label.release();
      label = h;
    }
    await pass(29);
    expect(ended(), '40 s of a walk that moved, then 29 s on one stage').deep.eq([]);
    await pass(4);
    label.release();
    expect(ended(), 'one stage standing past the budget').deep.eq(['card-reaction:sitting-quiet']);
    const line = warned.find((w) => w.includes('ceiling card-reaction:sitting-quiet')) ?? '';
    expect(line, 'the line names the stage that stood, and the budget that ended it').to.include('parliament-sitting:reward').and.include('its budget of 30000 ms');
  });

  it('(B, control) a walk that moves forever ends on the hard bound of the chain\'s own time, never before', async () => {
    let label = hold('parliament-sitting:step-0');
    await seed(818, true);
    for (let i = 1; i <= 8; i++) {
      await pass(10);
      const h = hold(`parliament-sitting:step-${i}`);
      label.release();
      label = h;
    }
    expect(ended(), '80 s of a walk that moves').deep.eq([]);
    await pass(11);
    label.release();
    expect(ended(), 'past the hard bound').deep.eq(['card-reaction:sitting-quiet']);
  });

  it('(B) a reaction whose cause came BEFORE the sitting (delivered in its response) is told at once — never held behind the walk', async () => {
    seedCardReactionHolds(view([], true), view([record(815, false)], true), snapshotRailHolds());
    expect(await frames(() => cardReactionState.phase !== 'idle' && !blocked()), `the chain goes on (phase ${cardReactionState.phase})`).eq(true);
    expect(ended()).deep.eq([]);
  });

  it('(B) the wait falls with its owner: the phase gone, the chain goes on (no latch)', async () => {
    await seed(816, true);
    await pass(3);
    expect(blocked()).eq(true);
    seedCardReactionHolds(view([record(816)], true), view([record(816)], false), snapshotRailHolds());
    expect(await frames(() => !blocked()), 'no sitting stands — nothing is owed').eq(true);
    expect(ended()).deep.eq([]);
  });

  it('(B) a seat that CLOSED its sitting owes nothing; the session\'s end resets the walk', () => {
    seedCardReactionHolds(undefined, view([], 'closed'), snapshotRailHolds());
    expect(sittingStillOwesBeats(), 'a closed seat stands in no sitting').eq(false);
    seedCardReactionHolds(undefined, view([], true), snapshotRailHolds());
    noteSittingWalkStep(SITTING);
    expect(sittingStillOwesBeats(), 'an open sitting owes beats').eq(true);
    resetSittingWalkOwed();
    expect({owes: sittingStillOwesBeats(), steps: sittingWalkState.steps, sitting: sittingWalkState.sitting}, 'the session left').deep.eq({owes: false, steps: 0, sitting: ''});
  });

  it('(B) a STAGED turn\'s BUFFERED seed never notes its view; a partial seed of an APPLIED view (the poll\'s, the socket\'s) does', () => {
    seedCardReactionHolds(undefined, view([], false), snapshotRailHolds());
    seedCardReactionHolds(view([], false), view([record(817)], true), snapshotRailHolds(), {only: () => true, buffered: true});
    expect(sittingStillOwesBeats(), 'the buffered view (a sitting) is not on screen yet').eq(false);
    // (App.vue's own seed: a partial one — `only` — of the very model it applies.)
    seedCardReactionHolds(view([], false), view([record(818)], true), snapshotRailHolds(), {only: () => true});
    expect(sittingStillOwesBeats(), 'the applied view (another seat\'s pass brought the sitting) is the one judged').eq(true);
  });

  it('(B) a hold that says it is the PLAYER\'S NOW (`heldForPlayer`) is no motion: the player\'s time goes on beside it, nothing said', async () => {
    registerAnimationHoldSupplier('reward-owed-test', () => true, {heldForPlayer: () => 'the seat reads its reward', expire: () => undefined});
    try {
      await seed(819, true);
      await pass(100);
      expect(onPlayer(), `still the player's time (waitingOnPlayer «${cardReactionState.waitingOnPlayer}»)`).eq(true);
      expect(ended()).deep.eq([]);
    } finally {
      unregisterAnimationHoldSupplier('reward-owed-test');
    }
  });

  it('(B) a hold with no word of its own is taken on its DECLARATION: a manual `waitsFor: player` is the player\'s time, nothing said', async () => {
    holds.push(beginAnimationHold('declared-player-test', {waitsFor: 'player'}));
    await seed(828, true);
    await pass(100);
    expect(onPlayer(), `the declaration stands for the player (waitingOnPlayer «${cardReactionState.waitingOnPlayer}»)`).eq(true);
    expect(ended()).deep.eq([]);
  });

  it('(B) a supplier whose own word says NOT NOW is a motion, whatever it declares (its tokens may be in the air): the sitting\'s own time', async () => {
    registerAnimationHoldSupplier('declared-not-now-test', () => true, {waitsFor: 'player', heldForPlayer: () => undefined, expire: () => undefined});
    try {
      await seed(829, true);
      await pass(2);
      expect(onOther() && !onPlayer(), 'its word outranks its declaration').eq(true);
    } finally {
      unregisterAnimationHoldSupplier('declared-not-now-test');
    }
  });

  it('(B) the sitting\'s TRIP TO THE BOARD is the planet\'s story, never the player\'s time — and its edges are steps of the walk', async () => {
    await seed(820, true);
    await pass(2);
    expect(onPlayer(), 'before the trip: the stage is not up, nothing plays — the player\'s').eq(true);
    parliamentWorldBeatState.away = true;
    await pass(2);
    expect(onOther() && !onPlayer(), 'away at the board: the sitting\'s own time').eq(true);
    await pass(23);
    // Back from the board (a step of the walk), and a scene of the sitting's own (no stage label, no step) plays on: 25 s of
    // own time before the edge, 20 after it — past the 30 s budget only for a reader that missed the edge.
    const scene = hold('reward-wave-test');
    parliamentWorldBeatState.away = false;
    await pass(20);
    expect(onOther() && !onPlayer(), 'a scene plays: still the sitting\'s own time').eq(true);
    expect(ended(), 'the trip\'s return is a step: the budget restarted there').deep.eq([]);
    scene.release();
  });

  it('(B) while the player CANNOT answer (a submit on the wire), the time is the sitting\'s own, never the player\'s', async () => {
    registerPlayerCanAnswerProbe(() => false);
    await seed(821, true);
    await pass(2);
    expect(onOther() && !onPlayer(), 'nobody waits on a player who cannot answer').eq(true);
  });

  it('(B) in the player\'s time the table\'s answer is NOT told as on stage — the chain still waits on another', async () => {
    await seed(822, true);
    await pass(2);
    expect(onPlayer()).eq(true);
    expect(cardReactionTellsTableAnswer(), 'no `table-answer` block raised by a chain that waits for the player').eq(false);
  });

  it('(B) a MIXED queue: the record the sitting did not cause is told first and at once; the sitting\'s waits for the walk', async () => {
    const before = record(823, false);
    const sitting = {...record(824), card: CardName.ARCTIC_ALGAE};
    seedCardReactionHolds(view([], true), view([before, sitting], true), snapshotRailHolds());
    expect(await until(() => cardReactionState.chain?.cards.includes(CardName.TERRAFORMING_DEAL) === true, 10), 'the record from before the sitting is played at once').eq(true);
    expect(await until(() => onOther() || onPlayer(), 20), 'then the sitting\'s record waits').eq(true);
    expect(cardReactionState.chain?.cards ?? [], 'the sitting\'s record is not played yet').to.not.include(CardName.ARCTIC_ALGAE);
    noteSittingWalkAtEnd(SITTING, 5);
    expect(await until(() => cardReactionState.chain?.cards.includes(CardName.ARCTIC_ALGAE) === true, 20), 'played after the walk').eq(true);
  });

  it('(B) a record the sitting caused, seeded LATE — while a run for another record waits — is not taken by that run: it waits for the walk', async () => {
    const scene = hold('landing-test');
    seedCardReactionHolds(view([], true), view([record(825, false)], true), snapshotRailHolds());
    expect(await frames(() => blocked()), 'the plain run waits for the landing').eq(true);
    const late = {...record(826), card: CardName.ARCTIC_ALGAE};
    seedCardReactionHolds(view([record(825, false)], true), view([record(825, false), late], true), snapshotRailHolds());
    scene.release();
    expect(await until(() => cardReactionState.chain?.cards.includes(CardName.TERRAFORMING_DEAL) === true, 10), 'the plain record plays').eq(true);
    expect(await until(() => onOther() || onPlayer(), 20), 'the late sitting record waits in a run of its own').eq(true);
    expect(cardReactionState.chain?.cards ?? []).to.not.include(CardName.ARCTIC_ALGAE);
  });

  it('(B) THE WINNER\'S TILE: the stack aside for the board while the server asks this seat its tile — the player\'s time, never the sitting\'s own', async () => {
    // (The Parliament steps aside for ANY placement, the winner's own tile included — that is no trip of the planet's.)
    enterWorkspace('parliament', {anchor: {type: 'phase', phase: Phase.PARLIAMENT}});
    expect(yieldStackForStagedPlay(), 'the premise: the stack stands aside for the board').eq(true);
    const tile = (records: ReadonlyArray<CardReactionRecord>): PlayerViewModel => {
      const v = view(records, true) as unknown as {waitingFor: unknown, game: {parliament: {phase: unknown}}};
      v.waitingFor = {type: 'space'};
      v.game.parliament.phase = {...PHASE, step: 'effects', pending: {player: BLUE, input: 'space'}};
      return v as unknown as PlayerViewModel;
    };
    seedCardReactionHolds(tile([]), tile([record(827)]), snapshotRailHolds());
    expect(await frames(() => blocked()), 'the chain waits').eq(true);
    await pass(100);
    expect(onPlayer(), `the player aims the tile (waitingOnPlayer «${cardReactionState.waitingOnPlayer}»)`).eq(true);
    expect(ended(), 'the player\'s aim is never a ceiling').deep.eq([]);
  });
});
