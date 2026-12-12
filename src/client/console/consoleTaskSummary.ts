/*
 * CONSOLE TASK SUMMARY — the ONE place that turns a pending server prompt
 * into HUMAN copy for console native.
 *
 * WHY: the console had THREE parallel labellings of the same pending state —
 * the deferred amber chip, the command bar's context, and the task host's
 * kicker — and all three hardcoded the SAME context-less «Ожидает решения».
 * The player was told THAT a decision is pending, never WHAT it is. That
 * contradicts the fork's maximum-informativeness rule (CLAUDE.md: never make
 * the player guess), and it was pure waste: `taskFor` already classifies the
 * prompt into a CLOSED union, and the server already ships rich structural
 * markers (`choiceContext.source/mode/trigger`, `startGamePrompt.kind`,
 * `venusBonusPrompt`, `spendHeatPrompt`, `placementContext.source`,
 * `awardFundingPrompt`) that NOBODY read for copy.
 *
 * THE CONTRACT — every summary answers three questions, always:
 *   kickerKey — WHAT KIND of decision this is (the classification chip)
 *   ask       — the CONCRETE request ("Сбросьте 1 карту")
 *   sourceCard— WHO asks (the card that caused it), when the server says so
 *
 * PURITY: this module is PURE — no Vue, no DOM, no i18n. It emits English
 * i18n KEYS (`kickerKey`/`returnKey`) and passes the server's own
 * `string | Message` title through untouched as `ask`; the VIEW translates
 * (`translateText` for a key, `translateMessage` for a Message). This mirrors
 * `notificationModel` / `victoryPointsModel` / `effectSummary` and is exactly
 * what lets the coverage guard run under the server test runner.
 *
 * ASK PRECEDENCE — the server's own title WINS. It is the most specific,
 * already-localized sentence in the system ("Select a card to discard"). A
 * per-kind key is used ONLY where the server title is generic boilerplate or
 * absent — the same carve-out `ConsoleTaskHost.titleText` already made for
 * the card browser, now centralized so the chip / bar / host cannot diverge.
 *
 * EXHAUSTIVENESS: the switch is exhaustive over `ConsoleTask` with a `never`
 * guard, so adding a `TaskKind` FAILS THE COMPILE until it gets copy — the
 * same completeness anchor the router itself uses. The sibling spec
 * (tests/client/components/console/consoleTaskSummary.spec.ts) re-walks the
 * router's own fixture table and asserts no summary falls back to the generic
 * kicker.
 */

import {CardName} from '@/common/cards/CardName';
import {Message} from '@/common/logs/Message';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {Phase} from '@/common/Phase';
import {PlacementEffect, PlayerInputModel, SelectAmountModel} from '@/common/models/PlayerInputModel';
import {TileType} from '@/common/TileType';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ConsoleTask} from '@/client/console/consoleTaskRouter';
import {nestedDiscardBranch} from '@/client/console/cardDiscard/discardIntent';
import {promptSourceCard, promptSourceResolution} from '@/client/console/promptSource';
import {promiseOf, TaskPromise} from '@/client/console/supervisor/screenPromise';

export interface ConsoleTaskSummary {
  /** The decision TYPE — a short English i18n KEY, rendered as the chip. */
  kickerKey: string;
  /**
   * The CONCRETE ask. Either the server's own prompt title (a raw
   * `string | Message` — the view translates it) or an English i18n key when
   * the server title is generic boilerplate. Never empty.
   */
  ask: string | Message;
  /** The card that CAUSED this decision (choiceContext / placementContext). */
  sourceCard?: CardName;
  /**
   * The ENACTED RESOLUTION that asked (Turmoil Redux — its catalog id), when
   * one did: the mandatory plate names it as the prompt's source.
   */
  sourceResolution?: string;
  /** The context-aware B verb ("Вернуться к драфту") — an English i18n key. */
  returnKey: string;
  /**
   * The A verb on the mandatory ANNOUNCEMENT, when «Открыть» undersells what
   * the press does (a colony-bonus delivery: «Забрать карту» — the press is
   * the answer AND the journey). An English i18n key; absent → «Открыть».
   */
  openKey?: string;
  /**
   * WHAT `openKey` PROMISES (`supervisor/screenPromise.ts` — «a screen's promise is the server's question»): the input
   * shape the press commits to, when the verb names an ACT tied to the question («Place a greenery» → a cell; «Exchange
   * plants for data» → an option). Made by the branch that names the verb, from the same structural signal — never from
   * the title. Absent for a neutral verb («Open the Parliament» opens a surface; the surface's own contract follows).
   * `promise.verb` is always this summary's `openKey`.
   */
  promise?: TaskPromise;
}

/** The ONE kicker every discard decision carries, whichever surface hosts it. */
export const DISCARD_KICKER = 'Discarding a card';

/** The honest last resort — ONLY for a prompt the console cannot classify. */
export const GENERIC_KICKER = 'Awaiting decision';

/**
 * A prompt title the server sends as boilerplate: it names no concrete ask, so
 * the per-kind copy is strictly more informative. Matched on the ENGLISH text
 * (titles are `string | Message`; i18n rewrites `Message.message` in place, so
 * we compare the raw value only when it is still a plain string).
 */
const GENERIC_TITLES: ReadonlySet<string> = new Set([
  '', 'Select an option', 'Choose an option', 'Select', 'Confirm', 'Select amount',
  'Select player', 'Select resource', 'Select colony', 'Select space',
  // The «add a resource to a card» family: the title IS the effect, which the
  // action rule and the gain chip above it have already said.
  // (`AddResourcesToCard`'s single-candidate titles — the multi-candidate one
  // is a `Message` and therefore always specific.)
  'Add resource to this card', 'Add resources to this card',
  'Select card to add resource', 'Add resource to card',
]);

/**
 * Is this prompt title BOILERPLATE — a sentence that names no constraint the
 * surface has not already stated?
 *
 * Exported because a second surface needs the same verdict: the played-target
 * step prints the server's ask under its own «ВЫБЕРИТЕ РАЗЫГРАННУЮ КАРТУ», and
 * for the «add a resource to a card» family that ask is the effect the composer
 * has already printed twice (the rule, then the gain chip). A title that names
 * a real selection CONSTRAINT («…с меткой Юпитера») is not in this set and
 * keeps its line.
 *
 * The raw-string comparison is the same one `titleOf` makes and is safe for the
 * same reason: i18n rewrites `Message.message` in place, never a plain `string`.
 */
export function isBoilerplateTitle(title: string | Message | undefined): boolean {
  return typeof title === 'string' && GENERIC_TITLES.has(title.trim());
}

function titleOf(wf: PlayerInputModel | undefined): string | Message | undefined {
  const t = wf?.title;
  if (t === undefined) {
    return undefined;
  }
  if (typeof t === 'string') {
    return GENERIC_TITLES.has(t.trim()) ? undefined : t;
  }
  // A Message carries data tokens (card / player names) — always specific.
  return t;
}

/** The server's title when it says something; else the per-kind key. */
function ask(wf: PlayerInputModel | undefined, fallbackKey: string): string | Message {
  return titleOf(wf) ?? fallbackKey;
}

/**
 * The card that asks — read through the SHARED normalizer, so the chip / bar /
 * kicker and the source DOCK can never disagree about who asked. They used to:
 * each read the one marker it knew about, and `discardPrompt.source` was
 * visible to the hand screen's header but not here, so a deferred Mars
 * University discard sat on the board home as an anonymous «Сброс карты».
 */
function sourceCardOf(wf: PlayerInputModel | undefined): CardName | undefined {
  return promptSourceCard(wf);
}

/**
 * A CONTEXTUAL choice's kicker: the semantic `mode` outranks the source (an
 * attack must read as an attack even when a corporation asks), then the
 * source kind names the asker. Never the bare "Choice" — the marker exists
 * precisely so this reads specifically.
 */
function contextualKicker(wf: PlayerInputModel | undefined): string {
  const ctx = wf?.choiceContext;
  switch (ctx?.mode) {
  case 'attack': return 'Attack';
  case 'reward': return 'Bonus';
  default: break;
  }
  switch (ctx?.source.kind) {
  case 'corporation': return 'Corporation effect';
  case 'standardProject': return 'Standard project';
  case 'colony': return 'Colony';
  case 'card': return 'Card effect';
  default: return 'Choice';
  }
}

/**
 * A `composite` (`and`) is the router's honest carve-out — but the server
 * still MARKS the two real in-scope shapes, so they must never read generic.
 */
function compositeKicker(wf: PlayerInputModel | undefined): string {
  if (wf?.venusBonusPrompt !== undefined) {
    return 'Venus bonus';
  }
  if (wf?.spendHeatPrompt !== undefined) {
    return 'Spend heat';
  }
  return 'Choice';
}

/**
 * A cell pick is not always a TILE pick. The server says what this one puts
 * down (`SelectSpaceModel.placementEffect`): a claim / a camp move places a
 * MARKER and no tile, so labelling it «размещение тайла» over a prompt that
 * literally reads «выберите место для выкладывания своего маркера» names the
 * wrong object. One key covers both non-tile effects — what moves is a marker
 * either way; only `'tile'` places a tile. A REMOVAL (`'remove'` — Water
 * Export's «the First Player removes 1 ocean tile») is the third object: the
 * pick names a tile that LEAVES, and the kicker says so.
 */
export function placementKicker(wf: PlayerInputModel | undefined): string {
  const effect = (wf as {placementEffect?: PlacementEffect, tileType?: TileType} | undefined)?.placementEffect;
  if (effect === 'remove') {
    // The tile the pick names leaves — an OCEAN says so by its own word (TR47's «СНЯТИЕ ОКЕАНА»); any other, the tile's.
    return (wf as {tileType?: TileType} | undefined)?.tileType === TileType.OCEAN ? 'Ocean removal' : 'Tile removal';
  }
  // A MOVE (`'move'` — Turmoil Redux TR14): a tile the player owns travels to another cell.
  if (effect === 'move') {
    return 'Tile relocation';
  }
  return effect === undefined || effect === 'tile' ? 'Tile placement' : 'Marker placement';
}

function startSequenceKicker(prompt: string): string {
  switch (prompt) {
  case 'corporationPlay': return 'Corporation';
  case 'corporationPay': return 'Payment';
  case 'corporationSelection': return 'Corporation';
  case 'corporationMerge': return 'Merger stage';
  case 'campaignBonus': return 'Campaign bonus';
  case 'campaignLegacy': return 'Project legacy';
  case 'tenderCompensation': return 'Tender compensation';
  case 'preludeSelection': return 'Prelude';
  default: return 'Start of the game';
  }
}

/**
 * A CLIENT-BUILT prompt (the standard-project alt-resource payment): the task
 * host renders it via `promptOverride`, and `view.waitingFor` still holds the
 * ACTION MENU — reading the view there would label the payment "Take your next
 * action". The caller passes the real prompt (and its source card) instead.
 */
export interface ConsoleTaskSummaryOverride {
  prompt?: PlayerInputModel;
  sourceCard?: CardName;
}

/**
 * Turn a classified task + the live view into the console's copy for it.
 * Exhaustive over the closed union — a new `TaskKind` breaks the build here.
 *
 * AN ENACTED RESOLUTION'S ASK (Turmoil Redux) keeps its kind's own copy and
 * gains the resolution as its SOURCE: the mandatory plate announces it
 * («ЭФФЕКТ РЕЗОЛЮЦИИ · Добавьте 2 животных… · Резолюция: Конкурс
 * водоносных пластов»). The kicker names the EVENT, except for a placement,
 * whose own kicker («Размещение тайла») already says what the press starts —
 * and the A-verb names what opening it does.
 */
export function consoleTaskSummary(
  task: ConsoleTask,
  view: PlayerViewModel,
  override?: ConsoleTaskSummaryOverride,
): ConsoleTaskSummary {
  const summary = kindSummary(task, view, override);
  const resolution = promptSourceResolution(override?.prompt ?? view.waitingFor);
  if (resolution === undefined) {
    return summary;
  }
  // (The verb and its promise travel together: a kind that names its own press keeps its own promise, or none.)
  const open = summary.openKey !== undefined ? {openKey: summary.openKey, promise: summary.promise} : resolutionOpen(task);
  const promise = open?.promise;
  return {
    ...summary,
    kickerKey: task.kind === 'space' ? summary.kickerKey : 'Resolution effect',
    sourceResolution: resolution,
    openKey: open?.openKey,
    ...(promise !== undefined ? {promise} : {}),
  };
}

/** What pressing A on a resolution's plate starts, when «Открыть» undersells it — and what that verb promises. */
function resolutionOpen(task: ConsoleTask): {openKey: string, promise: TaskPromise} | undefined {
  switch (task.kind) {
  case 'space': return {openKey: 'Place a tile', promise: promiseOf('Place a tile', 'space')};
  case 'cardSelect': return {openKey: 'Choose the recipient card', promise: promiseOf('Choose the recipient card', 'card')};
  default: return undefined;
  }
}

function kindSummary(
  task: ConsoleTask,
  view: PlayerViewModel,
  override?: ConsoleTaskSummaryOverride,
): ConsoleTaskSummary {
  const wf = override?.prompt ?? view.waitingFor;
  const source = override?.sourceCard ?? sourceCardOf(wf);

  switch (task.kind) {
  case 'actionMenu':
    return {kickerKey: 'Your turn', ask: 'Choose an action', returnKey: 'Return to the decision'};

  case 'space':
    return {
      kickerKey: placementKicker(wf),
      ask: ask(wf, 'Choose a location on the board'),
      sourceCard: source,
      returnKey: 'Return to placement',
    };

  case 'choice':
    // THE FINALE (PL-295): the plate names the PHASE and what A starts — «Конец партии · Финальное озеленение · A
    // Разместить озеленение» — never the generic «ВЫБОР»; the board takes the pick on that A (no dialog behind it).
    // Structural (the server's marker), never the title.
    if (wf?.finalGreeneryPrompt !== undefined) {
      // …and under a LAW THAT REPLACES THE GREENERY (RX35 Diverted Research — the server's marker): no tile is placed, so
      // the plate never promises one. It names the law as its SOURCE and A as the exchange (#279: «Разместить
      // озеленение» over a board with free cells, then no cell to choose, read as a freeze in a real game).
      // THE PROMISE rides the same branch (`supervisor/screenPromise.ts`): the classic A promises a CELL, the exchange an
      // OPTION — the question the server asked in each case; a plate that promised a cell over the law's option is the
      // broken contract #279 was.
      const diverted = wf.finalGreeneryPrompt.diverted;
      if (diverted !== undefined) {
        return {kickerKey: 'End of the game', ask: 'Final greenery', openKey: 'Exchange plants for data', returnKey: 'Return to the final greenery',
          sourceResolution: diverted.resolution, promise: promiseOf('Exchange plants for data', 'option')};
      }
      return {kickerKey: 'End of the game', ask: 'Final greenery', openKey: 'Place a greenery', returnKey: 'Return to the final greenery',
        promise: promiseOf('Place a greenery', 'space')};
    }
    switch (task.flavor) {
    case 'wgt':
      return {kickerKey: 'Government Support', ask: ask(wf, 'Choose an option'), returnKey: 'Return to the decision'};
    case 'deltaBonus':
      // The MINIMIZED bonus offer's way back. It names the WORKSPACE, not the
      // widget: A on this card restores the parked Hydronetwork at the exact
      // prompt the player stepped away from, so the card must promise that
      // place. The source is the card that granted the move (the server's own
      // `choiceContext`), which is also what the workspace shows in «ИСТОЧНИК».
      return {
        kickerKey: 'Mars Hydronetwork',
        ask: ask(wf, 'Bonus advance'),
        sourceCard: source,
        returnKey: 'Return to the decision',
      };
    case 'espionage':
      // The standalone Corporate Espionage ask — served by the same workspace
      // through the espionage pick door.
      return {
        kickerKey: 'Mars Hydronetwork',
        ask: ask(wf, 'Target selection'),
        sourceCard: source,
        returnKey: 'Return to the decision',
      };
    case 'confirm':
      return {kickerKey: 'Confirmation', ask: ask(wf, 'Confirm the action'), sourceCard: source, returnKey: 'Return to the decision'};
    case 'contextual':
      return {
        // A choice whose branch is "discard a card to get something" (Mars
        // University) is a DISCARD decision — say so on the chip rather than
        // the generic effect kicker, so the pending state names the loss.
        kickerKey: nestedDiscardBranch(wf) !== undefined ? DISCARD_KICKER : contextualKicker(wf),
        // The trigger ("A science tag was played") is the WHY; the title is
        // the WHAT. The chip shows the ask — the trigger belongs to the
        // host's own header, which has the room for it.
        ask: ask(wf, 'Choose an option'),
        sourceCard: source,
        returnKey: 'Return to the decision',
      };
    case 'generic':
    default:
      return {kickerKey: 'Choice', ask: ask(wf, 'Choose an option'), sourceCard: source, returnKey: 'Return to the decision'};
    }

  case 'awardFunding':
    return {kickerKey: 'Award sponsorship', ask: ask(wf, 'Choose an award to sponsor for free.'), returnKey: 'Return to selection'};

  case 'player':
    return {kickerKey: 'Choose a player', ask: ask(wf, 'Choose a player'), sourceCard: source, returnKey: 'Return to selection'};

  case 'amount': {
    if (task.flavor === 'delta') {
      return {kickerKey: 'Mars Hydronetwork', ask: ask(wf, 'Amount'), returnKey: 'Return to the decision'};
    }
    // A CONVERSION amount arriving in the PRODUCTION phase is a production
    // effect (Supercapacitors' optional energy→heat) — the kicker names the
    // moment, never the widget. Structural: the server's `conversion` hint +
    // the game phase, per cross-cutting invariant 1 (no title matching).
    const conversion = wf?.type === 'amount' ? (wf as SelectAmountModel).conversion : undefined;
    const kicker = conversion !== undefined && view.game?.phase === Phase.PRODUCTION ?
      'Production effect' : 'Amount';
    return {kickerKey: kicker, ask: ask(wf, 'Amount'), sourceCard: source, returnKey: 'Return to the decision'};
  }

  case 'resource':
    return {kickerKey: 'Resource', ask: ask(wf, 'Choose a resource'), sourceCard: source, returnKey: 'Return to the decision'};

  case 'distribute':
    return task.mode === 'production' ?
      {kickerKey: 'Production loss', ask: ask(wf, 'Choose the production to lose'), sourceCard: source, returnKey: 'Return to the decision'} :
      {kickerKey: 'Distribute resources', ask: ask(wf, 'Distribute resources'), sourceCard: source, returnKey: 'Return to the decision'};

  case 'payment':
    return {kickerKey: 'Payment', ask: ask(wf, 'Payment'), sourceCard: source, returnKey: 'Return to payment'};

  case 'draftWait':
    return {kickerKey: 'Draft', ask: 'Waiting for draft cards', returnKey: 'Return to the draft'};

  case 'cardSelect':
    switch (task.mode) {
    case 'draft':
      // The server title here is deliberately generic boilerplate ("Select a
      // card to keep and pass the rest") — the host already overrode it.
      return {kickerKey: 'Draft', ask: 'Choose 1 card to draft', returnKey: 'Return to the draft'};
    case 'buy':
      return {kickerKey: 'Purchase', ask: 'Select cards to purchase', returnKey: 'Return to selection'};
    case 'distribute':
      // The LAYOUT mode of the same chassis: the server's own ask («Place 3 floaters on your cards») is
      // the sentence; the kicker names the act, one word, the same the sitting's crumb prints.
      return {kickerKey: 'Distribution', ask: ask(wf, 'Distribute resources'), sourceCard: source, returnKey: 'Return to the layout'};
    case 'target':
    default:
      return {kickerKey: 'Card target', ask: ask(wf, 'Choose a card'), sourceCard: source, returnKey: 'Return to selection'};
    }

  case 'deckSelect': {
    // NAMES THE ACT, not the widget: the player is looking at cards the deck
    // just turned over. The server title («Оставьте себе 2 карт(ы)») is the
    // precise ask and wins, as it does everywhere else.
    const deck = wf?.deckPickPrompt;
    if (deck?.mode === 'play' && deck.min === 0 && deck.price !== undefined) {
      // THE VERDICT AFTER THE REVEAL (P45 Board of Directors): one drawn prelude — play it for its price, or discard it.
      return {kickerKey: 'Prelude decision', ask: ask(wf, 'Play the drawn prelude, or discard it'), sourceCard: source, returnKey: 'Return to the decision'};
    }
    if (deck?.mode === 'play') {
      // THE MID-GAME PRELUDE PICK (P91): the pick is played, never kept.
      return {kickerKey: 'Prelude choice', ask: ask(wf, 'Choose a prelude to play'), sourceCard: source, returnKey: 'Return to selection'};
    }
    return {
      kickerKey: deck?.origin === 'discard' ? 'From the discard pile' : 'Card draw',
      ask: ask(wf, 'Choose the cards to keep'),
      sourceCard: source,
      returnKey: 'Return to selection',
    };
  }

  case 'handSelect': {
    // A COLONY BONUS announces ITSELF, not the discard that closes it: the
    // interruptive announcement / chip must tell the owner WHAT happened
    // («Сработал бонус владельца: Плутон») — the draw + discard cycle is what
    // opening it walks them through. The colony name is a data token, so the
    // sentence survives i18n (never a title match).
    const colonyBonus = wf?.discardPrompt?.colonyBonus;
    if (colonyBonus !== undefined) {
      return {
        kickerKey: 'Owner bonus',
        ask: {message: 'Colony bonus triggered: ${0}', data: [{type: LogMessageDataType.STRING, value: colonyBonus.colonyName}]},
        sourceCard: source,
        returnKey: 'Return to the discard',
      };
    }
    // A DISCARD names itself. The server marks every "throw cards away" prompt
    // structurally, so the chip reads «Сброс карты» instead of the neutral
    // «Карты в руке» — the player is told what they are about to LOSE, not
    // merely that some card decision is pending.
    return wf?.discardPrompt !== undefined ?
      {kickerKey: DISCARD_KICKER, ask: ask(wf, 'Discard 1 card'), sourceCard: source, returnKey: 'Return to the discard'} :
      {kickerKey: 'Cards in hand', ask: ask(wf, 'Choose a card'), sourceCard: source, returnKey: 'Return to selection'};
  }

  case 'projectCard':
    return task.mode === 'standardProject' ?
      {kickerKey: 'Standard project', ask: ask(wf, 'Play a standard project'), sourceCard: source, returnKey: 'Return to selection'} :
      {kickerKey: 'Play project card', ask: ask(wf, 'Play a card from hand'), sourceCard: source, returnKey: 'Return to selection'};

  case 'colony':
    return {kickerKey: 'Colony', ask: ask(wf, 'Choose a colony'), sourceCard: source, returnKey: 'Return to selection'};

  case 'colonyBonus': {
    // THE DELIVERY announces the EVENT, never the button: «Сработал бонус
    // владельца: Миранда» is what happened, and the A-verb says what pressing
    // it does — go and take the card. The colony rides as a data token, so
    // the sentence survives i18n (never a title match). Deliberately the same
    // sentence Pluto's owner bonus announces: one event, one phrase.
    const bonus = wf?.colonyBonusPrompt;
    return {
      kickerKey: 'Owner bonus',
      ask: {message: 'Colony bonus triggered: ${0}', data: [{type: LogMessageDataType.STRING, value: bonus?.colonyName ?? ''}]},
      openKey: 'Collect the card',
      // (The press answers the delivery's own OPTION — the card is drawn after it: the verb promises the option, never a pick.)
      promise: promiseOf('Collect the card', 'option'),
      returnKey: 'Return to the bonus',
    };
  }

  case 'externalDraw': {
    // The announcement names the CAUSE, never the widget: «Сработал эффект:
    // Солнечная логистика» is what happened, and the A-verb says what pressing
    // it does — go and take the cards. The effect card rides as a CARD token
    // (localized card names come with it), never a title match.
    const meta = wf?.externalDrawPrompt;
    const cause = meta?.cause;
    const remaining = meta?.remaining ?? 1;
    // An ENACTED RESOLUTION's draw names its OWN promise: the wrapper above
    // already stamps the resolution as the plate's source (emblem, name,
    // code), so the ask states what is owed rather than repeating who owes it.
    const resolutionAsk: Message = {
      message: 'The enacted resolution draws ${0} card(s) for you',
      data: [{type: LogMessageDataType.RAW_STRING, value: String(remaining)}],
    };
    return {
      kickerKey: 'Card draw',
      ask: cause === undefined ?
        ask(wf, 'Take the card') :
        cause.kind === 'card' ?
          {message: 'Effect triggered: ${0}', data: [{type: LogMessageDataType.CARD, value: cause.effectCard}]} :
          resolutionAsk,
      sourceCard: cause?.kind === 'card' ? cause.effectCard : undefined,
      openKey: remaining > 1 ? 'Collect the cards' : 'Collect the card',
      // (The take IS a card pick — the `SelectCard` the marker rides.)
      promise: promiseOf(remaining > 1 ? 'Collect the cards' : 'Collect the card', 'card'),
      returnKey: 'Return to the decision',
    };
  }

  case 'venusBonus':
    // The reward for crossing a bonus step on the Venus track — named as a
    // BONUS, never as the shapeless «and» the server happens to send. The
    // final step adds the wild resource, so it says so. The server title is
    // the same sentence in weaker words («Gain N resource(s) for your Venus
    // track bonus»), so the per-kind copy wins here.
    return {
      kickerKey: 'Venus bonus',
      ask: task.mode === 'final' ? 'Place the bonus and its wild resource' : 'Place your Venus track bonus',
      returnKey: 'Return to the bonus',
    };

  case 'spendHeat':
    // Framed as what it IS — paying a cost — so it reads like every other
    // payment in the shell rather than like a distribution puzzle.
    return {
      kickerKey: 'Spend heat',
      ask: ask(wf, 'Choose how to pay the heat'),
      sourceCard: source,
      returnKey: 'Return to payment',
    };

  case 'botAttack': {
    // The kicker names the EVENT, and the ask says what is happening TO the
    // player (the server title is a bare instruction). The A-verb names the ACT
    // rather than a neutral «Открыть»: what waits behind this press is a loss,
    // and the announcement must not read like an offer.
    //
    // THE ACTOR RIDES A PLAYER TOKEN, never a literal. `translateMessage`
    // resolves a MarsBot seat colour through the very same `'MarsBot'` i18n key
    // the display-name helper uses, so this line reads «Бот …» in Russian and
    // follows a locale change with no branch of its own.
    const attacker = wf?.botAttackPrompt?.attacker;
    return {
      kickerKey: 'Attack',
      ask: attacker === undefined ?
        'A resource is being taken from one of your cards' :
        {message: '${0} is taking a resource from one of your cards',
          data: [{type: LogMessageDataType.PLAYER, value: attacker}]},
      returnKey: 'Return to the attack',
      openKey: 'Choose what to lose',
      // (The attack is a `SelectCard` — the marker rides it: what is lost is chosen among the cards.)
      promise: promiseOf('Choose what to lose', 'card'),
    };
  }

  case 'composite':
    return {kickerKey: compositeKicker(wf), ask: ask(wf, 'Choose an option'), sourceCard: source, returnKey: 'Return to the decision'};

  case 'initialDraft':
    return {kickerKey: 'Start of the game', ask: ask(wf, 'Select initial cards'), returnKey: 'Return to selection'};

  case 'startSequence':
    return {
      kickerKey: startSequenceKicker(task.prompt),
      ask: ask(wf, 'Start of the game'),
      returnKey: 'Resume start setup',
    };

  case 'corpFirstAction':
    // The kicker NAMES it as the corporation's FIRST action (not a vague
    // "Corporation"); the ask is a FIXED phrase — the server ships a generic
    // Message title ("Select an option") that would otherwise read as
    // «Выберите вариант», and there aren't always literal "options".
    return {kickerKey: 'First corporation action', ask: 'Take your corporation action', returnKey: 'Return to the decision'};

  case 'party':
    // A DELEGATE GRANT (Turmoil Redux — the Venus tile's «add 2 delegates to a
    // resolution»): the Parliament's vote step, hosted inside the workspace
    // that paid it; the server's title carries the count.
    if (wf?.votePrompt?.source === 'grant') {
      return {
        kickerKey: 'Parliament',
        ask: ask(wf, 'Add delegates to a resolution'),
        returnKey: 'Return to the vote',
        openKey: 'Open the vote',
      };
    }
    // Septem Tribus:redux's BANNER pick (the first action): the Parliament's banner mode, the cube onto a party's banner.
    if (wf?.bannerPrompt !== undefined) {
      return {
        kickerKey: 'Parliament',
        ask: ask(wf, 'Select a party to place your cube on its banner'),
        returnKey: 'Return to the Parliament',
        openKey: 'Open the Parliament',
      };
    }
    // A card's SUPPORT-AREA pick (Turmoil Redux TR12 — «discard all neutral delegates from ONE area»): the
    // Parliament's support-area mode, served inside the flow that raised it; the server's title names the act.
    if (wf?.supportPrompt !== undefined) {
      return {
        kickerKey: 'Parliament',
        ask: ask(wf, 'Select a Popular Support Area to discard its neutral delegates'),
        returnKey: 'Return to the Parliament',
        openKey: 'Open the Parliament',
      };
    }
    // A card's DELEGATE pick (Turmoil Redux TR72 — «remove any delegate»): the Parliament's delegate mode.
    if (wf?.delegatePrompt !== undefined) {
      return {
        kickerKey: 'Parliament',
        ask: ask(wf, 'Select a delegate to remove from a resolution or a Popular Support area'),
        returnKey: 'Return to the Parliament',
        openKey: 'Open the Parliament',
      };
    }
    // The Mars Parliament's chairman seat (Turmoil Redux): the quest is done
    // and every delegate stands on a resolution — one of them gives a delegate
    // up. Served inside the Parliament workspace.
    return {
      kickerKey: 'Parliament',
      ask: ask(wf, 'Choose which of your resolutions gives up a delegate for the chairman seat'),
      returnKey: 'Return to the Parliament',
      openKey: 'Open the Parliament',
    };

  case 'parliamentPhase':
    // THE SITTING'S CONFIRMATION (Turmoil Redux, the soft gates): the whole
    // sitting is one announced flow — the plate says the Parliament is in
    // session (the seat has not read its sitting yet: the walk is still ahead),
    // the A verb opens the sitting, the return verb comes back to the same
    // stage. The server's own title carries the generation.
    // …and once a seat has CLOSED its sitting early, the beat comes back only with a QUESTION of the law: the plate
    // then names it — «ПАРЛАМЕНТ · ВАШ ХОД» over the server's own question — and A opens the sitting on that step.
    return {
      kickerKey: wf !== undefined && wf.parliamentPhasePrompt === undefined && promptSourceResolution(wf) !== undefined ?
        'Parliament · your turn' : 'Parliament',
      ask: ask(wf, 'The Parliament is in session'),
      returnKey: 'Return to the sitting',
      openKey: 'Open the sitting',
    };

  case 'chairmanQuest':
    // «ПРЕДСЕДАТЕЛЬСТВО» (Turmoil Redux): the quest is done and NOTHING has
    // been applied — the plate announces it, A opens the Parliament and the
    // flow walks the player through what the completion pays.
    return {
      kickerKey: 'Parliament',
      ask: 'You completed the chairman quest',
      returnKey: 'Return to the Parliament',
      openKey: 'Open the Parliament',
    };

  case 'aresGlobal':
    // DIEGETIC, like the rest of the shell: the player moves the thresholds at
    // which planetary events fire — «Арес» is an expansion's name, not a thing
    // on the board. The server title is the developer-facing sentence.
    return {
      kickerKey: 'Planetary events',
      ask: 'Shift the planetary event thresholds',
      returnKey: 'Return to the decision',
    };

  case 'unknown':
    // The honest guard — the ONLY generic kicker. The stranded panel owns the
    // "not available in console mode yet" explanation.
    return {kickerKey: GENERIC_KICKER, ask: ask(wf, 'Awaiting decision'), returnKey: 'Return to the decision'};

  default: {
    const never: never = task;
    void never;
    return {kickerKey: GENERIC_KICKER, ask: 'Awaiting decision', returnKey: 'Return to the decision'};
  }
  }
}
