import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {Resource} from '@/common/Resource';
import {CardReactionRecord} from '@/common/models/CardReactionModel';
import {RATING_RAIL_KEY, ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {clearPanelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetRailRewards, seedRailReward} from '@/client/console/resourceTransfer/railReward';
import {SCALE_STEP_RATING_UNIT, TOLD_TWICE, claimTeller, closeTellerBlock, heldRowKey, openTellerBlock, suspectUntold, tellerOf, notePlayGains} from '@/client/console/resourceTransfer/oneTeller';
import {resetScaleStepRating, seedScaleStepRatingHold} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {cardReactionPending, resetCardReactions, seedCardReactionHolds, snapshotRailHolds} from '@/client/console/cardReaction/cardReactionDirector';

/*
 * ONE UNIT, ONE TELLER (P66 · GJ — the owner, 2026-11-05: «двойной показ — критический баг, защита архитектурная»).
 * A scale step's rating has two possible tellers — the FIELD's scale-step beat (the action phase) and a HOST whose rail
 * reward is born on the printed scale icon (the start's hero). Whichever seeds first claims the unit for the response;
 * the other yields and the sentinel names it. The table's answer (the Greens' M€) is single by the ANSWER LEDGER: a host
 * that declares it gets the card-reaction group ATTACHED — no standalone chain tells it again.
 */
const BLUE = 'blue';

function views(over: {phase?: string, mcAfter?: number, reactions?: ReadonlyArray<CardReactionRecord>} = {}): [PlayerViewModel, PlayerViewModel] {
  const game = (venus: number, reactions: ReadonlyArray<CardReactionRecord>) => ({
    phase: over.phase ?? 'action', temperature: -30, oxygenLevel: 0, venusScaleLevel: venus, cardReactions: reactions,
  });
  const before = {id: 'p-viewer', thisPlayer: {color: BLUE, terraformRating: 20, megacredits: 60, tableau: []}, game: game(0, [])};
  const after = {id: 'p-viewer', thisPlayer: {color: BLUE, terraformRating: 23, megacredits: over.mcAfter ?? 66, tableau: []}, game: game(6, over.reactions ?? [])};
  return [before as unknown as PlayerViewModel, after as unknown as PlayerViewModel];
}

const venusBorn = (): Array<ResourceTransferSpec> => [0, 1, 2].map(() => ({channel: 'stock', resource: RATING_RAIL_KEY, amount: 1, bornOn: 'venus'}));
const greens: ResourceTransferSpec = {channel: 'stock', resource: 'megacredits', amount: 6};

function greensRecord(seq: number): CardReactionRecord {
  return {
    seq, root: {}, owner: BLUE, kind: 'corporation', card: CardName.HARTLAN_HEATING, channel: 'tr-increase',
    impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 6, to: BLUE}],
  } as CardReactionRecord;
}

describe('oneTeller — one unit, one teller', () => {
  let warned: Array<string>;
  let warn: typeof console.warn;
  beforeEach(() => {
    warned = [];
    warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = warn;
    resetScaleStepRating();
    resetRailRewards();
    resetCardReactions();
    clearPanelRewardHold();
  });

  it('the first claim tells; the same teller again still tells; a second teller YIELDS and the sentinel names both', () => {
    const view = {};
    expect(claimTeller(view, 'unit', 'a')).is.true;
    expect(claimTeller(view, 'unit', 'a'), 'the same teller again').is.true;
    expect(claimTeller(view, 'unit', 'b'), 'a second teller').is.false;
    expect(tellerOf(view, 'unit')).eq('a');
    expect(warned.some((w) => w.includes(TOLD_TWICE) && w.includes('a tells it') && w.includes('b reached'))).is.true;
    expect(claimTeller({}, 'unit', 'b'), 'another response is another claim').is.true;
    expect(claimTeller(undefined, 'unit', 'b'), 'no response, no collision').is.true;
  });

  it('the start host first (the hero, born on the printed Venus icons): the field yields — the rating is held ONCE', () => {
    const [before, after] = views();
    expect(seedRailReward('hero', {cause: venusBorn(), reactions: [greens]}, before, after), 'the hero holds its three tokens').is.true;
    expect(tellerOf(after, SCALE_STEP_RATING_UNIT)).eq('rail:hero');
    seedScaleStepRatingHold(before, after, 3);
    expect(heldStock(RATING_RAIL_KEY), 'three, never six').eq(3);
    expect(heldStock('megacredits'), 'the Greens\' six, never twelve').eq(6);
  });

  it('the field first (the action phase): a host reaching for the same steps is REFUSED by name — nothing held twice', () => {
    const [before, after] = views();
    seedScaleStepRatingHold(before, after, 0);
    expect(tellerOf(after, SCALE_STEP_RATING_UNIT)).eq('scale-step-rating');
    expect(heldStock(RATING_RAIL_KEY), 'the field holds the three steps').eq(3);
    expect(seedRailReward('hero', {cause: venusBorn(), reactions: []}, before, after), 'the host yields').is.false;
    expect(heldStock(RATING_RAIL_KEY), 'still three').eq(3);
    expect(warned.some((w) => w.includes(TOLD_TWICE) && w.includes('rail:hero'))).is.true;
  });

  it('RX35\'s data born on a struck scale icon is no rating: it claims nothing', () => {
    const [before, after] = views({mcAfter: 60});
    const data: Array<ResourceTransferSpec> = [{channel: 'card-resource', resource: 'data', amount: 1, targetCard: CardName.HARTLAN_HEATING, bornOn: 'temperature'}];
    seedRailReward('data', {cause: data, reactions: []}, before, after);
    expect(tellerOf(after, SCALE_STEP_RATING_UNIT)).is.undefined;
  });

  it('a rail reward that tells no scale step claims nothing (a direct TR is its own unit)', () => {
    const [before, after] = views({mcAfter: 60});
    const direct: Array<ResourceTransferSpec> = [{channel: 'stock', resource: RATING_RAIL_KEY, amount: 3}];
    expect(seedRailReward('direct', {cause: direct, reactions: []}, before, after)).is.true;
    expect(tellerOf(after, SCALE_STEP_RATING_UNIT)).is.undefined;
  });

  it('THE ANSWER LEDGER: the Greens\' answer a host declared is ATTACHED — the card-reaction chain tells it through the host, never a second standalone story', () => {
    const [before, after] = views({phase: 'preludes', reactions: [greensRecord(41)]});
    const heldBefore = snapshotRailHolds();
    expect(seedRailReward('hero', {cause: venusBorn(), reactions: [greens]}, before, after)).is.true;
    seedCardReactionHolds(before, after, heldBefore);
    expect(cardReactionPending(), 'no standalone chain for a declared answer').is.false;
    expect(heldStock('megacredits'), 'held once, by the host').eq(6);
    expect(warned.filter((w) => w.includes(TOLD_TWICE))).deep.eq([]);
  });
});

/*
 * THE RESPONSE'S OTHER TELLERS (FREEZE ZERO stage 8, slice 3 — «a site becomes a door only where its mismatch means that
 * NOBODY shows the unit»). A check that is not the only teller of its rows SUSPECTS a row the views did not keep; the
 * apply block's end judges it against the tellers that held AFTER it: told by one of them, or by nobody — the door.
 */
describe('oneTeller — the response\'s other tellers (stage 8, slice 3)', () => {
  let said: Array<string>;
  let warn: typeof console.warn;
  beforeEach(() => {
    said = [];
    warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = warn;
    closeTellerBlock();
    resetRailRewards();
    resetCardReactions();
    clearPanelRewardHold();
  });
  const stories = (): Array<string> => said.filter((line) => line.startsWith('[story] untold token:rail-reward — mismatch'));

  it('the judgement alone: a later hold on the row answers for it, the suspect\'s own earlier hold never does', () => {
    const held: Record<string, number> = {'stock:megacredits': 2};
    const view = {};
    openTellerBlock(view, () => ({...held}));
    const spoke: Array<string> = [];
    expect(suspectUntold(view, 'a', ['stock:megacredits'], () => spoke.push('a')), 'suspected in the open block').is.true;
    expect(suspectUntold(view, 'b', ['card-resource:microbe@Decomposers'], () => spoke.push('b'))).is.true;
    held['stock:megacredits'] = 5; // a teller after `a` holds the row
    closeTellerBlock();
    expect(spoke, 'a is told by the later teller; b\'s row nobody held — it speaks').deep.eq(['b']);
    expect(heldRowKey('card-resource:microbe@Decomposers')).eq('card-resource:microbe');
  });

  describe('PROMISED, AND NOT PAID YET — a debt, judged by the server\'s own count (Splice in the opening)', () => {
    const MC = 'stock:megacredits';
    let spoke: Array<string>;
    beforeEach(() => {
      spoke = [];
    });
    /** One response: what the server counted by then, whether the chain goes on, what a teller holds in it. */
    const response = (gains: number | undefined, chainOver: boolean, seeds: {promise?: number, held?: number, play?: {paid: number, held: number}} = {}) => {
      const view = {};
      const held: Record<string, number> = {};
      openTellerBlock(view, () => ({...held}), {...(gains === undefined ? {} : {gains: {[MC]: gains}}), chainOver});
      if (seeds.promise !== undefined) {
        suspectUntold(view, 'hero', [MC], () => spoke.push('hero'), {[MC]: seeds.promise});
      }
      if (seeds.play !== undefined) {
        notePlayGains(view, {[MC]: seeds.play.paid}, {[MC]: seeds.play.held});
      }
      held[MC] = seeds.held ?? 0;
      closeTellerBlock();
      return [...spoke];
    };

    it('a question stands before the payment: nothing is said, and the response that pays it has its teller', () => {
      expect(response(44, false, {promise: 4}), 'the 44 came, the 4 wait behind a question').deep.eq([]);
      expect(response(44, false), 'another question of the chain').deep.eq([]);
      expect(response(48, false, {held: 4}), 'paid, and held by its teller').deep.eq([]);
      expect(response(60, true), 'settled once: nothing is left to judge').deep.eq([]);
    });

    it('WHAT THE NEXT PLAY BRINGS PAYS NOBODY\'S DEBT (campaign 9.5): a corporation merged over it, its capital held or not — the 4 are judged when they come', () => {
      response(31, false, {promise: 4});
      expect(response(76, false, {play: {paid: 45, held: 0}}), 'the fee of the merge rode the row: the 45 are not held').deep.eq([]);
      expect(response(80, false, {held: 4}), 'the 4, paid and told').deep.eq([]);
      response(100, false, {promise: 4});
      expect(response(149, false, {play: {paid: 45, held: 45}, held: 49}), 'both in one answer, each told').deep.eq([]);
      response(200, false, {promise: 4});
      expect(response(249, false, {play: {paid: 45, held: 45}, held: 45}), 'the 4 came with the 45, and only the 45 are held').deep.eq(['hero']);
    });

    it('paid and told by nobody: it speaks in the response that paid it', () => {
      response(44, false, {promise: 4});
      expect(response(48, false)).deep.eq(['hero']);
    });

    it('never paid: it speaks when the chain is over — a forecast that lied is still named', () => {
      response(44, false, {promise: 4});
      expect(response(44, true)).deep.eq(['hero']);
      expect(response(44, true), 'once').deep.eq(['hero']);
    });

    it('no debt without the server\'s count, nor when the chain ends with the very response', () => {
      expect(response(undefined, false, {promise: 4})).deep.eq(['hero']);
      expect(response(44, true, {promise: 4})).deep.eq(['hero', 'hero']);
    });
  });

  it('off the apply block the caller keeps its own say: no block, another response\'s block, or no row to judge', () => {
    const view = {};
    expect(suspectUntold(view, 'a', ['stock:heat'], () => undefined), 'no block open').is.false;
    openTellerBlock({}, () => ({}));
    expect(suspectUntold(view, 'a', ['stock:heat'], () => undefined), 'another response\'s block').is.false;
    openTellerBlock(view, () => ({}));
    expect(suspectUntold(view, 'a', [], () => undefined), 'no row (the score\'s own disagreement)').is.false;
  });

  it('a rail reward\'s row the views did not keep, held AFTER it by the card-reaction stage, is told by that stage — no story', () => {
    // The reward promised +3 M€; the response applied +6 — the Greens' answer the reward never declared rode the same row.
    const [before, after] = views({reactions: [greensRecord(51)], mcAfter: 66});
    const heldBefore = snapshotRailHolds();
    openTellerBlock(after, snapshotRailHolds);
    seedRailReward('reward', {cause: [{channel: 'stock', resource: 'megacredits', amount: 3}], reactions: []}, before, after);
    seedCardReactionHolds(before, after, heldBefore);
    closeTellerBlock();
    expect(heldStock('megacredits'), 'the reaction stage holds the answer it flies').eq(6);
    expect(stories(), 'a row another teller holds is never «untold» by this check').deep.eq([]);
  });

  it('a rail reward\'s row the views did not keep and NOBODY held after it is said untold — once, in every build', () => {
    const [before, after] = views({mcAfter: 66});
    const heldBefore = snapshotRailHolds();
    openTellerBlock(after, snapshotRailHolds);
    seedRailReward('reward', {cause: [{channel: 'stock', resource: 'megacredits', amount: 3}], reactions: []}, before, after);
    seedCardReactionHolds(before, after, heldBefore);
    expect(stories(), 'judged at the block\'s end, never at the check').deep.eq([]);
    closeTellerBlock();
    expect(stories()).deep.eq(['[story] untold token:rail-reward — mismatch, shown ticked — reward: stock:megacredits: expected +3, applied +6']);
  });

  it('a rail reward checked OFF the apply block keeps the developer\'s line — the door stays the block\'s', () => {
    const [before, after] = views({mcAfter: 66});
    seedRailReward('reward', {cause: [{channel: 'stock', resource: 'megacredits', amount: 3}], reactions: []}, before, after);
    expect(stories()).deep.eq([]);
  });
});
