import {Color} from '../../src/common/Color';
import {CardName} from '../../src/common/cards/CardName';
import {BoardFact, BoardPlacementPreview} from '../../src/common/boards/BoardInformationFacts';
import {GameEvent} from '../../src/common/events/GameEvent';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {PlayerInputModel, SelectSpaceModel} from '../../src/common/models/PlayerInputModel';
import {SpaceBonus} from '../../src/common/boards/SpaceBonus';
import {SpaceId} from '../../src/common/Types';
import {Units} from '../../src/common/Units';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {boardCellPreviewFor} from '../../src/server/boards/BoardInformationEngine';
import {Server} from '../../src/server/models/ServerModel';

/*
 * WHAT THE CELL'S DOSSIER SAYS IS WHAT THE TILE PAYS (the fourth judge): before an answer that places a tile the judge
 * takes the very preview the console fetches for the cell under the cursor (`/api/game/board-cell-preview`, by the
 * prompt's own parameters), and once the tile is down holds its lines — for every seat — to what the event stream
 * recorded behind it.
 */
export type CellFinding = {parts: ReadonlyArray<string>, what: string, seat: Color};
export type CellReader = (player: IPlayer, space: SpaceId, prompt: SelectSpaceModel) => BoardPlacementPreview | undefined;

type Rows = Map<string, number>;
const UNITS: ReadonlySet<string> = new Set(Units.keys);

function add(rows: Rows, row: string, n: number): void {
  if (n !== 0) {
    rows.set(row, (rows.get(row) ?? 0) + n);
  }
}

export function cellPreviewOf(player: IPlayer, space: SpaceId, prompt: SelectSpaceModel): BoardPlacementPreview | undefined {
  if (prompt.placementType === undefined || prompt.placementType === 'city-move' || prompt.placementType === 'ocean-move') {
    return undefined;
  }
  const credited = player.game.players.find((seat) => seat.color === prompt.creditedTo) ?? player;
  return boardCellPreviewFor(player, credited, player.game.board.getSpaceOrThrow(space), prompt.placementType, {
    cleared: prompt.hiddenTiles?.includes(space) === true,
    tileType: prompt.tileType,
    sourceCard: prompt.sourceCard,
    placementEffect: prompt.placementEffect,
    printedBonusMultiplier: prompt.printedBonusMultiplier,
  });
}

/** The row of a line; a cost in M€ is the payment's, paid with the card's or before it. */
function rowOf(fact: BoardFact): string | undefined {
  const delta = fact.delta;
  if (delta === undefined || (fact.timing !== 'immediate' && fact.timing !== 'on-confirm')) {
    return undefined;
  }
  return delta.icon === 'tr' || delta.icon === 'cards' ? delta.icon :
    UNITS.has(delta.icon) ? `${delta.production === true ? 'production' : 'stock'}:${delta.icon}` : undefined;
}

/** The lines that say what the tile pays (the rest is scoring, rules and warnings). */
const linesOf = (preview: BoardPlacementPreview): ReadonlyArray<BoardFact> => [...preview.costFacts, ...preview.immediateFacts, ...preview.recipientFacts];

/** Who answers this tile with no number before it: a question (Philares' choice, Neptunian's price), the bot's own track. */
const askersOf = (preview: BoardPlacementPreview): ReadonlySet<string> =>
  new Set(linesOf(preview).filter((fact) => fact.delta === undefined && fact.source?.id !== undefined &&
    (fact.timing === 'on-confirm' || fact.category === 'corporation-trigger')).map((fact) => String(fact.source?.id)));

function told(preview: BoardPlacementPreview, seat: Color, askers: ReadonlySet<string>): Rows {
  const rows: Rows = new Map();
  const asked = new Set(linesOf(preview).filter((fact) => askers.has(String(fact.source?.id))).map((fact) => fact.id));
  for (const fact of linesOf(preview)) {
    // (…nor what the placing card MAY take of another seat: Flooding names the four M€, the player picks whose — or none.)
    // (…and what answers a gain that waits for a question waits with it: Manutech behind Neptunian's energy.)
    if (askers.has(String(fact.source?.id)) || (fact.answers !== undefined && asked.has(fact.answers)) || (fact.delta?.direction === 'cost' && fact.recipient.kind !== 'current-player')) {
      continue;
    }
    const row = rowOf(fact);
    const to = fact.recipient.kind === 'current-player' ? seat : 'color' in fact.recipient ? fact.recipient.color : undefined;
    if (row !== undefined && to !== undefined && fact.delta !== undefined) {
      add(rows, `${to === seat ? 'you' : to}/${row}`, fact.delta.direction === 'gain' ? fact.delta.amount : -fact.delta.amount);
    }
  }
  return rows;
}

/** What wakes by the PLAY, the project or the attack behind the tile (an insurer pays for the last), never by the tile. */
const NOT_THE_TILE: ReadonlySet<string> = new Set(['insurance-claim', 'card-played', 'card-played-by-any', 'standard-project', 'tag-added', 'colony-added']);
/** …and the insurer itself, whichever seat holds it: MarsBot's pays the claim under the one trigger every corporation of its has. */
const INSURER = CardName.MONS_INSURANCE;

type Movement = {n: number, own: boolean, atOnce: boolean, early: boolean};

/**
 * The tile laid: whose, by which card, when (`at`), and the last event of the placing answer (`answered`). `colony` —
 * the cell PRINTS one (all it pays is its own), or one LAID the tile (its other gains are the trade's). `played` — the
 * cards behind the whole chain: what they take is their line, whoever's the plants (Big Asteroid's, past the 0 °C ocean).
 */
type Scene = {
  seat: Color, card: CardName | undefined, at: number, answered: number, askers: ReadonlySet<string>, colony: 'print' | 'layer' | undefined, played: ReadonlySet<string | undefined>,
  /** Every tile of the chain that has a dossier here, in its order: the event that laid it, and its cell. */
  laid: ReadonlyArray<{at: number, space: SpaceId}>,
  /** Reactions that had fired before the first of them: what they still pay behind it is not the tile's. */
  older: ReadonlySet<number>,
  /** Answers of a card the player PICKED for a unit of this tile, told by the picker (`pickIsPaid.ts`): of two holders the cell names neither. */
  picked: ReadonlySet<number>,
};

/** The cell whose tile woke this reaction — `undefined` for any other trigger (and for a save from before the stream said it). */
const cellBehind = (event: GameEvent): SpaceId | undefined => event.type === 'effect-triggered' && event.trigger === 'tile-placed' ? event.space : undefined;

/**
 * Every movement behind the tile, by seat and row: `own` — the placing card's own effect, `atOnce` — in the placing answer,
 * `early` — before the tile (Mining Area pays its production first, and Manutech answers it there).
 */
function paid(events: ReadonlyArray<GameEvent>, scene: Scene): Map<string, Array<Movement>> {
  const {seat, card, askers, colony} = scene;
  const rows = new Map<string, Array<Movement>>();
  // (…nor what a reactor that lays a tile of its own brings about: MarsBot's, a bonus ocean's — that is another tile's. Unless the
  // tile it lays is one of the chain's: the ocean Development Craze pays again has a dossier like the first one's.)
  const laid = new Set(scene.laid.map((tile) => tile.at));
  const cells = new Set(scene.laid.map((tile) => tile.space));
  const layers = new Set(events.filter((event) => event.type === 'tile-placed' && event.parentId !== undefined && !laid.has(event.id)).map((event) => event.parentId));
  const aside = new Set<number>([...scene.older, ...scene.picked]);
  // (…nor what answers a printed colony's own payout, behind it — up to the chain's next tile, whose answers are its own.)
  const colonyPaid = colony === 'print' ? events.find((event) => event.source?.kind === 'colony')?.id ?? Infinity : Infinity;
  const tileAfterColony = Math.min(...scene.laid.map((tile) => tile.at).filter((at) => at > colonyPaid));
  // (…nor what the FOUNDING of that colony wakes in the bot's corporation — MarsBot's Poseidon takes a step before the colony pays
  // its founder. The colony is chosen by an answer of its own: whatever the tile woke there, it woke within the placing one.)
  const founding = (event: GameEvent): boolean => colony === 'print' && event.id > scene.answered && event.trigger === 'automa-corporation';
  for (const event of events) {
    const source = event.source !== undefined && 'card' in event.source ? event.source.card : undefined;
    // (A reaction is the tile's that SET IT OFF, wherever it lands: an ocean's Arctic Algae pays behind the greenery laid after it.)
    const cell = cellBehind(event);
    if (event.type === 'effect-triggered' && (founding(event) || (event.id > colonyPaid && event.id < tileAfterColony && event.trigger !== 'tile-placed') || (cell !== undefined && !cells.has(cell)) || NOT_THE_TILE.has(String(event.trigger)) || source === INSURER || layers.has(event.id) || (source !== undefined && askers.has(source)) ||
        (event.parentId !== undefined && aside.has(event.parentId)))) {
      aside.add(event.id);
    }
  }
  for (const event of events) {
    if (event.player === undefined || event.source?.kind === 'payment' || (event.source?.kind === 'colony' && colony === 'print') || (event.parentId !== undefined && aside.has(event.parentId))) {
      continue;
    }
    const who = event.player === seat ? 'you' : event.player;
    const source = event.source !== undefined && 'card' in event.source ? event.source.card : undefined;
    // (…and a colony that LAID the tile: what it pays beside it and what the cell pays carry one source — either reading is honest.)
    const own = event.type !== 'tr-changed' && ((card !== undefined && source === card) || (colony === 'layer' && event.source?.kind === 'colony'));
    const take = (row: string, n: number): void => {
      // (What a card takes of another seat is the composer's to say — Small Asteroid's plants, behind its bonus ocean —
      // …and a standard action's price is its own line: the eight plants of a greenery.)
      if (n !== 0 && (n > 0 || (who === 'you' && event.source?.kind !== 'standardProject' && (own || source === undefined || !scene.played.has(source))))) {
        rows.set(`${who}/${row}`, [...(rows.get(`${who}/${row}`) ?? []), {n, own, atOnce: event.id <= scene.answered, early: event.id < scene.at}]);
      }
    };
    Units.keys.forEach((unit) => {
      take(`stock:${unit}`, event.impact.stock?.[unit] ?? 0);
      take(`production:${unit}`, event.impact.production?.[unit] ?? 0);
    });
    take('tr', event.impact.tr ?? 0);
    take('cards', event.impact.cardsDrawn ?? 0);
  }
  return rows;
}

const sum = (movements: ReadonlyArray<Movement>): number => movements.reduce((total, movement) => total + movement.n, 0);

/** The cell an answer names, and the placement prompt it answers — nested in the action menu too (a plants' greenery). */
function placementIn(answer: unknown, model: PlayerInputModel | undefined): {space: SpaceId, prompt: SelectSpaceModel} | undefined {
  if (answer === null || typeof answer !== 'object' || model === undefined) {
    return undefined;
  }
  const node = answer as {type?: unknown, spaceId?: unknown, index?: unknown, response?: unknown};
  if (node.type === 'or' && model.type === 'or' && typeof node.index === 'number') {
    return placementIn(node.response, model.options[node.index]);
  }
  return node.type === 'space' && model.type === 'space' && typeof node.spaceId === 'string' ? {space: node.spaceId as SpaceId, prompt: model} : undefined;
}

type Placed = {seat: Color, seen: number, space: SpaceId, card: CardName | undefined, preview: BoardPlacementPreview};
/** A cell answered to a prompt that names no kind of placement: the board asks no dossier for it. */
type Nameless = {seat: Color, seen: number, space: SpaceId, card: CardName | undefined};
type Laid = Placed & {at: number, answered: number, roots: ReadonlySet<number>, byColony: boolean};

export class CellIsPaid {
  public compared = 0;
  private before: Placed | undefined;
  private nameless: Nameless | undefined;
  private open: Array<Laid> = [];

  constructor(private readonly read: CellReader = cellPreviewOf, private readonly picked: ReadonlySet<number> = new Set()) {}

  public look(player: IPlayer, answer: InputResponse): void {
    this.before = undefined;
    this.nameless = undefined;
    const standing = player.getWaitingFor();
    const placement = standing === undefined ? undefined : placementIn(answer, Server.getWaitingFor(player, standing));
    if (placement === undefined) {
      return;
    }
    const {space, prompt} = placement;
    const events = player.game.events.events;
    const seen = events[events.length - 1]?.id ?? -1;
    if (prompt.placementType === undefined) {
      this.nameless = {seat: player.color, seen, space, card: prompt.sourceCard};
      return;
    }
    const preview = this.read(player, space, prompt);
    if (preview === undefined || preview.placesTile === false) {
      return;
    }
    this.before = {seat: player.color, seen, space, card: prompt.sourceCard, preview};
  }

  public judge(game: IGame): Array<CellFinding> {
    const events = game.events.events;
    const before = this.before;
    this.before = undefined;
    if (before !== undefined) {
      const tile = events.find((event) => event.id > before.seen && event.type === 'tile-placed' && event.space === before.space);
      if (tile !== undefined) {
        // (An Ares planetary event the tile sets off — the dust storms leave — is a chain of its own; one inside MarsBot's next turn is not the tile's.)
        const roots = new Set([tile.correlationId, ...events.filter((event) => event.id > tile.id && event.category === 'planetary-event' && event.id === event.correlationId && event.player === tile.player).map((event) => event.correlationId)]);
        this.open.push({...before, at: tile.id, answered: events[events.length - 1].id, roots, byColony: tile.source?.kind === 'colony'});
      }
    }
    const standing = new Set(game.openEventCorrelations());
    const out: Array<CellFinding> = [];
    // A TILE LAID WITH NO DOSSIER: the console asks a cell's dossier by the KIND of the prompt, so a placement that names none is
    // committed blind — PolderTECH Dutch's ocean, Noctis City on its reserved area.
    const nameless = this.nameless;
    this.nameless = undefined;
    if (nameless !== undefined && events.some((event) => event.id > nameless.seen && event.type === 'tile-placed' && event.space === nameless.space)) {
      out.push({seat: nameless.seat, parts: [String(nameless.card ?? 'no card'), 'no kind'],
        what: `the placement of ${nameless.card ?? 'no card'} on ${nameless.space} names no kind: the board asked no dossier, and a tile was laid`});
    }
    const closed = this.open.filter((placed) => ![...placed.roots].some((root) => standing.has(root)));
    this.open = this.open.filter((placed) => !closed.includes(placed));
    // (The tiles one seat lays in one chain are judged TOGETHER: what answers the first — Lakefront Resorts for an ocean
    // — is paid after the second.)
    const chains = new Map<string, Array<Laid>>();
    closed.forEach((placed) => {
      const key = `${placed.seat}|${Math.min(...placed.roots)}`;
      chains.set(key, [...(chains.get(key) ?? []), placed]);
    });
    for (const chain of chains.values()) {
      // (A cell that prints a colony: the ocean that colony pays is the colony's own, asked and laid behind the tile.)
      const colony = chain.some((tile) => linesOf(tile.preview).some((fact) => fact.id === `printed-${SpaceBonus.COLONY}`));
      // (…and what is laid after that ocean is past the point this judge can tell apart.)
      const layer = Math.min(...chain.filter((tile) => colony && tile.byColony).map((tile) => tile.at));
      const tiles = chain.filter((tile) => tile.at < layer);
      if (tiles.length === 0) {
        continue;
      }
      const placed = tiles[0];
      const laid = new Set(tiles.map((tile) => tile.at));
      const roots = new Set(tiles.flatMap((tile) => [...tile.roots]));
      const sitting = events.filter((event) => roots.has(event.correlationId) && event.id > placed.seen);
      // (Up to a tile nobody looked at: another seat's, in the same sitting — it has a dossier of its own.)
      const next = sitting.find((event) => event.id > placed.at && event.type === 'tile-placed' && !laid.has(event.id) &&
        events.find((cause) => cause.id === event.parentId)?.type !== 'effect-triggered')?.id ?? Infinity;
      // (PAST that tile only what is known to be this chain's: the answers its own cells woke, and the price in production the
      // placing card still owes for its tile — both are asked behind the ocean a printed colony pays.)
      const cells = new Set(tiles.map((tile) => tile.space));
      const late = new Set<number>();
      sitting.filter((event) => event.id >= next).forEach((event) => {
        const cell = cellBehind(event);
        const owed = placed.card !== undefined && event.type === 'production-changed' && event.source !== undefined && 'card' in event.source &&
          event.source.card === placed.card && Units.keys.some((unit) => (event.impact.production?.[unit] ?? 0) < 0);
        if ((cell !== undefined && cells.has(cell)) || owed || (event.parentId !== undefined && late.has(event.parentId))) {
          late.add(event.id);
        }
      });
      const behind = sitting.filter((event) => event.id < next || late.has(event.id));
      const reactors = new Set(tiles.flatMap((tile) => events.find((event) => event.id === tile.at)?.parentId ?? []));
      const older = new Set(events.filter((event) => roots.has(event.correlationId) && event.id <= placed.seen && event.type === 'effect-triggered' && !reactors.has(event.id)).map((event) => event.id));
      this.compared += tiles.length;
      const askers = new Set(tiles.flatMap((tile) => [...askersOf(tile.preview)]));
      const says: Rows = new Map();
      tiles.forEach((tile) => told(tile.preview, tile.seat, askers).forEach((n, row) => says.set(row, (says.get(row) ?? 0) + n)));
      const pays = paid(behind, {
        seat: placed.seat, card: placed.card, at: placed.at, answered: tiles[tiles.length - 1].answered, askers, laid: tiles, older, picked: this.picked,
        colony: colony ? 'print' : tiles.some((tile) => tile.byColony) ? 'layer' : undefined,
        played: new Set(events.filter((event) => roots.has(event.correlationId) && event.type === 'action')
          .map((event) => event.source !== undefined && 'card' in event.source ? event.source.card : undefined)),
      });
      // (A hazard's price in production is the player's pick, a wild print its owner's choice (and Mining Guild answers a steel picked there), and a LAW's tile stands in
      // the sitting's one chain with every other seat's reward.)
      const lines = tiles.flatMap((tile) => [...linesOf(tile.preview)]);
      const picks = {production: lines.some((fact) => fact.id === 'cost-production' || fact.delta?.icon === 'wild'), stock: lines.some((fact) => fact.delta?.icon === 'wild')};
      const law = events.some((event) => roots.has(event.correlationId) && event.source?.kind === 'resolution' && (event.type === 'action' || event.type === 'tile-placed'));
      // (A seat that answered this tile with a tile of ITS OWN — MarsBot's Lakefront Resorts laying an ocean — is paid behind that one:
      //  the rating the storms gave it for the sea's count stands under its own ocean, and is not this cell's to add up.)
      const layers = new Set(behind.filter((event) => event.type === 'tile-placed' && event.player !== placed.seat && !laid.has(event.id) &&
        events.find((cause) => cause.id === event.parentId)?.type === 'effect-triggered').map((event) => event.player));
      const left = (row: string): boolean => [...layers].some((color) => row.startsWith(`${color}/`)) || (picks.production && row.startsWith('you/production:')) || (picks.stock && row.includes('/stock:')) || (law && !row.startsWith('you/'));
      const off = [...new Set([...says.keys(), ...pays.keys()])].filter((row) => !left(row)).filter((row) => {
        const moved = pays.get(row) ?? [];
        const since = moved.filter((movement) => !movement.early);
        const cells = since.filter((movement) => !movement.own);
        // (What the placing card does besides its tile is the composer's to say; where the dossier says it too, it counts.)
        return says.has(row) ? ![sum(moved), sum(since), sum(cells), sum(since.filter((movement) => movement.atOnce)), sum(moved.filter((movement) => movement.own || !movement.early))].includes(says.get(row)!) : sum(cells) !== 0;
      }).sort();
      if (off.length > 0) {
        // (FOR A TRIAGE — `TM_FUZZ_CELLS=1` beside `TM_FUZZ_REPLAY`: the dossier's lines and every event behind the tile. To the
        //  error stream: the console is silent while a game is played.)
        if (process.env.TM_FUZZ_CELLS !== undefined) {
          const say = (line: string) => process.stderr.write(`${line}\n`);
          say(`── the cells ${tiles.map((tile) => tile.space).join(', ')} said`);
          tiles.forEach((tile) => linesOf(tile.preview).forEach((fact) => say(`   ${fact.id} · ${fact.timing} · ${JSON.stringify(fact.recipient)} · ${JSON.stringify(fact.delta ?? null)} · ${fact.source?.id ?? ''}${fact.answers === undefined ? '' : ` · answers ${fact.answers}`}`)));
          say('── the events behind');
          behind.forEach((event) => say(`   #${event.id}${event.parentId === undefined ? '' : ` ← ${event.parentId}`} ${event.type} ${event.player ?? ''} ${JSON.stringify(event.source ?? {})} ${event.trigger ?? ''} ${event.space ?? ''} ${JSON.stringify(event.impact)}`));
        }
        out.push({seat: placed.seat, parts: [String(placed.card ?? 'no card'), off.map((row) => row.replace(/^(?!you)[a-z]+\//, 'other/')).join('+')],
          what: `the cell ${placed.space} (${placed.card ?? 'no card'}) said ${off.map((row) => `${row} ${says.get(row) ?? 0}`).join(', ')} and the tile paid ${off.map((row) => `${row} ${sum(pays.get(row) ?? [])}`).join(', ')}`});
      }
    }
    return out;
  }
}
