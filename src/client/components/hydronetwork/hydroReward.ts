/*
 * Pure reward-view builder for the Гидросеть action-zone: turns the target
 * stage + the viewer's current state into "сейчас → станет" delta lines (with
 * the exact computed amount, e.g. plants = current + plant-tag count), or a raw
 * chip + follow-up hint for rewards resolved by a later premium flow.
 *
 * No Vue / DOM / i18n — unit-tested by hydroReward.spec.ts.
 */
import {Resource} from '@/common/Resource';
import {Tag} from '@/common/cards/Tag';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {HYDRO_STAGES, HydroStage, HydroRewardChip} from './hydroStages';

export type HydroPlayerSnapshot = {
  steel: number;
  plants: number;
  titanium: number;
  energy: number;
  heat: number;
  megacredits: number;
  prod: {megacredits: number; steel: number; titanium: number; plants: number; energy: number; heat: number};
  /** Stage 6's plants — the SERVER's count (`plantStageGain`), never the printed plant tags. */
  plantTags: number;
  jovianTags: number;
  /** The pools this very move has already changed (its price, an earlier stage's gain): a line over one is CHAINED. */
  moved?: ReadonlyArray<string>;
};

/**
 * WHAT STAGE 6 (Shoreline Biostabilization) PAYS `p` — the server's own count (`deltaStageGains.plants`: wild tags and
 * the extra plant tags included), never the printed tags (the owner's game, 2026-12-10: «Вы получите 5 → 6» while the
 * engine paid the wild tag too, 5 → 7). A model without the reading (an older server) falls back to the printed tags.
 */
export function plantStageGain(p: Pick<PublicPlayerModel, 'deltaStageGains' | 'tags'>): number {
  return p.deltaStageGains?.plants ?? p.tags[Tag.PLANT] ?? 0;
}

/** One "before → after" delta line with the icon to render. */
export type HydroDeltaLine = {
  resource?: Resource; // a standard resource / production icon
  production?: boolean;
  special?: 'jovian-tag' | 'animals'; // a tag / card-resource icon
  /** English i18n key naming what changes, e.g. 'M€ production' / 'Steel'. */
  labelKey?: string;
  before: number;
  after: number;
  delta: number;
  /** Optional context, e.g. the plant-tag count behind a computed amount. */
  noteKey?: string;
  noteValue?: number;
  /** Optional trailing label (e.g. the animal target card name). */
  cardName?: string;
  /** Counted on from a figure this very move has already changed — its price, or an earlier stage's gain — so `before` is
   *  not what the rail reads now (the display-truth promise of such a line is its step). */
  chained?: boolean;
};

export type HydroRewardView = {
  /** Computed delta lines (icon + before→after). */
  lines: ReadonlyArray<HydroDeltaLine>;
  /** Raw chips when there is no concrete delta (a choice not yet made, or a
   *  flow-resolved reward like draw / reuse). */
  rawChips: ReadonlyArray<HydroRewardChip>;
  vp?: number;
  /** Secondary follow-up hint (i18n key) — shown muted, never pushes confirm. */
  followUpKey?: string;
  /** A reward choice (pos 1/2) must be picked before any delta can be shown. */
  needsChoiceFirst: boolean;
};

const FOLLOWUP: Record<string, string> = {
  draw: 'After confirming, a card selection opens',
  reuse: 'After confirming, the chosen action is performed',
  animals: 'After confirming, the chosen card receives the animals',
};

/**
 * WHAT IS LEFT ONCE THE MOVE IS PAID — the base every gain of the move is read against. The marker's price may be paid in
 * STOCK steel (Delta Works), and stage 1 pays steel: «500 → 502» stood beside a rail that went 500 → 499 → 501 (the
 * census's pictures, 2026-12-12). The steel ON a card is no stock, and the energy of the price is no stage's gain.
 */
export function snapshotAfterPrice(s: HydroPlayerSnapshot, price: {steel: number}): HydroPlayerSnapshot {
  return price.steel <= 0 ? s : {...s, steel: s.steel - price.steel, moved: withMoved(s, poolKey(Resource.STEEL, false))};
}

function poolKey(resource: Resource, production: boolean): string {
  return production ? 'production/' + resource : resource;
}
function withMoved(s: HydroPlayerSnapshot, key: string): ReadonlyArray<string> {
  return s.moved?.includes(key) === true ? s.moved : [...(s.moved ?? []), key];
}

/** Apply one delta line to a snapshot copy — the traversal builder's
 *  threading step (panel metrics only; card resources live on the card). */
function applyLineToSnapshot(s: HydroPlayerSnapshot, l: HydroDeltaLine): HydroPlayerSnapshot {
  const n: HydroPlayerSnapshot = {...s, prod: {...s.prod}};
  if (l.special === 'jovian-tag') {
    n.jovianTags += l.delta;
    return n;
  }
  if (l.special === 'animals' || l.resource === undefined) {
    return n;
  }
  const key = ({
    [Resource.STEEL]: 'steel',
    [Resource.PLANTS]: 'plants',
    [Resource.TITANIUM]: 'titanium',
    [Resource.ENERGY]: 'energy',
    [Resource.HEAT]: 'heat',
    [Resource.MEGACREDITS]: 'megacredits',
  } as const)[l.resource];
  if (key === undefined) {
    return n;
  }
  if (l.delta !== 0) {
    n.moved = withMoved(s, poolKey(l.resource, l.production === true));
  }
  if (l.production === true) {
    n.prod[key] += l.delta;
  } else {
    n[key] += l.delta;
  }
  return n;
}

/**
 * THE TRAVERSAL'S REWARD VIEWS (Delta Surge) — every paying stage's own
 * «сейчас → станет», with the snapshot THREADED through the stages in path
 * order: stage 6's plants read the stage-1 choice's gain, two stages moving
 * one pool chain their before → after honestly. Also returns each stage's
 * STARTING snapshot (the choice step's per-option previews read it) and the
 * COMBINED view (the preview's one «Вы получите» block + the frozen result).
 */
export function buildTraversalRewardViews(opts: {
  steps: ReadonlyArray<{
    position: number;
    choice?: number;
    animalCurrent?: number;
    animalCardName?: string;
  }>;
  snapshot: HydroPlayerSnapshot;
}): {
  perStage: Partial<Record<number, HydroRewardView>>;
  startSnapshots: Partial<Record<number, HydroPlayerSnapshot>>;
  combined: HydroRewardView;
} {
  const perStage: Partial<Record<number, HydroRewardView>> = {};
  const startSnapshots: Partial<Record<number, HydroPlayerSnapshot>> = {};
  const lines: Array<HydroDeltaLine> = [];
  const rawChips: Array<HydroRewardChip> = [];
  let vp: number | undefined;
  let needsChoiceFirst = false;
  let snapshot = opts.snapshot;
  for (const step of opts.steps) {
    startSnapshots[step.position] = snapshot;
    const view = buildRewardView({
      stage: HYDRO_STAGES[step.position],
      snapshot,
      rewardChoice: step.choice,
      animalTargetCurrent: step.animalCurrent,
      animalTargetCardName: step.animalCardName,
    });
    perStage[step.position] = view;
    lines.push(...view.lines);
    rawChips.push(...view.rawChips);
    if (view.vp !== undefined) {
      vp = view.vp;
    }
    needsChoiceFirst = needsChoiceFirst || view.needsChoiceFirst;
    for (const l of view.lines) {
      snapshot = applyLineToSnapshot(snapshot, l);
    }
  }
  return {
    perStage,
    startSnapshots,
    combined: {lines, rawChips, vp, needsChoiceFirst},
  };
}

export function buildRewardView(opts: {
  stage: HydroStage | undefined;
  snapshot: HydroPlayerSnapshot;
  rewardChoice: number | undefined;
  /** Current animals on the pre-selected pos-9 target card (undefined = not picked). */
  animalTargetCurrent?: number;
  animalTargetCardName?: string;
}): HydroRewardView {
  const empty: HydroRewardView = {lines: [], rawChips: [], needsChoiceFirst: false};
  const stage = opts.stage;
  if (stage === undefined) {
    return empty;
  }
  const s = opts.snapshot;
  const line = (l: HydroDeltaLine): HydroRewardView => {
    const chained = l.resource !== undefined && s.moved?.includes(poolKey(l.resource, l.production === true)) === true;
    return {lines: [chained ? {...l, chained: true} : l], rawChips: [], needsChoiceFirst: false};
  };

  switch (stage.position) {
  case 1: // 2 steel OR 2 plants
    if (opts.rewardChoice === undefined) {
      return {lines: [], rawChips: [], needsChoiceFirst: true};
    }
    return opts.rewardChoice === 0 ?
      line({resource: Resource.STEEL, labelKey: 'Steel', before: s.steel, after: s.steel + 2, delta: 2}) :
      line({resource: Resource.PLANTS, labelKey: 'Plants', before: s.plants, after: s.plants + 2, delta: 2});
  case 2: // +1 energy OR +1 heat production
    if (opts.rewardChoice === undefined) {
      return {lines: [], rawChips: [], needsChoiceFirst: true};
    }
    return opts.rewardChoice === 0 ?
      line({resource: Resource.ENERGY, production: true, labelKey: 'Energy production', before: s.prod.energy, after: s.prod.energy + 1, delta: 1}) :
      line({resource: Resource.HEAT, production: true, labelKey: 'Heat production', before: s.prod.heat, after: s.prod.heat + 1, delta: 1});
  case 3: // +2 M€ production
    return line({resource: Resource.MEGACREDITS, production: true, labelKey: 'M€ production', before: s.prod.megacredits, after: s.prod.megacredits + 2, delta: 2});
  case 4: // +1 titanium production
    return line({resource: Resource.TITANIUM, production: true, labelKey: 'Titanium production', before: s.prod.titanium, after: s.prod.titanium + 1, delta: 1});
  case 5: // look at 4, keep 2
    return {lines: [], rawChips: [{special: 'draw-4-keep-2'}], followUpKey: FOLLOWUP.draw, needsChoiceFirst: false};
  case 6: // +1 plant per plant tag — the KEY computed amount
    return line({resource: Resource.PLANTS, labelKey: 'Plants', before: s.plants, after: s.plants + s.plantTags, delta: s.plantTags, noteKey: 'Plant tags', noteValue: s.plantTags});
  case 7: // reuse a used blue card action
    return {lines: [], rawChips: [{special: 'reuse-blue-action'}], followUpKey: FOLLOWUP.reuse, needsChoiceFirst: false};
  case 8: // +1 Jovian tag
    return line({special: 'jovian-tag', labelKey: 'Jovian tags', before: s.jovianTags, after: s.jovianTags + 1, delta: 1});
  case 9: // add 2 animals to a card
    if (opts.animalTargetCurrent !== undefined) {
      return line({special: 'animals', labelKey: 'Animals on card', before: opts.animalTargetCurrent, after: opts.animalTargetCurrent + 2, delta: 2, cardName: opts.animalTargetCardName});
    }
    return {lines: [], rawChips: [{special: 'add-2-animals'}], followUpKey: FOLLOWUP.animals, needsChoiceFirst: false};
  case 10:
    return {lines: [], rawChips: [], vp: 2, needsChoiceFirst: false};
  case 11:
    return {lines: [], rawChips: [], vp: 5, needsChoiceFirst: false};
  default:
    return empty;
  }
}
