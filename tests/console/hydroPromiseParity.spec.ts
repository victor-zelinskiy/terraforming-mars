import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {Tag} from '../../src/common/cards/Tag';
import {PlayerViewModel} from '../../src/common/models/PlayerModel';
import {Birds} from '../../src/server/cards/base/Birds';
import {DeltaWorks} from '../../src/server/cards/delta/DeltaWorks';
import {ModularFloodgates} from '../../src/server/cards/delta/ModularFloodgates';
import {DELTA_TRACK_TAGS, DeltaProjectExpansion, VP2_POSITION} from '../../src/server/delta/DeltaProjectExpansion';
import {Server} from '../../src/server/models/ServerModel';
import {HYDRO_STAGES, hydroStageNeedsChoice} from '../../src/client/components/hydronetwork/hydroStages';
import {deltaRewardPreviewView} from '../../src/client/console/hydroFlow/deltaRewardEntry';
import {hydroPriceMoves} from '../../src/client/console/hydroMarker/hydroPriceMoves';
import {hydroRewardTransfers} from '../../src/client/console/hydroMarker/hydroRewardTransfers';
import {verifyRailReward} from '../../src/client/console/resourceTransfer/railReward';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {fakeCard, runAllActions} from '../TestingUtils';

/*
 * WHAT THE HYDRONETWORK SAYS IS WHAT IT PAYS — every stage, every choice, on the real engine (the owner's requirement of
 * 2026-12-11: «показано X, заплачено Y» is found by OUR passes, never in their games). The client draws «Вы получите»
 * from a table of its own (`HYDRO_STAGES`, `buildRewardView`), the engine pays from a switch of its own: here each
 * stage is landed on for real and the promise the marker would fly is held to the two views — the marker's own check
 * (`checkHydroPromise`), over the whole track.
 */
describe('the Hydronetwork\'s promise is its payout — every stage, every choice', () => {
  const viewOf = (p: TestPlayer): PlayerViewModel => JSON.parse(JSON.stringify(Server.getPlayerModel(p))) as PlayerViewModel;

  /** A seat one step before `position`: every track tag once, TWO plant-counting tags more (a printed one and a wild). */
  function beforeStage(position: number): {player: TestPlayer, land: (answer: {rewardChoice?: number, selectedCard?: CardName}) => void} {
    const [game, player] = testGame(2, {deltaProjectExpansion: true});
    player.playedCards.push(
      fakeCard({tags: DELTA_TRACK_TAGS.filter((t) => t !== undefined)}), fakeCard({tags: [Tag.PLANT]}), fakeCard({tags: [Tag.WILD]}));
    const birds = new Birds();
    birds.resourceCount = 1;
    player.playedCards.push(birds);
    player.energy = 5;
    player.plants = 4;
    player.steel = 3;
    player.deltaProjectData!.position = position - 1;
    return {player, land: (answer) => {
      DeltaProjectExpansion.advance(player, 1, undefined, {answers: [{position, ...answer}]});
      runAllActions(game);
    }};
  }

  let compared = 0;
  for (const stage of HYDRO_STAGES.filter((s) => s.rewardOptions.length > 0)) {
    for (const rewardChoice of hydroStageNeedsChoice(stage) ? [0, 1] : [undefined]) {
      it(`stage ${stage.position} — ${stage.nameKey}${rewardChoice === undefined ? '' : ` · choice ${rewardChoice}`}`, () => {
        const {player, land} = beforeStage(stage.position);
        const selectedCard = stage.followUp === 'add-animals' ? CardName.BIRDS : undefined;
        const before = viewOf(player);
        const promise = hydroRewardTransfers(deltaRewardPreviewView({position: stage.position, rewardChoice, selectedCard}, before)!);
        land({rewardChoice, selectedCard});
        const after = viewOf(player);
        expect(player.deltaProjectData!.position, 'the stage was landed on').eq(stage.position);
        const verdict = verifyRailReward({cause: promise, reactions: [], known: {'stock:energy': -1}}, before, after);
        expect(verdict.mismatches, promise.map((s) => `${s.channel}:${s.resource} +${s.amount}`).join(', ')).deep.eq([]);
        compared += promise.length;
      });
    }
  }

  /*
   * THE PRICE IS READ OFF THE ROW IT LEAVES (#594 — CI's player, game 357001): the steel stored on Modular Floodgates pays a move as the stock's steel
   * does, and leaves the CARD. A copied «+1 steel on this card» beside it nets to nothing, and the promise read «expected +1, applied +0».
   */
  describe('a move paid with the steel of Modular Floodgates', () => {
    const PRICE = {spend: 1, steel: 0, cardSteel: 1};
    function paidByTheCard(position: number, answer: {rewardChoice?: number, selectedCard?: CardName}) {
      const {player} = beforeStage(position);
      const floodgates = new ModularFloodgates();
      floodgates.resourceCount = 2;
      player.playedCards.push(new DeltaWorks(), floodgates);
      player.actionsThisGeneration.add(CardName.MODULAR_FLOODGATES);
      // (Nobody can be blockaded: the copied action is its first variant, and asks nothing.)
      player.opponents[0].deltaProjectData!.position = VP2_POSITION;
      const before = viewOf(player);
      DeltaProjectExpansion.advance(player, 1, undefined, {payment: {energy: 0, steel: 0, cardSteel: 1}, answers: [{position, ...answer}]});
      runAllActions(player.game);
      expect(player.deltaProjectData!.position, 'the stage was landed on').eq(position);
      return {before, after: viewOf(player), floodgates};
    }

    it('stage 7 copies «+1 steel on this card»: the card stands where it stood, and the promise is kept', () => {
      const {before, after, floodgates} = paidByTheCard(7, {selectedCard: CardName.MODULAR_FLOODGATES});
      expect(floodgates.resourceCount, 'one paid, one stored').eq(2);
      const cause = [{channel: 'card-resource' as const, resource: 'steel', amount: 1, targetCard: CardName.MODULAR_FLOODGATES}];
      expect(verifyRailReward({cause, reactions: [], known: hydroPriceMoves(PRICE)}, before, after).mismatches).deep.eq([]);
      expect(verifyRailReward({cause, reactions: [], known: {'stock:steel': -1}}, before, after).mismatches, 'read as the stock\'s it is the field\'s line')
        .deep.eq(['card-resource:steel@Modular Floodgates: expected +1, applied +0']);
    });

    it('stage 1 pays two steel: the stock gains both', () => {
      const {before, after} = paidByTheCard(1, {rewardChoice: 0});
      const cause = hydroRewardTransfers(deltaRewardPreviewView({position: 1, rewardChoice: 0}, before)!);
      expect(verifyRailReward({cause, reactions: [], known: hydroPriceMoves(PRICE)}, before, after).mismatches).deep.eq([]);
    });

    it('each row of a mixed price is its own; what is not paid is no row', () => {
      expect(hydroPriceMoves({spend: 6, steel: 2, cardSteel: 1}))
        .deep.eq({'stock:energy': -3, 'stock:steel': -2, 'card-resource:steel@Modular Floodgates': -1});
      expect(hydroPriceMoves({spend: 0})).deep.eq({});
      expect(hydroPriceMoves({spend: 2})).deep.eq({'stock:energy': -2});
    });
  });

  it('the sweep is not blind: it compared a real promise on seven stages at least', () => {
    expect(compared).to.be.at.least(7);
  });
});
