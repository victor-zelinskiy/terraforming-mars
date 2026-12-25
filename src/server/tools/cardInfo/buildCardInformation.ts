/*
 * CARD INFORMATION GENERATOR (build-time, chained into make:cards).
 *
 * Builds the structured `CardInformation` for every in-scope card from the
 * CANONICAL sources — never by parsing prose at runtime:
 *
 *   requirements      ← CardRequirementDescriptor[] (template texts; the
 *                       descriptors also drive the requirements bar, so the
 *                       text can never drift from the graphic);
 *   immediate         ← the executable `behavior` (texts with baked numbers
 *                       — generated text can never lie about the rules);
 *                       bespoke cards declare CO-LOCATED texts in their own
 *                       file (`metadata.infoText`) or fall back to a seeded
 *                       single block from the (requirement-stripped)
 *                       printed description;
 *   effects / actions ← the render-DSL effect/action nodes' co-located
 *                       descriptions (the 'Effect: '/'Action: ' prefix is
 *                       display-stripped by the client, per the established
 *                       fork pattern);
 *   victory points    ← a `victory-points` infoText entry, else the vpText
 *                       node (canonical printed wording), else generated
 *                       from the countable shape; plain numeric VP produces
 *                       NO block (self-explanatory badge).
 *
 * LOCALIZATION PRINCIPLE: every text this generator emits (and every
 * `infoText` a card file declares) is ENGLISH ONLY — the text IS the i18n
 * key. Translations live exclusively in the locale jsons
 * (src/locales/<lang>/card_info.json for generated/authored keys; the DSL
 * strings are already in <lang>/cards.json). The generator only VALIDATES
 * coverage for the enforced locales and reports gaps in the audit — adding
 * a new language never touches this code.
 *
 * Graphic linkage: content-derived row ids from the SHARED
 * `deriveGraphicIds` (common/cards/render/cardGraphicIds.ts) — the client
 * renderer resolves the same ids from the same renderData.
 *
 * Outputs (written by writeCardInfoArtifacts):
 *   - `information` attached to each exported ClientCard's metadata;
 *   - src/genfiles/cardInfoAudit.json — the per-card audit matrix
 *     (`needsCuration` + `missingTranslations` are the worklists).
 */

import * as fs from 'fs';
import {ICard} from '../../cards/ICard';
import {GameModule} from '../../../common/cards/GameModule';
import {inPremiumScope} from '../../../common/cards/premiumScope';
import {CardType} from '../../../common/cards/CardType';
import {Tag} from '../../../common/cards/Tag';
import {Resource} from '../../../common/Resource';
import {CardResource} from '../../../common/CardResource';
import {SpaceBonus} from '../../../common/boards/SpaceBonus';
import {AdjacencyBonus} from '../../ares/AdjacencyBonus';
import {PlacementType} from '../../boards/PlacementType';
import {CardInformation, CardInfoBlock, CardInfoGroup} from '../../../common/cards/CardInformation';
import {CardRequirementDescriptor, requirementType} from '../../../common/cards/CardRequirementDescriptor';
import {RequirementType} from '../../../common/cards/RequirementType';
import {normalizeReduxParty} from '../../../common/parliament/ParliamentTypes';
import {deriveGraphicIds, nodeGraphicToken, corpBoxFrameNodes, GraphicBlockRef} from '../../../common/cards/render/cardGraphicIds';
import {ICardRenderEffect, isICardRenderEffect, isICardRenderItem, isICardRenderRoot, ItemType} from '../../../common/cards/render/Types';
import {CardRenderItemType} from '../../../common/cards/render/CardRenderItemType';
import {Size} from '../../../common/cards/render/Size';
import {Behavior, drawCardsOf} from '../../behavior/Behavior';
import {Card} from '../../cards/Card';
import {drawSearchOf} from '../../deferredActions/drawSearch';
import {DrawSearchModel} from '../../../common/models/CardDrawRevealModel';

const SCOPE_TYPES: ReadonlySet<CardType> = new Set([CardType.AUTOMATED, CardType.ACTIVE, CardType.EVENT, CardType.PRELUDE, CardType.CORPORATION]);

/** Locales whose card-information coverage is ENFORCED (audited). */
const ENFORCED_LOCALES: ReadonlyArray<string> = ['ru'];

/* ── collectors ─────────────────────────────────────────────────────── */

type AuditEntry = {
  name: string;
  module: GameModule;
  type: CardType;
  status: 'ok' | 'authored' | 'seeded' | 'needs-curation';
  /**
   * Where the ON-PLAY zone's text came from, independently of `status` — a card
   * can carry authored text (an action caption, the VP line) and still DERIVE
   * its «при розыгрыше». The dropped-rule guard keys off this: a derived zone is
   * generated prose that must be word-diffed against the printed description,
   * whoever else authored the card's other zones.
   */
  onPlay: 'derived' | 'seeded' | 'authored' | 'none';
  blocks: number;
  requirementBlocks: number;
  unlinkedBlocks: Array<string>;
  notes: Array<string>;
};

const usedKeys = new Set<string>();
const audit: Array<AuditEntry> = [];
const localeKeys = new Map<string, Set<string>>();

function keysOfLocale(lang: string): Set<string> {
  let keys = localeKeys.get(lang);
  if (keys === undefined) {
    keys = new Set<string>();
    const dir = `src/locales/${lang}`;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.json')) {
        continue;
      }
      const json = JSON.parse(fs.readFileSync(`${dir}/${file}`, 'utf8'));
      for (const key of Object.keys(json)) {
        keys.add(key);
      }
    }
    localeKeys.set(lang, keys);
  }
  return keys;
}

/** Register an emitted English key (coverage is validated per enforced locale). */
function key(en: string): string {
  usedKeys.add(en);
  return en;
}

/**
 * CANONICAL GROUP ORDER (top → bottom on the card face): the requirements bar,
 * then actions, passive effects, and the on-play «при розыгрыше» zone LAST,
 * then the VP badge. Mirrors the reordered premium mechanics panel
 * (mechanicsModel.orderMechGroups), so the structured rule text matches the
 * face 1:1 — «при розыгрыше» always reads last, on every card type.
 */
const GROUP_ORDER: Readonly<Record<string, number>> = {
  'requirements': 0,
  'action': 1,
  'effect': 2,
  'immediate': 3,
  'victory-points': 4,
};

/** Stable-sort a card's information groups into `GROUP_ORDER` (same-rank groups
 *  keep insertion order, e.g. two effect frames stay in render order). */
function orderInfoGroups(groups: ReadonlyArray<CardInfoGroup>): Array<CardInfoGroup> {
  return groups
    .map((group, index) => ({group, index}))
    .sort((a, b) => ((GROUP_ORDER[a.group.kind] ?? 9) - (GROUP_ORDER[b.group.kind] ?? 9)) || (a.index - b.index))
    .map((entry) => entry.group);
}

/* ── requirement blocks ─────────────────────────────────────────────── */

const EN_RESOURCE: Readonly<Record<Resource, [string, string]>> = {
  [Resource.MEGACREDITS]: ['M€', 'M€'],
  [Resource.STEEL]: ['steel', 'steel'],
  [Resource.TITANIUM]: ['titanium', 'titanium'],
  [Resource.PLANTS]: ['plant', 'plants'],
  [Resource.ENERGY]: ['energy', 'energy'],
  [Resource.HEAT]: ['heat', 'heat'],
};

function enCount(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * The comparator the requirements BAR draws (`≥` / `≤`), as prose. Every
 * countable requirement goes through it — a `max` descriptor phrased «at
 * least» states the OPPOSITE rule to the graphic beside it. Pioneer
 * Settlement («Первое поселение») shipped exactly that: its bar drew «⩽ 1
 * colony» while its rule text read «Требуется не менее 1 колонии», and
 * Geological Survey did the same with «5 or fewer greeneries».
 * Guard: `tests/cards/requirementProse.spec.ts`.
 */
function comparator(max: boolean): string {
  return max ? 'at most' : 'at least';
}

function requirementBlock(descriptor: CardRequirementDescriptor, dup: number, notes: Array<string>): CardInfoBlock | undefined {
  const type = requirementType(descriptor);
  const max = descriptor.max === true;
  const cmp = comparator(max);
  const suffix = descriptor.all === true ? ' (any player).' : '.';
  let en: string;
  let qualifier = '';

  switch (type) {
  case RequirementType.OXYGEN: {
    const v = descriptor.oxygen ?? 0;
    en = `Requires an oxygen level of ${cmp} ${v}%.`;
    break;
  }
  case RequirementType.TEMPERATURE: {
    const v = descriptor.temperature ?? 0;
    en = `Requires a temperature of ${cmp} ${v}°C.`;
    break;
  }
  case RequirementType.VENUS: {
    const v = descriptor.venus ?? 0;
    en = `Requires Venus terraforming of ${cmp} ${v}%.`;
    break;
  }
  case RequirementType.TR: {
    const v = descriptor.tr ?? 0;
    en = `Requires a terraform rating of ${cmp} ${v}.`;
    break;
  }
  case RequirementType.OCEANS: {
    const n = descriptor.oceans ?? descriptor.count ?? 1;
    en = `Requires ${cmp} ${enCount(n, 'ocean tile', 'ocean tiles')}${suffix}`;
    break;
  }
  case RequirementType.TAG: {
    const tag = descriptor.tag as Tag;
    const n = descriptor.count ?? 1;
    en = `Requires ${cmp} ${enCount(n, `${tag} tag`, `${tag} tags`)}${suffix}`;
    qualifier = `:${tag}`;
    break;
  }
  case RequirementType.PRODUCTION: {
    const res = descriptor.production as Resource;
    const n = descriptor.count ?? 1;
    en = `Requires ${EN_RESOURCE[res][1]} production of ${cmp} ${n}.`;
    qualifier = `:${res}`;
    break;
  }
  case RequirementType.CITIES: {
    const n = descriptor.cities ?? descriptor.count ?? 1;
    if (descriptor.nextTo === true) {
      notes.push('requirement-nextTo: verify wording');
      en = `Requires ${cmp} ${enCount(n, 'city tile', 'city tiles')} adjacent${suffix}`;
    } else {
      en = `Requires ${cmp} ${enCount(n, 'city tile', 'city tiles')}${suffix}`;
    }
    break;
  }
  case RequirementType.GREENERIES: {
    const n = descriptor.greeneries ?? descriptor.count ?? 1;
    en = `Requires ${cmp} ${enCount(n, 'greenery tile', 'greenery tiles')}${suffix}`;
    break;
  }
  case RequirementType.COLONIES: {
    const n = descriptor.colonies ?? descriptor.count ?? 1;
    en = `Requires ${cmp} ${enCount(n, 'colony', 'colonies')}${suffix}`;
    break;
  }
  case RequirementType.FLOATERS: {
    const n = descriptor.floaters ?? descriptor.count ?? 1;
    en = `Requires ${cmp} ${enCount(n, 'floater', 'floaters')}.`;
    break;
  }
  case RequirementType.RESOURCE_TYPES: {
    const n = descriptor.resourceTypes ?? descriptor.count ?? 1;
    en = `Requires ${cmp} ${enCount(n, 'resource type', 'resource types')}.`;
    break;
  }
  case RequirementType.REMOVED_PLANTS: {
    en = 'Requires that plants were removed from any player this generation.';
    break;
  }
  case RequirementType.DELTA_POSITION: {
    const n = descriptor.deltaPosition ?? descriptor.count ?? 1;
    en = max ?
      `Requires that you have moved no more than ${enCount(n, 'step', 'steps')} on the Hydronetwork track.` :
      `Requires that you have moved ${enCount(n, 'step', 'steps')} on the Hydronetwork track.`;
    break;
  }
  case RequirementType.DELEGATES_ON_RESOLUTIONS: {
    // Turmoil Redux (TR02): the player's OWN delegates on the resolutions of
    // the voting area — the printed rule names the area, so the line does too.
    const n = descriptor.delegatesOnResolutions ?? descriptor.count ?? 1;
    en = max ?
      `Requires at most ${enCount(n, 'delegate', 'delegates')} of yours on resolutions in the Voting Area.` :
      `Requires ${enCount(n, 'delegate', 'delegates')} of yours on resolutions in the Voting Area.`;
    break;
  }
  case RequirementType.INFLUENCE: {
    // Turmoil Redux (TR04): the WHOLE influence, in the scan's own words
    // («Requires that you have no more than 1 Influence»).
    const n = descriptor.influence ?? descriptor.count ?? 1;
    en = max ?
      `Requires that you have no more than ${n} Influence.` :
      `Requires that you have at least ${n} Influence.`;
    break;
  }
  case RequirementType.GENERATION: {
    // Turmoil Redux (TR10): the game's clock, in the scan's own words («This
    // can only be played during generation 4 or later»); the ceiling form
    // phrases the comparator through `comparator(max)` like every countable.
    const n = descriptor.generation ?? descriptor.count ?? 1;
    en = max ?
      `Can only be played while the generation is ${cmp} ${n}.` :
      `Can only be played during generation ${n} or later.`;
    break;
  }
  case RequirementType.CARDS_WITH_REQUIREMENTS: {
    // Turmoil Redux (TR68): the scan's own sentence — «played» (events count),
    // «other» (the card asking never counts itself).
    const n = descriptor.cardsWithRequirements ?? descriptor.count ?? 1;
    en = max ?
      `Requires that you have played no more than ${n} other cards with requirements.` :
      `Requires that you have played ${n} other cards with requirements.`;
    break;
  }
  case RequirementType.PARTY: {
    // Turmoil Redux (TR15 — the set's first party requirement; TR14–TR27 follow): the scan's
    // own sentence, its «there» named — the delegates stand on the PARTY'S RESOLUTION in the
    // Voting Area (rulebook p.13). A card-granted party effect is not a road (FAQ p.19), so the
    // line names exactly two. The hand's reason (`unplayableReasons` → `PARTY_REQUIREMENT_REASON`)
    // restates it with the «now» of each road. The party is the TABLE'S party: a classic Kelvinists
    // requirement (P75 GHG Shipment) reads as the Greens through the ONE translation point
    // (`normalizeReduxParty`, rulebook p.13) — the same party the hand's reason and the face name.
    const party = descriptor.party === undefined ? descriptor.party : normalizeReduxParty(descriptor.party);
    en = `Requires ${party} to be ruling or that you have 2 delegates on its resolution.`;
    break;
  }
  case RequirementType.PARTY_LEADERS: {
    // Turmoil Redux (TR73 Political Alliance — the scan's «the highest number of delegates on N resolutions at
    // once»): the LEADER of a resolution of the Voting Area. Only Redux cards reach here (the classic Turmoil cards
    // are out of the premium scope); the tie-break and the neutrals stay in the printed description. The hand's
    // reason (`unplayableReasons` → `LEADERSHIP_REQUIREMENT_REASON`) restates it with the resolutions led now.
    const n = descriptor.partyLeader ?? descriptor.count ?? 1;
    en = `Requires that you lead ${enCount(n, 'resolution', 'resolutions')} in the Voting Area at once.`;
    break;
  }
  case RequirementType.CHAIRMAN: {
    // Turmoil Redux (TR12 — the set's first): the scan's own sentence. The hand's reason
    // (`unplayableReasons` → `CHAIRMAN_REQUIREMENT_REASON`) restates it with who holds the seat now.
    en = 'Requires you to be Chairman.';
    break;
  }
  case RequirementType.TAGS_OF_ONE_TYPE: {
    // Turmoil Redux (TR01): the most tags of any ONE type — no single tag to
    // name, so no qualifier; the rule line says «any one type» as printed.
    const n = descriptor.tagsOfOneType ?? descriptor.count ?? 1;
    en = max ?
      `Requires at most ${enCount(n, 'tag', 'tags')} of any one type${suffix}` :
      `Requires ${enCount(n, 'tag', 'tags')} of any one type${suffix}`;
    break;
  }
  default:
    notes.push(`requirement type '${type}' not templated`);
    return undefined;
  }

  return {
    id: `req:${type}${qualifier}${dup > 1 ? `~${dup}` : ''}`,
    kind: 'requirement',
    text: key(en),
    graphicId: `req:${type}${qualifier}${dup > 1 ? `~${dup}` : ''}`,
  };
}

/* ── immediate blocks from behavior ─────────────────────────────────── */

type Pending = {block: CardInfoBlock, tokens: ReadonlyArray<string>};

function enResourceCount(res: Resource, n: number): string {
  const [one, many] = EN_RESOURCE[res];
  return `${n} ${n === 1 ? one : many}`;
}

/** Card resources named by a MASS noun — «4 data», never «4 datas» (TR01 printed the first plural of one). */
const UNCOUNTABLE_CARD_RESOURCES: ReadonlySet<CardResource> = new Set([CardResource.DATA, CardResource.STEEL, CardResource.GRAPHENE]);

function enCardResource(res: CardResource, n: number): string {
  // «science» counts as a RESOURCE, never «sciences» (P43 prints «6 science resources»).
  if (res === CardResource.SCIENCE) {
    return n === 1 ? 'science resource' : 'science resources';
  }
  // «director» counts as a RESOURCE too (P45 prints «Add 4 director resources here»).
  if (res === CardResource.DIRECTOR) {
    return n === 1 ? 'director resource' : 'director resources';
  }
  const noun = res.toLowerCase();
  return n === 1 || UNCOUNTABLE_CARD_RESOURCES.has(res) ? noun : (noun.endsWith('s') ? noun : `${noun}s`);
}

/** Space-bonus nouns for an adjacency-bonus phrase (in-scope Ares tiles). */
const EN_SPACE_BONUS: Partial<Record<SpaceBonus, [string, string]>> = {
  [SpaceBonus.TITANIUM]: ['titanium', 'titanium'],
  [SpaceBonus.STEEL]: ['steel', 'steel'],
  [SpaceBonus.PLANT]: ['plant', 'plants'],
  [SpaceBonus.DRAW_CARD]: ['card', 'cards'],
  [SpaceBonus.HEAT]: ['heat', 'heat'],
  [SpaceBonus.MEGACREDITS]: ['M€', 'M€'],
  [SpaceBonus.ANIMAL]: ['animal', 'animals'],
  [SpaceBonus.MICROBE]: ['microbe', 'microbes'],
  [SpaceBonus.ENERGY]: ['energy', 'energy'],
  [SpaceBonus.DATA]: ['data', 'data'],
  [SpaceBonus.SCIENCE]: ['science', 'science'],
  [SpaceBonus.ASTEROID]: ['asteroid', 'asteroids'],
};

/**
 * Render a declarative `behavior.tile.adjacencyBonus` as an English phrase
 * («2 M€», «1 plant and 1 microbe»). Returns undefined for a dynamic
 * ('callback') or unmapped bonus — the caller then omits the adjacency clause
 * rather than guess (a bespoke card describes it via co-located infoText).
 */
function adjacencyBonusText(adjacencyBonus: AdjacencyBonus | undefined): string | undefined {
  if (adjacencyBonus === undefined) {
    return undefined;
  }
  const counts = new Map<SpaceBonus, number>();
  for (const bonus of adjacencyBonus.bonus) {
    if (bonus === 'callback') {
      return undefined;
    }
    counts.set(bonus, (counts.get(bonus) ?? 0) + 1);
  }
  const parts: Array<string> = [];
  for (const [bonus, n] of counts) {
    const names = EN_SPACE_BONUS[bonus];
    if (names === undefined) {
      return undefined;
    }
    parts.push(`${n} ${n === 1 ? names[0] : names[1]}`);
  }
  return parts.length > 0 ? parts.join(' and ') : undefined;
}

/**
 * The KEY placement restriction of a declarative tile placement, as an English
 * clause — the part the player MUST see (Artificial Lake places its ocean «on
 * an area not reserved for ocean»; Lava Flows «on a volcanic area»; Ocean City
 * «on top of an existing ocean tile»). The generic «Place an X tile.» drops it,
 * so this is baked onto the tile line. `undefined` = the DEFAULT placement for
 * that tile kind (no clause needed — an ocean on an ocean-reserved space, a
 * special tile on land, …). A non-default `on` maps to its clause.
 */
const PLACEMENT_CLAUSE: Partial<Record<PlacementType, string>> = {
  'land': 'on an area not reserved for ocean',
  'ocean': 'on an area reserved for ocean',
  'isolated': 'not next to any other tile',
  'away-from-cities': 'not next to a city',
  'volcanic': 'on a volcanic area',
  'upgradeable-ocean': 'on top of an existing ocean tile',
  'upgradeable-ocean-new-holland': 'on top of an existing ocean tile',
  'city-over-ocean': 'on top of an existing ocean tile',
  'city': 'on a city area',
  'greenery': 'on a greenery area',
};
/** Per tile kind, the placement values that are the NORMAL rule → no clause. */
const DEFAULT_PLACEMENT: Record<'ocean' | 'city' | 'greenery' | 'tile', ReadonlySet<PlacementType>> = {
  ocean: new Set<PlacementType>(['ocean']),
  city: new Set<PlacementType>(['land', 'city']),
  greenery: new Set<PlacementType>(['land', 'greenery']),
  // A special CITY tile (Capital) authors `on: 'city'` — that IS the normal
  // city placement, not a special restriction, so no clause.
  tile: new Set<PlacementType>(['land', 'city']),
};
function placementClause(kind: 'ocean' | 'city' | 'greenery' | 'tile', on: PlacementType | undefined): string | undefined {
  if (on === undefined || DEFAULT_PLACEMENT[kind].has(on)) {
    return undefined;
  }
  return PLACEMENT_CLAUSE[on];
}

/** «a» / «an» before an English word (the tag and type nouns this generator prints). */
function article(word: string): string {
  return /^[aeiou]/i.test(word) ? 'an' : 'a';
}

/** «plant», «plant or microbe», «plant, microbe or animal». */
function orList(words: ReadonlyArray<string>): string {
  if (words.length <= 1) {
    return words[0] ?? '';
  }
  return `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;
}

/**
 * THE SEARCH'S RULE, in the card's own voice — printed from the ONE descriptor
 * (`drawSearchOf`) the composer's chip and the reveal read, so a filtered draw
 * is described by the generator instead of waiting for curation:
 * «Reveal cards from the project deck until you reveal 3 cards without a plant,
 * microbe or animal tag. Take them into your hand and discard the rest.»
 * The rendered sentence IS the i18n key (one per distinct rule).
 */
export function drawSearchSentence(search: DrawSearchModel): string {
  const one = search.count === 1;
  const kind = search.type === undefined ? '' : `${search.type.toLowerCase()} `;
  const noun = `${kind}${one ? 'card' : 'cards'}`;
  const amount = one ? article(noun) : String(search.count);
  const qualifiers: Array<string> = [];
  if (search.tag !== undefined) {
    qualifiers.push(`with ${article(search.tag)} ${search.tag} tag`);
  }
  if (search.resource !== undefined) {
    qualifiers.push(`that ${one ? 'collects' : 'collect'} ${search.resource.toLowerCase()} resources`);
  }
  if (search.withoutTags !== undefined && search.withoutTags.length > 0) {
    const list = orList(search.withoutTags);
    qualifiers.push(`without ${article(list)} ${list} tag`);
  }
  if (search.floaterIcon === true) {
    qualifiers.push('with a floater icon');
  }
  if (search.partyRequirement === true) {
    qualifiers.push('with a party requirement');
  }
  if (search.requirement === true) {
    qualifiers.push('with a requirement');
  }
  if (search.noTags === true) {
    qualifiers.push('with no tags');
  }
  const what = [`${amount} ${noun}`, ...qualifiers].join(' ');
  return `Reveal cards from the project deck until you reveal ${what}. Take ${one ? 'it' : 'them'} into your hand and discard the rest.`;
}

function behaviorBlocks(card: ICard, notes: Array<string>): Array<Pending> | undefined {
  const b: Behavior | undefined = (card as {behavior?: Behavior}).behavior;
  if (b === undefined) {
    return undefined;
  }
  const out: Array<Pending> = [];
  let complex = false;
  const push = (id: string, en: string, tokens: ReadonlyArray<string>) => {
    out.push({block: {id: `mech:${id}`, kind: 'immediate', text: key(en)}, tokens});
  };
  const numeric = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);

  if (b.spend !== undefined) {
    for (const [k, raw] of Object.entries(b.spend)) {
      const n = numeric(raw);
      // A CARD price (P86 Unexpected Application: «discard 1 card to …») — the hand pays, not the supply.
      if (k === 'cards' && n !== undefined && n > 0) {
        push('spend.cards', n === 1 ? 'Discard 1 card from your hand.' : `Discard ${n} cards from your hand.`, ['cards']);
        continue;
      }
      const res = k as Resource;
      if (n === undefined || EN_RESOURCE[res] === undefined) {
        complex = true;
        continue;
      }
      push(`spend.${k}`, `Spend ${enResourceCount(res, n)}.`, [k]);
    }
  }
  if (b.production !== undefined) {
    for (const [k, raw] of Object.entries(b.production)) {
      const n = numeric(raw);
      const res = k as Resource;
      if (n === undefined || n === 0 || EN_RESOURCE[res] === undefined) {
        if (n === undefined) {
          complex = true;
          notes.push(`production.${k} is countable`);
        }
        continue;
      }
      const steps = Math.abs(n) === 1 ? '1 step' : `${Math.abs(n)} steps`;
      push(`production.${k}`,
        n > 0 ? `Increase your ${EN_RESOURCE[res][1]} production ${steps}.` : `Decrease your ${EN_RESOURCE[res][1]} production ${steps}.`,
        [`production(${k}`, 'production(']);
    }
  }
  if (b.stock !== undefined) {
    for (const [k, raw] of Object.entries(b.stock)) {
      const n = numeric(raw);
      const res = k as Resource;
      if (n === undefined || n === 0 || EN_RESOURCE[res] === undefined) {
        if (n === undefined) {
          complex = true;
          notes.push(`stock.${k} is countable`);
        }
        continue;
      }
      push(`stock.${k}`, n > 0 ? `Gain ${enResourceCount(res, n)}.` : `Lose ${enResourceCount(res, -n)}.`, [k]);
    }
  }
  if (b.standardResource !== undefined) {
    const n = typeof b.standardResource === 'number' ? b.standardResource : b.standardResource.count;
    const same = typeof b.standardResource === 'object' && b.standardResource.same === true;
    push('standardResource',
      `Gain ${n} standard ${n === 1 ? 'resource' : 'resources'} of your choice${same ? ' (all of the same kind)' : ''}.`,
      ['wild']);
  }
  if (b.tr !== undefined) {
    const n = numeric(b.tr);
    if (n === undefined) {
      complex = true;
      notes.push('tr is countable');
    } else if (n !== 0) {
      push('tr', n > 0 ? `Gain ${n} TR.` : `Lose ${-n} TR.`, ['tr']);
    }
  }
  if (b.global !== undefined) {
    const g = b.global;
    if (g.temperature !== undefined) {
      push('global.temperature', `Raise the temperature ${g.temperature === 1 ? '1 step' : `${g.temperature} steps`}.`, ['temperature']);
    }
    if (g.oxygen !== undefined) {
      push('global.oxygen', `Raise the oxygen level ${g.oxygen === 1 ? '1 step' : `${g.oxygen} steps`}.`, ['oxygen']);
    }
    if (g.venus !== undefined) {
      push('global.venus', `Raise Venus ${g.venus === 1 ? '1 step' : `${g.venus} steps`}.`, ['venus']);
    }
  }
  // Tile placements bake their KEY placement restriction (Artificial Lake «on
  // an area not reserved for ocean», Lava Flows «on a volcanic area», …) and, for
  // special tiles, the adjacency bonus — both are PROPERTIES of the placement,
  // so they ride the same line rather than being dropped or split off.
  const withClause = (verb: string, clause: string | undefined, extra?: string) =>
    [verb, clause, extra].filter((s) => s !== undefined && s.length > 0).join(' ') + '.';
  if (b.ocean !== undefined) {
    const count = b.ocean.count === 2 ? 2 : 1;
    const verb = count === 2 ? 'Place 2 ocean tiles' : 'Place an ocean tile';
    push('tile.ocean', withClause(verb, placementClause('ocean', b.ocean.on)), ['oceans', 'tile-ocean']);
  }
  if (b.city !== undefined) {
    // A `space` pins the city to a RESERVED off-Mars slot (Ganymede, Phobos,
    // Stanford Torus …) — «on the reserved area», the standard rule wording.
    const clause = b.city.space !== undefined ? 'on the reserved area' : placementClause('city', b.city.on);
    push('tile.city', withClause('Place a city tile', clause), ['city', 'tile-city']);
  }
  if (b.greenery !== undefined) {
    push('tile.greenery', withClause('Place a greenery tile', placementClause('greenery', b.greenery.on)), ['greenery', 'tile-greenery']);
  }
  if (b.tile !== undefined) {
    const adj = adjacencyBonusText(b.tile.adjacencyBonus);
    push('tile.special',
      withClause('Place a special tile', placementClause('tile', b.tile.on), adj === undefined ? undefined : `that grants an adjacency bonus of ${adj}`),
      ['tile-']);
    // An Ares hazard cost — OTHERS pay more to place adjacent (Nuclear Zone).
    const cost = b.tile.adjacencyBonus?.cost;
    if (cost !== undefined && cost > 0) {
      push('tile.adjacencyCost', `Other players pay ${cost} M€ more to place a tile adjacent to it.`, ['tile-']);
    }
  }
  // One block per draw, in the declared order; a LIST of draws (P56 — the Jovian search, then the Venus one) indexes
  // its ids, so two sentences never share a block id.
  const draws = drawCardsOf(b);
  draws.forEach((drawCard, index) => {
    const id = draws.length === 1 ? 'drawCard' : `drawCard:${index}`;
    if (typeof drawCard === 'number') {
      push(id, `Draw ${drawCard === 1 ? '1 card' : `${drawCard} cards`}.`, ['cards']);
    } else {
      // A FILTERED search («reveal until you find N cards that …») prints its
      // rule from the descriptor; a look-and-keep (keep / pay) or a counted
      // amount still needs a curated sentence. A corporation's setup draw keeps
      // its own corp-local line (`corpStartingBlocks` — «Draw a science card.»).
      const count = numeric(drawCard.count);
      const search = count === undefined ? undefined : drawSearchOf(count, drawCard);
      if (search !== undefined && drawCard.keep === undefined && drawCard.pay === undefined && card.type !== CardType.CORPORATION) {
        push(id, drawSearchSentence(search), ['cards']);
      } else {
        complex = true;
        notes.push('drawCard is structured (keep/pay/filter)');
      }
    }
  });
  if (b.addResources !== undefined) {
    const n = numeric(b.addResources);
    const res = card.resourceType;
    if (n === undefined || res === undefined) {
      complex = true;
      notes.push('addResources is countable / no resourceType');
    } else {
      push('addResources', `Add ${n} ${enCardResource(res, n)} to this card.`, [`res-${res.toLowerCase().replaceAll(' ', '-')}`]);
    }
  }
  if (b.addResourcesToAnyCard !== undefined) {
    const list = Array.isArray(b.addResourcesToAnyCard) ? b.addResourcesToAnyCard : [b.addResourcesToAnyCard];
    list.forEach((entry, i) => {
      const n = numeric(entry.count);
      // One kind or a LIST (TRP8: «1 mech or fighter») — the kinds named in the declared order, joined by «or».
      const kinds = entry.type === undefined ? [] : typeof entry.type === 'string' ? [entry.type] : entry.type;
      if (n === undefined || kinds.length === 0) {
        complex = true;
        notes.push('addResourcesToAnyCard entry is complex');
        return;
      }
      const tag = entry.tag !== undefined ? ` ${entry.tag}` : '';
      // A «you may» addition (`AddResource.optional`) says so — the rule's own words.
      const verb = entry.optional === true ? 'You may add' : 'Add';
      const nouns = kinds.map((res) => enCardResource(res, n)).join(' or ');
      push(`addToAny.${i}`, `${verb} ${n} ${nouns} to any${tag} card.`, kinds.map((res) => `res-${res.toLowerCase().replaceAll(' ', '-')}`));
    });
  }
  if (b.removeAnyPlants !== undefined) {
    push('removeAnyPlants', `Remove up to ${b.removeAnyPlants} plants from any player.`, ['plants']);
  }
  if (b.decreaseAnyProduction !== undefined) {
    const {type, count} = b.decreaseAnyProduction;
    const n = numeric(count) ?? 1;
    push('decreaseAnyProduction',
      `Decrease any ${EN_RESOURCE[type][1]} production ${n === 1 ? '1 step' : `${n} steps`}.`,
      [`production(${type}`, 'production(']);
  }
  if (b.colonies !== undefined) {
    if (b.colonies.buildColony !== undefined) {
      const dup = b.colonies.buildColony.allowDuplicates === true ? ' even where you already have a colony' : '';
      push('colonies.build', `Place a colony${dup}.`, ['colonies']);
    }
    if (b.colonies.addTradeFleet !== undefined) {
      push('colonies.fleet', 'Gain a trade fleet.', ['trade_fleet']);
    }
  }
  if (b.or !== undefined) {
    complex = true;
    notes.push('behavior.or (choice) — needs curation');
  }
  // «Place N delegates in 1 party» read the Turmoil Redux way (T03 Cultural Metropolis): the cubes leave the
  // reserve for ONE resolution of the voting area. Only the plain one-party grant — an influence bonus or a
  // per-party spread stays curated.
  // A SERIES (`manyParties` — «you may place them in separate parties»): the facade asks each delegate as its own
  // grant, so the sentence says «you may add them to different resolutions» (P70 Colonial Envoys: one per colony).
  const sendDelegates = b.turmoil?.sendDelegates;
  const series = sendDelegates?.manyParties === true;
  const grantCount = sendDelegates === undefined || series ? undefined : numeric(sendDelegates.count);
  const seriesCount = sendDelegates !== undefined && series ? sendDelegates.count : undefined;
  const perColony = typeof seriesCount === 'object' && Object.keys(seriesCount).length === 1 && 'colonies' in seriesCount;
  const seriesSentence = typeof seriesCount === 'number' ?
    `Add ${seriesCount} delegates — you may add them to different resolutions.` :
    perColony ? 'Add 1 delegate per colony you have — you may add them to different resolutions.' : undefined;
  const plainGrant = b.turmoil !== undefined && b.turmoil.influenceBonus === undefined && (grantCount !== undefined || seriesSentence !== undefined);
  if (grantCount !== undefined && plainGrant) {
    const n = grantCount;
    push('turmoil.delegates', n === 1 ? 'Add 1 delegate to a resolution.' : `Add ${n} delegates to one resolution.`, ['delegates']);
  }
  if (seriesSentence !== undefined && plainGrant) {
    push('turmoil.delegates.each', seriesSentence, perColony ? ['delegates', 'colonies'] : ['delegates']);
  }
  if ((b.turmoil !== undefined && !plainGrant) || b.moon !== undefined || b.underworld !== undefined) {
    complex = true;
    notes.push('out-of-scope expansion behavior keys present');
  }

  if (complex) {
    notes.push('behavior-partial');
  }
  return out;
}

/* ── DSL effect/action + vpText extraction ──────────────────────────── */

/** The co-located description of ONE effect/action frame — the trailing
 *  string of its `rows[2]` (cause / delimiter / result). */
function frameDescription(node: ICardRenderEffect | undefined): string | undefined {
  if (node === undefined) {
    return undefined;
  }
  const tail = node.rows[2] ?? [];
  for (let i = tail.length - 1; i >= 0; i--) {
    const item = tail[i];
    if (typeof item === 'string' && item.length > 0) {
      return item;
    }
  }
  return undefined;
}

/**
 * The effect/action FRAME node a graphic ref addresses: a corporation corp-box
 * frame (resolved by its per-frame index via the SHARED enumeration) or a
 * project card's directly-drawn effect node. Both are plain effect nodes.
 */
function frameNodeOf(root: {rows: ReadonlyArray<ReadonlyArray<ItemType>>}, ref: GraphicBlockRef): ICardRenderEffect | undefined {
  const row = root.rows[ref.rowIndex];
  if (row === undefined) {
    return undefined;
  }
  if (ref.frameIndex !== undefined) {
    const node = corpBoxFrameNodes(row)[ref.frameIndex]?.node;
    return (node !== undefined && typeof node !== 'string' && isICardRenderEffect(node)) ? node : undefined;
  }
  for (const node of row) {
    if (node !== undefined && typeof node !== 'string' && isICardRenderEffect(node)) {
      return node;
    }
  }
  return undefined;
}

/**
 * One effect/action group per DESCRIBED render frame — the project cards'
 * directly-drawn effect nodes AND the corporations' corp-box frames (each
 * resolved per-frame). A frame whose graphicId is in `suppress` is skipped: an
 * authored `infoText` block took it over (a corp split — Tharsis/Celestic). A
 * description-less frame whose SIBLING of the same kind carries the text is a
 * multi-row drawing of ONE mechanic (Astrodrill / Titan Floating Launch-pad) —
 * silently folded into the described group.
 */
function extractEffectActionGroups(card: ICard, graphics: ReadonlyArray<GraphicBlockRef>, notes: Array<string>, suppress: ReadonlySet<string>): Array<CardInfoGroup> {
  const root = card.metadata.renderData;
  const out: Array<CardInfoGroup> = [];
  if (root === undefined || !isICardRenderRoot(root)) {
    return out;
  }
  const described = new Set(graphics
    .filter((g) => (g.kind === 'effect' || g.kind === 'action') && frameDescription(frameNodeOf(root, g)) !== undefined)
    .map((g) => g.kind));
  for (const ref of graphics) {
    if (ref.kind !== 'effect' && ref.kind !== 'action') {
      continue;
    }
    if (suppress.has(ref.id)) {
      continue;
    }
    const description = frameDescription(frameNodeOf(root, ref));
    if (description === undefined) {
      if (!described.has(ref.kind)) {
        notes.push(`no co-located description for ${ref.id}`);
      }
      continue;
    }
    out.push({
      kind: ref.kind,
      id: ref.id,
      blocks: [{id: `${ref.kind}:${ref.id.slice(2)}`, kind: ref.kind, text: key(description), graphicId: ref.id}],
    });
  }
  return out;
}

/** The special-VP group (dynamic / countable VP), shared by the project and
 *  corporation paths. Plain numeric VP produces no block (self-explanatory). */
function victoryPointsGroup(card: ICard, vpTextOverride: string | undefined, notes: Array<string>): CardInfoGroup | undefined {
  const vp = card.victoryPoints;
  if (vp === undefined || typeof vp === 'number') {
    return undefined;
  }
  const vpText = vpTextOverride ?? findVpText(card);
  let text: string | undefined;
  if (vpText !== undefined) {
    text = key(vpText);
  } else if (typeof vp === 'object' && 'resourcesHere' in vp && card.resourceType !== undefined) {
    const per = (vp as {per?: number}).per ?? 1;
    const res = card.resourceType;
    text = key(per === 1 ?
      `1 VP for each ${enCardResource(res, 1)} on this card.` :
      `1 VP per ${per} ${enCardResource(res, per)} on this card.`);
  } else {
    notes.push('special/countable VP without a text source — author a victory-points infoText');
  }
  return text === undefined ? undefined : {
    kind: 'victory-points',
    id: 'vp',
    blocks: [{id: 'vp', kind: 'victory-points', text, graphicId: 'vp'}],
  };
}

/**
 * CORPORATION information — a dedicated path (corps are the player's first,
 * most-scrutinized choice, so they are curated with care, not run through the
 * project-card generic path). Unlike a project card — where authored
 * `infoText` REPLACES the behavior-derived immediate blocks — a corporation
 * ALWAYS auto-derives its STARTING RESOURCES (starting M€ + starting
 * production/stock/card-resources/draws) and its EFFECT/ACTION frames from the
 * co-located descriptions; `infoText` only AUGMENTS — it adds the bespoke
 * on-play rules the render can't carry (a first-in-game action, an opponent
 * penalty, a special-setup note) and may OVERRIDE a specific frame (splitting a
 * crammed one, or dropping a VP clause the author baked into an action string).
 */
function buildCorporationInformation(card: ICard, graphics: ReadonlyArray<GraphicBlockRef>, notes: Array<string>): {information: CardInformation, status: AuditEntry['status'], unlinked: Array<string>} {
  const renderData = card.metadata.renderData;
  const groups: Array<CardInfoGroup> = [];

  // 1) On-play zone: auto starting resources + authored immediate/note (augment).
  const pending: Array<Pending> = corpStartingBlocks(card, notes);
  let vpTextOverride: string | undefined;
  const suppress = new Set<string>();
  const authoredGroups: Array<CardInfoGroup> = [];
  const authored = card.metadata.infoText;
  const status: AuditEntry['status'] = authored !== undefined ? 'authored' : 'ok';
  if (authored !== undefined) {
    authored.forEach((entry, i) => {
      const kind = entry.kind ?? 'immediate';
      if (kind === 'victory-points') {
        vpTextOverride = entry.text;
        return;
      }
      if (kind === 'action-short' || kind === 'effect-short') {
        return; // not a block — `apply*Shorts` rides it on the frame's own
      }
      if (kind === 'effect' || kind === 'action') {
        const match = entry.tokens !== undefined ? matchCorpFrame(graphics, entry.tokens, renderData) : {};
        authoredGroups.push({kind, id: `authored:${kind}:${i}`, blocks: [{id: `${kind}:authored.${i}`, kind, text: key(entry.text), ...match}]});
        if (match.graphicId !== undefined) {
          suppress.add(match.graphicId); // this authored block took the frame over
        }
        return;
      }
      // immediate / remainder / note — join the on-play zone (a corporation's
      // authored text always augments), ordered by render position.
      pending.push({block: {id: `mech:authored.${i}`, kind: kind === 'remainder' ? 'immediate' : kind, text: key(entry.text)}, tokens: entry.tokens ?? []});
    });
  }
  const immediate = orderBehaviorBlocks(pending, graphics, renderData);
  if (immediate.length > 0) {
    groups.push({kind: 'immediate', id: 'immediate', blocks: immediate});
  }
  groups.push(...authoredGroups);

  // 2) Effect / action frames (auto), minus any an authored block took over.
  groups.push(...extractEffectActionGroups(card, graphics, notes, suppress));

  // 3) Special VP (Celestic / Arklight).
  const vpGroup = victoryPointsGroup(card, vpTextOverride, notes);
  if (vpGroup !== undefined) {
    groups.push(vpGroup);
  }

  const unlinked = [...immediate, ...authoredGroups.flatMap((g) => g.blocks)]
    .filter((b) => b.graphicId === undefined)
    .map((b) => (b.kind === 'note' ? `${b.id}(note)` : b.id));
  applyActionShorts(card, groups, notes);
  applyEffectShorts(card, groups, notes);
  return {information: {groups: orderInfoGroups(groups)}, status, unlinked};
}

/**
 * THE MONEY THE CARD PRINTS. Vitor is dealt 48 M€ — its printed 45 and the 3 its own effect pays for itself («including this») — and
 * the rules said «Start with 48 M€» beside a face of 45 and that very effect: 51, to whoever added them up.
 */
function printedStartingMoney(card: ICard): number | undefined {
  const dealt = (card as {startingMegaCredits?: number}).startingMegaCredits;
  const description = card.metadata?.description;
  const printed = /\bstart with (\d+) M€(?! production)/i.exec(typeof description === 'string' ? description : description?.text ?? '')?.[1];
  return printed === undefined ? dealt : Number(printed);
}

/**
 * A corporation's STARTING RESOURCES as on-play blocks: the starting M€ (which
 * lives outside `behavior`, in `startingMegaCredits`) plus the behavior-derived
 * production / stock / card-resource / draw bonuses. Reuses the SAME wording as
 * the project generator (`behaviorBlocks`) so a shared rule reads identically
 * everywhere; only structured draws (Pharmacy Union's «draw a Science card»)
 * need a corp-local line.
 */
function corpStartingBlocks(card: ICard, notes: Array<string>): Array<Pending> {
  const out: Array<Pending> = [];
  const mc = printedStartingMoney(card);
  if (typeof mc === 'number' && mc !== 0) {
    out.push({block: {id: 'mech:start.mc', kind: 'immediate', text: key(`Start with ${mc} M€.`)}, tokens: ['megacredits']});
  }
  for (const p of behaviorBlocks(card, notes) ?? []) {
    // A plain numeric draw is only Beginner Corporation's setup special («keep
    // all 10 for free, instead of choosing») — authored, not a bare «Draw 10».
    if (!p.block.id.startsWith('mech:drawCard')) {
      out.push(p);
    }
  }
  // Structured draws behaviorBlocks skips (it flags them complex): a corp's
  // tagged setup draw — Pharmacy Union «Draw a Science card».
  const b: Behavior | undefined = (card as {behavior?: Behavior}).behavior;
  for (const draw of drawCardsOf(b)) {
    if (typeof draw === 'number') {
      continue;
    }
    const count = typeof draw.count === 'number' ? draw.count : 1;
    // A NAMED search beyond a bare tag (PC03 Sagitta: «a card that has no tag») prints its rule from the ONE
    // descriptor — the corp-local «Draw a card.» would drop the rule.
    const search = drawSearchOf(count, draw);
    if (search !== undefined && Object.keys(search).some((field) => field !== 'count' && field !== 'tag')) {
      out.push({block: {id: 'mech:start.draw', kind: 'immediate', text: key(drawSearchSentence(search))}, tokens: ['cards']});
      continue;
    }
    const tag = draw.tag;
    const noun = count === 1 ? 'card' : 'cards';
    const article = count === 1 ? 'a' : `${count}`;
    out.push({
      block: {id: 'mech:start.draw', kind: 'immediate', text: key(tag !== undefined ? `Draw ${article} ${tag} ${noun}.` : `Draw ${article} ${noun}.`)},
      tokens: tag !== undefined ? [`tag-${tag}`, 'cards'] : ['cards'],
    });
  }
  return out;
}

function findVpText(card: ICard): string | undefined {
  const root = card.metadata.renderData;
  if (root === undefined || !isICardRenderRoot(root)) {
    return undefined;
  }
  for (const row of root.rows) {
    for (const node of row) {
      if (node !== undefined && typeof node !== 'string' && isICardRenderItem(node) &&
          node.type === CardRenderItemType.TEXT &&
          node.size === Size.TINY && node.isUppercase === true &&
          node.text !== undefined) {
        return node.text;
      }
    }
  }
  return undefined;
}

/* ── description seeding (bespoke fallback) ─────────────────────────── */

function descriptionText(card: ICard): string | undefined {
  const d = card.metadata.description;
  if (d === undefined) {
    return undefined;
  }
  return typeof d === 'string' ? d : d.text;
}

const REQUIREMENT_SENTENCE = /^(Requires?|It must|Oxygen must|Temperature must|Venus must|Must have)([^.]*\.|[^.]*$)\s*/;

function stripRequirementSentences(text: string, hasRequirements: boolean): string {
  if (!hasRequirements) {
    return text;
  }
  let out = text;
  while (REQUIREMENT_SENTENCE.test(out)) {
    out = out.replace(REQUIREMENT_SENTENCE, '');
  }
  return out.trim();
}

/** Rough count of sentences — a sentence terminator followed by space/end. */
function sentenceCount(text: string): number {
  return (text.match(/[.!?](\s|$)/g) ?? []).length;
}

/* ── the per-card builder ───────────────────────────────────────────── */

export function buildCardInformation(card: ICard, module: GameModule): CardInformation | undefined {
  if (!inPremiumScope({module, name: card.name}) || !SCOPE_TYPES.has(card.type)) {
    return undefined;
  }
  const notes: Array<string> = [];
  const groups: Array<CardInfoGroup> = [];
  const graphics = deriveGraphicIds(card.metadata.renderData);
  // A printed text's EXPANSION VARIANTS are keys the client prints instead (`metadata.textVariants`) — each is audited
  // for its translation like the block text it stands in for.
  for (const variant of card.metadata.textVariants ?? []) {
    key(variant.text);
    key(variant.variant);
  }
  const unlinked: Array<string> = [];

  // Corporations take a dedicated, hand-curated path (starting resources +
  // per-frame effects/actions + augmenting infoText) — never the project-card
  // seed/behavior/replace logic below.
  if (card.type === CardType.CORPORATION) {
    const corp = buildCorporationInformation(card, graphics, notes);
    audit.push({
      name: card.name,
      module,
      type: card.type,
      status: corp.status,
      // A corporation ALWAYS auto-derives its starting resources — `infoText`
      // only augments, so its on-play zone is never authored-in-place.
      onPlay: 'derived',
      blocks: corp.information.groups.reduce((acc, g) => acc + g.blocks.length, 0),
      requirementBlocks: 0,
      unlinkedBlocks: corp.unlinked,
      notes,
    });
    return corp.information.groups.length > 0 ? corp.information : undefined;
  }

  /* requirements */
  const requirements = card.requirements ?? [];
  const reqBlocks: Array<CardInfoBlock> = [];
  const reqSeen = new Map<string, number>();
  for (let i = 0; i < requirements.length; i++) {
    const descriptor = requirements[i];
    // A `cities {nextTo}` + `oceans` PAIR is ONE indivisible condition
    // («a city adjacent to an ocean») drawn as one composite graphic —
    // one composite block, not two misleading halves.
    const next = requirements[i + 1];
    if (descriptor.cities !== undefined && descriptor.nextTo === true &&
        next !== undefined && next.oceans !== undefined) {
      reqBlocks.push({
        id: 'req:city-next-to-ocean',
        kind: 'requirement',
        text: key(descriptor.all === true ?
          'Requires a city tile (any player) adjacent to an ocean.' :
          'Requires that you have a city tile adjacent to an ocean.'),
        graphicId: 'req:city-next-to-ocean',
      });
      i++; // consume the oceans half
      continue;
    }
    const type = requirementType(descriptor);
    const n = (reqSeen.get(type) ?? 0) + 1;
    reqSeen.set(type, n);
    const block = requirementBlock(descriptor, n, notes);
    if (block !== undefined) {
      reqBlocks.push(block);
    }
  }
  if (reqBlocks.length > 0) {
    groups.push({kind: 'requirements', id: 'requirements', blocks: reqBlocks});
  }

  /* immediate mechanics */
  let status: AuditEntry['status'] = 'ok';
  const authored = card.metadata.infoText;
  let vpTextOverride: string | undefined;
  let immediate: Array<CardInfoBlock> = [];
  const authoredGroups: Array<CardInfoGroup> = [];
  // Authored text REPLACES the derived on-play zone — but ONLY when it is text
  // about the CARD'S RULES. `action-short` (a caption for an action block) and
  // `victory-points` (the VP line) AUGMENT a different zone and produce no
  // block of their own, so a card carrying nothing else must keep deriving its
  // «при розыгрыше» from `behavior` / its printed description. Letting them
  // suppress it shipped a whole class of cards with an EMPTY on-play zone:
  // Saturn Surfing's «add 1 floater per Earth tag» vanished behind an action
  // caption, and Business Network's «−1 M€ production», Red Spot Observatory's
  // «draw 2 cards», Law Suit's «steal 3 M€» the same way.
  // An EMPTY array is the explicit «my rules are fully carried by my
  // effect/action frames» marker (Viral Enhancers, whose bare trigger row is
  // the effect's other half) — it keeps owning the zone.
  // Guards: `no mechanic DRAWN on the card face is left undescribed` +
  // `an augmenting infoText entry never switches the on-play derivation off`.
  // A `remainder` entry AUGMENTS too: it describes only the bespoke part and
  // joins the blocks the declarative part still derives (the Redux campaigns
  // shipped «add 3 neutral delegates» ALONE — authored as `immediate`, it had
  // switched off «gain 3 titanium · place a colony»).
  const authorsOnPlayZone = authored !== undefined &&
    (authored.length === 0 ||
      authored.some((entry) => entry.kind !== 'action-short' && entry.kind !== 'effect-short' && entry.kind !== 'victory-points' && entry.kind !== 'remainder'));
  const remainders: Array<Pending> = [];
  const takenRows = new Set<string>();
  if (authored !== undefined) {
    status = 'authored';
    authored.forEach((entry, i) => {
      const declared = entry.kind ?? 'immediate';
      if (declared === 'victory-points') {
        vpTextOverride = entry.text;
        return;
      }
      if (declared === 'action-short' || declared === 'effect-short') {
        return; // not a block — `apply*Shorts` rides it on the frame's own
      }
      if (declared === 'remainder' && !authorsOnPlayZone) {
        remainders.push({block: {id: `mech:authored.${i}`, kind: 'immediate', text: key(entry.text)}, tokens: entry.tokens ?? []});
        return;
      }
      const kind = declared === 'remainder' ? 'immediate' : declared;
      let match: GraphicMatch = {};
      if (entry.tokens !== undefined) {
        const hit = matchGraphic(graphics, entry.tokens, card.metadata.renderData, takenRows);
        if (hit.graphicId !== undefined && hit.nodeIndex !== undefined) {
          takenRows.add(`${hit.graphicId}#${hit.nodeIndex}`);
        }
        match = graphicOf(hit);
      }
      const block: CardInfoBlock = {
        id: `mech:authored.${i}`,
        kind,
        text: key(entry.text),
        ...match,
      };
      // Ongoing rules drawn as raw rows (no effect node) get their own group.
      if (kind === 'effect' || kind === 'action') {
        authoredGroups.push({kind, id: `authored:${kind}:${i}`, blocks: [block]});
      } else {
        immediate.push(block);
      }
    });
  }
  let onPlay: AuditEntry['onPlay'] = authorsOnPlayZone && immediate.length > 0 ? 'authored' : 'none';
  if (!authorsOnPlayZone && remainders.length > 0) {
    // The bespoke remainder is described by the card itself — the declarative
    // part derives as ever; one list, sorted by render position.
    const derived = behaviorBlocks(card, notes) ?? [];
    immediate = orderBehaviorBlocks([...derived, ...remainders], graphics, card.metadata.renderData);
    onPlay = 'derived';
    if (notes.includes('behavior-partial')) {
      status = 'needs-curation';
    }
  } else if (!authorsOnPlayZone) {
    const pending = behaviorBlocks(card, notes);
    const hasBespoke = hasBespokePlay(card);
    if (pending !== undefined && pending.length > 0 && !hasBespoke && !notes.includes('behavior-partial')) {
      immediate = orderBehaviorBlocks(pending, graphics, card.metadata.renderData);
      onPlay = 'derived';
    } else if (pending !== undefined && pending.length > 0) {
      // Declarative part + a bespoke remainder → keep the canonical blocks,
      // flag for curation (the bespoke part is not yet described).
      immediate = orderBehaviorBlocks(pending, graphics, card.metadata.renderData);
      onPlay = 'derived';
      status = 'needs-curation';
    } else {
      // Fully bespoke — seed a single block from the printed description
      // (requirement sentences stripped: they live in requirement blocks).
      // Text-only rows (the vpText fine print) are NOT mechanic graphics.
      const mechRows = graphics.filter((g) => g.kind === 'row' && !g.tokens.every((token) => token === 'text' || token === 'plate'));
      const description = descriptionText(card);
      const cleaned = description === undefined ? '' : stripRequirementSentences(description, requirements.length > 0);
      // A card that draws NO on-play mechanic row has no on-play zone: with its
      // rules already carried by a described effect/action frame or an authored
      // VP line, the printed prose would only duplicate them in a phantom «при
      // розыгрыше» (St. Joseph of Cupertino Mission and Vermin print their VP
      // rule as the description). Special Design is what this must NOT touch —
      // it draws its whole rule as a text plate and owns no frame, so the
      // description is its ONLY text source and still seeds.
      const root = isICardRenderRoot(card.metadata.renderData) ? card.metadata.renderData : undefined;
      const describedElsewhere = vpTextOverride !== undefined || (root !== undefined && graphics.some((g) =>
        (g.kind === 'effect' || g.kind === 'action') && frameDescription(frameNodeOf(root, g)) !== undefined));
      if (cleaned.length > 0 && (mechRows.length > 0 || !describedElsewhere)) {
        immediate = [{
          id: 'mech:description',
          kind: 'immediate',
          text: key(cleaned),
          graphicId: mechRows.length === 1 ? mechRows[0].id : undefined,
        }];
        onPlay = 'seeded';
        status = mechRows.length <= 1 ? 'seeded' : 'needs-curation';
        // A seeded block that is actually SEVERAL sentences reads as one
        // run-on paragraph in the fullscreen panel (the design wants one line
        // per bonus). Flag it as a curation candidate — the fix is co-located
        // `infoText` splitting it (the generator never prose-splits at runtime).
        if (sentenceCount(cleaned) > 1) {
          notes.push('seeded-run-on: multi-sentence description — split into infoText');
        }
      } else if (mechRows.length > 0 && !describedElsewhere) {
        status = 'needs-curation';
        notes.push('no text source for graphic rows');
      } else if (mechRows.length > 0) {
        // The card's rules live in DESCRIBED effect/action frames and the bare
        // rows are their spliced causes (the Viral Enhancers shape: a raw tag
        // row feeding an `eb.empty().startEffect` frame). Not a curation gap —
        // but keep it visible: a genuinely undescribed on-play row beside a
        // described frame would land here too.
        notes.push('bare rows beside described frames (spliced causes?)');
      }
    }
  }
  if (immediate.length > 0) {
    groups.push({kind: 'immediate', id: 'immediate', blocks: immediate});
  }
  groups.push(...authoredGroups);
  // Track EVERY unlinked block, INCLUDING notes — a `note` about the card's own
  // tile/graphic (New Holland «counts as a city and an ocean») must still tether;
  // excluding notes hid that class from the audit. Legit graphic-less notes /
  // sequencing steps stay in the list for review (the guard fails only on a
  // block that references THIS card's own tile).
  for (const block of [...immediate, ...authoredGroups.flatMap((g) => g.blocks)]) {
    if (block.graphicId === undefined) {
      unlinked.push(block.kind === 'note' ? `${block.id}(note)` : block.id);
    }
  }

  /* effects & actions from the DSL nodes (project cards draw them directly) */
  groups.push(...extractEffectActionGroups(card, graphics, notes, new Set()));

  /* special victory points */
  const vpGroup = victoryPointsGroup(card, vpTextOverride, notes);
  if (vpGroup !== undefined) {
    groups.push(vpGroup);
  }

  applyActionShorts(card, groups, notes);
  applyEffectShorts(card, groups, notes);

  audit.push({
    name: card.name,
    module,
    type: card.type,
    status,
    onPlay,
    blocks: groups.reduce((acc, g) => acc + g.blocks.length, 0),
    requirementBlocks: reqBlocks.length,
    unlinkedBlocks: unlinked,
    notes,
  });

  return groups.length > 0 ? {groups: orderInfoGroups(groups)} : undefined;
}

function hasBespokePlay(card: ICard): boolean {
  // Detect an override ANYWHERE in the prototype chain, not just the card's own
  // class: an Ares/promo subclass (GreatDamAres → GreatDamPromo) INHERITS its
  // parent's bespoke tile placement, so an own-prototype `hasOwnProperty` check
  // missed it — the card looked fully declarative and its bespoke tile (+ its
  // adjacency bonus) silently vanished from the derived info. Comparing the
  // resolved method against the base `Card` no-op catches an override at any
  // depth.
  const fn = (card as {bespokePlay?: unknown}).bespokePlay;
  return typeof fn === 'function' && fn !== Card.prototype.bespokePlay;
}

type GraphicMatch = {graphicId?: string, graphicNode?: string};
/** matchGraphic + the RENDER POSITION of the matched node (for block ordering). */
type GraphicMatchPos = GraphicMatch & {rowIndex?: number, nodeIndex?: number};

/**
 * Match a block's wanted tokens to a graphic ROW, and — within it — to the
 * EXACT top-level node that produced the matching token (`graphicNode`, via
 * the shared `nodeGraphicToken` derivation). The node is what the fullscreen
 * annotation layer tethers to: a row hosting several mechanics gives each
 * block its own semantic anchor instead of one ambiguous section anchor.
 * Also returns the matched node's `rowIndex`/`nodeIndex` — the render reading
 * position `orderBehaviorBlocks` sorts by (never serialized into the block).
 */
function matchGraphic(
  graphics: ReadonlyArray<GraphicBlockRef>,
  tokens: ReadonlyArray<string>,
  renderData: ICard['metadata']['renderData'],
  taken?: Set<string>): GraphicMatchPos {
  // RESERVED address `tags` → the card's tag cluster (like `req:*`/`vp`) — for a
  // rule ABOUT the printed tags that has no mechanic row (Research Coordination's
  // wild-tag rule points at the wild medallion, not a phantom render row).
  if (tokens.includes('tags')) {
    return {graphicId: 'tags'};
  }
  const root = renderData !== undefined && isICardRenderRoot(renderData) ? renderData : undefined;
  const find = (skipTaken: boolean): GraphicMatchPos | undefined => {
    for (const ref of graphics) {
      if (ref.kind !== 'row') {
        continue;
      }
      for (const wanted of tokens) {
        if (!ref.tokens.some((have) => have === wanted || have.startsWith(wanted))) {
          continue;
        }
        const skip = skipTaken ? (i: number) => taken?.has(`${ref.id}#${i}`) === true : undefined;
        const {node, nodeIndex} = matchRowNode(root?.rows[ref.rowIndex], wanted, skip);
        if (skipTaken && nodeIndex === undefined) {
          continue; // every node of this row that could carry the block is spoken for
        }
        return {graphicId: ref.id, graphicNode: node, rowIndex: ref.rowIndex, nodeIndex};
      }
    }
    return undefined;
  };
  // Several blocks of ONE card can want the same token — Sponsored Academies
  // writes «discard 1 card» / «draw 3 cards» / «all opponents draw 1 card» and
  // the render draws three `cards` graphics across two rows. Taking the first
  // match every time anchored all three to the discard graphic and left the two
  // draw graphics described by nothing. An ANCHOR already spoken for therefore
  // steps aside for a still-free one; when none is left, the block falls back to
  // sharing (two blocks about ONE graphic — Desperate Measures' rule and its
  // fine print — stay together).
  return (taken === undefined ? undefined : find(true)) ?? find(false) ?? {};
}

/** Only the serializable half of a match (drops the ordering position). */
function graphicOf(match: GraphicMatchPos): GraphicMatch {
  return {graphicId: match.graphicId, graphicNode: match.graphicNode};
}

/**
 * Attach the CURATED SHORT CAPTIONS (`infoText` entries of kind
 * `action-short` / `effect-short`) to the action/effect blocks they describe.
 *
 * A short is not a block of its own: it rides its block as `short`, so every
 * consumer reads ONE record — the full rule and the caption the console
 * browser paints beside the printed formula. Targeting is by GRAPHIC
 * (`tokens`), with the unambiguous single-action/effect card needing none;
 * anything the generator cannot place lands in the audit instead of guessing.
 * Frames that share ONE content signature (TR84 Titan Holdings: «2 [leverage]
 * → [delegate]» over «4 [leverage] → [delegate][delegate]» — the ids differ
 * only by the `~N` of their repeat) cannot be told apart by a token: there the
 * captions are authored WITHOUT tokens, ONE PER FRAME, in the printed order,
 * and land by that order — the author's order, never a guess.
 */
function applyShortCaptions(
  card: ICard,
  groups: ReadonlyArray<CardInfoGroup>,
  notes: Array<string>,
  infoKind: 'action-short' | 'effect-short',
  blockKind: 'action' | 'effect'): void {
  const authored = card.metadata.infoText?.filter((entry) => entry.kind === infoKind) ?? [];
  if (authored.length === 0) {
    return;
  }
  const blocks = groups
    .filter((g) => g.kind === blockKind)
    .flatMap((g) => g.blocks.filter((b) => b.kind === blockKind));
  // One untokened caption per frame, in the printed order (the groups come in render order).
  const byOrder = blocks.length > 1 && authored.length === blocks.length && authored.every((entry) => entry.tokens === undefined);
  for (const [i, entry] of authored.entries()) {
    if (byOrder) {
      blocks[i].short = key(entry.text);
      continue;
    }
    let target: CardInfoBlock | undefined;
    if (entry.tokens !== undefined) {
      // A frame's graphic id IS its formula's content signature
      // (`g:action(megacredits,titanium,res-asteroid)`), so a token unique to
      // ONE of the card's frames addresses it exactly — and ambiguity is an
      // audit note rather than a coin flip.
      const tokens = entry.tokens;
      const hits = blocks.filter((b) => {
        const id = b.graphicId;
        return id !== undefined && tokens.every((t) => id.includes(t));
      });
      target = hits.length === 1 ? hits[0] : undefined;
    } else if (blocks.length === 1) {
      target = blocks[0];
    }
    if (target === undefined) {
      notes.push(`${infoKind} without an unambiguous ${blockKind} target: "${entry.text}"`);
      continue;
    }
    target.short = key(entry.text);
  }
}

function applyActionShorts(card: ICard, groups: ReadonlyArray<CardInfoGroup>, notes: Array<string>): void {
  applyShortCaptions(card, groups, notes, 'action-short', 'action');
}

/** The effects-explorer twin — captions ride the derived EFFECT blocks. */
function applyEffectShorts(card: ICard, groups: ReadonlyArray<CardInfoGroup>, notes: Array<string>): void {
  applyShortCaptions(card, groups, notes, 'effect-short', 'effect');
}

/**
 * Match an authored CORPORATION effect/action block to its FRAME first (its own
 * engraved effect/action frame — Celestic's «add a floater» action), falling
 * back to a mechanic ROW when the corp draws its rule as plain text with no
 * frame (Arcadian, whose rules anchor to the starting community marker).
 * `matchGraphic` alone only sees 'row' refs, so a frame override needs this.
 */
function matchCorpFrame(graphics: ReadonlyArray<GraphicBlockRef>, tokens: ReadonlyArray<string>, renderData: ICard['metadata']['renderData']): GraphicMatch {
  for (const ref of graphics) {
    if (ref.kind !== 'effect' && ref.kind !== 'action') {
      continue;
    }
    for (const wanted of tokens) {
      if (ref.tokens.some((have) => have === wanted || have.startsWith(wanted))) {
        return {graphicId: ref.id};
      }
    }
  }
  return graphicOf(matchGraphic(graphics, tokens, renderData));
}

/**
 * Order the behavior-derived immediate blocks by their RENDER reading position
 * (row, then node within the row) so the sequence the player reads TOP-TO-BOTTOM
 * matches the card graphic — which is authored to match the real on-play
 * execution order. The `behaviorBlocks` emission order is a FIXED key order
 * (spend → production → stock → … → tile) that can disagree with the render;
 * this sort is the single place that reconciles it. A stable sort keeps
 * same-position (or unmatched) blocks in their original behavior order.
 */
function orderBehaviorBlocks(pending: ReadonlyArray<Pending>, graphics: ReadonlyArray<GraphicBlockRef>, renderData: ICard['metadata']['renderData']): Array<CardInfoBlock> {
  const positioned = pending.map((p) => {
    const m = matchGraphic(graphics, p.tokens, renderData);
    return {
      block: {...p.block, ...graphicOf(m)},
      row: m.rowIndex ?? Number.MAX_SAFE_INTEGER,
      node: m.nodeIndex ?? Number.MAX_SAFE_INTEGER,
    };
  });
  positioned.sort((a, b) => (a.row - b.row) || (a.node - b.node));
  return positioned.map((p) => p.block);
}

/** The first row node whose token matches — same rule as the row match.
 *  `skip` passes over anchors an earlier block of the same card already took. */
function matchRowNode(row: ReadonlyArray<ItemType> | undefined, wanted: string, skip?: (nodeIndex: number) => boolean): {node?: string, nodeIndex?: number} {
  if (row === undefined) {
    return {};
  }
  for (let i = 0; i < row.length; i++) {
    const token = nodeGraphicToken(row[i]);
    if (token !== undefined && (token === wanted || token.startsWith(wanted)) && skip?.(i) !== true) {
      return {node: token, nodeIndex: i};
    }
  }
  return {};
}

/* ── artifacts ──────────────────────────────────────────────────────── */

export function writeCardInfoArtifacts(): void {
  // LOCALIZATION VALIDATION only — the generator never writes locale files.
  const missingTranslations: Record<string, Array<string>> = {};
  for (const lang of ENFORCED_LOCALES) {
    const keys = keysOfLocale(lang);
    const missing = [...usedKeys].filter((k) => !keys.has(k)).sort();
    if (missing.length > 0) {
      missingTranslations[lang] = missing;
    }
  }

  const summary = {
    total: audit.length,
    byStatus: audit.reduce((acc, e) => {
      acc[e.status] = (acc[e.status] ?? 0) + 1;
      return acc;
    }, {} as Record<string, number>),
    requirementBlocks: audit.reduce((acc, e) => acc + e.requirementBlocks, 0),
    totalBlocks: audit.reduce((acc, e) => acc + e.blocks, 0),
    cardsWithUnlinkedBlocks: audit.filter((e) => e.unlinkedBlocks.length > 0).map((e) => e.name),
    missingTranslations,
    needsCuration: audit.filter((e) => e.status === 'needs-curation').map((e) => e.name),
    seeded: audit.filter((e) => e.status === 'seeded').map((e) => e.name),
    // Seeded cards whose single block is a multi-sentence run-on paragraph —
    // the worklist for splitting into per-bonus lines via co-located infoText.
    seededRunOn: audit.filter((e) => e.notes.some((n) => n.startsWith('seeded-run-on'))).map((e) => e.name),
  };
  fs.writeFileSync('src/genfiles/cardInfoAudit.json', JSON.stringify({summary, cards: audit}, null, 1) + '\n');
  const missingCount = Object.values(missingTranslations).reduce((acc, list) => acc + list.length, 0);
  console.log(`card info: ${audit.length} cards, ${summary.totalBlocks} blocks ` +
    `(${summary.requirementBlocks} requirements); status: ${JSON.stringify(summary.byStatus)}; ` +
    `missing translations: ${missingCount}; needs curation: ${summary.needsCuration.length}`);
}
