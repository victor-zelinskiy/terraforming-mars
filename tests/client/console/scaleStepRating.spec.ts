/*
 * «ШАГ ШКАЛЫ ПЛАТИТ РЕЙТИНГ» (TR41 Plasma Fans) — the pure half
 * (`scaleStepRatingPlan`), the hand-over of the Greens' TR answer from the
 * two rail halves (`withoutScaleStepAnswers`), and the director's laws:
 *
 *  1. THE PROMISE OFF THE DIFF — the viewer's own rating rose, in the action
 *     phase, by exactly the steps the scales made (+ the Venus 16 % bonus);
 *     anything else (an ocean, a direct TR beside the step, a rival's step,
 *     the Solar phase, another seat's view) is nobody's to fly.
 *  2. THE ANSWER IS NOT THIS BEAT'S — the Greens' 2 M€ per rating step is the
 *     server's own record, told by the card-reaction chain: M€ that moved by
 *     that very number (an ocean beside a greenery) are never taken for it.
 *  3. THE HAND-OVER — a chain that raises a scale and carries no rating of its
 *     own drops the STOCK M€ answers (the scale-step beat's), keeps a
 *     PRODUCTION answer, and keeps everything when it flies its own rating.
 *  4. CAUSE BEFORE CONSEQUENCE — the rating is held on the seed, released
 *     only once the board is watchable, the park has let the value go and the
 *     marker has ARRIVED; the census scene waits for it; a reset releases.
 */
import {expect} from 'chai';
import {nextTick} from 'vue';
import {Phase} from '@/common/Phase';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ActionPreviewBranch} from '@/common/models/ActionPreviewModel';
import {
  resetScaleStepRating, scaleStepRatingBusy, scaleStepRatingHeldForPlayer, scaleStepRatingPlan, scaleStepRatingRefusal, scaleStepRatingStageCovered, scaleStepRatingState,
  seedScaleStepRatingHold,
} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {commitRailPlan, playRailReward, withoutAgendaWalkAnswers, withoutScaleStepAnswers} from '@/client/console/consoleActionCommit';
import {noteScaleMarkerMoving, noteScaleMarkerSettled, resetScaleMarkerPoses} from '@/client/components/board/scaleMarkerArrival';
import {boardBeatParkState, registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {clearPanelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY, ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {presentationLedgerSnapshot, resetPresentationLedger} from '@/client/console/presentationLedger';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {terraformedSceneState} from '@/client/console/terraformedScene/terraformedScene';
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {Resource} from '@/common/Resource';
import {CardReactionRecord} from '@/common/models/CardReactionModel';

type Seat = {terraformRating?: number, megacredits?: number, ratingSkip?: 'armed' | 'spent'};
type Scales = {temperature?: number, oxygenLevel?: number, venusScaleLevel?: number, oceans?: number, phase?: Phase, cardReactions?: ReadonlyArray<CardReactionRecord>};

function view(seat: Seat, scales: Scales, id = 'p-blue'): PlayerViewModel {
  return {
    id,
    thisPlayer: {color: 'blue', terraformRating: 20, megacredits: 20, ...seat},
    game: {phase: Phase.ACTION, temperature: -30, oxygenLevel: 0, venusScaleLevel: 0, oceans: 0, ...scales},
  } as unknown as PlayerViewModel;
}

const mc = (amount: number): ResourceTransferSpec => ({channel: 'stock', resource: 'megacredits', amount});
const mcProd = (amount: number): ResourceTransferSpec => ({channel: 'production', resource: 'megacredits', amount});

function venusBranch(): ActionPreviewBranch {
  return {
    index: -1, title: '', available: true, renderKeys: [], steps: [],
    effects: [
      {direction: 'cost', icon: 'heat', amount: 8, current: 8, resulting: 0},
      {direction: 'gain', icon: 'venus', amount: 2, current: 6, resulting: 8, unit: '%'},
    ],
  } as unknown as ActionPreviewBranch;
}

function trBranch(): ActionPreviewBranch {
  return {
    index: -1, title: '', available: true, renderKeys: [], steps: [],
    effects: [
      {direction: 'cost', icon: 'heat', amount: 8, current: 8, resulting: 0},
      {direction: 'gain', icon: 'tr', amount: 1, current: 20, resulting: 21},
    ],
  } as unknown as ActionPreviewBranch;
}

describe('scaleStepRatingPlan (pure) — the promise off the diff', () => {
  it('a Venus step the viewer made: one rating step — whatever the M€ did beside it', () => {
    const plan = scaleStepRatingPlan(view({}, {venusScaleLevel: 6}), view({terraformRating: 21, megacredits: 22}, {venusScaleLevel: 8}));
    expect(plan).deep.eq({moves: [{accent: 'venus', key: 'venusScaleLevel', steps: 1, after: 8}], rating: 1, venusBonus: false});
  });

  it('14 → 16 %: the step AND the track bonus — two rating steps, the bonus named', () => {
    const plan = scaleStepRatingPlan(view({}, {venusScaleLevel: 14}), view({terraformRating: 22, megacredits: 24}, {venusScaleLevel: 16}));
    expect(plan).deep.include({rating: 2, venusBonus: true});
    expect(plan?.moves).deep.eq([{accent: 'venus', key: 'venusScaleLevel', steps: 1, after: 16}]);
  });

  it('temperature (2° a step) and oxygen (1 % a step) in one response: the steps add up, each scale a move', () => {
    const plan = scaleStepRatingPlan(view({}, {temperature: -30, oxygenLevel: 0}), view({terraformRating: 23, megacredits: 26}, {temperature: -26, oxygenLevel: 1}));
    expect(plan?.moves).deep.eq([
      {accent: 'temperature', key: 'temperature', steps: 2, after: -26},
      {accent: 'oxygen', key: 'oxygenLevel', steps: 1, after: 1},
    ]);
    expect(plan).deep.include({rating: 3});
  });

  it('nothing to fly: an ocean (the tile\'s own beat), a direct TR beside the step, a rival\'s step, the Solar phase, two seats, a lowering', () => {
    expect(scaleStepRatingPlan(view({}, {oceans: 0}), view({terraformRating: 21}, {oceans: 1})), 'an ocean').is.undefined;
    expect(scaleStepRatingPlan(view({}, {venusScaleLevel: 6}), view({terraformRating: 22}, {venusScaleLevel: 8})), 'rating 2 for one step').is.undefined;
    expect(scaleStepRatingPlan(view({}, {venusScaleLevel: 6}), view({}, {venusScaleLevel: 8})), 'the viewer\'s rating did not move').is.undefined;
    expect(scaleStepRatingPlan(view({}, {venusScaleLevel: 6}), view({terraformRating: 21}, {venusScaleLevel: 8, phase: Phase.SOLAR})), 'the Solar phase').is.undefined;
    expect(scaleStepRatingPlan(view({}, {venusScaleLevel: 6}), view({terraformRating: 21}, {venusScaleLevel: 8}, 'p-red')), 'another seat').is.undefined;
    expect(scaleStepRatingPlan(view({}, {venusScaleLevel: 8}), view({terraformRating: 21}, {venusScaleLevel: 6})), 'a lowering').is.undefined;
    expect(scaleStepRatingPlan(undefined, view({terraformRating: 21}, {venusScaleLevel: 8})), 'a first view').is.undefined;
  });
});

describe('PL-1810 — a step a CARD ATE (P57 Preservation Program) is named by the server, never a refused story', () => {
  it('Venus +3 with the skip ARMED → spent in the same response: the rise is 2 — the plan plays the 2 that paid', () => {
    const plan = scaleStepRatingPlan(view({ratingSkip: 'armed'}, {venusScaleLevel: 0}), view({terraformRating: 22, megacredits: 24, ratingSkip: 'spent'}, {venusScaleLevel: 6}));
    expect(plan).deep.include({rating: 2, skipped: 1, venusBonus: false});
  });

  it('the same shortfall with NO eaten step (the mark already spent, or no card) is no scale story — refused', () => {
    expect(scaleStepRatingPlan(view({ratingSkip: 'spent'}, {venusScaleLevel: 0}), view({terraformRating: 22, ratingSkip: 'spent'}, {venusScaleLevel: 6}))).is.undefined;
    expect(scaleStepRatingPlan(view({}, {venusScaleLevel: 0}), view({terraformRating: 22}, {venusScaleLevel: 6}))).is.undefined;
  });

  it('a WHOLE rise with the mark still armed plays every step — `skipped` absent', () => {
    const plan = scaleStepRatingPlan(view({ratingSkip: 'armed'}, {venusScaleLevel: 0}), view({terraformRating: 23, ratingSkip: 'armed'}, {venusScaleLevel: 6}));
    expect(plan?.rating).eq(3);
    expect(plan).not.to.have.property('skipped');
  });

  it('one step, eaten: nothing rose — nothing to fly (the card\'s own reaction tells it)', () => {
    expect(scaleStepRatingPlan(view({ratingSkip: 'armed'}, {venusScaleLevel: 6}), view({ratingSkip: 'spent'}, {venusScaleLevel: 8}))).is.undefined;
  });
});

describe('withoutScaleStepAnswers — the Greens\' TR answer comes after the scale step\'s rating, never with the chain\'s price', () => {
  it('a scale step with no rating in the chain: the stock M€ answer is dropped, a production answer stays', () => {
    expect(withoutScaleStepAnswers(venusBranch(), {}, [], [mc(2), mcProd(1)])).deep.eq([mcProd(1)]);
  });

  it('a chain that flies its own rating keeps every answer; a branch with no scale step keeps every answer', () => {
    const rating: ResourceTransferSpec = {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1};
    expect(withoutScaleStepAnswers(venusBranch(), {}, [rating], [mc(2)])).deep.eq([mc(2)]);
    expect(withoutScaleStepAnswers(trBranch(), {}, [], [mc(2)])).deep.eq([mc(2)]);
  });

  it('the rating VENUS PRINTS is the scale\'s own token: crossing 16 % (22 % on Amazonis Planitia) takes one off, any other step nothing', () => {
    const printed: ResourceTransferSpec = {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1};
    const raise = (from: number, to: number) => ({...venusBranch(), effects: [{direction: 'gain' as const, icon: 'venus', amount: to - from, current: from, resulting: to}]});
    expect(withoutScaleStepAnswers(raise(14, 16), {}, [], [printed])).deep.eq([]);
    expect(withoutScaleStepAnswers(raise(20, 22), {}, [], [printed])).deep.eq([]);
    expect(withoutScaleStepAnswers(raise(14, 16), {}, [], [{...printed, amount: 2}]), 'a card\'s own answer beside it stays').deep.eq([printed]);
    expect(withoutScaleStepAnswers(raise(16, 18), {}, [], [printed])).deep.eq([printed]);
    expect(withoutScaleStepAnswers(raise(14, 16), {}, [], [printed], undefined, {startHost: true}), 'the start tells the track itself').deep.eq([printed]);
  });

  it('the action commit\'s rail plan: TR41\'s price chain carries the heat loss and NO M€ reaction', () => {
    const rail = commitRailPlan(CardName.PLASMA_FANS, venusBranch(), {}, [mc(2)])!;
    expect(rail.reward.cause.map((s) => `${s.channel}:${s.resource}${s.direction === 'loss' ? '-' : '+'}${s.amount}`)).deep.eq(['stock:heat-8']);
    expect(rail.reward.reactions).deep.eq([]);
  });

  it('PL-151 — a play that WALKS over a rating hands the M€ answer to the walk (its seed holds it per TR step); a walk with no TR step, or a chain with its own rating, keeps it', () => {
    const walk = (steps: Array<{to: number, kind: 'tr' | 'influence' | 'card'}>): ActionPreviewBranch => ({
      index: -1, title: '', available: true, renderKeys: [], effects: [],
      steps: [{kind: 'agendaWalk', walk: {from: 1, to: 1 + steps.length, printed: steps.length, walked: steps.length, steps, influence: {current: 1, resulting: 2}}}],
    } as unknown as ActionPreviewBranch);
    const overRating = walk([{to: 2, kind: 'tr'}, {to: 3, kind: 'influence'}]);
    expect(withoutAgendaWalkAnswers(overRating, [], [mc(2), mcProd(1)])).deep.eq([mcProd(1)]);
    expect(playRailReward(overRating, [], {}, {}, undefined, [mc(2)]), 'nothing left for the landing\'s rail — no dip, no early tick').is.undefined;
    expect(withoutAgendaWalkAnswers(walk([{to: 7, kind: 'card'}, {to: 8, kind: 'influence'}]), [], [mc(2)]), 'no rating on the walk').deep.eq([mc(2)]);
    const rating: ResourceTransferSpec = {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1};
    expect(withoutAgendaWalkAnswers(overRating, [rating], [mc(2)]), 'the chain flies its own rating').deep.eq([mc(2)]);
  });

  it('the play\'s rail half: a scale play with no direct TR hands the M€ answer over and keeps a production answer', () => {
    const branch = venusBranch();
    expect(playRailReward(branch, branch.effects, {}, {}, undefined, [mc(2)]), 'nothing left for the rail').is.undefined;
    const rail = playRailReward(branch, branch.effects, {}, {}, undefined, [mc(2), mcProd(1)])!;
    expect(rail.cause).deep.eq([]);
    expect(rail.reactions).deep.eq([mcProd(1)]);
  });
});

describe('scaleStepRatingBeat — cause before consequence', () => {
  let watchable = true;

  beforeEach(() => {
    resetScaleStepRating();
    resetBoardBeatPark();
    resetScaleMarkerPoses();
    resetPresentationLedger();
    clearPanelRewardHold();
    watchable = true;
    registerBoardWatchableProbe(() => watchable);
    document.body.innerHTML = '';
  });

  afterEach(() => {
    resetScaleStepRating();
    resetBoardBeatPark();
    resetScaleMarkerPoses();
    resetPresentationLedger();
    clearPanelRewardHold();
    registerBoardWatchableProbe(undefined);
    document.body.innerHTML = '';
  });

  function mountMarker(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'scale-marker';
    el.dataset.scaleMarker = 'venus';
    el.getBoundingClientRect = () => ({left: 400, top: 200, width: 40, height: 40, right: 440, bottom: 240, x: 400, y: 200, toJSON: () => ({})}) as DOMRect;
    document.body.appendChild(el);
    return el;
  }

  it('the seed holds the rating on the panel, and the rating alone, and the beat waits; nothing is held twice; a reset releases', () => {
    mountMarker();
    watchable = false;
    noteScaleMarkerSettled('venus', 6);
    seedScaleStepRatingHold(view({}, {venusScaleLevel: 6}), view({terraformRating: 21, megacredits: 22}, {venusScaleLevel: 8}));
    expect(heldStock(RATING_RAIL_KEY), 'the rating is held').eq(1);
    expect(heldStock('megacredits'), 'two M€ beside one step are another teller\'s (a greenery\'s ocean)').eq(0);
    expect(scaleStepRatingBusy()).is.true;
    expect(scaleStepRatingState.phase).eq('waiting');
    // A second seed while the rating is still held (another owner, or this one) holds nothing more.
    seedScaleStepRatingHold(view({}, {venusScaleLevel: 8}), view({terraformRating: 22, megacredits: 24}, {venusScaleLevel: 10}));
    expect(heldStock(RATING_RAIL_KEY)).eq(1);
    resetScaleStepRating();
    expect(heldStock(RATING_RAIL_KEY), 'a reset releases').eq(0);
    expect(scaleStepRatingBusy()).is.false;
  });

  it('a CARD\'s answer on the same row (Homeostasis Bureau\'s 3 M€ — the server\'s card-reaction record, CN) beside the party\'s own: both are the reaction chain\'s, the rating is held', () => {
    mountMarker();
    watchable = false;
    noteScaleMarkerSettled('venus', 6);
    const reaction: CardReactionRecord = {
      seq: 7, root: {}, owner: 'blue' as Color, kind: 'card', card: CardName.HOMEOSTASIS_BUREAU, channel: 'global-parameter',
      impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 3, to: 'blue' as Color}],
    };
    // 20 → 25: the Greens' 2 for the step AND the card's 3.
    seedScaleStepRatingHold(view({}, {venusScaleLevel: 6, cardReactions: []}), view({terraformRating: 21, megacredits: 25}, {venusScaleLevel: 8, cardReactions: [reaction]}));
    expect(heldStock(RATING_RAIL_KEY), 'the rating is held').eq(1);
    expect(heldStock('megacredits'), 'the beat holds neither').eq(0);
    expect(scaleStepRatingState.degraded).is.false;
  });

  it('a diff that is not a scale step\'s rating seeds nothing', () => {
    mountMarker();
    seedScaleStepRatingHold(view({}, {oceans: 0}), view({terraformRating: 21}, {oceans: 1}));
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
    expect(scaleStepRatingBusy()).is.false;
  });

  it('PL-1810 — the eaten step: the seed holds the TWO steps that paid (never three, never none)', () => {
    mountMarker();
    watchable = false;
    noteScaleMarkerSettled('venus', 0);
    seedScaleStepRatingHold(view({ratingSkip: 'armed'}, {venusScaleLevel: 0}), view({terraformRating: 22, megacredits: 24, ratingSkip: 'spent'}, {venusScaleLevel: 6}));
    expect(heldStock(RATING_RAIL_KEY), 'two tokens — the eaten step flies nothing').eq(2);
    expect(scaleStepRatingState.tokens).eq(2);
  });

  it('PL-1810 — an unexplained shortfall seeds nothing and NAMES itself', () => {
    mountMarker();
    seedScaleStepRatingHold(view({}, {venusScaleLevel: 0}), view({terraformRating: 22}, {venusScaleLevel: 6}));
    expect(heldStock(RATING_RAIL_KEY)).eq(0);
    expect(scaleStepRatingRefusal(view({}, {venusScaleLevel: 0}), view({terraformRating: 22}, {venusScaleLevel: 6}))).to.match(/rating .2 for 3 scale step/);
    expect(scaleStepRatingRefusal(view({}, {oceans: 0}), view({terraformRating: 21}, {oceans: 1})), 'no scale moved — nothing to name').is.undefined;
  });

  it('the stage: the board watchable, the park\'s value released and the marker ARRIVED — the beat stays waiting until all three', async () => {
    mountMarker();
    watchable = false;
    boardBeatParkState.heldParams = {temperature: -30, oxygenLevel: 0, oceans: 0, venusScaleLevel: 6};
    noteScaleMarkerMoving('venus', 8);
    seedScaleStepRatingHold(view({}, {venusScaleLevel: 6}), view({terraformRating: 21, megacredits: 22}, {venusScaleLevel: 8}));
    expect(scaleStepRatingState.phase).eq('waiting');
    watchable = true;
    scaleStepRatingState.nudge++;
    await Promise.resolve();
    expect(scaleStepRatingState.phase, 'the park still holds the value').eq('waiting');
    boardBeatParkState.heldParams = undefined;
    scaleStepRatingState.nudge++;
    await Promise.resolve();
    expect(scaleStepRatingState.phase, 'the marker has not arrived').eq('waiting');
    expect(heldStock(RATING_RAIL_KEY), 'still held').eq(1);
  });

  /*
   * WHO IS WAITED FOR, AND AN ABORT THAT IS HEARD (freeze zero, stage 1 — the bottle's monkey, seed fz7 ·
   * venus-bonus-inspection): the player sat in «Награды» over the board; the rating's hold was a «leaked hold?» at its
   * ceiling, and after the beat ended its wait for the stage stood in the graph for the rest of the game.
   */
  it('a rating waiting under a board the PLAYER keeps covered is the player\'s wait — and a reset ends the stage wait, at once', async () => {
    mountMarker();
    watchable = false;
    noteScaleMarkerSettled('venus', 6);
    seedScaleStepRatingHold(view({}, {venusScaleLevel: 6}), view({terraformRating: 21, megacredits: 22}, {venusScaleLevel: 8}));
    expect(scaleStepRatingState.phase).eq('waiting');
    expect(scaleStepRatingHeldForPlayer(), 'the hold says whom it waits for').to.contain('the player keeps the board covered');
    const stageWaits = (): Array<string> => collectWaitNodes(Date.now()).map((n) => n.id).filter((id) => id.includes('scale-step-rating:stage'));
    for (let i = 0; i < 5 && stageWaits().length === 0; i++) {
      await Promise.resolve();
    }
    expect(stageWaits(), 'the wait for the stage is a node of the graph').to.have.length(1);
    resetScaleStepRating();
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
    }
    expect(stageWaits(), 'the abort is heard: the node is gone with the beat').to.deep.eq([]);
    // …and a board in plain view is nobody's to keep: the hold is a motion's again.
    watchable = true;
    seedScaleStepRatingHold(view({}, {venusScaleLevel: 8}), view({terraformRating: 22, megacredits: 24}, {venusScaleLevel: 10}));
    expect(scaleStepRatingHeldForPlayer(), 'a board in plain view is nobody\'s to keep').to.eq(undefined);
  });

  // The map audit of 2026-11-05 (Arabia Terra's data cell with two holders): the «on which card» plate stands over
  // the board while the step is told, and the rating token left the plate's own card.
  it('THE MARKER IS A FLIGHT END: under a standing decision plate the beat waits — and goes once the plate is gone', async () => {
    const marker = mountMarker();
    const plate = document.createElement('div');
    plate.className = 'con-task-host con-ws';
    const slot = document.createElement('div');
    plate.appendChild(slot);
    document.body.appendChild(plate);
    const doc = document as unknown as {elementsFromPoint?: (x: number, y: number) => Array<Element>};
    const original = doc.elementsFromPoint;
    let covered = true;
    doc.elementsFromPoint = () => covered ? [slot, plate, marker] : [marker];
    try {
      noteScaleMarkerSettled('venus', 8);
      seedScaleStepRatingHold(view({}, {venusScaleLevel: 6}), view({terraformRating: 21, megacredits: 22}, {venusScaleLevel: 8}));
      await Promise.resolve();
      expect(presentationLedgerSnapshot().stories.map((s) => s.id), 'the stage is owed — the marker is under glass').to.have.length(1);
      expect(heldStock(RATING_RAIL_KEY), 'the rating waits with its token').eq(1);
      // (#603 — the card that answers this rating asks it here: it counted twelve seconds of a board in view, and left before the token.)
      expect(scaleStepRatingStageCovered(), 'whoever waits for its touchdown is told that it waits, and what for').to.contain('the marker stands under');
      // The plate leaves (the answer was given): the ledger's re-drive asks the end again.
      covered = false;
      scaleStepRatingState.nudge++;
      await Promise.resolve();
      expect(presentationLedgerSnapshot().stories, 'the stage stands — nothing is owed any more').to.have.length(0);
      expect(scaleStepRatingStageCovered(), 'its touchdown is owed from now').eq('');
    } finally {
      doc.elementsFromPoint = original;
    }
  });

  /*
   * THE CEREMONY OF A FINISHED MARS (E2E 2026-12-25, `console-amazonis-planitia` — the finish): the last step of the oxygen is told on
   * the ceremony's own stage, the interface gone around it — and its rating flew to a cell at zero ink, on every attempt.
   */
  it('while the ceremony has the interface away the rating waits for its rail — and goes once the rail is back', async () => {
    mountMarker();
    terraformedSceneState.receded = true;
    try {
      noteScaleMarkerSettled('venus', 8);
      seedScaleStepRatingHold(view({}, {venusScaleLevel: 6}), view({terraformRating: 21, megacredits: 22}, {venusScaleLevel: 8}));
      await Promise.resolve();
      const owed = (): number => presentationLedgerSnapshot().stories.length;
      expect(owed(), 'the marker stands, the board is in view — and nobody would see the cell').to.equal(1);
      terraformedSceneState.receded = false;
      terraformedSceneState.returning = true;
      await nextTick();
      expect(owed(), 'the rail is still coming back').to.equal(1);
      terraformedSceneState.returning = false;
      await nextTick();
      await Promise.resolve();
      expect(owed(), 'the rail is back: the stage stands').to.equal(0);
    } finally {
      terraformedSceneState.receded = false;
      terraformedSceneState.returning = false;
    }
  });

  it('…and a marker in plain view owes nothing (the control)', async () => {
    mountMarker();
    noteScaleMarkerSettled('venus', 8);
    seedScaleStepRatingHold(view({}, {venusScaleLevel: 6}), view({terraformRating: 21, megacredits: 22}, {venusScaleLevel: 8}));
    await Promise.resolve();
    expect(presentationLedgerSnapshot().stories).to.have.length(0);
  });
});

/*
 * PL-1841 ② (PC02 Palladin Shipping — the action at −26 °C): the temperature track's HEAT-PRODUCTION bonus is the
 * SCALE's. The plan names the crossed chips only when the viewer's heat production rose by exactly that many; the rail
 * halves hand that production over (it no longer flies off the sheet's «Сработает» chip) — except on the START host,
 * whose hero tells the scale's story itself.
 */
describe('scale-step rating — the temperature track\'s heat-production bonus is the scale\'s (PL-1841 ②)', () => {
  const heatView = (temperature: number, tr: number, heatProduction: number) =>
    ({...view({terraformRating: tr}, {temperature}), thisPlayer: {color: 'blue', terraformRating: tr, megacredits: 20, heatProduction}} as unknown as PlayerViewModel);
  const heatProd = (amount: number): ResourceTransferSpec => ({channel: 'production', resource: 'heat', amount});
  const temperatureBranch = (from: number, to: number) => ({
    index: -1, title: '', available: true, renderKeys: [], steps: [],
    effects: [
      {direction: 'cost', icon: 'titanium', amount: 2, current: 2, resulting: 0},
      {direction: 'gain', icon: 'temperature', amount: 1, current: from, resulting: to},
    ],
  } as unknown as ActionPreviewBranch);

  it('−26 → −24 °C with +1 heat production: the plan names the −24 chip', () => {
    const plan = scaleStepRatingPlan(heatView(-26, 20, 0), heatView(-24, 21, 1));
    expect(plan?.heatBonus).deep.eq([-24]);
  });

  it('a heat production that moved otherwise names no chip (the row ticks), the rating still flies', () => {
    const plan = scaleStepRatingPlan(heatView(-26, 20, 0), heatView(-24, 21, 3));
    expect(plan?.rating).eq(1);
    expect(plan?.heatBonus).is.undefined;
  });

  it('a step that crosses nothing names no chip', () => {
    expect(scaleStepRatingPlan(heatView(-10, 20, 0), heatView(-8, 21, 0))?.heatBonus).is.undefined;
  });

  it('the rail halves hand the crossing\'s heat production over; another production answer stays; the start host keeps it', () => {
    const branch = temperatureBranch(-26, -24);
    expect(withoutScaleStepAnswers(branch, {}, [], [heatProd(1), mcProd(1)])).deep.eq([mcProd(1)]);
    expect(withoutScaleStepAnswers(branch, {}, [], [heatProd(2)]), 'only the crossings\' share').deep.eq([heatProd(1)]);
    expect(withoutScaleStepAnswers(temperatureBranch(-10, -8), {}, [], [heatProd(1)]), 'no crossing — nothing handed over').deep.eq([heatProd(1)]);
    expect(withoutScaleStepAnswers(branch, {}, [], [heatProd(1)], branch.effects, {startHost: true}), 'the start\'s hero tells it').deep.eq([heatProd(1)]);
  });
});
