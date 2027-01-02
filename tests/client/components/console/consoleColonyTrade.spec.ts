import {expect} from 'chai';
import {nextTick, watch} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {ColonyBenefit} from '@/common/colonies/ColonyBenefit';
import {ColonyName} from '@/common/colonies/ColonyName';
import {armCardDiscard, resetCardDiscard} from '@/client/console/cardDiscard/consoleCardDiscard';
import {ColonyModel} from '@/common/models/ColonyModel';
import {Resource} from '@/common/Resource';
import {CardResource} from '@/common/CardResource';
import {ColonyTradeManifestModel} from '@/common/models/ColonyTradeManifestModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {drawnCardsState} from '@/client/components/drawnCards/drawnCardsState';
import {
  beginPanelRewardHold, clearPanelRewardHold, heldStock, noteTransferTrail, panelRewardHold, transferTrailTail,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {
  abortColonyTrade, armColonyTrade, colonyPayoutPending, colonyTrackAdvancing,
  colonyTradeClaimsReveal, colonyTradeHoldingSingleZoom, colonyTradeWillDressReveal,
  colonyTradeState, colonyTradeTileStatusText, detectColonyTrade, finishColonyTrackAdvance, finishColonyTrackReset,
  isColonyTradeActive, isColonyTradeInputLocked, isColonyTradeRevealStaged, isPresentedTradeReveal,
  markColonyTradeZoomReady, noticeColonyTradeCommit, notifyColonyTradeTrackCommitted,
  presentedColonyModel, resetColonyTrade, runColonyTradeRewards, seedColonyTradeRewardHold,
  setColonyTradeCardScene, stageColonyTradeReveal,
  colonyTrackWaveState, finishColonyTrackWave, requestColonyTrackWave, colonyTradeDiagnostics, colonyTradeRunId,
  noteColonyTrackAdvanceGliding,
} from '@/client/console/colonyTrade/consoleColonyTrade';
import {gsap} from 'gsap';
import {flowClock, ManualFlowClock} from '@/client/console/kernel/flowClock';
import {storyBookSnapshot} from '@/client/console/story/storyBook';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

function manifest(over: Partial<ColonyTradeManifestModel> = {}): ColonyTradeManifestModel {
  return {
    tradeId: 'Triton:g3:a120',
    colonyName: ColonyName.TRITON,
    trader: 'red',
    generation: 3,
    preTradeTrackPosition: 4,
    postTradeTrackPosition: 1,
    tradeIncome: {benefit: ColonyBenefit.GAIN_RESOURCES, quantity: 3, resource: Resource.TITANIUM},
    colonyBonus: {benefit: ColonyBenefit.GAIN_RESOURCES, quantity: 1, resource: Resource.TITANIUM},
    bonusRecipients: [{color: 'red', cubes: 1}],
    ...over,
  };
}

function view(m?: ColonyTradeManifestModel): PlayerViewModel {
  return {colonyTradeManifest: m} as unknown as PlayerViewModel;
}

function colony(name: ColonyName, trackPosition: number): ColonyModel {
  return {colonies: [], isActive: true, name, trackPosition, visitor: undefined};
}

describe('consoleColonyTrade', () => {
  /*
   * A transaction's beats chain the kernel's clock (its nets, its settle, its ceiling) AND GSAP's (a leg's landing net):
   * every row drives both (`motionClock`), never the wall clock — a sleep past a net read it at a moment the machine
   * chose.
   */
  let motion: MotionClock;
  beforeEach(() => {
    motion = installMotionClock();
    resetColonyTrade();
    resetCardDiscard();
    drawnCardsState.events = [];
  });
  afterEach(() => {
    resetColonyTrade();
    resetCardDiscard();
    drawnCardsState.events = [];
    motion.uninstall();
  });

  it('arm goes live synchronously; detect claims the manifest ONCE and freezes the track', () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    expect(isColonyTradeActive()).eq(true);
    expect(colonyTradeState.phase).eq('armed');

    const claim = detectColonyTrade(view(manifest()));
    expect(claim?.tradeId).eq('Triton:g3:a120');
    expect(colonyTradeState.trackHold).eq(true);
    expect(colonyTradeState.preTrackPosition).eq(4);
    expect(colonyTradeState.postTrackPosition).eq(1);
    // Claimed exactly once — a poll replaying the same manifest can't re-fire.
    expect(detectColonyTrade(view(manifest()))).eq(undefined);
  });

  it('a manifest that stood on the page at the press is an earlier trade\'s: the colony\'s question is no answer to this one', () => {
    armColonyTrade(ColonyName.TRITON, 'red', {}, 1, manifest().tradeId);
    // (The server asks how far to move the track first: the view it answers with still carries the last trade.)
    expect(detectColonyTrade(view(manifest()))).eq(undefined);
    noticeColonyTradeCommit(view(manifest()));
    expect({phase: colonyTradeState.phase, trackHold: colonyTradeState.trackHold}, 'the press is still waiting for its own').deep.eq({phase: 'armed', trackHold: false});
    expect(detectColonyTrade(view(manifest({tradeId: 'Triton:g3:a131'})))?.tradeId).eq('Triton:g3:a131');
  });

  it('detect is a no-op on desktop (never armed) and for a foreign colony', () => {
    expect(detectColonyTrade(view(manifest()))).eq(undefined);
    armColonyTrade(ColonyName.LUNA, 'red');
    expect(detectColonyTrade(view(manifest()))).eq(undefined); // Triton manifest ≠ armed Luna
    expect(colonyTradeState.trackHold).eq(false);
  });

  it('a non-moving reset never freezes the track (post == pre)', () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest({preTradeTrackPosition: 1, postTradeTrackPosition: 1})));
    expect(colonyTradeState.trackHold).eq(false);
  });

  it('the presented model shows the PRE-trade position for the traded colony only', () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    // The commit reset the real model to 1 — the presentation stays at 4.
    expect(presentedColonyModel(colony(ColonyName.TRITON, 1)).trackPosition).eq(4);
    expect(presentedColonyModel(colony(ColonyName.LUNA, 2)).trackPosition).eq(2);
    finishColonyTrackReset();
    expect(presentedColonyModel(colony(ColonyName.TRITON, 1)).trackPosition).eq(1);
  });

  it('seed hides the viewer’s whole reward behind the panel hold, once', () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    seedColonyTradeRewardHold();
    seedColonyTradeRewardHold(); // idempotent
    expect(heldStock('titanium')).eq(4); // income 3 + 1 own cube
    abortColonyTrade();
    expect(heldStock('titanium')).eq(0); // an abort releases exactly what it held
    expect(panelRewardHold.active).eq(false);
  });

  /*
   * THE BONUS'S CARD STEPS FORWARD FIRST (Titan's two cards, E2E 2026-12-25): the hand-over between the waves is a CSS pose, and
   * the bonus was sent off by a clock beside it. On a slow frame its card still stood at 46 % of its ink — no place to land —
   * and the settlement's floater ticked with nothing flown, on every attempt.
   */
  it('two cards, two waves: the bonus sets out once its card is SEEN, however late a slow frame brings it forward', async () => {
    const floaters = manifest({tradeIncome: {benefit: ColonyBenefit.ADD_RESOURCES_TO_CARD, quantity: 2, cardResource: CardResource.FLOATER},
      colonyBonus: {benefit: ColonyBenefit.ADD_RESOURCES_TO_CARD, quantity: 1, cardResource: CardResource.FLOATER}});
    const stage = document.createElement('div');
    stage.className = 'con-colfocus';
    const faceOf = (name: CardName, opacity: string): HTMLElement => {
      const cell = document.createElement('div');
      cell.style.opacity = opacity;
      const face = document.createElement('div');
      face.dataset.playedKey = name;
      face.getBoundingClientRect = () => ({left: 100, top: 100, width: 200, height: 280, right: 300, bottom: 380, x: 100, y: 100}) as DOMRect;
      cell.appendChild(face);
      stage.appendChild(cell);
      return cell;
    };
    faceOf(CardName.DIRIGIBLES, '1');
    const waiting = faceOf(CardName.AERIAL_MAPPERS, '0.46');
    const berth = document.createElement('div');
    berth.dataset.colonyBonusSource = ColonyName.TRITON;
    berth.getBoundingClientRect = () => ({left: 400, top: 300, width: 60, height: 60, right: 460, bottom: 360, x: 400, y: 300}) as DOMRect;
    stage.appendChild(berth);
    document.body.appendChild(stage);
    let forwardAt: number | undefined;
    const stop = watch(() => colonyTradeState.beat, (beat) => {
      if (beat === 'bonus') {
        flowClock().setTimeout(() => {
          waiting.style.opacity = '1';
          forwardAt = flowClock().now();
        }, 800);
      }
    }, {flush: 'sync'});
    const nowhere = (): number => Object.entries(storyBookSnapshot().tally['token:colony-trade-bonus']?.untold ?? {})
      .reduce((sum, [why, n]) => why.startsWith('no-destination') ? sum + n : sum, 0);
    const before = nowhere();
    try {
      armColonyTrade(ColonyName.TRITON, 'red', {incomeTargetCard: CardName.DIRIGIBLES, incomeTargetResource: 'floater',
        bonusTargetCards: [CardName.AERIAL_MAPPERS], bonusTargetResources: ['floater']});
      detectColonyTrade(view(floaters));
      await motion.drive(runColonyTradeRewards(), 'the reward run');
      expect(forwardAt, 'the wave waited for its card (anti-vacuous: it did come forward)').to.not.equal(undefined);
      expect(nowhere() - before, 'the settlement\'s floater had a place to land').to.equal(0);
    } finally {
      stop();
      stage.remove();
    }
  });

  /*
   * THE INCOME'S CARD MAY BE PAID BY A LATER RESPONSE (#409): the target named before the press waits PARKED on the server
   * behind the trader's own settlement («draw 1, then discard 1»). The commit's response then paid the card nothing, and a
   * hold of the whole income took the satellite's counter BELOW what the card had.
   */
  it('an income whose card this response did not pay holds nothing on the counter — and its chip lets go of nobody else\'s hold', async () => {
    const withFloaters = (n: number, m?: ColonyTradeManifestModel) =>
      ({colonyTradeManifest: m, thisPlayer: {tableau: [{name: CardName.DIRIGIBLES, resources: n}]}}) as unknown as PlayerViewModel;
    const floaters = manifest({tradeIncome: {benefit: ColonyBenefit.ADD_RESOURCES_TO_CARD, quantity: 2, cardResource: CardResource.FLOATER}, bonusRecipients: []});
    const target = {incomeTargetCard: CardName.DIRIGIBLES, incomeTargetResource: 'floater'};
    const held = (): number => panelRewardHold.cardRes['floater'] ?? 0;

    armColonyTrade(ColonyName.TRITON, 'red', target);
    detectColonyTrade(withFloaters(1, floaters));
    seedColonyTradeRewardHold(withFloaters(1), withFloaters(1, floaters));
    expect(held(), 'the card still waits for its floaters: the counter reads what it has').eq(0);
    // Somebody else's floater is held meanwhile: the trade's chip, landing, takes nothing of it.
    beginPanelRewardHold([{channel: 'card-resource', resource: 'floater', amount: 1, targetCard: CardName.DIRIGIBLES}]);
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    expect(held()).eq(1);
    abortColonyTrade();
    expect(held(), 'nor does an abort').eq(1);
    clearPanelRewardHold();

    const paid = {...floaters, tradeId: 'Triton:g3:a121'};
    armColonyTrade(ColonyName.TRITON, 'red', target);
    detectColonyTrade(withFloaters(3, paid));
    seedColonyTradeRewardHold(withFloaters(1), withFloaters(3, paid));
    expect(held(), 'paid in this very response: held for its chip, as ever').eq(2);
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    expect(held()).eq(0);
  });

  /*
   * …AND NOBODY MAY HOLD THE KIND AT ALL: a trade with Enceladus, Titan or Miranda and no card for what it pays. The
   * server pays nothing; the trade held its three microbes and flew them to a counter that does not exist — named in six
   * whole games of the autopilot (2026-12-12) by the rail's judge.
   */
  it('an income no card of the trader\'s can hold is neither held nor flown', async () => {
    const none = (m?: ColonyTradeManifestModel) => ({colonyTradeManifest: m, thisPlayer: {tableau: []}}) as unknown as PlayerViewModel;
    const microbes = manifest({tradeIncome: {benefit: ColonyBenefit.ADD_RESOURCES_TO_CARD, quantity: 3, cardResource: CardResource.MICROBE}, bonusRecipients: []});
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(none(microbes));
    seedColonyTradeRewardHold(none(), none(microbes));
    expect(panelRewardHold.cardRes['microbe'] ?? 0).eq(0);
    noteTransferTrail('spec:homeless');
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    const trail = transferTrailTail(400).map((e) => e.ev);
    expect(trail.slice(trail.lastIndexOf('spec:homeless') + 1).filter((ev) => ev.startsWith('run:')), 'no wave for a unit with nowhere to land').deep.eq([]);
    expect(colonyTradeState.phase, 'the trade goes on').eq('awaiting');
  });

  it('the chip waves release the holds and hand over to awaiting', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    seedColonyTradeRewardHold();
    await motion.drive(runColonyTradeRewards(), 'the reward run'); // JSDOM: no anchors → chips release instantly
    expect(heldStock('titanium')).eq(0);
    expect(colonyTradeState.phase).eq('awaiting');
    expect(isColonyTradeInputLocked()).eq(false); // a discard prompt may need the pad here
  });

  it('the reset glide starts only when BOTH the reveal is confirmed AND the server reset committed', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    await motion.drive(runColonyTradeRewards(), 'the reward run');

    // A staged (still open) reveal batch of this trade blocks the conclusion.
    drawnCardsState.events.push({
      id: 71, cards: [], segments: [], takenIndices: new Set(), acking: false, dismissed: false,
      source: {type: 'colony', colonyName: ColonyName.TRITON, trade: {tradeId: 'Triton:g3:a120', role: 'income'}},
    });
    stageColonyTradeReveal(71);
    colonyTradeState.cardScene = 'idle'; // the covers finished; the take is pending
    notifyColonyTradeTrackCommitted(ColonyName.TRITON, 1);
    await nextTick();
    expect(colonyTradeState.phase).eq('awaiting'); // cards not confirmed yet

    // The player takes the cards (the batch dismisses) → the glide may start.
    drawnCardsState.events[0].dismissed = true;
    await nextTick();
    expect(colonyTradeState.phase).eq('glide');
    expect(colonyTradeState.glideNonce).eq(1);
    expect(colonyTradeTileStatusText(ColonyName.TRITON)).to.be.a('string');

    // The layer lands the marker → the frozen readouts release + settle.
    finishColonyTrackReset();
    expect(colonyTradeState.trackHold).eq(false);
    expect(colonyTradeState.settledCell).eq(1);
    expect(colonyTradeState.phase).eq('settle');
  });

  /*
   * ⚠️ THE REGRESSION THIS FENCES. A colony whose trade income IS the draw
   * (Pluto) has no resource chips, so the commit walks straight to `awaiting`
   * — and for a flush or two after it the reveal store has not been reconciled
   * yet. Asking the COVER SCENE's staging list there («nothing staged» → «every
   * reveal confirmed») ran the whole conclusion inside that gap: the marker
   * glided across the track while the first card was still flying to the table.
   * The gate reads the batches by TRADE ID, and waits for a promised card that
   * has not arrived yet.
   */
  it('a trade whose income is a DRAW never concludes before its cards exist', async () => {
    armColonyTrade(ColonyName.PLUTO, 'red');
    detectColonyTrade(view(manifest({
      colonyName: ColonyName.PLUTO,
      tradeIncome: {benefit: ColonyBenefit.DRAW_CARDS, quantity: 2},
      colonyBonus: undefined,
      bonusRecipients: [],
    })));
    await motion.drive(runColonyTradeRewards(), 'the reward run'); // no chips at all — straight to `awaiting`
    notifyColonyTradeTrackCommitted(ColonyName.PLUTO, 1);
    await nextTick();
    // The promised cards have not been reconciled into the store yet.
    expect(colonyTradeState.phase).eq('awaiting');
    expect(colonyTradeState.glideNonce).eq(0);

    // …they arrive; still nothing may move while they are on the table.
    drawnCardsState.events.push({
      id: 91, cards: [], segments: [], takenIndices: new Set(), acking: false, dismissed: false,
      source: {type: 'colony', colonyName: ColonyName.PLUTO, trade: {tradeId: 'Triton:g3:a120', role: 'income'}},
    });
    await nextTick();
    expect(colonyTradeState.phase).eq('awaiting');
    expect(colonyTradeState.glideNonce).eq(0);

    // The player takes them → the reset is the last beat.
    drawnCardsState.events[0].dismissed = true;
    await nextTick();
    expect(colonyTradeState.phase).eq('glide');
  });

  /*
   * THE TRADE AS A WAIT (the pilot's game 600312, 2026-12-27): its own ceiling counts the player's time anew, and the wait graph beside it
   * called the same minute «overdue» — a card to discard, and no network to send the answer by. One word for both.
   */
  it('while the player\'s part of it stands the trade is no motion past its bound: it waits for them, as long as they like', async () => {
    const node = () => collectWaitNodes(1_000).find((one) => one.owner === 'colonyTrade');
    armColonyTrade(ColonyName.PLUTO, 'red');
    detectColonyTrade(view(manifest({
      colonyName: ColonyName.PLUTO, tradeIncome: {benefit: ColonyBenefit.DRAW_CARDS, quantity: 1}, colonyBonus: undefined, bonusRecipients: [],
    })));
    expect(node()?.boundMs, 'the trade plays: a bounded motion').eq(60_000);
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    drawnCardsState.events.push({
      id: 92, cards: [], segments: [], takenIndices: new Set(), acking: false, dismissed: false,
      source: {type: 'colony', colonyName: ColonyName.PLUTO, trade: {tradeId: 'Triton:g3:a120', role: 'income'}},
    });
    await nextTick();
    expect(colonyTradeState.phase).eq('awaiting');
    expect({targets: node()?.targets.map((target) => target.kind), boundMs: node()?.boundMs}).deep.eq({targets: ['player'], boundMs: undefined});
    drawnCardsState.events[0].dismissed = true;
    notifyColonyTradeTrackCommitted(ColonyName.PLUTO, 1);
    await nextTick();
    expect({targets: node()?.targets.map((target) => target.kind), boundMs: node()?.boundMs}, 'their part is over: the marker walks home').deep.eq({targets: ['motion'], boundMs: 60_000});
  });

  // (The pilot's game 600225: the marker was on its way home over the viewer's next turn, the trade said it waited for them, and with nothing in
  //  flight by its own word the level door let the claim of its workspace go under it.)
  it('…and the free turn beside it is no part of the trade: the marker still to walk home is a motion, and in flight', async () => {
    const node = () => collectWaitNodes(1_000).find((one) => one.owner === 'colonyTrade');
    const asked = (waitingFor: object) => ({...view(manifest()), waitingFor}) as unknown as PlayerViewModel;
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    await nextTick();
    expect(colonyTradeState.phase).eq('awaiting');
    noticeColonyTradeCommit(asked({type: 'or', title: 'Take your next action', options: []}));
    expect({targets: node()?.targets.map((target) => target.kind), boundMs: node()?.boundMs}).deep.eq({targets: ['motion'], boundMs: 60_000});
    noticeColonyTradeCommit(asked({type: 'card', title: 'Select a card to discard', cards: []}));
    expect({targets: node()?.targets.map((target) => target.kind), boundMs: node()?.boundMs}, 'a question of its answer').deep.eq({targets: ['player'], boundMs: undefined});
  });

  it('without the committed reset the transaction WAITS (an opponent’s discard still owes it)', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    await nextTick();
    expect(colonyTradeState.phase).eq('awaiting');
    expect(isColonyTradeInputLocked()).eq(false);
    // The reset lands via a later commit/poll → the glide starts.
    notifyColonyTradeTrackCommitted(ColonyName.TRITON, 1);
    expect(colonyTradeState.phase).eq('glide');
  });

  /*
   * THE RESET IS A FACT OF THE TRADE, NEVER A LIVE POSITION (FREEZE ZERO, CI #139 — game 67, Ceres vs MarsBot): the gate
   * read «committed track ≤ post». The bot's delayed turn built on the very tile while the fleet and the chips played,
   * the track went post → post+1, and the overwritten value said «not reset yet» for good: the colonies workspace stood
   * `committed` over the next turn's menu, every press swallowed, until a net let it go nine seconds later.
   */
  it('a reset SEEN is latched — another seat building on the tile afterwards never un-says it', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    notifyColonyTradeTrackCommitted(ColonyName.TRITON, 1);   // the reset (4 → 1), while the chips still play
    notifyColonyTradeTrackCommitted(ColonyName.TRITON, 2);   // …and the bot builds a colony on Triton
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    await nextTick();
    expect(colonyTradeState.phase, 'the reset was seen — the final beat of the marker plays').eq('glide');
  });

  it('…and the stamp of the SERVER is the reset even when no view ever showed the post position (reset and raise in one flush)', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    notifyColonyTradeTrackCommitted(ColonyName.TRITON, 2);   // the only position the page ever saw
    await nextTick();
    expect(colonyTradeState.phase, 'no stamp yet: it waits').eq('awaiting');
    noticeColonyTradeCommit(view(manifest({resetCommitted: true})));
    expect(colonyTradeState.phase, 'the stamp of THIS trade').eq('glide');
  });

  it('a stamp of ANOTHER trade is not the reset of this one', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    noticeColonyTradeCommit(view(manifest({tradeId: 'Triton:g2:a77', resetCommitted: true})));
    await nextTick();
    expect(colonyTradeState.phase).eq('awaiting');
  });

  it('a view proving the queue is PARKED on another player concludes on the bounded net', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    await nextTick();
    expect(colonyTradeState.phase).eq('awaiting');
    // The fetched view proves it: the viewer owes nothing, an opponent holds
    // the game's pending input, and the reset is still uncommitted.
    const parked = {
      colonyTradeManifest: manifest(),
      thisPlayer: {color: 'red'},
      waitingFor: undefined,
      players: [
        {color: 'red', isWaitingForInput: false},
        {color: 'blue', isWaitingForInput: true},
      ],
    } as unknown as PlayerViewModel;
    noticeColonyTradeCommit(parked);
    expect(isColonyTradeActive()).is.true; // bounded, never instant
    const unsaid = (): number => storyBookSnapshot().tally['scale:colony-track-glide']?.opened ?? 0;
    const before = unsaid();
    await motion.advance(2_800);
    // Released to the board — the waiting player's chip tells the story.
    expect(isColonyTradeActive()).is.false;
    // …and the marker that never walked home is SAID: the server puts every foreign bonus behind the reset, so a whole
    // game that comes this way is a defect of the order, not a habit of the screen.
    expect(unsaid() - before, 'the walk not shown is the book\'s').to.equal(1);
  }).timeout(6_000);

  it('the parked net DISARMS when a later view stops proving it', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    await nextTick();
    const parked = {
      colonyTradeManifest: manifest(),
      thisPlayer: {color: 'red'},
      waitingFor: undefined,
      players: [{color: 'blue', isWaitingForInput: true}],
    } as unknown as PlayerViewModel;
    noticeColonyTradeCommit(parked);
    // The next view no longer proves the park (nobody else is waited on) —
    // the transaction goes back to its ordinary reset wait.
    const idle = {
      colonyTradeManifest: manifest(),
      thisPlayer: {color: 'red'},
      waitingFor: undefined,
      players: [{color: 'blue', isWaitingForInput: false}],
    } as unknown as PlayerViewModel;
    noticeColonyTradeCommit(idle);
    await motion.advance(2_800);
    expect(isColonyTradeActive()).is.true;
    // …and the reset commit still concludes it the honest way.
    notifyColonyTradeTrackCommitted(ColonyName.TRITON, 1);
    expect(colonyTradeState.phase).eq('glide');
  }).timeout(6_000);

  it('the closing glide WAITS for the colony-bonus discard flight — the marker is the FINAL beat', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    await nextTick();
    expect(colonyTradeState.phase).eq('awaiting');
    // The chosen card is still physically leaving the hand (the disposal
    // scene is armed with this payout's own colony-bonus marker)…
    armCardDiscard({
      names: ['Algae' as CardName],
      sources: [],
      meta: {colonyBonus: {colonyName: ColonyName.TRITON, index: 1, total: 1}} as never,
    });
    await nextTick(); // the falling-edge watcher must see the armed state
    // …so the committed reset alone may not start the marker.
    notifyColonyTradeTrackCommitted(ColonyName.TRITON, 1);
    expect(colonyTradeState.phase).eq('awaiting');
    // The disposal landing (the scene unwinding) releases the final beat.
    resetCardDiscard();
    await nextTick();
    expect(colonyTradeState.phase).eq('glide');
  });

  it('a non-moving reset concludes with the confirm pulse, never an invented glide', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest({preTradeTrackPosition: 1, postTradeTrackPosition: 1})));
    await motion.drive(runColonyTradeRewards(), 'the reward run');
    await nextTick();
    expect(colonyTradeState.glideNonce).eq(0); // no false movement
    expect(colonyTradeState.phase).eq('settle');
    expect(colonyTradeState.settledCell).eq(1);
  });

  it('reveal claims: only this trade’s batches, staged ids + presented trades remembered', () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    const mine = {type: 'colony', colonyName: ColonyName.TRITON, trade: {tradeId: 'Triton:g3:a120', role: 'income'}} as const;
    const foreign = {type: 'colony', colonyName: ColonyName.TRITON, trade: {tradeId: 'Triton:g9:a999', role: 'bonus'}} as const;
    expect(colonyTradeClaimsReveal(mine)).eq(true);
    expect(colonyTradeClaimsReveal(foreign)).eq(false);
    expect(colonyTradeClaimsReveal({type: 'colony', colonyName: ColonyName.TRITON})).eq(false);

    expect(stageColonyTradeReveal(5)).eq(true);
    expect(stageColonyTradeReveal(5)).eq(false); // one claim per batch
    expect(colonyTradeState.cardScene).eq('fly');
    expect(isColonyTradeInputLocked()).eq(true); // covers own the pad
    expect(isColonyTradeRevealStaged(5)).eq(true);

    // The single-card auto-open is held until the cover reaches its pose.
    expect(colonyTradeHoldingSingleZoom(5)).eq(true);
    markColonyTradeZoomReady();
    expect(colonyTradeHoldingSingleZoom(5)).eq(false);

    abortColonyTrade();
    // The memories survive the transaction: the deck-draw can never re-grab.
    expect(isColonyTradeRevealStaged(5)).eq(true);
    expect(isPresentedTradeReveal(mine)).eq(true);
    expect(isPresentedTradeReveal(foreign)).eq(false);
  });

  it('a replayed tradeId is never presented twice (reconnect / poll safety)', () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    detectColonyTrade(view(manifest()));
    abortColonyTrade();
    armColonyTrade(ColonyName.TRITON, 'red');
    expect(detectColonyTrade(view(manifest()))).eq(undefined); // seen
    abortColonyTrade();
  });

  it('an ARMED (not yet claimed) transaction already owns its colony’s trade batches', () => {
    // The staged bot pipeline / a poll can land the reveal before the gated
    // detect ran — the deck-draw must still be excluded by the colony match.
    armColonyTrade(ColonyName.TRITON, 'red');
    expect(colonyTradeClaimsReveal(
      {type: 'colony', colonyName: ColonyName.TRITON, trade: {tradeId: 'Triton:g3:a120', role: 'income'}})).eq(true);
    expect(colonyTradeClaimsReveal(
      {type: 'colony', colonyName: ColonyName.LUNA, trade: {tradeId: 'Luna:g3:a121', role: 'income'}})).eq(false);
  });

  it('a commit that bypassed the gated detect (staged bot pipeline) still claims + kicks ONCE', async () => {
    armColonyTrade(ColonyName.TRITON, 'red');
    // The staged path: WaitingFor returned early; the buffered commit lands
    // via the shell's playerView watcher → noticeColonyTradeCommit.
    noticeColonyTradeCommit(view(manifest()));
    expect(colonyTradeState.tradeId).eq('Triton:g3:a120');
    expect(colonyTradeState.trackHold).eq(true);
    // The kick started the reward waves; a second commit observation is a no-op.
    noticeColonyTradeCommit(view(manifest()));
    await motion.advance(350); // waves settle (no anchors under JSDOM)
    expect(colonyTradeState.phase).eq('awaiting');
  });
  /*
   * STRICT SEQUENCE: the CAUSE finishes before its CONSEQUENCE starts. The
   * pre-trade advance moves the marker to the cell the reward is read at, and
   * nothing of the payout — covers, reveal, the stage's own dissolve — may
   * begin until it lands. The reported break was the reveal opening (and the
   * track's own interface evaporating) while the marker was still crossing it.
   */
  describe('colonyPayoutPending (nothing starts before the marker lands)', () => {
    it('holds through armed → advance → chips, and releases at awaiting', () => {
      armColonyTrade(ColonyName.TRITON, 'red', undefined, 1);
      // ARMED counts: the batch is claimed on a PRE-FLUSH watcher while the
      // reward run starts a tick later — a predicate that ignored this phase
      // sampled it too early and let the covers fly into the glide.
      expect(colonyPayoutPending()).to.eq(true);
      expect(colonyTrackAdvancing()).to.eq(false);

      // The claim owes an ADVANCE: the manifest reads the reward 3 cells on.
      detectColonyTrade(view(manifest({preTradeTrackPosition: 4, postTradeTrackPosition: 1})));
      // …and it is OWED from that claim, before the glide begins: a stage that heard of it only as it began had handed its
      // working area to the payout's cards already (E2E 2026-12-25 — the Unity trade's marker, on every attempt).
      expect(colonyTradeState.phase).to.eq('armed');
      expect(colonyTrackAdvancing(), 'the step is owed from the claim').to.eq(true);
      colonyTradeState.phase = 'advance';
      expect(colonyTrackAdvancing()).to.eq(true);
      expect(colonyPayoutPending()).to.eq(true);
      expect(isColonyTradeInputLocked(), 'the pad is inert while the marker travels').to.eq(true);

      finishColonyTrackAdvance();
      colonyTradeState.phase = 'chips';
      expect(colonyTrackAdvancing()).to.eq(false);
      expect(colonyPayoutPending()).to.eq(true);

      colonyTradeState.phase = 'awaiting';
      expect(colonyPayoutPending(), 'the payout may begin').to.eq(false);
    });

    it('answers false when no transaction is running (a foreign / bot trade)', () => {
      expect(colonyPayoutPending()).to.eq(false);
      expect(colonyTrackAdvancing()).to.eq(false);
    });
  });

  /*
   * THE MODAL MUST BE VEILED FROM ITS FIRST RENDER — and un-veiled for good
   * afterwards. The claim rides the layer's pre-flush watcher, which the
   * scheduler runs AFTER the shell's render (higher component uid), so a veil
   * gated on the claim leaves the modal painted for a frame: the reported flash.
   * The predicate below closes that gap, and the staged latch keeps it ONE-SHOT.
   */
  describe('colonyTradeWillDressReveal (the pre-claim veil)', () => {
    const tradeSource = {
      type: 'colony' as const,
      colonyName: ColonyName.TRITON,
      trade: {tradeId: 'Triton:g3:a120', role: 'income' as const},
    };

    it('is TRUE the instant the batch exists — before the layer has claimed it', () => {
      armColonyTrade(ColonyName.TRITON, 'red');
      detectColonyTrade(view(manifest()));
      expect(isColonyTradeRevealStaged(7)).to.eq(false);
      expect(colonyTradeWillDressReveal(7, tradeSource)).to.eq(true);
    });

    it('hands off to the staged veil the moment the scene takes the batch', () => {
      armColonyTrade(ColonyName.TRITON, 'red');
      detectColonyTrade(view(manifest()));
      stageColonyTradeReveal(7);
      // cardScene left 'idle' AND the batch is latched — both say "not mine".
      expect(colonyTradeWillDressReveal(7, tradeSource)).to.eq(false);
      expect(isColonyTradeRevealStaged(7)).to.eq(true);
    });

    it('NEVER fires again once the scene finished — the modal stays visible', () => {
      armColonyTrade(ColonyName.TRITON, 'red');
      detectColonyTrade(view(manifest()));
      stageColonyTradeReveal(7);
      setColonyTradeCardScene('frame');
      setColonyTradeCardScene('handoff');
      setColonyTradeCardScene('idle'); // the scene is done…
      expect(isColonyTradeActive()).to.eq(true); // …but the trade still waits for the takes
      // Without the staged latch this re-veiled the finished modal: cards gone,
      // input still live — "I press B and cards are taken, but I see nothing".
      expect(colonyTradeWillDressReveal(7, tradeSource)).to.eq(false);
    });

    it('never dresses a batch belonging to another transaction', () => {
      armColonyTrade(ColonyName.TRITON, 'red');
      detectColonyTrade(view(manifest()));
      const foreign = {type: 'colony' as const, colonyName: ColonyName.LUNA,
        trade: {tradeId: 'Luna:g3:a121', role: 'bonus' as const}};
      expect(colonyTradeWillDressReveal(9, foreign)).to.eq(false);
      expect(colonyTradeWillDressReveal(9, undefined)).to.eq(false);
    });

    it('stays out of the way with no live transaction / reduced motion', () => {
      expect(colonyTradeWillDressReveal(7, tradeSource)).to.eq(false); // nothing armed
      armColonyTrade(ColonyName.TRITON, 'red');
      detectColonyTrade(view(manifest()));
      colonyTradeState.reducedMotion = true;
      // Reduced motion runs no cover flight — the modal keeps its own entrance.
      expect(colonyTradeWillDressReveal(7, tradeSource)).to.eq(false);
    });
  });

  describe('the TRACK WAVE (the show step of a law) owns the moment like the glide of a trade', () => {
    it('locks the pad and empties the bar while the wave is on stage, and lets go the moment it ends', async () => {
      expect(isColonyTradeInputLocked(), 'nothing on stage').to.eq(false);
      const done = requestColonyTrackWave([{colony: ColonyName.LUNA, before: 2, after: 4}], {reduced: true});
      expect(colonyTrackWaveState.active).to.eq(true);
      expect(isColonyTradeInputLocked(), 'a wave on stage: no trade, no fold under the beat').to.eq(true);
      finishColonyTrackWave('session');
      await done;
      expect(colonyTrackWaveState.active).to.eq(false);
      expect(isColonyTradeInputLocked(), 'the wave ended: the pad belongs to the player again').to.eq(false);
    });
  });

  /*
   * WAIT GRAPH R6 — an ENDING is keyed to the RUN, never to the global `active` the next trade raises again. An old
   * trade's settle timer / parked net / advance net / reward continuation must never finish or write into a new one.
   */
  describe('wait graph R6 — every ending is keyed to the trade run', () => {
    it('an old trade’s SETTLE timer never finishes the trade armed inside its window', async () => {
      armColonyTrade(ColonyName.TRITON, 'red');
      detectColonyTrade(view(manifest({preTradeTrackPosition: 1, postTradeTrackPosition: 1})));
      await motion.drive(runColonyTradeRewards(), 'the reward run');
      await nextTick();
      expect(colonyTradeState.phase).eq('settle'); // trade A owes its settle timer
      const runA = colonyTradeRunId();
      armColonyTrade(ColonyName.LUNA, 'red'); // trade B, inside A's settle window
      expect(colonyTradeRunId()).gt(runA);
      await motion.advance(1_200); // past A's settle (260 + 640 ms)
      expect(isColonyTradeActive(), 'B is not finished by A’s timer').eq(true);
      expect(colonyTradeState.colonyName).eq(ColonyName.LUNA);
      expect(colonyTradeState.phase).eq('armed');
    }).timeout(4_000);

    it('an old trade’s PARKED net never concludes the next trade', async () => {
      armColonyTrade(ColonyName.TRITON, 'red');
      detectColonyTrade(view(manifest()));
      await motion.drive(runColonyTradeRewards(), 'the reward run');
      await nextTick();
      noticeColonyTradeCommit({
        colonyTradeManifest: manifest(),
        thisPlayer: {color: 'red'},
        waitingFor: undefined,
        players: [{color: 'red', isWaitingForInput: false}, {color: 'blue', isWaitingForInput: true}],
      } as unknown as PlayerViewModel);
      armColonyTrade(ColonyName.LUNA, 'red');
      detectColonyTrade(view(manifest({tradeId: 'Luna:g3:a200', colonyName: ColonyName.LUNA})));
      await motion.drive(runColonyTradeRewards(), 'the reward run');
      await nextTick();
      expect(colonyTradeState.phase).eq('awaiting');
      await motion.advance(2_800); // past A's 2.5 s parked net
      expect(isColonyTradeActive(), 'B still waits for ITS reset').eq(true);
      expect(colonyTradeState.tradeId).eq('Luna:g3:a200');
    }).timeout(6_000);

    it('an old run resumed after the next arm writes nothing into it, and lets go of the numbers it held', async () => {
      armColonyTrade(ColonyName.TRITON, 'red', undefined, 2); // pressed at cell 2, read at 4 — an advance leg is owed
      detectColonyTrade(view(manifest()));
      seedColonyTradeRewardHold();
      expect(heldStock('titanium')).eq(4);
      const runA = runColonyTradeRewards(); // waits on the advance leg
      expect(colonyTradeState.phase).eq('advance');
      armColonyTrade(ColonyName.LUNA, 'red'); // the arm releases A's advance await
      await runA;
      expect(colonyTradeState.colonyName).eq(ColonyName.LUNA);
      expect(colonyTradeState.phase, 'A never moved B to chips/awaiting').eq('armed');
      expect((colonyTradeDiagnostics() as {chipsDone: boolean}).chipsDone).eq(false);
      expect(heldStock('titanium'), 'A’s unflown payout snaps to committed').eq(0);
    });

    it('an old trade’s ADVANCE net never settles the next trade’s advance leg', async () => {
      armColonyTrade(ColonyName.TRITON, 'red', undefined, 2);
      detectColonyTrade(view(manifest()));
      void runColonyTradeRewards(); // A's advance net (1.8 s) is armed
      await motion.advance(1_000);
      armColonyTrade(ColonyName.LUNA, 'red', undefined, 1);
      detectColonyTrade(view(manifest({tradeId: 'Luna:g3:a200', colonyName: ColonyName.LUNA, preTradeTrackPosition: 3})));
      void runColonyTradeRewards(); // B's own advance leg starts
      await nextTick();
      expect(colonyTradeState.phase).eq('advance');
      await motion.advance(1_000); // A's net would have fired here (t = 1.8 s)
      expect(colonyTradeState.glideKind, 'B’s advance still owed').eq('advance');
      expect(colonyTradeState.phase).eq('advance');
    }).timeout(6_000);
  });

  /*
   * FLAKE ZERO Ф4 (class N) — the ADVANCE leg's net counts from the glide's real START, on the glide's own clock: counted
   * from the request (1.8 s, halved under `?motion=0.5`) it was shorter than the layer's wait for a standing track
   * before the glide, and on a slow frame the payout was read at a cell the marker had not reached.
   */
  describe('the advance leg\'s net counts from the glide\'s start', () => {
    let clock: ManualFlowClock;
    beforeEach(() => {
      // The kernel's half of the motion clock, stepped by hand (GSAP's root moves only where a row seeks it).
      clock = motion.flow;
    });
    async function startAdvance(): Promise<void> {
      armColonyTrade(ColonyName.TRITON, 'red', undefined, 2);
      detectColonyTrade(view(manifest()));
      void runColonyTradeRewards();
      await nextTick();
      expect(colonyTradeState.phase).eq('advance');
    }

    it('a leg whose marker has not left yet is not settled by a net counted from the request', async () => {
      await startAdvance();
      clock.advance(3_000);
      await nextTick();
      expect(colonyTradeState.glideKind, 'the marker still waits for its track — the leg is owed').eq('advance');
    });

    it('the glide\'s birth re-arms it on GSAP\'s clock — the wall clock no longer settles a leg in the air', async () => {
      await startAdvance();
      clock.advance(3_000);
      noteColonyTrackAdvanceGliding();
      clock.advance(20_000);
      await nextTick();
      expect(colonyTradeState.glideKind, 'a starved frame stretches the glide and its net alike').eq('advance');
      const t0 = gsap.globalTimeline.time();
      gsap.globalTimeline.time(t0 + 1.9);
      await nextTick();
      expect(colonyTradeState.glideKind, 'the glide\'s own clock ran past its net — the leg settles').eq('reset');
    });

    it('a glide that never starts ends on the ceiling', async () => {
      await startAdvance();
      clock.advance(7_700);
      expect(colonyTradeState.glideKind).eq('advance');
      clock.advance(200);
      expect(colonyTradeState.glideKind).eq('reset');
    });

    /*
     * A TRANSACTION CONCLUDED MID-GLIDE LETS ITS REWARD RUN GO (FREEZE ZERO, stage 3 — the census's unbounded waits).
     * The conclusions to the committed truth (the hold's ceiling, the transaction's own, the liveness rung) end the run
     * through `finishTrade`, which never settled the advance leg's mailbox: the reward run stayed parked on it until the
     * NEXT trade armed, and the rail rows it held stood at their pre-trade values all that while (invariant 16). The
     * glide is in the air on a page that does not paint — GSAP's clock stands, so the leg's own net never comes.
     */
    it('a transaction concluded while its advance glide is in the air lets the reward run go — and the rows it held', async () => {
      gsap.globalTimeline.pause();
      try {
        armColonyTrade(ColonyName.TRITON, 'red', undefined, 2);
        detectColonyTrade(view(manifest()));
        seedColonyTradeRewardHold();
        expect(heldStock('titanium')).eq(4);
        let resumed = false;
        void runColonyTradeRewards().then(() => {
          resumed = true;
        });
        await nextTick();
        expect(colonyTradeState.phase).eq('advance');
        noteColonyTrackAdvanceGliding();
        clock.advance(60_000);
        expect(isColonyTradeActive(), 'concluded to the committed truth').eq(false);
        for (let i = 0; i < 30; i++) {
          await Promise.resolve();
        }
        expect(resumed, 'the reward run is not parked on the leg of a transaction that is over').eq(true);
        expect(heldStock('titanium'), 'the rows it held tick to the committed truth').eq(0);
      } finally {
        gsap.globalTimeline.resume();
      }
    });
  });
});
