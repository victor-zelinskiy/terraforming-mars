/*
 * PURE payment-lane math for the console-native payment task — CTS T3
 * (docs/CONSOLE_MODE_CONCEPT.md §CTS-3). Reuses the EXACT desktop rate/available
 * sources (paymentModelUtils + PaymentDefaults + the former payment widget's
 * ledger rules) so a console payment is always a mix the desktop
 * payment form could also produce — byte-parity by construction:
 *
 *  - lane order  = GENERIC_PAYMENT_ORDER filtered by paymentOptions
 *  - available   = getSpendablePaymentAmounts (incl. Stormcraft heat)
 *  - rate        = steelValue / titaniumValue (incl. the Luna Trade
 *                  Federation −1 rule) / DEFAULT_PAYMENT_VALUES
 *  - M€ is an AUTO lane: always exactly the uncovered remainder (mirrors
 *    the desktop form's own auto-M€ behavior), so under/over-payment by
 *    M€ is impossible; overpay can only be an unavoidable rate remainder.
 *  - the initial mix comes from the SAME computeDefaultPayment the
 *    desktop form initializes with.
 *
 * No Vue / DOM / i18n — unit-tested under the server runner
 * (tests/client/components/console/paymentPlan.spec.ts).
 */

import {DEFAULT_PAYMENT_VALUES, Payment, PaymentOptions} from '@/common/inputs/Payment';
import {CARD_FOR_SPENDABLE_RESOURCE, KeptOnCards, SPENDABLE_CARD_RESOURCES, SpendableCardResource, SpendableResource} from '@/common/inputs/Spendable';
import {Units} from '@/common/Units';
import {Tag} from '@/common/cards/Tag';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {poolPromise, promiseAttrs} from '@/client/components/actions/poolPromise';
import {newDefaultLedger} from '@/client/components/PaymentLedger';
import {computeDefaultPayment} from '@/client/components/PaymentDefaults';
import {
  GENERIC_PAYMENT_ORDER,
  getSpendablePaymentAmounts,
  paymentOptionsAllowResource,
} from '@/client/components/payment/paymentModelUtils';

/** The subset of SelectPaymentModel the plan needs (also client-built models). */
export type PaymentPromptLike = {
  amount: number,
  paymentOptions: Partial<PaymentOptions>,
  /**
   * What the payment may NOT take — never offered: the server refuses a payment that touches it, a card's
   * (`SelectCardToPlay`) and a bill's (`SelectPayment.process` · `canSpend`) alike. The bill's was only FLAGGED here
   * (the desktop form's reading), and the panel offered a mix the server refuses. Its M€ are kept back, never
   * subtracted from the wallet the panel shows (`PaymentKeep`).
   */
  reserveUnits?: Readonly<Units>,
  /** …and what must stay on the seat's own cards: the play takes it itself, after the price (`CardModel.keptOnCards`). */
  keptOnCards?: KeptOnCards,
};

export type PaymentLane = {
  unit: SpendableResource,
  rate: number,
  available: number,
  /** Units the card itself needs (desktop `reserved` flag — display only). */
  reserved: boolean,
  /** The card whose own resources are counted INTO a stock lane (Stormcraft's floaters among the heat): the lane is more than the rail shows. */
  withCard?: CardName,
};

const STANDARD_UNIT_KEYS: ReadonlyArray<keyof Units> =
  ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'];

function isStandardUnit(unit: string): unit is keyof Units {
  return (STANDARD_UNIT_KEYS as ReadonlyArray<string>).includes(unit);
}

/**
 * M€ bought by ONE unit of `unit` for this player under `options` — THE rate
 * every console payment number is built from. Exported for the left rail's
 * passive value badges (railValueModel), which must state the same rate the
 * payment editor would charge by; never duplicate this table.
 */
export function rateFor(unit: SpendableResource, player: PublicPlayerModel, options: Partial<PaymentOptions>): number {
  if (unit === 'steel' || unit === 'floodgateSteel') {
    // Modular Floodgates steel IS steel — the same live value, modifiers
    // (Advanced Alloys and friends) included, mirroring Player.payingAmount.
    return player.steelValue;
  }
  if (unit === 'titanium') {
    // The Luna Trade Federation rule (as the desktop payment widget had it):
    // titanium usable ONLY via LTF pays 1 less.
    if (options.titanium !== true && options.lunaTradeFederationTitanium === true) {
      return player.titaniumValue - 1;
    }
    return player.titaniumValue;
  }
  return DEFAULT_PAYMENT_VALUES[unit];
}

/**
 * The adjustable NON-M€ lanes for this prompt: allowed by paymentOptions AND
 * actually owned (a 0-available lane offers no decision — omitted).
 */
export function paymentLanes(prompt: PaymentPromptLike, player: PublicPlayerModel): Array<PaymentLane> {
  const available = getSpendablePaymentAmounts(player);
  const reserve = prompt.reserveUnits;
  const lanes: Array<PaymentLane> = [];
  for (const unit of GENERIC_PAYMENT_ORDER) {
    if (unit === 'megacredits' || !paymentOptionsAllowResource(prompt.paymentOptions, unit)) {
      continue;
    }
    let amount = available[unit] ?? 0;
    const kept = isStandardUnit(unit) ? reserve?.[unit] ?? 0 : prompt.keptOnCards?.[unit as SpendableCardResource] ?? 0;
    const reservedHere = kept > 0;
    amount = Math.max(amount - kept, 0);
    if (amount <= 0) {
      continue;
    }
    lanes.push({
      unit,
      rate: rateFor(unit, player, prompt.paymentOptions),
      available: amount,
      reserved: reservedHere,
      ...(unit === 'heat' && available.heat > (player.heat ?? 0) ? {withCard: CardName.STORMCRAFT_INCORPORATED} : {}),
    });
  }
  return lanes;
}

/** Player M€ on hand (the auto lane's ceiling). */
export function megacreditsAvailable(player: PublicPlayerModel): number {
  return player.megacredits ?? 0;
}

/**
 * The M€ a payment may TAKE: what is on hand less the M€ of the prompt's reserve — for a card or a standard project,
 * what its play owes after its price (`Player.playReserve` · `IStandardProjectCard.playReserve`).
 */
export function payableMegacredits(prompt: PaymentPromptLike, player: PublicPlayerModel): number {
  return Math.max(0, megacreditsAvailable(player) - (prompt.reserveUnits?.megacredits ?? 0));
}

/** What a card's play still owes after its price, in M€ — and for what. Constant for the card's whole payment. */
export type PaymentKeep = {amount: number, labelKey: string};

/**
 * The M€ the play of `card` keeps back, read off the server's own numbers: its reserve (the cheapest cell its tile can
 * go to, and the Reds' tax) and the tax alone. `lawBill` — the M€ of the LAW the card is played through: it is paid
 * first, out of the same purse. `undefined` — nothing is kept.
 */
export function playKeep(card: Pick<CardModel, 'reserveUnits' | 'additionalProjectCosts'> | undefined, lawBill = 0): PaymentKeep | undefined {
  const amount = card?.reserveUnits?.megacredits ?? 0;
  if (lawBill > 0) {
    return {amount: amount + lawBill, labelKey: amount > 0 ? 'to pay the law and what comes after the card' : 'to pay the law'};
  }
  if (amount <= 0) {
    return undefined;
  }
  const tax = card?.additionalProjectCosts?.redsCost ?? 0;
  return {
    amount,
    labelKey: tax <= 0 ? 'to place its tile' : amount > tax ? 'to place its tile and pay the Reds' : 'to pay the Reds for the TR',
  };
}

/**
 * The PROJECT-CARD payment rules — a PURE mirror of the desktop
 * `SelectProjectCardToPlay.canUse` (regular-card branch): tag-gated
 * alternates + the Last Resort Ingenuity steel/titanium exception + the
 * Luna Trade Federation reduced-rate titanium. `tags` are the card's
 * manifest tags (resolved by the caller — this module stays manifest-free
 * so the spec runs under the server runner).
 */
export function projectCardPaymentOptions(
  tags: ReadonlyArray<Tag>,
  inputOptions: Partial<PaymentOptions>,
  lastCardPlayed: CardName | undefined,
): Partial<PaymentOptions> {
  const lastResort = lastCardPlayed === CardName.LAST_RESORT_INGENUITY;
  return {
    heat: inputOptions.heat === true,
    steel: tags.includes(Tag.BUILDING) || lastResort,
    // `titanium: true` = the FULL rate (space tag / Last Resort); LTF-only
    // titanium pays 1 less (rateFor mirrors getTitaniumResourceRate).
    titanium: tags.includes(Tag.SPACE) || lastResort,
    lunaTradeFederationTitanium: inputOptions.lunaTradeFederationTitanium === true,
    plants: tags.includes(Tag.BUILDING) && inputOptions.plants === true,
    microbes: tags.includes(Tag.PLANT),
    floaters: tags.includes(Tag.VENUS),
    lunaArchivesScience: tags.includes(Tag.MOON),
    seeds: tags.includes(Tag.PLANT),
    graphene: tags.includes(Tag.SPACE) || tags.includes(Tag.CITY),
    // Modular Floodgates steel is usable EXACTLY where ordinary steel is —
    // the same condition, mirroring Player.paymentOptionsForCard.
    floodgateSteel: tags.includes(Tag.BUILDING) || lastResort,
    // EVA Mechs pay for a Space tag and nothing else — the EXACT mirror of
    // Player.paymentOptionsForCard (no Last Resort exception: its text names
    // steel and titanium).
    mechs: tags.includes(Tag.SPACE),
    // Construction Mechs pay for a Building OR a City tag — the exact mirror
    // of Player.paymentOptionsForCard (no Last Resort exception either).
    constructionMechs: tags.includes(Tag.BUILDING) || tags.includes(Tag.CITY),
    // Supercomputer's data pay for a PRINTED Science tag and nothing else — the
    // exact mirror of Player.paymentOptionsForCard (paymentTagGateParity.spec
    // holds the two copies of every tag gate together).
    supercomputerData: tags.includes(Tag.SCIENCE),
    // Arwind's fighters pay for a PRINTED Space tag — the exact mirror of Player.paymentOptionsForCard (EVA's reading).
    arwindFighters: tags.includes(Tag.SPACE),
  };
}

/** The full project-card payment prompt (native play flow — CTS T8). */
export function projectCardPaymentPrompt(
  cost: number,
  tags: ReadonlyArray<Tag>,
  inputOptions: Partial<PaymentOptions>,
  lastCardPlayed: CardName | undefined,
  /** The card's own word on what a payment may not take — whole, so that no caller hands over half of it. */
  card: Pick<CardModel, 'reserveUnits' | 'keptOnCards'> | undefined,
): PaymentPromptLike {
  return {
    amount: cost,
    paymentOptions: projectCardPaymentOptions(tags, inputOptions, lastCardPlayed),
    reserveUnits: card?.reserveUnits,
    keptOnCards: card?.keptOnCards,
  };
}

/** A bill's kept M€ (a standard project's price): the server says how many, not what for. */
export function billKeep(reserveUnits: Readonly<Units> | undefined): PaymentKeep | undefined {
  const amount = reserveUnits?.megacredits ?? 0;
  return amount > 0 ? {amount, labelKey: 'for what comes after this payment'} : undefined;
}

/**
 * Everything the ALTERNATIVE (non-M€) sources pay in this mix, in M€ —
 * `Σ(used × rate)`. This is the ONE quantity the anti-overpay limit is measured
 * against. M€ is deliberately not part of it: it is the AUTO lane and always
 * settles exactly the remainder, so it can neither overpay nor take room away
 * from an alternative.
 */
export function alternativeContribution(
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
): number {
  return lanes.reduce((sum, lane) => sum + (counts[lane.unit] ?? 0) * lane.rate, 0);
}

/**
 * The anti-overpay CAP of ONE lane — AGGREGATE, never per-row.
 *
 * A lane may only cover what the OTHER alternative sources leave unpaid, so the
 * limit tightens as soon as a second alternative is dialed up. Computing it per
 * row (`ceil(cost / rate)` on its own) let EVERY alternative reach the full
 * price independently: a 12 M€ card accepted 4 steel ×3 AND 3 titanium ×4 and
 * committed 24 for a 12 M€ card, because neither lane could see the other.
 *
 * `ceil` is what leaves room for the LAST unit to cross the price for the first
 * time — an indivisible rate remainder is an unavoidable overpay (3 steel ×3 +
 * 1 titanium ×4 = 13 / 12). A second unit past that crossing is not, and this
 * cap is what makes it unreachable: once the aggregate contribution meets or
 * passes the price, EVERY alternative's cap equals what it already spends.
 */
export function laneCap(
  cost: number,
  lane: PaymentLane,
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
): number {
  if (lane.rate <= 0) {
    return lane.available;
  }
  const others = alternativeContribution(lanes.filter((l) => l.unit !== lane.unit), counts);
  return Math.min(lane.available, Math.ceil(Math.max(0, cost - others) / lane.rate));
}

/**
 * The next count of ONE lane after a dial press — THE single place the
 * aggregate limit is enforced, so `RB`/`+`, the keyboard, a fast repeat and
 * `RT МАКС.` all obey it by construction rather than by four host copies of the
 * same clamp. (A row's `canIncrease` paint is the same rule stated visually;
 * a repeat firing twice between two renders never reaches a render.)
 *
 * `max` is «as much of THIS source as is still useful», i.e. the aggregate cap —
 * never «enough to cover the whole price alone». Down is always free: dialing
 * into a shortfall is legal, the verdict says so and the CONFIRM is what blocks.
 */
export function dialLaneCount(
  cost: number,
  lane: PaymentLane,
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
  step: number | 'max',
): number {
  const cur = counts[lane.unit] ?? 0;
  const cap = laneCap(cost, lane, lanes, counts);
  if (step === 'max') {
    return cap;
  }
  // A «+» may never LOWER the count — at (or past) the limit it is a no-op.
  return step > 0 ? Math.max(cur, Math.min(cap, cur + step)) : Math.max(0, cur + step);
}

/** The AUTO M€ lane: exactly the uncovered remainder, capped by ownership. */
export function autoMegacredits(
  cost: number,
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
  mcAvailable: number,
): number {
  return Math.min(mcAvailable, Math.max(0, cost - alternativeContribution(lanes, counts)));
}

/** M€-equivalent of the whole mix (auto M€ included). */
export function paymentTotal(
  cost: number,
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
  mcAvailable: number,
): number {
  return alternativeContribution(lanes, counts) + autoMegacredits(cost, lanes, counts, mcAvailable);
}

/**
 * M€-equivalent OVERPAY — how much value above the cost the current mix spends
 * (an unavoidable rate remainder: e.g. an 11 M€ card paid with 6 steel @2 = 12,
 * overpaying 1). 0 when the mix is exact or the cost is not yet covered (M€ is
 * an auto lane, so it never overpays — only rate>1 alt resources can).
 */
export function paymentOverpay(
  cost: number,
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
  mcAvailable: number,
): number {
  return Math.max(0, paymentTotal(cost, lanes, counts, mcAvailable) - cost);
}

/** Cost covered AND no lane exceeds ownership (the desktop payment form's `canSave`). */
export function paymentCovers(
  cost: number,
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
  mcAvailable: number,
): boolean {
  for (const lane of lanes) {
    if ((counts[lane.unit] ?? 0) > lane.available) {
      return false;
    }
  }
  return paymentTotal(cost, lanes, counts, mcAvailable) >= cost;
}

/** The full Payment payload (byte-parity: every spendable key present). */
export function paymentFromCounts(
  cost: number,
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
  mcAvailable: number,
): Payment {
  const payment = {...Payment.EMPTY};
  for (const lane of lanes) {
    payment[lane.unit] = counts[lane.unit] ?? 0;
  }
  payment.megacredits = autoMegacredits(cost, lanes, counts, mcAvailable);
  return payment;
}

/**
 * The opening mix — the SAME optimal default the desktop form starts with
 * (computeDefaultPayment: alternates FIRST in lane order — steel/titanium
 * are useless for anything else, so they're spent before flexible M€ —
 * then M€ tops up the remainder; unavoidable rate-remainder overpay is
 * trimmed by its post-pass).
 */
/**
 * THE PROTECTED SOURCES — never seeded by the opening mix: Modular Floodgates' stored steel (a blockade) and Arwind
 * Inc.'s fighters (TR29 Spaceship Recycling spends a fighter from ANY of the player's cards — the owner's decision 7,
 * 2026-10-26). The player raises the lane explicitly.
 */
const PROTECTED_UNITS: ReadonlySet<SpendableResource> = new Set<SpendableResource>(['floodgateSteel', 'arwindFighters']);

export function initialCounts(
  cost: number,
  lanes: ReadonlyArray<PaymentLane>,
  mcAvailable: number,
): Partial<Record<SpendableResource, number>> {
  const ledger = newDefaultLedger();
  ledger.megacredits = {available: mcAvailable, rate: 1};
  for (const lane of lanes) {
    ledger[lane.unit] = {available: lane.available, rate: lane.rate, reserved: lane.reserved};
  }
  // A PROTECTED source is never seeded: Modular Floodgates steel exists to be
  // deployed as a blockade, so the opening mix spends every ordinary source
  // first and leaves this lane at 0 — the player raises it EXPLICITLY (the
  // status honestly reads «short» until they do). Excluding it from the
  // allocation ORDER is the whole mechanism (`NON_GREEDY_UNITS` would still
  // spend the minimum).
  const order: Array<SpendableResource> = [...lanes.map((l) => l.unit).filter((u) => !PROTECTED_UNITS.has(u)), 'megacredits'];
  const payment = computeDefaultPayment(cost, order, ledger, false);
  const counts: Partial<Record<SpendableResource, number>> = {};
  for (const lane of lanes) {
    counts[lane.unit] = PROTECTED_UNITS.has(lane.unit) ? 0 : payment[lane.unit];
  }
  return counts;
}

// ── Premium payment PRESENTATION model (ONE model, two densities) ────────────
//
// The SINGLE source of truth for EVERY console-native payment surface — the
// play-card composer, the blue-card action composer, the standalone
// `SelectPayment` task and the colony-trade confirm. Every one of them renders
// `ConsolePaymentPanel` over the `PaymentView` built here, in one of two
// DENSITIES (`compact` summary inside a composer / `expanded` editor behind LT).
// Both densities read the SAME rows, in the SAME order, with the SAME numbers —
// the difference is how much of each row is spelled out and whether a row can be
// dialed by hand. Nothing downstream re-derives payment math: if a number is
// shown anywhere, it comes from a field below.

/**
 * A unit the payment PANEL can present. The M€ ledger's spendables, plus the
 * units a NON-M€-denominated price is stated in: the Delta Works energy fee
 * (Hydronetwork advance / colony trade) is priced and paid in energy, which is
 * deliberately NOT a `SpendableResource` — nothing may ever pay an M€ cost
 * with it, and widening THAT union would widen server validation.
 */
export type PaymentPanelUnit = SpendableResource | 'energy';

/** The i18n key naming a payment unit — shared by every payment surface (the
 *  per-component `laneLabel` copies this table used to drift). */
const PAY_UNIT_LABELS: Readonly<Record<string, string>> = {
  megacredits: 'Megacredits', steel: 'Steel', titanium: 'Titanium',
  plants: 'Plants', energy: 'Energy', heat: 'Heat',
  microbes: 'Microbes', floaters: 'Floaters', seeds: 'Seeds',
  auroraiData: 'Data', graphene: 'Graphene', kuiperAsteroids: 'Asteroids', spireScience: 'Science',
  lunaArchivesScience: 'Science', corruption: 'Corruption',
  // A lane names its RESOURCE (like `floaters`) and then the card its units lie on: «Сталь · Модульные гидрозатворы» beside the
  // player's own «Сталь». (It named the card alone, under a steel icon, and a list that said everywhere else what is spent did not.)
  floodgateSteel: 'Steel',
  mechs: 'Mechs',
  constructionMechs: 'Mechs',
  // Supercomputer's data read as data, like Aurorai's: the two never share a
  // panel (a Science card play vs a standard project), and if they ever did the
  // source labels below would tell them apart.
  supercomputerData: 'Data',
  // Arwind Inc.'s fighters — the one fighter lane of the game (a second would add a source label).
  arwindFighters: 'Fighters',
};

/**
 * The SOURCE-NAMING label of a card-bound unit — used only when two lanes of
 * ONE panel would otherwise read the same word: EVA Mechs and Construction
 * Mechs are two pools of one resource, and a Space+Building card offers both
 * («Мехи · Мехи ВКД» / «Мехи · Строительные мехи»). One lane keeps the plain
 * resource word. A third pool of an already-labelled resource adds its row
 * here (the unit-completeness guard in paymentPlan.spec names it).
 */
const PAY_UNIT_SOURCE_LABELS: Readonly<Record<string, string>> = {
  mechs: 'Mechs · EVA Mechs',
  constructionMechs: 'Mechs · Construction Mechs',
  floodgateSteel: 'Steel · Modular Floodgates',
  auroraiData: 'Data · Aurorai',
  supercomputerData: 'Data · Supercomputer',
};

export function paymentUnitLabel(unit: string): string {
  return PAY_UNIT_LABELS[unit] ?? unit;
}

/**
 * A lane's label ON ITS PANEL: the resource word, unless another lane of the
 * same panel would read the same word — then the lane names its source card
 * (`PAY_UNIT_SOURCE_LABELS`). Two identical labels on one panel are two rows
 * the player cannot tell apart.
 */
/**
 * THE CARD A CARD-BOUND LANE'S UNITS LEAVE (К-P1, the owner's decision 2026-10-12 — the TR50 walk). A mech, a data, a
 * floater is not the player's stock: it lives on ONE card, and a table may hold seven mech holders of which one pays.
 * So a card-bound row always says whose units it spends — «Мехи · Строительные мехи», «Данные · Суперкомпьютер» — read
 * off the one table the server's `pay()` spends from (`CARD_FOR_SPENDABLE_RESOURCE`), never a second list. A lane
 * whose own label already IS its card and every stock lane (steel, titanium, heat, plants) answer `undefined`.
 */
export function paymentLaneSource(unit: string): CardName | undefined {
  if (!(SPENDABLE_CARD_RESOURCES as ReadonlyArray<string>).includes(unit)) {
    return undefined;
  }
  const card = CARD_FOR_SPENDABLE_RESOURCE[unit as SpendableCardResource];
  return PAY_UNIT_LABELS[unit] === card ? undefined : card;
}

export function paymentLaneLabel(unit: string, lanes: ReadonlyArray<{unit: string}>): string {
  const plain = paymentUnitLabel(unit);
  const twin = lanes.some((other) => other.unit !== unit && paymentUnitLabel(other.unit) === plain);
  return twin ? (PAY_UNIT_SOURCE_LABELS[unit] ?? plain) : plain;
}

/**
 * The SPRITE key of a payment unit — a `SpendableResource` is the payment
 * LEDGER's name for a source, not the art's name for the thing being spent, so
 * the two must be translated on purpose. `iconClassFor` resolves standard
 * resources by key (`plants` → `resource_icon--plants`) and everything else as
 * `card-resource-<key>`, and those classes are generated SINGULAR from
 * `@card_resource_types` — so `seeds` / `auroraiData` / `kuiperAsteroids` /
 * `spireScience` all resolved to classes no stylesheet defines and rendered an
 * empty box where the resource should be. One table, next to the labels.
 */
const PAY_UNIT_ICONS: Readonly<Record<string, string>> = {
  microbes: 'microbe',
  floaters: 'floater',
  seeds: 'seed',
  auroraiData: 'data',
  kuiperAsteroids: 'asteroid',
  spireScience: 'science',
  lunaArchivesScience: 'science',
  // The stored steel IS steel — the standard sprite carries the resource;
  // the row label carries the source card.
  floodgateSteel: 'steel',
  // `mechs` → `.card-resource-mechs` would be exactly the empty-box class this
  // table exists to prevent.
  mechs: 'mech',
  constructionMechs: 'mech',
  supercomputerData: 'data',
  arwindFighters: 'fighter',
};

export function paymentUnitIcon(unit: string): string {
  return PAY_UNIT_ICONS[unit] ?? unit;
}

/**
 * ONE payment SOURCE row — everything both densities need about a single way of
 * paying, so the compact summary and the expanded editor can never disagree
 * about a resource. `available → remaining` is the stock story, `used` is the
 * spend, `contribution` is what that spend is WORTH against the price.
 */
export type PaymentSourceRow = {
  unit: PaymentPanelUnit;
  /** i18n key for the resource name (English text IS the key here). */
  labelKey: string;
  /** The card a card-bound lane's units leave — drawn beside the name (`paymentLaneSource`). */
  sourceCard?: CardName;
  /** The units of `sourceCard` are counted on TOP of the stock («Heat + Stormcraft Incorporated»), not instead of it. */
  sourceAdds?: true;
  /** M€ bought by ONE unit (1 for M€, `steelValue` for steel, …). */
  rate: number;
  /** Owned before this payment (already net of a subtracted card reserve). */
  available: number;
  /** Units this mix spends. */
  used: number;
  /** `available - used` — what the player keeps. */
  remaining: number;
  /** `used * rate` — this source's share of the price, in M€. */
  contribution: number;
  /** The M€ lane: it always balances to the uncovered remainder, never dialed. */
  auto: boolean;
  /** The player may dial this row by hand (in the EXPANDED editor). */
  editable: boolean;
  /** The card itself needs these units (desktop `reserved` flag — display only). */
  reserved: boolean;
  min: number;
  /** The anti-overpay cap — never more of one unit than covers the whole price. */
  max: number;
  canDecrease: boolean;
  canIncrease: boolean;
  /** This row owns LB/RB on the COMPACT screen (the single-alt quick-adjust). */
  quickAdjust: boolean;
};

/**
 * What a payment row promises the viewer's stock, checkable (`poolPromise`). A row the card itself keeps units from
 * (`reserved`) counts less than the rail shows, and a row with a card's units counted in shows more — its «now» is no
 * figure of the rail, so it promises nothing.
 */
export function paymentRowAttrs(row: Pick<PaymentSourceRow, 'unit' | 'available' | 'remaining' | 'reserved' | 'sourceAdds'>): Record<string, string | number> {
  return row.reserved || row.sourceAdds === true ? {} : promiseAttrs(poolPromise(row.unit, row.available, row.remaining));
}

/**
 * The payment VERDICT — one element, one geometry, both densities. `short` and
 * `impossible` block the confirm; `overpay` is a warning, never an error.
 */
export type PaymentStatusKind = 'free' | 'exact' | 'overpay' | 'short' | 'impossible';

export type PaymentStatus = {
  kind: PaymentStatusKind;
  /** The price being paid. */
  cost: number;
  /** M€-equivalent actually committed by the current mix. */
  paid: number;
  /** Overpay (kind `overpay`) or shortfall (kind `short`); 0 otherwise. */
  delta: number;
  /** i18n key of the verdict phrase. */
  labelKey: string;
  /** The mix covers the price (the confirm may proceed). */
  ok: boolean;
  /** The unit the price is DENOMINATED in — M€ for a card/project payment
   *  (default), `energy` for the Delta Works energy-equivalent fee. Only the
   *  ledger's icon/aria change; the arithmetic is unit-blind. */
  costUnit?: PaymentPanelUnit;
};

/**
 * The whole payment as a view-model so no UI re-derives the rules: the source
 * rows, the verdict, whether the mix is the player's to shape (`configurable`),
 * whether the simple inline LB/RB quick-adjust applies (`quickAdjustEligible`:
 * EXACTLY one non-M€ lane, with M€ auto-covering the remainder) and whether the
 * expanded editor is a stage worth offering at all (`editorEligible` → LT).
 */
export type PaymentView = {
  cost: number;
  /** Alt lanes in payment order, then the auto M€ lane — ALWAYS last, ALWAYS
   *  present (even at 0 spent), so the row count is fixed for a given prompt and
   *  a changing mix can never resize the panel. */
  rows: ReadonlyArray<PaymentSourceRow>;
  status: PaymentStatus;
  /** Any non-M€ lane → the mix is the player's to shape (inline, or in the
   *  editor). Paint + accessibility; NOT the editor's entry condition. */
  configurable: boolean;
  /** Exactly one non-M€ lane → inline LB/RB quick-adjust on the MAIN screen. */
  quickAdjustEligible: boolean;
  /**
   * TWO OR MORE non-M€ lanes → the expanded editor (LT) is a REAL second stage:
   * a cursor with somewhere to go, and a mix the bumpers cannot express.
   *
   * With exactly ONE alternative the compact summary already IS the editor —
   * same row, same numbers, same captions, and the bumpers (+ RT МАКС.) drive
   * that very lane on the main screen. Offering «Настроить оплату» there
   * advertises a stage that changes nothing: the player presses LT and lands on
   * the same block with a cursor that cannot move. So the entry is not offered
   * (and the hosts refuse to open it) — one flow, no redundant depth.
   */
  editorEligible: boolean;
  quickAdjustUnit: PaymentPanelUnit | undefined;
  paymentValid: boolean;
  /** M€-equivalent shortfall (0 when valid). */
  deficit: number;
  /** M€-equivalent OVERPAY — value spent above the cost (unavoidable rate
   *  remainder; 0 when exact). Mutually exclusive with `deficit`. */
  overpay: number;
  /** The price's denomination (see PaymentStatus.costUnit). Absent = M€. */
  costUnit?: PaymentPanelUnit;
  /** The M€ no payment may take: the play owes them after the price. The M€ row's stock still reads the whole wallet. */
  keep?: PaymentKeep;
};

/**
 * The panel's DENSITY (`ConsolePaymentPanel`): `line` — the price said once, one line (P81 · DJ); `compact` — the
 * summary with its lanes and verdict; `expanded` — the LT editor.
 */
export type PaymentDensity = 'line' | 'compact' | 'expanded';

/**
 * Is there NOTHING TO SHAPE in this payment — so the panel may say it in ONE line (P81 · DJ)? One lane (the auto
 * M€ lane — no steel, titanium, heat or card resource to weigh), and the mix covers the price. A second lane, an
 * alternative or a shortfall keeps the `compact` ledger: there the rows and the verdict carry a decision. So does a
 * sum KEPT BACK: the ledger is where it is said, and a line would leave the player to wonder at a price refused.
 */
export function paymentLineEligible(view: PaymentView): boolean {
  return !view.configurable && view.rows.length === 1 && view.status.ok && view.keep === undefined;
}

/**
 * ONE verdict vocabulary for every density and every payment context: the mix
 * either meets the price exactly, wastes an unavoidable remainder, or does not
 * cover it. Deliberately NOT «оплачено автоматически» when no alternative
 * exists — only the M€ lane is automatic, while the combination the phrase
 * would judge can also hold hand-picked resources; the mix is exact or it is
 * not, and that is the same sentence in the quick summary and in the editor.
 */
function statusOf(args: {
  cost: number, paid: number, valid: boolean, deficit: number, overpay: number,
}): PaymentStatus {
  const {cost, paid, valid, deficit, overpay} = args;
  if (!valid) {
    return deficit > 0 ?
      {kind: 'short', cost, paid, delta: deficit, labelKey: 'Not enough', ok: false} :
      // Covered by value but a lane exceeds what is owned — an impossible mix.
      {kind: 'impossible', cost, paid, delta: 0, labelKey: 'Not enough resources', ok: false};
  }
  if (cost === 0) {
    return {kind: 'free', cost, paid, delta: 0, labelKey: 'Free', ok: true};
  }
  if (overpay > 0) {
    return {kind: 'overpay', cost, paid, delta: overpay, labelKey: 'Overpay', ok: true};
  }
  return {kind: 'exact', cost, paid, delta: 0, labelKey: 'Exact payment', ok: true};
}

export function buildPaymentView(args: {
  cost: number,
  lanes: ReadonlyArray<PaymentLane>,
  counts: Partial<Record<SpendableResource, number>>,
  /** The M€ this payment may take (`payableMegacredits`) — the wallet less `keep`. */
  mcAvailable: number,
  keep?: PaymentKeep,
}): PaymentView {
  const {cost, lanes, counts, mcAvailable, keep} = args;
  // The WALLET: what is kept back is not spent, so the row's «было → стало» still counts it.
  const mcInWallet = mcAvailable + (keep?.amount ?? 0);
  const mcSpent = autoMegacredits(cost, lanes, counts, mcAvailable);
  const paymentValid = paymentCovers(cost, lanes, counts, mcAvailable);
  const configurable = lanes.length > 0;
  // The 90% case: exactly ONE alt resource, M€ auto-fills the rest.
  const quickAdjustEligible = lanes.length === 1;
  // ...and that case needs no editor: the one lane is dialed in place.
  const editorEligible = lanes.length > 1;
  const quickLane = quickAdjustEligible ? lanes[0] : undefined;

  const rows: Array<PaymentSourceRow> = lanes.map((lane): PaymentSourceRow => {
    const used = counts[lane.unit] ?? 0;
    // AGGREGATE: this lane's ceiling reads what the OTHER alternatives already
    // pay, so «+» dies on every alternative at once the moment the combination
    // meets the price — never once per row.
    const cap = laneCap(cost, lane, lanes, counts);
    // A card-bound row names its card on its own (the plain resource word + the source); the twin label is for the
    // readers that have one string only (the rail coin's aria).
    const sourceCard = paymentLaneSource(lane.unit);
    return {
      unit: lane.unit,
      labelKey: sourceCard !== undefined ? paymentUnitLabel(lane.unit) : paymentLaneLabel(lane.unit, lanes),
      ...(sourceCard !== undefined ? {sourceCard} : lane.withCard !== undefined ? {sourceCard: lane.withCard, sourceAdds: true as const} : {}),
      rate: lane.rate,
      available: lane.available,
      used,
      remaining: Math.max(0, lane.available - used),
      contribution: used * lane.rate,
      auto: false,
      editable: true,
      reserved: lane.reserved,
      min: 0,
      max: cap,
      // Up = more alt (less M€), bounded by the AGGREGATE anti-overpay cap:
      // true exactly while `alternativeContribution < cost` (and the units are
      // owned), so decreasing one source re-opens «+» on all of them.
      canIncrease: used < cap,
      // Down = less alt, all the way to 0: the player may freely dial INTO a
      // shortfall; the verdict says so and blocks the CONFIRM, never the button.
      canDecrease: used > 0,
      quickAdjust: quickLane !== undefined && lane.unit === quickLane.unit,
    };
  });

  // M€ is ALWAYS the last row and ALWAYS rendered — a lane that appears and
  // disappears with the mix was the old source of the modal's height jump.
  rows.push({
    unit: 'megacredits',
    labelKey: paymentUnitLabel('megacredits'),
    rate: 1,
    available: mcInWallet,
    used: mcSpent,
    remaining: Math.max(0, mcInWallet - mcSpent),
    contribution: mcSpent,
    auto: true,
    editable: false,
    reserved: false,
    min: mcSpent,
    max: mcSpent,
    canIncrease: false,
    canDecrease: false,
    quickAdjust: false,
  });

  const paid = paymentTotal(cost, lanes, counts, mcAvailable);
  const deficit = Math.max(0, cost - paid);
  const overpay = paymentOverpay(cost, lanes, counts, mcAvailable);
  return {
    cost,
    rows,
    status: statusOf({cost, paid, valid: paymentValid, deficit, overpay}),
    configurable,
    quickAdjustEligible,
    editorEligible,
    quickAdjustUnit: quickLane?.unit,
    paymentValid,
    deficit,
    overpay,
    ...(keep !== undefined ? {keep} : {}),
  };
}

// ── The ENERGY-EQUIVALENT mix (Delta Works: 1 steel = 1 energy) ──────────────
//
// The Hydronetwork advance and the colony trade's energy family charge a price
// DENOMINATED IN ENERGY, and Delta Works lets steel substitute 1:1. That is
// the M€ panel's shape with the units renamed: steel is the one dialable
// alternative lane, ENERGY is the auto lane that always settles the remainder
// — so both surfaces render the ordinary ConsolePaymentPanel over the ordinary
// PaymentView, and no second arithmetic exists.
//
// The draft is ONE number (the steel share; energy is the remainder by
// construction, so the total can never disagree with the price) and its legal
// range comes from the SERVER's own payment model (the colony preview's
// `energyMix`, the hydro preview's budget fields) — this builder never
// re-derives eligibility, it only presents the numbers it is handed.

export type EnergyMixArgs = {
  /** The energy-equivalent price (discounts applied — the server's number). */
  cost: number;
  /** Live energy stock. */
  energyAvailable: number;
  /** Steel usable 1:1 (Delta Works in the tableau; 0 = no substitution). */
  steelAvailable: number;
  /** Server-model bounds of the steel share (minSteel = the energy deficit). */
  minSteel: number;
  maxSteel: number;
  /** The CANONICAL draft: the dialed steel share, already clamped by the host
   *  to [minSteel, maxSteel]. Everything below derives from this one value. */
  steelUsed: number;
  /**
   * Modular Floodgates steel — the PROTECTED third pool (the Hydronetwork
   * advance only): its own row, dialed only by the player (the draft starts
   * at 0), never the quick lane while stock steel is dialable. Absent = no row.
   * `used` is already clamped by the host to [0, max]; the stock-steel bounds
   * above are the REMAINDER's (the host derives them with this share out).
   */
  floodgate?: {available: number, used: number, max: number};
};

/**
 * ONE clamp for the dialed steel share — both hosts route their preference
 * through this instead of keeping a private copy of the bounds arithmetic.
 * An unaffordable price (minSteel > maxSteel) clamps to the maximum usable
 * steel: the draft stays showable, the verdict says «Не хватает».
 */
export function clampEnergyMixSteel(preferred: number, bounds: {minSteel: number, maxSteel: number}): number {
  if (bounds.minSteel > bounds.maxSteel) {
    return bounds.maxSteel;
  }
  return Math.max(bounds.minSteel, Math.min(preferred, bounds.maxSteel));
}

/**
 * The energy-equivalent price as the SHARED PaymentView: a dialable steel lane
 * (present only while the substitution is live) + the auto energy lane that
 * tops up the remainder. Rate is 1:1 BY RULE (the printed effect), never
 * `steelValue` — Delta Works substitutes, it does not convert.
 *
 * With `steelAvailable === 0` the view is the read-only energy-only price
 * (one row, no controls) — the same panel a player without the card reads,
 * so «single allocation» and «adjustable» are states of one surface, never
 * two designs.
 */
export function buildEnergyMixView(args: EnergyMixArgs): PaymentView {
  const {cost, energyAvailable, steelAvailable} = args;
  const steelLaneExists = steelAvailable > 0;
  const steelUsed = steelLaneExists ? clampEnergyMixSteel(args.steelUsed, args) : 0;
  const floodgate = args.floodgate !== undefined && args.floodgate.max > 0 ? args.floodgate : undefined;
  const floodgateUsed = floodgate !== undefined ? Math.max(0, Math.min(floodgate.used, floodgate.max)) : 0;
  // The energy share is the remainder; when the combined pool cannot cover
  // the price the lane honestly empties the stock and the verdict blocks.
  const energyUsed = Math.min(Math.max(0, cost - steelUsed - floodgateUsed), energyAvailable);
  const paid = energyUsed + steelUsed + floodgateUsed;
  const deficit = Math.max(0, cost - paid);
  const steelAdjustable = steelLaneExists && args.maxSteel > args.minSteel;
  const adjustable = steelAdjustable || floodgate !== undefined;

  const rows: Array<PaymentSourceRow> = [];
  if (steelLaneExists) {
    rows.push({
      unit: 'steel',
      labelKey: paymentUnitLabel('steel'),
      rate: 1,
      available: steelAvailable,
      used: steelUsed,
      remaining: Math.max(0, steelAvailable - steelUsed),
      contribution: steelUsed,
      auto: false,
      editable: adjustable,
      reserved: false,
      min: args.minSteel,
      max: args.maxSteel,
      canIncrease: steelAdjustable && steelUsed < args.maxSteel,
      canDecrease: steelAdjustable && steelUsed > args.minSteel,
      quickAdjust: steelAdjustable,
    });
  }
  if (floodgate !== undefined) {
    const sourceCard = paymentLaneSource('floodgateSteel');
    rows.push({
      unit: 'floodgateSteel',
      labelKey: paymentUnitLabel('floodgateSteel'),
      ...(sourceCard !== undefined ? {sourceCard} : {}),
      rate: 1,
      available: floodgate.available,
      used: floodgateUsed,
      remaining: Math.max(0, floodgate.available - floodgateUsed),
      contribution: floodgateUsed,
      auto: false,
      editable: true,
      reserved: false,
      min: 0,
      max: floodgate.max,
      canIncrease: floodgateUsed < floodgate.max,
      canDecrease: floodgateUsed > 0,
      quickAdjust: !steelAdjustable,
    });
  }
  rows.push({
    unit: 'energy',
    labelKey: paymentUnitLabel('energy'),
    rate: 1,
    available: energyAvailable,
    used: energyUsed,
    remaining: Math.max(0, energyAvailable - energyUsed),
    contribution: energyUsed,
    // Energy is the AUTO lane only while steel actually shares the bill —
    // alone it is simply the price, not a lane «topping up» anything.
    auto: steelLaneExists || floodgate !== undefined,
    editable: false,
    reserved: false,
    min: energyUsed,
    max: energyUsed,
    canIncrease: false,
    canDecrease: false,
    quickAdjust: false,
  });

  // Rate 1:1 on both lanes ⇒ overpay is unreachable; the verdict is exact,
  // free, or an honest shortfall naming the missing amount.
  const status = statusOf({cost, paid, valid: deficit === 0, deficit, overpay: 0});
  status.costUnit = 'energy';
  return {
    cost,
    rows,
    status,
    configurable: adjustable,
    quickAdjustEligible: adjustable,
    // The compact block IS the whole editor here (one dialable lane) — LT
    // must never advertise a second stage.
    editorEligible: false,
    quickAdjustUnit: steelAdjustable ? 'steel' : floodgate !== undefined ? 'floodgateSteel' : undefined,
    paymentValid: deficit === 0,
    deficit,
    overpay: 0,
    costUnit: 'energy',
  };
}

/** The row LB/RB act on in the compact summary (the single-alt quick lane). */
export function quickAdjustRow(view: PaymentView): PaymentSourceRow | undefined {
  return view.quickAdjustEligible ? view.rows.find((r) => r.quickAdjust) : undefined;
}

/** The EDITABLE rows, in panel order — the expanded editor's focus ring. */
export function editableRows(view: PaymentView): ReadonlyArray<PaymentSourceRow> {
  return view.rows.filter((r) => r.editable);
}
