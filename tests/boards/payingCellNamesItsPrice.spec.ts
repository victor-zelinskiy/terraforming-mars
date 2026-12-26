import {expect} from 'chai';
import {readFileSync} from 'fs';
import {join} from 'path';
import {BoardName} from '../../src/common/boards/BoardName';
import {SpaceBonus} from '../../src/common/boards/SpaceBonus';
import {boardCellInfo} from '../../src/server/boards/BoardInformationEngine';
import {IGame} from '../../src/server/IGame';
import {Space} from '../../src/server/boards/Space';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';

/**
 * A CELL THAT SELLS ITS BONUS NAMES THE PRICE — the inspection of Hellas's South Pole said «Оплатите M€» and left the player
 * to find the 6 in the lore below it (the stand of the maps, 2026-12-26). The words carry the number, and the number is the
 * bill the board really sends.
 */
const PAYING = [
  {map: BoardName.HELLAS, bonus: SpaceBonus.OCEAN},
  {map: BoardName.VASTITAS_BOREALIS_NOVA, bonus: SpaceBonus.TEMPERATURE_4MC},
  {map: BoardName.TERRA_CIMMERIA_NOVA, bonus: SpaceBonus.COLONY},
] as const;

function ru(file: string): Record<string, string> {
  return JSON.parse(readFileSync(join(__dirname, '..', '..', 'src', 'locales', 'ru', file), 'utf-8'));
}

describe('a cell that sells its bonus names the price', () => {
  for (const {map, bonus} of PAYING) {
    it(`${map}: the words of the bonus carry the bill of the cell`, () => {
      const [game, player] = testGame(2, {boardName: map, coloniesExtension: true}) as [IGame, TestPlayer, TestPlayer];
      const cell = game.board.spaces.find((s) => s.bonus.includes(bonus));
      expect(cell, 'the paying cell').is.not.undefined;
      const bill = (game.board as unknown as {spaceCosts(space: Space, game: IGame): {megacredits: number}}).spaceCosts(cell!, game).megacredits;
      expect(bill, 'the cell does cost M€').greaterThan(0);

      const fact = boardCellInfo(player, cell!).facts.find((f) => typeof f.description === 'string' && f.description.startsWith('Pay '));
      expect(fact, 'the bonus is described').is.not.undefined;
      expect(fact!.description).contains('${0} M€');
      expect(fact!.params).deep.eq([String(bill)]);
      expect(ru('board_info.json')[fact!.description as string], 'the Russian words carry the number too').contains('${0} M€');
    });
  }

  it('a tile of the board is «тайл»: «плитка» is the word of a colony tile alone', () => {
    for (const file of ['ui.json', 'board_info.json']) {
      const wrong = Object.entries(ru(file)).filter(([en, text]) => /плит(к|ок)/i.test(text) && !/colon/i.test(en)).map(([en]) => en);
      expect(wrong, file).deep.eq([]);
    }
  });
});
