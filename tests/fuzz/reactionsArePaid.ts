import {Color} from '../../src/common/Color';
import {CardName} from '../../src/common/cards/CardName';
import {EventSource} from '../../src/common/events/EventSource';
import {GameEvent} from '../../src/common/events/GameEvent';
import {ActionEffect, ActionPreview} from '../../src/common/models/ActionPreviewModel';
import {EffectForecastFact} from '../../src/common/models/EffectForecastModel';
import {TileType} from '../../src/common/TileType';
import {Units} from '../../src/common/Units';
import {cardResourceIcon} from '../../src/server/cards/actionPreviews';

/*
 * WHAT THE COMPOSER SAYS THE TABLE WILL ANSWER IS WHAT THE TABLE ANSWERS (the third judge, after `shownIsPaid.ts` and
 * `chipsArePaid.ts`): the forecast's facts — every reacting card, corporation and party, of every seat — against the
 * effects the event stream recorded inside the same chain.
 */

/** `<owner>:<source>` → `<seat>/<row>` → the sum. */
type Ledger = Map<string, Map<string, number>>;

const UNITS: ReadonlySet<string> = new Set(Units.keys);

function put(ledger: Ledger, source: string, row: string, n: number): void {
  const rows = ledger.get(source) ?? new Map<string, number>();
  rows.set(row, (rows.get(row) ?? 0) + n);
  ledger.set(source, rows);
}

function rowOf(effect: ActionEffect): string | undefined {
  if (effect.diverted !== undefined || effect.vetoed !== undefined || effect.world === true || effect.icons !== undefined) {
    return undefined;
  }
  if (effect.icon === 'tr') {
    return 'tr';
  }
  if (effect.icon === 'cards') {
    return 'cards';
  }
  if (effect.note === 'on this card') {
    return `on it:${effect.icon}`;
  }
  if (effect.note === 'on the played card') {
    return `on the played card:${effect.icon}`;
  }
  return !UNITS.has(effect.icon) ? undefined : effect.note === 'production' ? `production:${effect.icon}` : `stock:${effect.icon}`;
}

const certaintyOf = (fact: EffectForecastFact) => fact.certainty === 'conditional' ? fact.condition?.chosen?.certainty ?? 'unknown' : fact.certainty;

/** The facts of one branch: what each source promises — and the sources whose answer is not a number before the press. */
function told(preview: ActionPreview, branch: number, seat: Color): {promised: Ledger, open: ReadonlySet<string>} {
  const promised: Ledger = new Map();
  const open = new Set<string>();
  for (const fact of [...(preview.forecast?.facts ?? []), ...(preview.forecast?.byBranch?.[branch] ?? [])]) {
    const source = `${fact.source.owner}:${fact.source.name}`;
    const certainty = certaintyOf(fact);
    // (A rule's line — a bonus step of a scale — is paid with the card's own chips: `chipsArePaid.shownRows`.)
    if (certainty === 'no' || certainty === 'skipped' || fact.source.kind === 'rule') {
      // (…but a bonus step that ASKS — Amazonis' colony at 16 % Venus — wakes the table by its answer.)
      if (certainty === 'exact' && fact.effects.length === 0) {
        open.add(source);
      }
      continue;
    }
    if (certainty !== 'exact' || fact.timing === 'after-placement' || fact.timing === 'on-draw') {
      open.add(source);
      continue;
    }
    const to = fact.recipient.kind === 'you' ? seat : fact.recipient.color;
    for (const effect of fact.effects) {
      const row = rowOf(effect);
      if (row === undefined) {
        open.add(source);
      } else {
        put(promised, source, `${to}/${row}`, effect.direction === 'gain' ? effect.amount : -effect.amount);
      }
    }
  }
  return {promised, open};
}

const nameOf = (source: EventSource | undefined): string | undefined => source === undefined ? undefined :
  'card' in source ? source.card : 'name' in source ? String(source.name) : source.kind === 'resolution' ? source.id : undefined;

/** The triggers a PLAY pulls by itself, wherever its tile lands — past the first tile every other one is the cell's. */
const OF_THE_PLAY: ReadonlySet<string> = new Set(['card-played', 'card-played-by-any', 'tag-added']);

/** Whose answers are counted past a tile: every one's, none's, or those to the tiles the card did not lay itself. */
type PastTile = 'all' | 'none' | 'not the card\'s';

/** What the chain's effects paid, by the marker each of them stands under. */
function answered(chain: ReadonlyArray<GameEvent>, played: CardName, past: PastTile, own: ReadonlySet<TileType>): Ledger {
  const paid: Ledger = new Map();
  // (THE CUT FALLS AT THE CARD'S OWN TILE: the ocean of 0 °C may land before it — Metallic Asteroid's — and its rating is in the
  // composer's sum. The stream names both by the card, so the tile itself tells them apart. And once the card's own tile stands,
  // the cut stays: the ocean its CELL prints — Lava Flows on a Hellas pole, fuzz 2081220855 — opened the count again.)
  let behind: 'none' | 'bonus' | 'own' = 'none';
  const markers = new Map<number, GameEvent>();
  for (const event of chain) {
    if (event.type === 'tile-placed') {
      behind = behind !== 'own' && event.tile === TileType.OCEAN && own.size > 0 && !own.has(TileType.OCEAN) ? 'bonus' : 'own';
    }
    if (event.type === 'effect-triggered' &&
        (behind === 'none' || past === 'all' || (past !== 'none' && behind === 'bonus') || OF_THE_PLAY.has(String(event.trigger)))) {
      markers.set(event.id, event);
    }
  }
  for (const event of chain) {
    const marker = event.parentId === undefined ? undefined : markers.get(event.parentId);
    const name = nameOf(marker?.source);
    if (marker === undefined || name === undefined || event.player === undefined) {
      continue;
    }
    const owner = marker.source !== undefined && 'owner' in marker.source && marker.source.owner !== undefined ? marker.source.owner : marker.player;
    const source = `${owner}:${name}`;
    const take = (row: string, n: number): void => {
      if (n !== 0) {
        put(paid, source, `${event.player}/${row}`, n);
      }
    };
    Units.keys.forEach((unit) => {
      take(`stock:${unit}`, event.impact.stock?.[unit] ?? 0);
      take(`production:${unit}`, event.impact.production?.[unit] ?? 0);
    });
    take('tr', event.impact.tr ?? 0);
    take('cards', event.impact.cardsDrawn ?? 0);
    (event.impact.cardResources ?? []).forEach((moved) => {
      const icon = cardResourceIcon(moved.cardResource);
      take(moved.target === name ? `on it:${icon}` : moved.target === played ? `on the played card:${icon}` : `elsewhere:${icon}`, moved.amount);
    });
  }
  return paid;
}

export type ReactionReading = {compared: number, off: ReadonlyArray<{source: string, row: string, told: number, paid: number, foretold: boolean}>};

/** The branch whose facts come nearest to what the table answered. */
export function reactionsOf(preview: ActionPreview, branches: ReadonlyArray<{position: number, whole: boolean}>, chain: ReadonlyArray<GameEvent>, seat: Color, played: CardName): ReactionReading {
  // (A rating or a step that comes after the tile — the 0 °C ocean's — is in the composer's sum or left to the cell's
  // dossier: either reading is honest.)
  const own = new Set(preview.branches.flatMap((branch) => branch.steps).flatMap((step) => step.kind === 'boardPlacement' && step.tileType !== undefined ? [step.tileType] : []));
  const [paid, withBonus, withCell] = (['none', 'not the card\'s', 'all'] as const).map((past) => answered(chain, played, past, own));
  const tile = chain.some((event) => event.type === 'tile-placed');
  const readings = branches.map(({position, whole}): ReactionReading => {
    const {promised, open} = told(preview, position, seat);
    const known = new Set([...(preview.forecast?.facts ?? []), ...Object.values(preview.forecast?.byBranch ?? {}).flat()].map((fact) => `${fact.source.owner}:${fact.source.name}`));
    // (A pick the player may decline — Aquatic Research Station's «you may also add 1 data» — takes its answers with it.)
    const declinable = preview.branches[position].steps.some((step) => step.kind === 'input' && step.input.type === 'or');
    // (An answer nobody foretold is a finding only where the press decided everything: a pick, an amount, a question the
    // table asks or a cell on the way may have woken it. And a line whose trigger is the tile's comes after it — the cell's dossier tells that one.)
    const sources = [...new Set([...promised.keys(), ...paid.keys()])].filter((source) => !open.has(source) && (known.has(source) ? !((tile || declinable) && !paid.has(source)) : whole && !tile && open.size === 0));
    const off = sources.flatMap((source) => {
      const [says, pays, bonus, all] = [promised, paid, withBonus, withCell].map((ledger) => ledger.get(source) ?? new Map<string, number>());
      return [...new Set([...says.keys(), ...pays.keys()])].filter((row) => {
        const [told, least, most] = [says.get(row) ?? 0, pays.get(row) ?? 0, all.get(row) ?? 0];
        // (More than the line said, behind an answer of the player's or the table's: a copy, a microbe put here, a colony
        // built. And a loss «of up to N» takes what the payment left.)
        return told !== least && told !== most && told !== (bonus.get(row) ?? 0) && !((open.size > 0 || !whole) && (told === 0 || least / told > 1)) && !(told < 0 && least <= 0 && least > told);
      })
        .map((row) => ({source: source.slice(source.indexOf(':') + 1), row: row.slice(row.indexOf('/') + 1), told: says.get(row) ?? 0, paid: pays.get(row) ?? 0, foretold: known.has(source)}));
    });
    return {compared: sources.length, off};
  });
  return readings.sort((a, b) => a.off.length - b.off.length)[0] ?? {compared: 0, off: []};
}
