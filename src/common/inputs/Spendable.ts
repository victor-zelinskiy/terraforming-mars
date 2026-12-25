import {CardName} from '../cards/CardName';

/**
 * Standard resources that can be spent as M€
 */
export const SPENDABLE_STANDARD_RESOURCES = [
  // Standard currency for paying for stuff
  'megacredits',
  // Helion corporation can spend heat as M€.
  'heat',
  // Used for cards with building tags
  'steel',
  // Used for cards with space tags, and as the Luna Trade Federation
  'titanium',
  // Martian Lumber Corp lets players pay for building tags with plants.
  'plants',
] as const;

/**
 * Card resources that can be converted to M€
 */
export const SPENDABLE_CARD_RESOURCES = [
  // Psychrophiles corporation can spend its floaters for cards with plant tags.
  'microbes',
  // Dirigibles corporation can spend its floaters for cards with Venus tags.
  'floaters',
  // Luna Archives corporation can spend its science resources for cards with Moon tags.
  'lunaArchivesScience',
  // Spire corporation can spend its science resources on standrad projects.
  'spireScience',
  // Soylent Seedling Systems corporation can use its seeds to pay for cards with plant tags, or the standard greenery project.
  'seeds',
  // Aurorai corporation can use its data to pay for standard projects.
  'auroraiData',
  // Graphene is a Carbon Nanosystems resource that pays for city and space projects.
  'graphene',
  // Asteroids is a Kuiper Cooperative resource that pays for aquifer and asteroid standard projects.
  'kuiperAsteroids',
  // Steel physically stored on Modular Floodgates (DP11) — «can be used as a
  // steel resource and counts as on your player board»: spendable wherever
  // ordinary steel is (building tags), at the player's live steel value, but
  // deducted from the CARD, never from `player.steel`. The console treats it
  // as a strategically protected source: it never auto-allocates.
  'floodgateSteel',
  // Mechs stored on EVA Mechs (TR09) pay for cards with Space tags at a flat
  // 5 M€ each (`MECHS_VALUE`) — the Dirigibles pattern, one tag over.
  'mechs',
  // Mechs stored on Construction Mechs (TR17) pay for cards with a Building OR
  // a City tag at the same flat 5 M€. A SECOND pool of the same card resource
  // is a SECOND unit: every unit names exactly one card, so `pay()` always
  // knows which card a mech leaves (docs/TURMOIL_REDUX_EVA_MECHS.md §6).
  'constructionMechs',
  // Data stored on Supercomputer (TR48) pay for cards with a Science tag at a
  // flat 2 M€ each — the THIRD card-bound unit of the Redux set and the SECOND
  // data unit: Aurorai's data pay for standard projects, these for a Science
  // card play, so the two never meet on one bill (a unit names one card).
  'supercomputerData',
  // Fighters stored on Arwind Inc. (TR78 — the set's first NEW corporation) pay
  // for cards with a Space tag at a flat 4 M€ each — the FOURTH card-bound unit:
  // «fighters HERE», so only the corporation's own fighters (a unit names one
  // card — every other fighter holder keeps its own uses).
  'arwindFighters',
] as const;

export const SPENDABLE_RESOURCES = [...SPENDABLE_STANDARD_RESOURCES, ...SPENDABLE_CARD_RESOURCES] as const;

export type SpendableStandardResource = typeof SPENDABLE_STANDARD_RESOURCES[number];
/** Types of resources on cards that can be spent to pay for things. */
export type SpendableCardResource = typeof SPENDABLE_CARD_RESOURCES[number];

/** What must stay on the cards that could pay, by the unit it pays as (`IPlayer.keptOnCards`). */
export type KeptOnCards = Readonly<Partial<Record<SpendableCardResource, number>>>;

/** Types of resources spent to pay for things. */
export type SpendableResource = SpendableStandardResource | SpendableCardResource;

export const CARD_FOR_SPENDABLE_RESOURCE = {
  microbes: CardName.PSYCHROPHILES,
  floaters: CardName.DIRIGIBLES,
  lunaArchivesScience: CardName.LUNA_ARCHIVES,
  spireScience: CardName.SPIRE,
  seeds: CardName.SOYLENT_SEEDLING_SYSTEMS,
  auroraiData: CardName.AURORAI,
  graphene: CardName.CARBON_NANOSYSTEMS,
  kuiperAsteroids: CardName.KUIPER_COOPERATIVE,
  floodgateSteel: CardName.MODULAR_FLOODGATES,
  mechs: CardName.EVA_MECHS,
  constructionMechs: CardName.CONSTRUCTION_MECHS,
  supercomputerData: CardName.SUPERCOMPUTER,
  arwindFighters: CardName.ARWIND_INC,
} satisfies Record<SpendableCardResource, CardName>;
