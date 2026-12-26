import {ChoiceContext, ChoiceContextSource} from '../../common/models/PlayerInputModel';
import {CardType} from '../../common/cards/CardType';
import {CardName} from '../../common/cards/CardName';
import {Message} from '../../common/logs/Message';
import {SpaceId} from '../../common/Types';
import {SpaceBonus} from '../../common/boards/SpaceBonus';
import {ICard} from '../cards/ICard';

/**
 * Factory helpers for the OPTIONAL `ChoiceContext` attached to a top-level choice
 * prompt (see `BasePlayerInput.markChoiceContext`). They keep card code terse and
 * CO-LOCATED: a card describes WHO asks (`this`) and WHY (the trigger) and the
 * helper produces the structured context the premium client (ContextualChoiceContent)
 * renders as a contextual modal — source-card preview + trigger line + rich options.
 *
 * Everything is optional + backward-compatible: a prompt without it renders via
 * the existing ModernOptionPicker.
 *
 * The `trigger` string is an English i18n key (translated client-side); add new
 * keys to `src/locales/<lang>/ui.json`.
 */

/**
 * A choice produced by a CARD or CORPORATION (the common case). The source kind
 * is derived from the card's type, so a corporation reads "Корпорация" and a
 * project/active card reads "Карта". `trigger` explains why the choice appeared
 * (e.g. "A science tag was played."); `mode` tunes the kicker/accent.
 */
export function cardEffect(card: ICard, trigger?: string | Message, mode: ChoiceContext['mode'] = 'optional-effect'): ChoiceContext {
  return {
    source: {
      kind: card.type === CardType.CORPORATION ? 'corporation' : 'card',
      card: card.name,
    },
    trigger,
    mode,
  };
}

/** A choice produced by a card/corp that targets an OPPONENT (steal / remove). */
export function attackEffect(card: ICard, trigger?: string | Message): ChoiceContext {
  return cardEffect(card, trigger, 'attack');
}

/** A choice that picks between two real effects of a card (no skip). */
export function effectChoice(card: ICard, trigger?: string | Message): ChoiceContext {
  return cardEffect(card, trigger, 'effect-choice');
}

/**
 * A choice produced by a non-card source (a colony bonus, a standard project, or
 * a game-system rule) — no source card to preview, only the kind chip + trigger.
 */
export function systemChoice(kind: 'standardProject' | 'colony' | 'system', trigger?: string | Message, mode?: ChoiceContext['mode']): ChoiceContext {
  return {source: {kind}, trigger, mode};
}

/**
 * A choice the HYDRONETWORK asks: a subsystem of the board — sourced to the system, never to the internal card that carries it (the player is
 * not to know of one) — by its own name, so the console says who asks and not «game rule».
 */
export function hydronetworkChoice(trigger: string | Message): ChoiceContext {
  return {source: {kind: 'system', name: 'Mars Hydronetwork'}, trigger, mode: 'effect-choice'};
}

/** A choice produced by a specific named card the caller knows by name (when the
 *  ICard instance isn't on hand, e.g. inside a shared deferred action). */
export function namedCardEffect(card: CardName, isCorporation: boolean, trigger?: string | Message, mode: ChoiceContext['mode'] = 'optional-effect'): ChoiceContext {
  return {source: {kind: isCorporation ? 'corporation' : 'card', card}, trigger, mode};
}

/*
 * ── The SOURCE half, for SHARED deferred actions ─────────────────────────────
 *
 * A card-specific prompt describes itself with `cardEffect(...)` above. A
 * SHARED helper (`AddResourcesToCard`, `RemoveResourcesFromCard`,
 * `SelectPaymentDeferred`, …) is different: it is reused by dozens of cards and
 * only ever learns WHO caused it from the caller, so it carries a bare
 * `ChoiceContextSource` and supplies the trigger/mode itself.
 *
 * The option is named `cause` on every one of those helpers — deliberately NOT
 * `source`, which `RemoveResourcesFromCard` already uses for "take from whom"
 * (self / opponents / all). One name, one meaning, no upstream rename.
 */

/** The card (or corporation) that caused a prompt a shared helper builds. */
/**
 * THE QUESTION'S PLACE IN ITS SERIES (PC04 — `ChoiceContext.series`): the `index`-th (1-based) of `of` equal questions
 * one play asks (a card's question per tag). A lone question (`of` ≤ 1) carries nothing — the ONE writer of the field,
 * shared by every card whose question repeats per unit (Ecotec, Viral Enhancers).
 */
export function inSeries(context: ChoiceContext, index: number, of: number): ChoiceContext {
  return of > 1 ? {...context, series: {index, of}} : context;
}

export function cardSource(card: ICard): ChoiceContextSource {
  return {kind: card.type === CardType.CORPORATION ? 'corporation' : 'card', card: card.name};
}

/** The same, when only the NAME is on hand. */
export function namedCardSource(card: CardName, isCorporation = false): ChoiceContextSource {
  return {kind: isCorporation ? 'corporation' : 'card', card};
}

/** A COLONY that caused a prompt — no card to show, so it names itself instead
 *  («КОЛОНИЯ · Ганимед») rather than leaving the player with a bare list.
 *  `via` is the CARD that pays this colony's bonus outside a trade («gain all
 *  your colony bonuses» — Habitat Science, Productive Outpost): the question
 *  is still the colony's, and the workspace the card was pressed in owns it. */
export function colonySource(name: string | Message, via?: CardName): ChoiceContextSource {
  return via === undefined ? {kind: 'colony', name} : {kind: 'colony', name, via};
}

/**
 * A BOARD CELL's printed placement bonus that caused a prompt («the microbe of
 * this cell — on which card?»): no card to show, so it names the cell and the
 * bonus it prints (`name` — an i18n key) — the dock reads «КЛЕТКА · ‹бонус›»
 * and the console lights the cell. TR53 iteration, 2026-10-15: the printed
 * card-resource bonuses of Amazonis Planitia / Arabia Terra asked with NO
 * source at all.
 */
/** The name a cell's PRINTED placement bonus gives its own prompt (the dock: «КЛЕТКА · Бонус размещения»). */
export const PLACEMENT_BONUS_SOURCE_NAME = 'Placement bonus';

export function spaceSource(space: SpaceId, name?: string | Message, bonus?: ReadonlyArray<SpaceBonus>): ChoiceContextSource {
  return {
    kind: 'space',
    space,
    ...(name === undefined ? {} : {name}),
    ...(bonus === undefined || bonus.length === 0 ? {} : {bonus: [...bonus]}),
  };
}
