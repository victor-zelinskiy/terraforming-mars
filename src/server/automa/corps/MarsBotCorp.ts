import {BonusCardId, TrackAction} from '../../../common/automa/AutomaTypes';
import {GlobalParameter} from '../../../common/GlobalParameter';
import {MarsBotCorpInfo, MarsBotDraftPriority, MarsBotTrackCube} from '../../../common/automa/MarsBotCorpData';
import {Tag} from '../../../common/cards/Tag';
import {ColonyName} from '../../../common/colonies/ColonyName';
import {FailedActionReason} from '../../../common/automa/MarsBotTurn';
import {IGame} from '../../IGame';
import {IPlayer} from '../../IPlayer';
import {ICard} from '../../cards/ICard';
import {Space} from '../../boards/Space';
import {PlacementPreviewContext} from '../../boards/PlacementPreviewContext';
import {BoardFact} from '../../../common/boards/BoardInformationFacts';
import {IProjectCard} from '../../cards/IProjectCard';
import type {BonusCardOutcome} from '../AutomaBonusCards';
import {EffectForecastFact} from '../../../common/models/EffectForecastModel';
import {EffectForecastContext} from '../../cards/EffectForecastContext';
import {MarsBotDividendResult} from '../../../common/automa/MarsBotDividend';

/**
 * One MarsBot corporation's SERVER behavior — the printed rule boxes of the
 * physical card (Rule Book B "Adding Corporations"), co-located per
 * corporation in `src/server/automa/corps/MarsBot<Name>.ts`. The printed DATA
 * (identity, tags, draft priority, display sections) lives in the shared
 * `common/automa/MarsBotCorpData.ts`; this type adds only the behavior.
 *
 * Only the boxes the physical card prints are implemented — a corporation
 * with no Setup box has no `setup`, one with no Effect box has no
 * `onProjectCardResolving` (RB-B anatomy: "Not all corporations use all
 * fields"). Starting tags are NOT a hook: the framework resolves them
 * generically at selection time (RB-B Setup 4 applies to every corporation).
 */
export type MarsBotCorp = {
  readonly info: MarsBotCorpInfo;

  /** RB-B Setup 3: "Immediately resolve any instructions found in the Setup box of the card." */
  setup?(game: IGame): void;

  /**
   * The "Before Action Phase" box — runs every generation right before the
   * action phase, INCLUDING the first: "Ones marked 'Before Action Phase' are
   * also resolved after setup, before the first generation's Action Phase"
   * (RB-B p.3). Dispatched from the one research → action gate, guarded
   * once-per-generation by `AutomaState.corpBapGeneration`.
   */
  beforeActionPhase?(game: IGame): void;

  /**
   * The "Effect" box, for effects worded "When resolving a card …" — fired
   * for EVERY project card the bot resolves (its own turn flip, the
   * Research & Development draw, the Local Neural Instance fallback), BEFORE
   * tag processing. The wording is "when RESOLVING", not "when successfully
   * resolving": a Failed Action during the card's resolution never swallows
   * the corporation effect.
   */
  onProjectCardResolving?(game: IGame, card: IProjectCard): void;

  /**
   * A TILE was just placed on Mars by `player` (either seat — the bot's own
   * placements go through the same `Game.addTile`). Runs after the tile is on
   * the board and every card has reacted, so a corporation reacting to it
   * sees a finished placement. C10 reads both seats through this one hook.
   */
  onTilePlaced?(game: IGame, player: IPlayer, space: Space): void;

  /**
   * READ-ONLY mirror of {@link onTilePlaced} for the CELL DOSSIER — the bot's answer to a human's tile on this very cell,
   * as a recipient line before the press. Absent — the corporation answers nothing but its own tiles.
   */
  tilePlacedPreview?(game: IGame, player: IPlayer, space: Space, ctx: PlacementPreviewContext): ReadonlyArray<BoardFact>;

  /**
   * READ-ONLY: would this corporation answer a new ocean with an ocean of ITS OWN? The answer is laid the moment the tile is
   * down, so what the sea's COUNT sets off (the storms' recession and its rating) is the bot's by the time the placer's comes.
   */
  answersOceanWithOcean?(game: IGame): boolean;

  /**
   * MarsBot RESOLVED one printed tag (`AutomaResolver.resolveTag`) — a tag of
   * a card it flipped, or one of its corporation's own starting tags. Runs
   * AFTER the tag did its own work (its track advanced, the space's icon
   * fired), so a corporation that reacts to a tag reacts to a finished event.
   */
  onTagResolved?(game: IGame, tag: Tag): void;

  /**
   * The tracks whose MARKER is painted white, when the corporation decides them IN PLAY (CF8 Proteus — its imprint is
   * read off the cards its setup revealed). Overrides the static `info.whiteMarkerTracks`; the legend stays
   * `info.markerLegend`. Pure: a read of state, addressed by TAG like the static list.
   */
  markerTags?(game: IGame): ReadonlyArray<Tag>;

  /**
   * The DRAFT PRIORITY decided in play (CF8 Proteus — «the imprint's tags», a chain known only once its setup has
   * revealed the cards). Overrides `info.draftPriority` in the pick, the post-draft discard and the second shift
   * (`AutomaCorporations.draftPriorityOf`); `undefined` = no plate this time (a random pick, the corpless rule).
   */
  draftPriorityInPlay?(game: IGame): MarsBotDraftPriority | undefined;

  /**
   * MarsBot received a MICROBE ADVANCEMENT that was not a resolved tag — the
   * Venus board's printed microbe cell (position 9 advances the Bio track BY a
   * microbe). RB-B's FAQ resolves it «as if a card with a microbe was played»,
   * which is why the sanctioned HUMAN reactors already fire there; a bot
   * corporation whose own clause watches microbes must not be deafer to that
   * event than its human twin is (C24 Splice).
   *
   * Dispatched ONLY from that cell. A microbe STARTING tag is a real
   * `resolveTag`, so it arrives through `onTagResolved` and must never also
   * come through here — that would pay twice for one microbe.
   */
  onMicrobeAdvancement?(game: IGame): void;

  /**
   * VP this corporation scores AT THE END OF THE GAME, on top of everything
   * the bot already scores (C25 Viron: 1 per blue card with a red arrow in its
   * played pile). Read-only: it is called from the scoring pass and must never
   * mutate state — re-derive from the pile, never keep a parallel tally.
   */
  endgameVictoryPoints?(game: IGame): number;

  /**
   * The DIVIDEND this corporation pays while it is a HOLDING of the bot's
   * campaign portfolio — never while it is the primary (docs/claude/prompts/
   * marsbot-portfolio-dividends.md). REQUIRED: every corporation has one, so
   * corporation N+1 cannot compile without it.
   *
   * PURE, the `endgameVictoryPoints` law: called from the scoring pass (live,
   * every model), so it re-derives from state — the played pile, the tracks,
   * the board, the colonies, the event stream — and never keeps a tally. It
   * may not move a track, a tile, a parameter or a resource (purity guard:
   * `tests/automa/MarsBotDividends.spec.ts`). Its numbers are the printed box's
   * (`marsBotDividendInfo(id).rates`).
   */
  dividend(game: IGame): MarsBotDividendResult;

  /**
   * The count the box's GOAL measures — the corporation's OWN operand, never
   * one the formula above counts and never where the players build (the
   * owner, 2026-10-29; the catalog with the measured independence of every
   * pairing: docs/claude/marsbot-dividend-goals-catalog.md). REQUIRED, like the
   * clause, and PURE for the same reason: read from state, write nothing. The
   * three tiers are applied once, in `AutomaCorporations.dividendOf`.
   */
  goal(game: IGame): number;

  /**
   * MarsBot just took a FAILED ACTION — dispatched from `failedAction`, the one
   * place every one of them goes through, AFTER the usual M€ so a corporation
   * that adds to it («in addition to the usual MC») reads a finished event.
   */
  onFailedAction?(game: IGame, reason: FailedActionReason): void;

  /**
   * What a FAILED ACTION pays instead of the usual compensation — C44 Sagitta
   * Frontier Services' «MarsBot gains 10 MC (instead of 5MC)» for a card with
   * no tags. Returning a number REPLACES the amount whole; returning nothing
   * leaves it alone.
   *
   * The other half of this pair is `onFailedAction`, and the two are
   * deliberately different: that one runs AFTER the money and reads a FINISHED
   * event (C26: «in ADDITION to the usual MC»), this one runs BEFORE it — so
   * the journal line and the turn recording state ONE number, the one the card
   * prints, instead of a standard payment plus a correction.
   *
   * PURE: it is a question, not a move. Counters and journal lines belong in
   * `onFailedAction`, which is asked once per failed action by construction.
   */
  failedActionCompensation?(game: IGame, reason: FailedActionReason): number | void;

  /**
   * VENUS just rose by `steps` — dispatched from `Game.increaseVenusScaleLevel`,
   * the engine's ONE choke point, from beside the HUMAN Aphrodite's own payout
   * so the two entities cannot drift. That call site sits OUTSIDE the
   * `phase !== SOLAR` guard, which is exactly why the printed parenthetical
   * «or the card Government Intervention» needs no special case: B16 raises
   * Venus with the phase forced to SOLAR to skip TR, and this still fires.
   */
  onVenusIncreased?(game: IGame, steps: number): void;

  /**
   * READ-ONLY mirror of {@link onVenusIncreased} — what this corporation gains when an operation raises Venus by `steps`
   * (the effect forecast's rows for the bot seat). A corporation with the live hook and no mirror is an honest `unknown`.
   */
  venusIncreasedForecast?(game: IGame, steps: number): ReadonlyArray<EffectForecastFact>;

  /**
   * MarsBot just SPENT `count` floaters to keep an extra action card — the
   * research-phase exchange (`AutomaResearch.trySpendFloaters`, the ONE place
   * floaters are ever spent). Dispatched AFTER the pool is charged and the
   * spend is logged, so a corporation that adds to it (C34 Stormcraft
   * Incorporated) reads a finished event, exactly as `onFailedAction` does.
   */
  onFloatersSpent?(game: IGame, count: number): void;

  /**
   * The ROUND START box, run once per generation immediately before the
   * Research Phase (`Game.gotoResearchPhase`). Generation 1 never reaches it:
   * the corporation is selected at that generation's research → action gate,
   * so its Setup box is what covers the opening round.
   */
  roundStart?(game: IGame): void;

  /**
   * A HUMAN played `card` (the bot's own flips never pass through `playCard`).
   * The one hook that lets a bot corporation watch the other side of the
   * table — C08's Jovian clause is written for both seats.
   */
  onHumanCardPlayed?(game: IGame, player: IPlayer, card: ICard): void;

  /**
   * READ-ONLY mirror of {@link onHumanCardPlayed} — what this corporation will
   * do when the human plays `card` (the effect forecast's «Получат другие» /
   * «Вас спросят» rows for the bot seat). Asked by the forecast engine in the
   * same position `Player.onCardPlayed` dispatches the live hook; a
   * corporation with the live hook but no forecast is reported as `unknown`,
   * never as silence. MUST NOT mutate game state or the automa record.
   */
  humanCardPlayedForecast?(game: IGame, player: IPlayer, card: ICard, ctx: EffectForecastContext): ReadonlyArray<EffectForecastFact>;

  /**
   * A COLONY was just built by `builder` — either seat. Dispatched from BOTH
   * places a colony can be founded, each time beside the engine's own
   * «any player built a colony» loop (`Colony.addColony` for a human,
   * `AutomaColonies.botBuildColony` for the bot, which deliberately does not
   * go through the former: it ignores the printed reward). Inheriting those
   * two positions is what makes «when you or MarsBot build a colony» need no
   * branches of its own — C33 Poseidon, whose human twin's
   * `onColonyAddedByAnyPlayer` is the very hook those loops are calling.
   *
   * The corporation is seated BEFORE its own Setup box runs, so a colony the
   * setup builds arrives here too — the printed «including during setup of
   * this card» is free.
   */
  onColonyBuilt?(game: IGame, builder: IPlayer): void;

  /**
   * MarsBot just GAINED `amount` M€ (a positive `stock.add`, from anywhere:
   * a track cell, a covered bonus icon, a Failed Action, another corporation
   * effect). Runs INSIDE that gain, after the bot's balance changed — a
   * corporation may redirect where those M€ came from (C06's bank), never
   * whether the bot got them. Re-entrant: whatever it does may gain more.
   */
  onMegacreditsGained?(game: IGame, amount: number): void;

  /**
   * READ-ONLY mirror of {@link onMegacreditsGained} — what this corporation does when an operation of YOURS pays MarsBot
   * `amount` M€ (Sponsored Academies' one, in place of the card it cannot draw). The live hook with no mirror is an `unknown`.
   */
  megacreditsGainedForecast?(game: IGame, amount: number): ReadonlyArray<EffectForecastFact>;

  /**
   * MarsBot's marker ADVANCED one space on `trackIndex` (the space it landed
   * on is `position`). Fires for EVERY successful advance — a card's printed
   * tag, a cascade, a corporation's own starting tag — and never for a
   * refused one (a maxed track is a Failed Action, not an advance). Runs
   * BEFORE the space's printed icon, like the cube hook beside it.
   */
  onTrackAdvance?(game: IGame, trackIndex: number, position: number): void;

  /**
   * The space MarsBot landed on is now FULLY RESOLVED — its printed icon has
   * run (and any cascade it opened has finished). The AFTER twin of
   * `onTrackAdvance` above, for a clause worded «when a track reaches #N,
   * AFTER resolving the effect …» (C29 Manutech).
   *
   * `position` is the space the marker came to REST on, captured before the
   * icon ran — a printed «advance» may since have carried the marker further,
   * and the trigger is the landing, not where the chain ended up.
   *
   * `depth` is the resolver's own cascade depth. A hook that advances a track
   * again MUST pass `depth + 1` to `AutomaResolver.advanceTrack`, or the
   * shared runaway guard restarts from zero and stops guarding.
   */
  onTrackSpaceResolved?(game: IGame, trackIndex: number, position: number, depth: number): void;

  /**
   * MarsBot's marker ADVANCED onto one of this corporation's cubes (RB-B
   * «Special Cubes on the MarsBot Player Mat»). Fires BEFORE the space's
   * printed icon and IN ADDITION to it — unless the hook returns
   * `'replaces-action'`, the card's explicit «instead of …» case (Helion's
   * white cube takes over the printed temperature raise).
   *
   * A cube fires at most ONCE per game: the framework marks it spent, and a
   * regressed track never re-arms it.
   */
  onTrackCubeTrigger?(game: IGame, cube: MarsBotTrackCube, printedAction: TrackAction | undefined): 'replaces-action' | void;

  /**
   * MarsBot is ABOUT to take one of its four printed global-parameter actions
   * — «raise the temperature, raise oxygen, place an ocean, or raise Venus»
   * (C36 Pristar). Returning `'replaces-action'` means the corporation TOOK
   * THE ACTION OVER: the caller performs none of it («skip increasing the
   * global parameter»).
   *
   * THE FIRST HOOK THAT CAN SAY NO. Every other one reacts to something that
   * already happened and can only ADD; this one is consulted BEFORE, and its
   * answer cancels. That is why it is asked at the bot's own action sites
   * rather than inside `Game.increaseTemperature` & co: the trigger is the
   * printed ACTION, not the parameter moving — a greenery raises oxygen as a
   * consequence of a TILE, and no printed sentence lists «place a greenery».
   *
   * `parameter` is which of the four is being replaced; the ocean action
   * arrives as `GlobalParameter.OCEANS`.
   */
  onWouldRaiseParameter?(game: IGame, parameter: GlobalParameter): 'replaces-action' | void;

  /**
   * How much this corporation ADDS to MarsBot's strength on every award —
   * C42 Nirgal Enterprises' printed «+2 on all awards (when considering
   * funding, and during scoring)».
   *
   * Returned as a NUMBER rather than applied by the corporation, because the
   * bot's award strength has exactly ONE derivation
   * (`AutomaMAEvaluation.botAwardScore`) and all three consumers read it
   * through `AwardScorer`: the bot's own funding decision, the award overlay
   * the player reads, and the endgame scoring. A corporation that computed
   * its own bonus at one of those sites would leave the other two lying.
   */
  awardScoreBonus?(game: IGame): number;

  /**
   * MarsBot is about to build on a cell ITS OWN player marker reserved (C18
   * Arcadian Communities). Asked by `Game.addTile` BEFORE the tile seats —
   * the only moment at which «was this area reserved?» is still answerable,
   * since seating the tile writes the same `space.player`.
   *
   * Returning `'pays'` opts the bot into the engine's EXISTING reserved-area
   * bonus (the human Arcadian's own 3 M€ line in `grantPlacementBonuses`), so
   * the payout, its scope, its ordering and its covering/Solar-phase
   * exclusions can never drift from the human card's.
   */
  onBuildOnOwnMarker?(game: IGame, space: Space): 'pays' | void;

  /**
   * MarsBot's tile has SEATED on a cell its own player marker reserved (CF1 Ferrus Academy's Graduation) — the
   * AFTER twin of `onBuildOnOwnMarker`, dispatched from the very line that tells the human cards the same fact
   * (`Game.answerOwnMarkerBuilt`), so both seats hear one placement at one moment: after the cell's bonuses, with
   * the tile on the board (a track push it starts may lay the next tile safely).
   */
  onOwnMarkerBuilt?(game: IGame, space: Space): void;

  /**
   * How many trade fleets MarsBot may own under this corporation (Colonies). One trade card per fleet: B19, B20 —
   * the default cap of 2 — and a corporation that prints its OWN third card raises it (CF2 Veynon Dynamics: 3).
   */
  readonly maxTradeFleets?: number;

  /** MarsBot now owns `fleets` trade fleets (`AutomaColonies.gainTradeFleet` — the power track's #9, CF2's assembly). */
  onTradeFleetGained?(game: IGame, fleets: number): void;

  /** MarsBot has just traded with `colony` — its income is in the storage area (CF2 Veynon Dynamics' cargo). */
  onBotTrade?(game: IGame, colony: ColonyName): void;

  /**
   * Another player has just made MarsBot LOSE something — resources (the M€ supply standing in, a storage area, the
   * corporation card's plants, a card-resource pool) or production (a track regressed). `lostMc` is the M€ the
   * attack actually took off the bot (0 for a storage / plant / track loss). Dispatched AFTER the loss, once per
   * attack, from the four sites of `AutomaTargeting` (CF4 Mons Insurance's policy).
   */
  onHarmedByOpponent?(game: IGame, lostMc: number): void;

  /**
   * MarsBot's own Agenda marker has just walked `steps` steps (the Mars Parliament — a won vote's step, the
   * chairman's quest, a law's seat step), after the last step's bonus. Dispatched ONCE per walk from
   * `ChairmanSeat.answerWalk` — the line that answers a human walker's tableau (CF5 Arwind Inc.'s fighters).
   */
  onAgendaWalked?(game: IGame, steps: number): void;

  /**
   * A sitting of the Mars Parliament decided its vote — dispatched ONCE per sitting from `ParliamentPhase.stepWinner`,
   * after the winner is recorded and logged (CF9 The Deimos Group's rumours). `winner` is the winning seat's id
   * (`'NEUTRAL'` or undefined when no player won); `seq` the sitting's number — a hook that keeps state guards on it,
   * so a sitting re-entered after a reload never pays twice.
   */
  onVoteDecided?(game: IGame, winner: string | undefined, seq: number | undefined): void;

  /**
   * MarsBot's terraform rating has just risen `steps` steps — the ONE funnel (`Player.increaseTerraformRating`), after
   * the rating moved, every source alike (a scale step, a card, a law, the corporation's own setup). What the funnel
   * refused (the UNMI veto, an unpaid Reds tax) never reaches it (CF7 Lotus Innovations' data).
   */
  onTerraformRatingRaised?(game: IGame, steps: number): void;

  /**
   * Resolves one of this corporation's OWN bonus cards (`info.corpBonusCards`,
   * the B22–B32 family) when the bot flips it from its action deck. Routing
   * (discard / destroy / recurring holding) stays with the caller.
   */
  resolveBonusCard?(game: IGame, id: BonusCardId): BonusCardOutcome;
};
