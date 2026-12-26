import {Color} from '../../src/common/Color';
import {CardName} from '../../src/common/cards/CardName';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {ActionEffect} from '../../src/common/models/ActionPreviewModel';
import {PlayerInputModel, SelectCardModel} from '../../src/common/models/PlayerInputModel';
import {Units} from '../../src/common/Units';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {Server} from '../../src/server/models/ServerModel';

/*
 * WHAT A PICKER SAYS OF THE CARD PICKED IS WHAT THAT CARD GETS AND PAYS (the fifth judge): a live «add N to a card» tells
 * each candidate how many units would land on it (`resourceGainPrompt.amount`) and what that card itself would answer
 * (`extraByCard` — Main Belt Asteroids' titanium for an asteroid landing HERE). Held to the event stream of the answer.
 */
export type PickFinding = {parts: ReadonlyArray<string>, what: string, seat: Color};

type Asked = {seat: Color, seen: number, card: CardName, amount: number | undefined, extra: ReadonlyArray<ActionEffect>};

/** The one card an answer picks for a gain, and the picker it answers — nested in a choice too (the Scientists' «data or microbe»). */
function pickIn(answer: unknown, model: PlayerInputModel | undefined): {card: CardName, prompt: SelectCardModel} | undefined {
  if (answer === null || typeof answer !== 'object' || model === undefined) {
    return undefined;
  }
  const node = answer as {type?: unknown, cards?: unknown, index?: unknown, response?: unknown};
  if (node.type === 'or' && model.type === 'or' && typeof node.index === 'number') {
    return pickIn(node.response, model.options[node.index]);
  }
  return node.type === 'card' && model.type === 'card' && model.resourceGainPrompt !== undefined && Array.isArray(node.cards) && node.cards.length === 1 ?
    {card: node.cards[0] as CardName, prompt: model} : undefined;
}

function rowOf(effect: ActionEffect): string | undefined {
  return effect.icon === 'cards' || effect.icon === 'tr' ? effect.icon :
    !Units.keys.some((unit) => unit === effect.icon) ? undefined : `${effect.note === 'production' ? 'production' : 'stock'}:${effect.icon}`;
}

export class PickIsPaid {
  public compared = 0;
  /** The answers of a picked card its picker had told (`effect-triggered`, by id): the pick's to tell, and no other surface's. */
  public readonly told = new Set<number>();
  private asked: Asked | undefined;

  public look(player: IPlayer, answer: InputResponse): void {
    this.asked = undefined;
    const standing = player.getWaitingFor();
    const pick = standing === undefined ? undefined : pickIn(answer, Server.getWaitingFor(player, standing));
    if (pick === undefined) {
      return;
    }
    const events = player.game.events.events;
    const meta = pick.prompt.resourceGainPrompt;
    this.asked = {seat: player.color, seen: events[events.length - 1]?.id ?? -1, card: pick.card, amount: meta?.amount, extra: meta?.extraByCard?.[pick.card] ?? []};
  }

  public judge(game: IGame): Array<PickFinding> {
    const asked = this.asked;
    this.asked = undefined;
    if (asked === undefined) {
      return [];
    }
    const behind = game.events.events.filter((event) => event.id > asked.seen && event.player === asked.seat);
    const units = (event: typeof behind[number]) => event.impact.cardResources?.find((gain) => gain.target === asked.card)?.amount ?? 0;
    const landing = behind.find((event) => event.type === 'card-resource-changed' && units(event) > 0);
    if (landing === undefined) {
      return []; // (A pick made before its amount exists — Arboretum's, whose cell is chosen after it — or a step a law took away.)
    }
    this.compared++;
    const out: Array<PickFinding> = [];
    const find = (row: string, said: number, paid: number) => out.push({seat: asked.seat, parts: [asked.card, row],
      what: `the picker said ${row} ${said} of ${asked.card}, and the pick paid ${paid}`});
    if (asked.amount !== undefined && asked.amount !== units(landing)) {
      find('units', asked.amount, units(landing));
    }
    // The card's own answer to this landing: up to the next one, which wakes its own.
    const next = behind.find((event) => event.id > landing.id && event.type === 'card-resource-changed' && units(event) > 0)?.id ?? Infinity;
    const answers = new Set(behind.filter((event) => event.id > landing.id && event.id < next && event.type === 'effect-triggered' && event.trigger === 'resource-added' &&
      event.source !== undefined && 'card' in event.source && event.source.card === asked.card).map((event) => event.id));
    const paid = (row: string, own: boolean): number => behind.filter((event) => event.id > landing.id && (!own || (event.parentId !== undefined && answers.has(event.parentId))))
      .reduce((sum, event) => sum + (row === 'cards' ? event.impact.cardsDrawn ?? 0 : row === 'tr' ? event.impact.tr ?? 0 :
        (row.startsWith('production:') ? event.impact.production : event.impact.stock)?.[row.slice(row.indexOf(':') + 1) as keyof Units] ?? 0), 0);
    const says = new Map<string, number>();
    asked.extra.forEach((effect) => {
      const row = rowOf(effect);
      if (row !== undefined) {
        says.set(row, (says.get(row) ?? 0) + (effect.direction === 'gain' ? effect.amount : -effect.amount));
      }
    });
    for (const [row, said] of says) {
      // (The tail is the giver's too: Frontier Labs draws a card for a candidate with no science tag.)
      if (said !== paid(row, true) && said !== paid(row, false)) {
        find(row, said, paid(row, false));
      }
    }
    if (says.size > 0) {
      answers.forEach((id) => this.told.add(id));
    }
    return out;
  }
}
