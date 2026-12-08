/*
 * PREMIUM CARD ICONS — the ONE mapping from render-DSL vocabulary to icon
 * assets for the premium card face.
 *
 * Deliberately returns raw asset URLs (the component inline-styles
 * `background-image`) instead of legacy CSS classes: the legacy icon rules
 * are scoped under `.card-container` (cards_v2.less) and reusing them would
 * drag the whole legacy cascade into the new renderer. Sizing/effects live
 * in premium_card.less on GENERIC `.pcard-ic` classes.
 *
 * An unmapped item type resolves to `undefined` → the mechanics renderer
 * draws a labelled fallback chip and warns once in dev (the coverage guard
 * test lists the gaps per module).
 */

import {AltSecondaryTag} from '@/common/cards/render/AltSecondaryTag';
import {CardRenderItemType} from '@/common/cards/render/CardRenderItemType';
import {ICardRenderItem, ICardRenderTile} from '@/common/cards/render/Types';
import {CardResource} from '@/common/CardResource';
import {GameModule} from '@/common/cards/GameModule';
import {CardType} from '@/common/cards/CardType';
import {Tag} from '@/common/cards/Tag';
import {Resource} from '@/common/Resource';
import {TileType} from '@/common/TileType';
import {Color} from '@/common/Color';
import {PartyName} from '@/common/turmoil/PartyName';
import {requirementPartyEmblem} from './partyEmblems';
import {BoardCountedTile, ResolutionCountMetric} from '@/common/parliament/resolutionCounts';

export type MechIconSpec =
  | {kind: 'img', url: string, mod?: string}
  /** A localized text plate (prelude / award / milestone / ignore-global-req).
   *  `text` is the English i18n KEY — the component translates it. */
  | {kind: 'label', text: string, accent?: 'prelude' | 'award' | 'waived'}
  /** A value-bearing light token (trade discount) — the amount rides `amountInside`. */
  | {kind: 'token'}
  /** A premium player cube (community) — the SAME 3D board marker,
   *  rendered on the card in a representative colour (player-agnostic face). */
  | {kind: 'cube', color: Color}
  /** The Mars Nomads camp — the SAME NomadToken the board renders (dark
   *  iridium module, copper seams, engraved wayfinder), never a player cube. */
  | {kind: 'nomad'}
  /** The CEO once-per-game action marker (`opgArrow`) — an engraved «1×»
   *  capsule + the shared action-gold arrow (`.pcard-opg`). Replaces the
   *  legacy red «OPG» PNG with a premium-native, language-neutral glyph;
   *  the prose zone states the «once per game» rule in words. */
  | {kind: 'opg'}
  /** A card that prints `tag` and a VP icon (Turmoil Redux) — `PremiumVpCardGlyph`. */
  | {kind: 'vpCard', tag?: Tag}
  /** A card with a requirement of ANY party (Turmoil Redux TR13) — `PremiumPartyRequirementGlyph`; `waived` = the plate STRUCK (TR70: the next card ignores it). */
  | {kind: 'partyRequirement', waived?: true}
  /**
   * ONE NAMED PARTY's seal (Turmoil Redux TR62 — «[Mars First] = [Reds]»): the party's emblem from the ONE table
   * (`partyEmblems.ts`); `stacked` overlaps the seal before it (the scan's pair), `caption` the English key printed
   * under the pair («Ruling»).
   */
  | {kind: 'partySeal', party: PartyName, url: string, stacked?: true, caption?: string}
  /**
   * A card that HOLDS resources (Turmoil Redux TR53) — `PremiumResourceCardGlyph`; `wild` — the holder carries the
   * WILD «?» instead of its cubes (RX41 Tax Breaks: «a KIND of resource on your cards», the item's secondary mark).
   */
  | {kind: 'resourceCard', wild?: true}
  /** «Your cube on a party's banner» (Turmoil Redux Septem Tribus:redux) — `PremiumBannerCubeGlyph`. */
  | {kind: 'bannerCube'}
  | {kind: 'glyph', glyph: string};

const RES = 'assets/resources';
const TILES = 'assets/tiles';
const GLOBALS = 'assets/global-parameters';
const TAGS = 'assets/tags';
const MISC = 'assets/misc';
const PROMO = 'assets/promo';

/** Card-resource key → filename under assets/resources (lowercase, spaces→hyphens). */
function cardResourceKey(resource: CardResource): string {
  return resource.toLowerCase().replaceAll(' ', '-');
}

export function cardResourceIconUrl(resource: CardResource): string {
  if (resource === CardResource.RESOURCE_CUBE) {
    return 'assets/cube.png'; // the one card resource living outside assets/resources
  }
  return `${RES}/${cardResourceKey(resource)}.png`;
}

export function tagIconUrl(tag: Tag): string {
  return `${TAGS}/${tag}.png`;
}

/*
 * The tag art whose disc does NOT fill its PNG. Every other tag fills its
 * square edge to edge (plant / moon / crime …) or ends in its OWN silver ring
 * (building / space / science …), which the face shows inside its gold ring on
 * purpose. Earth and Mars are bare planet spheres with a transparent margin of
 * ~8% on each side (alpha bbox 535 / 538 of 640), so at `cover` / `contain`
 * they sat a size smaller than their neighbours, with a dark gap inside the
 * medallion ring. Zoom = 640 / bbox, so the sphere lands at the box edge.
 * Re-measure when a tag PNG is replaced.
 */
const TAG_ART_FILL: Partial<Record<Tag, number>> = {
  [Tag.EARTH]: 1.18,
  [Tag.MARS]: 1.18,
};

/**
 * A tag icon as an inline style — the art plus, for a planet sphere, the zoom
 * that seats it like every other tag. Every face surface that prints a tag
 * draws it in a square, centred box, so a percentage size is exact there.
 */
export function tagIconStyle(tag: Tag): Record<string, string> {
  const fill = TAG_ART_FILL[tag];
  const style: Record<string, string> = {backgroundImage: `url(${tagIconUrl(tag)})`};
  if (fill !== undefined) {
    style.backgroundSize = `${Math.round(fill * 100)}%`;
  }
  return style;
}

/**
 * THE COUNTED OBJECT of a «for every X you have» rule, as a DRAWING
 * (`PremiumCountGlyph.vue`). It lives with the face's icon vocabulary because
 * the face prints the same objects: a CARD that carries a tag and a VP icon
 * («per Building card with a VP icon»), ONE printed TAG («per Power tag»),
 * SEVERAL printed tags added up («per Venus and Jovian tag» — the medallions
 * joined by the face's own «+», exactly as the card prints them), or a TILE
 * («per space city» — the city pictogram with the footnote spark, the very
 * drawing the face and the chairman quest print for one), or a player METRIC
 * («per complete set of 5 TR over 15» — the rating badge the face prints for
 * `b.tr()`, alone: the threshold and the step are the reading's words).
 * The rules that USE it are the parliament's (`influenceYieldModel`).
 */
export type CountedObjectGlyph =
  | {kind: 'vp-card', tag: Tag}
  | {kind: 'tag', tag: Tag}
  | {kind: 'tags', tags: ReadonlyArray<Tag>}
  | {kind: 'tile', tile: BoardCountedTile}
  | {kind: 'metric', metric: ResolutionCountMetric}
  /**
   * PRODUCTION STEPS over a list of resources («per step of steel, titanium
   * and energy production» — Industrialist Budget): the resources' own icons
   * joined by «+» INSIDE the production frame the face prints for `b.production(…)`,
   * so the reading and the card draw the same object. Bare cubes would read
   * as the supply; a card as another rule.
   */
  | {kind: 'production', resources: ReadonlyArray<Resource>}
  /**
   * The player's COLONIES («1 M€ production per colony you have» — Jovian Tax
   * Rights): the colony tile the face prints for `b.colonies()`, alone — a
   * CUBE is what is counted, and the tile is its only drawing (a card would
   * state another rule, a bare cube would read as a resource).
   */
  | {kind: 'colony'}
  /**
   * A CARD OF A TYPE («1 M€ for each BLUE project card you have in play» —
   * Vertical Integration): the card cover wearing the type's header band, the
   * physical game's own «blue card» / «green card» glyph and the very item
   * the chairman quests print (`b.cards(n, {secondaryTag: BLUE})`). A tag
   * medallion would state a rule about tags; a bare cover would read «per
   * card you have»; the VP card would ask for an icon nobody asked for.
   */
  | {kind: 'type-card', cardType: CardType.ACTIVE | CardType.AUTOMATED}
  /**
   * A CARD THAT ALREADY HOLDS A RESOURCE («each of your cards that already has
   * a resource» — Sponsored Projects): the white card with its three cubes the
   * face prints for `b.resourceCard()` (TR53's holder) — what is counted is the
   * card BY WHAT IT HOLDS, so neither a tag nor a bare cover states the rule.
   * `wild` — the same holder with ONE printed «?» (Tax Breaks: «each different
   * KIND of resource on your cards»): the face's own drawing of that count.
   */
  | {kind: 'resource-card', wild?: true};

/**
 * THE COVER a card glyph is drawn on, and the BAND modifier its TYPE wears —
 * the SAME asset and the SAME class the face's mechanics print for
 * `b.cards(n, {secondaryTag: BLUE})` (see `CardRenderItemType.CARDS` below),
 * so a counted «blue card» and the card's own graphic can never draw two
 * different blue cards.
 */
export function countedCardCoverUrl(): string {
  return `${RES}/card.webp`;
}

/**
 * «A CARD WITH A REQUIREMENT» — the ONE mark of the concept (PL-1691): the same cover carrying the face's own
 * requirements banner, EMPTY as the printed symbol is (no «MIN», no word — language-neutral). Built from the
 * cover by `scripts/make-card-requirement-icon.mjs`. Read by the face (`cards(n, {secondaryTag: REQ})`), the
 * quest footnote (`requirementPlate`), the TR68 requirement chip, the hand's reason badge and the draw search's
 * rule — never a second drawing.
 */
export const CARD_REQUIREMENT_ICON = `${MISC}/card-requirement.webp`;

/**
 * «NO TAGS» — the crossed blank tag of the tag family (`tag-none.png`, the print's own glyph): the face's `noTags()`
 * item, the corner mark of a card that has no tag (PC03 Sagitta's draw — `AltSecondaryTag.NO_TAGS`), the draw search's
 * rule «без меток», the rail's «без меток» cell. One concept, one mark — never a second drawing.
 */
export const NO_TAGS_ICON = `${TAGS}/tag-none.png`;

export function cardTypeBandMod(cardType: CardType.ACTIVE | CardType.AUTOMATED): string {
  return cardType === CardType.ACTIVE ? 'type-blue' : 'type-green';
}

/**
 * The pictogram of a counted COLONY — the SAME asset the face's mechanics
 * print for the render item (`b.colonies()` → `CardRenderItemType.COLONIES`),
 * so the glyph of a reading and the graphic of the card can never draw two
 * different colonies.
 */
export function countedColonyIconUrl(): string {
  return `${TILES}/colony.png`;
}

/**
 * The badge of a counted METRIC — the SAME asset the face's mechanics print
 * for the render item (`b.tr()` → `CardRenderItemType.TR`), so the glyph of a
 * reading and the graphic of the card can never draw two different ratings.
 */
export function countedMetricIconUrl(metric: ResolutionCountMetric): string {
  switch (metric) {
  case 'terraformRating': return `${RES}/tr.png`;
  }
}

/**
 * The pictogram of a counted TILE — the SAME asset the face's mechanics print
 * for the render item (`b.city()` → `CardRenderItemType.CITY`), so the glyph
 * of a reading and the graphic of the card can never draw two different
 * cities.
 */
export function countedTileIconUrl(tile: BoardCountedTile): string {
  switch (tile) {
  case 'spaceCity': return `${TILES}/city.png`;
  case 'marsCity': return `${TILES}/city.png`;
  }
}

/**
 * Does the counted TILE carry the face's footnote spark (`.pcard-sym--asterix`)?
 * The spark is the physical card's «*» — the SPACE city's mark (a city on a
 * reserved area off Mars); a city ON Mars prints bare (Migration Funding,
 * Skyscrapers), and a spark on it would read as the other rule. The glyph
 * draws exactly what the face draws.
 */
export function countedTileSpark(tile: BoardCountedTile): boolean {
  switch (tile) {
  case 'spaceCity': return true;
  case 'marsCity': return false;
  }
}

/** Standard-resource icon (production requirements, reserve units). */
const STANDARD_RESOURCE_URL: Readonly<Record<Resource, string>> = {
  [Resource.MEGACREDITS]: `${RES}/megacredit.png`,
  [Resource.STEEL]: `${RES}/steel.png`,
  [Resource.TITANIUM]: `${RES}/titanium.png`,
  [Resource.PLANTS]: `${RES}/plant.png`,
  [Resource.ENERGY]: `${RES}/power.png`,
  [Resource.HEAT]: `${RES}/heat.png`,
};

export function standardResourceIconUrl(resource: Resource): string {
  return STANDARD_RESOURCE_URL[resource];
}

/**
 * The printed «?» — «any one standard resource» (`CardRenderItemType.WILD`, the face's own `wild.png`). ONE file, ONE
 * meaning: the face prints it, and the console's palette of the six resources wears it as its group's emblem.
 */
export function wildIconUrl(): string {
  return `${RES}/wild.png`;
}

/**
 * Direct item-type → asset table. Covers the full vocabulary of the premium
 * scope (project + prelude cards of the in-scope modules) plus every exotic
 * type that has a clean shipped asset — an entry missing here degrades to
 * the labelled fallback chip, never a broken image.
 */
/**
 * THE HEX TILES — the printed items whose art is a Mars TILE (a pointy-top hex
 * with its own outline): the city, the greenery, the ocean, the empty / golden
 * / special tile, the hazard, the adjacency bonus. They wear `pcard-ic--hex`,
 * so a frame drawn AROUND the tile follows the hex (the «any player» ring —
 * TR45 / every `{all}` tile) instead of the square icon box the rest of the
 * vocabulary sits in. Inert without a frame.
 */
export const HEX_TILE_ITEMS: ReadonlySet<CardRenderItemType> = new Set([
  CardRenderItemType.CITY,
  CardRenderItemType.GREENERY,
  CardRenderItemType.OCEANS,
  CardRenderItemType.EMPTY_TILE,
  CardRenderItemType.EMPTY_TILE_GOLDEN,
  CardRenderItemType.EMPTY_TILE_SPECIAL,
  CardRenderItemType.HAZARD_TILE,
  CardRenderItemType.ADJACENCY_BONUS,
]);

const ITEM_ICON_URL: Partial<Record<CardRenderItemType, string>> = {
  [CardRenderItemType.MEGACREDITS]: `${RES}/megacredit.png`,
  [CardRenderItemType.STEEL]: `${RES}/steel.png`,
  [CardRenderItemType.TITANIUM]: `${RES}/titanium.png`,
  [CardRenderItemType.PLANTS]: `${RES}/plant.png`,
  [CardRenderItemType.ENERGY]: `${RES}/power.png`,
  [CardRenderItemType.HEAT]: `${RES}/heat.png`,
  [CardRenderItemType.CARDS]: `${RES}/card.webp`,
  [CardRenderItemType.TR]: `${RES}/tr.png`,
  [CardRenderItemType.WILD]: `${RES}/wild.png`,
  [CardRenderItemType.ONE]: `${RES}/one.png`,

  [CardRenderItemType.TEMPERATURE]: `${GLOBALS}/temperature.png`,
  [CardRenderItemType.OXYGEN]: `${GLOBALS}/oxygen.png`,
  [CardRenderItemType.VENUS]: `${GLOBALS}/venus.png`,
  [CardRenderItemType.OCEANS]: `${TILES}/ocean.png`,

  [CardRenderItemType.CITY]: `${TILES}/city.png`,
  // The PLAIN greenery (the classic-card default). The oxygen-raising variant
  // (secondaryTag OXYGEN) resolves to greenery.png in mechItemIcon — the O₂
  // symbol is baked into that asset.
  [CardRenderItemType.GREENERY]: `${TILES}/greenery_no_O2.png`,
  [CardRenderItemType.EMPTY_TILE]: `${TILES}/empty.png`,
  [CardRenderItemType.EMPTY_TILE_GOLDEN]: `${TILES}/adjacency_bonus.png`,
  // The «special tile» glyph (`b.specialTile()` — a chairman quest's «city OR special tile»): the
  // board's own special-tile art, never the raw item-type placeholder.
  [CardRenderItemType.EMPTY_TILE_SPECIAL]: `${TILES}/special.png`,
  [CardRenderItemType.HAZARD_TILE]: `${TILES}/hazard.png`,

  // Colonies expansion — the trade-track colony icon + the trade token.
  [CardRenderItemType.COLONIES]: `${TILES}/colony.png`,
  [CardRenderItemType.TRADE]: `${TILES}/trade.png`,

  // Promo special icons that ship a clean asset.
  [CardRenderItemType.CATHEDRAL]: `${PROMO}/cathedral.png`,
  [CardRenderItemType.CITY_OR_SPECIAL_TILE]: `${PROMO}/city-or-special-tile.png`,

  // «a corporation card» / «a card slot on Self-replicating Robots» — corp
  // cards render on the same premium face as project cards, so the generic
  // card cover (the playground card-back texture) IS the corporation glyph.
  [CardRenderItemType.CORPORATION]: `${RES}/card.webp`,
  [CardRenderItemType.SELF_REPLICATING]: `${RES}/card.webp`,

  // Tag markers with dedicated art.
  [CardRenderItemType.NO_TAGS]: NO_TAGS_ICON,
  [CardRenderItemType.DIVERSE_TAG]: `${TAGS}/diverse.png`,

  [CardRenderItemType.DELEGATES]: `${MISC}/delegate.svg`,
  // The NEUTRAL delegate (Turmoil Redux TR03 — «add up to 3 neutral delegates»): the dark figure as an
  // asset of its own, never the white one dimmed (the console strips `filter`).
  [CardRenderItemType.NEUTRAL_DELEGATE]: `${MISC}/delegate-neutral.svg`,
  // THE CHAIR — the one mark of the chairmanship (T10; the owner: «заменить креслом везде»), never upstream's bust.
  [CardRenderItemType.CHAIRMAN]: `${MISC}/chair.svg`,
  [CardRenderItemType.INFLUENCE]: `${MISC}/influence.svg`,
  // Turmoil Redux (TR84): «a planet tag» — the scan's white tag disc with a ringed planet, ONE file for the five planets.
  [CardRenderItemType.PLANET_TAG]: `${MISC}/planet-tag.svg`,
  [CardRenderItemType.FIRST_PLAYER]: `${MISC}/first-player.png`,
  // Turmoil Redux: the winner-of-the-vote star beside a resolution's winner-only part.
  [CardRenderItemType.VOTE_WINNER]: `${MISC}/vote-winner.svg`,
  // Turmoil Redux (TR04): one step of the Career (Agenda) track — the CAREER INSIGNIA (the winner's star over two
  // red chevrons; never the scans' starred square, which is titanium's silhouette at chip size — the owner, 2026-10-20),
  // its colour in the file (the console strips every filter). The same mark the chips, the quest and the track wear.
  [CardRenderItemType.AGENDA_STEP]: `${MISC}/agenda-step.svg`,

  // CEO vocabulary (the L-deck renders premium since desktop-removal wave 4).
  // The Reds party emblem (Zan) + the Ares adjacency-bonus tile (Gaia) reuse
  // the shipped board assets; the Moon tiles (Apollo) and the Pathfinders
  // planetary track (Shara) reuse their expansions' card art.
  [CardRenderItemType.REDS]: 'assets/parties/reds.png',
  [CardRenderItemType.ADJACENCY_BONUS]: `${TILES}/adjacency_bonus.png`,
  [CardRenderItemType.MOON_HABITAT]: 'assets/moon/habitattile.png',
  [CardRenderItemType.MOON_MINE]: 'assets/moon/minetile.png',
  [CardRenderItemType.MOON_ROAD]: 'assets/moon/roadtile.png',
  [CardRenderItemType.PLANETARY_TRACK]: 'assets/pathfinders/planetary-track.png',

  // Fork premium primitives (SVG) — graphic replacements for bespoke prose.
  [CardRenderItemType.PROTECTION]: `${MISC}/shield-protect.svg`,
  [CardRenderItemType.DECK_LOOK]: `${MISC}/deck-look.svg`,
  [CardRenderItemType.DISCARD]: `${MISC}/card-discard.svg`,
  [CardRenderItemType.ACTION_REPLAY]: `${MISC}/action-replay.svg`,
};

/** One line per unmapped type, in every build (a fallback chip is what the PLAYER sees — FREEZE ZERO, stage 8, slice 1b),
 *  so a gap is visible but never spams. */
const warned = new Set<string>();
function warnUnmapped(kind: string): void {
  if (!warned.has(kind)) {
    warned.add(kind);
    console.warn(`premiumCardIcons: no icon mapping for '${kind}' — rendering a fallback chip.`);
  }
}

/* ── tiles ─────────────────────────────────────────────────────────── */

const SPECIAL_TILE = `${TILES}/special.png`;
const TILE_SYMBOLS = 'assets/tiles/special_tile_icons';
const CUSTOM_TILES = 'assets/custom_tiles';

export type TileIconSpec = {
  /** The tile canvas image. */
  base: string;
  /** Optional symbol drawn over a special-tile canvas. */
  symbol?: string;
  /**
   * A TILE OVER A TILE (`ICardRenderTile.over` — TR44's city on top of an
   * ocean): the art of the tile this one stands ON, drawn as the lower piece
   * of ONE composite pictogram with the printed down-arrow between them.
   */
  over?: string;
};

/**
 * Per-tile art for the premium face — mirrors the legacy renderer's three
 * slots (`CardRenderTileComponent`'s `TILE_CLASSES`) so the two never diverge:
 *   - `full`   — the normal full-tile art (legacy `tile:`).
 *   - `variant`— per-VARIANT full-tile art, selected by a flag the render node
 *                itself carries. Today the only variant is `ares` (legacy
 *                `aresTile:`); it WINS over `full`/`symbol` when the node is
 *                authored as the Ares variant of a tile (`.tile(type, false,
 *                /* isAres * / true)`), so an Ares override of a tile shared
 *                with base/promo — Capital, Deimos Down, Commercial District,
 *                Great Dam … — shows the Ares art rather than the plain one.
 *   - `symbol` — inner pictogram over the generic special-tile canvas, for the
 *                non-variant "canvas + symbol" look (legacy `symbol:`, gated on
 *                the node's `hasSymbol`).
 *
 * A NEW render node flag is the whole point of the `variant` map: when a future
 * expansion introduces its own tile-art variant (e.g. a hypothetical `isPromo`
 * tile), give the node a flag, add a `variant.<key>` slot here, and slot the
 * key into `TILE_VARIANT_PRIORITY` below. Ares stays first, so its override
 * always wins a shared card.
 */
type TileVisual = {
  full?: string;
  variant?: Partial<Record<TileVariantKey, string>>;
  symbol?: string;
};

/** Render-node-selectable tile-art variants, in resolution priority order. */
type TileVariantKey = 'ares';
const TILE_VARIANT_PRIORITY: ReadonlyArray<{key: TileVariantKey, active: (t: ICardRenderTile) => boolean}> = [
  {key: 'ares', active: (t) => t.isAres === true},
];

/** In-scope tile pictograms (base + special tiles of the covered modules). */
const TILE_VISUAL: Partial<Record<TileType, TileVisual>> = {
  // Basic tiles — always the plain full art.
  [TileType.OCEAN]: {full: `${TILES}/ocean.png`},
  [TileType.CITY]: {full: `${TILES}/city.png`},
  [TileType.GREENERY]: {full: `${TILES}/greenery_no_O2.png`},
  [TileType.NEW_HOLLAND]: {full: `${TILES}/new_holland.png`},

  // Variant-capable tiles — a base/promo look (full or canvas+symbol) PLUS a
  // dedicated Ares tile graphic that wins when the node carries `isAres`.
  [TileType.CAPITAL]: {full: `${TILES}/city.png`, variant: {ares: `${CUSTOM_TILES}/tile_capital_ares.png`}},
  [TileType.COMMERCIAL_DISTRICT]: {symbol: `${TILE_SYMBOLS}/commerical_district.png`, variant: {ares: `${CUSTOM_TILES}/ares_commercial_district.png`}},
  [TileType.DEIMOS_DOWN]: {symbol: `${TILE_SYMBOLS}/deimos.png`, variant: {ares: `${CUSTOM_TILES}/ares_deimos_down.png`}},
  [TileType.GREAT_DAM]: {symbol: `${TILE_SYMBOLS}/great_dam.png`, variant: {ares: `${CUSTOM_TILES}/ares_great_dam.png`}},
  [TileType.ECOLOGICAL_ZONE]: {symbol: `${TILE_SYMBOLS}/ecological_zone.png`, variant: {ares: `${CUSTOM_TILES}/ares_ecological_zone.png`}},
  [TileType.INDUSTRIAL_CENTER]: {symbol: `${TILE_SYMBOLS}/industrial_center.png`, variant: {ares: `${CUSTOM_TILES}/ares_industrial_center.png`}},
  [TileType.LAVA_FLOWS]: {symbol: `${TILE_SYMBOLS}/lava_flows.png`, variant: {ares: `${CUSTOM_TILES}/ares_lava_flows.png`}},
  [TileType.MAGNETIC_FIELD_GENERATORS]: {symbol: `${TILE_SYMBOLS}/magnetic_field_gen.png`, variant: {ares: `${CUSTOM_TILES}/ares_magnetic_field_generators.png`}},
  [TileType.MOHOLE_AREA]: {symbol: `${TILE_SYMBOLS}/mohole_area.png`, variant: {ares: `${CUSTOM_TILES}/ares_mohole_area.png`}},
  [TileType.NATURAL_PRESERVE]: {symbol: `${TILE_SYMBOLS}/natural_preserve.png`, variant: {ares: `${CUSTOM_TILES}/ares_natural_preserve.png`}},
  [TileType.NUCLEAR_ZONE]: {symbol: `${TILE_SYMBOLS}/nuclear_zone.png`, variant: {ares: `${CUSTOM_TILES}/ares_nuclear_zone.png`}},
  [TileType.RESTRICTED_AREA]: {symbol: `${TILE_SYMBOLS}/restricted_area.png`, variant: {ares: `${CUSTOM_TILES}/ares_restricted_area.png`}},

  // Ares-only tiles — never placed as a base/promo tile, so the Ares art is
  // their only representation (they still author `isAres`).
  [TileType.BIOFERTILIZER_FACILITY]: {variant: {ares: `${CUSTOM_TILES}/ares_biofertilizer_facility.png`}},
  [TileType.METALLIC_ASTEROID]: {variant: {ares: `${CUSTOM_TILES}/ares_metallic_asteroid.png`}},

  // Symbol-only tiles — a pictogram over the canvas, no dedicated card art.
  [TileType.MINING_AREA]: {symbol: `${TILE_SYMBOLS}/mining_area.png`},
  [TileType.MINING_RIGHTS]: {symbol: `${TILE_SYMBOLS}/mining_area.png`},

  // Ares-module tiles shown whole (they author `isAres` but have no distinct
  // "plain" variant, so the full art serves every placement).
  [TileType.MINING_STEEL_BONUS]: {full: `${CUSTOM_TILES}/ares_tile_mining_steel.png`},
  [TileType.MINING_TITANIUM_BONUS]: {full: `${CUSTOM_TILES}/ares_tile_mining_titanium.png`},
  [TileType.OCEAN_CITY]: {full: `${CUSTOM_TILES}/ares_ocean_city.png`},
  [TileType.OCEAN_FARM]: {full: `${CUSTOM_TILES}/ares_ocean_farm.png`},
  [TileType.OCEAN_SANCTUARY]: {full: `${CUSTOM_TILES}/ares_ocean_sanctuary.png`},
  [TileType.SOLAR_FARM]: {full: `${CUSTOM_TILES}/ares_solar_farm.png`},
};

export function tileIcon(tile: ICardRenderTile): TileIconSpec {
  const own = tileIconOf(tile);
  if (tile.over === undefined) {
    return own;
  }
  // The piece underneath: its own full art (a plain ocean for TR44) — never a canvas + symbol.
  const under = tileIconOf({is: 'tile', tile: tile.over});
  return {...own, over: under.base};
}

function tileIconOf(tile: ICardRenderTile): TileIconSpec {
  const visual = TILE_VISUAL[tile.tile];
  if (visual === undefined) {
    warnUnmapped(`tile/${TileType[tile.tile]}`);
    return {base: SPECIAL_TILE};
  }
  // A render-node variant (Ares) WINS — the node authors the flag for a tile's
  // variant override, so it beats the base/promo art even on a shared card.
  for (const {key, active} of TILE_VARIANT_PRIORITY) {
    const art = visual.variant?.[key];
    if (art !== undefined && active(tile)) {
      return {base: art};
    }
  }
  if (visual.full !== undefined) {
    return {base: visual.full};
  }
  if (visual.symbol !== undefined) {
    // The DSL sets `hasSymbol` for the canvas+symbol look; fall back to showing
    // the symbol anyway if it's the only art we have (never a blank canvas).
    return {base: SPECIAL_TILE, symbol: visual.symbol};
  }
  // A variant-only tile authored WITHOUT its flag — prefer the first variant
  // art over a bare canvas.
  for (const {key} of TILE_VARIANT_PRIORITY) {
    const art = visual.variant?.[key];
    if (art !== undefined) {
      return {base: art};
    }
  }
  return {base: SPECIAL_TILE};
}

/* ── expansion medallion ───────────────────────────────────────────── */

const EXPANSION_ICON_FILE: Partial<Record<GameModule, string>> = {
  corpera: 'corporateEra',
  promo: 'promo',
  venus: 'venus',
  colonies: 'colonies',
  prelude: 'prelude',
  prelude2: 'prelude2',
  turmoil: 'turmoil',
  community: 'community',
  ares: 'ares',
  moon: 'themoon',
  pathfinders: 'pathfinders',
  ceo: 'ceo',
  starwars: 'starwars',
  underworld: 'underworld',
  deltaProject: 'deltaProject',
  turmoilRedux: 'turmoil',
};

/** Expansion medallion icon; undefined for the base game (plain engraved medallion). */
export function expansionIconUrl(module: GameModule | 'automa'): string | undefined {
  // The MarsBot pseudo-module: the bot corporations' own stamp (a stylized
  // «A» in the bot's mint identity — deliberately distinct from Ares).
  if (module === 'automa') {
    return 'assets/expansion_icons/expansion_icon_automa.svg';
  }
  const file = EXPANSION_ICON_FILE[module];
  return file === undefined ? undefined : `assets/expansion_icons/expansion_icon_${file}.png`;
}

/**
 * THE CORNER MARK a render item wears — its `secondaryTag`, drawn top-right of
 * the icon. `tag`: a real tag, seated through the ONE tag style (a planet
 * sphere seats like the rest). `shape: 'tile'`: the mark is a printed HEX
 * with its own outline («a tile ON MARS» — TR14 Re-settlement), so the host
 * must not put it under the round bubble mask, crop it to cover, or ring it
 * in gold. `undefined`: no corner (no secondary tag, one drawn another way —
 * the REQ bar, the card-type bands — or one baked into the icon's own asset,
 * the oxygen greenery).
 */
export type SecondaryBubbleSpec = {url: string, tag?: Tag, shape?: 'tile' | 'card', band?: 'green' | 'blue'};

export function secondaryBubbleOf(item: ICardRenderItem): SecondaryBubbleSpec | undefined {
  const secondary = item.secondaryTag;
  if (secondary === undefined) {
    return undefined;
  }
  if ((Object.values(Tag) as Array<string>).includes(secondary)) {
    return {url: tagIconUrl(secondary as Tag), tag: secondary as Tag};
  }
  switch (secondary) {
  case AltSecondaryTag.OXYGEN:
    // The oxygen-raising greenery uses the O₂-BAKED asset (greenery.png) — a
    // separate bubble would double the symbol.
    return item.type === CardRenderItemType.GREENERY ? undefined : {url: 'assets/global-parameters/oxygen.png'};
  case AltSecondaryTag.FLOATER:
    return {url: `${RES}/floater.png`};
  case AltSecondaryTag.TITANIUM:
    // «payable with titanium» — the titanium corner on a Parliament bill's M€ price (Trade Industries).
    return {url: `${RES}/titanium.png`};
  case AltSecondaryTag.DIVERSE:
    // «a card with a NEW tag» (Faraday) — the diverse-tag marker.
    return {url: `${TAGS}/diverse.png`};
  case AltSecondaryTag.NO_TAGS:
    // «a card that has NO tag» (PC03 Sagitta's draw — the scan's card back with a crossed disc in its corner): the
    // crossed blank tag, round like every tag corner.
    return {url: NO_TAGS_ICON};
  case AltSecondaryTag.MARS_TILE:
    // «a tile ON MARS» (Turmoil Redux — TR14): the set's pink hex, the owner's own asset.
    return {url: 'assets/misc/mars-tile.png', shape: 'tile'};
  case AltSecondaryTag.GREEN:
  case AltSecondaryTag.BLUE:
    // «a GREEN / BLUE card» as the corner mark of ANOTHER glyph (TR80 Hartlan Heating: an empty tile wearing the
    // green card's tab — «a green card that places a tile»): the card cover with the type's header band, the same
    // drawing the counted «[green card]» glyph uses — a CARD-shaped corner, never a round bubble. On a CARDS item the
    // band is the icon's own (`mechItemIcon` → `.pcard-ic--type-*`): no corner there.
    return item.type === CardRenderItemType.CARDS ? undefined :
      {url: countedCardCoverUrl(), shape: 'card', band: secondary === AltSecondaryTag.GREEN ? 'green' : 'blue'};
  default:
    return undefined;
  }
}

/**
 * Resolve the icon for a render item. Structural types (TEXT / PLATE / NBSP)
 * are the component's business and must not reach this function.
 */
export function mechItemIcon(item: ICardRenderItem): MechIconSpec | undefined {
  switch (item.type) {
  case CardRenderItemType.TAG:
    if (item.tag !== undefined) {
      // A TAG in a mechanics row — marked (`pcard-ic--tag`) so a host outside
      // a card face (the Parliament's party formulas) can seat it as the
      // medallion the card header wears; the face itself keeps the bare art.
      return {kind: 'img', url: tagIconUrl(item.tag), mod: 'tag'};
    }
    break;
  case CardRenderItemType.EMPTY_TAG:
    // «Any tag» — the blank tag circle (Spire's 2+-tags effect and the
    // MarsBot Spire corporation print it the same way).
    return {kind: 'img', url: `${TAGS}/empty.png`};
  case CardRenderItemType.RESOURCE:
    if (item.resource !== undefined) {
      return {kind: 'img', url: cardResourceIconUrl(item.resource)};
    }
    break;
  case CardRenderItemType.GREENERY:
    // O₂-raising greenery → the O₂-baked asset; plain greenery → no_O2
    // (mirrors the legacy greenery-tile / greenery-tile-oxygen split).
    if (item.secondaryTag === AltSecondaryTag.OXYGEN) {
      return {kind: 'img', url: `${TILES}/greenery.png`, mod: 'hex'};
    }
    return {kind: 'img', url: `${TILES}/greenery_no_O2.png`, mod: 'hex'};
  case CardRenderItemType.MULTIPLIER_WHITE:
    return {kind: 'glyph', glyph: 'X'};
  case CardRenderItemType.VP:
    return {kind: 'glyph', glyph: '?'};
  case CardRenderItemType.ARROW_OPG:
    // The CEO once-per-game action marker — a premium-native «1×» + arrow
    // (.pcard-opg), never the legacy red «OPG» PNG.
    return {kind: 'opg'};
  case CardRenderItemType.REDS_DEACTIVATED:
    // Zan's «immune to Reds' policy»: legacy dimmed via `filter: grayscale`,
    // which console-native strips — state reads by dim + strike instead
    // (.pcard-ic--off), colour never being the only carrier.
    return {kind: 'img', url: 'assets/parties/reds.png', mod: 'off'};
  case CardRenderItemType.CARDS:
    // A card OF A TYPE (the Mars Parliament's chairman quests, Project
    // Workshop, Solarnet Shutdown): the card cover with the TYPE's header
    // band drawn over it (.pcard-ic--type-*) — the physical game's own
    // «blue card» / «green card» glyph, never a text plate and never a
    // bubble. A plain draw keeps the bare cover.
    if (item.secondaryTag === AltSecondaryTag.BLUE) {
      return {kind: 'img', url: countedCardCoverUrl(), mod: cardTypeBandMod(CardType.ACTIVE)};
    }
    if (item.secondaryTag === AltSecondaryTag.GREEN) {
      return {kind: 'img', url: countedCardCoverUrl(), mod: cardTypeBandMod(CardType.AUTOMATED)};
    }
    // A card WITH A REQUIREMENT (Xavier, Cutting Edge Technology, Strategic Shift, Nobel Prize): the ONE mark.
    if (item.secondaryTag === AltSecondaryTag.REQ) {
      return {kind: 'img', url: CARD_REQUIREMENT_ICON};
    }
    return {kind: 'img', url: countedCardCoverUrl()};
  case CardRenderItemType.VP_CARD: {
    // «A card with a VP icon» (and the tag it prints): the composed glyph —
    // cover, tag medallion, VP plate — never a bare tag.
    const secondary = item.secondaryTag;
    const tag = secondary !== undefined && (Object.values(Tag) as Array<string>).includes(secondary) ? secondary as Tag : undefined;
    return tag === undefined ? {kind: 'vpCard'} : {kind: 'vpCard', tag};
  }
  case CardRenderItemType.RESOURCE_CARD:
    // «A card that already holds a resource» (TR53): the white card with the three cubes — the HOLDER, never a cube.
    // Its WILD mark (RX41) puts the printed «?» on the holder: «a KIND of resource» — the mark rides the face, never
    // a corner bubble (`secondaryBubbleOf` has no entry for it).
    return item.secondaryTag === AltSecondaryTag.WILD_RESOURCE ? {kind: 'resourceCard', wild: true} : {kind: 'resourceCard'};
  case CardRenderItemType.PARTY_SEAL: {
    // ONE NAMED PARTY (TR62): its emblem — the same table the requirement plate and the hand's counter draw by.
    const party = item.party;
    const url = party === undefined ? undefined : requirementPartyEmblem(party);
    if (party === undefined || url === undefined) {
      return undefined;
    }
    return {kind: 'partySeal', party, url, ...(item.stacked === true ? {stacked: true} : {}), ...(item.innerText === undefined ? {} : {caption: item.innerText})};
  }
  case CardRenderItemType.BANNER_CUBE:
    // «Your cube on a party's banner» (Septem Tribus:redux): the wild-party pill with the player's cube in its corner.
    return {kind: 'bannerCube'};
  case CardRenderItemType.PARTY_REQUIREMENT:
    // «A card with a requirement of ANY party» (TR13): the requirements plate
    // in miniature with the wild-party pill — drawn, never a party plate.
    // STRUCK (`cancelled` — TR70 Backroom Deal: «NEXT CARD: [plate ×]»): the
    // one-play class's red diagonal, the stroke the next card's cassette wears.
    return item.cancelled === true ? {kind: 'partyRequirement', waived: true} : {kind: 'partyRequirement'};
  case CardRenderItemType.REQUIREMENT_PLATE:
    // «A card with ANY requirement» (RX36's quest footnote): the ONE mark, the count as a digit beside it.
    return {kind: 'img', url: CARD_REQUIREMENT_ICON};
  case CardRenderItemType.COLONY_TILE:
    // The printed COLONY TILE glyph (the pill of a tile: track bars + the
    // planet's limb — Turmoil Redux TR07 «SET [tile] TO MAX», Aridor, Early
    // Colonization, Maria, We Grow As One, Prospecting) — its own asset, never
    // the colony CUBE (`COLONIES`) it used to borrow. Not square: the holder
    // keeps its proportion (`pcard-ic--pill`), a squeezed pill being a defect.
    return {kind: 'img', url: `${MISC}/colony-tile.png`, mod: 'pill'};
  case CardRenderItemType.TRADE_FLEET:
    // The trade canvas INVERTED — the fork's fleet marker — as a PRE-INVERTED
    // asset (the one the fleet chip flies too): the console strips every
    // `filter`, so a `mod: 'invert'` drew the marker as the plain TRADE glyph
    // on every console face, and «trade» and «fleet» read as one symbol.
    return {kind: 'img', url: `${TILES}/trade-fleet.png`};
  case CardRenderItemType.TRADE_DISCOUNT:
    // A light value token (the −N reduction rides `amountInside`).
    return {kind: 'token'};
  case CardRenderItemType.PRELUDE:
    return {kind: 'label', text: 'Prelude', accent: 'prelude'};
  case CardRenderItemType.AWARD:
    return {kind: 'label', text: 'Award', accent: 'award'};
  case CardRenderItemType.MILESTONE:
    return {kind: 'label', text: 'Milestone', accent: 'award'};
  case CardRenderItemType.IGNORE_GLOBAL_REQUIREMENTS:
    // The printed glyph is the plate STRUCK THROUGH by a red diagonal (TR49's scan, Ecology Experts) — the
    // class's language for «waived», the same stroke the requirement cassette of the next card wears.
    return {kind: 'label', text: 'Global requirements', accent: 'waived'};
  case CardRenderItemType.COMMUNITY:
    // Arcadian Communities marker — the board renders it as a player cube;
    // the card shows the SAME cube, orange (its identity + legacy tone).
    return {kind: 'cube', color: 'orange'};
  case CardRenderItemType.NOMADS:
    // Mars Nomads token — the premium NomadToken itself (the board's exact
    // marker on the card face; ONE visual source for every representation).
    return {kind: 'nomad'};
  default: {
    const url = ITEM_ICON_URL[item.type];
    if (url !== undefined) {
      return HEX_TILE_ITEMS.has(item.type) ? {kind: 'img', url, mod: 'hex'} : {kind: 'img', url};
    }
  }
  }
  warnUnmapped(`${item.type}${item.tag !== undefined ? `/${item.tag}` : ''}${item.resource !== undefined ? `/${item.resource}` : ''}`);
  return undefined;
}
