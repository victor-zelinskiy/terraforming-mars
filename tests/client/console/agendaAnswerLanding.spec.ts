import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {Resource} from '@/common/Resource';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {clearPanelRewardHold, takeDeclaredAnswers} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetCardReactions, seedCardReactionHolds, snapshotRailHolds} from '@/client/console/cardReaction/cardReactionDirector';
import {resetReactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {resetReactionIdentity} from '@/client/console/cardReaction/reactionIdentity';
import {registerReactorPlace, resetReactorPlaces} from '@/client/console/cardReaction/reactorPlaces';
import {consoleParliamentUi, resetConsoleParliamentUi} from '@/client/console/parliament/consoleParliamentFlow';
import {
  agendaAnswerSettled, flushAgendaBonus, markAgendaBonusLanded, parliamentAgendaBonusHeld, parliamentRewardDiag, queueAgendaBonuses, RATING_RAIL_KEY,
  resetParliamentRewards,
} from '@/client/console/parliament/parliamentRewardBeat';
import {dumpFlowTree, waitTable} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, consoleSessionLive, endConsoleSession} from '@/client/console/session/consoleSession';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {setReduceMotionOverride} from '@/client/utils/reducedMotion';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * THE LANDING OF A STEP'S ANSWER IS THE END OF THE ANSWER'S RUN (FREEZE ZERO, stage 3 — the wait census,
 * `parliamentRewardBeat.answerLandingOf`).
 *
 * The table answers a TR step of the Agenda one beat after the step's chip has touched the rail (PL-002 — the ruling
 * Greens' M€): the answer's tokens fly off the party's charter, and the host that plays ПОВЕСТКА (the sitting's
 * support, the quest's receipt) waits for that LANDING before its next beat (`agendaAnswerSettled`). The landing was a
 * promise whose resolver an entry kept, settled by the flight's end, by the flush, by the reset — and the flush settled
 * only the answers whose beat had not fired yet: an answer already IN THE AIR kept its host waiting past the flush that
 * ended its stage (the section unmounting, the motion cut), until the flight came down. Now every answer is a run
 * (`scene:agenda-answer#n`), and whatever ends it — the flight, a flush, the session leaving — resolves its landing.
 *
 * The answer here is held IN THE AIR by its reactor: the party's record is attached to the walk, its face rises in a
 * place whose lift never finishes (the flight's `prepare` stands on it) — a real flight, standing.
 */
const BLUE = 'blue';
const STEP = 4;
const RATING = {channel: 'stock' as const, resource: RATING_RAIL_KEY, amount: 1};
const ANSWER = {channel: 'stock' as const, resource: 'megacredits', amount: 2};
/** The answering reactor (a corporation stands in for the ruling party's charter — the attach reads rows, never a kind). */
const REACTOR = CardName.HARTLAN_HEATING;

function record(seq: number): CardReactionRecord {
  return {
    seq, root: {}, owner: BLUE, kind: 'corporation', card: REACTOR, channel: 'card-played',
    impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 2, to: BLUE}],
  } as CardReactionRecord;
}

function view(reactions: ReadonlyArray<CardReactionRecord>): PlayerViewModel {
  return {id: 'p-viewer', thisPlayer: {color: BLUE, tableau: []}, game: {cardReactions: reactions}} as unknown as PlayerViewModel;
}

describe('the landing of an Agenda step\'s answer is its run\'s end (stage 3)', () => {
  let clock: MotionClock;
  let liftFinished: () => void = () => {};
  let unplace: () => void = () => {};

  beforeEach(() => {
    resetParliamentRewards();
    clearPanelRewardHold();
    takeDeclaredAnswers();
    resetConsoleParliamentUi();
    resetWorkspaceStack();
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    setReduceMotionOverride(false);
    clock = installMotionClock();
    // The answering reactor's place: it lifts the face — and the lift never finishes (until the row lets it).
    unplace = registerReactorPlace({
      id: 'a-lift-that-stands',
      standsIn: (card) => card === REACTOR,
      emergeTarget: () => new Promise<void>((resolve) => {
        liftFinished = resolve;
      }),
      settleTarget: () => Promise.resolve(),
      emergedFaceEl: () => undefined,
    });
  });

  afterEach(async () => {
    if (consoleSessionLive()) {
      endConsoleSession('the row ended');
    }
    liftFinished();
    resetCardReactions();
    await clock.advance(100);
    unplace();
    resetReactorPlaces();
    resetParliamentRewards();
    clearPanelRewardHold();
    resetConsoleParliamentUi();
    resetWorkspaceStack();
    resetReactionTold();
    resetReactionIdentity();
    clock.uninstall();
  });

  /** The TR step's chip has touched the rail; its answer's beat fires and the answer flies — and stands in the air. */
  async function answerInTheAir(): Promise<{landed: () => boolean}> {
    consoleParliamentUi.stageStanding = true;
    const before = snapshotRailHolds();
    // SEED: the rating and the answer held, the answer DECLARED — the party's record attaches to this walk.
    queueAgendaBonuses([{generation: 3, player: BLUE, step: STEP, kind: 'tr', spec: RATING, reactions: [ANSWER]}]);
    seedCardReactionHolds(view([]), view([record(31)]), before);
    markAgendaBonusLanded(STEP);
    let landed = false;
    void agendaAnswerSettled(STEP).then(() => {
      landed = true;
    });
    await clock.until(() => parliamentRewardDiag().trail.some((e) => e.ev === 'answer-agenda'), 'the answer\'s beat fires — the answer flies', 2_000);
    await clock.advance(200);
    return {landed: () => landed};
  }

  it('a FLUSH lets the host go — the answer IN THE AIR too (its flight keeps its own holds)', async () => {
    const answer = await answerInTheAir();
    expect(parliamentAgendaBonusHeld(), 'premise: the answer is in the air — its flight holds the foreground').is.true;
    expect(answer.landed(), 'premise: the host waits for the landing').is.false;

    // The stage ends (the section unmounts, the motion is cut): the Agenda bonus is flushed.
    flushAgendaBonus('unmount');
    await clock.advance(16);

    expect(answer.landed(), 'the flush let the host go — it does not wait for a flight its stage no longer shows').is.true;
    expect(parliamentAgendaBonusHeld(), 'the flight in the air still owns its holds').is.true;
    expect(waitTable().filter((row) => row.owner.startsWith('scene:agenda-answer#')), 'nothing of the answer\'s run stands').deep.eq([]);
  });

  it('while it is owed, the landing is a RUN of the flow tree — and the session leaving under it ends it', async () => {
    beginConsoleSession();
    const answer = await answerInTheAir();
    expect(answer.landed()).is.false;
    expect(dumpFlowTree().filter((line) => line.includes('scene:agenda-answer#')).map((line) => line.trim().replace(/#\d+ [\d.]+s/, '')),
      'the answer owed is its run, named by its step').deep.eq([`scene:agenda-answer step ${STEP}`]);
    // The game screen leaves with the answer in the air: its run ends with its session, and its host is let go.
    endConsoleSession('the game screen left');
    await clock.advance(16);
    expect(answer.landed(), 'the session\'s end let the host go').is.true;
    expect(dumpFlowTree().filter((line) => line.includes('scene:agenda-answer#')), 'nothing of the answer\'s run stands').deep.eq([]);
  });
});
