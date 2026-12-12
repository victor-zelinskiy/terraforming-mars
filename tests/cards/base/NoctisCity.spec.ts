import {expect} from 'chai';
import {NoctisCity} from '../../../src/server/cards/base/NoctisCity';
import {IGame} from '../../../src/server/IGame';
import {Resource} from '../../../src/common/Resource';
import {SpaceName} from '../../../src/common/boards/SpaceName';
import {TileType} from '../../../src/common/TileType';
import {TestPlayer} from '../../TestPlayer';
import {testGame} from '../../TestGame';
import {SpaceBonus} from '../../../src/common/boards/SpaceBonus';
import {churn, runAllActions} from '../../TestingUtils';
import {BoardName} from '../../../src/common/boards/BoardName';
import {SelectSpace} from '../../../src/server/inputs/SelectSpace';
import {cast} from '../../../src/common/utils/utils';
import {Phase} from '../../../src/common/Phase';
import {Payment} from '../../../src/common/inputs/Payment';

describe('NoctisCity', () => {
  let card: NoctisCity;
  let player: TestPlayer;
  let game: IGame;

  beforeEach(() => {
    card = new NoctisCity();
    [game, player] = testGame(2);
  });

  it('Cannot play without energy production', () => {
    expect(card.canPlay(player)).is.not.true;
  });

  it('All land spaces are available on Hellas', () => {
    // With two players, there's no solo setup, so all spaces will be available.
    const [game, player] = testGame(2, {boardName: BoardName.HELLAS});

    player.production.add(Resource.ENERGY, 1);
    const selectSpace = cast(churn(card.play(player), player), SelectSpace);
    expect(selectSpace.spaces).deep.eq(game.board.getAvailableSpacesForCity(player));
  });

  it('Should play', () => {
    player.production.add(Resource.ENERGY, 1);
    expect(card.canPlay(player)).is.true;

    card.play(player);
    expect(player.production.energy).to.eq(0);
    expect(player.production.megacredits).to.eq(3);

    const noctis = game.board.getSpaceOrThrow(SpaceName.NOCTIS_CITY);
    expect(noctis.tile?.tileType).to.eq(TileType.CITY);
  });

  /*
   * A TILE BESIDE THE RESERVED AREA CHARGES FOR A PLACEMENT NEXT TO IT (Ares), and there is no other cell to take: the
   * price is part of the card's (#406 · #407 — the engine fuzz, seed 2079950621: the play was offered, paid and half done
   * when the placement threw «Placing here costs 2 M€»).
   */
  it('Ares: the reserved area\'s own bill is asked beside the card\'s — a seat that cannot pay both is not offered the card', () => {
    const [game, player] = testGame(2, {aresExtension: true});
    game.phase = Phase.ACTION;
    player.production.add(Resource.ENERGY, 1);
    player.cardsInHand.push(card);
    const noctis = game.board.getSpaceOrThrow(SpaceName.NOCTIS_CITY);
    const beside = game.board.getAdjacentSpaces(noctis)[0];
    beside.tile = {tileType: TileType.NUCLEAR_ZONE};
    beside.adjacency = {bonus: [], cost: 2};

    player.megaCredits = 19;
    expect(player.canPlay(card), '18 for the card, 2 for the place').is.false;
    expect(card.unplayableReason(player)).deep.include({type: 'megacredits', params: ['1']});

    player.megaCredits = 20;
    expect(player.canPlay(card)).is.not.false;
    expect(card.unplayableReason(player)).is.undefined;
    player.playCard(card, {...Payment.EMPTY, megacredits: 18});
    runAllActions(game);
    expect(noctis.tile?.tileType).eq(TileType.CITY);
    expect(player.megaCredits).eq(0);
  });

  it('Can play with 0 energy on Arabia Terra when energy production space is available', () => {
    const [game2, player2] = testGame(2, {boardName: BoardName.ARABIA_TERRA});

    // energy = 0 — no Noctis space on Arabia Terra
    expect(card.canPlay(player2)).is.true;

    // Only energy-production spaces should be offered
    const selectSpace = cast(churn(card.play(player2), player2), SelectSpace);
    expect(selectSpace.spaces.every((s) => s.bonus.includes(SpaceBonus.ENERGY_PRODUCTION))).is.true;

    selectSpace.cb(selectSpace.spaces[0]);
    runAllActions(game2);

    // Net: +1 from space, -1 from card = 0; +3 MC from behavior
    expect(player2.production.energy).to.eq(0);
    expect(player2.production.megacredits).to.eq(3);
  });
});
