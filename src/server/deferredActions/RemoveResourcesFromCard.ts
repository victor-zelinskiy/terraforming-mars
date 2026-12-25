import {IPlayer} from '../IPlayer';
import {CardResource} from '../../common/CardResource';
import {OrOptions} from '../inputs/OrOptions';
import {SelectCard} from '../inputs/SelectCard';
import {SelectOption} from '../inputs/SelectOption';
import {ICard} from '../cards/ICard';
import {ChoiceContextSource, PlayerInputModel, SelectCardModel} from '../../common/models/PlayerInputModel';
import {DeferredAction} from './DeferredAction';
import {Priority} from './Priority';
import {Message} from '../../common/logs/Message';
import {message} from '../logs/MessageBuilder';
import {CardName} from '../../common/cards/CardName';
import {skip, removeCardResourceFromPlayer} from '../inputs/optionMetadata';
import {AutomaTargeting} from '../automa/AutomaTargeting';
// Runtime-only reads (a late-bound circular import, like AddResourcesToCard's).
import {cardResourceIcon, SKIP_REASON, SKIPPED_LABEL, skippedAttackChip} from '../cards/actionPreviews';
import {recordSkippedEffect} from './skippedEffect';

export type Source = 'self' | 'opponents' | 'all';
export type Response = {card: ICard, owner: IPlayer, proceed: boolean} | {card: undefined, owner: undefined, proceed: boolean};
export class RemoveResourcesFromCard extends DeferredAction<Response> {
  public cardResource: CardResource | undefined;
  public count: number;
  private source: Source;
  private mandatory: boolean;
  private blockable: boolean;
  private autoselect: boolean;
  private title: string | Message;
  private log: boolean;
  /**
   * The LEAST a card must hold to be a target — `count` when the effect takes its whole amount off ONE card
   * (`requireFullCount`: TR52 «remove 2 data from ANY player's card»), else 1 (the class's historical «take up to
   * `count`»). A holder below it is shown DISABLED with its reason, never hidden; MarsBot answers with its
   * attackable stock against the same floor.
   */
  private minimum: number;
  /**
   * A removal from the player's OWN card writes the class's own SPEND line («spent 1 fighter from X») unless the
   * caller writes a more specific line of its own (`log: false`). Separate from `log`, whose default (false)
   * belongs to the attack path.
   */
  private logSpend: boolean;
  /** WHO caused this — attached to every prompt this deferred builds. */
  private cause: ChoiceContextSource | undefined;

  public override priority: Priority = Priority.ATTACK_OPPONENT;
  constructor(
    player: IPlayer,
    cardResource: CardResource | undefined,
    count: number = 1,
    options?: {
      /** Which players to take from. Default all. */
      source?: Source,
      /** Resource must be removed (either it's a cost or the icon is not red-bordered.) default true. */
      mandatory?: boolean,
      /** If there's only one card, automatically select it. Default is true. Ignored if mandatory is false. */
      autoselect?: boolean
      /**
       * The whole `count` must come off ONE card: a card holding fewer is not a target (disabled, «Not enough
       * resources on this card»), and MarsBot is one only while its attackable stock covers the count. Default
       * false — the class's historical «up to `count`» (Predators, Ants, Air Raid take 1 anyway).
       */
      requireFullCount?: boolean,
      title?: string | Message,
      blockable?: boolean,
      log?: boolean,
      /**
       * WHO caused this attack — the card whose effect is taking the resource.
       * NOT `source`: that already means "take from whom" here. Named `cause`
       * across every shared helper (see `inputs/choiceContext.ts`).
       */
      cause?: ChoiceContextSource,
    }) {
    super(player, Priority.ATTACK_OPPONENT);
    this.cardResource = cardResource;
    this.count = count;
    this.source = options?.source ?? 'all';
    this.mandatory = options?.mandatory ?? true;
    this.blockable = options?.blockable ?? true;
    this.autoselect = options?.autoselect ?? true;
    this.minimum = options?.requireFullCount === true ? Math.max(1, count) : 1;
    this.log = options?.log ?? false;
    this.logSpend = options?.log !== false;
    this.cause = options?.cause;
    // A `message()` (NOT a raw template literal) so the title is a translatable
    // key — the ${1} resource token is translated client-side, and the template
    // 'Select card to remove ${0} ${1}' has a single stable i18n key. Taking from
    // your OWN card is a cost you chose, never an attack on yourself: the verb
    // says so (title, button, journal line) for every caller of the class.
    this.title = options?.title ?? (this.source === 'self' ?
      message('Select card to spend ${0} ${1} from', (b) => b.number(count).string(cardResource ?? '')) :
      message('Select card to remove ${0} ${1}', (b) => b.number(count).string(cardResource ?? '')));
    if (this.source === 'self') {
      this.priority = Priority.LOSE_RESOURCE_OR_PRODUCTION;
      if (this.blockable) {
        throw new Error('Cannot block removing resources from self');
      }
    }
  }

  public execute() {
    return this.run(/* recordSkip= */ true);
  }

  /**
   * The prompt for a COMPOSER that folds this removal into a choice of its own
   * (Virus: animals OR plants; Corporate Theft) — `execute()` without the skip
   * record: an empty card list here does not mean the composed EFFECT was
   * skipped, and whether it was is the composer's to say.
   */
  public composedPrompt() {
    return this.run(/* recordSkip= */ false);
  }

  private run(recordSkip: boolean) {
    if (this.source !== 'self' && this.player.game.isSoloMode()) {
      this.player.resolveInsuranceInSoloGame();
      this.cb({card: undefined, owner: undefined, proceed: true});
      return undefined;
    }

    const cards = RemoveResourcesFromCard.getAvailableTargetCards(this.player, this.cardResource, this.source, this.minimum);

    // MarsBot as a card-resource target (Automa rulebook, Adding Expansions p.5):
    // the bot holds real microbes / animals / floaters in its shipping-board
    // storage (Enceladus / Miranda / Titan), and its M€ supply proxies any of
    // them — so a "remove X <card-resource> from any card" effect may take them.
    // The bot is a PLAYER-target (not a card), so its presence turns the picker
    // into an OrOptions [card branch?, MarsBot, skip?]. `undefined` for a self
    // removal / untyped resource / no bot / an empty bot.
    const botOption = this.botOption(() => this.cb({card: undefined, owner: undefined, proceed: true}));

    if (cards.length === 0 && botOption === undefined) {
      // No silent loss: an attack on someone else's card that finds no card names
      // itself (a removal from your OWN card is a cost, gated before it is asked).
      if (recordSkip && this.source !== 'self') {
        recordSkippedEffect(this.player, SKIP_REASON.noTarget, {
          label: SKIPPED_LABEL.removeResources,
          effect: this.cardResource === undefined ? undefined : skippedAttackChip(cardResourceIcon(this.cardResource), this.count),
        });
      }
      this.cb({card: undefined, owner: undefined, proceed: false});
      return undefined;
    }

    // Relevant cards of the same resource type that CAN'T be picked right now
    // (no resources / protected) are shown DISABLED with a reason instead of
    // vanishing — the premium picker's All/Available/Unavailable filter hides
    // them by default. They ride a SEPARATE `disabled` channel, so `cards`
    // stays the selectable set (auto-select / counts / validation unchanged).
    const disabledCards = RemoveResourcesFromCard.getUnavailableTargetCards(this.player, this.cardResource, this.source, cards, this.minimum);

    // With a bot target, ALWAYS present an OrOptions so the bot is a conscious,
    // visible choice alongside the card(s) — never auto-applied behind the picker.
    if (botOption !== undefined) {
      return this.tableTargets(cards, disabledCards, botOption);
    }

    // No bot involved — the original card-only behaviour, byte-identical.
    if (this.mandatory) {
      if (cards.length === 1 && this.autoselect === true) {
        this.attack(cards[0]);
        return undefined;
      }
      return this.buildSelectCard(cards, disabledCards);
    }

    return this.withCause(new OrOptions(
      this.buildSelectCard(cards, disabledCards),
      new SelectOption('Do not remove').withMetadata(skip())));
  }

  /**
   * THE TABLE'S TARGETS WITH THE BOT — ONE builder for the live prompt and the preview (the pre-collected answer
   * replays byte for byte): `[card pick?, the bot, «Do not remove»?]`, in that order, MARKED with which branch is
   * which (`tableTargetPrompt`) so the console stands every target in ONE zone — the bot a group beside the players —
   * without reading the shape. The order and the wire answer are the historical ones.
   */
  private tableTargets(cards: Array<ICard>, disabledCards: Array<{card: ICard, reason: string}>, botOption: SelectOption): OrOptions {
    const orOptions = this.withCause(new OrOptions().setTitle(this.title));
    let cardBranch: number | undefined;
    if (cards.length > 0) {
      cardBranch = orOptions.options.length;
      orOptions.options.push(this.buildSelectCard(cards, disabledCards));
    }
    const botBranch = orOptions.options.length;
    orOptions.options.push(botOption);
    let skipBranch: number | undefined;
    if (!this.mandatory) {
      skipBranch = orOptions.options.length;
      orOptions.options.push(new SelectOption('Do not remove').withMetadata(skip()));
    }
    const bot = this.player.opponents.find((p) => p.isMarsBot);
    if (bot !== undefined && this.cardResource !== undefined) {
      orOptions.markTableTargetPrompt({
        ...(cardBranch !== undefined ? {cardBranch} : {}),
        botBranch,
        ...(skipBranch !== undefined ? {skipBranch} : {}),
        bot: {color: bot.color},
      });
    }
    return orOptions;
  }

  /** The picker's verb: a cost from your own card is SPENT, an attack REMOVES. */
  private buttonLabel(): string {
    return this.source === 'self' ? 'Spend resource(s)' : 'Remove resource(s)';
  }

  private buildSelectCard(cards: Array<ICard>, disabledCards: Array<{card: ICard, reason: string}>) {
    return this.withCause(new SelectCard(
      this.title,
      this.buttonLabel(),
      cards,
      {showOwner: this.source !== 'self', disabled: disabledCards.length > 0 ? disabledCards : undefined})
      .andThen(([card]) => {
        this.attack(card);
        return undefined;
      }));
  }

  /**
   * Attach WHO caused this to whichever prompt shape `execute()` returns. The
   * client reads the marker off the TOP-LEVEL prompt, so the `OrOptions`
   * wrappers (a MarsBot branch, a "do not remove" skip) need it just as much as
   * the bare picker — mark one and the other two stay anonymous.
   */
  private withCause<T extends {markChoiceContext(meta: {source: ChoiceContextSource, mode: 'attack' | 'effect-choice'}): T}>(input: T): T {
    if (this.cause === undefined) {
      return input;
    }
    // Taking from your OWN card is a cost you chose, not an attack.
    return input.markChoiceContext({source: this.cause, mode: this.source === 'self' ? 'effect-choice' : 'attack'});
  }

  /**
   * The MarsBot target option for a card-resource removal — its shipping-board
   * storage of the type (Enceladus microbes / Miranda animals / Titan floaters)
   * FIRST, then the M€-supply proxy (Automa rulebook, Adding Expansions p.5). A
   * metadata-rich player-target (the storage-row + M€-supply-row `current →
   * resulting` breakdown, exactly like a standard-resource attack). SHARED by the
   * generic `execute()` and bespoke callers (Virus) so the bot reads consistently.
   * `onRemoved` fires after the removal (the deferred's `cb`, when applicable).
   * Returns `undefined` when there's no MarsBot opponent or it holds nothing.
   */
  public static marsBotOption(player: IPlayer, cardResource: CardResource, count: number, onRemoved?: () => void, minimum: number = 1): SelectOption | undefined {
    const bot = player.opponents.find((p) => p.isMarsBot);
    if (bot === undefined) {
      return undefined;
    }
    const attackable = AutomaTargeting.attackableCardResourceStock(bot, cardResource);
    const removable = Math.min(count, attackable);
    if (removable <= 0 || removable < minimum) {
      return undefined;
    }
    return new SelectOption(
      message('Remove ${0} ${1} from ${2}', (b) => b.number(removable).cardResource(cardResource).player(bot)),
      'Remove')
      .withMetadata(removeCardResourceFromPlayer(bot, cardResource, removable, attackable))
      .andThen(() => {
        AutomaTargeting.removeCardResourceFromBot(player.game, cardResource, removable);
        onRemoved?.();
        return undefined;
      });
  }

  /**
   * TRUE when a "remove <cardResource> from any card" effect has ANY valid target:
   * a card holding the resource, OR MarsBot's shipping-board storage / M€-supply
   * proxy of that type. The bot-aware companion of `getAvailableTargetCards` — a
   * blue-card action's `canAct` must consult it so the action stays available
   * against a lone MarsBot (whose "cards" are its storage areas).
   */
  public static hasTarget(player: IPlayer, cardResource: CardResource | undefined, source: Source = 'all', minimum: number = 1,
    /** A holder that does not count — the card whose resources are about to pay for something else. */
    beside?: ICard): boolean {
    if (RemoveResourcesFromCard.getAvailableTargetCards(player, cardResource, source, minimum).some((card) => card !== beside)) {
      return true;
    }
    if (cardResource === undefined || source === 'self') {
      return false;
    }
    const bot = player.opponents.find((p) => p.isMarsBot);
    return bot !== undefined && AutomaTargeting.attackableCardResourceStock(bot, cardResource) >= Math.max(1, minimum);
  }

  /** The MarsBot target option for THIS removal (or undefined) — a self / untyped
   *  removal never targets the bot. */
  private botOption(onRemoved?: () => void): SelectOption | undefined {
    if (this.cardResource === undefined || this.source === 'self') {
      return undefined;
    }
    return RemoveResourcesFromCard.marsBotOption(this.player, this.cardResource, this.count, onRemoved, this.minimum);
  }

  /**
   * READ-ONLY: the full removal PICKER as a model — a bare `SelectCard` (cards
   * only) OR, when MarsBot is a valid card-resource target, the combined
   * `OrOptions` [card branch?, MarsBot, skip?] that `execute()` builds live. Kept
   * STRUCTURALLY identical to `execute()` so the action-confirm modal pre-collects
   * a response that replays byte-for-byte against the live prompt. `undefined` when
   * there's no choice (solo auto-resolve / no target / a lone auto-selected card).
   */
  public previewRemovalModel(): PlayerInputModel | undefined {
    if (this.source !== 'self' && this.player.game.isSoloMode()) {
      return undefined;
    }
    const cards = RemoveResourcesFromCard.getAvailableTargetCards(this.player, this.cardResource, this.source, this.minimum);
    const botOption = this.botOption();
    if (cards.length === 0 && botOption === undefined) {
      return undefined;
    }
    const disabledCards = RemoveResourcesFromCard.getUnavailableTargetCards(this.player, this.cardResource, this.source, cards, this.minimum);
    if (botOption !== undefined) {
      return this.tableTargets(cards, disabledCards, botOption).toModel(this.player);
    }
    if (this.mandatory && cards.length === 1 && this.autoselect === true) {
      return undefined;
    }
    return this.buildSelectCard(cards, disabledCards).toModel(this.player);
  }

  /**
   * READ-ONLY: the candidate cards `previewSelectCard()` would offer, so a
   * preview can compute the per-candidate VICTORY POINT reading over EXACTLY
   * the set the picker presents. `source` is private, so deriving this outside
   * would mean re-stating the targeting rule in a second place.
   */
  public previewTargetCards(): ReadonlyArray<ICard> {
    return RemoveResourcesFromCard.getAvailableTargetCards(this.player, this.cardResource, this.source, this.minimum);
  }

  /**
   * READ-ONLY: the `SelectCardModel` the live path WOULD present (the target
   * picker), or `undefined` when no choice is offered (solo auto-resolve, no
   * target, or a single auto-selected target). Used by the action-preview
   * builder to host the picker INSIDE the confirmation modal — no mutation.
   * Only the MANDATORY case is modelled (the non-mandatory "Do not remove"
   * OrOptions wrapper is left to the caller); all in-scope action cards that
   * remove a card resource (Predators, Ants, …) are mandatory.
   */
  public previewSelectCard(): SelectCardModel | undefined {
    if (this.source !== 'self' && this.player.game.isSoloMode()) {
      return undefined;
    }
    const cards = RemoveResourcesFromCard.getAvailableTargetCards(this.player, this.cardResource, this.source, this.minimum);
    if (cards.length === 0) {
      return undefined;
    }
    if (this.mandatory && cards.length === 1 && this.autoselect === true) {
      return undefined;
    }
    const disabledCards = RemoveResourcesFromCard.getUnavailableTargetCards(this.player, this.cardResource, this.source, cards, this.minimum);
    return this.withCause(new SelectCard(
      this.title,
      this.buttonLabel(),
      cards,
      {showOwner: this.source !== 'self', disabled: disabledCards.length > 0 ? disabledCards : undefined}))
      .toModel(this.player);
  }

  private attack(card: ICard) {
    const target = this.player.game.getCardPlayerOrThrow(card.name);

    // TODO(kberg): Consolidate the blockable in maybeBlock.
    if (this.blockable === false) {
      if (target === this.player) {
        // A COST paid from your own card: the journal says «spent N <resource> from <card>», never the attack's
        // «X removed N resource(s) from X's <card>». A caller with a more specific line of its own passes `log: false`.
        const before = card.resourceCount;
        target.removeResourceFrom(card, this.count, {removingPlayer: this.player, log: false});
        const spent = before - card.resourceCount;
        if (this.logSpend && spent > 0) {
          const resource = card.resourceType;
          this.player.game.log('${0} spent ${1} ${2} from ${3}', (b) => {
            b.player(this.player).number(spent);
            if (resource !== undefined) {
              b.cardResource(resource);
            } else {
              b.string('resources');
            }
            b.card(card);
          });
        }
      } else {
        target.removeResourceFrom(card, this.count, {removingPlayer: this.player});
      }
      this.cb({card: card, owner: target, proceed: true});
      return;
    }
    const msg = message('${0} ${1} from ${2}', (b) => b.number(this.count).string(card.resourceType || 'resources').card(card));
    target.maybeBlockAttack(this.player, msg, (proceed) => {
      if (proceed) {
        target.removeResourceFrom(card, this.count, {removingPlayer: this.player, log: this.log});
      }
      this.cb({card: card, owner: target, proceed: proceed});
      return undefined;
    });
  }

  public static getAvailableTargetCards(player: IPlayer, resourceType: CardResource | undefined, source: Source = 'all', minimum: number = 1): Array<ICard> {
    const resourceCards: Array<ICard> = [];
    const holds = (card: ICard) => card.resourceCount >= minimum;
    for (const p of player.game.players) {
      if (p === player) {
        if (source !== 'opponents') {
          for (const card of p.getCardsWithResources(resourceType)) {
            // Protected resources can't be removed, even by the owner (e.g. Pets), except for
            // Bioengineering Enclosure, whose protection only stops *other* players.
            if (card.protectedResources === true && card.name !== CardName.BIOENGINEERING_ENCLOSURE) {
              continue;
            }
            if (holds(card)) {
              resourceCards.push(card);
            }
          }
        }
      } else {
        if (source !== 'self') {
          const hasProtetedHabitats = p.tableau.has(CardName.PROTECTED_HABITATS);
          for (const card of p.getCardsWithResources(resourceType)) {
            if (card.protectedResources === true) {
              continue;
            }
            if (hasProtetedHabitats) {
              if (card.resourceType === CardResource.ANIMAL || card.resourceType === CardResource.MICROBE) {
                continue;
              }
            }
            if (holds(card)) {
              resourceCards.push(card);
            }
          }
        }
      }
    }
    return resourceCards;
  }

  /**
   * Cards of the same resource type that are RELEVANT to this removal but can't
   * be picked right now — shown disabled with a reason. Only meaningful for a
   * specific `resourceType` (the "cards that can hold X" pool). All cards here
   * are played/tableau cards (public), so there's no privacy concern.
   */
  public static getUnavailableTargetCards(
    player: IPlayer,
    resourceType: CardResource | undefined,
    source: Source,
    available: ReadonlyArray<ICard>,
    minimum: number = 1,
  ): Array<{card: ICard, reason: string}> {
    if (resourceType === undefined) {
      return [];
    }
    // The holders the floor alone keeps out — everything else not available is empty or protected.
    const belowFloor = minimum > 1 ? RemoveResourcesFromCard.getAvailableTargetCards(player, resourceType, source, 1) : [];
    const result: Array<{card: ICard, reason: string}> = [];
    for (const p of player.game.players) {
      if (p === player ? source === 'opponents' : source === 'self') {
        continue;
      }
      for (const card of p.getResourceCards(resourceType)) {
        if (available.includes(card)) {
          continue;
        }
        result.push({
          card,
          reason: card.resourceCount === 0 ? 'No resources on this card' :
            belowFloor.includes(card) ? 'Not enough resources on this card' : 'Card resources are protected',
        });
      }
    }
    return result;
  }
}
