import {Color} from '../../src/common/Color';
import {CardName} from '../../src/common/cards/CardName';
import {GameEvent} from '../../src/common/events/GameEvent';
import {ActionEffect, ActionPreview, ActionPreviewBranch} from '../../src/common/models/ActionPreviewModel';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {Units} from '../../src/common/Units';
import {isIActionCard} from '../../src/server/cards/ICard';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {cardResourceIcon, NET_PHASE} from '../../src/server/cards/actionPreviews';
import {actionPreview} from '../../src/server/models/actionPreview';
import {effectForecastForAction, effectForecastForPlay} from '../../src/server/models/effectForecast';
import {cardPlayPreview, previewableCard} from '../../src/server/models/cardPlayPreview';
import {reactionsOf} from './reactionsArePaid';

/*
 * WHAT A CARD's CHIPS SAY IS WHAT ITS PLAY PAYS (the second half of `shownIsPaid.ts`: the composer's own numbers). Before
 * an answer that plays a card or runs its action, the judge takes the preview the composer would stand on — the same
 * server builder its route calls; when the chain that answer opened is closed, it holds the chips to what the event
 * stream recorded for that very card.
 */
export type ChipFinding = {invariant: 'P-chip' | 'P-reaction', parts: ReadonlyArray<string>, what: string, seat: Color};
export type PreviewReader = (player: IPlayer, card: CardName) => {play?: ActionPreview, action?: ActionPreview};

/** The rows a chip and an event can both name: a seat's stock, its production, its rating, its draw, the card's own pool. */
type Rows = Map<string, number>;

const UNITS: ReadonlySet<string> = new Set(Units.keys);

function add(rows: Rows, row: string, n: number): void {
  rows.set(row, (rows.get(row) ?? 0) + n);
}

/** The row of a chip; `undefined` — not a row this judge compares (a card's pool, a scale, a choice made later). */
function rowOf(effect: ActionEffect): string | undefined {
  // (A struck chip pays nothing, a World Government move nobody; the «Net» chip sums up the ones before it.)
  if (effect.diverted !== undefined || effect.vetoed !== undefined || effect.world === true || effect.phase === NET_PHASE) {
    return undefined;
  }
  if (effect.icon === 'tr' && effect.note === undefined) {
    return 'tr';
  }
  if (effect.icon === 'cards') {
    return effect.direction === 'gain' && effect.note === 'draw' ? 'cards' : undefined;
  }
  if (effect.note === 'on this card' && effect.icon !== 'resources') { // (Self-Replicating Robots: a hosted card's pool)
    return `on the card:${effect.icon}`;
  }
  if (!UNITS.has(effect.icon) || effect.icons !== undefined) {
    return undefined;
  }
  return effect.note === 'production' ? `production:${effect.icon}` : effect.note === undefined ? `stock:${effect.icon}` : undefined;
}

export function shownRows(preview: ActionPreview, branch: number): Rows {
  const rows: Rows = new Map();
  // (A bonus step the raise crosses — Venus 16 %'s rating, oxygen 8 %'s degree — is told beside the chips, by the rule's
  // own line of the forecast, and paid with the press.)
  for (const fact of [...(preview.forecast?.facts ?? []), ...(preview.forecast?.byBranch?.[branch] ?? [])]) {
    if (fact.source.kind === 'rule' && fact.recipient.kind === 'you' &&
        (fact.certainty === 'exact' || (fact.certainty === 'conditional' && fact.condition?.chosen?.certainty === 'exact'))) {
      fact.effects.forEach((effect) => addChip(rows, effect));
    }
  }
  preview.branches[branch].effects.forEach((effect) => addChip(rows, effect));
  return rows;
}

function addChip(rows: Rows, effect: ActionEffect): void {
  const row = rowOf(effect);
  if (row !== undefined) {
    add(rows, row, effect.direction === 'gain' ? effect.amount : -effect.amount);
  }
}

/** One movement of a row inside the chain: the card's own, its colonies' (a card that pays every colony bonus), or a payment. */
type Movement = {n: number, by: 'card' | 'colony' | 'payment', afterTile: boolean};
type Paid = ReadonlyMap<string, ReadonlyArray<Movement>>;

/** What the stream says that card moved for that seat inside the chains its answer opened. */
export function paidRows(events: ReadonlyArray<GameEvent>, roots: ReadonlySet<number>, seat: Color, card: CardName): Paid {
  const rows = new Map<string, Array<Movement>>();
  const chain = events.filter((event) => roots.has(event.correlationId));
  // (What an EFFECT paid in answer — the card's own included, Topsoil Contract's M€ — is the forecast's, not the chips'.)
  // (Nor is a COPIED action's: it has chips of its own, in the composer of its own — Dutch Mountains over Delta Project.)
  const reactions = new Set(chain.filter((event) => event.type === 'effect-triggered' || event.type === 'copied-action').map((event) => event.id));
  let afterTile = false;
  for (const event of chain) {
    afterTile ||= event.type === 'tile-placed';
    if (event.player !== seat || (event.parentId !== undefined && reactions.has(event.parentId))) {
      continue;
    }
    const source = event.source;
    // (The greenery tile's own rating, the Redux revision — stated on the card that places one.)
    const tile = event.type === 'tr-changed' && source?.kind === 'parliament' && source.rule !== undefined;
    const by = tile || ((source?.kind === 'card' || source?.kind === 'corporation') && source.card === card) ? 'card' as const :
      source?.kind === 'colony' ? 'colony' as const : source?.kind === 'payment' ? 'payment' as const : undefined;
    const take = (row: string, n: number): void => {
      if (by !== undefined && n !== 0) {
        rows.set(row, [...(rows.get(row) ?? []), {n, by, afterTile}]);
      }
    };
    if (event.type === 'resource-changed') {
      Units.keys.forEach((unit) => take(`stock:${unit}`, event.impact.stock?.[unit] ?? 0));
    } else if (event.type === 'production-changed') {
      Units.keys.forEach((unit) => take(`production:${unit}`, event.impact.production?.[unit] ?? 0));
    } else if (event.type === 'tr-changed') {
      take('tr', event.impact.tr ?? 0);
    } else if (event.type === 'cards-drawn') {
      take('cards', event.impact.cardsDrawn ?? 0);
    } else if (event.type === 'cards-discarded' && by === 'colony') {
      take('cards', -(event.impact.cardsDiscarded ?? 0)); // (Pluto's «draw one, discard one» is no card gained)
    } else if (event.type === 'card-resource-changed') {
      (event.impact.cardResources ?? []).filter((moved) => moved.target === card)
        .forEach((moved) => take(`on the card:${cardResourceIcon(moved.cardResource)}`, moved.amount));
    }
  }
  return rows;
}

const sum = (movements: ReadonlyArray<Movement>): number => movements.reduce((total, movement) => total + movement.n, 0);

/**
 * Every sum the chips may honestly have said for a row. What comes AFTER a tile may be the cell's — a hazard beside it, an
 * Ares neighbour, the 0 °C ocean — or the card's own (Noctis City pays its energy then), so both readings stand. A
 * payment counts only where the chips name a price, and the price is the first of them: what the player buys after it —
 * a drawn card, a neighbour's offer — is their own choice.
 */
function honestSums(movements: ReadonlyArray<Movement>, named: boolean): ReadonlyArray<number> {
  const own = movements.filter((movement) => movement.by === 'card');
  const cells = own.filter((movement) => movement.afterTile);
  const fixed = sum(own) - sum(cells);
  const sums = [...cells.reduce((all, cell) => new Set([...all, ...[...all].map((total) => total + cell.n)]), new Set([fixed]))];
  if (named) {
    // (A card that pays every colony bonus — and, on a card's own pool, a unit it took from itself: Ants on Ants.)
    sums.push(sum(own) + sum(movements.filter((movement) => movement.by === 'colony')));
    sums.push(sum(own.filter((movement) => movement.n > 0)));
  }
  if (!named) {
    return sums;
  }
  const bills = movements.filter((movement) => movement.by === 'payment');
  return sums.flatMap((total) => [total, ...bills.map((_, i) => total + sum(bills.slice(0, i + 1)))]);
}

/**
 * The rows this judge leaves alone, each for its reason: a corporation's starting M€ is its own record; a play's price
 * is paid with the card's cost, in one payment; a copied production is the answer's (the composer folds it in itself).
 */
function leftAlone(preview: ActionPreview, kind: 'play' | 'action', branch: ActionPreviewBranch, rows: Rows): ReadonlySet<string> {
  const out = new Set<string>();
  if (kind === 'play' && (preview.isCorporation || (rows.get('stock:megacredits') ?? 0) < 0)) {
    out.add('stock:megacredits');
  }
  if (branch.steps.some((step) => step.kind === 'input' && step.copyProductionBox !== undefined)) {
    Units.keys.forEach((unit) => out.add(`production:${unit}`));
  }
  // (Which store pays is the answer's: the supply, or the same resource kept on a card.)
  const stores = branch.steps.flatMap((step) => step.kind === 'input' && step.input.type === 'or' ? step.input.options : [])
    .flatMap((option) => option.type === 'option' && option.metadata !== undefined && 'effects' in option.metadata ? option.metadata.effects ?? [] : []);
  stores.filter((effect) => effect.direction === 'cost').map(rowOf).forEach((row) => row !== undefined && out.add(row));
  if ([...(preview.preSteps ?? []), ...branch.steps].some((step) => step.kind === 'spendHeat' || (step.kind === 'input' && step.input.spendHeatPrompt !== undefined))) {
    out.add('stock:heat');
  }
  // (The alternative Venus track pays a unit of the player's choice — its last cell onto any card, this one too.)
  if (branch.effects.some((effect) => effect.altVenusBonus !== undefined)) {
    Units.keys.forEach((unit) => out.add(`stock:${unit}`));
    [...rows.keys()].filter((row) => row.startsWith('on the card:')).forEach((row) => out.add(row));
  }
  // (A price the supply cannot pay comes out of a card's store, whole: Modular Floodgates' steel under Space Elevator.)
  branch.effects.filter((effect) => effect.direction === 'cost' && effect.current !== undefined && effect.current < effect.amount)
    .map(rowOf).forEach((row) => row !== undefined && out.add(row));
  return out;
}

/**
 * The chains of one answer, with every act of the WORLD GOVERNMENT asked from inside them (World Government Advisor). The
 * government's step is told under a root of its own, whose parent is the card's action (`Game.wgtAct`) — and what the
 * table answers to it, Aphrodite's 2 M€ for a Venus step, is what the card's composer foretold (#427).
 */
function withTheWorldsActs(roots: ReadonlySet<number>, events: ReadonlyArray<GameEvent>): ReadonlySet<number> {
  const inside = new Set(events.filter((event) => roots.has(event.correlationId)).map((event) => event.id));
  const acts = events.filter((event) => event.type === 'action' && event.category === 'solar-phase' && event.parentId !== undefined && inside.has(event.parentId));
  return acts.length === 0 ? roots : new Set([...roots, ...acts.map((event) => event.correlationId)]);
}

type Reading = {title: string, rows: Rows, whole: boolean, leftAlone: ReadonlySet<string>};

/** The rows that part: every one the chips name — and, where nothing is left to choose or to place, one they do not. */
function differences(shown: Reading, paid: Paid): Array<string> {
  const keys = new Set([...shown.rows.keys(), ...(shown.whole ? paid.keys() : [])]);
  return [...keys].filter((row) => !shown.leftAlone.has(row) &&
    !honestSums(paid.get(row) ?? [], shown.rows.has(row)).includes(shown.rows.get(row) ?? 0)).sort();
}

/** Nothing of the branch is left to an answer, a cell or a bonus picked on the way: its chips are ALL it pays. */
function wholeBranch(preview: ActionPreview, branch: ActionPreviewBranch): boolean {
  return (preview.preSteps ?? []).length === 0 && branch.steps.length === 0 && branch.optionInput === undefined && branch.reveal === undefined && branch.revealVerdict === undefined &&
    !branch.effects.some((effect) => effect.altVenusBonus !== undefined || effect.icon.startsWith('tile') || effect.icon === 'ocean' || effect.icon === 'oceans' || effect.icons !== undefined);
}

function cardsNamedIn(answer: unknown, out: Set<CardName> = new Set()): Set<CardName> {
  if (answer === null || typeof answer !== 'object') {
    return out;
  }
  const node = answer as {card?: unknown, cards?: ReadonlyArray<unknown>};
  if (typeof node.card === 'string') {
    out.add(node.card as CardName);
  }
  (node.cards ?? []).forEach((card) => typeof card === 'string' && out.add(card as CardName));
  Object.values(answer).forEach((child) => cardsNamedIn(child, out));
  return out;
}

export function previewsOf(player: IPlayer, name: CardName): {play?: ActionPreview, action?: ActionPreview} {
  const playable = previewableCard(player, name);
  const standing = player.tableau.get(name);
  // (Head Start's gains wait for the player's own claim — they are no part of the play's chain.)
  const play = playable === undefined || 'grantsBonusActions' in playable ? undefined : cardPlayPreview(player, playable);
  const action = standing !== undefined && isIActionCard(standing) ? actionPreview(player, standing) : undefined;
  // (What the two routes send: the preview with the table's forecast on it.)
  return {
    ...(play !== undefined && playable !== undefined ? {play: {...play, forecast: effectForecastForPlay(player, playable, play)}} : {}),
    ...(action !== undefined && standing !== undefined ? {action: {...action, forecast: effectForecastForAction(player, standing, action)}} : {}),
  };
}

/** `picked` — cards off the deck were CHOSEN in this chain: the stream records a card dealt, not one kept or bought. */
type Pending = {picked: boolean, seat: Color, card: CardName, roots: ReadonlySet<number>, kind: 'play' | 'action', branches: ReadonlyArray<Reading>, preview: ActionPreview};

export class ChipsArePaid {
  public looks = 0;
  public compared = 0;
  /** The table's reactors held to their lines of the forecast (`reactionsArePaid.ts`). */
  public reactions = 0;
  private before: {seat: Color, seen: number, previews: Map<CardName, {play?: ActionPreview, action?: ActionPreview}>} | undefined;
  private readonly open: Array<Pending> = [];

  constructor(private readonly read: PreviewReader = previewsOf) {}

  /** Before an answer is applied: the previews of the cards it names. */
  public look(player: IPlayer, answer: InputResponse): void {
    if (player.getWaitingFor()?.deckPickPrompt !== undefined) {
      this.open.filter((pending) => pending.seat === player.color).forEach((pending) => {
        pending.picked = true;
      });
    }
    const names = cardsNamedIn(answer);
    const previews = new Map<CardName, {play?: ActionPreview, action?: ActionPreview}>();
    if (names.size <= 2) {
      for (const name of names) {
        const card = player.tableau.get(name);
        const found = previewableCard(player, name) !== undefined || (card !== undefined && isIActionCard(card)) ? this.read(player, name) : {};
        if (found.play !== undefined || found.action !== undefined) {
          previews.set(name, found);
        }
      }
    }
    const events = player.game.events?.events ?? [];
    this.before = {seat: player.color, seen: events.length === 0 ? -1 : events[events.length - 1].id, previews};
  }

  /** After it: the chain each of those cards opened, and every chain that has closed since. */
  public judge(game: IGame): Array<ChipFinding> {
    const events = game.events?.events ?? [];
    const before = this.before;
    this.before = undefined;
    if (before !== undefined && before.previews.size > 0) {
      // (Every chain the one answer opened: a step on the Hydronetwork a card buys is recorded under a root of its own.)
      const roots = new Set(events.filter((event) => event.id > before.seen && event.type === 'action' && event.player === before.seat).map((event) => event.correlationId));
      for (const event of events) {
        if (event.id <= before.seen || event.type !== 'action' || event.player !== before.seat) {
          continue;
        }
        const card = event.source?.kind === 'card' || event.source?.kind === 'corporation' ? event.source.card : undefined;
        const found = card === undefined ? undefined : before.previews.get(card);
        const kind = event.category === 'card-play' ? 'play' : event.category === 'card-action' || event.category === 'corporation-action' ? 'action' : undefined;
        const preview = kind === undefined ? undefined : found?.[kind];
        if (card === undefined || kind === undefined || preview === undefined || preview.kind === 'dynamic') {
          continue;
        }
        this.looks++;
        this.open.push({picked: false, seat: before.seat, card, kind, roots, preview, branches: preview.branches.map((branch, position) => ({branch, position}))
          // (A branch that picks a SEAT may take from the very seat it pays — its rows are the answer's.)
          .filter(({branch}) => branch.available !== false && !branch.steps.some((step) => step.kind === 'input' && step.input.type === 'player'))
          .map(({branch, position}) => {
            // (A step on the Hydronetwork and a trade are NAVIGATIONS: nothing is paid by choosing them — their own answer
            // pays, under a root of its own; `hydroPromiseParity.spec` holds the first one's promise.)
            const rows: Rows = branch.steps.some((step) => step.kind === 'deltaAdvance' || step.kind === 'colonyTrade') ? new Map() : shownRows(preview, position);
            return {title: String(branch.title), rows, whole: wholeBranch(preview, branch), leftAlone: leftAlone(preview, kind, branch, rows)};
          })});
      }
    }
    const out: Array<ChipFinding> = [];
    const standing = new Set(game.openEventCorrelations());
    for (let i = this.open.length - 1; i >= 0; i--) {
      const pending = this.open[i];
      pending.roots = withTheWorldsActs(pending.roots, events);
      if ([...pending.roots].some((root) => standing.has(root))) {
        continue;
      }
      this.open.splice(i, 1);
      const paid = paidRows(events, pending.roots, pending.seat, pending.card);
      // (The deck answered: what the card then gave was nobody's to promise — Venus Orbital Survey.)
      const revealed = events.some((event) => event.type === 'card-revealed' && pending.roots.has(event.correlationId));
      const readings = pending.branches.map((branch) => ({branch, off: differences(revealed ? {...branch, whole: false} : branch, paid).filter((row) => row !== 'cards' || !pending.picked)})).sort((a, b) => a.off.length - b.off.length);
      if (readings.length === 0) {
        continue;
      }
      this.compared++;
      const available = pending.preview.branches.map((branch, position) => ({position, whole: wholeBranch(pending.preview, branch), can: branch.available !== false})).filter((branch) => branch.can);
      const reactions = reactionsOf(pending.preview, available, events.filter((event) => pending.roots.has(event.correlationId)), pending.seat, pending.card);
      this.reactions += reactions.compared;
      for (const miss of reactions.off) {
        out.push({invariant: 'P-reaction', seat: pending.seat, parts: [miss.source, miss.row, miss.foretold ? 'told' : 'untold', pending.kind],
          what: `the ${pending.kind} of ${pending.card}: the composer said ${miss.source} answers ${miss.row} ${miss.told}${miss.foretold ? '' : ' (no line of it)'} — it paid ${miss.paid}`});
      }
      const best = readings[0];
      if (process.env.DUMP === pending.card && (best.off.length > 0 || reactions.off.length > 0)) {
        const lean = (e: any) => `${e.direction === 'gain' ? '+' : '-'}${e.amount}${e.icon}${e.note ? '(' + e.note + ')' : ''}${e.current !== undefined ? `[${e.current}>${e.resulting}]` : ''}${e.vetoed ? '!veto' : ''}${e.implied ? '~' : ''}`;
        process.stderr.write(`DUMP ${pending.card} ${pending.kind}\n` + pending.preview.branches.map((b, i) => ` branch ${i} ${b.available}: ${b.effects.map(lean).join(' ')} steps ${b.steps.map((x) => x.kind).join(',')} | facts ${[...(pending.preview.forecast?.facts ?? []), ...(pending.preview.forecast?.byBranch?.[i] ?? [])].map((f) => `${f.source.name}:${f.certainty}:${f.timing}:${f.effects.map(lean).join('')}`).join(' ; ')}`).join('\n') + '\n' +
          events.filter((e) => pending.roots.has(e.correlationId)).map((e) => ` ev ${e.id}<${e.parentId ?? ''} ${e.type} ${e.player} ${(e.source as any)?.card ?? (e.source as any)?.name ?? e.source?.kind} ${e.trigger ?? ''} ${JSON.stringify({...e.impact, snapshot: undefined})}`).join('\n') + '\n');
      }
      if (best.off.length > 0) {
        const word = (of: (row: string) => number) => best.off.map((row) => `${row} ${of(row)}`).join(', ');
        out.push({invariant: 'P-chip', seat: pending.seat, parts: [pending.kind, pending.card, best.off.join('+')],
          what: `the ${pending.kind} of ${pending.card} showed ${word((row) => best.branch.rows.get(row) ?? 0)} and paid ${word((row) => sum(paid.get(row) ?? []))}${pending.branches.length > 1 ? ` (the nearest of ${pending.branches.length} branches)` : ''}`});
      }
    }
    return out;
  }
}
