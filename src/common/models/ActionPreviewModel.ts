import type {PreselectAddress} from '../inputs/preselectAddress';
import {CardName} from '../cards/CardName';
import {CardResource} from '../CardResource';
import {Tag} from '../cards/Tag';
import {Color} from '../Color';
import {Message} from '../logs/Message';
import {TileType} from '../TileType';
import {Units} from '../Units';
import {DeckPickPlayPrice, PlayerInputModel, SelectCardModel, SelectColonyModel, SelectPartyModel} from './PlayerInputModel';
import {DeltaAdvanceOffer} from './DeltaBonusPromptModel';
import {AllColonyBonusesModel} from './ColonyBonusLedgerModel';
import {EffectForecast} from './EffectForecastModel';
import type {ActionFutilityVerdict} from './ActionFutilityModel';
import {CardVictoryPointsDetail} from '../game/VictoryPointsBreakdown';
import type {RevealCheckIcon} from './RevealResultModel';
import type {DrawSearchModel} from './CardDrawRevealModel';
import type {ReduxParty, ResolutionId, ResolutionInstanceId} from '../parliament/ParliamentTypes';
import type {ResolutionPlayModel} from './ParliamentModel';
import type {ResolutionCountMetricModel} from '../parliament/resolutionCounts';
import type {MarsTileExclusion, MarsTileKind} from '../boards/marsTileCensus';
import type {SpaceId} from '../Types';
import type {ArmedPlayEffectKind} from './ArmedPlayEffectModel';

/**
 * What a resource move does to ONE candidate card's victory points.
 *
 * Present for every candidate whose points RESPOND to the resource — including
 * when they do not move. «Эта карта даёт 1 ПО за КАЖДУЮ фишку» and «эта — за
 * каждые две, и ты на чётном числе» are the same comparison, and the second is
 * only sayable if a static reading is still a reading. A candidate absent from
 * the map is one whose points the resource does not touch AT ALL.
 */
export type VictoryPointsDelta = {
  from: number,
  to: number,
  /**
   * WHOSE points move, when the picker spans more than one tableau (Predators /
   * Ants take a resource from ANY card, including an opponent's). Absent means
   * the acting player's own — the common case, and the one that needs no label.
   *
   * The rule is evaluated through the OWNER's own `Counter`: a descriptor like
   * «1 ПО за каждую метку Юпитера» read against the wrong tableau would report a
   * number that is simply false.
   */
  owner?: {color: Color, name: string},
};

/**
 * Read-only PREVIEW of an activatable blue-card / corporation action, fetched
 * by the client when the action confirmation modal opens (GET
 * `/api/action-preview`). It lets the player make EVERY required choice INSIDE
 * the confirmation modal — before the final submit — instead of discovering the
 * choices in follow-up modals AFTER confirming (the legacy flow).
 *
 * Built by `src/server/models/actionPreview.ts`:
 *   - DECLARATIVE action cards (`actionBehavior` set) auto-derive their preview
 *     by mirroring `Executor.execute` over the behavior tree (READ-ONLY — never
 *     calling `Executor.execute`/`canExecute`, which mutate `card.warnings`).
 *   - BESPOKE action cards (custom `action()`) supply it via the co-located
 *     `ICard.actionPreview?(player)` hook (the analog of `actionUnavailableReason`).
 *   - Cards that resist a static description (Viron copies another action, etc.)
 *     fall to `kind: 'dynamic'` — a single confirm-only branch; the legacy
 *     follow-up routing handles whatever the action produces.
 *
 * NOTHING here mutates game state. The shape deliberately reuses the existing
 * `PlayerInputModel` union for choice steps, so the client renders each step
 * with the SAME premium `Modern*` components the live follow-up flow uses.
 */
export type ActionPreview = {
  card: CardName;
  isCorporation: boolean;
  /** Current resource on the source card (microbes/animals/floaters/…) — the count chip. */
  cardResource?: {type: CardResource, count: number};
  kind: 'declarative' | 'bespoke' | 'dynamic';
  branches: ReadonlyArray<ActionPreviewBranch>;
  /**
   * CARD-LEVEL steps the modal pre-collects BEFORE the branch choice — for a
   * sub-prompt that the live flow fires between the play/activate and the branch,
   * independent of which branch is chosen. The flagship case is the Stormcraft
   * heat-source payment (`spend.heat` with floaters-as-heat): the live `spendHeat`
   * prompts how to pay BEFORE the effect's own choice. Pre-collecting it here lets
   * the modal host EVERYTHING in one pass — the batch replays
   * `[play/activate, ...preSteps, branch, ...branch steps]` in the live prompt
   * order. Empty/absent when there's no such pre-prompt (no Stormcraft).
   */
  preSteps?: ReadonlyArray<ActionPreviewStep>;
  /**
   * THE EFFECT FORECAST — what the rest of the table does in answer to this
   * play / activation (the reacting cards of every seat, the second-order
   * hooks, the tile triggers, the discounts and the payment values). Built by
   * `src/server/models/effectForecast.ts` and attached by the two preview
   * ROUTES, so it rides the same cache and the same version key as the
   * preview it belongs to. Absent on a preview built outside those routes
   * (a corp first action, a nested repeat pick) — the client then simply has
   * no «Сработает» row.
   */
  forecast?: EffectForecast;
  /**
   * THE CARD'S OWN VICTORY POINTS AT THE PLAY — the number a «per tags» card
   * scores the moment it lands, and the formula behind it, in the score
   * explorer's own form (`calculateVictoryPoints.cardVictoryPointsAtPlay`:
   * the card's own tags counted by the engine's `Counter`). Attached by the
   * card-play preview ROUTE beside `forecast` (same request, same cache).
   * Absent for every other VP shape — resources, cities, adjacency, colonies,
   * `special`: the play itself may still move those, and the composer keeps
   * «по условию». Never on an action preview (a blue card is already in the
   * tableau).
   */
  cardVictoryPoints?: CardVictoryPointsDetail;
  /**
   * WHAT THIS PLAY ARMS FOR THE NEXT CARD (TR49 class — Cutting-Edge Design,
   * Special Design, Indentured Workers): the card's one-play declarations,
   * read by the server's one reader (`oneShotEffectsOf`). The composer of the
   * arming card names it before the press («ВЗВЕДЁТ: …») — a card with no
   * behavior used to read as an empty result. Card plays only.
   */
  arms?: ReadonlyArray<ArmedPlayEffectKind>;
  /**
   * THIS PLAY IS A PASS (Prelude 2 P80 Red Appeasement — «this counts as passing»): the play ends the player's
   * generation, so the next press gives the turn away. A STRUCTURAL mark set by the card's own hook (never read off
   * a text), read by the play composer as the pass confirm's own reading — what the player leaves behind, the verb
   * «play and pass» (class CT). Card plays only.
   */
  passes?: true;
};

/**
 * WHOSE action a preview describes when it is not a played card (Turmoil Redux): a PARTY's action or the ENACTED
 * LAW's. A typed source, never a stand-in card name — the card actions' composer, its outcome claim and its commit read
 * the source by this shape.
 */
export type PoliticalActionSource = {kind: 'party', party: ReduxParty} | {kind: 'law', resolution: ResolutionId};

/**
 * WHERE THE BRANCH'S ANSWER LANDS (a political action's prompt IS the action menu's option — there is no «perform an
 * action from a played card» pick in front of it, so the answer nests INSIDE the menu option instead of following it):
 *  - `option` — the prompt is a bare commit (`SelectOption` — the Reds' draw, Trade Industries' fleet): the answer is
 *    `{type: 'option'}`;
 *  - `or`     — the prompt is a choice between branches (`OrOptions` — the Scientists' kinds): the answer is
 *    `{type: 'or', index: branch.index, response: <the branch's input answer> | {type: 'option'}}`;
 *  - `direct` — the prompt is ITSELF the input (`AndOptions` — the Industrialists' two productions; `SelectCard` —
 *    Open IP Trade's sale, R&D Funding's repeat): the answer is that input's own response, and the lone branch carries
 *    the prompt as its `optionInput`.
 */
export type PoliticalActionAnswer = 'option' | 'or' | 'direct';

/**
 * THE PREVIEW OF A POLITICAL ACTION — the card action's `ActionPreview` with the source typed instead of a card:
 * the SAME branches / steps / futility verdicts (built by `server/models/politicalActionPreview.ts` over the very
 * prompt the action menu nests), so the card actions' composer reads a party and a law the way it reads a blue card.
 * `answer` says how the branch's answer nests inside the menu option.
 */
export type PoliticalActionPreview = Omit<ActionPreview, 'card' | 'isCorporation' | 'cardResource' | 'cardVictoryPoints' | 'arms'> & {
  source: PoliticalActionSource;
  answer: PoliticalActionAnswer;
};

/**
 * One at-a-glance EFFECT of a branch — a cost the player pays or a gain they get,
 * rendered as a premium chip (icon + `current → resulting` + unit). This is the
 * "maximum information before submit" layer: the player sees exactly what changes
 * and the resulting value BEFORE confirming. Display-only (the interactive
 * choices live in `steps`).
 */
/**
 * The LAW's replacement of a terraforming unit on a chip (see `ActionEffect.diverted`): WHICH law (the catalog id —
 * the reader names it through the parliament manifest) and HOW MUCH data the printed unit becomes — the PRINTED
 * steps or tiles (Р3: «13 % + 2 steps» is 2 data, the ceiling cuts nothing). `lost` when no card of the seat's can
 * take the data: the unit is still replaced (the planet does not move), and the data is named as lost.
 */
export type DivertedTerraformingMark = {
  resolution: string;
  data: number;
  lost?: true;
};

/**
 * A REFUSED rating on a chip (see `ActionEffect.vetoed`): WHO refuses it and HOW MANY rating steps the chip promised
 * and the seat will NOT gain. Nothing stands in their place: the chip stays printed and is read STRUCK, with no tail.
 * The refuser is EXACTLY ONE of two sources, and every reader of the hint chooses by it:
 *  - `resolution` — a LAW's veto (Turmoil Redux RX42 UNMI Veto: the seat is first by rating; the catalog id — the
 *    reader names it through the parliament manifest);
 *  - `card` — a CARD's standing skip (P57 Preservation Program: «skip the first TR you gain in each generation's
 *    action phase» — one step, the first rating event of the generation's action phase; `models/skippedRating.ts`).
 */
export type VetoedRatingMark = {
  resolution?: string;
  card?: CardName;
  steps: number;
};

export type ActionEffect = {
  /** 'cost' (spent / lost) or 'gain' (produced / raised) — drives the chip colour. */
  direction: 'cost' | 'gain';
  /**
   * Icon key. Resolved client-side: standard resources (`megacredits`/`steel`/…)
   * and global parameters (`oxygen`/`temperature`/`venus`) and card resources
   * (`microbe`/`animal`/`floater`/…) all map through `iconClassFor`. The two
   * pseudo-keys `tr` and `cards` render a styled badge instead of a sprite.
   */
  icon: string;
  /**
   * SEVERAL icon keys for ONE unit of one of several kinds (TRP8 Aerospace Company: «1 mech OR fighter to a card»),
   * in the declared order — drawn as one chip joined by «/», never as two chips (one unit lands; two chips would lie
   * about the sum). `icon` then holds the generic `resources` key for a reader that draws one icon. Absent for one kind.
   */
  icons?: ReadonlyArray<string>;
  /** Magnitude of the change (always positive; `direction` conveys the sign). */
  amount: number;
  /**
   * THE PRINTED PRICE of a DISCOUNTED cost chip (P89 Venus Shuttles — «12 M€ minus 1 per Venus tag»; the SP1a Air
   * Scrapping variant — «15 M€ minus 1 per Venus tag»): `amount` is what is paid, `printed − amount` the discount the
   * chip wears as its `−N` capsule (the standard projects' `.pcard__cost-delta` language) and the «Расчёт» strip reads
   * as «12 − N → amount»; `basis` names what was counted. Only on a `cost` chip whose amount the discount LOWERED —
   * built by ONE builder (`actionPreviews.discountedStockCost`), absent otherwise.
   */
  printed?: number;
  /**
   * THE ALTERNATIVE VENUS BOARD'S BONUS THIS VENUS STEP EARNS (P89 · ledger EE — the owner's law «the bonus is a step of
   * the surface where the scale step fired»): the ONE arithmetic `common/venus/altVenusBonus.ts`, stamped by the server on
   * a Venus gain chip only on that board and only when the step reaches a bonus cell. The client reads it twice — the
   * claim (`branchOutcomeClaimPlan` → the outcome kind `venus-bonus`: the stage that will host the bonus is decided with
   * the claim) and the door named in advance («› ДАЛЕЕ: БОНУС ВЕНЕРЫ»). Absent everywhere else.
   */
  altVenusBonus?: {standard: number, wild: boolean, from: number, to: number};
  /** Current value of the affected pool, for a `current → resulting` preview.
   *  Omitted when there's no single pool to show (e.g. add to ANY card, draw). */
  current?: number;
  resulting?: number;
  /** CLIENT-STAMPED (`client/console/afterPrice.ts`), never sent: `current` is counted on from the price of this very press
   *  (or from a chip before it), so it is not what the rail reads now — the chip's checkable promise is its step. */
  chained?: true;
  /** The pool is ANOTHER SEAT's — an attack's target names its owner beside the chip, and the chip promises nothing about the
   *  viewer's own row of the same resource. Stamped by the client on the chip it makes of an option's target
   *  (`client/console/consoleOrChoice.ts`), and by the server where an option sends both sides (`StealResources.previewTake`). */
  ofTarget?: true;
  /** Unit suffix for global parameters (`'%'` / `'°C'`); omitted for plain counts. */
  unit?: string;
  /** Optional i18n note under the value (e.g. `'on this card'`, `'to a card'`). */
  note?: string;
  /**
   * The note's params, when the note is a sentence about THIS chip's number
   * (TR42: the Agenda chip's «${0} set(s) of 5 TR over ${1}» — why the walk is
   * this long). Consumers that match a note as vocabulary («on this card»,
   * «production») never see one: those notes carry no params.
   */
  noteParams?: ReadonlyArray<string>;
  /**
   * The CARD whose resource pool this chip moves, when it is exactly one card
   * — the effect forecast's explicit target marker. Stamped by the forecast
   * ENGINE from the builders' own vocabulary («on this card» → the reacting
   * source, «on the played card» → the card being played), never typed by a
   * hook: a card-resource pool is `icon + host`, so Decomposers' own microbe
   * pool and the played card's are two pools even under one icon. Absent for
   * a player's stock / production pool and for a target chosen later.
   */
  host?: string;
  /**
   * This chip OPENS A PHASE of the formula — an i18n word the composer draws
   * as a divider BEFORE it («THEN» — Turmoil Redux TR47 Ecological Experiment:
   * the planet goes up, THEN comes back down; «Net» — the closing line of what
   * the press leaves the player with). A chip without one continues the phase
   * before it. Never set on the first chip of a formula: a formula does not
   * begin with a divider.
   */
  phase?: string;
  /**
   * This chip RESTATES a step another chip of the same list already pays —
   * an ocean's own TR drawn beside the ocean (Water Hauling's «[океан] · [РТ]»):
   * the stage reads it, the effect forecast's GRANTS skip it (a scale step is
   * a TR step for the raiser by the engine's own rule, so counting the chip
   * too would pay the Greens twice). Never set on a chip that adds something.
   */
  implied?: boolean;
  /**
   * THIS CHIP'S UNIT IS REPLACED BY A LAW (Turmoil Redux RX35 Diverted Research: «each step of oxygen or temperature
   * and each greenery or ocean tile you would gain becomes 1 data»): the printed icon stays — the player must still
   * see what the card DOES — and the reader draws it STRUCK with the data it becomes beside it. The chip's `current`
   * / `resulting` are the printed reading; nothing of the planet moves, the engine pays no rating, no bonus step, no
   * party reward for it (`grantOfEffect` makes no grant of a diverted chip). Stamped by the ONE exit pass
   * (`server/models/divertedTerraforming.ts`) — never by a card.
   */
  diverted?: DivertedTerraformingMark;
  /**
   * THIS CHIP'S RATING IS VETOED BY A LAW (Turmoil Redux RX42 UNMI Veto: «the player(s) with the highest terraform
   * rating ignore any rating they would gain»): the printed rating stays — the player must see what the card
   * PROMISES — and the reader draws it STRUCK in the same register as a replaced unit, with the law in the hint and
   * NO tail (nothing stands in its place). The scale step / tile / bonus beside it happen as printed; only the
   * rating is refused, and the forecast's grants make no rating grant of a vetoed chip (no Greens' M€). Stamped by
   * the ONE exit pass (`server/models/vetoedRating.ts`), in the funnel's own order (the seat's rating projected chip
   * by chip against the others' highest) — never by a card.
   */
  vetoed?: VetoedRatingMark;
  /**
   * A WORLD GOVERNMENT MOVE (P67 World Government Advisor · ledger GK): the scale / the ocean moves, but as the World
   * Government — nobody is credited. No rating stands after it (`impliedRatingOf` adds none), no bonus step it crosses
   * is paid to the player (the −24 / −20 °C heat production, Venus 8 % / 16 %, the alternative board's bonus, a cell's
   * printed bonus and its ocean adjacency — the chip's `note` names the one that would have been), no party answers
   * it, no law replaces it, no «when YOU raise» card answers it; a card answering ANY raise (Aphrodite, Venusian
   * Census) does. A bonus step the government DOES take (the 0 °C ocean, the 8 % oxygen's temperature step) is a chip
   * of its own, `world` too. Built by the card beside its action — never by an exit pass.
   */
  world?: true;
  /**
   * For a VARIABLE amount computed from game state ("1 M€ per city on Mars"),
   * the live BASIS of that computation — so the player sees WHY the amount is
   * what it is (e.g. `[{count: 3, label: 'Cities on Mars'}]` → "+3 M€ · Cities
   * on Mars: 3"). Omitted for plain fixed amounts.
   *
   * It is a LIST because a countable may sum several entities at once
   * («1 M€ per city AND colony in play»), and each term carries its OWN count:
   * a single term labelled from the first key while counting the whole sum
   * reported a number the board does not contain.
   */
  basis?: ReadonlyArray<ActionEffectBasis>;
  /**
   * A draw chip's SEARCH RULE («+3 cards · without plant, microbe or animal
   * tags»): the same server descriptor the reveal carries
   * (`CardDrawRevealModel.search`), so the chip, the summary and the tray name
   * one rule. Only on a `cards` chip of a FILTERED draw; a plain draw has none.
   * The chip's form and numbers do not change — it only knows the rule.
   */
  search?: DrawSearchModel;
  /**
   * A draw that TURNS OVER more cards than it keeps («look at X, take 1, discard
   * the rest» — TR46 Research Startups' action): the chip's `amount` is what
   * lands in the hand (`keep`), `revealed` how many leave the deck, so the chip
   * reads «+1 · of 5 turned over» and the rest's way to the discard is named
   * before the press. Only on a `cards` chip; absent for a draw that keeps all.
   */
  look?: {revealed: number, keep: number};
};

/**
 * ONE counted entity behind a variable amount. `label` is an English i18n key;
 * `count` is that entity's live count (the per-unit rate — `each` / `per` — is
 * deliberately NOT applied: the basis explains WHAT was counted, the chip's own
 * amount is the result). `tag` names the counted TAG, rendered as its icon so
 * the label stays one key per SCOPE instead of one per tag.
 */
export type ActionEffectBasis = {
  count: number,
  label: string,
  tag?: Tag,
  /**
   * The counted TAGS of an OR of tags («1 M€ per planet tag» — Jovian, Earth,
   * Venus or Mars; P85), in the card's order: the client draws them as a ROW of
   * icons. Exclusive with `tag` (one counted tag rides `tag`).
   */
  tags?: ReadonlyArray<Tag>,
  /**
   * How many of a count of the player's OWN tags are WILD tags (a printed wild tag, the Scientists' «+1 wild tag»
   * under Turmoil Redux) — the share the player does not see among the tags the term names. Included in `count`;
   * absent when zero.
   */
  wild?: number,
  /**
   * How many of a count of the player's OWN tags are the PLAYED CARD's own printed tags (P81 Soil Studies — «per plant
   * tag, INCLUDING THIS ONE»): the card is still in the hand, so the table does not show the tag the number holds.
   * Included in `count` — the server's `Counter` adds it, the preview and the play read one number; absent when zero
   * and once the card is on the table (an action, a replay). The same word as a set side's `self` (P69).
   */
  self?: number,
  /**
   * THE COMPOSITION of the count, when the counted entity has kinds the player
   * checks against the board (TR45 — «Tiles on Mars: 14» = 4 cities + 5
   * greeneries + 4 oceans + 1 special tile): every share with its cells, in the
   * census's own order, `Σ parts[].count === count`. The SERVER's partition
   * (`common/boards/marsTileCensus.ts`) — the client sums nothing.
   */
  parts?: ReadonlyArray<ActionEffectBasisPart>,
  /**
   * What stands on the board and is NOT in the count, NAMED (a city off Mars,
   * a hazard, a neutral cube) — so a number that does not match the board the
   * player sees says why. Absent when nothing is excluded.
   */
  excluded?: ReadonlyArray<ActionEffectBasisPart>,
  /**
   * THE CELLS of a SINGLE-TERM count that lives on the board (T12 Red Tourism Wave, Hermetic Order of Mars — «per
   * empty area adjacent to your tiles»), in the board's order: the board peek lights them as ONE group. A composed
   * count carries its cells per share (`parts`) instead.
   */
  spaces?: ReadonlyArray<SpaceId>,
  /** The term's honest ZERO in words (an i18n key — «No empty areas next to your tiles»), read where the count is 0. */
  zero?: string,
  /**
   * A count of FULL SETS of tags (P69 Cloud Tourism — «1 M€ production per PAIR of Earth and Venus tags»): `count` is
   * the number of complete sets — the smallest side — and every side is one tag with its OWN count, the wild tags the
   * card DEALT to that side and the card's own printed tag on it. Neither an OR of tags (`tags` reads «per tag») nor a
   * sum of terms («2 + 2 → +2» is false arithmetic) can say it. The SERVER counts and deals everything (the card's one
   * counting function); the client reads the sides, it never takes a minimum. Exclusive with `tag` / `tags` / `parts`.
   */
  set?: ReadonlyArray<ActionEffectBasisSetSide>,
  /**
   * THE RESOLUTIONS a PARLIAMENT count reads (TRP0 Corridors of Power — «1 card per resolution you have at least 2
   * delegates on»): every slot of the voting area in its order, the player's OWN delegates on it against all of them,
   * and whether it COUNTS (`own ≥` the term's threshold). A slot that does not count is still listed — named, never
   * hidden — so the number adds up against the Parliament the player sees. `count` is the number of counted rows.
   * The SERVER's reading (`PoliticalOps.resolutionDelegates`); the client compares nothing.
   */
  resolutions?: ReadonlyArray<ActionEffectBasisResolution>,
};

/** One resolution of a Parliament count (`ActionEffectBasis.resolutions`). */
export type ActionEffectBasisResolution = {resolution: ResolutionId, party: ReduxParty, own: number, total: number, counted: boolean};

/**
 * One side of a SET count (`ActionEffectBasis.set`): the tag, its count with everything that counts for it, the WILD
 * tags dealt to it and the counting card's OWN tag on it (both included in `count`, absent when zero) — so a side the
 * player checks against the table («Venus 2» with no Venus card in play) says where its number came from.
 */
export type ActionEffectBasisSetSide = {tag: Tag, count: number, wild?: number, self?: number};

/** The kinds a counted share can be — its pictogram and its word are the client's, by this key. */
export type ActionEffectBasisPartKind = MarsTileKind | MarsTileExclusion;

/** One share of a counted number: what, how many, on which cells (for the board peek). */
export type ActionEffectBasisPart = {kind: ActionEffectBasisPartKind, count: number, spaces: ReadonlyArray<SpaceId>};

/**
 * Describes a REVEAL / DECK-CHECK action: it reveals the top card of a deck and
 * checks a CONDITION on it; on a match the player gets `reward`, otherwise nothing.
 * The outcome is random, so it can't be shown as a fixed `effect` chip — instead
 * the confirm modal renders a dedicated "reveal slot": before confirming it shows
 * WHAT will be checked + the reward on a match; after confirming the live result
 * (the revealed card + a success/fail marker) arrives via `PlayerViewModel.lastReveal`.
 * Declared by the card's co-located `actionPreview` hook. SearchForLife (microbe
 * tag → science resource) and AsteroidDeflectionSystem (space tag → asteroid)
 * check a TAG; Turmoil Redux TR13 Political Think Tank checks a PARTY REQUIREMENT
 * (`icon`) and KEEPS the revealed card on a match.
 */
export type ActionRevealDescriptor = {
  /** Which deck the top card is revealed from (only the project deck today). */
  deck: 'project';
  /**
   * The condition checked on the revealed card: a TAG check (`tag`) or a
   * non-tag check named by its printed glyph (`icon` — `'party-requirement'`),
   * with a label.
   */
  check: {tag?: Tag, icon?: RevealCheckIcon, label: string | Message};
  /** What the player gains on a match — reuses the chip type (e.g. science +1 here). */
  reward: ActionEffect;
  /**
   * On a match the revealed card goes INTO THE HAND (TR13) instead of the
   * discard pile. A display fact only — deliberately NOT a `cards` gain in the
   * branch's effects: that chip is what an outcome claim reads as «this action
   * draws», and a kept reveal is a verdict, not a drawn batch.
   */
  keepsCard?: true;
  /**
   * The COMPOSITION behind the odds, as open information: how many cards in
   * this game can satisfy the check at all (TR13: cards with a party
   * requirement anywhere in the game — deck, discard, hands, tableaus). Never
   * the count left in the hidden deck, never a probability.
   */
  pool?: {count: number};
  /**
   * The VP the SOURCE card scores NOW → after a successful match (`from` → `to`).
   * Drives a clarity note so the player never has to wonder why a match did or
   * didn't move their score: `to > from` → "you'll gain +N VP"; `to === from` →
   * an amber "you already have these VP — finding more won't add any". Search For
   * Life (binary 3 VP once it holds a science) is the case that needs the warning;
   * Asteroid Deflection (1 VP per asteroid) always gains. Omit for VP-less cards.
   */
  vp?: {from: number, to: number};
};

/**
 * A REVEAL WITH A SPLIT (P88 Venus Orbital Survey: «reveal the top 2 cards; take
 * any Venus cards into your hand for free; buy or discard any other card»): the
 * deck turns `count` cards over and EACH one is decided by the printed check —
 * a match goes to the hand free of charge, a miss is the ordinary purchase
 * (`player.cardCost` each, or the discard). Structure only, never prose: the
 * setup stage reads the check, the price and the open deck size; the outcome
 * claim reads `count` as the number of physical cards that leave the deck.
 *
 * Deliberately NOT a generalized {@link ActionRevealDescriptor}: that one is a
 * single-card deck CHECK whose verdict is a stage of its own and whose claim
 * (`deck-check`) is never routed into the draw stage, and some thirty readers
 * know it as exactly that. A split reveal is a draw the player then decides on.
 */
export type ActionRevealSplitDescriptor = {
  deck: 'project';
  /** How many cards leave the deck (the printed «top 2»). */
  count: number;
  /** The printed condition each card is checked against. */
  check: {tag: Tag, label: string};
  /** A card that meets it: into the hand, free. */
  match: {destination: 'hand', free: true};
  /** A card that does not: offered for `cardCost` M€ (the player can afford `affordable` of them now) or discarded. */
  miss: {kind: 'buy', cardCost: number, affordable: number};
  /** Open information: the cards the deck can still deal (draw pile + discard pile — what `canDraw` counts). */
  deckSize: number;
};

/**
 * A REVEAL DECIDED BY A VERDICT over the PRELUDE deck (P45 Board of Directors: «draw 1 prelude card: either discard
 * it, or pay 12 M€ and remove 1 director resource from here to play it»): ONE card leaves the prelude deck, and the
 * player decides AFTER seeing it — play it for `play`'s price, or discard it. The price is not paid at the action's
 * press (nothing is promised there but the draw); it is the verdict's. Structure only, never prose: the setup stage
 * reads the deck, the price and the open counts; the outcome claim reads it as an action that PLAYS a card (its whole
 * causal chain is the workspace's — the played prelude's own draw, placement and branch).
 *
 * Deliberately NOT a {@link ActionRevealDescriptor} (a deck CHECK with a printed condition and a fixed reward) nor a
 * {@link ActionRevealSplitDescriptor} (several project cards, each one's verdict a printed tag): here the verdict is
 * the PLAYER's and it plays a card.
 */
export type ActionRevealVerdictDescriptor = {
  deck: 'prelude';
  /** How many cards leave the deck (the printed «draw 1 prelude»). */
  count: number;
  /** Open information: the prelude draw pile now, and the discard pile (reshuffled in when the pile runs out). */
  deckSize: number;
  discardSize: number;
  /** The price of the «play it» outcome — the same shape the deck pick's marker carries (`DeckPickPromptMeta.price`). */
  play: DeckPickPlayPrice;
  /** The other outcome: the prelude goes to the prelude discard pile, nothing changes. */
  miss: {kind: 'discard'};
};

export type ActionPreviewBranch = {
  /**
   * THE ADDRESS of the branch slot's answer (the `{type:'or', index}` pick, or
   * the bare answer of a lone branch's `optionInput`) — see the step's `for`.
   */
  for?: PreselectAddress;
  /**
   * The RUNTIME index of this branch in the `OrOptions` the server builds when
   * the action runs (`Executor.execute` filters out unexecutable sub-behaviors
   * THEN maps, so this is the index into the FILTERED list — NOT the raw
   * `or.behaviors` index). `-1` means there is no branch pick (a single-action
   * card, or a disabled branch that is never submitted).
   */
  index: number;
  title: string | Message;
  available: boolean;
  /** Why this branch can't be used right now (when `available === false`) — an
   *  English i18n template; `unavailableReasonParams` fills its `${0}`… slots. */
  unavailableReason?: string | Message;
  /** Params for `unavailableReason`'s template (e.g. the M€ deficit). */
  unavailableReasonParams?: ReadonlyArray<string>;
  /**
   * The TAG this refusal is about, when it is about one — the surface fills the
   * reason's `${0}` slot with its own translated NAME («не хватает метки:
   * Здание») and may draw its icon. Structural on purpose: a tag NAME is a
   * translation, so a server-worded param would freeze the sentence to the
   * server's language.
   */
  unavailableReasonTag?: Tag;
  /**
   * Keys identifying which of the card's action render nodes belong to THIS
   * branch (matched by ordinal to the client's extracted action nodes), so the
   * overlay can draw a per-branch button graphic. Empty → the whole card render.
   */
  renderKeys: ReadonlyArray<string>;
  /** The branch's costs + gains as premium chips (icon + current→resulting). */
  effects: ReadonlyArray<ActionEffect>;
  /**
   * THE WILD-RESOURCE CHOICE's role of this branch (P43 · ledger EO — `wildChoiceRoles`): the printed «?» is ONE row
   * whose answer is either «a standard resource» or «a resource on any card». The console answers both branches in the
   * one shared inner step (`ConsoleWildChoiceStep`, exclusive) instead of two outcome tiles. Absent on any other shape.
   */
  wildChoice?: 'standard' | 'onCard';
  /**
   * When the branch's `OrOptions` option is a DIRECT input (a `SelectAmount` /
   * `SelectCard`, NOT a `SelectOption`), this is that input — the modal hosts it
   * and its response is NESTED into the branch pick (`{type:'or', index,
   * response:<this input's response>}`) instead of the default `{type:'option'}`.
   * Absent for the common `SelectOption` case (whose follow-ups, if any, arrive
   * as separate `steps`).
   */
  optionInput?: PlayerInputModel;
  /**
   * The VP a branch-level card target would move, per candidate. Same contract
   * and same producer as the step's `vpBox` — it lives here too because this
   * family (`optionInput`) puts the target on the BRANCH, so there is no step
   * to hang it on. The client reads whichever of the two is present.
   */
  vpBox?: Partial<Record<CardName, VictoryPointsDelta>>;
  /** Ordered INTERACTIVE choices that arrive as SEPARATE prompts AFTER the branch
   *  pick (a SelectOption's deferred follow-ups), collected in the confirm modal. */
  steps: ReadonlyArray<ActionPreviewStep>;
  /** Present when this action REVEALS a deck card to check a condition — the modal
   *  shows the premium reveal slot instead of (or alongside) a fixed result chip. */
  reveal?: ActionRevealDescriptor;
  /**
   * Present when this action turns SEVERAL cards over and each one meets its own
   * verdict (P88 Venus Orbital Survey) — see {@link ActionRevealSplitDescriptor}.
   * Never set beside `reveal`: that one is a single-card deck CHECK (a verdict
   * stage, a `deck-check` claim), this one is a DRAW the player then decides on.
   */
  revealSplit?: ActionRevealSplitDescriptor;
  /**
   * Present when this action draws a card and the player decides on it AFTER the reveal — play it for a price or
   * discard it (P45 Board of Directors) — see {@link ActionRevealVerdictDescriptor}. Never beside `reveal` /
   * `revealSplit`.
   */
  revealVerdict?: ActionRevealVerdictDescriptor;
  /**
   * The card-target steps in this branch are SLOTS of ONE SelectCard (e.g. Astra
   * Mechanica "return UP TO 2 events to hand"): the live play produces a SINGLE
   * SelectCard prompt (min..max), so on confirm the modal MERGES the slots' picked
   * cards into ONE `{type:'card', cards:[...]}` response — and requires only `min`
   * slots filled (the rest stay empty). Absent → each card step is its OWN response
   * (Cyberia Systems defers two separate SelectCards, both required).
   *
   * `emptyWarning` (only meaningful when `min === 0`, where the rules allow picking
   * NOTHING): the i18n text shown in a confirm popup when the player submits with no
   * slot filled — so an empty submit (valid but easy to do by accident) is a
   * conscious choice, not a misclick.
   *
   * `title`: the ONE prompt of the merged pick — for a surface that hosts the slots
   * as a SINGLE multi-select (console: one row, one "up to N" tableau pick) the
   * per-slot titles («Select FIRST event…») are a lie: the player answers all N in
   * one screen. Set it to the LIVE prompt the card's real `SelectCard` uses, so the
   * pre-collected pick and the live play read identically. Absent → a merged host
   * falls back to the first slot's title (a surface that draws one zone per slot —
   * the desktop modal — keeps using the per-slot titles either way).
   */
  mergeCardSteps?: {min: number, title?: string | Message, emptyWarning?: string | Message};
  /**
   * THIS BRANCH PAYS «ALL YOUR COLONY BONUSES» — the ledger behind the sums
   * (TR23 Habitat Science's action, Productive Outpost's play): a row per
   * colony tile the player has cubes on, IN THE ORDER THE ENGINE PAYS THEM,
   * each with its printed bonus, its cubes, what it will ask of the player
   * after the press and — when it cannot land — the refusal with its size
   * (`server/colonies/allColonyBonuses.ts`). `effects` answer «how much», the
   * ledger answers «from where»; the composer shows it before the press and
   * the scene pays from its rows after it. ONE carrier for an action and a
   * play — and what an outcome claim derives its kinds from (a row that asks
   * `draw` / `draw-discard` draws cards; a `card` row is a pick).
   */
  colonyBonuses?: AllColonyBonusesModel;
  /**
   * NO EFFECT (`ActionFutilityModel.ts`): this branch is legal and would change nothing right now (a maxed parameter's
   * step, a counted gain of zero, a resource past the card's points). The composer says why before the press; the
   * branch stays selectable.
   */
  futile?: ActionFutilityVerdict;
};

/**
 * One INTERACTIVE choice the player makes inside the confirm modal for a branch.
 * (Display-only costs/gains live in `ActionPreviewBranch.effects`, not here.)
 *  - `input`         — a real follow-up input (player/card/amount/resource/…),
 *                      carried as the existing `PlayerInputModel` so the client
 *                      hosts it with the matching `Modern*` component and
 *                      captures its response locally.
 *  - `boardPlacement`— an inherently-interactive board tile placement that CANNOT
 *                      be pre-chosen in the modal; the client submits everything
 *                      up to it, then the leftover `SelectSpace` hands off to
 *                      `PlacementBanner`. Shown as an honest note.
 *  - `note`          — a generic "what happens next" context line for a follow-up
 *                      the modal can't pre-collect and that isn't a standard tile
 *                      placement (a colony pick, a special board move, etc.). The
 *                      `noteKind` selects the premium copy; `text` overrides it.
 */
export type ActionPreviewStep =
  | {
    kind: 'input',
    input: PlayerInputModel,
    /**
     * For a card-/player-TARGET step that ADDS (or removes) a resource, the signed
     * delta applied to the chosen target — so the picker can show a `current →
     * resulting` impact per candidate (e.g. "+2 microbe" → "2 → 4" on each card).
     * Positive = add, negative = remove. Omitted when there's no single per-target
     * delta to preview (the candidate then shows just its current count).
     */
    amount?: number,
    /**
     * For an "add a CARD RESOURCE to a card" pick (microbe / animal / floater / …):
     * the resource icon key, so the picker prompt shows the resource ICON + count
     * (`[microbe] ×3`) — unambiguous about WHICH resource this picker adds, and
     * grammar-safe (no per-language plural agreement, unlike a text resource name).
     */
    cardResource?: string,
    /**
     * Indices of EARLIER card-target steps whose chosen card must be EXCLUDED from
     * this step's candidates (no-duplicate across linked picks — e.g. Cyberia
     * Systems copies TWO DIFFERENT building cards). The client filters this step's
     * candidate list by the cards captured in those steps.
     */
    dedupeFromSteps?: ReadonlyArray<number>,
    /**
     * WHAT MAY STILL BE CHOSEN HERE ONCE THE STEP AT `step` IS ANSWERED — per card chosen there, computed by the server's
     * own rule (Cyberia Systems: the first copied box takes the energy the second needs, or brings it). The step's `input`
     * lists every card that may be chosen after SOME first pick; a card the chosen first pick rules out is no candidate.
     * Without it the composer offered a pair the live play refuses, and the pick was asked again after the press.
     */
    candidatesAfter?: {step: number, byCard: Partial<Record<CardName, ReadonlyArray<CardName>>>},
    /**
     * This card-target step COPIES production into the player's production (the
     * RoboticWorkforce / Cyberia Systems mechanic). Maps each candidate card name
     * to the production it would copy — computed AUTHORITATIVELY server-side
     * (`copiedProductionUnits`, mirroring the live copy logic) so it's correct for
     * EVERY copyable card (bespoke `productionBox()`, counted production, …), not
     * just full-Units declarative ones. The modal folds the CHOSEN card's units
     * into the displayed RESULT so the player sees EXACTLY what is copied — updating
     * live as they pick / change cards. A candidate whose production can't be
     * previewed (a bespoke `produce()` that mutates) is simply absent from the map.
     */
    copyProductionBox?: Partial<Record<CardName, Units>>,
    /**
     * The VICTORY POINTS this step's resource delta would move, per candidate —
     * `before → after`, computed AUTHORITATIVELY server-side
     * (`resourceVictoryPoints`).
     *
     * Adding a resource to a card is often not only a resource change: on a
     * card that scores per resource it moves VP, and on a threshold card («3 ПО
     * при хотя бы 1 ресурсе») the VP IS the reason to choose that target. The
     * client cannot work that out — the rule lives in each card's
     * `victoryPoints` descriptor — so it arrives ready-made and the preview
     * states it beside the resource line.
     *
     * A candidate whose VP cannot be previewed honestly (a fixed VP, a
     * `'special'` bespoke card, or a descriptor with no resource term) is
     * simply absent from the map. A candidate whose points RESPOND but do not
     * move is present with `from === to` — see `VictoryPointsDelta`.
     */
    vpBox?: Partial<Record<CardName, VictoryPointsDelta>>,
    /**
     * A MULTI-select card pick (`input.max > 1`): instead of listing the chosen
     * cards (the pick can be large — e.g. Public Plans "reveal ANY NUMBER of cards
     * from your hand"), the modal hosts it via the КАРТЫ В РУКЕ overlay's
     * multi-select mode and shows a COUNT summary. `countLabel` is the i18n label
     * for that count ("Cards to reveal"); `revealGain` (optional) folds a
     * per-selected-card stock gain into the live RESULT (`+1 M€` per revealed card)
     * so the player sees the M€ change BEFORE submit. The whole `{type:'card',
     * cards:[...]}` set is captured as this step's single response. `drawPerCard`
     * is a SECOND payout in cards per picked card (Strategic Shift: «+1 M€ AND
     * draw a card» per card thrown) — the album's running summary and the
     * composer's answer read both.
     */
    multiSelect?: {countLabel: string | Message, revealGain?: {resource: string, amount: number}, drawPerCard?: number},
    /**
     * The candidates of this card pick are ACTIONS TO PERFORM AGAIN (already used
     * this generation) — NOT resource targets. ProjectInspection (play) and Viron
     * (corp action) are the only two cases. The modal renders the candidates as
     * premium ACTION cards (the action graphic, like the ДЕЙСТВИЯ overlay) instead
     * of `ActionTargetCard` resource tiles: `< 4` candidates inline
     * (`RepeatActionPicker`), `>= 4` via the Actions overlay's pick-mode. Picking
     * one opens the premium `CardActionConfirmContent` for that action; the chosen
     * `{type:'card', cards:[X]}` still rides this step's response (prepended to the
     * chosen action's own responses in one batch).
     */
    repeatAction?: boolean,
    /**
     * THE ADDRESS of this step's answer — who asks and what kind of question
     * (`common/inputs/preselectAddress.ts`). Stamped by the server's ONE exit
     * pass per preview family (`models/preselectAddresses.ts`); the composer
     * copies it onto the response it collects, and the batch replay lands that
     * response only on its own prompt. Absent → the positional path.
     */
    for?: PreselectAddress,
    /**
     * A QUESTION OF THE TABLE, not of the card (TR51 — `models/tableQuestions.ts`): a reaction the play wakes asks it
     * (Olympus Conference, Mars University, Pharmacy Union, …) and the composer collects its answer before the press.
     * `card` is the reacting card (the row's «Сработает · <карта>»), `fact` the forecast fact that names it.
     *
     * A DISCARD FROM THE HAND BEHIND A DRAW OF THE SAME PLAY is a question the player may answer NOW or AFTER THE DRAW
     * (the owner's decision 2026-10-15, «Конференция на Олимпе» × «Марсианский университет» —
     * `common/models/tableQuestionDeferral.ts`): the card drawn first may be the one worth giving up, so the composer
     * offers the question and lets it wait — an unanswered row posts nothing and is asked live once the draw landed.
     * `afterDraw` — the facts of EARLIER table questions whose ANSWER may draw a card before this one (Olympus' «remove
     * to draw», a first Mars University): the row waits for them, then may wait for the draw when the answer draws.
     * `drawnBefore` — the draws that land before this question WHATEVER the player answers (the card's own draw, an
     * exact reaction, a question that is itself asked after the press): who draws, and how many when known.
     */
    reaction?: {card: CardName, fact: string, afterDraw?: ReadonlyArray<string>, drawnBefore?: ReadonlyArray<{card: CardName, cards?: number}>},
    /**
     * THE DIAL'S RESOURCE (P49 Floating Trade Hub · ledger FA): this `resource` step is the prompt the branch's
     * `optionInput` amount dial RAISES, and its gain is the dial's X — «remove X here → X of one standard resource».
     * The model's own `amount` is only the dial's default; the composer reads the gain off the dial it answered, and
     * answers the step in the shared wild-resource step (a radio over the six lanes, «+X» on each). Structural —
     * never a title.
     */
    dialBound?: boolean,
  }
  /** A "spend N heat" payment hosted INLINE by the premium SpendHeatContent
   *  (Stormcraft: stock heat + floaters-as-heat). `input` is the heat-source
   *  AndOptions model (carrying its `spendHeatPrompt` marker). Used as a preStep. */
  | {kind: 'spendHeat', input: PlayerInputModel, for?: PreselectAddress}
  /**
   * THE VENUS BONUS, PRE-SELECTED (P89 · ledger EL — the owner, 2026-11-02): the alternative board's bonus a Venus
   * step of this branch earns (`ActionEffect.altVenusBonus`), collected in the composer BEFORE the commit. `input` is
   * the very prompt the server will ask (`GrantVenusAltTrackBonusDeferred.prompt` — the one builder), carrying its
   * `venusBonusPrompt` marker: `standard` = six lanes, the budget spread with LB/RB; `final` (30 %) = the wild as its
   * own step (a card or one more standard resource) beside the base spread. The answer rides the batch ADDRESSED
   * (`for` = role `venusBonus` + the card that raises the scale); a state that moved since the preview is refused and
   * the live prompt is asked as before — the hosted step is the fallback, never removed.
   *
   * `when` — the bonus is earned only by ONE option of an `or` step of this branch (Atmoscoop: «raise the temperature
   * 2 steps OR Venus 2 steps» — PL-1505): the step at `step` answered with option `option`. The composer shows (and
   * asks) the bonus only while that option is the answer; any other answer drops it from the batch.
   */
  | {kind: 'venusBonus', input: PlayerInputModel, for?: PreselectAddress, when?: {step: number, option: number}}
  /**
   * THIS BRANCH *IS* A COLONY TRADE — it does not do a trade of its own, it
   * enters the ONE trade the server already offers, paying with this card.
   *
   * It is deliberately NOT a `note`: the console reads this structurally to
   * turn the branch's commit into a NAVIGATION («Выбрать колонию») straight
   * into the colony workspace, with `card` naming the payment path to lock to
   * (matched against `OptionMetadata.card` in the trade prompt's fee picker).
   * A prose note could only be pattern-matched by its text, which is banned —
   * and it says nothing about WHICH payment path the branch corresponds to.
   *
   * Every card whose action is «trade for free» has a matching `IColonyTrader`
   * in `Colonies.tradeWithColony` by construction (that is what makes the two
   * entry points one action), so this step never promises a path that isn't
   * there.
   */
  | {kind: 'colonyTrade', card: CardName, party?: undefined}
  /**
   * …and the same door opened by a PARTY's action (Turmoil Redux «один фреймворк» — Unity's free trade): the trade's
   * payment path is the PARTY's (`OptionMetadata.party`), never a card's. One door, two kinds of source.
   */
  | {kind: 'colonyTrade', party: ReduxParty, card?: undefined}
  /**
   * A LAW WHOSE ACTION PLAYS A CARD (Turmoil Redux RX36 Live Experiments — «один фреймворк»): the card pick the bill's
   * settlement raises, PROMISED in the live prompt's own shape (`ResolutionPlayModel`). The composer answers it as a
   * SLOT — the hand album with the play composer one level deeper (`consolePlayPick`) — and the composed play rides
   * the action's ONE commit, after the bill's payment.
   */
  | {kind: 'lawPlay', resolution: ResolutionId, play: ResolutionPlayModel}
  /**
   * THIS BRANCH *IS* A MOVE ON THE HYDRONETWORK — it does not run a track of
   * its own, it enters the ONE Delta Project workspace and commits there.
   *
   * The sibling of `colonyTrade`, and structural for the same reason: the
   * console reads it to turn the branch's commit into a NAVIGATION into the
   * «Гидросеть» workspace (the destination, its requirements and its reward are
   * studied THERE, and B walks back out with nothing spent), and `offer` is the
   * SERVER's own verdict on the move — where the marker stands, where it would
   * land, what it costs. A prose note could only be pattern-matched by its text,
   * which is banned, and it would say nothing about the move itself.
   *
   * `offer.energyCost` is the price of THIS card's move (never the standard
   * action's per-step energy) and `offer.waivesTag` is false for a card that
   * grants no waiver — the client never re-derives either.
   */
  | {kind: 'deltaAdvance', offer: DeltaAdvanceOffer}
  /**
   * THIS PLAY PLACES A DELEGATE ON A RESOLUTION — and the resolution is picked
   * in the Parliament, never in the composer (Turmoil Redux TR03 Political
   * Donation: the vote's THIRD door, after the action and an effect's grant).
   *
   * The sibling of `colonyTrade` / `boardPlacement.staged`, structural for the
   * same reason: the console reads it to turn the composer's commit into a
   * NAVIGATION («Выбрать резолюцию») into the Parliament's vote mode, hosted
   * inside the workspace the card is played from — a STAGED VOTE: nothing is
   * sent until the resolution is confirmed there, and that confirm posts the
   * one batch with the party answer as its ADDRESSED tail
   * (`SelectPartyResponse.stagedFor`). A prose note could only be matched by
   * its text, which is banned, and it would carry none of the prompt.
   */
  | {kind: 'delegateGrant', staged: StagedVoteModel}
  /**
   * THIS PLAY MOVES A CHOSEN COLONY TILE'S TRACK — and the tile is picked in
   * the Colonies, never in the composer (Turmoil Redux TR07 Colony Sponsors:
   * «choose 1 colony track, move its marker to the highest position»).
   *
   * The fourth staged target, structural for the same reason as
   * `delegateGrant`: the console reads it to turn the composer's commit into a
   * NAVIGATION («Выбрать колонию») into the colony grid, hosted inside the
   * workspace the card is played from — a STAGED COLONY: nothing is sent until
   * the tile is confirmed on its stage, and that confirm posts the one batch
   * with the colony answer as its ADDRESSED tail
   * (`SelectColonyResponse.stagedFor`). Absent when no tile can move — the
   * branch then carries the named skip warning instead (no door is drawn).
   */
  | {kind: 'colonyPick', staged: StagedColonyModel}
  /**
   * THIS PLAY STRIPS A CHOSEN POPULAR SUPPORT AREA — and the area is picked
   * in the Parliament, never in the composer (Turmoil Redux TR12 Party
   * Sanctions: «discard all neutral delegates from ONE Popular Support Area
   * of your choice»).
   *
   * The staged door's sibling of `delegateGrant`, structural for the same
   * reason: the console reads it to turn the composer's commit into a
   * NAVIGATION («Выбрать партию») into the Parliament's SUPPORT-AREA mode,
   * hosted inside the workspace the card is played from — nothing is sent
   * until the area is confirmed there, and that confirm posts the one batch
   * with the party answer as its ADDRESSED tail
   * (`SelectPartyResponse.stagedFor`). Absent when every area is empty — the
   * branch then carries the named skip warning instead (no door is drawn).
   */
  | {kind: 'supportDiscard', staged: StagedSupportModel}
  /**
   * THIS PLAY TAKES ONE DELEGATE OFF THE TABLE — and the delegate is picked in the Parliament, never in the
   * composer (Turmoil Redux TR72 Banned Delegate:redux: «remove any delegate from a resolution or Popular
   * Support area»). The staged door's third Parliament sibling (after `delegateGrant` and `supportDiscard`):
   * the composer's commit becomes a NAVIGATION («Выбрать делегата») into the Parliament's DELEGATE mode,
   * nothing is sent until the figure is confirmed there, and that confirm posts the one batch with the party
   * answer — `{partyName, delegate}` — as its ADDRESSED tail (`SelectPartyResponse.stagedFor`). Absent when no
   * figure stands anywhere — and then the card is not playable at all (its only effect would hit nothing).
   */
  | {kind: 'delegateRemoval', staged: StagedDelegateModel}
  /**
   * THIS PLAY WALKS THE AGENDA MARKER (Turmoil Redux TR04 Minority
   * Representation) — a SHOW step, not a choice: the composer collects
   * nothing for it and the play's one POST carries the walk's record back.
   * Structural for the console's sake: it names the COMING stage of the crumb
   * («КАРЬЕРА») from the press on, keeps the flow owing a step until the
   * record arrives (`owed-step`), and prints «the marker walks N steps in the
   * Parliament» from the model — never from a note's text. `walk` is the same
   * reading the track chip in `effects` draws.
   */
  | {kind: 'agendaWalk', walk: AgendaWalkModel}
  /**
   * THIS PLAY RALLIES NEUTRAL DELEGATES (Turmoil Redux TR31 Nationalist
   * Movement) — a SHOW step like `agendaWalk`: the composer collects nothing,
   * the play's one POST carries the rally's record back, and the console
   * hosts the Parliament in the hand's own zone to play it — the cubes onto
   * the resolutions and into the areas, then the recount the M€ stands on.
   * `rally` is the PLAN read before the press (the same numbers the chips in
   * `effects` draw, and the very numbers the play applies — one function).
   */
  | {kind: 'neutralRally', rally: NeutralRallyModel}
  /**
   * THEN — A DELEGATE GRANT ASKED AFTER THE COMMIT (T03 Cultural Metropolis: «place a
   * city tile. Add 2 delegates to one resolution»; every declarative
   * `behavior.turmoil.sendDelegates` on a Turmoil Redux table). The play's ONE
   * reversible door is the other one (the city's staged cell — the last reversible
   * step), so the vote is NOT a staged door: it is the LIVE grant the commit's
   * answer raises (`PlaceDelegatesOnResolution`, `votePrompt.source === 'grant'`),
   * a STEP of the same flow. Structural for the console's sake: the composer
   * prints «then: N delegates to one resolution — chosen in the Parliament» from
   * the count, never from a note's text; the crumb names the coming stage
   * («ГОЛОСОВАНИЕ») from the press on, and the flow owes the step until the grant
   * is answered (`owed-step`). `count` is what the reserve covers today, `printed`
   * what the card prints. Absent when the grant would ask nothing — the branch
   * then carries the NAMED skip instead (`PlaceDelegatesOnResolution.previewSkip`).
   */
  /**
   * `separate`: a SERIES (`sendDelegates.manyParties` — P70 Colonial Envoys): the delegates are asked ONE BY ONE, each
   * its own grant of 1 that may go to a different resolution («then: 3 delegates one by one — you may add them to
   * different resolutions»); the prompts carry `votePrompt.series`. Absent on a grant of N to one resolution.
   */
  | {kind: 'delegateGrantFollowUp', count: number, printed: number, separate?: true}
  | {
    kind: 'boardPlacement',
    placementType: string,
    /**
     * STAGED PLAY: the board data the console needs to run this placement as
     * the LAST REVERSIBLE STEP of the play — the cell is picked BEFORE the play
     * batch is submitted, and the chosen space rides the batch as its tail
     * (`{type:'space', spaceId}`). Present only when the card play's FIRST Mars
     * placement prompt would target the ACTING player (a prompt handed to
     * someone else — Icy Impactors — or a colony-coupled play stays a
     * follow-up), and only on that FIRST placement (a multi-tile card commits
     * on its first cell; the rest are live prompts, by design decision D2).
     *
     * Absent → the placement is a post-submit follow-up (today's flow).
     *
     * The legal/illegal sets are computed by the SAME derivation the live
     * `SelectSpace` uses (`stagedMarsSelectSpace`, the read-only twin of
     * `createMarsSelectSpace`) with the card's own UNPAID cost folded in via
     * `CanAffordOptions` — so what the player sees while still able to cancel
     * is byte-equal to what the committed prompt would offer after paying.
     * Guarded by tests/boards/stagedPlacementParity.spec.ts.
     */
    staged?: StagedPlacementModel,
    /**
     * The tile that will actually be placed — the IDENTITY the preview line
     * names («разместите особый тайл «Солнечная электростанция»»). It is the
     * TILE's own type, NOT the played card: a card and its tile are frequently
     * different things (Flooding places an OCEAN, Lava Tube Settlement places a
     * plain CITY), and `placementType` alone can't tell them apart — it is a
     * `PlacementType` terrain filter (`'land'`, `'volcanic'`, …) shared by
     * unrelated tiles. The client resolves the NAME from `tileTypeToString` and
     * "is it special" from `isSpecialTile`, both keyed by this field.
     * Absent for a colony build (off-Mars, no tile) and for the handful of
     * bespoke board steps that place no tile at all (Land Claim reserves a
     * space, Mars Nomads moves a marker).
     */
    tileType?: TileType,
    /** How many IDENTICAL tiles this one step places (Lake Marineris: 2 oceans).
     *  Absent or 1 → singular copy. Different tiles are separate steps. */
    count?: number,
    /** A SHORT extra placement restriction the board itself can't convey up
     *  front ("next to a city", "on a steel or titanium bonus area") — rendered
     *  as a muted tail after the tile name, never as a second line. */
    constraint?: string | Message,
  }
  /** A `warning` note flags an effect that WILL BE SKIPPED for lack of a valid
   *  target (e.g. "add an animal" with no animal card) — shown as an orange block
   *  so the player is never surprised by a silently-lost effect. */
  | {kind: 'note', noteKind: 'colony' | 'board' | 'generic' | 'warning', text?: string | Message,
    /** For a `warning` about a card-resource that can't be placed (no eligible
     *  card): the NORMALIZED resource icon key (lowercase-hyphenated, via
     *  `cardResourceIcon` — the SAME form as `ActionPreviewStep.cardResource`, NOT
     *  the raw `CardResource` value) so `iconClassFor` resolves the sprite and the
     *  modal names WHICH resource is lost via its icon, not an ambiguous "this
     *  resource". */
    resource?: string,
    /**
     * For a `warning`: WHICH of the card's effects is the one being skipped.
     * `text` alone only says THAT something is skipped — on a card with several
     * effects (raise temperature AND remove plants AND add a resource) a bare
     * "no valid target" leaves the player guessing which one is lost, and the
     * skipped attack has NO chip in `effects` (an attack on someone else isn't a
     * change to the player's own pools), so the warning is its ONLY mention.
     *   - `label`  — a short English i18n key NAMING the effect ("Remove plants
     *                from another player"), shown as the warning's heading.
     *   - `effect` — the chip the effect WOULD have applied (icon + amount),
     *                rendered MUTED/struck through so the magnitude is explicit
     *                ("−4 plants") without ever reading as something that happened.
     * Set by every producer of a `warning`; a legacy/hand-built warning without it
     * degrades to the bare reason line.
     */
    skipped?: {label: string | Message, effect?: ActionEffect}}
  | TabbedTargetsStep
  | TableImpactStep;

/**
 * WHAT A PLAY DOES TO THE OTHER SEATS — when it hits them WITHOUT a choice (P59 Recession: «EACH OPPONENT loses 5 M€
 * and 1 M€ production»). Read-only: nothing is asked and nothing is answered (no `for`, no response), but no target is
 * hidden either (invariant 3) — every seat the play hits stands as one row with the server's own `current → resulting`
 * (`computeTargetImpact` — a MarsBot's track row VERBATIM, never a client branch on the bot), and a part of the attack
 * a seat is spared is NAMED on its row (Private Security keeps the production, a bot track that cannot regress) — the
 * same words the live record writes (`recordSkippedEffect`).
 */
export type TableImpactStep = {
  kind: 'tableImpact';
  /** The zone's head («Соперники»). */
  title: string | Message;
  rows: ReadonlyArray<TableImpactRow>;
};

export type TableImpactRow = {
  /** The seat's colour (the row's dot) — its name is the client's (`players`), never sent twice. */
  color: Color;
  /** The server's rows for this seat: the stock and the production (a bot: its track), in the printed order. */
  impact: import('./TargetImpactModel').TargetImpact;
  /** The part of the attack this seat is spared — named with its reason (an English i18n key), never dropped. */
  skipped?: {scope: 'production' | 'stock', icon: string, amount: number, reason: string};
};

/**
 * The staged twin of a `SelectSpaceModel` — everything the console board
 * binder needs to run a placement pick BEFORE the play is submitted. Field
 * semantics mirror `SelectSpaceModel` one-for-one (same renderer consumes
 * both); the differences are:
 *   - there is no `promptId` (no server prompt exists yet — the answer rides
 *     the play batch, whose head answers the standing action-menu prompt);
 *   - `fixed` marks a Noctis-style RESERVED on-grid cell: the board shows the
 *     one cell for inspection + confirm, but the batch carries NO space tail
 *     (the server places it itself, without a SelectSpace).
 */
export type StagedPlacementModel = {
  /** The prompt title the LIVE SelectSpace would carry — the client's synthetic
   *  prompt echoes it so the dossier/task summary read identically. */
  title: string | Message;
  /** Legal target cells, same id vocabulary as `SelectSpaceModel.spaces`. */
  spaces: ReadonlyArray<import('../Types').SpaceId>;
  /** Per-cell reasons for every cell NOT in `spaces` (see SelectSpaceModel). */
  illegalSpaces?: ReadonlyArray<import('../inputs/PlacementIllegalReason').PlacementIllegalSpace>;
  /** Cells whose current tile is removed before placing (KaguyaTech). */
  hiddenTiles?: ReadonlyArray<import('../Types').SpaceId>;
  /** The placement kind — drives the kind-accurate board-cell-preview fetch. */
  placementType?: import('../boards/BoardInformationFacts').BoardPlacementKind;
  /** The tile actually placed (identity for the cell preview / dossier). */
  tileType?: TileType;
  /** The card driving the placement (dossier source + card-aware cell preview). */
  sourceCard: CardName;
  /**
   * What picking the cell DOES — see `PlacementEffect`. Absent = `'tile'`.
   * Mirrors the live prompt's own declaration: Mars Nomads MOVES its camp
   * (`'bonus-only'`), St. Joseph lands a MARKER on an existing city. The
   * client's synthetic prompt and the board arming read it, so the staged pick
   * can never promise the tile-driven effects the commit will not produce.
   */
  placementEffect?: import('./PlayerInputModel').PlacementEffect;
  /** See `SelectSpaceModel.fixed` note above: confirm-only, no space answer. */
  fixed?: boolean;
  /** Mirror of `SelectSpaceModel.followUpPlacements`: the placements the SAME
   *  play will still ask for AFTER this staged cell commits (D2 — a
   *  multi-tile card's first cell is the commit boundary, the rest are live
   *  prompts). The dossier announces them during the staged pick. */
  followUpPlacements?: ReadonlyArray<{tileType?: TileType}>;
  /**
   * Mirror of `SelectSpaceModel.tileMove` (Turmoil Redux TR14 Re-settlement):
   * the staged pick is a MOVE — which of the player's cities may travel and
   * where each may go. `spaces` is the union of their destinations and
   * `placementEffect` is `'move'`; the staged tail then names BOTH cells
   * (`{spaceId, movedFrom, stagedFor}`). Built by the SAME offer the live step
   * raises, with the unpaid card's price folded in.
   */
  tileMove?: import('../boards/TileMove').TileMovePromptModel;
  /**
   * Mirror of `SelectSpaceModel.printedBonusMultiplier` (P74 Frontier Town: 3): the cell's printed bonus pays this
   * many times on the commit. The client's synthetic prompt carries it, so the staged dossier asks the preview with
   * the same `bonus` parameter as the live prompt and the board marks every candidate «×N». Absent → 1.
   */
  printedBonusMultiplier?: number;
  /** Mirror of `SelectSpaceModel.printedBonusTimes` — the board's «×N» on every candidate of the staged pick. */
  printedBonusTimes?: number;
  /**
   * THE CELL IS THE ANSWER OF THE BRANCH PICK (P67 · GK): the live prompt nests the `SelectSpace` INSIDE its `OrOptions`
   * (the World Government's «Add an ocean»), so the confirm folds `{type: 'space'}` into the batch's last `or` answer —
   * `{type: 'or', index, response: {type: 'space', spaceId}}` — instead of appending it as the tail.
   */
  nestedInBranch?: true;
  /**
   * THE WORLD GOVERNMENT PLACES IT (P67 · GK): the cell pays nobody — no printed bonus, no ocean adjacency, no rating,
   * no tile trigger of the placer's own. The dossier asks the cell preview in that mode (`?government=1`), never the
   * phase the press is made in.
   */
  government?: true;
};

/**
 * The staged twin of a delegate GRANT — everything the console's vote mode
 * needs to run the resolution pick BEFORE the play is submitted. `prompt` is,
 * field for field, the `SelectParty` the commit WILL raise
 * (`PlaceDelegatesOnResolution.previewSelectParty()` — the same title, parties,
 * `votePrompt` with its count and its per-party support projection, the same
 * `choiceContext`), so the staged door and the live one are one prompt read
 * twice; there is no `promptId` (no server prompt exists yet — the answer
 * rides the play batch). `sourceCard` is the tail's ADDRESS.
 *
 * ⚠ The vote's per-slot projections (`ParliamentModel.viewer.vote.projections`)
 * are computed for ONE delegate while no live grant stands — a card granting
 * more than one must first thread its count into that projection.
 */
export type StagedVoteModel = {
  prompt: SelectPartyModel;
  sourceCard: CardName;
};

/**
 * The staged twin of a card's POPULAR SUPPORT AREA pick — everything the
 * console's Parliament needs to run the pick BEFORE the play is submitted.
 * `prompt` is, field for field, the `SelectParty` the commit WILL raise
 * (`DiscardPopularSupport.previewSelectParty()` — the same title, candidates,
 * the `supportPrompt` projection of all six areas and `choiceContext`), so the
 * staged door and the live one are one prompt read twice. `sourceCard` is the
 * tail's ADDRESS.
 */
export type StagedSupportModel = {
  prompt: SelectPartyModel;
  sourceCard: CardName;
};

/**
 * The staged twin of a card's DELEGATE pick (TR72) — `prompt` is, field for field, the `SelectPartyDelegate`
 * the commit WILL raise (`RemoveDelegate.previewSelectParty()` — the same title, the `delegatePrompt`
 * projection of every figure and `choiceContext`), so the staged door and the live one are one prompt read
 * twice. `sourceCard` is the tail's ADDRESS.
 */
export type StagedDelegateModel = {
  prompt: SelectPartyModel;
  sourceCard: CardName;
};

/**
 * The staged twin of a card's COLONY PICK — everything the console's colony
 * grid and the tile's stage need to run the pick BEFORE the play is submitted.
 * `prompt` is, field for field, the `SelectColony` the commit WILL raise
 * (`MaximizeColonyTrack.previewSelectColony()` — the same title, candidates,
 * disabled tiles with their reasons, the `trackMoves` projection and
 * `choiceContext`), so the staged door and the live one are one prompt read
 * twice; there is no `promptId` (no server prompt exists yet — the answer
 * rides the play batch). `sourceCard` is the tail's ADDRESS.
 */
export type StagedColonyModel = {
  prompt: SelectColonyModel;
  sourceCard: CardName;
};

/**
 * A CARD'S WALK OF THE AGENDA TRACK, read by the SERVER before the press
 * (Turmoil Redux TR04): where the marker stands, where it will land, how many
 * of the printed steps the track still has room for (the end of the track
 * cuts the walk honestly, and the cut is named by `walked < printed`), every
 * step with what it pays, and the influence the walk changes. Computed from
 * the printed track and the position — the client computes none of it.
 */
export type AgendaWalkModel = {
  from: number;
  to: number;
  /** The steps the card prints. */
  printed: number;
  /** The steps the marker will actually take — fewer than `printed` only at the end of the track. */
  walked: number;
  /** Every step in order: the step reached, what it is, and the influence level an influence step sets. */
  steps: ReadonlyArray<{to: number, kind: 'influence' | 'tr' | 'card', level?: number}>;
  /** The player's WHOLE influence now → after the walk. */
  influence: {current: number, resulting: number};
  /**
   * WHY `printed` is this many, when the card does not print the number but
   * COUNTS it (Turmoil Redux TR42 Green Allegiance — «1 step for every set of
   * 5 TR you have over 20»): the threshold count's own breakdown, the same
   * model the Parliament explains Generous Funding's sets with («TR 33 ·
   * threshold 20 · 2 complete sets · 2 to the next»), `sets === printed`.
   * Read by the server ONCE, before the walk (the walk's own TR steps add no
   * set); a zero is an answer here, never an absence. Absent for a printed N.
   */
  basis?: ResolutionCountMetricModel;
};

/**
 * THE RALLY READ BEFORE THE PRESS (Turmoil Redux TR31): for every named
 * party, in the PRINTED order — its resolution up for a vote with the votes
 * before → after the neutral cube and the political consequence (becomes /
 * stays / still not the winning one, a tie going to the slot closer to
 * ENACTED), or the NAMED ZERO of a party with no resolution in the area, or
 * the NAMED CUT of an empty supply; then every area with the room's own
 * reading; then the neutral delegates in use before → after, which IS the
 * M€. Computed by the server's one plan (`RallyNeutralDelegates.rallyPlan`);
 * the client computes none of it.
 */
export type NeutralRallyVoteModel = {
  party: ReduxParty;
  instance: ResolutionInstanceId;
  resolution: ResolutionId;
  /** The cube lands (false: the common supply was empty by the time this vote came — `limit: 'supply'`). */
  placed: boolean;
  limit?: 'supply';
  votesBefore: number;
  votesAfter: number;
  winningBefore: boolean;
  winningAfter: boolean;
  /** `winningAfter` by standing closer to ENACTED (the votes equal another card's). */
  tieNote?: 'slot-priority';
};

export type NeutralRallyModel = {
  parties: ReadonlyArray<ReduxParty>;
  votes: ReadonlyArray<NeutralRallyVoteModel>;
  /** The named parties with no resolution up for a vote — a named zero. */
  missing: ReadonlyArray<ReduxParty>;
  support: ReadonlyArray<{party: ReduxParty, current: number, gained: number, resulting: number, printed: number, limit?: 'area' | 'supply'}>;
  /** The common supply before → after. */
  supply: {before: number, after: number};
  /** Neutral delegates IN USE (not in the reserve) before → after. */
  inUse: {before: number, after: number};
  /** The card pays a recount of the neutral delegates in use (TR31); a Prelude campaign (TRP2…) does not. */
  recount: boolean;
  /** `inUse.after` — the M€ gained; 0 without a recount. */
  megacredits: number;
};

/** One player target in the "remove plants" tab of a `TabbedTargetsStep`. */
export type TabbedPlantTarget = {
  color: Color;
  name: string;
  /** The player's plants now → after the removal (the impact preview). */
  current: number;
  resulting: number;
  /** The OrOptions index of this player's plant-removal option — the submit is
   *  `{type:'or', index, response:{type:'option'}}`. Ignored when `disabled`. */
  optionIndex: number;
  /** A non-selectable target shown greyed for INFORMATION only (e.g. a player whose
   *  plants are protected) — rendered with `reason`, never submitted. So a protected
   *  opponent is SHOWN in the picker rather than silently missing from the list. */
  disabled?: boolean;
  reason?: string | Message;
};

/**
 * A "remove X OR Y from any player" choice presented as TABS (Virus: up to 2
 * animals OR 5 plants). Each tab shows its VALID targets — animal-holding cards
 * (grouped by owner) for the animal tab, player targets for the plant tab — with a
 * `current → resulting` impact so the player sees EXACTLY what is removed before
 * the single submit. The chosen target maps to ONE top-level OrOptions response
 * (the indices are computed server-side from the live OrOptions the card builds, so
 * the pre-collected pick replays byte-for-byte). A tab is absent when it has no
 * valid target.
 */
export type TabbedTargetsStep = {
  kind: 'tabbedTargets';
  /** THE ADDRESS of the tab's answer (a top-level `or` response) — see the input step's `for`. */
  for?: PreselectAddress;
  /**
   * The "remove animals" tab. Two kinds of target coexist:
   *  - CARD targets (`input`): the animal-holding cards, a `SelectCard` nested at
   *    `branchIndex` — the chosen card nests into `{type:'or', index: branchIndex,
   *    response:{type:'card', cards:[name]}}`.
   *  - PLAYER targets (`targets`): today only MarsBot, whose animals live in its
   *    Miranda shipping-board storage + M€-supply proxy (Automa rulebook) — a
   *    player-row like the plant tab, its `optionIndex` submitting a bare
   *    `{type:'or', index, response:{type:'option'}}`.
   * Either may be absent (a lone-bot game has only `targets`; a normal multiplayer
   * game only `input`).
   */
  animal?: {label: string | Message, icon: string, amount: number, branchIndex?: number, input?: SelectCardModel, targets?: ReadonlyArray<TabbedPlantTarget>};
  /** Remove from a PLAYER (plants) — player targets, each its own OrOptions option. */
  plant?: {label: string | Message, icon: string, amount: number, targets: ReadonlyArray<TabbedPlantTarget>};
  /**
   * The removal is OPTIONAL — the live `OrOptions` carries a skip-marked refusal at `optionIndex` (`{type:'or',
   * index, response:{type:'option'}}`). The console answers it with a BUTTON (RT + the plate in the question line),
   * never a target row.
   */
  decline?: {optionIndex: number, label: string | Message};
};
