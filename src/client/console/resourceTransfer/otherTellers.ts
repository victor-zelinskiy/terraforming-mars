import {Color} from '@/common/Color';
import {MarsBotTurn, botTurnKey} from '@/common/automa/MarsBotTurn';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {freshCardReactions, reactionImpactSpec} from '@/client/console/cardReaction/cardReactionModel';
import {bonusWindowPaid} from '@/client/console/startBonusGain';
import {RATING_RAIL_KEY, ResourceTransferSpec, cardResourceKey, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';

/**
 * WHAT THE REST OF THE RESPONSE DID TO THE VIEWER'S ROWS (FREEZE ZERO stage 8, slice 3 — the per-unit half of the
 * one-teller ledger). One response is not one move: the player's action ends the turn and the bot's whole turn rides the
 * same answer; a card of the table answers beside the card that was pressed. A check that compares its own promise with
 * the two views reads ALL of it on one row — and refused its reward for a change that was never its own (the freeze
 * gate on `fz/teller-ledger`, seed fz0: «Electro Catapult: stock:plants expected −1, applied −6» — the plant was paid,
 * five more went to the bot's attack; the price and the 7 M€ ticked with no token).
 *
 * Those changes are not unknown. Each has its teller's name on it, and is read off the two views:
 *  · another seat's TURN — the bot's, with its net per participant, before and after (`MarsBotTurn` step `impact`): told
 *    by the bot's own card and theatre;
 *  · the steel and the M€ of «Фора» — paid by the answer that closes its window of bonus actions, and told off its card: a card
 *    bought with two steel in that window left the row where it stood («Supercapacitors: expected −2, applied +0», #593);
 *  · a card of the table that ANSWERED — the reaction records (`GameModel.cardReactions`): told by the card-reaction
 *    stage when the host that checks did not promise it itself.
 * The check counts the first two as known moves and explains a remainder by the last; what is left after both is a change
 * nobody accounts for, and only that refuses a promise.
 */
export type RowMoves = Readonly<Record<string, number>>;

const NOTHING: RowMoves = {};

function turnsOf(view: PlayerViewModel | undefined): ReadonlyArray<MarsBotTurn> {
  const automa = view?.game?.automa;
  if (automa === undefined) {
    return [];
  }
  return automa.lastTurn === undefined ? automa.turnHistory ?? [] : [...(automa.turnHistory ?? []), automa.lastTurn];
}

/**
 * Adds one turn's moves on `viewer`'s rows. The `impact` step is the turn's whole NET on a row — but the server leaves out
 * a row an attack step already states whole (`AutomaTurnLog.finish`, `coveredByAttack`: the same before → after), so a
 * row with no impact reads its attacks. Never both: the net of a row that has one already holds the attack.
 */
function addTurnMoves(out: Record<string, number>, turn: MarsBotTurn, viewer: Color): void {
  const net = new Map<string, number>();
  for (const step of turn.steps) {
    if (step.kind === 'impact' && !step.impact.targetIsBot && step.impact.target === viewer) {
      for (const change of step.impact.changes) {
        const resource = change.resource === 'tr' ? RATING_RAIL_KEY : change.resource;
        net.set(railRowKey({channel: change.scope, resource}), change.after - change.before);
      }
    }
  }
  const attacked = new Map<string, number>();
  for (const step of turn.steps) {
    if (step.kind !== 'attack' || step.attack.target !== viewer || step.attack.removed <= 0) {
      continue;
    }
    const {resource, cardResource, card, removed} = step.attack;
    // A cube leaves a CARD: the snapshot net reads the standard rows only, so a cube is always the attack's own.
    const row = resource !== 'cube' ? railRowKey({channel: 'stock', resource}) :
      cardResource !== undefined && card !== undefined ? `${railRowKey({channel: 'card-resource', resource: cardResourceKey(cardResource)})}@${card}` : undefined;
    if (row !== undefined && !net.has(row)) {
      attacked.set(row, (attacked.get(row) ?? 0) - removed);
    }
  }
  for (const [row, amount] of [...net, ...attacked]) {
    if (amount !== 0) {
      out[row] = (out[row] ?? 0) + amount;
    }
  }
}

/**
 * THE OTHER SEATS' TURNS this response carried, as moves of the viewer's rail rows: every bot turn the view after holds
 * and the view before does not, its recorded net on this seat. Empty without a pair of views of one seat, without a bot,
 * or when its turns never touched the seat.
 */
export function otherSeatsMoves(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): RowMoves {
  const viewer = after?.thisPlayer?.color;
  if (viewer === undefined || before === undefined || after?.game?.automa === undefined) {
    return NOTHING;
  }
  // (The bot's colour is one for the game: it does not tell two turns apart here.)
  const seen = new Set(turnsOf(before).map((turn) => botTurnKey('', turn)));
  const out: Record<string, number> = {};
  for (const turn of turnsOf(after)) {
    const key = botTurnKey('', turn);
    if (!seen.has(key)) {
      seen.add(key);
      addTurnMoves(out, turn, viewer);
    }
  }
  return out;
}

/** …AND WHAT A WINDOW OF BONUS ACTIONS PAID AS IT CLOSED with this response (`startBonusGain` tells it): the viewer's own rows. */
function closedWindowMoves(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): RowMoves {
  return Object.fromEntries(bonusWindowPaid(before, after).map((spec) => [railRowKey(spec), spec.amount]));
}

/** EVERYTHING THE RESPONSE DID TO THE VIEWER'S ROWS BESIDE THE PRESS, that is a known move of its own teller: the other seats' turns, a window that closed. */
export function movesBesideThePress(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): RowMoves {
  const out: Record<string, number> = {...otherSeatsMoves(before, after)};
  for (const [row, move] of Object.entries(closedWindowMoves(before, after))) {
    out[row] = (out[row] ?? 0) + move;
  }
  return out;
}

/** The verdict's row of a spec: a card's counter is its own row (`card-resource:floater@Aurora Station`). */
function rowOf(spec: ResourceTransferSpec): string {
  return spec.channel === 'card-resource' && spec.targetCard !== undefined ? `${railRowKey(spec)}@${spec.targetCard}` : railRowKey(spec);
}

export const signed = (spec: ResourceTransferSpec): number => spec.direction === 'loss' ? -spec.amount : spec.amount;

/** What the table answered in this response on the viewer's rows, record by record (the player's own causes only). */
function answersRecorded(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined): Array<ResourceTransferSpec> {
  const viewer = after?.thisPlayer?.color;
  if (viewer === undefined || before === undefined || after === undefined) {
    return [];
  }
  return freshCardReactions(before.game?.cardReactions, after.game?.cardReactions, before.thisPlayer?.color === viewer)
    .filter((record) => record.root.player === undefined || record.root.player === viewer)
    .flatMap((record) => record.impacts)
    .flatMap((impact) => (impact.to === viewer ? reactionImpactSpec(impact) : undefined) ?? []);
}

/**
 * THE TABLE ANSWERS A STEP AT A TIME: of each promised answer, how much this response's records do NOT carry yet — for the answers they carry in part. A card lifts
 * the temperature over 0 °C, and the ocean of that mark is a step too: paid once the player has placed it, by an answer of its own, told by its own teller. (An
 * answer with no record at all is not here: it is unpaid whole, or kept by somebody who writes no records.)
 */
export function answersStillToCome(
  before: PlayerViewModel | undefined, after: PlayerViewModel | undefined, promised: ReadonlyArray<ResourceTransferSpec>,
): ReadonlyMap<ResourceTransferSpec, number> {
  const recorded = answersRecorded(before, after);
  const out = new Map<ResourceTransferSpec, number>();
  for (const spec of promised) {
    const paid = recorded.filter((each) => rowOf(each) === rowOf(spec) && (each.direction ?? 'gain') === (spec.direction ?? 'gain'))
      .reduce((sum, each) => sum + each.amount, 0);
    if (paid > 0 && paid < spec.amount) {
      out.set(spec, spec.amount - paid);
    }
  }
  return out;
}

/**
 * THE TABLE'S ANSWERS the check did not promise: the reaction records of this response that moved the viewer's rows,
 * less what the check itself promises as the table's answer (`promised` — its own `reactions`). A record raised inside
 * another seat's turn is not counted: that turn's net already holds it.
 */
export function undeclaredAnswers(
  before: PlayerViewModel | undefined, after: PlayerViewModel | undefined, promised: ReadonlyArray<ResourceTransferSpec>,
): RowMoves {
  const recorded = answersRecorded(before, after);
  if (recorded.length === 0) {
    return NOTHING;
  }
  const out: Record<string, number> = {};
  for (const spec of recorded) {
    out[rowOf(spec)] = (out[rowOf(spec)] ?? 0) + signed(spec);
  }
  for (const spec of promised) {
    const row = rowOf(spec);
    if (out[row] !== undefined) {
      out[row] -= signed(spec);
    }
  }
  return out;
}
