import {Expansion, GameModule} from '../../../common/cards/GameModule';
import {ICardRenderRoot} from '../../../common/cards/render/Types';
import {QuestDefinition, ReduxParty, ResolutionCode, ResolutionId} from '../../../common/parliament/ParliamentTypes';
import {InfluenceScaledEffect} from '../../../common/parliament/influenceScaling';
import {ResolutionLevy} from '../../../common/parliament/resolutionLevy';
import {WinnerRewardDeclaration} from '../../../common/parliament/winnerReward';
import {TileGrantDeclaration} from '../../../common/parliament/tileGrant';
import {AgendaGrantDeclaration} from '../../../common/parliament/agendaGrant';
import {WorldParameterMove} from '../../../common/parliament/parameterMove';
import {ColonyTrackAdvance} from '../../../common/parliament/colonyTrackAdvance';
import {TileRemovalDeclaration} from '../../../common/parliament/tileRemoval';
import {ResolutionActionBill} from '../../../common/parliament/actionBill';
import {ResolutionActionUses} from '../../../common/parliament/actionUses';
import type {SerializedEnactOutcome} from '../SerializedParliament';
import {ActionEffect} from '../../../common/models/ActionPreviewModel';
import type {ActionFutilityVerdict} from '../../../common/models/ActionFutilityModel';
import type {ResolutionPlayModel} from '../../../common/models/ParliamentModel';
import {ResolutionActionPromptMeta} from '../../../common/models/PlayerInputModel';
import {Message} from '../../../common/logs/Message';
import {EventSource} from '../../../common/events/EventSource';
import {IPlayer} from '../../IPlayer';
import {IGame} from '../../IGame';
import {PlayerInput} from '../../PlayerInput';
import type {Parliament} from '../Parliament';
import type {Space} from '../../boards/Space';
import type {ICard} from '../../cards/ICard';
import type {IProjectCard} from '../../cards/IProjectCard';
import type {Resource} from '../../../common/Resource';
import type {CardResource} from '../../../common/CardResource';
import type {Tag} from '../../../common/cards/Tag';
import type {EffectForecastFact, EffectForecastSource} from '../../../common/models/EffectForecastModel';
import type {EffectForecastGrant, EffectForecastTile} from '../../cards/EffectForecastContext';
import type {BoardFact, BoardFactDelta} from '../../../common/boards/BoardInformationFacts';
import type {SpaceId} from '../../../common/Types';
import type {GlobalParameter} from '../../../common/GlobalParameter';
import type {ChoiceContextSource} from '../../../common/models/PlayerInputModel';
import type {PassiveTerm} from '../../../common/parliament/passiveTerm';

/**
 * The context an enacted resolution's effect step runs in. `influence` is
 * the player's influence at enactment time (the winner's Agenda already
 * advanced — rulebook p.10 step 1 precedes step 3).
 */
export type EnactContext = {
  game: IGame;
  parliament: Parliament;
  /**
   * The seat the step runs for. In a WORLD step (`worldSteps`) there is no
   * seat: this is the engine HANDLE (the first player in generation order),
   * never the author of what the step does — a world step attributes nothing
   * to it, and its records carry no player.
   */
  player: IPlayer;
  /** The player who won the resolution, or undefined when the neutral player did. */
  winner: IPlayer | undefined;
  influence: number;
  /** The event source every mutation of this effect must carry. */
  source: EventSource;
  /**
   * Resumable scratch space shared by the steps of ONE player's effect —
   * persisted with the phase progress, so a later step (or a reload) sees
   * what an earlier step decided. Keys are the effect's own.
   */
  state: Record<string, unknown>;
  /**
   * RECORD what the step actually did (or why it did nothing) — at the moment
   * of the mutation, from inside the prompt's answer when the step asked. The
   * driver stamps the player and the step key; the record lands in the phase
   * summary the client presents (the enactment stage, the results scene) and
   * is never recomputed from a later state.
   */
  report(outcome: EnactOutcome): void;
};

/** A step's outcome as the step reports it (the driver adds `player`, `step` and `part`). */
export type EnactOutcome = Omit<SerializedEnactOutcome, 'player' | 'step' | 'part'>;

/**
 * ONE resumable step of an enactment effect. THE CONTRACT: a step either
 * MUTATES (returns undefined) or ASKS (returns a prompt whose callback does
 * the mutating). Never both — the driver rebuilds a pending step's prompt on
 * reload by calling `run` again, so anything `run` did before returning the
 * prompt would happen twice.
 */
export type EnactStep = {
  key: string;
  run(ctx: EnactContext): PlayerInput | undefined;
};

export type ResolutionActionAvailability = {available: true} | {available: false; reason: string | Message};

/**
 * THE ACTION OF AN ENACTED RESOLUTION (Open IP Trade: «discard any number of
 * cards; for each, gain 3 M€ and draw a card») — the PARTY ACTION's twin and a
 * member of the same family (`PartyEffectDefinition.actionInput`): the action
 * menu nests its prompt beside the party actions (`ParliamentHandler.
 * resolutionActionOptions`), the console lists it as a source of «Действия
 * карт» beside them, and the Parliament's government is its second door.
 *
 * THE COMMIT CONTRACT of every action in this fork: `execute` BUILDS the one
 * prompt the menu nests and changes NOTHING; answering the prompt is the
 * commit, and the answer runs through `runResolutionAction` (the root scope
 * under the resolution's source, the journal header, the USE recorded — never
 * at the prompt's issue). `meta` is the structural marker the console reads
 * the prompt by (never its title); `execute` stamps it on the prompt it
 * returns and on every prompt it nests. Held by PARTICIPANTS only, while the
 * card stands enacted: another law takes the slot → the action is gone.
 */
export type ResolutionAction = {
  /**
   * The LIVE limit for this seat, read at every use (Manufacturing Run RX37: twice, three times at influence 2+ — a
   * seat that becomes chairman mid-generation gains the third use at once). A law whose count is not 1 reads it
   * through its declaration (`ResolutionDefinition.actionUses` + `actionUsesFor`); the contract guard compares the two.
   */
  usesPerGeneration(player: IPlayer): number;
  /** Ignoring uses — the parliament checks those. A refusal NAMES its reason (an English i18n key). */
  canAct(player: IPlayer): ResolutionActionAvailability;
  execute(player: IPlayer, parliament: Parliament, meta: ResolutionActionPromptMeta): PlayerInput;
  /**
   * Result chips for the workspace's action tile (`current → resulting` where the outcome is fixed). Asked WITHOUT a
   * seat by the manifest exporter (the stand reads the RATE — Open IP Trade's «per card» — with a synthetic hand).
   */
  preview(player?: IPlayer): ReadonlyArray<ActionEffect>;
  /**
   * THE ACTION WOULD CHANGE NOTHING right now — the server's PROVEN verdict
   * (`ActionFutilityModel`; Live Experiments RX36: every card its waiver lets
   * through is playable without it). Information, never a block: an action
   * with a verdict stays offered. Asked only while the action is available;
   * absent = the action has value.
   */
  futility?(player: IPlayer): ActionFutilityVerdict | undefined;
  /**
   * AN ACTION THAT PLAYS A CARD (Live Experiments RX36): the card pick it asks
   * after its bill, PROMISED in the live prompt's own shape — the console
   * chooses the card and composes its play before the one commit. Asked only
   * while the action is available. Read-only.
   */
  playModel?(player: IPlayer): ResolutionPlayModel;
  /**
   * …and the probe a candidate's play PREVIEW is computed under — the law's
   * waiver standing for the length of `fn` (the `card-play-preview` route's
   * `law` parameter). Read-only: everything the probe touches is restored.
   */
  withPlayProbe?<T>(player: IPlayer, fn: () => T): T;
};

/**
 * What a passive effect's FORECAST reads — the same grants and tiles the live
 * hooks will see, and the builders every table reactor uses (the effects
 * framework's own vocabulary, handed in so a resolution file imports no engine
 * module). `source(channel)` is this resolution on the channel the live hook
 * fires on — a fact and its `effect-triggered` event match one-to-one.
 */
export type ResolutionForecastContext = {
  player: IPlayer;
  grants: ReadonlyArray<EffectForecastGrant>;
  tiles: ReadonlyArray<EffectForecastTile>;
  /**
   * THE TERRAFORMING THE OPERATION'S OWN CHIPS ALREADY GAVE UP (RX35): the data the preview's exit pass marked the
   * printed units as becoming (`ActionEffect.diverted`, summed), and whether a card of the seat's can take it. A
   * diverting law reads ITS OWN replacement here — the same pass that struck the chips — so the fact it states and the
   * chips beside it can never disagree; every other law reads 0.
   */
  diverted: {data: number, holder: boolean};
  /**
   * THE RATING THE OPERATION'S OWN CHIPS ALREADY GAVE UP (RX42 UNMI Veto): the rating steps the preview's exit pass
   * struck (`ActionEffect.vetoed`, summed) — the seat is first by rating and gains none of them. A vetoing law reads
   * ITS OWN refusal here, off the same pass that struck the chips; every other law reads 0.
   */
  vetoed: {steps: number};
  source(channel: EffectForecastSource['channel']): EffectForecastSource;
  exact(source: EffectForecastSource, effects: ReadonlyArray<ActionEffect>, title: string, opts?: {id?: string}): EffectForecastFact;
  deferred(source: EffectForecastSource, effects: ReadonlyArray<ActionEffect>, title: string, opts?: {id?: string}): EffectForecastFact;
  /** A fact of the law that WILL NOT pay — the reason named (no holder for the diverted data, a vetoed rating). */
  skipped(source: EffectForecastSource, effects: ReadonlyArray<ActionEffect>, title: string, opts?: {id?: string, note?: string}): EffectForecastFact;
  stockGain(resource: Resource, amount: number): ActionEffect;
  productionChange(resource: Resource, delta: number): ActionEffect;
  drawGain(count: number): ActionEffect;
  cardResourceGain(resource: CardResource, amount: number): ActionEffect;
};

/**
 * A TERRAFORMING UNIT the player is ABOUT TO GAIN — one scale step (oxygen or
 * temperature: `steps` is the PRINTED count, never the count the ceiling
 * leaves) or one tile kind with its count (a greenery; an ocean — two for a
 * two-ocean card). Venus is not a unit of this family: no printed law names
 * it. Handed to {@link ResolutionPassive.divertTerraforming} by the engine's
 * entries BEFORE the mutation, so the law may put something else in its place.
 */
export type TerraformingUnit =
  | {kind: 'parameter', parameter: GlobalParameter.OXYGEN | GlobalParameter.TEMPERATURE, steps: number}
  | {kind: 'tile', tile: 'greenery' | 'ocean', count: number};

/**
 * WHERE the unit comes from — the same vocabulary every prompt names its asker
 * with (`ChoiceContextSource`): a card, a standard project / action, a colony
 * (Europa's build bonus), a cell (the Hellas pole's ocean, Vastitas' temperature),
 * the system (the final greenery placement). Derived by the dispatcher from the
 * live event scope when an entry hands none; a journal that names the origin
 * reads this, never a guess from the stack.
 */
export type TerraformingOrigin = ChoiceContextSource;

/**
 * A RATING the seat is ABOUT TO GAIN — ONE event of the rating funnel
 * (`Player.increaseTerraformRating`: the whole call, never a step of it).
 * `global` is the funnel's own flag (a scale step's rating, already attributed
 * to the parameter); `origin` is who produced the gain, read off the live
 * event scope by the dispatcher when the funnel hands none. Handed to
 * {@link ResolutionPassive.vetoRating} BEFORE the mutation.
 */
export type RatingGain = {steps: number, global: boolean, origin?: TerraformingOrigin};

/**
 * What a CARD-PLAYED passive's forecast twin reads (`ResolutionPassive.
 * cardPlayedForecast`) — the seat holding the law (which is the seat playing:
 * the law answers your OWN play) and the very card it is about, plus the same
 * builders the other twin gets, so a resolution file still imports no engine
 * module. The card is handed in whole because the reading is the card's
 * (Urban Development counts its Building TAGS, one card apiece), not the
 * operation's grants.
 */
export type ResolutionCardPlayedContext = {
  player: IPlayer;
  card: ICard;
  source(channel: EffectForecastSource['channel']): EffectForecastSource;
  exact(source: EffectForecastSource, effects: ReadonlyArray<ActionEffect>, title: string, opts?: {id?: string}): EffectForecastFact;
  stockGain(resource: Resource, amount: number): ActionEffect;
  productionChange(resource: Resource, delta: number): ActionEffect;
  drawGain(count: number): ActionEffect;
};

/**
 * What the engine knows about the placement whose bonuses it just paid, told
 * to the `onTilePlaced` hook (`Game.grantPlacementBonuses` runs it AFTER the
 * cell's printed bonuses and the adjacency bonuses). `coveringExistingTile`:
 * the tile landed ON another tile (an Ares ocean cover), so the cell's PRINTED
 * bonuses were NOT paid — a hook that repeats the payout must not invent them.
 */
export type TilePlacementBonusContext = {
  coveringExistingTile: boolean;
  /**
   * The tile is a CITY TIER built onto the player's own city (Skyscrapers,
   * `Game.addCityTier`): the engine paid the ocean adjacency only — not the
   * printed bonus (the tier covers the first city), not an Ares neighbour —
   * so a passive that REPEATS what the engine paid repeats the water alone,
   * while a passive that answers «a city tile was placed on Mars» answers as
   * for any city.
   */
  stacked?: boolean;
  /**
   * How many times the engine paid the cell's PRINTED bonus (`AddTileOptions.printedBonusMultiplier` — TR79 Ferrus
   * Academy's first city 2, P74 Frontier Town 3). A passive that pays the printed bonus AGAIN repeats THAT payout,
   * multiple included (the Redux FAQ: «Frontier Town under Development Craze — the placement bonus six times»).
   * Absent → 1.
   */
  printedBonusMultiplier?: number;
};

/**
 * What a tile passive's DOSSIER twin reads (`ResolutionPassive.placementFacts`):
 * the cell the player points at, the placement's shape — the same flags the
 * party facts read — and the facts the preview ALREADY states for the cell
 * for the placing player (its printed bonuses, its ocean adjacency), so a
 * passive that repeats or answers them promises the very numbers the commit
 * will pay. `gain` builds a fact of the resolution: titled by its name, in
 * the placement-effect section, described by the rule.
 */
export type ResolutionPlacementContext = {
  player: IPlayer;
  space: Space;
  /** The cell is on Mars (never a reserved area off Mars). */
  onMars: boolean;
  /** A tile lands (a camp move / a marker pick places none — and runs no tile hook). */
  placesTile: boolean;
  /**
   * The engine will RUN the enacted passive's `onTilePlaced` for this
   * placement: a tile actually lands AND the phase is not the World
   * Government's (which grants no placement bonuses and fires no parliament
   * hook at all). Derived once by the engine — a tile passive asks THIS, never
   * a guess assembled from the flags around it.
   */
  firesTilePassive: boolean;
  /** The commit pays the cell's placement bonuses (no cover, not the World Government's phase). */
  grantsPlacementBonus: boolean;
  countsAsCity: boolean;
  /** The cell's own immediate GAIN facts for the placing player, as the preview computed them. */
  facts: ReadonlyArray<BoardFact>;
  /** What the cell's neighbours pay their OWN owners for this tile (Ares) — other seats' gains, as the preview computed them. */
  owners: ReadonlyArray<BoardFact>;
  /**
   * Build one fact OF THIS RESOLUTION: titled by its name (the law is the
   * cause — without it the bonus does not exist), in the placement-effect
   * section, with the law's own sentence. `params` fills that sentence's
   * `${n}` slots (an arithmetic breakdown, the ocean fact's precedent);
   * `spaces` names the CELLS that make the fact true, so the board lights
   * exactly the neighbours that will pay.
   */
  gain(id: string, delta: BoardFactDelta, description?: string, opts?: {
    params?: ReadonlyArray<string>;
    spaces?: ReadonlyArray<SpaceId>;
  }): BoardFact;
};

/**
 * A PASSIVE effect while the resolution stands enacted — the SAME hook set
 * the party effects use, run for EVERY participant (an enacted resolution is
 * everyone's law), every mutation under the resolution's own event source.
 * `forecast` is MANDATORY: the effects framework's honesty law — a live hook
 * with no forecast twin is a silent lie in the play / action forecast.
 */
export type ResolutionPassive = {
  onTilePlaced?(player: IPlayer, space: Space, placement: TilePlacementBonusContext): void;
  /**
   * How many times `onTilePlaced` pays a placement's PRINTED bonus AGAIN (Development Craze: 1) — DATA beside the
   * hook, read by the ONE query `printedPlacementBonusTimes` (`boards/marsSelectSpaceHelper.ts`) so the board's «×N» marks
   * (`SelectSpaceModel.printedBonusTimes`) state the whole count before the press. Absent → 0.
   */
  printedPlacementBonusRepeats?: number;
  /**
   * The DOSSIER twin of `onTilePlaced` — what the passive will pay for the
   * cell under the cursor, stated in the placement panel BEFORE the commit
   * (the board's own honesty law: a tile hook without it lets the dossier
   * promise less than the commit pays). MANDATORY beside `onTilePlaced`
   * (the contract guard).
   */
  placementFacts?(ctx: ResolutionPlacementContext): Array<BoardFact>;
  /**
   * A CARD WAS PLAYED by this seat (Urban Development: «after you play a
   * Building tag, draw a card») — the second REACTIVE channel of the family,
   * beside {@link onTilePlaced} and unlike the pure QUERIES below
   * (`cardDiscount` / `resourceValueBonus` / `tagBonus`, which are read and
   * never fire): it MUTATES, so every mutation carries the resolution's own
   * event source — the dispatcher opens it (`ParliamentHandler.onCardPlayed`
   * → `enactedPassive`, channel `card-played`), never the hook.
   *
   * WHERE IT STANDS in the play's fan-out, and why exactly there:
   * `Player.onCardPlayed` walks its own tableau → the Turmoil policy hook →
   * THE PARLIAMENT → every seat's tableau → Pathfinders → the bot's
   * corporation. The law answers where the law is asked; a hook that moved
   * would change what the deck hands out and in what order.
   *
   * Its twin {@link cardPlayedForecast} is MANDATORY (the contract guard
   * refuses one without the other): a live hook with no forecast is a silent
   * lie — the player would commit a play whose real answer nobody stated.
   */
  onCardPlayed?(player: IPlayer, card: ICard): void;
  /**
   * The FORECAST twin of `onCardPlayed`: what the law will pay for THIS play,
   * stated in the play's own confirmation. A separate twin, not a clause of
   * {@link forecast}, for the same reason the tile passive has
   * `placementFacts`: `forecast` is handed the operation's GRANTS and TILES
   * and knows nothing about the card, and its facts are appended AFTER the
   * whole fan-out — not where the law actually fires. The pair mirrors the
   * card family's own (`onCardPlayed` ↔ `cardPlayedForecast`).
   *
   * Read-only by contract, like every forecast: no draw, no defer, no log
   * (the purity spec serializes the game before and after).
   */
  cardPlayedForecast?(ctx: ResolutionCardPlayedContext): Array<EffectForecastFact>;
  onTerraformRatingGained?(player: IPlayer, steps: number): void;
  onProductionChanged?(player: IPlayer, resource: Resource, delta: number): void;
  /**
   * A DISCOUNT on PLAYING `card` (Heat Capture: 3 M€ less on a Building tag) —
   * the M€ the law takes off the printed cost, 0 when it does not apply. Asked
   * by the ONE price function (`Player.getCardCostBreakdown`, through
   * `ParliamentHandler.cardDiscount`) for every participant holding the law,
   * and itemized there under the resolution's own source — never folded into
   * the cardless remainder, so the payment head, the forecast's discount group,
   * the `discount-applied` event and the journal all NAME the law. Pure: it
   * reads the card and the player, never mutates, never logs.
   *
   * Its forecast twin IS that breakdown (`discountsOf` reads the same function
   * at the same moment the price does), so `forecast` states nothing for it —
   * a fact here would print the same 3 M€ a second time, in a group meant for
   * triggers, with no `effect-triggered` event to match it.
   */
  cardDiscount?(player: IPlayer, card: IProjectCard): number;
  /**
   * A BONUS ON THE VALUE of a payment resource (Metal Research: each unit of
   * steel and titanium is worth 1 M€ more) — the M€ the law ADDS to what one
   * unit of `resource` buys, 0 when it does not apply. Asked by the ONE value
   * accessor (`Player.getSteelValue` / `getTitaniumValue`, through
   * `ParliamentHandler.resourceValueBonus`) for every participant holding
   * the law, ON THE READ: the player's serialized value field is NEVER
   * written by a law (a write would have to be remembered, undone by a floor
   * that knows nothing about whose unit it removes, and re-done on a reload
   * — an invisible drift of the price). The bonus therefore stacks additively
   * with the cards that raise the value, survives a save by construction, and
   * leaves with the law the instant another card takes the ENACTED slot.
   * Pure: it reads the player and the resource, never mutates, never logs.
   *
   * Its forecast twin is the RATE where the decision is made (the rail's
   * value badge, the payment panel's «×N» — both read the model's live value),
   * so `forecast` states nothing for it, as for `cardDiscount`.
   */
  resourceValueBonus?(player: IPlayer, resource: Resource): number;
  /**
   * EXTRA TAGS the law grants WHILE IT STANDS (R&D Funding: «when taking
   * actions, you have additional Science tags equal to your Influence») — how
   * many of `tag` this seat holds ON TOP of the printed ones, 0 when the law
   * does not touch that tag. `influence` is the seat's influence RIGHT NOW,
   * handed in by the dispatcher (the enactment's `ctx.influence` for a live
   * hook) so a card never re-derives the number the parliament already knows.
   *
   * WHERE IT IS ASKED, and why exactly there: `Tags.count` (and its siblings
   * `multipleCount` / `distinctCount` / `playerHas`) inside the SUBSTITUTION
   * modes, beside the wild tag — because the printed sentence says «WHEN
   * TAKING ACTIONS». So a card requirement, an action's gate and a behaviour
   * counter see it; an AWARD does not (`'award'` counts printed tags), the
   * RAW count does not (the tag zone keeps printing the printed truth, and
   * `ParliamentHandler.tagBonuses` states the addition separately), and a
   * MILESTONE does not either — claiming a milestone records an achievement,
   * it is not an action taken (the decision is pinned by its own spec).
   *
   * Like `cardDiscount` and `resourceValueBonus`, a pure QUERY: it reads the
   * player and the tag, never mutates, never logs, and NEVER counts for a
   * bot or a seat outside the parliament (the dispatcher's own gate). Its
   * forecast twin is the tag zone's own addition badge, so `forecast` states
   * no fact for it.
   */
  tagBonus?(player: IPlayer, tag: Tag, influence: number): number;
  /**
   * THE THIRD KIND OF HOOK — a REPLACEMENT (RX35 Diverted Research: «each step
   * of oxygen or temperature and each greenery or ocean tile you would gain
   * becomes 1 data»). Not reactive (`onTilePlaced` / `onCardPlayed` answer
   * AFTER the event — the tile already lies, the rating already rose) and not
   * a query (`cardDiscount` and its kin are READ, never fire): the engine asks
   * it BEFORE the mutation, at every door a scale step or a greenery / ocean
   * tile goes through (`Game.increaseOxygenLevel` / `increaseTemperature`
   * ahead of the ceiling check, the behavior executor's tile keys, the
   * `Place*Tile` steps, the conversions, the standard projects, a cell's
   * pay-to-use bonus, the final greenery), and `true` means THE ENGINE DOES
   * NOT PERFORM THE UNIT — the hook has already queued what stands instead.
   * Nothing downstream of a performed unit happens then: no rating, no bonus
   * step, no party reward, no cell bonus, no reactor, no event of the planet.
   *
   * The ONE dispatcher is `ParliamentHandler.divertTerraforming`: it gates
   * (ENACTED · `participates(player, 'enactment')` · not the World
   * Government's phase; the entries themselves keep an `unrewarded` move and
   * a lowering out) and opens the resolution's effect scope on the channel
   * `terraforming-diverted`, so whatever the hook queues lands as the law's
   * own record. A hook accrues its units into the family's ONE accumulator
   * (`resolutions/DivertedTerraforming.ts`) — every unit of one operation
   * becomes ONE question «where», never one per unit (Р4).
   *
   * Its forecast twin is the family's ONE exit pass over every preview
   * (`models/divertedTerraforming.ts`): the chips are STRUCK and read the
   * data, the «where» step is pre-collected, and `forecast` states the
   * replacement from `ctx.diverted` — the contract guard refuses the hook on a
   * law the pass does not know (`divertsTerraforming` is the pass's gate).
   */
  divertTerraforming?(player: IPlayer, unit: TerraformingUnit, origin: TerraformingOrigin | undefined): boolean;
  /**
   * THE SECOND REPLACING KIND — a VETO ON THE RATING (RX42 UNMI Veto: «the
   * player(s) with the highest terraform rating ignore any rating they would
   * gain»). Like {@link divertTerraforming} it stands IN FRONT of the event and
   * is asked before the mutation; unlike it, it takes ONLY THE RATING and puts
   * NOTHING in its place and asks NOTHING: the scale step moves, the tile is
   * seated, the bonuses of the track and the cell arrive — the rating step
   * alone is refused, whole (one call of the funnel = one event: all of its
   * steps or none of them).
   *
   * The ONE dispatcher is `ParliamentHandler.vetoRating` — the FIRST line of
   * `Player.increaseTerraformRating`, the one funnel every rating of the game
   * goes through (the scale steps, `behavior.tr`, the bespoke cards, the
   * colonies, Ares, the Agenda track, the Redux greenery, MarsBot's own
   * primitives): not one caller is touched, not one caller may bypass it. It
   * gates (ENACTED · `participates(player, 'restriction')` · the seat is first
   * by rating RIGHT NOW among every player of the game — `ratingLeaders`, read
   * live at every event, never stored) and opens the law's effect scope on the
   * channel `rating-vetoed`; the hook JOURNALS the loss with its magnitude and
   * records the named skip (`effect-skipped`) — a silent refusal is a defect
   * (invariant 4) — and returns `true`. Nothing of the funnel runs then: no
   * `trThisGeneration`, no «raised this generation» flag, no `tr-changed`, no
   * Greens' M€, no any-player reactor.
   *
   * Its forecast twin is the family's ONE exit pass over every preview
   * (`models/vetoedRating.ts`, run right AFTER the implied-rating pass in
   * every door the diverting pass stands in): the rating chips are STRUCK in
   * the funnel's own order (the seat's rating projected chip by chip against
   * the others' highest), and `forecast` states the refusal off `ctx.vetoed`.
   * The contract guard refuses the hook on a law the pass does not know.
   */
  vetoRating?(player: IPlayer, gain: RatingGain): boolean;
  forecast(ctx: ResolutionForecastContext): Array<EffectForecastFact>;
};

export interface ResolutionDefinition {
  id: ResolutionId;
  /**
   * The printed catalog code (`RX##` — see `ResolutionCode`): the face's
   * corner stamp, the art key and the search key. A REAL resolution declares
   * one by hand; a never-dealt test / dev example has none. Unique across the catalog.
   */
  code?: ResolutionCode;
  module: GameModule;
  party: ReduxParty;
  /** Physical copies in the deck (0 = catalogued but never dealt — test-only). */
  copies: number;
  compatibility?: ReadonlyArray<Expansion>;
  renderData: ICardRenderRoot;
  text: {
    name: string;
    /** The immediate effect every participant receives at the enactment. */
    effect?: string;
    /** The WINNER-ONLY part of the enactment (`winnerSteps`) — its own block in the inspector. */
    winner?: string;
    /**
     * The part the enactment does to the TABLE, once and for nobody (`worldSteps`
     * / `worldMoves`) — its own block in the inspector, never a clause of
     * `effect`: what the law does to the planet is not what it pays a seat.
     */
    world?: string;
    passive?: string;
    action?: string;
    quest: string;
  };
  quest: QuestDefinition;
  /**
   * The parts of the enactment that SCALE WITH INFLUENCE. The step that pays
   * one reads its amount through `scaledAmount(effect, ctx.influence)` — the
   * same declaration the client estimates from (exported to the manifest),
   * so a face, a vote surface, a picker and the payout can never disagree.
   */
  scaled?: ReadonlyArray<InfluenceScaledEffect>;
  /**
   * THE LEVY — a fixed sum every participant LOSES at the enactment BEFORE
   * anything is paid (the Budgets' «Lose 10 M€», `resolutionLevy.ts`). Its
   * step is the family's ONE shared executor (`levyStep`), declared FIRST in
   * `immediateSteps` (the printed order is the executed order); the guard
   * refuses a levy without its step and a levy step without its declaration.
   * Exported to the manifest: the vote panel's net line, the sitting's
   * reading, the results and the stand read the same sum the step takes.
   */
  levy?: ResolutionLevy;
  /**
   * The WINNER's part as data (`winnerReward.ts`) — the tile `winnerSteps`
   * places, the colony it builds, or the PARAMETER STEP it makes (Mohole
   * Contest: the temperature 2 steps, rewarded — paid by the family's shared
   * `winnerParameterStep(id, reward)`, which a card lists in `winnerSteps`
   * under the key `winnerParameterStepKey(reward)`; the guard refuses the
   * declaration without its step). Exported to the manifest, so the vote
   * surface, the inspector, the results and the playground read the same
   * declaration the step pays by (what the tile is, which parameter moves,
   * by how many steps).
   */
  winnerReward?: WinnerRewardDeclaration;
  /**
   * A TILE GRANTED BY THRESHOLD, as data (`tileGrant.ts`) — Skyscrapers: the
   * winner and every participant with at least N influence each receive one
   * city tile, placed as a TIER on their own existing city on Mars. Paid by
   * ONE immediate step for every seat (eligible or not — an ineligible seat
   * records a named skip). Exported to the manifest, so the vote reading, the
   * sitting's stage, the results and the stand read the same recipients rule
   * the step decides by.
   */
  tileGrant?: TileGrantDeclaration;
  /**
   * A STEP OF THE CAREER GRANTED TO THE SEATS, as data (`agendaGrant.ts`) —
   * Reds Budget: «each player advances their Agenda marker 1 step». Paid by
   * the family's ONE shared step `agendaGrantStep(id, grant)`
   * (`ResolutionAgendaGrant.ts` — the ONE walk of the track) listed where the
   * printed order puts it in `immediateSteps`; the guard refuses the
   * declaration without its step and the step without its declaration. A
   * DEED the law hands the seats, like `tileGrant`: MarsBot walks it too
   * (decision D11 — the aspect `seat-grant`), by the same walk. Exported to
   * the manifest, so the vote reading, the sitting's scene, the results and
   * the stand read the same declaration the step pays by.
   */
  agendaGrant?: AgendaGrantDeclaration;
  /**
   * WHAT THE ENACTMENT DOES TO THE TABLE, as data (`parameterMove.ts`) — the
   * global parameters a WORLD step moves and whether anybody is credited for
   * them (Gas Export: oxygen −1, Venus +2, «no one gets the TR for this»).
   * Exported to the manifest, so the vote reading, the sitting's stage, the
   * results and the playground state the move from the same declaration
   * `worldSteps` pays by. Declared BESIDE `worldSteps`, never instead of it.
   */
  worldMoves?: ReadonlyArray<WorldParameterMove>;
  /**
   * WHAT THE ENACTMENT DOES TO THE COLONY TABLE, as data (`colonyTrackAdvance.ts`)
   * — Unity Budget: «advance each colony track 2 steps», every tile in play,
   * once, for nobody. Paid by the family's ONE shared step
   * (`colonyTrackStep(id, advance)`, listed in `worldSteps` under
   * `COLONY_TRACK_STEP_KEY`; the guard refuses the declaration without its
   * step and the step without its declaration). Exported to the manifest, so
   * the vote reading, the sitting's scene, the results and the stand state
   * the move from the same declaration the step pays by.
   */
  trackAdvance?: ColonyTrackAdvance;
  /**
   * A TILE THE ENACTMENT TAKES OFF THE BOARD, as data (`tileRemoval.ts`) —
   * Water Export: «if oceans are not at maximum, the First Player removes 1
   * ocean tile from the board». The FIRST world part that ASKS: the executor
   * the printed rule names by POSITION picks the cell, and the driver routes
   * the prompt to that seat (the first player in generation order — the
   * nearest human when that seat is MarsBot). Paid by the family's ONE shared
   * step (`tileRemovalStep(id, declaration)`, listed in `worldSteps` under
   * `TILE_REMOVAL_STEP_KEY`; the guard refuses the declaration without its
   * step and the step without its declaration) through the engine's own
   * removal (`Game.removeTile`). Exported to the manifest, so the vote
   * reading, the inspector, the sitting's scene, the results and the stand
   * state the removal from the same declaration the step pays by.
   */
  tileRemoval?: TileRemovalDeclaration;
  /** Per-player immediate effect (every participating player, generation order). */
  immediateSteps?: ReadonlyArray<EnactStep>;
  /**
   * A PLAN OF STEPS PER PLAYER — for an effect whose steps depend on the
   * player's own table (Colonial Affairs: one step per colony tile the player
   * has a cube on, k pairs for Pluto). The driver asks it for every
   * participant and walks the answer exactly as it walks `immediateSteps`;
   * the keys it returns are DETERMINISTIC over the game state the plan reads
   * (the table cannot change between the steps of one sitting), so a reload
   * inside any step rebuilds the same plan and finds its own key. Read
   * through `immediateStepsOf` — never the two fields by hand.
   */
  immediateStepsFor?: (player: IPlayer, parliament: Parliament, game: IGame) => ReadonlyArray<EnactStep>;
  /**
   * THE WORLD'S OWN PART — run ONCE PER ENACTMENT, not once per seat: after
   * every participant's immediate steps and before the winner's. It has no
   * player (the law lowered the oxygen, nobody did), so its records carry no
   * seat and every viewer reads them; the driver hands the step a HANDLE
   * player only because the engine's parameter API takes one (the precedent
   * of the World Government, `SnowCover` and `MagneticFieldStimulationDelays`
   * — the first player in generation order), and attributes nothing to them.
   * Idempotent through the phase's own `applied` list, so a reload in the
   * middle of an enactment never moves the planet twice.
   *
   * A world step obeys the SAME contract as any other: it MUTATES or it ASKS,
   * and it reports exactly once — including the branch where the parameter is
   * already at its limit and nothing happens (a skip NAMES itself; relying on
   * the engine's own silent early return is the defect this comment exists
   * to prevent).
   */
  worldSteps?: ReadonlyArray<EnactStep>;
  /** Winner-only effect (skipped for a neutral winner — rulebook FAQ p.18). */
  winnerSteps?: ReadonlyArray<EnactStep>;
  /** Passive effect while enacted (see {@link ResolutionPassive}) — the DEV passive example proves the seam. */
  passive?: ResolutionPassive;
  action?: ResolutionAction;
  /**
   * THE ACTION'S BILL as data (`actionBill.ts`) — Trade Industries: «pay
   * 12 M€ … you can pay with titanium … a discount equal to 2 times your
   * Influence». Declared BESIDE `action`, never instead of it: the action's
   * gate, the bill it defers, its preview chips and every client reading
   * price it through the ONE function (`actionBillPrice`), so «shown as 6,
   * charged as 8» is not expressible. Exported to the manifest for the
   * tile's price line and the stand. Absent for an action that costs nothing.
   */
  actionBill?: ResolutionActionBill;
  /**
   * HOW MANY TIMES A GENERATION, as data (`actionUses.ts`) — Manufacturing Run: «twice; players with at least 2
   * Influence 3 times». Declared BESIDE `action`, never instead of it: the action's `usesPerGeneration` reads it
   * through the ONE function (`actionUsesFor`) with the seat's live influence, and every client reading (the vote
   * panel's «for you», the inspector, «Ваши эффекты», the stand) reads the same declaration from the manifest — a
   * client never writes «1» or «2/3» for a law. Absent for a law taken once a generation (the family's rule).
   */
  actionUses?: ResolutionActionUses;
  /**
   * THE PASSIVE'S TERM as data (`passiveTerm.ts`) — Heat Capture's «3 M€ off a Building card», Metal Research's «+1 M€ a
   * unit», R&D Funding's «a science tag per influence». Declared BESIDE `passive`, never instead of it: the passive's
   * hook answers FROM it through the one function of its kind, and the manifest exports it so the vote panel states the
   * seat's own number before the vote (`passiveTermGuard.spec` — a numeric hook without its term fails). Absent for a
   * passive whose effect is not a number for a seat.
   */
  passiveTerm?: PassiveTerm;
}

/**
 * THE IMMEDIATE STEPS OF `definition` FOR `player` — the static list, or the
 * per-player plan when the definition declares one (a plan outranks the
 * list: a card declares one or the other). The ONE reader of the two fields:
 * the driver, the contract guard and the fixture builders all walk this.
 */
export function immediateStepsOf(definition: ResolutionDefinition, player: IPlayer, parliament: Parliament, game: IGame): ReadonlyArray<EnactStep> {
  if (definition.immediateStepsFor !== undefined) {
    return definition.immediateStepsFor(player, parliament, game);
  }
  return definition.immediateSteps ?? [];
}

/** Does the definition pay every participant something at the enactment (a list or a plan)? */
export function hasImmediateSteps(definition: ResolutionDefinition): boolean {
  return (definition.immediateSteps?.length ?? 0) > 0 || definition.immediateStepsFor !== undefined;
}

/** Does the enactment change the TABLE once, for nobody in particular? */
export function hasWorldSteps(definition: ResolutionDefinition): boolean {
  return (definition.worldSteps?.length ?? 0) > 0;
}
