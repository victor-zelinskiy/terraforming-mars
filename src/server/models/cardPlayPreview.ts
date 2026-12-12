import {CanAffordOptions, IPlayer} from '../IPlayer';
import {ICard} from '../cards/ICard';
import {CardName} from '../../common/cards/CardName';
import {isICorporationCard} from '../cards/corporation/ICorporationCard';
import {isPreludeCard} from '../cards/prelude/IPreludeCard';
import {isIProjectCard} from '../cards/IProjectCard';
import {SelectCard} from '../inputs/SelectCard';
import {Behavior} from '../behavior/Behavior';
import {CardType} from '../../common/cards/CardType';
import {Resource} from '../../common/Resource';
import {ActionEffect, ActionPreview, ActionPreviewBranch, ActionPreviewStep} from '../../common/models/ActionPreviewModel';
import {deriveOrBranches, effectsForBehavior, stepsForBehavior, withImpliedRatings} from './actionPreview';
import {withPreselectAddresses} from './preselectAddresses';
import {withVenusBonusSteps} from './venusBonusSteps';
import {withDivertedTerraforming} from './divertedTerraforming';
import {withVetoedRating} from './vetoedRating';
import {withSkippedRating} from './skippedRating';
import {attachStagedPlacement, stagedPlacementForBehavior} from './stagedBehaviorPlacement';
import {cardResourceIcon, DOUBLE_DOWN_NO_RESOURCES_NOTE, warningNote} from '../cards/actionPreviews';

/**
 * READ-ONLY preview of PLAYING a project card — the analog of `actionPreview`
 * (`src/server/models/actionPreview.ts`) but for a card's ON-PLAY behavior
 * (`card.behavior`) instead of its repeatable action (`card.actionBehavior`). It
 * lets the play modal (`HandCardPaymentContent.vue`) show the on-play effects
 * (resource / production / global-parameter / TR / draw chips) and host the
 * interactive target choices BEFORE the card is submitted, then submit the play
 * + the choices as ONE batch request (no follow-up modal spam).
 *
 * Strategy mirrors actionPreview's bespoke → declarative → dynamic split:
 *   1. BESPOKE cards supply it via the co-located `ICard.cardPlayPreview?(player)`
 *      hook (built from the shared `actionPreviews.ts` builders).
 *   2. DECLARATIVE cards auto-derive from `card.behavior` using the SAME generic
 *      `effectsForBehavior` / `stepsForBehavior` walkers the action preview uses
 *      (no parallel system).
 *   3. Otherwise (a bespoke `bespokePlay` with no hook and no behavior) → a single
 *      confirm-only branch; the card's own prompts ride the post-batch follow-up
 *      routing (the existing premium modal / PlacementBanner / overlay surfaces).
 *
 * NOTHING here mutates game state. It never calls `Executor.execute`/`canExecute`
 * — only read-only checks + pure model construction (each step uses a deferred
 * action's read-only `previewSelect*`).
 *
 * `card` is a plain `ICard`: everything read here (the hook / type / card
 * resource / behavior) lives on ICard, and the generic walkers take ICard —
 * so a PRELUDE previews through the exact same path as a project card (the
 * route decides WHICH cards may be previewed).
 */
/**
 * WHICH of the player's OWN cards may be previewed right now (the route's
 * gate — kept here so it is unit-testable alongside the preview itself):
 *  - a currently PLAYABLE project card (hand + Self-replicating Robots hosts);
 *  - a PRELUDE in the player's own prelude hand;
 *  - a PRELUDE OFFERED BY THE LIVE PROMPT (the drew-N pick — New Partner /
 *    Valley Trust: freshly drawn preludes live ONLY inside the `preludeSelection`
 *    prompt, never in `preludeCardsInHand`, so the prompt is the only handle);
 *  - the CHOSEN but not-yet-played corporation (the deferred `corporationPlay`
 *    window — it lives in `pickedCorporationCard`, not the hand/tableau);
 *  - a corporation OFFERED BY THE LIVE PROMPT (Merger's `corporationSelection`:
 *    its dealt corps are local to Merger's `bespokePlay`, so the prompt the
 *    server is showing this player is the only honest handle on them).
 * Everything else → undefined (the route answers notFound). Read-only.
 */
export function previewableCard(player: IPlayer, name: CardName): ICard | undefined {
  const playable = player.getPlayableCards().find((c) => c.name === name);
  if (playable !== undefined && isIProjectCard(playable)) {
    return playable;
  }
  const prelude = player.preludeCardsInHand.find((c) => c.name === name);
  if (prelude !== undefined) {
    return prelude;
  }
  const picked = player.pickedCorporationCard;
  if (picked?.name === name) {
    // (The handle stays set after the corporation's play — a corporation that already stands has no play: see below.)
    return player.tableau.has(name) ? undefined : picked;
  }
  return offeredPrelude(player, name) ?? offeredCorporation(player, name);
}

/**
 * A prelude offered by the player's own live `preludeSelection` prompt. The
 * drew-N pick (New Partner / Valley Trust) deals its candidates straight from
 * the prelude deck into the `SelectCard` — they are in NEITHER
 * `preludeCardsInHand` NOR the tableau, so without this branch the console's
 * start scene asked for a preview it could never get (a 404 per candidate, and
 * the press silently lost its premium reward beat). Mirrors
 * `offeredCorporation`: gated on the explicit marker + the card type, so an
 * arbitrary prompt's cards can never be previewed through it. Double Down's
 * 'copy' candidates resolve too — they are the player's own played preludes, and
 * a read-only preview of one is truthful.
 */
function offeredPrelude(player: IPlayer, name: CardName): ICard | undefined {
  const waitingFor = player.getWaitingFor();
  // …or the MID-GAME pick (P91 WG Project — the deck pick in `play` mode): the same candidates, the same honesty.
  const offers = waitingFor instanceof SelectCard &&
    (waitingFor.startGamePrompt?.kind === 'preludeSelection' || waitingFor.deckPickPrompt?.mode === 'play');
  if (!offers) {
    return undefined;
  }
  const card = (waitingFor.cards as ReadonlyArray<ICard>).find((c) => c.name === name);
  return card !== undefined && isPreludeCard(card) ? card : undefined;
}

/** A corporation offered by the player's own live `corporationSelection`
 *  prompt (Merger) — or by the campaign's `corporationMerge` press. Gated on
 *  the explicit marker + the corporation type, so an arbitrary prompt's cards
 *  can never be previewed through it.
 *
 *  A CORPORATION THAT ALREADY STANDS IN THE TABLEAU HAS NO PLAY TO PREVIEW. The
 *  campaign's RECOVERY merge (a reload between a merge's answer and its fee —
 *  `campaignSetupResumeInput`) re-asks the same marked prompt on the
 *  corporation it has already merged, and that press replays nothing: a preview
 *  of it told the start scene a draw and a reward beat the server never makes
 *  (FREEZE ZERO stage 8 — a seat for a card that never came, +54 M€ held off
 *  the rail). */
function offeredCorporation(player: IPlayer, name: CardName): ICard | undefined {
  const waitingFor = player.getWaitingFor();
  // …or Merger played mid-game (P91): the same pick, named by Merger instead of the start marker.
  // …or THE CAMPAIGN MERGE (FREEZE ZERO stage 8 — box game 3021): its press plays the corporation exactly like a
  // corporation play — the start scene asks this preview so the play's draw is declared at the press. A lineage
  // corporation re-deployed in missions 3–4 is built for its prompt alone (`campaignAdditionalCorps`): in neither the
  // hand nor `pickedCorporationCard`, the live prompt is its one handle.
  const kind = waitingFor instanceof SelectCard ? waitingFor.startGamePrompt?.kind : undefined;
  const offers = waitingFor instanceof SelectCard &&
    (kind === 'corporationSelection' || kind === 'corporationMerge' || waitingFor.choiceContext?.source.card === CardName.MERGER);
  if (!offers) {
    return undefined;
  }
  const card = (waitingFor.cards as ReadonlyArray<ICard>).find((c) => c.name === name);
  return card !== undefined && isICorporationCard(card) && !player.tableau.has(name) ? card : undefined;
}

export function cardPlayPreview(player: IPlayer, card: ICard): ActionPreview {
  // The door's exit passes, in order (hook or declaration alike): a replacing law strikes the printed units and
  // pre-collects the «where» (`divertedTerraforming.ts`, RX35 — the played card is a holder of its own data), a scale
  // step's own rating stated after the scale (PL-147; none for a struck chip), the rating veto striking every rating
  // the funnel will refuse (`vetoedRating.ts`, RX42 — right after the ratings are all stated), a card's skip splitting
  // the first rating the law let through (`skippedRating.ts`, P57), and every step
  // addressed to its own prompt (the pre-select law, `preselectAddresses.ts`) — the Venus bonus a step earns pre-selected
  // beside them, the played card a holder of its wild (`venusBonusSteps.ts`, P89 · EK).
  return withPreselectAddresses(withVenusBonusSteps(player,
    withSkippedRating(player, withVetoedRating(player, withImpliedRatings(withDivertedTerraforming(player, cardPlayPreviewOf(player, card), card)))), card));
}

function cardPlayPreviewOf(player: IPlayer, card: ICard): ActionPreview {
  const preview = card.cardPlayPreview !== undefined ? card.cardPlayPreview(player) : declarativeCardPlayPreview(player, card);
  return isDoubleDownCopy(player, card) ? withoutOwnResources(card, preview) : preview;
}

/**
 * A COPY of a prelude already in play (Double Down): its effects run once more, the card is not PLAYED — nobody answers
 * it — and nothing is added to the card itself (`Executor`, the printed ruling). The composer promised «+6 science» and
 * the card's own «when you play…» for a press that brought neither.
 */
export function isDoubleDownCopy(player: IPlayer, card: ICard): boolean {
  return player.game.inDoubleDown && isPreludeCard(card) && player.tableau.has(card.name);
}

/** The copy's own pool leaves the chips and stands as the named loss — the engine's own sentence (`ineffectiveDoubleDown`). */
function withoutOwnResources(card: ICard, preview: ActionPreview): ActionPreview {
  if (card.behavior?.addResources === undefined || card.resourceType === undefined) {
    return preview;
  }
  const icon = cardResourceIcon(card.resourceType);
  const own = (effect: ActionEffect): boolean => effect.direction === 'gain' && effect.note === 'on this card' && effect.icon === icon;
  return {...preview, branches: preview.branches.map((branch) => {
    const lost = branch.effects.find(own);
    return lost === undefined ? branch : {
      ...branch,
      effects: branch.effects.filter((effect) => !own(effect)),
      steps: [...branch.steps, warningNote(DOUBLE_DOWN_NO_RESOURCES_NOTE, {skipped: {label: 'Add resources to this card', effect: {direction: 'gain', icon, amount: lost.amount}}})],
    };
  })};
}

/**
 * THE DECLARATIVE DOOR, exported — the preview a card's `behavior` derives
 * (the chips, the pre-collected steps, the staged placement), the way the
 * route builds it for a card WITHOUT a hook. A card whose play has a bespoke
 * TAIL beyond its declaration (Turmoil Redux TR47 Ecological Experiment —
 * «THEN decrease each Mars global parameter…») calls this from its own
 * `cardPlayPreview` and APPENDS to the branch it returns, so the first half
 * of its formula is never rewritten by hand and the guards that cover a
 * declaration (`cardPlayReplayCoverage`, `stagedPlacementParity`) keep
 * covering it. Read-only. The route's exit passes (`withImpliedRatings`,
 * `withPreselectAddresses`) run on the hook's result as on any.
 */
export function declarativeCardPlayPreview(player: IPlayer, card: ICard): ActionPreview {
  const base = {
    card: card.name,
    isCorporation: card.type === CardType.CORPORATION,
    cardResource: card.resourceType !== undefined ? {type: card.resourceType, count: card.resourceCount} : undefined,
  };

  // A CORPORATION's starting M€ are applied by `playCorporationCard` OUTSIDE
  // its behavior (`megaCredits += startingMegaCredits`), so the generic walker
  // can't see them — they are prepended here. Without this the corporation's
  // single biggest on-play gain would be missing from its preview.
  const startingEffects = corporationStartingEffects(player, card);

  const behavior = card.behavior;
  if (behavior !== undefined) {
    const branches = deriveCardPlayBranches(player, card, behavior);
    return {...base, kind: 'declarative', branches: withStartingEffects(branches, startingEffects)};
  }

  if (startingEffects.length > 0) {
    // A corporation whose only computable on-play result is its starting M€
    // (its rule text is a passive effect / a first action — neither is a play
    // reward). Still declarative: the chip is exact.
    return {
      ...base,
      kind: 'declarative',
      branches: [{index: -1, title: '', available: true, renderKeys: [], effects: startingEffects, steps: []}],
    };
  }

  // Bespoke `bespokePlay` with no hook: a single confirm-only branch. Whatever
  // prompts the card produces flow through the existing post-batch routing.
  return {
    ...base,
    kind: 'dynamic',
    branches: [{index: -1, title: '', available: true, renderKeys: [], effects: [], steps: []}],
  };
}

/** The corporation's starting M€ as a gain chip (empty for every other card,
 *  and for a corp that starts at 0 M€). Read-only. */
function corporationStartingEffects(player: IPlayer, card: ICard): ReadonlyArray<ActionEffect> {
  if (!isICorporationCard(card) || card.startingMegaCredits <= 0) {
    return [];
  }
  const current = player.megaCredits;
  return [{
    direction: 'gain',
    icon: Resource.MEGACREDITS,
    amount: card.startingMegaCredits,
    current,
    resulting: current + card.startingMegaCredits,
  }];
}

/** Prepend the starting chips to every branch (a corp's starting M€ are paid
 *  whichever on-play branch it takes). */
function withStartingEffects(
  branches: ReadonlyArray<ActionPreviewBranch>,
  startingEffects: ReadonlyArray<ActionEffect>,
): ReadonlyArray<ActionPreviewBranch> {
  if (startingEffects.length === 0) {
    return branches;
  }
  return branches.map((b) => ({...b, effects: [...startingEffects, ...b.effects]}));
}

function deriveCardPlayBranches(player: IPlayer, card: ICard, behavior: Behavior): ReadonlyArray<ActionPreviewBranch> {
  // On-play `behavior.or` → the shared derivation (`deriveOrBranches` — one
  // branch per sub-behavior, runtime indices among the executable ones, the
  // keys beside the choice on every branch, the optional choice's general
  // branch); the live path defers an OrOptions after play. Only the steps
  // differ from the action twin: a play branch carries its staged placement.
  const orBranches = deriveOrBranches(player, card, behavior,
    (b) => withStagedPlacement(player, card, b, stepsForBehavior(player, card, b)));
  if (orBranches !== undefined) {
    return orBranches;
  }

  // The common case: the whole on-play behavior is ONE branch (no pick). The card
  // is already in getPlayableCards() (the route gate), so it's available; the
  // play itself is response[0], assembled client-side (not part of this preview).
  return [{
    index: -1,
    title: '',
    available: true,
    renderKeys: [],
    effects: effectsForBehavior(player, card, behavior),
    steps: withStagedPlacement(player, card, behavior, stepsForBehavior(player, card, behavior)),
  }];
}

/**
 * STAGED PLAY enrichment for a DECLARATIVE play branch: compute the staged
 * board payload for the branch's FIRST Mars placement and attach it to that
 * step's `boardPlacement` entry (see `StagedPlacementModel`). Bespoke cards
 * attach theirs through `actionPreviews.placementPreview({staged})` — this
 * walker never sees them. Read-only.
 *
 * The derivation MIRRORS `Executor.execute`'s placement block (the fixed
 * ocean → city → greenery → tile order and the exact `Place*Tile` args) — the
 * same mirroring contract `stepsForBehavior` already carries, guarded by
 * `tests/boards/stagedPlacementParity.spec.ts`. Deliberate exclusions:
 *   - a colony-coupled play (`colonies.buildColony`) — the colony prompt comes
 *     FIRST at runtime (BUILD_COLONY < PLACE_OCEAN_TILE), so the cell cannot
 *     honestly be the play's last step; it stays a follow-up (v1);
 *   - oceans while `canAddOcean()` is false — the runtime placement silently
 *     skips, so the play produces no placement prompt at all;
 *   - a fixed off-grid `city.space` — placed without any prompt (D3).
 */
export function withStagedPlacement(
  player: IPlayer,
  card: ICard,
  behavior: Behavior,
  steps: ReadonlyArray<ActionPreviewStep>,
): ReadonlyArray<ActionPreviewStep> {
  // The UNPAID card's own price competes with an Ares cell's cost — the play folds it into the legal set.
  return attachStagedPlacement(steps, stagedPlacementForBehavior(player, card, behavior, priceBeforeTile(player, card)));
}

/**
 * WHAT A PLAY TAKES BEFORE ITS TILE IS ASKED — the unpaid card's own plan; a prelude's printed bill (`PreludeCard.payPrice`).
 * The one reading of the composer's staged cells and of the dossier's request for one of them. `undefined` — nothing.
 */
export function priceBeforeTile(player: IPlayer, card: ICard): CanAffordOptions | undefined {
  if (isPreludeCard(card)) {
    return card.startingMegaCredits < 0 ? {cost: -card.startingMegaCredits} : undefined;
  }
  return isIProjectCard(card) ? player.affordOptionsForCard(card) : undefined;
}
