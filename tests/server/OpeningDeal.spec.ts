import {expect} from 'chai';
import {Game} from '../../src/server/Game';
import {GameOptions} from '../../src/server/game/GameOptions';
import {IGame} from '../../src/server/IGame';
import {SelectInitialCards} from '../../src/server/inputs/SelectInitialCards';
import {tableStandsDead} from '../../src/server/liveness/TableLiveness';
import {TestPlayer} from '../TestPlayer';

/*
 * EVERY SEAT IS DEALT AN OPENING. A seat with no corporation to choose from is never asked — and the opening waits
 * for every seat, so a table whose corporations ran out stood dead from its first minute: nobody was asked, and
 * nothing ever moved (found by the engine fuzz — the product's table of the second config space: five players of
 * the test mode, which deals eight corporations a seat; version 2, seed 950170).
 *
 * The number each seat is dealt is the deck's to say, never only the option's.
 */
describe('the opening deal — every seat is dealt one', () => {
  function table(seats: number, options: Partial<GameOptions>): {game: IGame, players: Array<TestPlayer>} {
    const makers = [TestPlayer.BLUE, TestPlayer.RED, TestPlayer.GREEN, TestPlayer.YELLOW, TestPlayer.BLACK, TestPlayer.PURPLE];
    const players = makers.slice(0, seats).map((maker, i) => maker.newPlayer({name: `seat${i + 1}`}));
    return {game: Game.newInstance('game-opening', players, players[0], 'spectator-opening', options, 0.42), players};
  }

  const TABLES: ReadonlyArray<[string, number, Partial<GameOptions>]> = [
    ['six seats and no expansion at all — ten corporations for six', 6, {corporateEra: false}],
    ['six seats of the base game', 6, {}],
    ['five seats of the test mode — eight corporations a seat', 5, {testMode: true, preludeExtension: true, prelude2Expansion: true}],
    ['six seats of the test mode with no expansion at all', 6, {testMode: true, corporateEra: false}],
    ['six seats of the test mode — ten preludes a seat', 6, {testMode: true, preludeExtension: true, coloniesExtension: true, venusNextExtension: true}],
  ];
  for (const [what, seats, options] of TABLES) {
    it(`${what}: everybody is asked, over as many as each other, and the game starts`, () => {
      const {game, players} = table(seats, options);
      const dealt = players.map((player) => player.dealtCorporationCards.length);
      expect(Math.min(...dealt), `corporations dealt: ${dealt.join(', ')}`).to.be.greaterThan(0);
      expect(new Set(dealt).size, `every seat as many: ${dealt.join(', ')}`).to.eq(1);
      const preludes = players.map((player) => player.dealtPreludeCards.length);
      expect(new Set(preludes).size, `preludes, every seat as many: ${preludes.join(', ')}`).to.eq(1);
      if (options.preludeExtension === true) {
        expect(preludes[0], 'two preludes are chosen').to.be.at.least(2);
      }

      for (const player of players) {
        const prompt = player.getWaitingFor();
        expect(prompt, `${player.name} is asked`).instanceOf(SelectInitialCards);
        const picks = [player.dealtCorporationCards.slice(0, 1), ...(options.preludeExtension === true ? [player.dealtPreludeCards.slice(0, 2)] : []), []];
        player.process({type: 'initialCards', responses: picks.map((cards) => ({type: 'card', cards: cards.map((card) => card.name)}))});
      }
      expect(tableStandsDead(game), 'the table is alive once everybody has chosen').to.eq(false);
      for (const player of players) {
        expect(player.getWaitingFor(), `${player.name} plays the corporation`).not.to.eq(undefined);
      }
    });
  }

  it('where the deck has enough, nothing changes: two each, and eight each in the test mode', () => {
    expect(table(3, {}).players.map((player) => player.dealtCorporationCards.length)).to.deep.eq([2, 2, 2]);
    const test = table(2, {testMode: true, preludeExtension: true, venusNextExtension: true, coloniesExtension: true});
    expect(test.players.map((player) => player.dealtCorporationCards.length)).to.deep.eq([8, 8]);
    expect(test.players.map((player) => player.dealtPreludeCards.length)).to.deep.eq([10, 10]);
  });

  it('a table the deck cannot give one corporation a seat is refused when it is made — never started dead', () => {
    expect(() => table(2, {customCorporationsList: [], bannedCards: allCorporations()})).to.throw(/corporation/);
  });

  /** Every corporation the deck could hold, banned (the only way a real table's deck could be this short). */
  function allCorporations(): GameOptions['bannedCards'] {
    const {game, players} = table(2, {});
    return [...game.corporationDeck.drawPile, ...players.flatMap((player) => player.dealtCorporationCards)].map((card) => card.name);
  }
});
