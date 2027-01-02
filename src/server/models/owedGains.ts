import {EffectForecastFact} from '../../common/models/EffectForecastModel';
import {ActionEffect} from '../../common/models/ActionPreviewModel';
import {Resource} from '../../common/Resource';
import {Units} from '../../common/Units';
import {CardName} from '../../common/cards/CardName';
import {message} from '../logs/MessageBuilder';
import * as forecast from '../cards/effectForecastPreviews';
import {GainProduction} from '../deferredActions/GainProduction';
import {GainResourcesDeferred} from '../deferredActions/GainResourcesDeferred';
import {GainStock} from '../deferredActions/GainStock';
import {IDeferredAction} from '../deferredActions/DeferredAction';
import {IPlayer} from '../IPlayer';

/*
 * WHAT THE ANSWER ON STAGE ALSO BRINGS — the gains an EARLIER step of the same chain has earned, standing in the queue behind the question the player is asked now
 * (#582, the fault census: Eccentric Sponsor asks which card to play; Sagitta's 4 M€ for the Sponsor itself wait behind that question, and come with the card's own
 * 1 — the sheet said «+1», the purse gained five. And Splice's question, «a microbe or 2 M€», stands over the owner's own 2).
 *
 * Read off the queue, never derived: only an action that says its amount is stated, and only while a question stands (an empty queue owes nothing). What is asked
 * before they are reached may put them off to a later answer, never cancel them. Read-only.
 */

function gainsOf(action: IDeferredAction<unknown>): ReadonlyArray<ActionEffect> {
  const gain = (icon: Resource | string, amount: number, production = false): Array<ActionEffect> =>
    amount > 0 ? [{direction: 'gain', icon, amount, ...(production ? {note: 'production'} : {})}] : [];
  if (action instanceof GainResourcesDeferred) {
    return gain(action.resource, action.options.count ?? 1);
  }
  if (action instanceof GainProduction) {
    return gain(action.resource, action.options.count ?? 1, true);
  }
  return action instanceof GainStock ? Units.keys.flatMap((key) => gain(key, action.units[key])) : [];
}

export function owedGainFacts(player: IPlayer): Array<EffectForecastFact> {
  if (player.getWaitingFor() === undefined) {
    return [];
  }
  return player.game.deferredActions.queuedFor(player).flatMap((action, at) => {
    const source = action.eventContext?.source;
    const effects = gainsOf(action);
    // (Only what a card pays: a gain with no card behind it has no name to stand under.)
    if (effects.length === 0 || (source?.kind !== 'card' && source?.kind !== 'corporation')) {
      return [];
    }
    const cause: CardName | undefined = action.eventContext?.cause?.card;
    return [forecast.exact(
      {kind: source.kind, name: source.card, owner: player.color, channel: action.eventContext?.trigger ?? 'card-played'}, effects,
      cause === undefined || cause === source.card ? 'Earned before this question, paid with its answer' :
        message('Earned by ${0}, paid with this answer', (b) => b.cardName(cause)),
      {id: `owed-${at}`, ...forecast.AFTER_CARD_GAIN})];
  });
}
