import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {Resource} from '@/common/Resource';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import type {ParliamentPhaseModel} from '@/common/models/ParliamentModel';
import {clearPanelRewardHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetCardReactions, seedCardReactionHolds, snapshotRailHolds} from '@/client/console/cardReaction/cardReactionDirector';
import {cardReactionState} from '@/client/console/cardReaction/cardReactionStage';
import {resetReactionIdentity} from '@/client/console/cardReaction/reactionIdentity';
import {resetReactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {AnimationHold, beginAnimationHold} from '@/client/components/presentation/animationHold';
import {noteSittingWalkAtEnd, resetSittingWalkOwed, sittingKeyOf} from '@/client/console/parliament/sittingWalkOwed';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {ceilingStats} from '@/client/console/waitGraph/ceilingWait';

/*
 * #260 — THE CHAIN'S WAITS BEFORE A CARD'S ANSWER (the nightly E2E of 2026-12-02, `console-terraforming-deal` (D), the
 * timing project): the card's record rode the sitting's response; the chain's generic blocking wait ran out at 12 s over
 * a SUCCESSION of the sitting's own scenes (its stages, its transfer, the board's scale story — 12.1 s without a gap),
 * and its sitting wait, reading the stages' hold LABELS, was passed in the gap of the sitting's trip to the board — the
 * card's +4 was told under the returning sitting's reward and results.
 *
 * Two laws, each read here on the real director (a real chain, the page's clock and the kernel's frames driven by hand):
 *   (A) the generic wait's budget runs from the last CHANGE of the blocking scenes — a succession is progress; one set
 *       unchanged for the whole budget is said, and a succession that never stops ends on the hard bound;
 *   (B) a reaction owed after the sitting waits for the sitting's WALK (`parliament/sittingWalkOwed.ts`) — never its
 *       labels — and that wait falls with its owner.
 */
const BLUE = 'blue';

function record(seq: number): CardReactionRecord {
  return {seq, root: {}, owner: BLUE, kind: 'card', card: CardName.TERRAFORMING_DEAL, channel: 'card-played', printedEffect: 0,
    impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 2, to: BLUE}]};
}

/** A political phase at its end (`done` — the renewal and the results are pages), this seat sitting in it. */
const PHASE = {generation: 5, final: false, step: 'done', summary: {seq: 3}, closed: [], outcomes: []};
/** The sitting's key, by the one derivation the walk uses. */
const SITTING = sittingKeyOf(PHASE as unknown as ParliamentPhaseModel);

function view(reactions: ReadonlyArray<CardReactionRecord>, sitting: boolean): PlayerViewModel {
  const parliament = sitting ? {players: [{color: BLUE, participates: true}], phase: PHASE} : undefined;
  return {id: 'p-viewer', thisPlayer: {color: BLUE, tableau: []}, game: {cardReactions: reactions, parliament}} as unknown as PlayerViewModel;
}

describe('the chain\'s waits before a card\'s answer — a succession is progress, the sitting is read by its walk (#260)', function() {
  // (Forty-odd seconds of the page's clock, driven a quarter second to a frame.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  const realNow = performance.now;
  let clock: ManualFlowClock;
  let ahead = 0;
  let hitsBefore = 0;
  const holds: Array<AnimationHold> = [];

  /** `seconds` of the page's clock, a quarter second to a frame. */
  const pass = async (seconds: number): Promise<void> => {
    for (let i = 0; i < seconds * 4; i++) {
      ahead += 250;
      clock.advance(16);
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
  };
  const frames = async (until: () => boolean): Promise<boolean> => {
    for (let i = 0; i < 200 && !until(); i++) {
      clock.advance(16);
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    return until();
  };
  const ended = (): Array<string> => ceilingStats.recent.slice(ceilingStats.recent.length - (ceilingStats.hits - hitsBefore))
    .map((hit) => hit.id).filter((id) => id.startsWith('card-reaction:'));
  /** The chain stands in its waits (the generic wait says nothing more; the sitting's wait says it waits on another). */
  const blocked = (): boolean => cardReactionState.phase === 'waiting';
  const waiting = (): boolean => blocked() && cardReactionState.waitingOnOther;
  const hold = (label: string): AnimationHold => {
    const h = beginAnimationHold(label);
    holds.push(h);
    return h;
  };

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    ahead = 0;
    // (The page's clock is the test's alone — never the machine's own time beside it: a bound read here is exact.)
    const base = realNow.call(performance);
    performance.now = () => base + ahead;
    ceilingStats.recent.splice(0);
    hitsBefore = ceilingStats.hits;
  });

  afterEach(() => {
    holds.splice(0).forEach((h) => h.release());
    performance.now = realNow;
    resetCardReactions();
    resetReactionTold();
    resetReactionIdentity();
    clearPanelRewardHold();
    resetSittingWalkOwed();
    setFlowClock(undefined);
  });

  async function seed(seq: number, sitting: boolean): Promise<void> {
    seedCardReactionHolds(view([], sitting), view([record(seq)], sitting), snapshotRailHolds());
    expect(await frames(() => cardReactionState.phase === 'waiting'), `the chain waits (phase ${cardReactionState.phase})`).eq(true);
  }

  // ── (A) the generic wait ──────────────────────────────────────────────────────────────────────────────────────────

  it('(A) three different scenes back to back for 14 s: nothing is said, and the chain goes on once the last has ended', async () => {
    const first = hold('remote-landing-test');
    await seed(801, false);
    await pass(5);
    const second = hold('payout-wave-test');
    await pass(1);
    first.release();
    await pass(5);
    const third = hold('scale-story-test');
    second.release();
    await pass(3.5);
    expect(blocked(), 'still waiting for the third scene').eq(true);
    third.release();
    expect(await frames(() => !blocked()), 'the chain goes on').eq(true);
    expect(ended(), 'no wait ended on a bound').deep.eq([]);
  });

  it('(A, control) one scene standing unchanged past the budget is said, naming it', async () => {
    hold('stuck-scene-test');
    await seed(802, false);
    await pass(11);
    expect(ended(), 'inside the budget').deep.eq([]);
    await pass(2);
    expect(ended(), 'past the budget').deep.eq(['card-reaction:blocking-quiet']);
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

  // ── (B) the sitting, by its walk ──────────────────────────────────────────────────────────────────────────────────

  it('(B) the sitting stands with no stage label (its trip to the board): the chain waits, and goes on once the walk has played its last page', async () => {
    await seed(811, true);
    await pass(8);
    expect(waiting(), 'the walk has not played its last page — the chain waits, whatever the labels').eq(true);
    noteSittingWalkAtEnd(SITTING, 4);
    await pass(1);
    expect(waiting(), 'one page short of the end is not the end').eq(true);
    noteSittingWalkAtEnd(SITTING, 5);
    expect(await frames(() => !waiting()), 'the walk is at its end — the chain goes on').eq(true);
    expect(ended(), 'no wait ended on a bound').deep.eq([]);
  });

  it('(B) the wait falls with its owner: the phase gone, the chain goes on (no latch)', async () => {
    await seed(812, true);
    await pass(3);
    expect(waiting()).eq(true);
    seedCardReactionHolds(view([record(812)], true), view([record(812)], false), snapshotRailHolds());
    expect(await frames(() => !waiting()), 'no sitting stands — nothing is owed').eq(true);
    expect(ended()).deep.eq([]);
  });
});
