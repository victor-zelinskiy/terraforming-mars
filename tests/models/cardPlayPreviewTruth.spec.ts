import {expect} from 'chai';
import {ALL_MODULE_MANIFESTS} from '../../src/server/cards/AllManifests';
import {NET_PHASE} from '../../src/server/cards/actionPreviews';
import {Ants} from '../../src/server/cards/base/Ants';
import {Fish} from '../../src/server/cards/base/Fish';
import {Tardigrades} from '../../src/server/cards/base/Tardigrades';
import {ICard} from '../../src/server/cards/ICard';
import {IPreludeCard} from '../../src/server/cards/prelude/IPreludeCard';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {boardCellPreview} from '../../src/server/boards/BoardInformationEngine';
import {Space} from '../../src/server/boards/Space';
import {IGame} from '../../src/server/IGame';
import {SelectColony} from '../../src/server/inputs/SelectColony';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {effectForecastForPlay} from '../../src/server/models/effectForecast';
import {BoardPlacementKind} from '../../src/common/boards/BoardInformationFacts';
import {SpaceBonus} from '../../src/common/boards/SpaceBonus';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {CardName} from '../../src/common/cards/CardName';
import {CardType} from '../../src/common/cards/CardType';
import {GameModule} from '../../src/common/cards/GameModule';
import {PREMIUM_SCOPE_MODULES, inPremiumScope} from '../../src/common/cards/premiumScope';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {ActionEffect} from '../../src/common/models/ActionPreviewModel';
import {Phase} from '../../src/common/Phase';
import {ALL_RESOURCES} from '../../src/common/Resource';
import {TileType} from '../../src/common/TileType';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {runAllActions, setOxygenLevel, setTemperature, setVenusScaleLevel} from '../TestingUtils';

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
const RAIL: ReadonlySet<string> = new Set([...ALL_RESOURCES, 'tr']);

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

type Rows = Record<string, number>;

function rowsOf(player: TestPlayer): Rows {
  const rows: Rows = {'stock:tr': player.terraformRating};
  for (const resource of ALL_RESOURCES) {
    rows[`stock:${resource}`] = player.stock[resource];
    rows[`production:${resource}`] = player.production[resource];
  }
  return rows;
}

function sum(...parts: ReadonlyArray<Rows>): Rows {
  const out: Rows = {};
  for (const part of parts) {
    for (const [row, amount] of Object.entries(part)) {
      out[row] = (out[row] ?? 0) + amount;
    }
  }
  return out;
}

/** The rail moves a list of chips states. A struck chip grants nothing; the closing «Net» restates the chips before it. */
function chipRows(effects: ReadonlyArray<ActionEffect> | undefined): Rows {
  return sum(...(effects ?? [])
    .filter((e) => RAIL.has(e.icon) && e.unit === undefined && e.vetoed === undefined && e.phase !== NET_PHASE)
    .map((e) => ({[`${e.note === 'production' ? 'production' : 'stock'}:${e.icon}`]: e.direction === 'cost' ? -e.amount : e.amount})));
}

/** The rail moves the dossier of `space` states: the card's OWN facts apart from the cell's and the table's. */
function cellRows(player: TestPlayer, ask: SelectSpace, space: Space, card: ICard): {own: Rows, rest: Rows} {
  const from = ask.tileMove?.sources.find((source) => source.to.includes(space))?.from;
  const told = boardCellPreview(player, space, (ask.placementType ?? 'land') as BoardPlacementKind, {
    tileType: ask.tileType, sourceCard: ask.sourceCard, placementEffect: ask.placementEffect,
    printedBonusMultiplier: ask.printedBonusMultiplier, movedFrom: from,
  });
  const own: Array<Rows> = [];
  const rest: Array<Rows> = [];
  for (const fact of [...told.immediateFacts, ...told.costFacts, ...told.warningFacts]) {
    const delta = fact.delta;
    if (fact.recipient.kind !== 'current-player' || delta === undefined || !RAIL.has(delta.icon) || delta.unit !== undefined) {
      continue;
    }
    const row = {[`${delta.production === true ? 'production' : 'stock'}:${delta.icon}`]: delta.direction === 'cost' ? -delta.amount : delta.amount};
    // (The card's own word about the cell — `placementPreviews.baseFact` names the fact by it.)
    const ofTheCard = fact.category === 'card-trigger' && fact.id.startsWith(`card-${card.name}-`) && fact.reaction !== true;
    (ofTheCard ? own : rest).push(row);
  }
  return {own: sum(...own), rest: sum(...rest)};
}

/** A table every card finds something on: two cities with a free cell between them, a greenery, an ocean, holders. */
function furnishedTable(module: GameModule): [IGame, TestPlayer] {
  const [game, player, rival] = testGame(2, {
    coloniesExtension: true, venusNextExtension: true, preludeExtension: true, prelude2Expansion: true, promoCardsOption: true,
    aresExtension: module === 'ares',
    turmoilReduxExpansion: module === 'turmoilRedux' || module === 'turmoil' || module === 'prelude2',
    // (Colonies whose settlement pays nothing on the rail.)
    customColoniesList: [ColonyName.PLUTO, ColonyName.TITAN, ColonyName.ENCELADUS, ColonyName.MIRANDA, ColonyName.CERES],
  });
  game.phase = Phase.ACTION;
  player.popWaitingFor();
  // Away from every bonus step of the scales.
  setTemperature(game, -14);
  setOxygenLevel(game, 2);
  setVenusScaleLevel(game, 18);
  const board = game.board;
  const free = (space: Space) => space.spaceType === SpaceType.LAND && space.tile === undefined;
  const ore = (space: Space) => free(space) && (space.bonus.includes(SpaceBonus.STEEL) || space.bonus.includes(SpaceBonus.TITANIUM));
  const between = board.spaces.find((space) => free(space) && space.bonus.length === 0 && board.getAdjacentSpaces(space).filter(free).length >= 5)!;
  const around = board.getAdjacentSpaces(between).filter(free);
  const [west, east] = around.flatMap((a) => around.filter((b) => a !== b && !board.getAdjacentSpaces(a).includes(b)).map((b) => [a, b]))[0];
  game.simpleAddTile(player, west, {tileType: TileType.CITY});
  game.simpleAddTile(player, east, {tileType: TileType.CITY});
  game.simpleAddTile(player, around.find(free)!, {tileType: TileType.GREENERY});
  // …and a tile of the player's beside a cell of ore (the Mining cards).
  const beside = board.spaces.filter(ore).flatMap((space) => board.getAdjacentSpaces(space)).find((space) => free(space) && !around.includes(space) && space !== between)!;
  game.simpleAddTile(player, beside, {tileType: TileType.GREENERY});
  const oceans = board.spaces.filter((space) => space.spaceType === SpaceType.OCEAN && space.tile === undefined);
  game.simpleAddTile(player, oceans[oceans.length - 1], {tileType: TileType.OCEAN});
  for (const p of [player, rival]) {
    p.stock.override({megacredits: 60, steel: 60, titanium: 60, plants: 60, energy: 60, heat: 60});
    p.production.override({megacredits: 10, steel: 10, titanium: 10, plants: 10, energy: 10, heat: 10});
    p.setTerraformRating(30);
  }
  return [game, player];
}

/** Holders of resources on both sides, minus the card about to be played (a card stands on a table once). */
function seatHolders(game: IGame, player: TestPlayer, card: ICard): void {
  for (const holder of [new Tardigrades(), new Fish()]) {
    if (holder.name !== card.name) {
      holder.resourceCount = 3;
      player.playedCards.push(holder);
    }
  }
  if (card.name !== CardName.ANTS) {
    game.players[1].playedCards.push(new Ants());
  }
}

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
      const {own, rest} = cellRows(player, asked, space, card);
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
      cells = sum(cells, rest, decided);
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
