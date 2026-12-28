import {expect} from 'chai';
import {
  alternativeContribution, autoMegacredits, buildEnergyMixView, clampEnergyMixSteel,
  dialLaneCount, initialCounts, laneCap,
  paymentCovers, paymentFromCounts, PaymentLane,
  paymentLanes, paymentOverpay, paymentTotal, PaymentPromptLike, projectCardPaymentOptions,
  projectCardPaymentPrompt, paymentUnitIcon, paymentUnitLabel, paymentLaneLabel, paymentLaneSource, buildPaymentView,
  billKeep, payableMegacredits, paymentRowAttrs, playKeep, rateFor,
} from '@/client/console/paymentPlan';
import {buildStandardProjectPaymentOptions, GENERIC_PAYMENT_ORDER} from '@/client/components/payment/paymentModelUtils';
import {CARD_FOR_SPENDABLE_RESOURCE, SPENDABLE_CARD_RESOURCES, SPENDABLE_RESOURCES} from '@/common/inputs/Spendable';
import {getCard} from '@/client/cards/ClientCardManifest';
import {cardResourceCSS} from '@/client/components/common/cardResources';
import {railMcBadges} from '@/client/console/railValueModel';
import {CardModel} from '@/common/models/CardModel';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {Units} from '@/common/Units';
import {Tag} from '@/common/cards/Tag';
import {CardName} from '@/common/cards/CardName';

/**
 * CTS T3: the console payment lanes reuse the EXACT desktop ledger math —
 * these fixtures pin the rate rules (steelValue / titaniumValue / the Luna
 * −1 rule), lane filtering, the auto-M€ remainder and cost coverage so a
 * console payment is always a mix the desktop form could also produce.
 */

function player(overrides: Partial<Record<string, unknown>> = {}): PublicPlayerModel {
  return {
    megacredits: 20,
    steel: 4,
    titanium: 2,
    plants: 3,
    heat: 6,
    steelValue: 2,
    titaniumValue: 3,
    tableau: [],
    ...overrides,
  } as unknown as PublicPlayerModel;
}

function prompt(amount: number, options: PaymentPromptLike['paymentOptions'], reserveUnits?: Readonly<Units>): PaymentPromptLike {
  return {amount, paymentOptions: options, reserveUnits};
}

describe('paymentPlan (T3 native payment math)', () => {
  it('lanes: filtered by paymentOptions, 0-available omitted, M€ never a lane', () => {
    const lanes = paymentLanes(prompt(10, {steel: true, titanium: true, heat: true}), player({titanium: 0}));
    expect(lanes.map((l) => l.unit)).to.deep.eq(['steel', 'heat']); // titanium: none owned
    expect(lanes[0]).to.deep.include({unit: 'steel', rate: 2, available: 4});
    expect(lanes[1]).to.deep.include({unit: 'heat', rate: 1, available: 6});
  });

  it('rates: steelValue / titaniumValue come from the player (Advanced Alloys etc.)', () => {
    const lanes = paymentLanes(prompt(10, {steel: true, titanium: true}), player({steelValue: 3, titaniumValue: 4}));
    expect(lanes.find((l) => l.unit === 'steel')?.rate).to.eq(3);
    expect(lanes.find((l) => l.unit === 'titanium')?.rate).to.eq(4);
  });

  it('an ENACTED RESOLUTION that raises the value (Metal Research, RX19) charges by the LIVE model value 3 / 4 — the same number the rail badge shows', () => {
    const lanes = paymentLanes(prompt(10, {steel: true, titanium: true}), player({steelValue: 3, titaniumValue: 4}));
    expect(lanes.find((l) => l.unit === 'steel')?.rate).to.eq(3);
    expect(lanes.find((l) => l.unit === 'titanium')?.rate).to.eq(4);
    expect(rateFor('steel', player({steelValue: 3}), {steel: true})).to.eq(3);
    expect(rateFor('titanium', player({titaniumValue: 4}), {titanium: true})).to.eq(4);
    // The Luna Trade Federation −1 applies AFTER the law's value: 4 − 1 = 3 outside a Space card.
    expect(rateFor('titanium', player({titaniumValue: 4}), {lunaTradeFederationTitanium: true})).to.eq(3);
  });

  it('the Luna Trade Federation rule: LTF-only titanium pays 1 less', () => {
    const ltfOnly = paymentLanes(prompt(10, {lunaTradeFederationTitanium: true}), player());
    expect(ltfOnly.find((l) => l.unit === 'titanium')?.rate).to.eq(2); // 3 − 1
    const both = paymentLanes(prompt(10, {titanium: true, lunaTradeFederationTitanium: true}), player());
    expect(both.find((l) => l.unit === 'titanium')?.rate).to.eq(3);
  });

  // (The desktop form only FLAGGED a bill's reserve, and this pinned it. The server holds a bill to it —
  // `SelectPayment.process`: `canSpend(payment, reserveUnits)` — so the panel offered mixes the server refuses.)
  it('a bill\'s reserve is never offered, as a card\'s is not — and the row still says why it stops', () => {
    const reserve: Units = {megacredits: 0, steel: 2, titanium: 0, plants: 0, energy: 0, heat: 0};
    const lanes = paymentLanes(prompt(10, {steel: true, heat: true}, reserve), player());
    expect(lanes.find((l) => l.unit === 'steel')).to.deep.include({available: 2, reserved: true}); // 4 − 2
    expect(lanes.find((l) => l.unit === 'heat')).to.deep.include({available: 6, reserved: false});
    expect(paymentLanes(prompt(10, {steel: true}, {...reserve, steel: 4}), player()), 'all of it reserved — no lane').to.deep.eq([]);
  });

  /**
   * FLOODGATE STEEL (Modular Floodgates, DP11) — a PROTECTED source: it is
   * spendable exactly where ordinary steel is, at the live steel value, but
   * the opening mix NEVER seeds it — the player raises the dial explicitly.
   */
  describe('floodgateSteel — the protected card-backed steel source', () => {
    const owner = () => player({
      steel: 1,
      tableau: [{name: CardName.MODULAR_FLOODGATES, resources: 3}],
    });

    it('is a lane exactly where steel is, at the live steel value, labeled by its source card', () => {
      const lanes = paymentLanes(prompt(10, {steel: true, floodgateSteel: true}), owner());
      const lane = lanes.find((l) => l.unit === 'floodgateSteel');
      expect(lane).to.deep.include({rate: 2, available: 3});
      // The value modifier reaches it exactly as it reaches ordinary steel.
      const modified = paymentLanes(prompt(10, {steel: true, floodgateSteel: true}), player({
        steelValue: 3, tableau: [{name: CardName.MODULAR_FLOODGATES, resources: 3}],
      }));
      expect(modified.find((l) => l.unit === 'floodgateSteel')?.rate).to.eq(3);
      // The project-card option mirror admits it on the building tag only.
      expect(projectCardPaymentOptions([Tag.BUILDING], {}, undefined).floodgateSteel).to.eq(true);
      expect(projectCardPaymentOptions([Tag.SPACE], {}, undefined).floodgateSteel).to.eq(false);
      // The row speaks the STEEL sprite and the CARD's name.
      expect(paymentUnitIcon('floodgateSteel')).to.eq('steel');
    });

    it('the opening mix NEVER seeds it — every ordinary source first, the deficit stays honest', () => {
      // Cost 12; the player owns 1 steel (2), 20 M€: the default spends those
      // and leaves the protected lane at 0 even though it could pay.
      const lanes = paymentLanes(prompt(12, {steel: true, floodgateSteel: true}), owner());
      const counts = initialCounts(12, lanes, 4);
      expect(counts.floodgateSteel).to.eq(0);
      // …even when ONLY the protected source could complete the payment: the
      // seed still refuses to touch it (the status reads «short» until the
      // player raises the dial themselves).
      const poor = player({steel: 0, megacredits: 0, tableau: [{name: CardName.MODULAR_FLOODGATES, resources: 3}]});
      const poorLanes = paymentLanes(prompt(6, {steel: true, floodgateSteel: true}), poor);
      const poorCounts = initialCounts(6, poorLanes, 0);
      expect(poorCounts.floodgateSteel).to.eq(0);
      expect(paymentCovers(6, poorLanes, poorCounts, 0)).to.eq(false);
      // An EXPLICIT dial pays in full — the wire carries the source's own key.
      const dialed = {...poorCounts, floodgateSteel: 3};
      expect(paymentCovers(6, poorLanes, dialed, 0)).to.eq(true);
      expect(paymentFromCounts(6, poorLanes, dialed, 0).floodgateSteel).to.eq(3);
    });
  });

  /**
   * MECHS (EVA Mechs, TR09) — an ORDINARY card-backed alternate, the Dirigibles
   * pattern one tag over: a lane on a Space-tag card at a FLAT 5, seeded by
   * the opening mix like floaters and graphene (a mech buys nothing else —
   * `initialCounts` protects floodgate steel because that steel is also a
   * blockade; a mech has no second use). The coarsest step in the game, so
   * «Переплата +N» is the honest default more often than on any other lane.
   */
  describe('mechs — the EVA Mechs card-backed alternate (flat 5, Space tag)', () => {
    const owner = (mechs: number, extra: Partial<Record<string, unknown>> = {}) => player({
      titanium: 0, steel: 0,
      tableau: [{name: CardName.EVA_MECHS, resources: mechs}],
      ...extra,
    });

    it('is a lane exactly on a Space tag, at a flat 5, named and drawn as the RESOURCE', () => {
      const lanes = paymentLanes(prompt(10, {mechs: true}), owner(2));
      expect(lanes.find((l) => l.unit === 'mechs')).to.deep.include({rate: 5, available: 2});
      // FLAT: the titanium value (Phobolog, Metal Research) never reaches it.
      expect(rateFor('mechs', player({titaniumValue: 4}), {mechs: true})).to.eq(5);
      // The project-card option mirror: Space → yes; Building / no tag → no;
      // Last Resort Ingenuity names steel and titanium, never mechs.
      expect(projectCardPaymentOptions([Tag.SPACE], {}, undefined).mechs).to.eq(true);
      expect(projectCardPaymentOptions([Tag.BUILDING], {}, undefined).mechs).to.eq(false);
      expect(projectCardPaymentOptions([], {}, CardName.LAST_RESORT_INGENUITY).mechs).to.eq(false);
      // The row draws the mech sprite (never `.card-resource-mechs`).
      expect(paymentUnitIcon('mechs')).to.eq('mech');
      // No mechs on the card → no lane at all (a 0-available lane is no decision).
      expect(paymentLanes(prompt(10, {mechs: true}), owner(0)).find((l) => l.unit === 'mechs')).to.eq(undefined);
    });

    it('the opening mix seeds it greedily — an ordinary alternate, never a protected one', () => {
      // Cost 6, 2 mechs, 20 M€: the default spends ONE mech (5) and lets M€
      // settle the remaining 1 — never the second mech (that would overpay).
      const lanes = paymentLanes(prompt(6, {mechs: true}), owner(2));
      const counts = initialCounts(6, lanes, 20);
      expect(counts.mechs).to.eq(1);
      expect(autoMegacredits(6, lanes, counts, 20)).to.eq(1);
      expect(paymentOverpay(6, lanes, counts, 20)).to.eq(0);
      expect(paymentFromCounts(6, lanes, counts, 20).mechs).to.eq(1);
    });

    it('cap and overpay at cost 6 with 2 mechs: ceil(6/5) = 2, the second mech is +4 — legal, and stated', () => {
      const lanes = paymentLanes(prompt(6, {mechs: true}), owner(2));
      const lane = lanes.find((l) => l.unit === 'mechs')!;
      expect(laneCap(6, lane, lanes, {})).to.eq(2);
      // No M€ at all: the mix NEEDS both mechs (5 < 6) and overpays by 4 —
      // the upstream semantic (payingAmount ≥ cost, no change given).
      const poor = initialCounts(6, lanes, 0);
      expect(poor.mechs).to.eq(2);
      expect(paymentCovers(6, lanes, poor, 0)).to.eq(true);
      expect(paymentOverpay(6, lanes, poor, 0)).to.eq(4);
      // With 1 M€ the player can dial down to 1 mech + 1 M€ = exact.
      const dialed = {...poor, mechs: 1};
      expect(paymentCovers(6, lanes, dialed, 1)).to.eq(true);
      expect(paymentOverpay(6, lanes, dialed, 1)).to.eq(0);
    });
  });

  /**
   * CONSTRUCTION MECHS (TR17) — the SECOND mech pool, its own unit: a lane on a
   * Building OR a City tag at the same flat 5. On a Building card it stands
   * beside player-board steel, and the ORDER of the opening mix is a decision:
   * steel first (the fine 2-M€ step), the coarse 5-M€ mech tops up — pinned
   * here so it can never become an accident of the list.
   */
  describe('constructionMechs — the Construction Mechs pool (flat 5, Building or City tag)', () => {
    const owner = (mechs: number, extra: Partial<Record<string, unknown>> = {}) => player({
      titanium: 0, steel: 0,
      tableau: [{name: CardName.CONSTRUCTION_MECHS, resources: mechs}],
      ...extra,
    });

    it('is a lane exactly on a Building or a City tag, at a flat 5, drawn as the mech', () => {
      expect(projectCardPaymentOptions([Tag.BUILDING], {}, undefined).constructionMechs).to.eq(true);
      expect(projectCardPaymentOptions([Tag.CITY], {}, undefined).constructionMechs).to.eq(true);
      expect(projectCardPaymentOptions([Tag.SPACE], {}, undefined).constructionMechs).to.eq(false);
      expect(projectCardPaymentOptions([], {}, CardName.LAST_RESORT_INGENUITY).constructionMechs).to.eq(false);
      const lanes = paymentLanes(projectCardPaymentPrompt(10, [Tag.CITY], {}, undefined, undefined), owner(2));
      expect(lanes.find((l) => l.unit === 'constructionMechs')).to.deep.include({rate: 5, available: 2});
      // FLAT: the live steel value (Advanced Alloys, Metal Research) never reaches it.
      expect(rateFor('constructionMechs', player({steelValue: 4}), {constructionMechs: true})).to.eq(5);
      expect(paymentUnitIcon('constructionMechs')).to.eq('mech');
      // EVA's mechs are not this lane: a Building card offers only Construction's.
      const evaToo = owner(2, {tableau: [{name: CardName.EVA_MECHS, resources: 3}, {name: CardName.CONSTRUCTION_MECHS, resources: 2}]});
      const building = paymentLanes(projectCardPaymentPrompt(10, [Tag.BUILDING], {}, undefined, undefined), evaToo);
      expect(building.map((l) => l.unit)).to.deep.eq(['constructionMechs']);
    });

    it('beside steel on a Building card: two independent lanes, steel first in the panel', () => {
      const p = projectCardPaymentPrompt(9, [Tag.BUILDING], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(2, {steel: 2}));
      expect(lanes.map((l) => l.unit)).to.deep.eq(['steel', 'constructionMechs']);
    });

    it('the opening mix: steel is seeded FIRST, the mech tops up what steel leaves', () => {
      // 9 M€ card, 2 steel (4) + 2 mechs: steel 2 → 4, the remaining 5 is one mech — exact.
      const p = projectCardPaymentPrompt(9, [Tag.BUILDING], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(2, {steel: 2}));
      const counts = initialCounts(9, lanes, 20);
      expect([counts.steel, counts.constructionMechs]).to.deep.eq([2, 1]);
      expect(autoMegacredits(9, lanes, counts, 20)).to.eq(0);
      expect(paymentOverpay(9, lanes, counts, 20)).to.eq(0);
    });

    it('the opening mix when steel alone covers: the mech is left on the card', () => {
      // 8 M€ card, 4 steel (8): steel pays it all, no mech is cashed.
      const p = projectCardPaymentPrompt(8, [Tag.BUILDING], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(2, {steel: 4}));
      const counts = initialCounts(8, lanes, 20);
      expect([counts.steel, counts.constructionMechs]).to.deep.eq([4, 0]);
    });

    it('a City card without a Building tag: steel is no lane, the mech is the ONLY alternative — dialed in place', () => {
      const p = projectCardPaymentPrompt(12, [Tag.CITY], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(2, {steel: 5}));
      expect(lanes.map((l) => l.unit)).to.deep.eq(['constructionMechs']);
      const view = buildPaymentView({cost: 12, lanes, counts: initialCounts(12, lanes, 20), mcAvailable: 20});
      expect(view.rows[0]).to.deep.include({unit: 'constructionMechs', labelKey: 'Mechs', sourceCard: CardName.CONSTRUCTION_MECHS, quickAdjust: true});
    });
  });

  /**
   * TR48 SUPERCOMPUTER — the data stored on it pay 2 M€ each for a card with a
   * PRINTED Science tag. The owner's decision 2026-10-12: an ordinary greedy
   * source, and the FIRST one — a datum buys nothing but a Science card, while
   * the steel beside it on a Science+Building card (TR46 Research Startups)
   * buys any Building card, so the opening mix cashes the narrow tender first
   * and the panel lists it first (order of the rows = order of the spend).
   */
  describe('supercomputerData — the Supercomputer pool (flat 2, Science tag), cashed BEFORE steel', () => {
    const owner = (data: number, extra: Partial<Record<string, unknown>> = {}) => player({
      titanium: 0, steel: 0,
      tableau: [{name: CardName.SUPERCOMPUTER, resources: data}],
      ...extra,
    });

    it('is a lane exactly on a printed Science tag, at a flat 2, drawn and named as data', () => {
      expect(projectCardPaymentOptions([Tag.SCIENCE], {}, undefined).supercomputerData).to.eq(true);
      expect(projectCardPaymentOptions([Tag.SCIENCE, Tag.BUILDING], {}, undefined).supercomputerData).to.eq(true);
      expect(projectCardPaymentOptions([Tag.WILD], {}, undefined).supercomputerData, 'a wild tag is no Science card').to.eq(false);
      expect(projectCardPaymentOptions([], {}, CardName.LAST_RESORT_INGENUITY).supercomputerData).to.eq(false);
      const lanes = paymentLanes(projectCardPaymentPrompt(10, [Tag.SCIENCE], {}, undefined, undefined), owner(3));
      expect(lanes.find((l) => l.unit === 'supercomputerData')).to.deep.include({rate: 2, available: 3});
      // FLAT: the live steel value (Advanced Alloys, Metal Research) never reaches it.
      expect(rateFor('supercomputerData', player({steelValue: 4}), {supercomputerData: true})).to.eq(2);
      expect(paymentUnitIcon('supercomputerData')).to.eq('data');
      expect(paymentUnitLabel('supercomputerData')).to.eq('Data');
    });

    it('never a standard project\'s lane (that is Aurorai\'s data)', () => {
      const sp = buildStandardProjectPaymentOptions({}, {name: CardName.AQUIFER_STANDARD_PROJECT} as CardModel);
      expect(sp.supercomputerData).to.eq(undefined);
      expect(sp.auroraiData).to.eq(true);
    });

    it('Science + Building (TR46): two independent lanes, the data row FIRST', () => {
      const p = projectCardPaymentPrompt(8, [Tag.SCIENCE, Tag.BUILDING], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(2, {steel: 2}));
      expect(lanes.map((l) => l.unit)).to.deep.eq(['supercomputerData', 'steel']);
      expect(GENERIC_PAYMENT_ORDER.indexOf('supercomputerData')).to.be.lessThan(GENERIC_PAYMENT_ORDER.indexOf('steel'));
    });

    it('the opening mix, 8 M€ · 2 steel · 2 data: both go — data 2 + steel 2, no M€, no overpay', () => {
      const p = projectCardPaymentPrompt(8, [Tag.SCIENCE, Tag.BUILDING], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(2, {steel: 2}));
      const counts = initialCounts(8, lanes, 20);
      expect([counts.supercomputerData, counts.steel]).to.deep.eq([2, 2]);
      expect(autoMegacredits(8, lanes, counts, 20)).to.eq(0);
      expect(paymentOverpay(8, lanes, counts, 20)).to.eq(0);
    });

    it('the opening mix when either alone covers: the DATA are cashed and the steel is kept', () => {
      // 8 M€ card, 4 steel (8) + 4 data (8): data first pays it all.
      const p = projectCardPaymentPrompt(8, [Tag.SCIENCE, Tag.BUILDING], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(4, {steel: 4}));
      const counts = initialCounts(8, lanes, 20);
      expect([counts.supercomputerData, counts.steel]).to.deep.eq([4, 0]);
    });

    it('a Science card with no Building tag: the data are the ONLY alternative — dialed in place', () => {
      const p = projectCardPaymentPrompt(9, [Tag.SCIENCE], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(3, {steel: 5}));
      expect(lanes.map((l) => l.unit)).to.deep.eq(['supercomputerData']);
      const view = buildPaymentView({cost: 9, lanes, counts: initialCounts(9, lanes, 20), mcAvailable: 20});
      expect(view.rows[0]).to.deep.include({unit: 'supercomputerData', labelKey: 'Data', sourceCard: CardName.SUPERCOMPUTER, quickAdjust: true});
    });

    it('a card with no Science tag offers no data lane, whatever data stand on the card', () => {
      const lanes = paymentLanes(projectCardPaymentPrompt(9, [Tag.BUILDING], {}, undefined, undefined), owner(6, {steel: 1}));
      expect(lanes.map((l) => l.unit)).to.deep.eq(['steel']);
    });

    it('rule 5 — overpay: 9 M€ at 0 M€ and 5 data — 5 data (10), «overpay +1», the lane may be lowered', () => {
      const p = projectCardPaymentPrompt(9, [Tag.SCIENCE], {}, undefined, undefined);
      const lanes = paymentLanes(p, owner(5));
      const counts = initialCounts(9, lanes, 0);
      expect(counts.supercomputerData).to.eq(5);
      expect(paymentOverpay(9, lanes, counts, 0)).to.eq(1);
      expect(laneCap(9, lanes[0], lanes, counts)).to.eq(5);
    });

    it('two data units, should they ever share a panel, name their cards (K-L1)', () => {
      const lanes = [{unit: 'auroraiData'}, {unit: 'supercomputerData'}];
      expect(paymentLaneLabel('supercomputerData', lanes)).to.eq('Data · Supercomputer');
      expect(paymentLaneLabel('auroraiData', lanes)).to.eq('Data · Aurorai');
      expect(paymentLaneLabel('supercomputerData', [{unit: 'steel'}, {unit: 'supercomputerData'}])).to.eq('Data');
    });
  });

  /**
   * TWO POOLS OF ONE RESOURCE ON ONE PANEL — a Space+Building card with both
   * EVA Mechs and Construction Mechs in the tableau opens two mech lanes. Two
   * rows reading «Мехи» are two rows the player cannot tell apart, so each
   * names its card; a lone mech lane keeps the plain word.
   */
  describe('two mech lanes on one panel name their cards', () => {
    const both = player({
      titanium: 0, steel: 0,
      tableau: [{name: CardName.EVA_MECHS, resources: 2}, {name: CardName.CONSTRUCTION_MECHS, resources: 3}],
    });
    const p = projectCardPaymentPrompt(25, [Tag.SPACE, Tag.BUILDING], {}, undefined, undefined);

    it('both lanes, each reading its own card\'s stock', () => {
      const lanes = paymentLanes(p, both);
      expect(lanes.map((l) => [l.unit, l.available])).to.deep.eq([['mechs', 2], ['constructionMechs', 3]]);
    });

    it('the rows differ — «Мехи · Мехи ВКД» / «Мехи · Строительные мехи» (the resource word + the card each spends)', () => {
      const lanes = paymentLanes(p, both);
      const view = buildPaymentView({cost: 25, lanes, counts: initialCounts(25, lanes, 0), mcAvailable: 0});
      expect(view.rows.map((r) => [r.labelKey, r.sourceCard])).to.deep.eq([
        ['Mechs', CardName.EVA_MECHS], ['Mechs', CardName.CONSTRUCTION_MECHS], ['Megacredits', undefined],
      ]);
      // 2 + 3 mechs × 5 = 25: the sum covers the price, each lane spends its own.
      expect(view.rows.slice(0, 2).map((r) => r.used)).to.deep.eq([2, 3]);
    });

    it('HEAT WITH A CARD\'S UNITS COUNTED IN says whose, and promises nothing of the rail (campaign 10.5: «11» beside a rail of 9)', () => {
      const heat = {...projectCardPaymentPrompt(5, [], {heat: true}, undefined, undefined)};
      const rows = (over: Partial<Record<string, unknown>>) => {
        const lanes = paymentLanes(heat, player({heat: 9, ...over}));
        return buildPaymentView({cost: 5, lanes, counts: initialCounts(5, lanes, 20), mcAvailable: 20}).rows.filter((row) => row.unit === 'heat');
      };
      const said = (over: Partial<Record<string, unknown>>) => rows(over).map((row) => [row.labelKey, row.available, row.sourceCard, row.sourceAdds, paymentRowAttrs(row)['data-chip-pool']]);
      expect(said({tableau: [{name: CardName.STORMCRAFT_INCORPORATED, resources: 1}]})).to.deep.eq([['Heat', 11, CardName.STORMCRAFT_INCORPORATED, true, undefined]]);
      expect(said({tableau: [{name: CardName.STORMCRAFT_INCORPORATED, resources: 0}]}), 'nothing on it: the player\'s own heat').to.deep.eq([['Heat', 9, undefined, undefined, 'stock/heat']]);
    });

    it('a lone mech lane keeps the plain resource word', () => {
      expect(paymentLaneLabel('mechs', [{unit: 'mechs'}, {unit: 'titanium'}])).to.eq('Mechs');
      expect(paymentLaneLabel('constructionMechs', [{unit: 'steel'}, {unit: 'constructionMechs'}])).to.eq('Mechs');
    });
  });

  /**
   * THE UNIT-COMPLETENESS GUARD — a card-bound payment unit touches tables the
   * compiler cannot see (TR09 §3, the «silent» half). Every
   * SpendableCardResource must have: a LABEL (not the raw ledger key), a
   * SPRITE that is its card's own resource icon (the empty-box class is the
   * failure), a rail CONTEXT, and — when it shares its label with another unit
   * — a source-naming label that tells the two apart. Fails with the unit.
   */
  describe('every card-bound payment unit is complete', () => {
    for (const unit of SPENDABLE_CARD_RESOURCES) {
      it(`${unit}: label, sprite, rail context`, () => {
        expect(paymentUnitLabel(unit), `${unit} has no lane label`).to.not.eq(unit);
        const enabler = CARD_FOR_SPENDABLE_RESOURCE[unit];
        const resourceType = getCard(enabler)?.resourceType;
        expect(resourceType, `${enabler} (the ${unit} card) holds no resource`).to.not.eq(undefined);
        if (resourceType === undefined) {
          return;
        }
        expect(`card-resource-${paymentUnitIcon(unit)}`, `${unit} draws a sprite no stylesheet defines`).to.eq(cardResourceCSS[resourceType]);
        const badges = railMcBadges(player({tableau: [{name: enabler, resources: 1}]}));
        const fact = badges.cardBound.get(resourceType)?.facts.find((f) => f.unit === unit);
        expect(fact?.context, `${unit} has no rail context`).to.not.eq(undefined);
      });
    }

    it('К-P1 (the owner\'s decision 2026-10-12): EVERY card-bound lane names the card its units leave — the floodgates\' steel too («Сталь · Модульные гидрозатворы») — a stock lane never does', () => {
      for (const unit of SPENDABLE_CARD_RESOURCES) {
        expect(paymentLaneSource(unit), unit).to.eq(CARD_FOR_SPENDABLE_RESOURCE[unit]);
      }
      for (const unit of ['steel', 'titanium', 'heat', 'plants', 'megacredits']) {
        expect(paymentLaneSource(unit), unit).to.eq(undefined);
      }
      // Two rows of one panel never read the same: the word + the card is unique for every pair of units.
      const read = (u: string) => `${paymentUnitLabel(u)}|${paymentLaneSource(u) ?? ''}`;
      const all = [...SPENDABLE_CARD_RESOURCES];
      expect(new Set(all.map(read)).size, 'one reading per unit').to.eq(all.length);
    });

    it('units sharing a label are told apart on one panel', () => {
      for (const a of SPENDABLE_CARD_RESOURCES) {
        for (const b of SPENDABLE_CARD_RESOURCES) {
          if (a === b || paymentUnitLabel(a) !== paymentUnitLabel(b)) {
            continue;
          }
          // Luna Archives' and Spire's science never meet on one panel (a Moon tag vs the standard projects).
          if ([a, b].every((u) => u === 'lunaArchivesScience' || u === 'spireScience')) {
            continue;
          }
          const lanes = [{unit: a}, {unit: b}];
          expect(paymentLaneLabel(a, lanes), `${a} and ${b} read the same on one panel`).to.not.eq(paymentLaneLabel(b, lanes));
        }
      }
    });
  });

  it('laneCap: never more of one unit than covers the whole cost', () => {
    const steel: PaymentLane = {unit: 'steel', rate: 2, available: 10, reserved: false};
    expect(laneCap(7, steel, [steel], {})).to.eq(4); // ceil(7/2)
    const scarce: PaymentLane = {...steel, available: 2};
    expect(laneCap(7, scarce, [scarce], {})).to.eq(2); // ownership caps
  });

  /**
   * THE AGGREGATE ANTI-OVERPAY LIMIT.
   *
   * The reported bug: a 12 M€ card with steel ×3 AND titanium ×4 accepted 4
   * steel (12) AND 3 titanium (12) — 24 paid for a 12 M€ card — because each
   * lane computed its cap alone (`ceil(cost / rate)`) and could not see what
   * the other one was already paying. The cap is now measured against
   * `alternativeContribution` (M€ excluded: it is the auto lane), so «+» dies
   * on EVERY alternative at once and comes back only when the combination
   * drops below the price again.
   */
  describe('the aggregate anti-overpay limit (12 M€ · steel ×3 · titanium ×4)', () => {
    const STEEL: PaymentLane = {unit: 'steel', rate: 3, available: 496, reserved: false};
    const TITANIUM: PaymentLane = {unit: 'titanium', rate: 4, available: 531, reserved: false};
    const LANES = [STEEL, TITANIUM];
    const COST = 12;

    it('alternativeContribution sums every alt lane and never counts M€', () => {
      expect(alternativeContribution(LANES, {steel: 3, titanium: 1})).to.eq(13); // 9 + 4
      expect(alternativeContribution(LANES, {steel: 3, titanium: 1, megacredits: 7})).to.eq(13);
      expect(alternativeContribution(LANES, {})).to.eq(0);
    });

    it('one alternative alone still reaches the whole price (unchanged behaviour)', () => {
      expect(laneCap(COST, STEEL, LANES, {})).to.eq(4); // ceil(12/3)
      expect(laneCap(COST, TITANIUM, LANES, {})).to.eq(3); // ceil(12/4)
    });

    it('a SECOND alternative may only cover what the first leaves unpaid', () => {
      // 4 steel already pay the whole price → titanium has nothing to buy.
      expect(laneCap(COST, TITANIUM, LANES, {steel: 4})).to.eq(0);
      // 3 steel pay 9 → titanium may take the last unit (which crosses to 13).
      expect(laneCap(COST, TITANIUM, LANES, {steel: 3})).to.eq(1);
      // …and steel cannot then grow either: 4 + 9 would be a SECOND crossing.
      expect(laneCap(COST, STEEL, LANES, {steel: 3, titanium: 1})).to.eq(3);
    });

    it('the last unit MAY cross the price once — a second one may not', () => {
      // 3 steel + 1 titanium = 13/12: legal, an indivisible rate remainder.
      expect(paymentOverpay(COST, LANES, {steel: 3, titanium: 1}, 650)).to.eq(1);
      // Every alternative is capped at what it already spends past the crossing.
      for (const lane of LANES) {
        expect(laneCap(COST, lane, LANES, {steel: 3, titanium: 1}))
          .to.eq({steel: 3, titanium: 1}[lane.unit as 'steel' | 'titanium']);
      }
    });

    it('«+» is refused on EVERY alternative the moment the price is met', () => {
      const at = (counts: Record<string, number>) =>
        LANES.map((l) => dialLaneCount(COST, l, LANES, counts, 1) > (counts[l.unit] ?? 0));
      expect(at({})).to.deep.eq([true, true]);
      expect(at({steel: 3})).to.deep.eq([true, true]); // 9 < 12 — both still open
      expect(at({steel: 4})).to.deep.eq([false, false]); // 12 — met exactly
      expect(at({steel: 3, titanium: 1})).to.deep.eq([false, false]); // 13 — crossed
    });

    it('«−» stays live, and dropping a source re-opens «+» on all of them', () => {
      const counts = {steel: 3, titanium: 1};
      expect(dialLaneCount(COST, TITANIUM, LANES, counts, -1)).to.eq(0);
      const after = {steel: 3, titanium: 0};
      expect(alternativeContribution(LANES, after)).to.eq(9); // M€ tops the last 3 up
      expect(autoMegacredits(COST, LANES, after, 650)).to.eq(3);
      expect(dialLaneCount(COST, STEEL, LANES, after, 1)).to.eq(4);
      expect(dialLaneCount(COST, TITANIUM, LANES, after, 1)).to.eq(1);
    });

    it('«−» may always be pressed down to zero, even into a shortfall', () => {
      const poor = 0; // no M€ to top up with
      expect(dialLaneCount(COST, STEEL, LANES, {steel: 1}, -1)).to.eq(0);
      expect(paymentCovers(COST, LANES, {steel: 0}, poor)).to.eq(false); // the CONFIRM blocks, not the button
    });

    it('MAX takes what the OTHER sources leave — never the whole price alone', () => {
      expect(dialLaneCount(COST, STEEL, LANES, {}, 'max')).to.eq(4);
      // 1 titanium already pays 4 → steel maxes at ceil(8/3) = 3, not 4.
      expect(dialLaneCount(COST, STEEL, LANES, {titanium: 1}, 'max')).to.eq(3);
      // …and with the price already met, MAX on the other lane is a no-op.
      expect(dialLaneCount(COST, TITANIUM, LANES, {steel: 4}, 'max')).to.eq(0);
    });

    it('a repeat that arrives between two renders cannot push a unit through', () => {
      // The limit lives in the mutation, not only in the row's `canIncrease`
      // paint: pressing «+» at (or past) the limit returns the SAME count.
      const met = {steel: 4};
      expect(dialLaneCount(COST, STEEL, LANES, met, 1)).to.eq(4);
      expect(dialLaneCount(COST, TITANIUM, LANES, met, 1)).to.eq(0);
      const crossed = {steel: 3, titanium: 1};
      expect(dialLaneCount(COST, STEEL, LANES, crossed, 1)).to.eq(3);
      expect(dialLaneCount(COST, TITANIUM, LANES, crossed, 1)).to.eq(1);
    });

    it('ownership still caps a lane below the aggregate room', () => {
      const scarce: PaymentLane = {unit: 'titanium', rate: 4, available: 1, reserved: false};
      expect(laneCap(COST, scarce, [scarce], {})).to.eq(1); // ceil(12/4) = 3, owns 1
      expect(dialLaneCount(COST, scarce, [scarce], {titanium: 1}, 'max')).to.eq(1);
    });
  });

  it('auto-M€ is exactly the uncovered remainder, capped by ownership', () => {
    const lanes = paymentLanes(prompt(10, {steel: true}), player());
    expect(autoMegacredits(10, lanes, {}, 20)).to.eq(10);
    expect(autoMegacredits(10, lanes, {steel: 3}, 20)).to.eq(4); // 10 − 6
    expect(autoMegacredits(10, lanes, {steel: 3}, 2)).to.eq(2); // capped
    expect(autoMegacredits(10, lanes, {steel: 5}, 20)).to.eq(0); // covered (overpay remainder)
  });

  it('coverage + total keep the desktop payment form\'s canSave semantics', () => {
    const lanes = paymentLanes(prompt(10, {steel: true}), player({megacredits: 3}));
    expect(paymentTotal(10, lanes, {steel: 2}, 3)).to.eq(7); // 4 + auto 3
    expect(paymentCovers(10, lanes, {steel: 2}, 3)).to.eq(false); // 7 < 10
    expect(paymentCovers(10, lanes, {steel: 4}, 3)).to.eq(true); // 8 + 2 = 10
    expect(paymentCovers(10, lanes, {steel: 9}, 3)).to.eq(false); // exceeds ownership
  });

  it('paymentOverpay: M€-value spent above the cost (0 when exact / under)', () => {
    const lanes = paymentLanes(prompt(11, {steel: true}), player({steel: 6, megacredits: 20}));
    // 6 steel @2 = 12 for an 11 cost → overpay 1 (M€ auto-lane stays 0).
    expect(paymentOverpay(11, lanes, {steel: 6}, 20)).to.eq(1);
    // 5 steel @2 = 10, +1 auto M€ = 11 exact → no overpay.
    expect(paymentOverpay(11, lanes, {steel: 5}, 20)).to.eq(0);
    // Under-covered → deficit, never a phantom overpay.
    expect(paymentOverpay(11, lanes, {steel: 2}, 0)).to.eq(0);
  });

  it('paymentFromCounts: full Payment payload, auto-M€ baked in', () => {
    const lanes = paymentLanes(prompt(10, {steel: true}), player());
    const payment = paymentFromCounts(10, lanes, {steel: 3}, 20);
    expect(payment.steel).to.eq(3);
    expect(payment.megacredits).to.eq(4);
    expect(payment.titanium).to.eq(0);
    expect(payment.heat).to.eq(0);
    // Every spendable key must be present (server contract).
    expect(Object.keys(payment)).to.include.members(['seeds', 'floaters', 'microbes', 'auroraiData']);
  });

  it('initialCounts: the DESKTOP default — idle alternates first, M€ tops up', () => {
    // computeDefaultPayment spends steel/titanium first (they are useless
    // for anything else), M€ covers the remainder — desktop parity.
    const lanes = paymentLanes(prompt(10, {steel: true}), player({megacredits: 20}));
    const counts = initialCounts(10, lanes, 20);
    expect(counts.steel).to.eq(4); // all 4 steel (8), auto-M€ adds 2
    expect(autoMegacredits(10, lanes, counts, 20)).to.eq(2);
    expect(paymentCovers(10, lanes, counts, 20)).to.eq(true);
  });

  it('initialCounts: unavoidable rate-remainder overpay survives the trim pass', () => {
    // Cost 5, steel ×2: 3 steel = 6 — trimming to 2 (4) would UNDER-pay,
    // so the 1 M€ overpay is unavoidable (same as the desktop form).
    const lanes = paymentLanes(prompt(5, {steel: true}), player({megacredits: 0}));
    const counts = initialCounts(5, lanes, 0);
    expect(counts.steel).to.eq(3);
    expect(paymentTotal(5, lanes, counts, 0)).to.eq(6);
    expect(paymentCovers(5, lanes, counts, 0)).to.eq(true);
  });

  it('zero-cost prompt: no lanes needed, trivially covered', () => {
    const lanes = paymentLanes(prompt(0, {}), player());
    expect(lanes).to.deep.eq([]);
    expect(paymentCovers(0, lanes, {}, 0)).to.eq(true);
    expect(paymentFromCounts(0, lanes, {}, 0).megacredits).to.eq(0);
  });

  // ── T8: the project-card payment rules (desktop SelectProjectCardToPlay) ──
  it('project card: tag-gated alternates (steel=building, titanium=space, …)', () => {
    const building = projectCardPaymentOptions([Tag.BUILDING], {}, undefined);
    expect(building.steel).to.eq(true);
    expect(building.titanium).to.eq(false);
    const space = projectCardPaymentOptions([Tag.SPACE], {}, undefined);
    expect(space.steel).to.eq(false);
    expect(space.titanium).to.eq(true);
    expect(space.graphene).to.eq(true);
    const plant = projectCardPaymentOptions([Tag.PLANT], {}, undefined);
    expect(plant.microbes).to.eq(true);
    expect(plant.seeds).to.eq(true);
    const venus = projectCardPaymentOptions([Tag.VENUS], {}, undefined);
    expect(venus.floaters).to.eq(true);
    // Helion heat rides the SERVER flag, never a tag.
    expect(projectCardPaymentOptions([], {heat: true}, undefined).heat).to.eq(true);
    expect(projectCardPaymentOptions([], {}, undefined).heat).to.eq(false);
  });

  it('project card: Last Resort Ingenuity unlocks steel AND full-rate titanium', () => {
    const options = projectCardPaymentOptions([], {}, CardName.LAST_RESORT_INGENUITY);
    expect(options.steel).to.eq(true);
    expect(options.titanium).to.eq(true);
  });

  it('project card: LTF-only titanium pays 1 less; space-tag pays full', () => {
    const ltfOnly = projectCardPaymentPrompt(10, [], {lunaTradeFederationTitanium: true}, undefined, undefined);
    const lanes = paymentLanes(ltfOnly, player());
    expect(lanes.find((l) => l.unit === 'titanium')?.rate).to.eq(2); // 3 − 1
    const space = projectCardPaymentPrompt(10, [Tag.SPACE], {lunaTradeFederationTitanium: true}, undefined, undefined);
    expect(paymentLanes(space, player()).find((l) => l.unit === 'titanium')?.rate).to.eq(3);
  });

  it('project card: reserveUnits are SUBTRACTED from the spendable pool', () => {
    const reserve: Units = {megacredits: 0, steel: 3, titanium: 0, plants: 0, energy: 0, heat: 0};
    const p = projectCardPaymentPrompt(10, [Tag.BUILDING], {}, undefined, {reserveUnits: reserve});
    const lanes = paymentLanes(p, player({steel: 4}));
    const steel = lanes.find((l) => l.unit === 'steel');
    expect(steel?.available).to.eq(1); // 4 − 3 reserved
    expect(steel?.reserved).to.eq(true);
    // Fully-reserved → the lane disappears (nothing spendable).
    const p2 = projectCardPaymentPrompt(10, [Tag.BUILDING], {}, undefined, {reserveUnits: {...reserve, steel: 4}});
    expect(paymentLanes(p2, player({steel: 4})).find((l) => l.unit === 'steel')).to.eq(undefined);
  });

  it('project card: what must stay on the seat\'s own card is SUBTRACTED from its lane, for the play takes it itself (#484)', () => {
    const p = player();
    const held = (floaters: number) => ({...p, tableau: [{name: CardName.DIRIGIBLES, resources: floaters}]}) as typeof p;
    const lane = (floaters: number, card: Parameters<typeof projectCardPaymentPrompt>[4]) =>
      paymentLanes(projectCardPaymentPrompt(12, [Tag.VENUS, Tag.ANIMAL], {}, undefined, card), held(floaters)).find((l) => l.unit === 'floaters');
    expect(lane(3, undefined)?.available, 'nothing kept').to.eq(3);
    expect(lane(3, {keptOnCards: {floaters: 1}})).to.deep.include({available: 2, reserved: true});
    expect(lane(1, {keptOnCards: {floaters: 1}}), 'the last one is the play\'s: no lane offers it').to.eq(undefined);
  });

  // ── what the play owes AFTER its price (#248) ────────────────────────────
  //
  // The tile's cell and the Reds' tax are paid after the card, with money alone. The server says how much the payment
  // must leave (`Player.playReserve`) and refuses one that leaves less, so no mix the panel offers may take it.
  describe('the M€ a play keeps back', () => {
    const keeps = (megacredits: number): Units => ({...Units.EMPTY, megacredits});
    // The engine fuzz's own table (seed 2078700509): 9 M€, 12 steel, a building of 4, a cell of 8.
    const rich = player({megacredits: 9, steel: 12});

    it('the auto M€ lane stops at what is left: taking steel off makes the mix SHORT, never a payment the server refuses', () => {
      const p = projectCardPaymentPrompt(4, [Tag.BUILDING], {}, undefined, {reserveUnits: keeps(8)});
      const lanes = paymentLanes(p, rich);
      const mc = payableMegacredits(p, rich);
      expect(mc).to.eq(1);
      expect(initialCounts(4, lanes, mc)).to.deep.eq({steel: 2});
      expect(paymentCovers(4, lanes, {steel: 2}, mc)).to.eq(true);
      expect(paymentCovers(4, lanes, {steel: 1}, mc), '1 steel + 1 M€ = 3: the 8 M€ are not this payment\'s').to.eq(false);
      expect(paymentFromCounts(4, lanes, {steel: 2}, mc).megacredits).to.eq(0);
    });

    it('the M€ row reads the whole WALLET («9 → 9»), the keep is said beside it', () => {
      const p = projectCardPaymentPrompt(4, [Tag.BUILDING], {}, undefined, {reserveUnits: keeps(8)});
      const keep = {amount: 8, labelKey: 'to place its tile'};
      const v = buildPaymentView({cost: 4, lanes: paymentLanes(p, rich), counts: {steel: 2}, mcAvailable: payableMegacredits(p, rich), keep});
      expect(v.rows.at(-1)).to.deep.include({unit: 'megacredits', available: 9, used: 0, remaining: 9});
      expect(v.keep).to.deep.eq(keep);
      expect(v.status.kind).to.eq('exact');
    });

    it('nothing kept — every number is what it was', () => {
      for (const reserve of [undefined, keeps(0)]) {
        const p = projectCardPaymentPrompt(4, [Tag.BUILDING], {}, undefined, {reserveUnits: reserve});
        expect(payableMegacredits(p, rich)).to.eq(9);
        const v = buildPaymentView({cost: 4, lanes: paymentLanes(p, rich), counts: {steel: 1}, mcAvailable: 9, keep: playKeep({reserveUnits: reserve})});
        expect(v.rows.at(-1)).to.deep.include({unit: 'megacredits', available: 9, used: 2, remaining: 7});
        expect(v).to.not.have.property('keep');
      }
    });

    it('a bill keeps its M€ back too (a standard project\'s price), and says how many', () => {
      expect(payableMegacredits(prompt(4, {steel: true}, keeps(8)), rich)).to.eq(1);
      expect(billKeep(keeps(8))).to.deep.eq({amount: 8, labelKey: 'for what comes after this payment'});
      expect(billKeep(keeps(0))).to.eq(undefined);
      expect(billKeep(undefined)).to.eq(undefined);
    });

    it('what it is kept for: the tile, the Reds\' tax, or both — the server\'s own numbers', () => {
      expect(playKeep(undefined)).to.eq(undefined);
      expect(playKeep({reserveUnits: keeps(8)})).to.deep.eq({amount: 8, labelKey: 'to place its tile'});
      expect(playKeep({reserveUnits: keeps(3), additionalProjectCosts: {redsCost: 3}})).to.deep.eq({amount: 3, labelKey: 'to pay the Reds for the TR'});
      expect(playKeep({reserveUnits: keeps(11), additionalProjectCosts: {redsCost: 3}}))
        .to.deep.eq({amount: 11, labelKey: 'to place its tile and pay the Reds'});
    });

    it('…or the bill of the LAW the card is played through — it is paid first, and out of the same M€', () => {
      expect(playKeep(undefined, 6)).to.deep.eq({amount: 6, labelKey: 'to pay the law'});
      expect(playKeep({reserveUnits: keeps(0)}, 6)).to.deep.eq({amount: 6, labelKey: 'to pay the law'});
      expect(playKeep({reserveUnits: keeps(8)}, 6)).to.deep.eq({amount: 14, labelKey: 'to pay the law and what comes after the card'});
    });
  });

  // ── every spendable resource must REACH the panel ────────────────────────
  //
  // `paymentLanes` iterates GENERIC_PAYMENT_ORDER, so a unit missing from that
  // list is a unit no console payment surface can offer — however loudly the
  // server says it may be spent. Four of them (plants / microbes / floaters /
  // lunaArchivesScience) were absent by omission and silently disabled Martian
  // Lumber Corp, Psychrophiles, Dirigibles and Luna Archives everywhere.
  it('the lane order covers EVERY spendable resource (no unit can be unreachable)', () => {
    const missing = SPENDABLE_RESOURCES.filter((unit) => !GENERIC_PAYMENT_ORDER.includes(unit));
    expect(missing, `unreachable in every console payment surface: ${missing.join(', ')}`).to.deep.eq([]);
  });

  it('Martian Lumber Corp: a BUILDING card gets a plants lane at ×3', () => {
    // The server grant (`paymentOptions.plants`) plus the card's building tag.
    const p = projectCardPaymentPrompt(12, [Tag.BUILDING], {plants: true}, undefined, undefined);
    const plants = paymentLanes(p, player({plants: 6})).find((l) => l.unit === 'plants');
    expect(plants).to.deep.include({unit: 'plants', rate: 3, available: 6});
  });

  it('Martian Lumber Corp: no building tag OR no grant → no plants lane', () => {
    const noTag = projectCardPaymentPrompt(12, [Tag.SPACE], {plants: true}, undefined, undefined);
    expect(paymentLanes(noTag, player({plants: 6})).find((l) => l.unit === 'plants')).to.eq(undefined);
    const noGrant = projectCardPaymentPrompt(12, [Tag.BUILDING], {}, undefined, undefined);
    expect(paymentLanes(noGrant, player({plants: 6})).find((l) => l.unit === 'plants')).to.eq(undefined);
  });

  it('the card-bound alternates reach the panel too (Psychrophiles / Dirigibles / Luna Archives)', () => {
    const holder = (name: CardName, resources: number) => ({name, resources});
    const rich = player({
      tableau: [
        holder(CardName.PSYCHROPHILES, 3),
        holder(CardName.DIRIGIBLES, 2),
        holder(CardName.LUNA_ARCHIVES, 4),
        holder(CardName.EVA_MECHS, 2),
      ],
    });
    const space = projectCardPaymentPrompt(12, [Tag.SPACE], {}, undefined, undefined);
    expect(paymentLanes(space, rich).find((l) => l.unit === 'mechs')).to.deep.include({rate: 5, available: 2});
    const plant = projectCardPaymentPrompt(12, [Tag.PLANT], {}, undefined, undefined);
    expect(paymentLanes(plant, rich).find((l) => l.unit === 'microbes')).to.deep.include({rate: 2, available: 3});
    const venus = projectCardPaymentPrompt(12, [Tag.VENUS], {}, undefined, undefined);
    expect(paymentLanes(venus, rich).find((l) => l.unit === 'floaters')).to.deep.include({rate: 3, available: 2});
    const moon = projectCardPaymentPrompt(12, [Tag.MOON], {}, undefined, undefined);
    expect(paymentLanes(moon, rich).find((l) => l.unit === 'lunaArchivesScience')).to.deep.include({rate: 1, available: 4});
  });

  // ── the DEFAULT mix never cashes in a resource that has another use ──────
  it('initialCounts: steel stays greedy, plants are left alone (per-unit exemption)', () => {
    // 8 plants are a greenery, a TR step and a VP — spending them by default
    // for money the player already has is a silent loss (heat, the other
    // convertible resource, has always been exempt from the greedy pass).
    // Steel buys nothing else, so it keeps filling the price first.
    const p = projectCardPaymentPrompt(12, [Tag.BUILDING], {plants: true}, undefined, undefined);
    const lanes = paymentLanes(p, player({steel: 4, plants: 6, megacredits: 20}));
    const counts = initialCounts(12, lanes, 20);
    expect(counts.steel).to.eq(4); // 4 × 2 = 8 — greedy, as before
    expect(counts.plants).to.eq(0);
    expect(autoMegacredits(12, lanes, counts, 20)).to.eq(4);
  });

  it('initialCounts: plants still cover the MINIMUM when M€ falls short', () => {
    // Plants the only alternative, 4 M€ on hand against 12: they must close
    // the 8 M€ gap (ceil(8/3) = 3), and no further — the last 3 come from M€.
    const p = projectCardPaymentPrompt(12, [Tag.BUILDING], {plants: true}, undefined, undefined);
    const lanes = paymentLanes(p, player({steel: 0, titanium: 0, plants: 6, megacredits: 4}));
    const counts = initialCounts(12, lanes, 4);
    expect(counts.plants).to.eq(3);
    expect(autoMegacredits(12, lanes, counts, 4)).to.eq(3);
    expect(paymentCovers(12, lanes, counts, 4)).to.eq(true);
    expect(paymentOverpay(12, lanes, counts, 4)).to.eq(0);
  });

  /**
   * A STANDARD PROJECT accepts a closed list the server enforces on submit, and
   * the project-card grants are not on it. Offering a lane the server will
   * reject is worse than offering none — the player builds a mix, presses
   * confirm and gets «Did not spend enough».
   */
  it('a standard project never inherits the project-card grants (plants above all)', () => {
    const card = {standardProjectCanPayWith: {steel: true}} as unknown as CardModel;
    const options = buildStandardProjectPaymentOptions(
      // Exactly what `SelectCardToPlay.toModel` sends for a Martian Lumber player.
      {heat: true, lunaTradeFederationTitanium: true, plants: true},
      card);
    expect(options.plants).to.not.eq(true);
    expect(paymentLanes({amount: 8, paymentOptions: options}, player({plants: 9})).map((l) => l.unit))
      .to.not.include('plants');
    // …while the grants a standard project DOES honour still come through.
    expect(options.heat).to.eq(true);
    expect(options.lunaTradeFederationTitanium).to.eq(true);
    expect(options.steel).to.eq(true);
  });

  it('the panel icon key is the SPRITE name, not the ledger key', () => {
    // `card-resource-<key>` classes are generated SINGULAR from the LESS
    // `@card_resource_types` list, so the plural/camelCase ledger keys resolve
    // to classes no stylesheet defines (an empty box where the resource goes).
    expect(paymentUnitIcon('microbes')).to.eq('microbe');
    expect(paymentUnitIcon('floaters')).to.eq('floater');
    expect(paymentUnitIcon('seeds')).to.eq('seed');
    expect(paymentUnitIcon('auroraiData')).to.eq('data');
    expect(paymentUnitIcon('kuiperAsteroids')).to.eq('asteroid');
    expect(paymentUnitIcon('spireScience')).to.eq('science');
    expect(paymentUnitIcon('lunaArchivesScience')).to.eq('science');
    // Standard resources already ARE their sprite key.
    expect(paymentUnitIcon('plants')).to.eq('plants');
    expect(paymentUnitIcon('megacredits')).to.eq('megacredits');
  });
});

/**
 * The ENERGY-EQUIVALENT mix (Delta Works: 1 steel = 1 energy) — the ONE
 * canonical draft behind the Hydronetwork advance panel AND the colony
 * trade's energy family. Steel is the dialable lane, energy the auto lane
 * that settles the remainder; panel, summary, confirm availability and the
 * request payload all read THIS view — never a second arithmetic.
 */
describe('paymentPlan · buildEnergyMixView — the Modular Floodgates lane (the protected third pool)', () => {
  it('its own dialable row between steel and energy; the energy settles what both steels leave', () => {
    const view = buildEnergyMixView({
      cost: 4, energyAvailable: 1, steelAvailable: 1, minSteel: 1, maxSteel: 1, steelUsed: 1,
      floodgate: {available: 3, used: 2, max: 3},
    });
    expect(view.rows.map((r) => r.unit)).to.deep.eq(['steel', 'floodgateSteel', 'energy']);
    const [, gate, energy] = view.rows;
    expect(gate.used).to.eq(2);
    expect(gate.editable).to.eq(true);
    expect(gate.canIncrease).to.eq(true);
    expect(gate.quickAdjust, 'stock steel is not dialable here — the gate lane takes the bumpers').to.eq(true);
    expect(energy.used).to.eq(1);
    expect(view.status.ok).to.eq(true);
  });

  it('at its default 0 a price the ordinary pools cannot meet reads SHORT — never auto-taken', () => {
    const view = buildEnergyMixView({
      cost: 4, energyAvailable: 1, steelAvailable: 1, minSteel: 3, maxSteel: 1, steelUsed: 1,
      floodgate: {available: 3, used: 0, max: 3},
    });
    expect(view.rows.find((r) => r.unit === 'floodgateSteel')?.used).to.eq(0);
    expect(view.paymentValid).to.eq(false);
    expect(view.deficit).to.eq(2);
  });
});

describe('paymentPlan · buildEnergyMixView (Delta Works 1 steel = 1 energy)', () => {
  const bounds = (cost: number, energy: number, steel: number) => ({
    cost,
    energyAvailable: energy,
    steelAvailable: steel,
    minSteel: Math.max(0, cost - energy),
    maxSteel: Math.min(steel, cost),
  });

  it('a dialed mix: rows, remainder, contribution and the exact verdict move together', () => {
    const view = buildEnergyMixView({...bounds(3, 500, 502), steelUsed: 1});
    expect(view.costUnit).to.eq('energy');
    expect(view.rows.map((r) => r.unit)).to.deep.eq(['steel', 'energy']);
    const [steel, energy] = view.rows;
    expect(steel.used).to.eq(1);
    expect(steel.remaining).to.eq(501);
    expect(steel.contribution).to.eq(1);
    expect(steel.quickAdjust).to.eq(true);
    expect(energy.used).to.eq(2);
    expect(energy.remaining).to.eq(498);
    expect(energy.contribution).to.eq(2);
    expect(energy.auto).to.eq(true);
    expect(energy.editable).to.eq(false);
    // Contribution always equals the required total — the linked-dial law.
    expect(steel.contribution + energy.contribution).to.eq(3);
    expect(view.status.kind).to.eq('exact');
    expect(view.status.paid).to.eq(3);
    expect(view.status.costUnit).to.eq('energy');
    expect(view.paymentValid).to.eq(true);
  });

  it('+1 steel is simultaneously −1 energy (and back) — one draft, one update', () => {
    const b = bounds(3, 500, 502);
    const at = (steel: number) => buildEnergyMixView({...b, steelUsed: steel});
    for (const steel of [0, 1, 2, 3]) {
      const view = at(steel);
      expect(view.rows[0].used).to.eq(steel);
      expect(view.rows[1].used).to.eq(3 - steel);
      expect(view.status.paid).to.eq(3);
      expect(view.status.kind).to.eq('exact');
    }
  });

  it('the clamp obeys the server bounds, never the raw preference', () => {
    // Deficit forces a minimum steel share; stock caps the maximum.
    expect(clampEnergyMixSteel(0, {minSteel: 2, maxSteel: 3})).to.eq(2);
    expect(clampEnergyMixSteel(99, {minSteel: 2, maxSteel: 3})).to.eq(3);
    expect(clampEnergyMixSteel(2, {minSteel: 0, maxSteel: 3})).to.eq(2);
    // Unaffordable (min > max): everything usable, the verdict blocks.
    expect(clampEnergyMixSteel(0, {minSteel: 4, maxSteel: 2})).to.eq(2);
  });

  it('price 1 with both resources: the two whole allocations toggle', () => {
    const b = bounds(1, 500, 502);
    const energyOnly = buildEnergyMixView({...b, steelUsed: 0});
    expect(energyOnly.rows[0].used).to.eq(0);
    expect(energyOnly.rows[1].used).to.eq(1);
    expect(energyOnly.quickAdjustEligible).to.eq(true);
    const steelOnly = buildEnergyMixView({...b, steelUsed: 1});
    expect(steelOnly.rows[0].used).to.eq(1);
    expect(steelOnly.rows[1].used).to.eq(0);
    expect(steelOnly.status.kind).to.eq('exact');
  });

  it('a single valid allocation is read-only: no dial, no quick-adjust, no editor', () => {
    // Steel-only (no energy at all): min = max = cost.
    const forced = buildEnergyMixView({...bounds(2, 0, 5), steelUsed: 0});
    expect(forced.rows[0].used).to.eq(2); // clamped up to the deficit
    expect(forced.rows[0].canIncrease).to.eq(false);
    expect(forced.rows[0].canDecrease).to.eq(false);
    expect(forced.rows[0].quickAdjust).to.eq(false);
    expect(forced.configurable).to.eq(false);
    expect(forced.quickAdjustEligible).to.eq(false);
    expect(forced.editorEligible).to.eq(false);
    expect(forced.status.kind).to.eq('exact');
  });

  it('no substitution (steelAvailable 0) = the plain energy price, one row, not «auto»', () => {
    const view = buildEnergyMixView({cost: 2, energyAvailable: 5, steelAvailable: 0, minSteel: 0, maxSteel: 0, steelUsed: 0});
    expect(view.rows.map((r) => r.unit)).to.deep.eq(['energy']);
    expect(view.rows[0].auto).to.eq(false);
    expect(view.rows[0].used).to.eq(2);
    expect(view.configurable).to.eq(false);
    expect(view.status.kind).to.eq('exact');
  });

  it('an unaffordable price is an honest shortfall that blocks the confirm', () => {
    const view = buildEnergyMixView({...bounds(5, 1, 2), steelUsed: 0});
    // Everything usable is on the table (1 energy + 2 steel), 2 missing.
    expect(view.rows[0].used).to.eq(2);
    expect(view.rows[1].used).to.eq(1);
    expect(view.status.kind).to.eq('short');
    expect(view.status.delta).to.eq(2);
    expect(view.paymentValid).to.eq(false);
    expect(view.rows[0].canIncrease).to.eq(false);
  });

  it('the editor stage is NEVER advertised — the compact block is the whole editor', () => {
    const adjustable = buildEnergyMixView({...bounds(3, 500, 502), steelUsed: 1});
    expect(adjustable.editorEligible).to.eq(false);
    expect(adjustable.quickAdjustUnit).to.eq('steel');
  });

  it('rate is 1:1 by rule — never steelValue, and overpay is unreachable', () => {
    const view = buildEnergyMixView({...bounds(3, 500, 502), steelUsed: 3});
    expect(view.rows[0].rate).to.eq(1);
    expect(view.overpay).to.eq(0);
    expect(view.status.paid).to.eq(3);
  });
});
