import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {Tag} from '../../src/common/cards/Tag';
import {PlayerViewModel} from '../../src/common/models/PlayerModel';
import {Birds} from '../../src/server/cards/base/Birds';
import {DELTA_TRACK_TAGS, DeltaProjectExpansion} from '../../src/server/delta/DeltaProjectExpansion';
import {Server} from '../../src/server/models/ServerModel';
import {HYDRO_STAGES, hydroStageNeedsChoice} from '../../src/client/components/hydronetwork/hydroStages';
import {deltaRewardPreviewView} from '../../src/client/console/hydroFlow/deltaRewardEntry';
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

  it('the sweep is not blind: it compared a real promise on seven stages at least', () => {
    expect(compared).to.be.at.least(7);
  });
});
