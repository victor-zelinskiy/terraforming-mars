import {MAX_FLEET_SIZE} from '../../common/constants';
import {CardName} from '../../common/cards/CardName';
import {ColoniesHandler} from '../colonies/ColoniesHandler';
import {AndOptions} from '../inputs/AndOptions';
import {CanAffordOptions, IPlayer} from '../IPlayer';
import {ENERGY_TRADE_COST, MC_TRADE_COST, TITANIUM_TRADE_COST} from '../../common/constants';
import {IColony, TradeTerms} from '../colonies/IColony';
import {ITradeDestination} from '../colonies/ITradeDestination';
import {availableFleetDocks} from '../colonies/FleetDock';
import {tradeDestinationPick, tradeThrough} from '../colonies/tradeDoor';
import {SelectPaymentDeferred} from '../deferredActions/SelectPaymentDeferred';
import {Resource} from '../../common/Resource';
import {TradeWithTitanFloatingLaunchPad} from '../cards/colonies/TitanFloatingLaunchPad';
import {TradeWithAutomatedConvoys} from '../cards/turmoilRedux/AutomatedConvoys';
import {TradeWithVeynonDynamics} from '../cards/turmoilRedux/VeynonDynamics';
import {OrOptions} from '../inputs/OrOptions';
import {SelectOption} from '../inputs/SelectOption';
import {IColonyTrader} from '../colonies/IColonyTrader';
import {TradeWithCollegiumCopernicus} from '../cards/pathfinders/CollegiumCopernicus';
import {message} from '../logs/MessageBuilder';
import {SelectAmount} from '../inputs/SelectAmount';
import {InputError} from '../inputs/InputError';
import {cardEffect} from '../inputs/choiceContext';
import {DeltaWorks} from '../cards/delta/DeltaWorks';
import {TradeWithDarksideSmugglersUnion} from '../cards/moon/DarksideSmugglersUnion';
import {TradeWithUnity} from '../parliament/TradeWithUnity';
import {Payment} from '../../common/inputs/Payment';
import {TradeWithHectateSpeditions} from '../cards/underworld/HecateSpeditions';
import {ColonyName} from '../../../src/common/colonies/ColonyName';
import {DisabledOptionModel} from '../../common/models/PlayerInputModel';

/**
 * The reason NO door lifts: every cell of the track a cube may stand on is
 * taken (the marker keeps one of its own). An English i18n key.
 */
export const NO_FREE_TRACK_CELL_REASON = 'No free cell on the colony track';

/**
 * What a DOOR of a build tells the one reason function
 * (`Colonies.buildBlockedReason`) about itself.
 */
export type BuildDoorOptions = {
  /** «Even if you already have a colony there» — lifts «You already have a colony here». */
  allowDuplicate?: boolean,
  /** «This ignores the 3-colony limit» — lifts «Colony is full» (and nothing else). */
  ignoreLimit?: boolean,
  /** What the TR of a build bonus must be affordable WITH (a card not yet paid folds its price in). */
  canAffordOptions?: number | CanAffordOptions,
  /** Overrides the tile's own flag for a tile judged BEFORE it entered the game (TR10). */
  active?: boolean,
};

export class Colonies {
  private player: IPlayer;

  /** The number of trade fleets assigned to this player. */
  private fleetSize: number = 1;
  /** The number of consumed trade fleets. When this == `fleetSize` the player has no trade fleets. */
  public usedTradeFleets: number = 0;
  // When trading you may increase the Colony track this many steps.
  public tradeOffset: number = 0;

  // When trading you many use this many fewer resources of the trading type.
  public tradeDiscount: number = 0;

  public victoryPoints: number = 0; // Titania Colony VP
  public cardDiscount: number = 0; // Iapetus Colony

  constructor(player: IPlayer) {
    this.player = player;
  }

  /**
   * Returns `true` if this player can execute a trade.
   */
  public canTrade(opts: {colonyOnly?: boolean, terms?: TradeTerms} = {}) {
    return this.tradeBlockedReason(opts) === undefined;
  }

  /**
   * Why `canTrade()` is false — ONE named blocker (an English i18n key), or
   * `undefined` when a trade IS possible. It lives right beside the gate ON
   * PURPOSE: `canTrade()` is now literally derived from it, so the explanation
   * and the rule are the same code and can never drift.
   *
   * The three conditions are three DIFFERENT stories and a card asking "why
   * can't I trade" must tell the right one. «Нет колонии для торговли» used to
   * absorb all of them, and the most common by far — the player's only trade
   * fleet is already out — is not about colonies at all.
   *
   * Ordered by how ABSOLUTE the blocker is: a game-wide embargo outranks the
   * player's own fleet count, which outranks the state of the board.
   *
   * A trade needs a DESTINATION, and a colony is one of two: a free fleet
   * dock of the player's own (`FleetDock.ts` — a card the fleet is sent to
   * instead of a colony) keeps the trade possible with every tile visited.
   * `colonyOnly` asks the historical question («is there a COLONY to trade
   * with») for the doors that offer colonies alone and would otherwise open
   * an empty pick (the out-of-scope card actions: Darkside Smugglers' Union,
   * Collegium Copernicus).
   *
   * `terms` — WHOSE terms the colonies are judged by: the best any usable path offers (the trade action, whose payer is
   * still to be chosen), or ONE PATH's own. A card's door is a path already chosen: a colony legal only through the
   * Unity action's extra step is not one it can trade with — judged by the best, it opened an empty pick (#408).
   */
  public tradeBlockedReason(opts: {colonyOnly?: boolean, terms?: TradeTerms} = {}): string | undefined {
    if (this.player.game.tradeEmbargo === true) {
      return 'Trade embargo is in effect';
    }
    if (this.getFleetSize() <= this.usedTradeFleets) {
      return 'No trade fleet available';
    }
    const game = this.player.game;
    const terms = opts.terms ?? this.bestTradeTerms();
    if (ColoniesHandler.tradeableColonies(game, this.player, terms).length === 0) {
      if (opts.colonyOnly !== true && availableFleetDocks(this.player).length > 0) {
        return undefined;
      }
      // An open colony that REFUSES this player (the Turmoil Redux Pluto with
      // no card to hold its data) is named by its own reason — «no colony
      // available» would hide a tile that is plainly on the table.
      const refused = ColoniesHandler.blockedColonies(game, this.player, terms);
      return refused.length > 0 ? refused[0].reason : 'No colony available to trade with';
    }
    return undefined;
  }

  /**
   * The longest track reach any USABLE payment path grants (the Unity
   * action's «advance 1 step first») — what the trade OFFER is judged by, so
   * a colony legal through that path alone is not refused up front. The
   * chosen path re-judges at the submit (`tradeWithColony`).
   */
  public bestBonusTradeOffset(): number {
    return this.bestTradeTerms().bonusTradeOffset;
  }

  /**
   * THE BEST TERMS ANY USABLE PATH OFFERS — the longest reach and the
   * cheapest M€ fee, each over the paths the player can actually take. What
   * the OFFER is judged by (`tradeColonyPick`, `colonyTradeBlocks`), so a
   * colony that only a costless path leaves legal (the Redux Venus's 1st
   * position needs 4 M€ ON TOP of the fee — a player with 10 M€ and 3 energy
   * has them through energy, not through M€) is not refused up front; the
   * CHOSEN path re-judges at the submit with its own terms.
   */
  public bestTradeTerms(): Required<TradeTerms> {
    let bonusTradeOffset = 0;
    let feeMegacredits: number | undefined;
    for (const handler of this.tradeHandlers()) {
      if (handler.canUse()) {
        bonusTradeOffset = Math.max(bonusTradeOffset, handler.bonusTradeOffset ?? 0);
        const fee = handler.feeMegacredits ?? 0;
        feeMegacredits = feeMegacredits === undefined ? fee : Math.min(feeMegacredits, fee);
      }
    }
    return {bonusTradeOffset, feeMegacredits: feeMegacredits ?? 0};
  }

  /** The terms ONE path brings to a colony's judgement (see `TradeTerms`). */
  public static termsOf(handler: IColonyTrader): Required<TradeTerms> {
    return {bonusTradeOffset: handler.bonusTradeOffset ?? 0, feeMegacredits: handler.feeMegacredits ?? 0};
  }

  public coloniesTradeAction(): AndOptions | undefined {
    const game = this.player.game;
    if (game.gameOptions.coloniesExtension && this.canTrade()) {
      return this.tradeWithColony();
    }
    return undefined;
  }

  /**
   * Every way this player could pay a trade fee, in offer order. ONE list: the
   * live trade action builds its payment OrOptions from it AND
   * {@link potentialTradeCount} asks it whether any path is usable — so the
   * "can I afford a trade at all" question can never drift from the options the
   * player is actually shown. Construction is read-only (a handler only reads
   * the player's stock / cards to compute its own fee).
   */
  private tradeHandlers(): Array<IColonyTrader> {
    const player = this.player;
    return [
      // Turmoil Redux: the Unity party action — a free trade, once per generation.
      new TradeWithUnity(player),
      new TradeWithDarksideSmugglersUnion(player),
      new TradeWithTitanFloatingLaunchPad(player),
      new TradeWithAutomatedConvoys(player),
      new TradeWithVeynonDynamics(player),
      new TradeWithCollegiumCopernicus(player),
      new TradeWithHectateSpeditions(player),
      new TradeWithEnergy(player),
      new TradeWithTitanium(player),
      new TradeWithMegacredits(player),
    ];
  }

  /** Trade fleets in this player's supply (never negative). */
  public freeTradeFleets(): number {
    return Math.max(0, this.getFleetSize() - this.usedTradeFleets);
  }

  /**
   * TURN-INDEPENDENT PROJECTION: how many more trades this player could
   * execute in the current game state — `min(tradeable colonies + available
   * fleet docks, free fleets)`, and 0 when a trade is impossible at all.
   *
   * It reuses the authoritative validators rather than restating them:
   * `tradeBlockedReason()` (embargo / fleet / an open colony) and the SAME
   * {@link tradeHandlers} list the live action offers, so special effects,
   * alternative payment paths (Titan Floating Launch-Pad, Collegium Copernicus,
   * Darkside Smugglers' Union, Hecate Speditions) and per-game discounts are all
   * already accounted for. Read-only.
   *
   * Deliberately NOT folded into `tradeBlockedReason()`: that predicate backs
   * `canTrade()`, which several cards use as their own `canAct` gate — widening
   * it would change game rules, not just the display.
   */
  public potentialTradeCount(): number {
    if (this.player.game.gameOptions.coloniesExtension !== true) {
      return 0;
    }
    if (this.tradeBlockedReason() !== undefined) {
      return 0;
    }
    if (!this.tradeHandlers().some((handler) => handler.canUse())) {
      return 0; // a free fleet and an open colony, but nothing to pay the fee with
    }
    const colonies = ColoniesHandler.tradeableColonies(this.player.game, this.player, this.bestTradeTerms()).length;
    // Every available fleet dock is one more destination a free fleet can go to.
    return Math.min(colonies + availableFleetDocks(this.player).length, this.freeTradeFleets());
  }

  private tradeWithColony(): AndOptions | undefined {
    const player = this.player;
    const handlers = this.tradeHandlers();

    let selected: IColonyTrader | undefined = undefined;

    const howToPayForTrade = new OrOptions()
      .setTitle('Pay trade fee')
      .setButtonLabel('Pay');
    const disabledPayments: Array<DisabledOptionModel> = [];
    handlers.forEach((handler) => {
      const metadata = handler.optionMetadata?.();
      if (handler.canUse()) {
        const option = new SelectOption(handler.optionText()).andThen(() => {
          selected = handler;
          return undefined;
        });
        if (metadata !== undefined) {
          option.withMetadata(metadata);
        }
        howToPayForTrade.options.push(option);
      } else {
        // Show an unusable payment path as a DISABLED option WITH its reason.
        // The gate is the REASON alone: metadata is a presentation extra (the
        // resource chip), and requiring it too hid every card trader — the
        // player owning Titan Floating Launch-Pad simply lost the option with no
        // word of why. A trader returns `undefined` only when the player does not
        // own the card at all, which is the one case with nothing to explain.
        const reason = handler.disabledReason?.();
        if (reason !== undefined) {
          disabledPayments.push({title: handler.optionText(), metadata, reason});
        }
      }
    });

    if (howToPayForTrade.options.length === 0) {
      return undefined;
    }
    howToPayForTrade.setDisabledOptions(disabledPayments);

    // The OFFER is judged by the BEST usable path (the Unity +1's reach, the
    // cheapest M€ fee — the same list the options above were built from); a
    // colony refusing the player at every reach is DISABLED with its reason,
    // never dropped. The pick is of a DESTINATION: the colony tiles and the
    // player's fleet-dock cards (`tradeDestinationPick`) — a
    // dock alone, with every tile visited, is a legal pick.
    const selectColony = tradeDestinationPick(player, 'Select colony tile for trade', 'trade', this.bestTradeTerms(),
      (destination) => {
        const trader: IColonyTrader | undefined = selected;
        if (trader === undefined) {
          throw new Error('Unexpected condition: no trade funding source selected when trading.');
        }
        // The CHOSEN path may reach less than the offer did (M€ where only
        // the Unity step lifted the Redux Pluto's refusal), or TAKE the M€ the
        // colony needs on top (the Redux Venus's 1st position): re-judged by
        // the chosen path BEFORE anything is paid — a named rejection, never
        // a fee paid into nothing.
        const refusal = destination.tradeBlockedReason(player, Colonies.termsOf(trader));
        if (refusal !== undefined) {
          throw new InputError(refusal);
        }
        // Root the chain at this TOP-LEVEL trade so the fee, reward and colony
        // bonuses group under it — the one scope every door of the trade opens
        // (`tradeThrough`), here with the action's own headline.
        tradeThrough(player, trader, destination, {headline: true});
      });

    return new AndOptions(howToPayForTrade, selectColony)
      .setTitle('Trade with a colony tile')
      .setButtonLabel('Trade');
  }

  /**
   * THE ONE READING of «may this player build a colony on this tile»:
   * `undefined` when they may, else the ONE reason (an English i18n key), the
   * conditions asked in order. `getPlayableColonies` filters by it,
   * `BuildColony` names its disabled tiles by it, and a tile that is about to
   * ENTER the game is projected by it (`ReplaceColonyTile` — Turmoil Redux
   * TR10's «place a colony on it, if possible»): `active` overrides the tile's
   * own flag for a tile judged BEFORE it entered (its activity is decided at
   * the entry — `ColoniesHandler.colonyTileWillEnterActive`).
   *
   * The last two are TR-affordability the client cannot compute: building on
   * Europa raises a global parameter and Leavitt raises TR directly (Pharmacy
   * Union), so the player must afford that TR gain where it is taxed.
   *
   * THE 3-COLONY LIMIT IS A RULE OF THIS DOOR, not a bound of the cube array:
   * `ignoreLimit` lifts «Colony is full» for the build that asks with it
   * (Turmoil Redux TR25 Exclusive Colony — «this ignores the 3-colony limit»)
   * and nothing else. It is independent of `allowDuplicate` («even if you
   * already have a colony there» is the other printed clause): `ignoreLimit`
   * alone on a full tile carrying the player's cube answers «You already have
   * a colony here». What NO flag lifts is the PHYSICAL limit — a cube needs a
   * cell of the track and the marker keeps one of its own
   * (`IColony.hasFreeTrackCell`), named here before the build is offered.
   */
  public buildBlockedReason(colony: IColony, options: BuildDoorOptions = {}): string | undefined {
    const canAffordOptions = options.canAffordOptions ?? 0;
    const afford: CanAffordOptions = typeof canAffordOptions === 'number' ? {cost: canAffordOptions} : canAffordOptions;
    if ((options.active ?? colony.isActive) === false) {
      return 'Colony is inactive';
    }
    if (options.ignoreLimit !== true && colony.isFull()) {
      return 'Colony is full';
    }
    if (!colony.hasFreeTrackCell()) {
      return NO_FREE_TRACK_CELL_REASON;
    }
    if (options.allowDuplicate !== true && colony.colonies.includes(this.player.id)) {
      return 'You already have a colony here';
    }
    if (colony.name === ColonyName.EUROPA && !this.player.canAfford({...afford, tr: {oceans: 1}})) {
      return 'Cannot afford the TR increase to build here';
    }
    if (colony.name === ColonyName.LEAVITT) {
      const pharmacyUnion = this.player.tableau.get(CardName.PHARMACY_UNION);
      if ((pharmacyUnion?.resourceCount ?? 0) > 0 && !this.player.canAfford({...afford, tr: {tr: 1}})) {
        return 'Cannot afford the TR increase to build here';
      }
    }
    return undefined;
  }

  /**
   * The tiles a build may land on — `buildBlockedReason` as a filter. The
   * upstream positional form (`allowDuplicate`, `canAffordOptions`) stays; a
   * door with more to say hands the door's own options instead (`ignoreLimit`
   * — Turmoil Redux TR25).
   */
  public getPlayableColonies(allowDuplicate: boolean | BuildDoorOptions = false, canAffordOptions: number | CanAffordOptions = 0) {
    const options: BuildDoorOptions = typeof allowDuplicate === 'boolean' ? {allowDuplicate, canAffordOptions} : allowDuplicate;
    return this.player.game.colonies
      .filter((colony) => this.buildBlockedReason(colony, options) === undefined);
  }

  public getVictoryPoints(): number {
    return this.player.colonies.victoryPoints;
  }

  public getFleetSize(): number {
    return this.fleetSize;
  }

  public increaseFleetSize(): void {
    if (this.fleetSize < MAX_FLEET_SIZE) {
      this.fleetSize++;
    }
  }

  public decreaseFleetSize(): void {
    // This fleet size management is a little tricky, because with The Moon, it's possible to
    // have more fleets than MAX_FLEET_SIZE which are then discarded.
    if (this.fleetSize > 0) {
      this.fleetSize--;
    }
  }

  public setFleetSize(fleetSize: number) {
    this.fleetSize = fleetSize;
  }

  public returnTradeFleets(): void {
    const syndicatePirateRaider = this.player.game.syndicatePirateRaider;
    // Syndicate Pirate Raids hook. If it is in effect, then only the syndicate pirate raider will
    // retrieve their fleets.
    // See Colony.ts for the other half of this effect, and Game.ts which disables it.
    if (syndicatePirateRaider === undefined) {
      this.usedTradeFleets = 0;
    } else if (syndicatePirateRaider === this.player.id) {
      // CEO effect: Disable all other players from trading next gen,
      // but free up all colonies (don't leave their trade fleets stuck there)
      if (this.player.tableau.has(CardName.HUAN)) {
        for (const player of this.player.opponents) {
          // Magic number high enough to disable other players' trading
          player.colonies.usedTradeFleets = 50;
        }
      }
      this.usedTradeFleets = 0;
    }
  }
}

/**
 * Record (analytics only) the trade resources a TRADE-DISCOUNT effect (Cryo-Sleep /
 * Rim Freighters — `behavior.colonies.tradeDiscount`) saved on this trade, attributed
 * to the owning card(s). Saved units = `min(tradeDiscount, baseCost)` of the trade
 * resource (the cost can't go below 0); split sequentially when several cards apply.
 * The Adhai card-resource discount (MC trader) is a separate mechanism and stays
 * unattributed here. The trade was already paid by the caller.
 */
function recordTradeDiscountSaving(player: IPlayer, destination: ITradeDestination, resource: 'energy' | 'titanium' | 'megacredits', baseCost: number): void {
  const events = player.game.events;
  const discount = player.colonies.tradeDiscount;
  if (events === undefined || discount <= 0) {
    return;
  }
  let remaining = Math.min(discount, baseCost);
  if (remaining <= 0) {
    return;
  }
  const sources = player.tableau.asArray().filter((c) => (c.behavior?.colonies?.tradeDiscount ?? 0) > 0);
  for (const card of sources) {
    if (remaining <= 0) {
      break;
    }
    const take = Math.min(card.behavior?.colonies?.tradeDiscount ?? 0, remaining);
    if (take <= 0) {
      continue;
    }
    events.recordTradeDiscount(player, card, destination.tradeSource, resource, take);
    remaining -= take;
  }
}

export class TradeWithEnergy implements IColonyTrader {
  private tradeCost: number;

  constructor(private player: IPlayer) {
    this.tradeCost = ENERGY_TRADE_COST - player.colonies.tradeDiscount;
  }

  /** The effective energy-equivalent trade fee (discounts applied) — read by
   *  the trade preview (`colonyTradePreview.ts`) so the cost math never forks. */
  public get cost(): number {
    return this.tradeCost;
  }

  /** Steel usable 1:1 for energy in THIS payment (Delta Works live), else 0. */
  private steelSubstitute(): number {
    return DeltaWorks.steelSubstituteAvailable(this.player);
  }

  public canUse() {
    // The family stays energy-DENOMINATED; Delta Works only widens its
    // SOURCES, so affordability is the combined pool — never a fourth option.
    return this.player.energy + this.steelSubstitute() >= this.tradeCost;
  }
  public optionText() {
    // While the Delta Works substitution is LIVE the family's own name must
    // admit steel — «Pay 3 energy» over a mix that spends steel passes the
    // chosen composition off as a pure energy payment. Same family, same
    // option, honest label; without the substitution the historical text
    // stands byte-identical.
    if (this.steelSubstitute() > 0) {
      return message('Pay ${0} energy and/or steel', (b) => b.number(this.tradeCost));
    }
    return message('Pay ${0} energy', (b) => b.number(this.tradeCost));
  }
  public optionMetadata() {
    // The chip previews the energy-first DEFAULT; a chosen steel mix is the
    // composer's own mix row (fed by the preview's `energyMix`), never this.
    return {kind: 'resourceRemoval' as const, icon: 'energy', amount: this.tradeCost,
      resource: {current: this.player.energy, resulting: Math.max(0, this.player.energy - this.tradeCost)}};
  }
  public disabledReason() {
    return this.steelSubstitute() > 0 ? 'Not enough energy and steel' : 'Not enough energy';
  }

  /** Deduct the ACTUAL chosen mix and run the trade. Substitution, never
   *  conversion: no energy is added anywhere, the steel leaves as steel. */
  private pay(destination: ITradeDestination, steel: number) {
    const energy = this.tradeCost - steel;
    // The trade FEE is a payment, not a colony benefit — attribute it to the
    // `payment` source so the journal reads "Оплата → −N", distinct from the
    // colony's trade reward / bonus rows. (The reward comes from colony.trade.)
    this.player.game.events.withSource({kind: 'payment'}, () => {
      this.player.stock.deduct(Resource.ENERGY, energy);
      if (steel > 0) {
        // The substitution is Delta Works's effect — source the steel spend
        // to the card so the journal/event stream names the modifier.
        this.player.stock.deduct(Resource.STEEL, steel, {log: false, from: {card: CardName.DELTA_WORKS}});
      }
      if (steel === 0) {
        this.player.game.log('${0} spent ${1} energy to trade with ${2}', (b) => b.player(this.player).number(this.tradeCost).tradeDestination(destination));
      } else if (energy === 0) {
        this.player.game.log('${0} spent ${1} steel to trade with ${2}', (b) => b.player(this.player).number(steel).tradeDestination(destination));
      } else {
        this.player.game.log('${0} spent ${1} energy and ${2} steel to trade with ${3}', (b) => b.player(this.player).number(energy).number(steel).tradeDestination(destination));
      }
    });
    recordTradeDiscountSaving(this.player, destination, 'energy', ENERGY_TRADE_COST);
    destination.trade(this.player);
  }

  public trade(destination: ITradeDestination) {
    const cost = this.tradeCost;
    const substitute = this.steelSubstitute();
    const maxSteel = Math.min(substitute, cost);
    const minSteel = Math.max(0, cost - this.player.energy);
    if (cost > 0 && maxSteel > minSteel) {
      // Delta Works: the fee stays energy-denominated, the SOURCE mix is the
      // player's. ONE linked dial — the steel share; energy is the remainder,
      // so the total can never disagree with the cost. Deferred exactly like
      // the M€ path's payment prompt, so the console pre-collects the answer
      // in the same batch; the default (min) is energy-first.
      const input = new SelectAmount(
        message('Use steel as energy for this trade (1 steel = 1 energy, ${0} to pay)', (b) => b.number(cost)),
        'Pay', minSteel, maxSteel)
        .andThen((steel) => {
          // Re-validated at commit: the mix must still be payable NOW (the
          // stock or the tableau may have moved since the prompt was built).
          if (steel > this.steelSubstitute() || cost - steel > this.player.energy) {
            throw new InputError('Cannot afford that energy and steel mix');
          }
          this.pay(destination, steel);
          return undefined;
        });
      const deltaWorks = this.player.tableau.get(CardName.DELTA_WORKS);
      if (deltaWorks !== undefined) {
        // Name WHO turned one payment into a mix (the premium fallback surface
        // shows the source card when the batch diverges).
        input.markChoiceContext(cardEffect(deltaWorks, undefined, 'effect-choice'));
      }
      this.player.defer(() => input);
    } else {
      // No choice to make: energy-only (no Delta Works / no steel), or the one
      // forced mix (the deficit dictates the steel share). Shown, never asked.
      this.pay(destination, minSteel);
    }
  }
}

export class TradeWithTitanium implements IColonyTrader {
  private tradeCost: number;

  constructor(private player: IPlayer) {
    this.tradeCost = TITANIUM_TRADE_COST - player.colonies.tradeDiscount;
  }

  public canUse() {
    return this.player.titanium >= this.tradeCost;
  }
  public optionText() {
    return message('Pay ${0} titanium', (b) => b.number(this.tradeCost));
  }
  public optionMetadata() {
    return {kind: 'resourceRemoval' as const, icon: 'titanium', amount: this.tradeCost,
      resource: {current: this.player.titanium, resulting: Math.max(0, this.player.titanium - this.tradeCost)}};
  }
  public disabledReason() {
    return 'Not enough titanium';
  }

  public trade(destination: ITradeDestination) {
    // The trade FEE is a payment — see TradeWithEnergy.trade.
    this.player.game.events.withSource({kind: 'payment'}, () => {
      this.player.pay(Payment.of({titanium: this.tradeCost}));
      this.player.game.log('${0} spent ${1} titanium to trade with ${2}', (b) => b.player(this.player).number(this.tradeCost).tradeDestination(destination));
    });
    recordTradeDiscountSaving(this.player, destination, 'titanium', TITANIUM_TRADE_COST);
    destination.trade(this.player);
  }
}


export class TradeWithMegacredits implements IColonyTrader {
  private tradeCost: number;

  constructor(private player: IPlayer) {
    this.tradeCost = MC_TRADE_COST- player.colonies.tradeDiscount;
    const adhai = player.tableau.get(CardName.ADHAI_HIGH_ORBIT_CONSTRUCTIONS);
    if (adhai !== undefined) {
      const adhaiDiscount = Math.floor(adhai.resourceCount / 2);
      this.tradeCost = Math.max(0, this.tradeCost - adhaiDiscount);
    }
  }

  /** The effective M€ trade fee (discounts applied) — read by the trade
   *  preview (`colonyTradePreview.ts`) so the cost math never forks. */
  public get cost(): number {
    return this.tradeCost;
  }

  /**
   * The M€ this path TAKES (`TradeTerms.feeMegacredits`) — the whole fee, on
   * purpose: a Helion may settle part of it in heat, but the offer must hold
   * for EVERY mix the payment prompt then allows, and only «M€ ≥ fee + extra»
   * guarantees the extra is still there after any of them. Judging by the
   * cheapest mix instead would let a player pay the fee in M€ and meet the
   * colony's refusal AFTER it — the one outcome the terms exist to prevent.
   */
  public get feeMegacredits(): number {
    return this.tradeCost;
  }

  public canUse() {
    return this.player.canAfford(this.tradeCost);
  }
  public optionText() {
    return message('Pay ${0} M€', (b) => b.number(this.tradeCost));
  }
  public optionMetadata() {
    const current = this.player.spendableMegacredits();
    return {kind: 'resourceRemoval' as const, icon: 'megacredits', amount: this.tradeCost,
      resource: {current, resulting: Math.max(0, current - this.tradeCost)}};
  }
  public disabledReason() {
    return 'Not enough M€';
  }

  public trade(destination: ITradeDestination) {
    this.player.game.defer(new SelectPaymentDeferred(this.player, this.tradeCost,
      {title: message('Select how to pay ${0} for colony trade', (b) => b.number(this.tradeCost))}))
      .andThen(() => {
        this.player.game.log('${0} spent ${1} M€ to trade with ${2}', (b) => b.player(this.player).number(this.tradeCost).tradeDestination(destination));
        recordTradeDiscountSaving(this.player, destination, 'megacredits', MC_TRADE_COST);
        destination.trade(this.player);
      });
  }
}
