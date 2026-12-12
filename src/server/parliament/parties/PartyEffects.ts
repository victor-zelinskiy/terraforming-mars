/*
 * THE SIX REDUX PARTY EFFECTS (rulebook pp.3–5).
 *
 * A party effect is a full citizen of the effect framework: it has a source
 * (`{kind: 'party', name, owner}`), a printed graphic (render data, exported
 * to `genfiles/parliament.json` for the face and the inspect panels), rule
 * text keys, and — for four parties — an ACTION with the commit contract of
 * every other action in this fork: the prompt the action menu nests changes
 * NOTHING until it is answered, and the answer is the commit.
 *
 * Passive hooks are invoked by `ParliamentHandler` from the engine's own
 * mutation points; access is checked at the moment of the hook, so a passive
 * works in any phase where its condition holds (project decision Q7) while the
 * World Government keeps its existing exclusions (no TR in `Phase.SOLAR`, so
 * the Greens' hook never sees WGT).
 */
import {CardRenderer} from '../../cards/render/CardRenderer';
import {ICardRenderRoot} from '../../../common/cards/render/Types';
import {Size} from '../../../common/cards/render/Size';
import {PartyName} from '../../../common/turmoil/PartyName';
import {Resource} from '../../../common/Resource';
import {CardResource} from '../../../common/CardResource';
import {Tag} from '../../../common/cards/Tag';
import {Units} from '../../../common/Units';
import {Message} from '../../../common/logs/Message';
import {message} from '../../logs/MessageBuilder';
import {IPlayer} from '../../IPlayer';
import {PlayerInput} from '../../PlayerInput';
import {OrOptions} from '../../inputs/OrOptions';
import {AndOptions} from '../../inputs/AndOptions';
import {SelectOption} from '../../inputs/SelectOption';
import {SelectCard} from '../../inputs/SelectCard';
import {ICard} from '../../cards/ICard';
import {IProjectCard} from '../../cards/IProjectCard';
import {ActionEffect} from '../../../common/models/ActionPreviewModel';
import {PartyActionPromptMeta} from '../../../common/models/PlayerInputModel';
import {drawGain, productionChange} from '../../cards/actionPreviews';
import {PARTY_ACTION_USES_PER_GENERATION, PartyActionId, ReduxParty} from '../../../common/parliament/ParliamentTypes';
import {PartyReaction, PartyTileAnswer} from '../../../common/parliament/partyReactions';
import {IClientPartyEffect} from '../../../common/parliament/IClientResolution';
import {InputError} from '../../inputs/InputError';
import {Space} from '../../boards/Space';
import {Board} from '../../boards/Board';
import {SpaceType} from '../../../common/boards/SpaceType';
import {EventSource} from '../../../common/events/EventSource';
import type {Parliament} from '../Parliament';
import {digit} from '../../cards/Options';
import {ResourceYield, resourceToOwnCardChoice, resourceToOwnCardPreview, yieldsWithHolders} from '../resourceToOwnCard';

export type PartyActionAvailability = {available: true} | {available: false; reason: string | Message};

/** The scope every party mutation runs under — WHOSE access produced it. */
export function partySource(party: ReduxParty, player: IPlayer): EventSource {
  return {kind: 'party', name: party, owner: player.color};
}

export interface PartyEffectDefinition {
  party: ReduxParty;
  /**
   * English i18n keys. `rule` is the whole printed effect; `passive` / `action`
   * split it for the inspect panels; `summary` is the ONE short reading the
   * Parliament's government block prints under the ruling party's graphic —
   * the same mechanic in the fewest words (conditions, amounts and the
   * resource / production distinction kept; the limits and the controls are
   * not restated). The fullscreen keeps the full sentences.
   */
  text: {rule: string; passive?: string; action?: string; summary?: string};
  passiveRenderData: ICardRenderRoot;
  actionRenderData?: ICardRenderRoot;
  actionId?: PartyActionId;
  /**
   * The menu prompt's BEAT (`PartyActionPromptMeta.stage`), declared by the definition beside the prompt it builds:
   * `confirm` — the prompt is a bare commit (the answer IS the action — the Reds' draw); `choose` (default) — the
   * prompt asks a pick before the commit. Never derived from the party's name.
   */
  actionStage?: 'confirm' | 'choose';
  /**
   * The passive's reactions DECLARED (`partyReactions.ts`) — the same rule the
   * hooks below run, in a form a surface can state BEFORE it happens: the
   * personal forecast of a resolution that raises a production, a placement
   * dossier, a card's effect forecast. Every hook that answers a trigger the
   * vocabulary covers must have its twin here, or those surfaces go quiet
   * about a payout that will be made (the honesty law the effects framework
   * states for `ResolutionPassive.forecast`).
   */
  reactions?: ReadonlyArray<PartyReaction>;
  /**
   * The answer to a TILE placed on Mars, DECLARED (`PartyTileAnswer`) — the
   * numbers `onTilePlaced` pays by, so a law that grants the seats a city can
   * state the ruling party's answer beside it before the tile lands.
   */
  tileAnswer?: PartyTileAnswer;
  /** The passive hooks (access already verified by the caller). */
  onTerraformRatingGained?(player: IPlayer, steps: number): void;
  onProductionChanged?(player: IPlayer, resource: Resource, delta: number): void;
  onTilePlaced?(player: IPlayer, space: Space): void;
  wildTags?(player: IPlayer): number;
  /** The action's availability, ignoring uses (the parliament counts those). */
  canAct?(player: IPlayer): PartyActionAvailability;
  /**
   * Build the ONE prompt the action menu nests. Building it changes nothing;
   * answering it is the commit. `meta` is stamped on the prompt (and on the
   * prompts it nests) so the console reads the action from structure alone.
   */
  actionInput?(player: IPlayer, parliament: Parliament, meta: PartyActionPromptMeta): PlayerInput;
  /** Result chips for the workspace's action tile (`current → resulting` where the outcome is fixed). */
  preview?(player: IPlayer): ReadonlyArray<ActionEffect>;
}

const REDS_TAGS: ReadonlyArray<Tag> = [Tag.PLANT, Tag.MICROBE, Tag.ANIMAL];
/** The «why this prompt» line of both Reds prompts (the confirm and the discard) — their choice context's trigger. */
const REDS_TRIGGER = 'The Reds\' action';
export const REDS_MEGACREDITS_PER_TAG = 2;
export const GREENS_MEGACREDITS_PER_TR = 2;
export const SCIENTISTS_RESOURCES_PER_USE = 2;
export const SCIENTISTS_RESOURCE_KINDS: ReadonlyArray<CardResource> = [CardResource.DATA, CardResource.MICROBE];
/** The Scientists' printed outcomes — the shared «resource onto one of your cards» shape (`resourceToOwnCard.ts`). */
const SCIENTISTS_YIELDS: ReadonlyArray<ResourceYield> = SCIENTISTS_RESOURCE_KINDS.map((resource) => ({resource, amount: SCIENTISTS_RESOURCES_PER_USE}));

/** The resources the Industrialists may DECREASE right now (one step, within production minimums). */
export function industrialistsDecreasable(player: IPlayer): Array<Resource> {
  return (Object.values(Resource) as Array<Resource>).filter((resource) => player.production.canAdjust(Units.of({[resource]: -1})));
}

/** 2 M€ per plant / microbe / animal tag on the discarded cards (an event's printed tags count too). */
export function redsPayoutFor(cards: ReadonlyArray<ICard>): number {
  let tags = 0;
  for (const card of cards) {
    tags += card.tags.filter((tag) => REDS_TAGS.includes(tag)).length;
  }
  return tags * REDS_MEGACREDITS_PER_TAG;
}

const UNITY: PartyEffectDefinition = {
  party: PartyName.UNITY,
  actionId: 'unity-trade',
  text: {
    rule: 'Action: trade for free once per generation. You may advance the colony track 1 step first.',
    // The ACTION text states what the action DOES — ONCE, including the
    // track advance (no separate note restates it); its per-generation limit
    // is structural (`usesPerGeneration`) and every surface prints it beside
    // the live uses — a limit baked into the sentence reads twice.
    action: 'Trade with a colony for free. You may advance its track 1 step first.',
    summary: 'Trade with a colony for free. You may advance its track 1 step first.',
  },
  // An ACTION-ONLY party: the passive graphic is empty by design (the face and
  // the compact formula merge both roots), and the printed row is the
  // ACTION's — the one the action menu's tile draws, never a second drawing.
  passiveRenderData: CardRenderer.builder(() => {}),
  actionRenderData: CardRenderer.builder((b) => {
    b.action('Trade for free. You may advance the colony track 1 step first.', (ab) => ab.empty().startAction.trade().asterix());
  }),
  canAct(player) {
    const reason = player.colonies.tradeBlockedReason();
    return reason === undefined ? {available: true} : {available: false, reason};
  },
  // A FREE trade has no price to print: a «0 M€ trade fee» chip read «Будет списано −0» on every surface (the
  // owner's frame, 2026-10-24). The trade's own step names where the payment is asked — on the chosen colony.
  preview() {
    return [];
  },
};

const GREENS: PartyEffectDefinition = {
  party: PartyName.GREENS,
  text: {
    rule: 'Effect: gain 2 M€ per TR step you gain. When you raise your plant or heat production, raise your M€ production as many steps.',
    passive: '2 M€ per TR step you gain. Raising your plant or heat production raises your M€ production as many steps.',
    summary: '2 M€ per TR step you gain. Raising your plant or heat production raises your M€ production as many steps.',
  },
  passiveRenderData: CardRenderer.builder((b) => {
    b.effect(undefined, (eb) => eb.tr(1).startEffect.megacredits(2)).br;
    b.effect(undefined, (eb) => eb.production((pb) => pb.plants(1).slash().heat(1)).startEffect.production((pb) => pb.megacredits(1)));
  }),
  // The two hooks below, DECLARED — so a forecast can state the Greens' answer
  // before the change that triggers it (Climate Research's heat production).
  reactions: [
    {id: 'tr-megacredits', trigger: {kind: 'tr-gain'}, gain: {kind: 'stock', resource: Resource.MEGACREDITS}, per: GREENS_MEGACREDITS_PER_TR},
    {
      id: 'production-megacredits',
      trigger: {kind: 'production-gain', resources: [Resource.PLANTS, Resource.HEAT]},
      gain: {kind: 'production', resource: Resource.MEGACREDITS},
      per: 1,
    },
  ],
  onTerraformRatingGained(player, steps) {
    player.stock.add(Resource.MEGACREDITS, GREENS_MEGACREDITS_PER_TR * steps, {log: true, from: {partyName: PartyName.GREENS}});
  },
  onProductionChanged(player, resource, delta) {
    if ((resource === Resource.PLANTS || resource === Resource.HEAT) && delta > 0) {
      player.production.add(Resource.MEGACREDITS, delta, {log: true, from: {partyName: PartyName.GREENS}});
    }
  },
};

const SCIENTISTS: PartyEffectDefinition = {
  party: PartyName.SCIENTISTS,
  actionId: 'scientists-lab',
  text: {
    // The passive is stated as a RULE (what the effect grants), never as a
    // claim about the reader («you have…») — the inspector's «for you» block
    // is where access is read, and the two must not contradict each other.
    rule: 'Effect: +1 wild tag. Action: add 2 data or 2 microbes to one of your cards, once per generation.',
    passive: '+1 wild tag. It does not count for awards and VP.',
    action: 'Add 2 data or 2 microbes to one of your cards that can hold them.',
    summary: '+1 wild tag (not for awards or VP). Action: 2 data or 2 microbes onto one of your cards.',
  },
  // The wild tag is a TAG (the face's round tag holder) in the effect frame —
  // the game's own language for a permanent grant, not a «?» resource tile.
  // A STANDING MODIFIER: no cause, so the frame prints no colon (the premium
  // face draws an empty-cause effect as the modifier itself — «+ wild tag»),
  // never «: tag», which reads as a formula missing its condition.
  passiveRenderData: CardRenderer.builder((b) => {
    b.effect(undefined, (eb) => eb.empty().startEffect.plus().tag(Tag.WILD)).br;
  }),
  actionRenderData: CardRenderer.builder((b) => {
    b.action('Add 2 data or 2 microbes to one of your cards that can hold them.', (ab) => ab.empty().startAction.resource(CardResource.DATA, 2).asterix().slash().resource(CardResource.MICROBE, 2).asterix());
  }),
  wildTags() {
    return 1;
  },
  canAct(player) {
    const any = yieldsWithHolders(player, SCIENTISTS_YIELDS).length > 0;
    return any ? {available: true} : {available: false, reason: 'No card of yours can hold data or microbes'};
  },
  // The shared «resource onto one of your cards — the kind is a branch» prompt (Manufacturing Run RX37 asks the same).
  actionInput(player, parliament, meta) {
    return resourceToOwnCardChoice(player, SCIENTISTS_YIELDS, {
      title: 'Add 2 data or 2 microbes to a card',
      buttonLabel: 'Add',
      mark: (input) => input.markPartyActionPrompt(meta),
      source: {kind: 'party', party: PartyName.SCIENTISTS},
      trigger: 'The Scientists\' action',
      noHolder: 'No card can hold data or microbes',
      give: (card, outcome) => runPartyAction(player, parliament, PartyName.SCIENTISTS, () => {
        player.addResourceTo(card, {qty: outcome.amount, log: true, from: {partyName: PartyName.SCIENTISTS}});
      }),
    });
  },
  preview() {
    return resourceToOwnCardPreview(SCIENTISTS_YIELDS);
  },
};

/** Mars First's answer to a tile on Mars: 1 steel, and a card more for a city — the hook pays exactly this. */
const MARS_FIRST_TILE_ANSWER: PartyTileAnswer = {perTile: {resource: Resource.STEEL, amount: 1}, cityCards: 1};

const MARS_FIRST: PartyEffectDefinition = {
  party: PartyName.MARS,
  text: {
    rule: 'Effect: gain 1 steel per tile you place on Mars. A city tile also draws 1 card.',
    passive: 'Gain 1 steel whenever you place a tile on Mars. If it is a city tile, also draw 1 card.',
    summary: '1 steel for each tile you place on Mars; a city also draws 1 card.',
  },
  // ONE trigger, ONE extra: any tile on Mars pays the steel; a city ADDS a
  // card on top of it («+ card»). The second row must never restate the steel,
  // or the face reads as two triggers paying two steel for a city.
  passiveRenderData: CardRenderer.builder((b) => {
    b.effect(undefined, (eb) => eb.emptyTile('normal', {size: Size.SMALL}).asterix().startEffect.steel(1)).br;
    b.effect(undefined, (eb) => eb.city({size: Size.SMALL}).asterix().startEffect.plus().cards(1));
  }),
  // The hook below, DECLARED — so a law that grants the seats a city states Mars First's answer beside it.
  tileAnswer: MARS_FIRST_TILE_ANSWER,
  onTilePlaced(player, space) {
    if (space.spaceType === SpaceType.COLONY) {
      return;
    }
    const answer = MARS_FIRST_TILE_ANSWER;
    player.stock.add(answer.perTile.resource, answer.perTile.amount, {log: true, from: {partyName: PartyName.MARS}});
    if (Board.isCitySpace(space)) {
      // Named explicitly: the reveal's head reads «ПАРТИЯ Марс вперёд +1» beside the cell's own card (2026-11-01).
      player.drawCard(answer.cityCards, {source: {type: 'party', party: PartyName.MARS, passive: true}});
    }
  },
};

const INDUSTRIALISTS: PartyEffectDefinition = {
  party: PartyName.INDUSTRIALISTS,
  actionId: 'industrialists-shift',
  text: {
    rule: 'Action: lower one of your productions 1 step to raise your M€ or energy production 2 steps, once per generation. It may be the same production.',
    // The one nuance the rulebook adds is part of the action itself (the
    // player's choice), so it lives in the sentence — never a separate note.
    action: 'Lower one of your productions 1 step and raise your M€ or energy production 2 steps. It may be the same production.',
    summary: 'Action: lower any of your productions 1 step to raise your M€ or energy production 2 steps.',
  },
  passiveRenderData: CardRenderer.builder(() => {}),
  actionRenderData: CardRenderer.builder((b) => {
    b.action('Decrease any production 1 step to increase M€ or energy production 2 steps.', (ab) =>
      ab.production((pb) => pb.wild(1)).startAction.production((pb) => pb.megacredits(2).slash().energy(2)));
  }),
  canAct(player) {
    return industrialistsDecreasable(player).length > 0 ?
      {available: true} :
      {available: false, reason: 'No production of yours can be decreased'};
  },
  actionInput(player, parliament, meta) {
    let decrease: Resource | undefined;
    let increase: Resource | undefined;
    const decreaseOptions = new OrOptions().setTitle('Decrease a production 1 step').setButtonLabel('Decrease');
    for (const resource of industrialistsDecreasable(player)) {
      const current = player.production.get(resource);
      decreaseOptions.options.push(
        new SelectOption(message('Decrease ${0} production', (b) => b.string(resource)), 'Decrease')
          .withMetadata({kind: 'resourceRemoval', icon: resource, amount: 1, resource: {current, resulting: current - 1}, effects: [productionChange(player, resource, -1)]})
          .andThen(() => {
            decrease = resource;
            return undefined;
          }));
    }
    const increaseOptions = new OrOptions().setTitle('Increase a production 2 steps').setButtonLabel('Increase');
    for (const resource of [Resource.MEGACREDITS, Resource.ENERGY]) {
      const current = player.production.get(resource);
      increaseOptions.options.push(
        new SelectOption(message('Increase ${0} production 2 steps', (b) => b.string(resource)), 'Increase')
          .withMetadata({kind: 'resourceGain', icon: resource, amount: 2, resource: {current, resulting: current + 2}, effects: [productionChange(player, resource, 2)]})
          .andThen(() => {
            increase = resource;
            return undefined;
          }));
    }
    return new AndOptions(decreaseOptions, increaseOptions)
      .setTitle('Shift your production (Industrialists)')
      .setButtonLabel('Shift')
      .markPartyActionPrompt(meta)
      .markChoiceContext({source: {kind: 'party', party: PartyName.INDUSTRIALISTS}, trigger: 'The Industrialists\' action', mode: 'effect-choice'})
      .andThen(() => {
        const dec = decrease;
        const inc = increase;
        if (dec === undefined || inc === undefined) {
          throw new InputError('Both a production to decrease and one to increase must be chosen');
        }
        if (!player.production.canAdjust(Units.of({[dec]: -1}))) {
          throw new InputError(`${dec} production cannot be decreased`);
        }
        runPartyAction(player, parliament, PartyName.INDUSTRIALISTS, () => {
          player.production.add(dec, -1, {log: true, from: {partyName: PartyName.INDUSTRIALISTS}});
          player.production.add(inc, 2, {log: true, from: {partyName: PartyName.INDUSTRIALISTS}});
        });
        return undefined;
      });
  },
  preview() {
    return [
      {direction: 'cost', icon: 'resources', amount: 1, note: 'production'},
      // (M€ OR energy — the player's choice: one kind alone read as «you get M€» over a rule that says otherwise.)
      {direction: 'gain', icon: 'megacredits', icons: ['megacredits', 'energy'], amount: 2, note: 'production'},
    ];
  },
};

const REDS: PartyEffectDefinition = {
  party: PartyName.REDS,
  actionId: 'reds-recycle',
  actionStage: 'confirm',
  text: {
    rule: 'Action: draw 2 cards, then discard 2 cards, once per generation. Gain 2 M€ per plant, microbe and animal tag discarded.',
    action: 'Draw 2 cards, then discard any 2 cards from hand. Gain 2 M€ per plant, microbe and animal tag discarded.',
    summary: 'Action: draw 2 cards, then discard 2. 2 M€ per plant, microbe and animal tag discarded.',
  },
  passiveRenderData: CardRenderer.builder(() => {}),
  actionRenderData: CardRenderer.builder((b) => {
    // The payout stands on its OWN line under the draw-and-discard (the
    // vertical space is the authored break): a row this long wraps on every
    // surface, and left to chance it split the M€ from its tags.
    b.action('Draw 2 cards, then discard 2 cards. Gain 2 M€ per plant, microbe and animal tag discarded.', (ab) =>
      // COMPACT by digits — «+2 [card] −2 [card]», never four card icons: the
      // four spilled past the government plate's chip and over the party's
      // own name at the ruler's zoom (2026-09-28); a count reads faster than
      // a repeated sprite anyway.
      ab.empty().startAction.plus().cards(2, {digit}).nbsp.minus().cards(2, {digit}).vSpace(Size.SMALL).megacredits(2).slash().tag(Tag.PLANT).tag(Tag.MICROBE).tag(Tag.ANIMAL));
  }),
  canAct() {
    return {available: true};
  },
  actionInput(player, parliament, meta) {
    // THE COMMIT IS THE CONFIRM: answering this option draws (random, irreversible).
    // The discard that follows is mandatory and cannot be cancelled or restarted.
    return new SelectOption('Draw 2 cards, then discard 2 cards (Reds)', 'Draw')
      .withMetadata({kind: 'generic', icon: 'cards', amount: 2, effects: [drawGain(2), {direction: 'cost', icon: 'cards', amount: 2, note: 'discard'}]})
      .markPartyActionPrompt(meta)
      .markChoiceContext({source: {kind: 'party', party: PartyName.REDS}, trigger: REDS_TRIGGER})
      .andThen(() => {
        runPartyAction(player, parliament, PartyName.REDS, () => {
          // The batch NAMES its party explicitly (a card's draw names its card — `Executor`): the reveal's source is the
          // action's own, never inferred from whatever scope happens to stand.
          player.drawCard(2, {source: {type: 'party', party: PartyName.REDS}});
          parliament.pendingActions.push({kind: 'reds-recycle', player: player.id, countAction: false});
          // Deferred INSIDE the scope so the discard prompt keeps the action's chain.
          player.defer(() => redsDiscardPrompt(player, parliament));
        });
        return undefined;
      });
  },
  preview() {
    return [drawGain(2), {direction: 'cost', icon: 'cards', amount: 2, note: 'discard'}, {direction: 'gain', icon: 'megacredits', amount: REDS_MEGACREDITS_PER_TAG, note: 'per tag'}];
  },
};

/**
 * The mandatory second half of the Reds' recycle. Built from the persisted
 * pending record so a reload rebuilds exactly this prompt (the cards are
 * already in the hand; nothing is drawn twice).
 */
export function redsDiscardPrompt(player: IPlayer, parliament: Parliament): PlayerInput | undefined {
  const pending = parliament.pendingActions.find((action) => action.kind === 'reds-recycle' && action.player === player.id);
  if (pending === undefined || pending.kind !== 'reds-recycle') {
    return undefined;
  }
  const count = Math.min(2, player.cardsInHand.length);
  const meta: PartyActionPromptMeta = {
    party: PartyName.REDS,
    actionId: 'reds-recycle',
    stage: 'discard',
    usesLeft: parliament.partyActionUsesLeft(player, PartyName.REDS),
    usesPerGeneration: PARTY_ACTION_USES_PER_GENERATION,
  };
  if (count === 0) {
    // Nothing to discard (an empty deck drew nothing): the action simply ends.
    finishRedsRecycle(player, parliament, pending, []);
    return undefined;
  }
  return new SelectCard<IProjectCard>(
    message('Select ${0} card(s) to discard (Reds)', (b) => b.number(count)),
    'Discard',
    player.cardsInHand,
    {min: count, max: count})
    .markDiscardPrompt({min: count, max: count, source: {kind: 'party', party: PartyName.REDS}, exchange: {icon: 'megacredits', amount: REDS_MEGACREDITS_PER_TAG, perTag: REDS_TAGS}})
    .markPartyActionPrompt(meta)
    .markChoiceContext({source: {kind: 'party', party: PartyName.REDS}, trigger: REDS_TRIGGER})
    .andThen((cards) => {
      finishRedsRecycle(player, parliament, pending, cards);
      return undefined;
    });
}

function finishRedsRecycle(player: IPlayer, parliament: Parliament, pending: {kind: 'reds-recycle'; player: string; countAction: boolean}, cards: ReadonlyArray<IProjectCard>): void {
  const events = player.game.events;
  const run = () => {
    for (const card of cards) {
      player.discardCardFromHand(card, {log: true});
    }
    const payout = redsPayoutFor(cards);
    if (payout > 0) {
      player.stock.add(Resource.MEGACREDITS, payout, {log: true, from: {partyName: PartyName.REDS}});
    } else if (cards.length > 0) {
      player.game.log('${0} discarded no plant, microbe or animal tags — no M€ from the ${1}', (b) => b.player(player).partyName(PartyName.REDS));
    }
  };
  // Inside the action's chain when the prompt was raised live; a REBUILT
  // prompt (after a reload) opens its own root so the payout is attributed.
  if (events.captureContext() === undefined) {
    events.beginAction(player, partySource(PartyName.REDS, player), {category: 'parliament'});
    try {
      run();
    } finally {
      events.endScope();
    }
  } else {
    run();
  }
  parliament.pendingActions = parliament.pendingActions.filter((action) => action !== pending);
  if (pending.countAction) {
    // The turn's own accounting was lost with the reload — the action is counted here.
    player.actionsTakenThisRound++;
    player.actionsTakenThisGame++;
  }
}

/**
 * THE COMMIT of a party action: opens the action's root scope, logs its
 * header, counts the use, runs the mutation. Every party action funnels
 * through here so the journal, the statistics and the notifications see one
 * shape.
 */
export function runPartyAction(player: IPlayer, parliament: Parliament, party: ReduxParty, mutate: () => void): void {
  const events = player.game.events;
  events.beginAction(player, partySource(party, player), {category: 'parliament'});
  try {
    player.game.log('${0} used the ${1} party action', (b) => b.player(player).partyName(party));
    parliament.recordPartyActionUse(player, party);
    mutate();
  } finally {
    events.endScope();
  }
}

export const PARTY_EFFECTS: Readonly<Record<ReduxParty, PartyEffectDefinition>> = {
  [PartyName.UNITY]: UNITY,
  [PartyName.GREENS]: GREENS,
  [PartyName.SCIENTISTS]: SCIENTISTS,
  [PartyName.MARS]: MARS_FIRST,
  [PartyName.INDUSTRIALISTS]: INDUSTRIALISTS,
  [PartyName.REDS]: REDS,
};

/** The client-facing catalog entry (render data + text keys), for `genfiles/parliament.json`. */
export function toClientPartyEffect(definition: PartyEffectDefinition): IClientPartyEffect {
  const out: IClientPartyEffect = {
    party: definition.party,
    passiveRenderData: definition.passiveRenderData,
    text: definition.text,
  };
  if (definition.actionRenderData !== undefined) {
    out.actionRenderData = definition.actionRenderData;
  }
  if (definition.actionId !== undefined) {
    out.actionId = definition.actionId;
    out.usesPerGeneration = PARTY_ACTION_USES_PER_GENERATION;
  }
  if (definition.reactions !== undefined) {
    out.reactions = definition.reactions;
  }
  if (definition.tileAnswer !== undefined) {
    out.tileAnswer = definition.tileAnswer;
  }
  return out;
}
