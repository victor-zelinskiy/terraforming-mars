import {LawSuit} from '../cards/promo/LawSuit';
import {Resource} from '../../common/Resource';
import {From, isFromPlayer} from '../logs/From';
import {BaseStock} from './StockBase';
import {IPlayer} from '../IPlayer';
import {AutomaTargeting} from '../automa/AutomaTargeting';
import {AutomaCorporations} from '../automa/corps/AutomaCorporations';
import {ParliamentHandler} from '../parliament/ParliamentHandler';
import {productionFloor} from './productionFloor';

export class Production extends BaseStock {
  constructor(player: IPlayer) {
    super(player, -5);
  }
  public add(
    resource: Resource,
    amount : number,
    options? : { log: boolean, from? : From, stealing?: boolean},
  ) {
    // MarsBot has no production: a production DECREASE regresses the mapped
    // track instead (rulebook pp.4–5), leaving the no-reactivation marker.
    if (this.player.isMarsBot && amount < 0) {
      const regressed = AutomaTargeting.regressForProduction(this.player.game, resource, -amount);
      // Mode B (§12 Q10): the bot is a full Mons Insurance beneficiary — a
      // track regress IS its production decrease. Dormant in official solo
      // (the corp is banned there, so monsInsuranceOwner is never set). An
      // attribution-less decrease (Mons' own on-play −2, "does not trigger
      // the effect below") correctly stays uninsured.
      const from = options?.from;
      if (isFromPlayer(from) && from.player.id !== this.player.id) {
        this.player.resolveInsurance();
        // The bot's OWN corporation answering the regress (CF4's policy) — only a track that actually moved.
        if (regressed > 0) {
          AutomaCorporations.onBotHarmed(this.player.game, 0);
        }
      }
      return;
    }
    // A positive write would land in dead fields the bot never reads. The
    // official Automa rules define no "increase MarsBot's production" — fail
    // loudly instead of inventing a hidden house rule; a card that hits this
    // needs an explicit per-card rule (docs/AUTOMA_PROMO_MULTIPLAYER_FRAME.md §5).
    if (this.player.isMarsBot && amount > 0) {
      throw new Error(`Positive production (${resource} +${amount}) to MarsBot is unsupported — needs an explicit Automa rule`);
    }
    const adj = productionFloor(resource);
    const delta = (amount >= 0) ? amount : Math.max(amount, -(this[resource] - adj));
    this[resource] += delta;
    this.noteGain(resource, delta);

    if (options?.log === true) {
      this.logUnitDelta(resource, amount, /* production*/ true, options.from, options.stealing);
    }

    this.player.game?.events?.recordResourceDelta(this.player, resource, delta, /* production*/ true, options?.from, options?.stealing, this[resource]);

    const from = options?.from;
    if (isFromPlayer(from)) {
      LawSuit.resourceHook(this.player, delta, from.player);

      // Mons Insurance hook
      if (delta < 0 && from.player.id !== this.player.id) {
        this.player.resolveInsurance();
      }
    }

    const events = this.player.game?.events;
    for (const card of this.player.tableau) {
      if (card.onProductionGain === undefined) {
        continue;
      }
      if (events !== undefined) {
        events.withEffect(this.player, card, 'production-gain', () => card.onProductionGain?.(this.player, resource, amount));
      } else {
        card.onProductionGain(this.player, resource, amount);
      }
    }

    // Turmoil Redux: the Greens' passive (plant / heat production → M€
    // production) and the chairman quest, on the ACTUAL delta applied.
    ParliamentHandler.onProductionChanged(this.player, resource, delta);
  }
}
