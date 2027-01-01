/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE MID-GAME PRELUDE PICK (P91 WG Project) — the two readings the deck pick's `play` mode needs, and nothing else:
 *
 *  · does a candidate BURN? — the server's order-aware verdict (`CardModel.preludeOutlook`, stamped by
 *    `SelectCard.toModel` on the pick): anything but `playable` fizzles when played now (the server's `canPlay ===
 *    false → fizzle`). Never re-derived — the verdict IS the rule's answer;
 *  · what does a candidate PAY on its play? — the server's own play preview (`card-play-preview` serves the live
 *    pick's candidates), extracted exactly as the start's deployment does, for the hero's reward beat.
 */
import {CardName} from '@/common/cards/CardName';
import {PreludeOutlook} from '@/common/cards/PreludeOutlook';
import {ActionPreview, ActionPreviewBranch} from '@/common/models/ActionPreviewModel';
import {paths} from '@/common/app/paths';
import {apiUrl} from '@/client/utils/runtimeConfig';
import {fetchPreview} from '@/client/utils/previewFetch';
import {extractPlayRewards, railRowKey, ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {getCard} from '@/client/cards/ClientCardManifest';
import type {PublicPlayerModel} from '@/common/models/PlayerModel';
import type {RailReward} from '@/client/console/resourceTransfer/railReward';
import {besideMoves, playRailReward, startPlaySpendReward} from '@/client/console/consoleActionCommit';

/** The deck object's «РАЗЫГРАНО» seat — the played prelude's landing place and its reward place. */
export const PRELUDE_SEAT_SELECTOR = '.con-deckpick [data-prelude-played-seat]';

/** A candidate the server says cannot resolve now burns for 15 M€ (an absent verdict is no claim either way). */
export function preludePickBurns(outlook: PreludeOutlook | undefined): boolean {
  return outlook !== undefined && outlook.state !== 'playable';
}

/**
 * A CANDIDATE of a «draw N, play 1» pick (PL-1468 — the START's Valley Trust / New Partner, read with the same reader
 * as the mid-game pick) is played NOW or not at all: there is no «play another prelude first» for a card that is
 * discarded the moment the pick is answered. Any verdict but `playable` is therefore FINAL — the risk stage of the
 * deployment reads it as «no effect» (the burn), never as advice to wait.
 */
export function candidateOutlook(outlook: PreludeOutlook | undefined): PreludeOutlook | undefined {
  if (outlook === undefined || outlook.state === 'playable') {
    return undefined;
  }
  // The card's own named cause rides along (P59 — the seat at the floor): a burn is never told without it.
  const reason = outlook.state === 'noEffect' ? outlook.reason : undefined;
  return {state: 'noEffect', need: outlook.need, ...(reason !== undefined ? {reason} : {})};
}

/**
 * The stock / production gains a candidate's play pays — the beat flies them off the landed card's printed icons.
 * A card-resource gain needs a host the pick never chose, so it stays with the ordinary commit (the start's rule).
 */
export async function preludePickRewards(viewerId: string, card: CardName): Promise<ReadonlyArray<ResourceTransferSpec> | undefined> {
  return preludeRewardsOf(card, await preludePickPreview(viewerId, card), 0);
}

/** The candidate's play preview (the server's `card-play-preview` over the live pick) — its branches feed the «ВАРИАНТ» step. */
export function preludePickPreview(viewerId: string, card: CardName): Promise<ActionPreview | undefined> {
  if (typeof fetch !== 'function') {
    return Promise.resolve(undefined);
  }
  const url = apiUrl(paths.API_CARD_PLAY_PREVIEW) + '?id=' + encodeURIComponent(viewerId) + '&card=' + encodeURIComponent(card);
  return fetchPreview<ActionPreview>(url);
}

/**
 * The rewards of ONE branch of the play — branch 0 for a prelude with no choice, the CHOSEN one once the «ВАРИАНТ»
 * step answered (P44 · ledger EQ: the pick used to read branch 0 whatever the player chose).
 */
export function preludeRewardsOf(card: CardName, preview: ActionPreview | undefined, position: number,
  stepResponses: Readonly<Record<number, unknown>> = {}): ReadonlyArray<ResourceTransferSpec> | undefined {
  const branch = preview?.branches?.[position] ?? preview?.branches?.[0];
  if (branch === undefined) {
    return undefined;
  }
  return extractPlayRewards({
    cardName: card,
    effects: branch.effects,
    steps: branch.steps,
    // A resource pre-step's answer (P50 · FC) — the «?» flies as the chosen resource.
    stepResponses,
  }).filter((spec) => spec.channel !== 'card-resource');
}

/** What of the seat decides whether a printed price is TAKEN with the play, or asked after it (`SelectPaymentDeferred`). */
export type PreludePayer = Pick<PublicPlayerModel, 'canUseHeatAsMegaCredits' | 'canUseTitaniumAsMegacredits' | 'heat' | 'titanium'>;

/**
 * «PAY N M€» PRINTED ON A PRELUDE (Huge Asteroid's 5, Galilean Mining's 5, Business Empire's 6), taken in the very answer that plays it — from
 * the start's queue and from a pick alike. The server's preview does not say it — it is charged by the card's own play, outside its behavior — so it is read off the card. 0 — the
 * card asks nothing, or the seat has another currency for it and the server will ask how (a question of its own, later).
 */
export function preludePrintedPrice(card: CardName, payer: PreludePayer | undefined, paid?: Readonly<Record<string, number | undefined>>): number {
  const price = -(getCard(card)?.startingMegaCredits ?? 0);
  const otherwise = payer === undefined ||
    (payer.canUseHeatAsMegaCredits && payer.heat - (paid?.heat ?? 0) > 0) || (payer.canUseTitaniumAsMegacredits && payer.titanium - (paid?.titanium ?? 0) > 0);
  return price > 0 && !otherwise ? price : 0;
}

/**
 * THE RAIL HALF OF A START PLAY — its ratings and the table's answers, checked beside the play's printed price. A price the preview does not say is a move of the
 * same answer all the same: Aquifer Turbines took its 3 M€, the corporation's +1 waited behind the ocean, and the row read «expected +1, applied −3» (#414).
 */
export function preludeRailOf(branch: ActionPreviewBranch, printed: number, answers: ReadonlyArray<ResourceTransferSpec>): RailReward | undefined {
  const said = branch.effects.some((effect) => effect.direction === 'cost' && effect.icon === 'megacredits');
  return besideMoves(playRailReward(branch, branch.effects, {}, {}, undefined, answers, {startHost: true}),
    printed > 0 && !said ? {[railRowKey({channel: 'stock', resource: 'megacredits'})]: -printed} : {});
}

/**
 * THE PRELUDE'S OWN PRICE as the hero flies it: off the rail into the card before the card's result, checked against the two views with what the
 * card brings on the same row known. A price its preview states (Industrial Complex) is the preview's. Undefined — nothing to fly.
 */
export function preludeSpendsOf(card: CardName, preview: ActionPreview | undefined, position: number, printed: number,
  rewards: ReadonlyArray<ResourceTransferSpec> = [], stepResponses: Readonly<Record<number, unknown>> = {},
  answers: ReadonlyArray<ResourceTransferSpec> = []): RailReward | undefined {
  const told = startPlaySpendReward(card, preview?.branches?.[position] ?? preview?.branches?.[0], stepResponses, answers);
  if (printed === 0 || told?.cause.some((spec) => spec.resource === 'megacredits') === true) {
    return told;
  }
  const known: Record<string, number> = {...told?.known};
  if (told === undefined) {
    for (const spec of rewards) {
      if (spec.channel === 'stock') {
        const row = railRowKey(spec);
        known[row] = (known[row] ?? 0) + (spec.direction === 'loss' ? -spec.amount : spec.amount);
      }
    }
  }
  return {
    cause: [...(told?.cause ?? []), {channel: 'stock', resource: 'megacredits', amount: printed, direction: 'loss'}], reactions: [], known,
    ...(answers.length > 0 ? {tableAnswers: answers} : {}),
  };
}
