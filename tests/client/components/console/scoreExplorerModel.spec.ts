import {expect} from 'chai';
import {buildLiveScoreModel, LiveScoreOptions} from '@/client/console/liveScoreModel';
import {
  buildAwardCollection,
  buildBotGroupFacts,
  buildCardGroupTable,
  buildCardsHub,
  buildCityFacts,
  buildGreeneryFacts,
  buildHydroFacts,
  buildMilestoneCollection,
  buildPenaltyFacts,
  buildScoreOverview,
  buildTrProvenance,
  isPseudoCardRow,
  maArtSlug,
  scoreGridNavigate,
  scoreStagePath,
  ScoreCardLookup,
  ScoreFormula,
  formulaFor,
  formulaOperandsText,
  formulaTagIcon,
  formulaGlyph,
  formulaCountedCities,
  formulaText,
  formulaRowText,
  shortfallText,
  previewCardFit,
  PREVIEW_CARD_FIT_FLOOR,
} from '@/client/console/scoreExplorerModel';
import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';
import {Tag} from '@/common/cards/Tag';
import {SpaceName} from '@/common/boards/SpaceName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {simpleColonyModel} from '@/common/models/ColonyModel';
import {TileType} from '@/common/TileType';
import {CardName} from '@/common/cards/CardName';

/*
 * THE SCORE EXPLORER arranges the ONE scoring policy (segment table +
 * category table + the server's provenance) into explorable levels. These
 * specs pin its honesty contracts:
 *   • the ONE bar semantic — sharePct is value/positiveTotal, Σ ≡ 100;
 *   • TR provenance Σ rows ≡ the displayed terraform rating;
 *   • the card families' tables carry the server's own formulas + operands;
 *   • sorting: current VP desc, zeros below, penalties deepest-first;
 *   • the bot's families are the ceremony's own fold — no bot-only category.
 */

function breakdown(partial: Partial<VictoryPointsBreakdown>): VictoryPointsBreakdown {
  const base: VictoryPointsBreakdown = {
    terraformRating: 20,
    terraformRatingBreakdown: {base: 20, temperature: 0, oxygen: 0, oceans: 0, venus: 0, cards: 0},
    milestones: 0,
    awards: 0,
    greenery: 0,
    city: 0,
    escapeVelocity: 0,
    moonHabitats: 0,
    moonMines: 0,
    moonRoads: 0,
    planetaryTracks: 0,
    deltaProject: 0,
    victoryPoints: 0,
    total: 20,
    detailsCards: [],
    detailsMilestones: [],
    detailsAwards: [],
    detailsPlanetaryTracks: [],
    negativeVP: 0,
  };
  const merged = {...base, ...partial};
  // Self-consistency the real builder guarantees: the TR segments must sum to
  // the displayed rating, and the cards segments read detailsCards.
  if (partial.terraformRatingBreakdown === undefined) {
    const trb = merged.terraformRatingBreakdown;
    merged.terraformRatingBreakdown = {...trb, base: merged.terraformRating - (trb.temperature + trb.oxygen + trb.oceans + trb.venus + trb.cards + (trb.hazards ?? 0) + (trb.greeneries ?? 0))};
  }
  if (merged.victoryPoints !== 0 && merged.detailsCards.length === 0) {
    merged.detailsCards = [{cardName: 'TestFixed', victoryPoint: merged.victoryPoints, kind: 'fixed'}];
  }
  if (partial.total === undefined) {
    merged.total = merged.terraformRating + merged.milestones + merged.awards + merged.greenery +
      merged.city + merged.victoryPoints + merged.moonHabitats + merged.moonMines + merged.moonRoads +
      merged.planetaryTracks + merged.escapeVelocity + merged.deltaProject +
      (merged.automa !== undefined ?
        merged.automa.mcToVp + merged.automa.neuralInstance + merged.automa.cardVp + merged.automa.corpVp : 0);
  }
  return merged;
}

const OPTS: LiveScoreOptions = {isBot: false, hasMoon: false, hasPathfinders: false, hasDelta: false};
const CTX = {isBot: false};
const LOOKUP: ScoreCardLookup = (name) => isPseudoCardRow(name) ? undefined : {exists: true};

describe('scoreExplorerModel — the victory-points exploration levels', () => {
  // ── level 1 ──────────────────────────────────────────────────────────────
  it('overview: ONE list in ceremony order, Σ sharePct of positive tiles ≡ 100', () => {
    const b = breakdown({terraformRating: 23, greenery: 1, city: 3, deltaProject: 5, victoryPoints: 7});
    const live = buildLiveScoreModel(b, {...OPTS, hasDelta: true});
    const model = buildScoreOverview(live, b, CTX);
    expect(model.total).to.eq(b.total).and.to.eq(39);
    expect(model.tiles.map((t) => t.key)).to.deep.eq(
      ['tr', 'milestones', 'awards', 'greenery', 'city', 'delta', 'cards']);
    const shares = model.tiles.filter((t) => t.value > 0).reduce((a, t) => a + t.sharePct, 0);
    expect(Math.round(shares * 1e6) / 1e6, 'the ONE bar semantic: share of the positive total').to.eq(100);
    // 23 of 39 is ~59% — NEVER a full bar (the max-category scale is retired).
    const tr = model.tiles.find((t) => t.key === 'tr')!;
    expect(tr.sharePct).to.be.closeTo(23 / 39 * 100, 1e-9);
  });

  it('overview: zero categories stay IN the list as a compact pose, penalties never draw share', () => {
    const b = breakdown({terraformRating: 24, greenery: 3, escapeVelocity: -3});
    const live = buildLiveScoreModel(b, OPTS);
    const model = buildScoreOverview(live, b, CTX);
    const zero = model.tiles.find((t) => t.key === 'milestones')!;
    expect(zero.zero).to.eq(true);
    expect(zero.sharePct).to.eq(0);
    const penalty = model.tiles[model.tiles.length - 1];
    expect(penalty.penalty).to.eq(true);
    expect(penalty.sharePct, 'a penalty subtracts — it never draws a positive stripe').to.eq(0);
  });

  it('SOURCE LEDGERS: the TR chain starts bare and cuts honestly; cards speak их families', () => {
    const b = breakdown({
      terraformRating: 27,
      terraformRatingBreakdown: {base: 21, temperature: 1, oxygen: 1, oceans: 1, venus: 0, cards: 3,
        cardEntries: [{sourceType: 'card', sourceName: 'Bribed Committee', amount: 3}]},
      victoryPoints: 7,
      detailsCards: [
        {cardName: 'A', victoryPoint: 4, kind: 'conditional'},
        {cardName: 'B', victoryPoint: 3, kind: 'fixed'},
      ],
    });
    const live = buildLiveScoreModel(b, OPTS);
    const model = buildScoreOverview(live, b, CTX);
    const tr = model.tiles.find((t) => t.key === 'tr')!;
    expect(tr.ledger.kind).to.eq('chain');
    if (tr.ledger.kind === 'chain') {
      expect(tr.ledger.pieces[0], 'the start term renders bare, first').to.deep.include({label: 'start', value: 21});
      // 4 non-start sources, a 3-piece budget → 2 shown + «ещё 2».
      expect(tr.ledger.pieces).to.have.length(3);
      expect(tr.ledger.pieces[1].value, 'largest sources first').to.eq(3);
      expect(tr.ledger.moreCount).to.eq(2);
    }
    const cards = model.tiles.find((t) => t.key === 'cards')!;
    expect(cards.ledger.kind, 'the cards card speaks its OWN composition').to.eq('chain');
    if (cards.ledger.kind === 'chain') {
      expect(cards.ledger.pieces.map((p) => [p.label, p.value])).to.deep.eq(
        [['Conditional cards', 4], ['Fixed VP cards', 3]]);
    }
  });

  it('SOURCE LEDGERS: a category that HOLDS points never says it has none — its one source is named where a breakdown would stand', () => {
    const all: LiveScoreOptions = {isBot: false, hasMoon: true, hasPathfinders: true, hasDelta: true, hasTitles: true};
    const one = {
      cards: breakdown({victoryPoints: 1, detailsCards: [{cardName: CardName.MOHOLE_AREA, victoryPoint: 1, kind: 'fixed'}]}),
      moon: breakdown({moonHabitats: 3}),
      tracks: breakdown({planetaryTracks: 2}),
      penalty: breakdown({escapeVelocity: -2}),
      delta: breakdown({deltaProject: 2}),
    };
    for (const [key, b] of Object.entries(one)) {
      const tile = buildScoreOverview(buildLiveScoreModel(b, all), b, CTX).tiles.find((t) => t.key === key)!;
      expect(tile.value, key).to.not.eq(0);
      expect(tile.ledger.kind, `${key}: «${tile.value}» and «no points yet»`).to.not.eq('empty');
    }
    const cards = buildScoreOverview(buildLiveScoreModel(one.cards, all), one.cards, CTX).tiles.find((t) => t.key === 'cards')!;
    expect(cards.ledger.kind === 'chain' ? cards.ledger.pieces.map((p) => [p.label, p.value]) : []).to.deep.eq([['Fixed VP cards', 1]]);
  });

  it('SOURCE LEDGERS: laurels are REAL medallions, zeros are the quiet empty', () => {
    const b = breakdown({
      milestones: 10, awards: 5,
      detailsMilestones: [
        {message: 'Claimed ${0} milestone', messageArgs: ['Mayor'], victoryPoint: 5},
        {message: 'Claimed ${0} milestone', messageArgs: ['Gardener'], victoryPoint: 5},
      ],
      detailsAwards: [{message: '${0} place for ${1} award (funded by ${2})', messageArgs: ['1st', 'Banker', 'admin'], victoryPoint: 5}],
    });
    const model = buildScoreOverview(buildLiveScoreModel(b, OPTS), b, CTX);
    const ms = model.tiles.find((t) => t.key === 'milestones')!;
    expect(ms.ledger.kind).to.eq('medallions');
    if (ms.ledger.kind === 'medallions') {
      expect(ms.ledger.entries.map((e) => e.slug)).to.deep.eq(['mayor', 'gardener']);
      expect(ms.ledger.moreCount).to.eq(0);
    }
    const aw = model.tiles.find((t) => t.key === 'awards')!;
    expect(aw.ledger.kind).to.eq('medallions');
    const zero = buildScoreOverview(buildLiveScoreModel(breakdown({}), OPTS), breakdown({}), CTX)
      .tiles.find((t) => t.key === 'milestones')!;
    expect(zero.ledger.kind, 'a zero category keeps ONE quiet sentence — never placeholder icons').to.eq('empty');
  });

  // ── level 2: TR ──────────────────────────────────────────────────────────
  it('TR provenance: Σ rows ≡ the displayed terraform rating, every source named', () => {
    const b = breakdown({
      terraformRating: 31,
      terraformRatingBreakdown: {
        base: 23, baseRating: 20, handicap: 3,
        temperature: 2, oxygen: 1, oceans: 1, venus: 0, cards: 3, hazards: 1,
        cardEntries: [
          {sourceType: 'card', sourceName: 'Bribed Committee', sourceCardId: 'Bribed Committee', amount: 2, generation: 4},
          {sourceType: 'legacyUnknown', sourceName: 'Other / untracked sources', amount: 1},
        ],
      },
    });
    const model = buildTrProvenance(b, false);
    expect(model.total, 'Σ rows ≡ TR').to.eq(31);
    const flavors = model.rows.map((r) => r.flavor);
    expect(flavors).to.deep.eq(['base', 'handicap', 'param', 'param', 'param', 'hazard', 'source', 'residual']);
    // The RUNNING chain: walkable row by row, ending at the rating.
    expect(model.rows[0].running).to.eq(20);
    expect(model.rows[1].running, '20 + 3 handicap').to.eq(23);
    expect(model.rows[model.rows.length - 1].running, 'the story ends at the displayed rating').to.eq(31);
    const src = model.rows.find((r) => r.flavor === 'source')!;
    expect(src.label).to.eq('Bribed Committee');
    expect(src.cardId).to.eq('Bribed Committee');
    expect(src.generation).to.eq(4);
    const residual = model.rows.find((r) => r.flavor === 'residual')!;
    expect(residual.label, 'the residual is an honest named row, never hidden').to.eq('Other / untracked sources');
  });

  it('TR provenance: an old model without entries keeps the honest aggregate (bot label)', () => {
    const b = breakdown({
      terraformRating: 30,
      terraformRatingBreakdown: {base: 20, temperature: 4, oxygen: 0, oceans: 0, venus: 0, cards: 6},
    });
    const bot = buildTrProvenance(b, true);
    expect(bot.total).to.eq(30);
    expect(bot.rows.find((r) => r.flavor === 'source')?.label).to.eq('Track actions');
  });

  it('TR provenance: the greenery tiles\' TR (Turmoil Redux) is its OWN row in the tiles\' green — beside the hazard cleanup, before the cards', () => {
    const b = breakdown({
      terraformRating: 31,
      terraformRatingBreakdown: {
        base: 20, baseRating: 20, handicap: 0,
        temperature: 2, oxygen: 4, oceans: 0, venus: 0, cards: 2, hazards: 0, greeneries: 3,
        cardEntries: [{sourceType: 'card', sourceName: 'Bribed Committee', sourceCardId: 'Bribed Committee', amount: 2, generation: 4}],
      },
    });
    const model = buildTrProvenance(b, false);
    expect(model.total, 'Σ rows ≡ TR').to.eq(31);
    expect(model.rows.map((r) => r.flavor)).to.deep.eq(['base', 'param', 'param', 'greenery', 'source']);
    const tiles = model.rows.find((r) => r.flavor === 'greenery')!;
    expect(tiles.label, 'named after the tiles, the glossary\'s word').to.eq('Greenery tiles');
    expect(tiles.value).to.eq(3);
    expect(tiles.cardId, 'no card chip — the tiles are nobody\'s card').to.eq(undefined);
    expect(model.rows[model.rows.length - 1].running).to.eq(31);
    // Absent without the parliament: a classic breakdown has no such row.
    const classic = buildTrProvenance(breakdown({terraformRating: 24, terraformRatingBreakdown: {base: 20, temperature: 0, oxygen: 4, oceans: 0, venus: 0, cards: 0}}), false);
    expect(classic.rows.some((r) => r.flavor === 'greenery')).to.eq(false);
  });

  // ── level 2: the cards hub ───────────────────────────────────────────────
  it('cards hub: family doors carry the family subtotals and row counts', () => {
    const b = breakdown({
      victoryPoints: 10,
      detailsCards: [
        {cardName: 'Fish', victoryPoint: 2, kind: 'resource'},
        {cardName: 'Ants', victoryPoint: 3, kind: 'resource'},
        {cardName: 'GanymedeColony', victoryPoint: 2, kind: 'conditional'},
        {cardName: 'AICentral', victoryPoint: 3, kind: 'fixed'},
      ],
    });
    const hub = buildCardsHub(buildLiveScoreModel(b, OPTS), b, false);
    expect(hub.subtotal).to.eq(10);
    expect(hub.tiles.map((t) => [t.key, t.value, t.count])).to.deep.eq([
      ['cards-resource', 5, 2],
      ['cards-conditional', 2, 1],
      ['cards-fixed', 3, 1],
    ]);
    expect(hub.tiles.every((t) => t.enterable)).to.eq(true);
  });

  it('cards hub (bot): the ceremony\'s own fold, counts honestly absent', () => {
    const b = breakdown({automa: {mcToVp: 12, mcPerVp: 5, neuralInstance: 4, cardVp: 6, corpVp: 1}});
    const hub = buildCardsHub(buildLiveScoreModel(b, {...OPTS, isBot: true}), b, true);
    expect(hub.tiles.map((t) => [t.key, t.value, t.count])).to.deep.eq([
      ['cards-resource', 12, undefined],
      ['cards-conditional', 4, undefined],
      ['cards-fixed', 7, undefined],
    ]);
  });

  // ── level 3: the group tables ────────────────────────────────────────────
  it('group table: VP desc, stored resources break ties, zeros below', () => {
    const b = breakdown({
      victoryPoints: 7,
      detailsCards: [
        {cardName: 'Empty Farm', victoryPoint: 0, kind: 'resource', mechanics: {shape: 'per', each: 1, per: 2, counted: 1, unit: 'resources', resourceType: 'Animal'}},
        {cardName: 'Fish', victoryPoint: 2, kind: 'resource', mechanics: {shape: 'per', each: 1, per: 1, counted: 2, unit: 'resources', resourceType: 'Animal'}},
        {cardName: 'Ants', victoryPoint: 3, kind: 'resource', mechanics: {shape: 'per', each: 1, per: 2, counted: 7, unit: 'resources', resourceType: 'Microbe'}},
        {cardName: 'Birds', victoryPoint: 2, kind: 'resource', mechanics: {shape: 'per', each: 1, per: 1, counted: 2, unit: 'resources', resourceType: 'Animal'}},
      ],
    });
    const table = buildCardGroupTable(b, 'cards-resource', {'Fish': 2, 'Birds': 3, 'Ants': 7, 'Empty Farm': 1}, LOOKUP);
    expect(table.rows.map((r) => r.cardName), 'Birds outranks Fish on stored resources').to.deep.eq(
      ['Ants', 'Birds', 'Fish', 'Empty Farm']);
    expect(table.subtotal).to.eq(7);
    const ants = table.rows[0];
    expect(ants.formula).to.deep.eq({kind: 'per', vp: 3, counted: 7, each: 1, per: 2, unit: 'resources', tag: undefined, adjacent: undefined, all: undefined, remainder: 1});
    const empty = table.rows[3];
    expect(empty.vp, 'a potential scorer at 0 is visible with its formula').to.eq(0);
    expect(empty.formula.kind).to.eq('per');
  });

  it('group table: formulas — fixed, tag-per, special, and the no-mechanics degrade', () => {
    const b = breakdown({
      victoryPoints: 9,
      detailsCards: [
        {cardName: 'AICentral', victoryPoint: 3, kind: 'fixed', mechanics: {shape: 'fixed'}},
        {cardName: 'GanymedeColony', victoryPoint: 4, kind: 'conditional', mechanics: {shape: 'per', each: 1, per: 2, counted: 9, unit: 'tags', tag: Tag.JOVIAN}},
        {cardName: 'Turmoil Points', victoryPoint: 2, kind: 'conditional'},
      ],
    });
    const table = buildCardGroupTable(b, 'cards-conditional', {}, LOOKUP);
    const ganymede = table.rows.find((r) => r.cardName === 'GanymedeColony')!;
    expect(ganymede.formula).to.include({kind: 'per', counted: 9, per: 2, vp: 4});
    if (ganymede.formula.kind === 'per') {
      expect(ganymede.formula.tag).to.eq(Tag.JOVIAN);
      expect(ganymede.formula.remainder).to.eq(1);
    }
    const turmoil = table.rows.find((r) => r.cardName === 'Turmoil Points')!;
    expect(turmoil.previewable, 'an engine fact is never a fake card').to.eq(false);
    expect(turmoil.formula.kind, 'no mechanics → no formula claim').to.eq('special');

    const fixed = buildCardGroupTable(b, 'cards-fixed', {}, LOOKUP);
    expect(fixed.rows[0].formula).to.deep.eq({kind: 'fixed', vp: 3});
  });

  it('bot group facts: the same honesty the endgame cards tab ships', () => {
    const b = breakdown({automa: {mcToVp: 12, mcPerVp: 5, neuralInstance: 4, cardVp: 6, corpVp: 1}});
    const mc = buildBotGroupFacts(b, 'cards-resource', 64);
    expect(mc.rows).to.have.length(1);
    expect(mc.rows[0].formula).to.deep.eq({kind: 'fact', vp: 12, label: '${0} M€ at 1 VP per ${1} M€', params: [64, 5]});
    const fixed = buildBotGroupFacts(b, 'cards-fixed', 64);
    expect(fixed.rows.map((r) => r.vp)).to.deep.eq([6, 1]);
    expect(fixed.subtotal).to.eq(7);
  });

  // ── level 2: the MA collections (real laurels, никогда placeholders) ─────
  it('milestone collection: ONLY the claimed laurels, threshold + score enrichment', () => {
    const b = breakdown({
      milestones: 5,
      detailsMilestones: [{message: 'Claimed ${0} milestone', messageArgs: ['Terraformer26'], victoryPoint: 5}],
    });
    const coll = buildMilestoneCollection(b, {
      isBot: false,
      viewedColor: 'green',
      milestones: [
        {name: 'Terraformer26', threshold: 26, description: 'Have a terraform rating of at least 26.',
          scores: [{playerColor: 'green', playerScore: 27}]},
        {name: 'Mayor', threshold: 3, scores: []}, // unclaimed — MUST NOT appear
      ],
    });
    expect(coll.entries, 'actual laurels only — no future slots').to.have.length(1);
    const e = coll.entries[0];
    expect(e.shortName, 'the numeric variant suffix is stripped for display').to.eq('Terraformer');
    expect(e.slug).to.eq(maArtSlug('Terraformer26'));
    expect(e.vp).to.eq(5);
    expect(e.threshold).to.eq(26);
    expect(e.myScore).to.eq(27);
    expect(e.description).to.contain('terraform rating');
    expect(e.fact.params).to.deep.eq([27, 26]);
    expect(buildMilestoneCollection(breakdown({}), CTX).entries).to.have.length(0);
  });

  it('award collection: places, funder, resolved standings, ties — inside the REAL award', () => {
    const b = breakdown({
      awards: 7,
      detailsAwards: [
        {message: '${0} place for ${1} award (funded by ${2})', messageArgs: ['1st', 'Banker', 'admin'], victoryPoint: 5},
        {message: '${0} place for ${1} award (funded by ${2})', messageArgs: ['2nd', 'Thermalist', 'MarsBot'], victoryPoint: 2},
      ],
    });
    const coll = buildAwardCollection(b, {
      isBot: false,
      viewedColor: 'green',
      resolveName: (c) => c === 'green' ? 'admin' : 'Бот',
      awards: [{name: 'Banker', funder: 'admin', scores: [
        {playerColor: 'green', playerScore: 8},
        {playerColor: 'red', playerScore: 8},
        {playerColor: 'blue', playerScore: 3},
      ]}],
    });
    expect(coll.entries).to.have.length(2);
    const banker = coll.entries[0];
    expect(banker.slug).to.eq('banker');
    expect(banker.ties, 'the shared first place is a stated tie').to.eq(1);
    expect(banker.fact.label, 'the place speaks a LOCALIZED sentence, never a raw 1st').to.eq('First place · level with ${0}');
    expect(banker.fact.params, 'WHO stands level, never how many').to.deep.eq(['Бот']);
    const standings = banker.standings ?? [];
    expect(standings.map((s) => [s.place, s.score, s.scoringPlace])).to.deep.eq(
      [[1, 8, true], [1, 8, true], [3, 3, false]]);
    expect(standings.find((s) => s.mine)?.name).to.eq('admin');
    // The second entry has no standings context — the fact still speaks.
    expect(coll.entries[1].fact.label).to.eq('Second place · funded by ${0}');
    expect(coll.entries[1].fact.params).to.deep.eq(['MarsBot']);
  });

  it('cities / greenery / hydro / penalties: honest fact rows, ACTUAL entities only', () => {
    const b = breakdown({
      city: 3, greenery: 4, deltaProject: 5, escapeVelocity: -2,
      detailsCities: [{spaceId: '09', points: 0}, {spaceId: '11', points: 3, cardName: 'Ganymede Colony'}],
      detailsCards: [{cardName: 'Vermin', victoryPoint: -2, kind: 'penalty'}],
    });
    const cities = buildCityFacts(b.detailsCities);
    expect(cities.rows.map((r) => r.value), 'contributors first').to.deep.eq([3, 0]);
    expect(cities.rows[0].label, 'the tile\'s own card names the city').to.eq('Ganymede Colony');
    expect(cities.rows[1].label, 'a plain city keeps the honest generic name').to.eq('City');
    expect(cities.rows[1].note?.label).to.eq('no adjacent greeneries');
    expect(buildCityFacts(undefined).emptyKey).to.eq('No cities on the board');
    // A city STACK (Skyscrapers): one row per tier on the same cell, each naming its tier — two honest contributions.
    const stack = buildCityFacts([
      {spaceId: '20', points: 3, cardName: 'Capital', tier: 1, tiers: 2},
      {spaceId: '20', points: 3, tier: 2, tiers: 2},
    ]);
    expect(stack.rows.map((r) => r.key)).to.deep.eq(['city:20:1', 'city:20:2']);
    expect(stack.rows[0]).to.deep.include({label: 'City · tier ${0} of ${1}', params: [1, 2], value: 3});
    expect(stack.rows[1]).to.deep.include({label: 'City · tier ${0} of ${1}', params: [2, 2], value: 3});
    expect(buildGreeneryFacts(b).rows[0].params).to.deep.eq([4]);
    const hydro = buildHydroFacts(b, {isBot: false, deltaPosition: 11});
    expect(hydro.rows[0], 'the position is a context row — no value cell').to.deep.include({label: 'Track position: ${0}'});
    expect(hydro.rows[0].value).to.eq(undefined);
    expect(hydro.rows[1], 'only the APPLIED zone — never the future slots').to.deep.include({value: 5});
    expect(hydro.rows[1].params).to.deep.eq([11]);
    const pen = buildPenaltyFacts(b);
    expect(pen.rows.map((r) => r.value), 'every loss named — Vermin AND the clock').to.deep.eq([-2, -2]);
    expect(pen.rows[1].label).to.eq('Escape Velocity');
  });

  // ── the formula's words — ONE formatter, two hosts ───────────────────────
  // Moved here out of ConsoleScoreExplorer.vue (TR20): the explorer reads it
  // byte for byte as it printed, and the play composer's VP projection speaks
  // the same formula (operands only — the number is printed beside it once).
  describe('the formula\'s words (the score explorer AND the play composer)', () => {
    const per = (over: Partial<Extract<ScoreFormula, {kind: 'per'}>>): ScoreFormula =>
      ({kind: 'per', vp: 2, counted: 7, each: 1, per: 3, unit: 'tags', tag: Tag.BUILDING, remainder: 1, ...over});

    it('the explorer\'s sentence per shape — a count of tags NAMES its tag (PL-096)', () => {
      expect(formulaText({kind: 'fixed', vp: 3})).to.eq('Printed VP: 3');
      expect(formulaText(per({}))).to.eq('7 / 3 = 2 VP · your Building tags');
      expect(formulaText(per({each: 1, per: 1, counted: 3, vp: 3, remainder: undefined, tag: Tag.MARS}))).to.eq('3 × 1 VP = 3 VP · your Mars tags');
      expect(formulaText(per({each: 2, per: 1, counted: 2, vp: 4, unit: 'cities', tag: undefined, remainder: undefined}))).to.eq('2 × 2 VP = 4 VP · cities in play');
      expect(formulaText(per({each: 2, per: 3, counted: 7, vp: 4}))).to.eq('7 × 2 / 3 = 4 VP · your Building tags');
      // A tag with no count noun of its own (the meta tags) — and a formula that names no tag — keep the generic noun.
      expect(formulaText(per({tag: Tag.WILD}))).to.eq('7 / 3 = 2 VP · matching tags');
      expect(formulaText(per({tag: undefined}))).to.eq('7 / 3 = 2 VP · matching tags');
      expect(formulaText(per({unit: 'resources', tag: undefined}))).to.eq('7 / 3 = 2 VP');
      expect(formulaText({kind: 'special', vp: 1, counted: 4})).to.eq('Special scoring · 4 stored');
      expect(formulaText({kind: 'special', vp: 1})).to.eq('Special scoring');
      expect(formulaText({kind: 'fact', vp: 12, label: 'x'})).to.eq('');
    });

    it('a TABLE ROW prints the operands and what is counted — its VP cell states the result (PL-098)', () => {
      expect(formulaRowText(per({each: 1, per: 1, counted: 4, vp: 4, remainder: undefined, tag: Tag.MARS}))).to.eq('4 × 1 VP · your Mars tags');
      expect(formulaRowText(per({}))).to.eq('7 / 3 · your Building tags');
      expect(formulaRowText(per({unit: 'resources', tag: undefined}))).to.eq('7 / 3');
      expect(formulaRowText(per({each: 2, per: 1, counted: 2, vp: 4, unit: 'cities', tag: undefined, remainder: undefined}))).to.eq('2 × 2 VP · cities in play');
      // Every other shape keeps its one sentence; the preview column keeps the full formula.
      expect(formulaRowText({kind: 'fixed', vp: 3})).to.eq(formulaText({kind: 'fixed', vp: 3}));
      expect(formulaRowText({kind: 'special', vp: 1, counted: 4})).to.eq('Special scoring · 4 stored');
      expect(formulaText(per({each: 1, per: 1, counted: 4, vp: 4, remainder: undefined, tag: Tag.MARS}))).to.eq('4 × 1 VP = 4 VP · your Mars tags');
    });

    it('the shortfall (the explorer and the composer) — only past a step, per > 1', () => {
      expect(shortfallText(per({}))).to.eq('2 more to the next VP');
      expect(shortfallText(per({counted: 6, vp: 2, remainder: 0}))).to.eq('');
      expect(shortfallText(per({per: 1, each: 1, remainder: undefined}))).to.eq('');
      expect(shortfallText({kind: 'fixed', vp: 1})).to.eq('');
    });

    it('the operands without the result — the number is said once, by the host', () => {
      expect(formulaOperandsText(per({}))).to.eq('7 / 3');
      expect(formulaOperandsText(per({each: 1, per: 1, counted: 3, vp: 3, remainder: undefined}))).to.eq('3 × 1 VP');
      expect(formulaOperandsText(per({each: 2, per: 1, counted: 2, vp: 4, remainder: undefined}))).to.eq('2 × 2 VP');
      expect(formulaOperandsText(per({each: 2, per: 3}))).to.eq('7 × 2 / 3');
      expect(formulaOperandsText({kind: 'fixed', vp: 1})).to.eq('');
    });

    it('the counted tag\'s icon, else none', () => {
      expect(formulaTagIcon(per({}))).to.match(/building\.png$/);
      expect(formulaTagIcon(per({unit: 'resources', tag: undefined}))).to.eq(undefined);
      expect(formulaTagIcon({kind: 'fixed', vp: 1})).to.eq(undefined);
    });

    // «2 VP per SPACE CITY you own» (Turmoil Redux TR22 Nova City): a count of a NAMED place speaks its
    // own noun, draws the counted object RX08's readings draw, and NAMES the cities behind the number.
    describe('a «per space city» formula (TR22 Nova City)', () => {
      const spaceCities = (over: Partial<Extract<ScoreFormula, {kind: 'per'}>> = {}): ScoreFormula => per({
        each: 2, per: 1, counted: 2, vp: 4, unit: 'cities', tag: undefined, remainder: undefined,
        where: 'offmars', countedSpaces: [SpaceName.GANYMEDE_COLONY, SpaceName.NOVA_CITY], ...over,
      });
      const colonies = [
        {...simpleColonyModel(ColonyName.CERES)},
        {...simpleColonyModel(ColonyName.LUNA), tiles: [{spaceId: SpaceName.NOVA_CITY, tileType: TileType.CITY, color: 'blue' as const, card: CardName.NOVA_CITY}]},
      ];
      const name = (key: string) => `«${key}»`;

      it('the noun is «space cities», never the «cities in play» of an every-city rule', () => {
        expect(formulaText(spaceCities())).to.eq('2 × 2 VP = 4 VP · space cities');
        expect(formulaText(spaceCities({where: undefined, countedSpaces: undefined}))).to.eq('2 × 2 VP = 4 VP · cities in play');
        expect(formulaOperandsText(spaceCities()), 'the composer\'s operands carry no noun').to.eq('2 × 2 VP');
      });

      it('the glyph is the COUNTED OBJECT — the space city — and a tag formula keeps its medallion', () => {
        expect(formulaGlyph(spaceCities())).to.deep.eq({kind: 'counted', glyph: {kind: 'tile', tile: 'spaceCity'}});
        expect(formulaTagIcon(spaceCities()), 'no tag is counted').to.eq(undefined);
        expect(formulaGlyph(per({}))).to.deep.include({kind: 'tag'});
        expect(formulaGlyph(per({unit: 'cities', tag: undefined})), 'an every-city rule has no glyph of its own').to.eq(undefined);
        expect(formulaGlyph({kind: 'fixed', vp: 1})).to.eq(undefined);
      });

      it('the counted cities are NAMED by the board layer — a city on a colony tile names its tile', () => {
        expect(formulaCountedCities(spaceCities(), colonies, name)).to.deep.eq(['«Ganymede Colony»', '«Nova City» («Luna»)']);
        // The hosted cell without its link (an older model): the cell's own name alone.
        expect(formulaCountedCities(spaceCities(), [], name)).to.deep.eq(['«Ganymede Colony»', '«Nova City»']);
        // No cells — no list (every other formula).
        expect(formulaCountedCities(per({}), colonies, name)).to.deep.eq([]);
        expect(formulaCountedCities({kind: 'fixed', vp: 1}, colonies, name)).to.deep.eq([]);
      });

      it('formulaFor carries the place and the cells off the server\'s mechanics — and adds neither key to any other row', () => {
        expect(formulaFor({
          cardName: 'Nova City', victoryPoint: 4, kind: 'conditional',
          mechanics: {shape: 'per', each: 2, per: 1, counted: 2, unit: 'cities', where: 'offmars', countedSpaces: [SpaceName.GANYMEDE_COLONY, SpaceName.NOVA_CITY]},
        })).to.deep.eq({
          kind: 'per', vp: 4, counted: 2, each: 2, per: 1, unit: 'cities', tag: undefined, adjacent: undefined, all: undefined, remainder: undefined,
          where: 'offmars', countedSpaces: [SpaceName.GANYMEDE_COLONY, SpaceName.NOVA_CITY],
        });
      });
    });

    it('formulaFor reads a PROJECTION exactly as a breakdown row (TR20: 7 Building tags → 2 VP, 1 past the step)', () => {
      expect(formulaFor({
        cardName: 'Martian Roads', victoryPoint: 2, kind: 'conditional',
        mechanics: {shape: 'per', each: 1, per: 3, counted: 7, unit: 'tags', tag: Tag.BUILDING},
      })).to.deep.eq({kind: 'per', vp: 2, counted: 7, each: 1, per: 3, unit: 'tags', tag: Tag.BUILDING, adjacent: undefined, all: undefined, remainder: 1});
    });
  });

  // ── the crumb + the grid ─────────────────────────────────────────────────
  it('the stage path grows a tail per level and never renames its head', () => {
    expect(scoreStagePath('vp', undefined, undefined)).to.deep.eq(['Victory Points']);
    expect(scoreStagePath('vpCategory', 'tr', undefined)).to.deep.eq(['Victory Points', 'Terraform rating']);
    expect(scoreStagePath('vpCards', 'cards', 'cards-resource')).to.deep.eq(['Victory Points', 'Cards', 'Resource cards']);
  });

  it('the overview grid clamps at every edge (the console d-pad grammar)', () => {
    expect(scoreGridNavigate(7, 0, 'left', 3)).to.eq(0);
    expect(scoreGridNavigate(7, 0, 'right', 3)).to.eq(1);
    expect(scoreGridNavigate(7, 2, 'down', 3)).to.eq(5);
    expect(scoreGridNavigate(7, 5, 'down', 3), 'no partial-row wrap').to.eq(5);
    expect(scoreGridNavigate(7, 6, 'right', 3)).to.eq(6);
    expect(scoreGridNavigate(7, 1, 'up', 3)).to.eq(1);
    expect(scoreGridNavigate(7, 4, 'up', 3)).to.eq(1);
  });
});

describe('previewCardFit — the preview card yields to the words under it (PL-095)', () => {
  it('a column that already holds card + gap + words keeps the nominal size', () => {
    // fhd, measured: 643 px of column, a 543 px card, 12 px of gap, 88 px of words.
    expect(previewCardFit({columnH: 643, metaH: 88, gapPx: 12, cardH: 543, currentFit: 1})).eq(1);
  });

  it('the 4K column that cut the formula: the card shrinks until the words fit, rounded DOWN', () => {
    // tv4k, measured: 1335 px of column, a 1214 px card, 24 px of gap, 149 px of words → 1162 / 1214.
    const fit = previewCardFit({columnH: 1335, metaH: 149, gapPx: 24, cardH: 1214, currentFit: 1});
    expect(fit).eq(0.957);
    expect(1214 * fit + 24 + 149, 'card + gap + words now fit the column').to.be.at.most(1335);
  });

  it('reads the NATURAL card from the current fit: a re-measure at the fitted size is stable, a larger room grows it back', () => {
    const first = previewCardFit({columnH: 1335, metaH: 149, gapPx: 24, cardH: 1214, currentFit: 1});
    expect(previewCardFit({columnH: 1335, metaH: 149, gapPx: 24, cardH: 1214 * first, currentFit: first})).eq(first);
    expect(previewCardFit({columnH: 2000, metaH: 149, gapPx: 24, cardH: 1214 * first, currentFit: first})).eq(1);
  });

  it('a starved column keeps a recognizable card (the floor); a column with no layout yet changes nothing', () => {
    expect(previewCardFit({columnH: 300, metaH: 250, gapPx: 12, cardH: 543, currentFit: 1})).eq(PREVIEW_CARD_FIT_FLOOR);
    expect(previewCardFit({columnH: 0, metaH: 88, gapPx: 12, cardH: 543, currentFit: 1})).eq(1);
    expect(previewCardFit({columnH: 643, metaH: 88, gapPx: 12, cardH: 0, currentFit: 1})).eq(1);
  });
});
