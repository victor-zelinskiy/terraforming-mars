import {expect} from 'chai';
import {computed, watch} from 'vue';
import {ColonyName} from '@/common/colonies/ColonyName';
import {
  bonusDiscardOfBatch, bonusDiscardOwnsBatch, bonusDiscardStep, bonusZones, segmentlessZoneBatch,
  BONUS_DISCARD_LABEL, BONUS_DISCARD_LOCKED_REASON,
} from '@/client/console/colonyTrade/colonyBonusDiscardStep';
import {
  drawnCardsState, currentRevealEvent, holdRevealForFollowUp, isRevealHeldForFollowUp,
  markAllTaken, markCardTaken, releaseRevealFollowUp, takeLastOfBatch,
} from '@/client/components/drawnCards/drawnCardsState';

/*
 * PLUTO'S PAYOUT CLOSES INSIDE THE REVEAL MODAL, ONE COLONY AT A TIME.
 *
 * The colony bonus pays "draw 1, then discard 1", and by the rules each colony
 * resolves separately and in FULL before the next is revealed — a player with
 * three cubes answers three payouts in a row and must never see all three cards
 * before choosing what to throw away. The modal shows that as one zone per
 * colony (exactly one live) and hosts each discard under the card it belongs to,
 * instead of letting it arrive as a detached prompt.
 *
 * Guarded here: the zone layout and the step derivation (both shared by the
 * modal and the command bar, so they can never disagree) and the follow-up HOLD
 * that keeps a fully taken batch on screen until the player takes that step.
 */
describe('the colony bonus sequence', () => {
  const meta = (index: number, total: number) => ({colonyName: ColonyName.PLUTO, index, total});

  describe('bonusZones — one zone per colony, exactly one live', () => {
    it('is empty without the marker (an ordinary reveal has no sequence)', () => {
      expect(bonusZones(undefined)).to.deep.eq([]);
    });

    it('a single cube is a single ACTIVE zone (the ordinary case is unchanged)', () => {
      expect(bonusZones(meta(1, 1))).to.deep.eq([{index: 1, total: 1, state: 'active'}]);
    });

    it('lays the whole sequence out: earlier done, current active, later waiting', () => {
      // The rules resolve one colony at a time, so the later zones cannot show a
      // card — the server has not drawn it yet. They are placeholders.
      expect(bonusZones(meta(2, 3))).to.deep.eq([
        {index: 1, total: 3, state: 'done'},
        {index: 2, total: 3, state: 'active'},
        {index: 3, total: 3, state: 'sealed'},
      ]);
    });

    it('the last colony leaves nothing waiting behind it', () => {
      const zones = bonusZones(meta(3, 3));
      expect(zones.map((z) => z.state)).to.deep.eq(['done', 'done', 'active']);
    });

    it('clamps a degenerate marker instead of rendering a broken strip', () => {
      expect(bonusZones(meta(0, 0))).to.deep.eq([{index: 1, total: 1, state: 'active'}]);
      expect(bonusZones(meta(9, 2)).map((z) => z.state)).to.deep.eq(['done', 'active']);
    });
  });

  describe('bonusDiscardStep — the step that closes ONE colony', () => {
    it('is absent unless the server marked the prompt', () => {
      expect(bonusDiscardStep(undefined, 0)).to.eq(undefined);
    });

    it('stays LOCKED, with an honest reason, while any card is untaken', () => {
      const step = bonusDiscardStep(meta(1, 3), 2);
      expect(step?.ready).to.eq(false);
      expect(step?.lockedReason).to.eq(BONUS_DISCARD_LOCKED_REASON);
    });

    it('unlocks only when everything on the table has been taken', () => {
      // On the trade's first payout that includes the trade income, not just
      // the bonus card — you take what you were given before choosing.
      expect(bonusDiscardStep(meta(1, 3), 1)?.ready).to.eq(false);
      const ready = bonusDiscardStep(meta(1, 3), 0);
      expect(ready?.ready).to.eq(true);
      expect(ready?.lockedReason).to.eq('');
    });

    it('is ALWAYS singular — one colony, one card, never a merged discard', () => {
      expect(bonusDiscardStep(meta(1, 1), 0)?.label).to.eq(BONUS_DISCARD_LABEL);
      expect(bonusDiscardStep(meta(2, 4), 0)?.label).to.eq(BONUS_DISCARD_LABEL);
    });

    it('carries its place in the sequence for the zone caption', () => {
      const step = bonusDiscardStep(meta(2, 3), 0);
      expect(step?.index).to.eq(2);
      expect(step?.total).to.eq(3);
    });
  });

  describe('the follow-up hold', () => {
    beforeEach(() => {
      releaseRevealFollowUp();
      drawnCardsState.events.splice(0, drawnCardsState.events.length);
      drawnCardsState.events.push({
        id: 77,
        cards: [{name: 'A'}, {name: 'B'}],
        takenIndices: new Set<number>(),
      } as never);
    });
    afterEach(() => {
      releaseRevealFollowUp();
      drawnCardsState.events.splice(0, drawnCardsState.events.length);
    });

    it('keeps a FULLY TAKEN batch current, so the modal can host its last step', () => {
      markAllTaken(77);
      // Without the hold the batch drops out and the modal unmounts — which is
      // exactly how the discard used to escape into a prompt of its own.
      expect(currentRevealEvent()).to.eq(undefined);

      holdRevealForFollowUp(77);
      expect(currentRevealEvent()?.id).to.eq(77);
      expect(isRevealHeldForFollowUp(77)).to.eq(true);
    });

    it('releases on the player taking the step (the only way out of the modal)', () => {
      markAllTaken(77);
      holdRevealForFollowUp(77);
      releaseRevealFollowUp();
      expect(isRevealHeldForFollowUp(77)).to.eq(false);
      expect(currentRevealEvent()).to.eq(undefined);
    });

    it('does not change an ordinary payout: untaken cards keep it current anyway', () => {
      markCardTaken(77, 0);
      expect(currentRevealEvent()?.id).to.eq(77);
      expect(isRevealHeldForFollowUp(77)).to.eq(false);
    });

    it('is an edge every cache sees: a value read before the hold is not kept after it', () => {
      const current = computed(() => currentRevealEvent()?.id);
      markAllTaken(77);
      expect(current.value, 'read between the take and the hold').to.eq(undefined);
      holdRevealForFollowUp(77);
      expect(current.value, 'the hold is said to whoever cached the answer').to.eq(77);
      releaseRevealFollowUp();
      expect(current.value, 'and so is its release').to.eq(undefined);
    });

    it('the last take leaves no moment without the batch, whoever listens', () => {
      const seen: Array<number | undefined> = [];
      const stop = watch(() => currentRevealEvent()?.id, (id) => seen.push(id), {flush: 'sync'});
      takeLastOfBatch(77);
      stop();
      expect(seen, 'nobody was told the batch had gone').to.deep.eq([]);
      expect(currentRevealEvent()?.id).to.eq(77);
      expect(currentRevealEvent()?.takenIndices.size).to.eq(2);
    });

    it('holds only the batch it was asked to hold', () => {
      markAllTaken(77);
      holdRevealForFollowUp(999);
      expect(currentRevealEvent()).to.eq(undefined);
      expect(isRevealHeldForFollowUp(undefined)).to.eq(false);
    });
  });

  /*
   * THE OUT-OF-TRADE OWNER BONUS (ProductiveOutpost / Yvonne pay Pluto's
   * «draw 1, then discard 1» outside any trade window): the batch has NO
   * trade segments, but the discard marker + the batch's own colony source
   * prove its one card belongs to the zone. Without this the card rendered
   * as a bare strip slot BESIDE its own zone and the cardless active zone
   * showed the taken-✓ socket — «уже забрано» over an untaken card.
   */
  describe('segmentlessZoneBatch — the out-of-trade owner bonus', () => {
    const meta = {colonyName: ColonyName.PLUTO, index: 1, total: 1};
    const plutoSource = {type: 'colony' as const, colonyName: ColonyName.PLUTO};

    it('claims the one-card colony batch whose source names the marker\'s colony', () => {
      expect(segmentlessZoneBatch(plutoSource, undefined, meta, 1)).to.eq(true);
    });

    it('never claims without the discard marker (an ordinary colony draw — Miranda)', () => {
      expect(segmentlessZoneBatch(plutoSource, undefined, undefined, 1)).to.eq(false);
    });

    it('never overrides a segment-driven split (a merged trade batch)', () => {
      expect(segmentlessZoneBatch(plutoSource, [{role: 'bonus', count: 1}], meta, 1)).to.eq(false);
    });

    it('never claims a foreign colony\'s draw or a non-colony source', () => {
      expect(segmentlessZoneBatch({type: 'colony', colonyName: ColonyName.TRITON}, undefined, meta, 1)).to.eq(false);
      expect(segmentlessZoneBatch({type: 'deck'} as never, undefined, meta, 1)).to.eq(false);
      expect(segmentlessZoneBatch(undefined, undefined, meta, 1)).to.eq(false);
    });

    it('never claims a multi-card batch (the rules draw exactly one per cube)', () => {
      expect(segmentlessZoneBatch(plutoSource, undefined, meta, 2)).to.eq(false);
      expect(segmentlessZoneBatch(plutoSource, undefined, meta, 0)).to.eq(false);
    });
  });

  /*
   * THE MARKER IS THE SERVER'S PROMPT; THE BATCH IS THE SCREEN — and only the
   * colony's own payout makes them one thing.
   *
   * A foreign trade's discard marker can stand while the viewer works through a
   * reveal of their OWN (a card action's draw). Read unscoped, that batch grew a
   * closing «сбросить карту» step it did not owe, rendered zones for somebody
   * else's colony — and, because the take path reads «a discard is owed» as
   * «this batch is not finished», HELD ITSELF OPEN on its own last card: never
   * released, never acked, no way back.
   */
  describe('bonusDiscardOwnsBatch — whose payout is on the table', () => {
    const marker = {colonyName: ColonyName.PLUTO, index: 1, total: 1};

    it('owns the colony\'s own batch, trade-stamped or not', () => {
      expect(bonusDiscardOwnsBatch(marker, {type: 'colony', colonyName: ColonyName.PLUTO})).to.eq(true);
      expect(bonusDiscardOwnsBatch(marker, {
        type: 'colony', colonyName: ColonyName.PLUTO, trade: {tradeId: 'Pluto:g3:a10', role: 'bonus'},
      })).to.eq(true);
      // …and a merged payout's income half is the same delivery.
      expect(bonusDiscardOwnsBatch(marker, {
        type: 'colony', colonyName: ColonyName.PLUTO, trade: {tradeId: 'Pluto:g3:a10', role: 'income'},
      })).to.eq(true);
    });

    it('DISOWNS the viewer\'s own card draw standing in front of it', () => {
      expect(bonusDiscardOwnsBatch(marker, {type: 'card', cardName: 'Restricted Area'} as never)).to.eq(false);
    });

    it('disowns another colony\'s batch', () => {
      expect(bonusDiscardOwnsBatch(marker, {type: 'colony', colonyName: ColonyName.MIRANDA})).to.eq(false);
    });

    it('owns nothing without a marker (an ordinary reveal has no closing step)', () => {
      expect(bonusDiscardOwnsBatch(undefined, {type: 'colony', colonyName: ColonyName.PLUTO})).to.eq(false);
      expect(bonusDiscardOwnsBatch(undefined, undefined)).to.eq(false);
    });

    /*
     * TWO BATCHES OF ONE COLONY: the cards of a settlement on Pluto still stood on the table when a rival traded there, and the owner's bonus
     * came with its discard. By the colony's name alone the marker claimed the older batch: an empty «БОНУС ВЛАДЕЛЬЦА» place grew beside its
     * two cards, the row it was solved for broke in two, and the cards lost half of themselves (the gallery of the questions, 2026-12-25).
     */
    it('…and of two batches of one colony it closes the one the SERVER sealed by it', () => {
      const source = {type: 'colony' as const, colonyName: ColonyName.PLUTO};
      const settled = {};
      const bonus = {pendingAnswer: {kind: 'discard' as const, colony: ColonyName.PLUTO, ordinal: {index: 1, total: 1}}};
      expect(bonusDiscardOfBatch(marker, source, settled, [settled, bonus]), 'the settlement\'s own cards').to.eq(undefined);
      expect(bonusDiscardOfBatch(marker, source, bonus, [settled, bonus]), 'the owner\'s bonus').to.eq(marker);
      expect(bonusDiscardOfBatch(marker, source, settled, [settled]), 'nobody else is sealed by it: the step stays reachable').to.eq(marker);
      const other = {pendingAnswer: {kind: 'discard' as const, card: 'Mars University' as never}};
      expect(bonusDiscardOfBatch(marker, source, settled, [settled, other]), 'another discard is no claim to this one').to.eq(marker);
      expect(bonusDiscardOfBatch(marker, {type: 'colony', colonyName: ColonyName.MIRANDA}, bonus, [bonus]), 'another colony\'s cards').to.eq(undefined);
    });

    it('a batch with NO source cannot be disowned — the step stays reachable', () => {
      // Nothing to judge it by, and the alternative is stranding the player
      // with a mandatory discard and no door to it.
      expect(bonusDiscardOwnsBatch(marker, undefined)).to.eq(true);
    });
  });
});
