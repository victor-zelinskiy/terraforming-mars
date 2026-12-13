import {Ants} from '../../src/server/cards/base/Ants';
import {Fish} from '../../src/server/cards/base/Fish';
import {Tardigrades} from '../../src/server/cards/base/Tardigrades';
import {NET_PHASE} from '../../src/server/cards/actionPreviews';
import {ICard} from '../../src/server/cards/ICard';
import {boardCellPreview} from '../../src/server/boards/BoardInformationEngine';
import {Space} from '../../src/server/boards/Space';
import {IGame} from '../../src/server/IGame';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {BoardPlacementKind} from '../../src/common/boards/BoardInformationFacts';
import {SpaceBonus} from '../../src/common/boards/SpaceBonus';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {CardName} from '../../src/common/cards/CardName';
import {GameModule} from '../../src/common/cards/GameModule';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {ActionEffect} from '../../src/common/models/ActionPreviewModel';
import {Phase} from '../../src/common/Phase';
import {ALL_RESOURCES} from '../../src/common/Resource';
import {TileType} from '../../src/common/TileType';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {setOxygenLevel, setTemperature, setVenusScaleLevel} from '../TestingUtils';

/*
 * THE TABLE AND THE READING OF THE PREVIEW-TRUTH CHECKS (`cardPlayPreviewTruth.spec`, `actionPreviewTruth.spec`): what a
 * preview SAYS of the rail, what the operation MOVED on it, and one furnished table both are read on.
 */
const RAIL: ReadonlySet<string> = new Set([...ALL_RESOURCES, 'tr']);

export type Rows = Record<string, number>;

export function rowsOf(player: TestPlayer): Rows {
  const rows: Rows = {'stock:tr': player.terraformRating};
  for (const resource of ALL_RESOURCES) {
    rows[`stock:${resource}`] = player.stock[resource];
    rows[`production:${resource}`] = player.production[resource];
  }
  return rows;
}

export function sum(...parts: ReadonlyArray<Rows>): Rows {
  const out: Rows = {};
  for (const part of parts) {
    for (const [row, amount] of Object.entries(part)) {
      out[row] = (out[row] ?? 0) + amount;
    }
  }
  return out;
}

/**
 * The rail moves a list of chips states. A struck chip grants nothing; the closing «Net» restates the chips before it; a
 * chip with any other note lands elsewhere (Modular Floodgates stores its steel «on this card») and is no move of the rail.
 */
export function chipRows(effects: ReadonlyArray<ActionEffect> | undefined): Rows {
  return sum(...(effects ?? [])
    .filter((e) => RAIL.has(e.icon) && e.unit === undefined && e.vetoed === undefined && e.phase !== NET_PHASE && (e.note === undefined || e.note === 'production'))
    .map((e) => ({[`${e.note === 'production' ? 'production' : 'stock'}:${e.icon}`]: e.direction === 'cost' ? -e.amount : e.amount})));
}

/**
 * The rail moves the dossier of `space` states: the card's OWN facts (`own`), what the tile itself always does (`tile` — an
 * ocean's rating, a city's M€ production: a standard project's chips state it too), and the cell's and the table's (`rest`).
 */
export function cellRows(player: TestPlayer, ask: SelectSpace, space: Space, card: {name: string}): {own: Rows, tile: Rows, rest: Rows} {
  const from = ask.tileMove?.sources.find((source) => source.to.includes(space))?.from;
  const told = boardCellPreview(player, space, (ask.placementType ?? 'land') as BoardPlacementKind, {
    tileType: ask.tileType, sourceCard: ask.sourceCard, placementEffect: ask.placementEffect,
    printedBonusMultiplier: ask.printedBonusMultiplier, movedFrom: from,
  });
  const own: Array<Rows> = [];
  const tile: Array<Rows> = [];
  const rest: Array<Rows> = [];
  for (const fact of [...told.immediateFacts, ...told.costFacts, ...told.warningFacts]) {
    const delta = fact.delta;
    if (fact.recipient.kind !== 'current-player' || delta === undefined || !RAIL.has(delta.icon) || delta.unit !== undefined) {
      continue;
    }
    const row = {[`${delta.production === true ? 'production' : 'stock'}:${delta.icon}`]: delta.direction === 'cost' ? -delta.amount : delta.amount};
    // (The card's own word about the cell — `placementPreviews.baseFact` names the fact by it.)
    const ofTheCard = fact.category === 'card-trigger' && fact.id.startsWith(`card-${card.name}-`) && fact.reaction !== true;
    (ofTheCard ? own : fact.category === 'placement-effect' ? tile : rest).push(row);
  }
  return {own: sum(...own), tile: sum(...tile), rest: sum(...rest)};
}

/** The player's tiles a card may ask for: two cities with a free cell between them, a greenery, one beside a cell of ore, an ocean. */
export function furnishBoard(game: IGame, player: TestPlayer): void {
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
}

/** A table every card finds something on: two cities with a free cell between them, a greenery, an ocean, holders. */
export function furnishedTable(module: GameModule): [IGame, TestPlayer] {
  const [game, player, rival] = testGame(2, {
    coloniesExtension: true, venusNextExtension: true, preludeExtension: true, prelude2Expansion: true, promoCardsOption: true,
    aresExtension: module === 'ares',
    turmoilReduxExpansion: module === 'turmoilRedux' || module === 'turmoil' || module === 'prelude2',
    deltaProjectExpansion: module === 'deltaProject',
    // (Colonies whose settlement pays nothing on the rail.)
    customColoniesList: [ColonyName.PLUTO, ColonyName.TITAN, ColonyName.ENCELADUS, ColonyName.MIRANDA, ColonyName.CERES],
  });
  game.phase = Phase.ACTION;
  player.popWaitingFor();
  // Away from every bonus step of the scales.
  setTemperature(game, -14);
  setOxygenLevel(game, 2);
  setVenusScaleLevel(game, 18);
  furnishBoard(game, player);
  for (const p of [player, rival]) {
    p.stock.override({megacredits: 60, steel: 60, titanium: 60, plants: 60, energy: 60, heat: 60});
    p.production.override({megacredits: 10, steel: 10, titanium: 10, plants: 10, energy: 10, heat: 10});
    p.setTerraformRating(30);
  }
  return [game, player];
}

/** Holders of resources on both sides, minus the card about to be played (a card stands on a table once). */
export function seatHolders(game: IGame, player: TestPlayer, card: ICard): void {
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
