import {Fish} from '../../src/server/cards/base/Fish';
import {Tardigrades} from '../../src/server/cards/base/Tardigrades';
import {TechnologyDemonstration} from '../../src/server/cards/base/TechnologyDemonstration';
import {TitaniumMine} from '../../src/server/cards/base/TitaniumMine';
import {Trees} from '../../src/server/cards/base/Trees';
import {ICard} from '../../src/server/cards/ICard';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {MarsArmyMechs} from '../../src/server/cards/turmoilRedux/MarsArmyMechs';
import {Supercomputer} from '../../src/server/cards/turmoilRedux/Supercomputer';
import {Dirigibles} from '../../src/server/cards/venusNext/Dirigibles';
import {Space} from '../../src/server/boards/Space';
import {IGame} from '../../src/server/IGame';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {CardName} from '../../src/common/cards/CardName';
import {Phase} from '../../src/common/Phase';
import {TileType} from '../../src/common/TileType';
import {TestPlayer} from '../TestPlayer';
import {furnishBoard} from './previewTruth';

/**
 * THE MIDDLE OF A GAME — what an action that needs something of the table finds: a rating raised this generation, cards in
 * the hand, a production to lower, a city beside an ocean, the nomads' camp, a colony, stages passed on the Hydronetwork,
 * one action already used, a holder of every kind of resource.
 *
 * A seat alone on an empty board let twenty-two action cards of the scope never act, and the checks that walk them skipped
 * them in silence (#426). `card` — the one under test: a tableau holds one of a name.
 */
export function midGame(game: IGame, player: TestPlayer, card: ICard): void {
  game.phase = Phase.ACTION;
  player.hasIncreasedTerraformRatingThisGeneration = true;
  player.production.override({megacredits: 3, steel: 3, titanium: 3, plants: 3, energy: 3, heat: 3});
  player.heat = 20;
  const holders: ReadonlyArray<ICard> = [new Tardigrades(), new Fish(), new Dirigibles(), new Supercomputer(), new MarsArmyMechs()];
  for (const holder of holders.filter((candidate) => candidate.name !== card.name)) {
    const standing = player.tableau.get(holder.name) ?? holder;
    standing.resourceCount = Math.max(standing.resourceCount, 2);
    if (standing === holder) {
      player.playedCards.push(holder as IProjectCard);
    }
  }
  player.actionsThisGeneration.add(CardName.TARDIGRADES);
  player.cardsInHand.push(new TitaniumMine(), new TechnologyDemonstration(), new Trees());
  const settle = () => {
    game.deferredActions.runAll(() => {});
    player.popWaitingFor();
  };
  furnishBoard(game, player);
  const beside = game.board.getOceanSpaces().flatMap((space) => game.board.getAdjacentSpaces(space))
    .find((space) => space.spaceType === SpaceType.LAND && space.tile === undefined);
  if (beside !== undefined) {
    game.simpleAddTile(player, beside, {tileType: TileType.CITY});
  }
  const bare = (space: Space) => space.spaceType === SpaceType.LAND && space.tile === undefined;
  game.nomadSpace = game.board.getNonReservedLandSpaces().find((space) => bare(space) && game.board.getAdjacentSpaces(space).filter(bare).length > 2)?.id;
  game.colonies[0]?.addColony(player);
  settle();
  if (player.deltaProjectData !== undefined) {
    player.deltaProjectData.position = 4;
  }
}
