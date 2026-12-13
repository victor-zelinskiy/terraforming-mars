import {expect} from 'chai';
import {ALL_MODULE_MANIFESTS} from '../../src/server/cards/AllManifests';
import {ICard} from '../../src/server/cards/ICard';
import {IPreludeCard} from '../../src/server/cards/prelude/IPreludeCard';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {SelectColony} from '../../src/server/inputs/SelectColony';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {effectForecastForPlay} from '../../src/server/models/effectForecast';
import {CardName} from '../../src/common/cards/CardName';
import {CardType} from '../../src/common/cards/CardType';
import {GameModule} from '../../src/common/cards/GameModule';
import {PREMIUM_SCOPE_MODULES, inPremiumScope} from '../../src/common/cards/premiumScope';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {runAllActions} from '../TestingUtils';
import {Rows, cellRows, chipRows, furnishedTable, rowsOf, seatHolders, sum} from './previewTruth';

/**
 * WHAT THE PLAY SHEET SAYS IS WHAT THE PLAY DOES — every project card and prelude of the scope, PLAYED.
 *
 * `cardPlayPreviewCoverage.spec` asks whether a card HAS a preview; this one asks whether the preview is TRUE. Each card
 * is previewed and then played through the real `playCard` on one furnished table, its «where?» answered as the client
 * answers it, and every row of the rail it moved has to be accounted for by what the player was told: the sheet's chips,
 * the table's answers («Сработает»), and the facts of the chosen cell.
 *
 *  · A row that moved by more or less than was told is «shown X, paid Y» — Pioneer Settlement and Minority Refuge took
 *    2 M€ production and said nothing of it (the bottle's game 253007 found the first).
 *  · What the CELL does not decide is the SHEET's to say. A loss named only once a cell is under the cursor is learnt
 *    after the decision to play: one the card states alike on every cell offered must stand among its chips too
 *    (Immigrant City's energy and M€ production, Urbanized Area's energy).
 *
 * Where a card stops at a question of its own (a target, a branch), only what it moved before the question is judged.
 */
const SCOPE = PREMIUM_SCOPE_MODULES;

/** Cards this table cannot play to the end, or whose amount is told by another surface — each with its reason. */
const NOT_JUDGED: Partial<Record<CardName, string>> = {
  [CardName.NOCTIS_CITY]: 'its reserved cell pays 2 plants with no prompt; the staged confirm shows that cell\'s own dossier',
  [CardName.HEAD_START]: 'both gains wait for the player\'s claim, or for the end of the two bonus actions',
  [CardName.DOUBLE_DOWN]: 'no other prelude to copy on this table: it fizzles for 15 M€',
  [CardName.ECCENTRIC_SPONSOR]: 'no card in hand to play on this table: it fizzles for 15 M€',
  [CardName.LAW_SUIT]: 'nobody has taken anything from the player on this table',
  [CardName.VOTE_OF_NO_CONFIDENCE_REDUX]: 'the chair stands vacant on this table',
  [CardName.DESPERATE_MEASURES]: 'it picks a standing hazard: the prompt names no placement, and the client asks no dossier for it',
};

type Verdict = {wrong: Array<string>, late: Array<string>};

function judge(card: ICard, module: GameModule): Verdict {
  const [game, player] = furnishedTable(module);
  seatHolders(game, player, card);
  if (card.type === CardType.PRELUDE) {
    player.preludeCardsInHand = [card as IPreludeCard];
  } else {
    player.cardsInHand = [card as IProjectCard];
  }
  const preview = cardPlayPreview(player, card);
  const facts = effectForecastForPlay(player, card, preview).facts.filter((fact) => fact.recipient.kind === 'you');
  // A prelude's PRINTED PRICE its sheet does not state is the start queue's «ОПЛАТИТЬ» step, read off the card itself.
  const printed: Rows = {'stock:megacredits': Math.min(0, (card as {startingMegaCredits?: number}).startingMegaCredits ?? 0)};
  const before = rowsOf(player);
  player.playCard(card as IProjectCard);
  runAllActions(game);

  let cells: Rows = {};
  let visited = false;
  const late: Array<string> = [];
  for (let i = 0; i < 4; i++) {
    const asked = player.getWaitingFor();
    if (asked instanceof SelectSpace) {
      player.popWaitingFor();
      const bare = asked.spaces.find((s) => s.bonus.length === 0 && game.board.getAdjacentSpaces(s).every((n) => n.tile === undefined));
      const space = bare ?? asked.spaces[0];
      const {own, tile, rest} = cellRows(player, asked, space, card);
      const others = asked.spaces.filter((s) => s !== space).slice(0, 8).map((s) => cellRows(player, asked, s, card).own);
      const lossOnEveryCell = (row: string, amount: number) => amount < 0 && others.every((rows) => rows[row] === amount);
      const decided: Rows = {};
      for (const [row, amount] of Object.entries(own)) {
        if (!lossOnEveryCell(row, amount)) {
          decided[row] = amount;
        } else if (preview.branches.some((branch) => chipRows(branch.effects)[row] === undefined)) {
          late.push(`${row} ${amount}`);
        }
      }
      cells = sum(cells, tile, rest, decided);
      visited = true;
      const from = asked.tileMove?.sources.find((source) => source.to.includes(space))?.from;
      player.defer(asked.process({type: 'space', spaceId: space.id, movedFrom: from?.id}));
    } else if (asked instanceof SelectColony) {
      player.popWaitingFor();
      const colony = asked.colonies.find((c) => c.name !== ColonyName.CERES) ?? asked.colonies[0];
      player.defer(asked.process({type: 'colony', colonyName: colony.name}));
    } else {
      break;
    }
    runAllActions(game);
  }
  const stopped = player.getWaitingFor() !== undefined;
  const after = rowsOf(player);
  // (What answers the TILE is resolved by the chosen cell: the same unit, said there with its number.)
  const table = sum(...facts.filter((fact) => fact.certainty === 'exact' || (fact.certainty === 'deferred' && !visited)).map((fact) => chipRows(fact.effects)));
  const told = (preview.branches.length === 0 ? [{}] : preview.branches.map((branch) => chipRows(branch.effects)))
    .map((chips) => sum(chips, table, cells, chips['stock:megacredits'] === undefined ? printed : {}));
  const wrong = Object.keys(before).flatMap((row) => {
    const moved = after[row] - before[row];
    return told.some((rows) => (rows[row] ?? 0) === moved) || (stopped && moved === 0) ? [] :
      [`${row}: told ${told.map((rows) => rows[row] ?? 0).join(' | ')}, moved ${moved}`];
  });
  return {wrong, late};
}

describe('card-play-preview truth', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(120_000);

  it('every card of the scope moves on the rail exactly what the player was told before it', () => {
    const wrong: Array<string> = [];
    const late: Array<string> = [];
    const unplayed: Array<string> = [];
    let judged = 0;
    for (const manifest of ALL_MODULE_MANIFESTS.filter((m) => SCOPE.includes(m.module))) {
      for (const [name, entry] of Object.entries({...manifest.projectCards, ...manifest.preludeCards})) {
        if (!inPremiumScope({module: manifest.module, name}, SCOPE) || NOT_JUDGED[name as CardName] !== undefined) {
          continue;
        }
        const card = new (entry as {Factory: new () => ICard}).Factory();
        try {
          const verdict = judge(card, manifest.module);
          judged++;
          wrong.push(...verdict.wrong.map((row) => `${name} — ${row}`));
          late.push(...verdict.late.map((row) => `${name} — ${row}`));
        } catch (error) {
          unplayed.push(`${name}: ${(error as Error).message}`);
        }
      }
    }
    expect({
      'told one number, moved another': wrong,
      'a fixed loss the play sheet is silent about, learnt on the cell': late,
      'this table cannot play it (a hole in the check)': unplayed,
    }).to.deep.eq({
      'told one number, moved another': [],
      'a fixed loss the play sheet is silent about, learnt on the cell': [],
      'this table cannot play it (a hole in the check)': [],
    });
    expect(judged, 'the sweep is not vacuous').to.be.greaterThan(580);
  });
});
