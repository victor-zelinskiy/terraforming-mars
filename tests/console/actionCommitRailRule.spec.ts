import {expect} from 'chai';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {actionPreview} from '../../src/server/models/actionPreview';
import {ICard, IActionCard} from '../../src/server/cards/ICard';
import {UnitedNationsMarsInitiative} from '../../src/server/cards/corporation/UnitedNationsMarsInitiative';
import {CaretakerContract} from '../../src/server/cards/base/CaretakerContract';
import {EquatorialMagnetizer} from '../../src/server/cards/base/EquatorialMagnetizer';
import {NitriteReducingBacteria} from '../../src/server/cards/base/NitriteReducingBacteria';
import {TitanAirScrapping} from '../../src/server/cards/colonies/TitanAirScrapping';
import {AquiferPumping} from '../../src/server/cards/base/AquiferPumping';
import {WaterImportFromEuropa} from '../../src/server/cards/base/WaterImportFromEuropa';
import {EarthArmyContract} from '../../src/server/cards/turmoilRedux/EarthArmyContract';
import {SpaceshipRecycling} from '../../src/server/cards/turmoilRedux/SpaceshipRecycling';
import {FormulaZero} from '../../src/server/cards/turmoilRedux/FormulaZero';
import {EvaMechs} from '../../src/server/cards/turmoilRedux/EvaMechs';
import {MechSports} from '../../src/server/cards/turmoilRedux/MechSports';
import {ResearchStartups} from '../../src/server/cards/turmoilRedux/ResearchStartups';
import {SecurityFleet} from '../../src/server/cards/base/SecurityFleet';
import {ElectroCatapult} from '../../src/server/cards/base/ElectroCatapult';
import {SpaceMirrors} from '../../src/server/cards/base/SpaceMirrors';
import {Ants} from '../../src/server/cards/base/Ants';
import {Decomposers} from '../../src/server/cards/base/Decomposers';
import {Tardigrades} from '../../src/server/cards/base/Tardigrades';
import {AerialMappers} from '../../src/server/cards/venusNext/AerialMappers';
import {AquaticResearchStation} from '../../src/server/cards/turmoilRedux/AquaticResearchStation';
import {MartianCensus} from '../../src/server/cards/turmoilRedux/MartianCensus';
import {Supercomputer} from '../../src/server/cards/turmoilRedux/Supercomputer';
import {Dirigibles} from '../../src/server/cards/venusNext/Dirigibles';
import {UtopiaInvest} from '../../src/server/cards/turmoil/UtopiaInvest';
import {fakeCard} from '../TestingUtils';
import {FloatingTradeHub} from '../../src/server/cards/prelude2/FloatingTradeHub';
import {StormCraftIncorporated} from '../../src/server/cards/colonies/StormCraftIncorporated';
import {ReprocessingPlant} from '../../src/server/cards/turmoilRedux/ReprocessingPlant';
import {HartlanHeating} from '../../src/server/cards/turmoilRedux/HartlanHeating';
import {LocalHeatTrapping} from '../../src/server/cards/base/LocalHeatTrapping';
import {wildDialPlan, withDialCommitEffects} from '../../src/client/console/wildChoice/wildChoiceComposer';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {CardName} from '../../src/common/cards/CardName';
import {Resource} from '../../src/common/Resource';
import {Phase} from '../../src/common/Phase';
import {ActionPreviewBranch} from '../../src/common/models/ActionPreviewModel';
import {RATING_RAIL_KEY} from '../../src/client/console/resourceTransfer/resourceTransferModel';
import {
  actionKnownRailMoves, actionRailTrSpecs, capsuleTimeline, commitKindForBranch, commitRailPlan, commitWaveSpecs, playRailTrSpecs, playSpendReward,
  playTargetSpendSpecs, spendLinkSpecs,
} from '../../src/client/console/consoleActionCommit';

/**
 * PL-001 FOR ACTIONS — «A DIRECT TR OF A BRANCH IS A REWARD OF THE RAIL», swept
 * over the SERVER's own previews of the cards the rule exists for (server
 * runner: the client half is pure). ✓ — the TR flies from its printed icon and
 * ticks on the touchdown (UNMI, Caretaker Contract, Equatorial Magnetizer, the
 * TR branches of Nitrite-Reducing Bacteria and Titan Air-scrapping, Earth Army
 * Contract); ✗ — the TR belongs to a tile or a scale that is still ahead and
 * arrives with it (Aquifer Pumping, Water Import From Europa — their previews
 * print no TR chip at all — and every placement / scale shape the rule names).
 */
type Subject = ICard & IActionCard;

function table(): {p: TestPlayer, cards: Record<string, Subject>} {
  const [game, p] = testGame(2, {coloniesExtension: true, turmoilReduxExpansion: true});
  game.phase = Phase.ACTION;
  p.megaCredits = 30;
  p.heat = 10;
  p.titanium = 5;
  p.production.add(Resource.ENERGY, 2);
  p.hasIncreasedTerraformRatingThisGeneration = true;
  const nitrite = new NitriteReducingBacteria();
  nitrite.resourceCount = 3;
  const titan = new TitanAirScrapping();
  titan.resourceCount = 2;
  const eac = new EarthArmyContract();
  eac.resourceCount = 1;
  p.plants = 4;
  p.steel = 5;
  const cards: Record<string, Subject> = {
    unmi: new UnitedNationsMarsInitiative(), caretaker: new CaretakerContract(), equatorial: new EquatorialMagnetizer(),
    nitrite, titan, aquifer: new AquiferPumping(), europa: new WaterImportFromEuropa(), eac,
    electro: new ElectroCatapult(), mirrors: new SpaceMirrors(),
  };
  Object.values(cards).forEach((card) => p.playedCards.push(card));
  return {p, cards};
}

const branchesOf = (p: TestPlayer, card: Subject): ReadonlyArray<ActionPreviewBranch> => actionPreview(p, card).branches;
const TR = [{channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}];

describe('the action commit\'s rail rule — a DIRECT TR of a branch flies to the rail', () => {
  describe('the sweep over the server\'s own previews', () => {
    const cases: ReadonlyArray<{card: string, branch: number, rail: boolean}> = [
      {card: 'unmi', branch: 0, rail: true},
      {card: 'caretaker', branch: 0, rail: true},
      {card: 'equatorial', branch: 0, rail: true},
      {card: 'nitrite', branch: 0, rail: true},
      {card: 'nitrite', branch: 1, rail: false},
      {card: 'titan', branch: 0, rail: true},
      {card: 'titan', branch: 1, rail: false},
      {card: 'eac', branch: 0, rail: true},
      {card: 'aquifer', branch: 0, rail: false},
      {card: 'europa', branch: 0, rail: false},
    ];
    for (const c of cases) {
      it(`${c.card} · branch ${c.branch}: ${c.rail ? '✓ the TR rides the rail' : '✗ nothing for the rail'}`, () => {
        const {p, cards} = table();
        const branch = branchesOf(p, cards[c.card])[c.branch];
        expect(branch.available, 'the fixture makes the branch available').is.true;
        expect(actionRailTrSpecs(branch)).deep.eq(c.rail ? TR : []);
        if (c.rail) {
          expect(commitKindForBranch(branch), 'the impulse lands on the printed TR (a timeline lands on its first beat)')
            .eq(c.card === 'eac' ? 'resources' : 'rating');
        }
      });
    }
  });

  describe('a TR something AHEAD owns never rides the rail', () => {
    const tr = {direction: 'gain' as const, icon: 'tr', amount: 1};
    const base = {index: 0, title: '', available: true, renderKeys: [], effects: [], steps: []} as unknown as ActionPreviewBranch;
    it('a placement step (the tile pays it)', () => {
      expect(actionRailTrSpecs({...base, effects: [tr], steps: [{kind: 'boardPlacement', placementType: 'ocean'}]} as ActionPreviewBranch)).deep.eq([]);
    });
    for (const scale of ['temperature', 'oxygen', 'venus', 'oceans']) {
      it(`a ${scale} gain (the scale's step pays it)`, () => {
        expect(actionRailTrSpecs({...base, effects: [{direction: 'gain', icon: scale, amount: 1}, tr]})).deep.eq([]);
      });
    }
    it('a draw or a reveal (the workspace hosts that result)', () => {
      expect(actionRailTrSpecs({...base, effects: [{direction: 'gain', icon: 'cards', amount: 1}, tr]})).deep.eq([]);
      expect(actionRailTrSpecs({...base, effects: [tr], reveal: {} as never})).deep.eq([]);
    });
    it('a TR chip with a note is not a direct TR (the historical landing stays)', () => {
      const noted = {...base, effects: [{...tr, note: 'per city'}]};
      expect(actionRailTrSpecs(noted)).deep.eq([]);
      expect(commitKindForBranch(noted)).eq('global');
    });
  });

  describe('the printed row as a timeline (TR28)', () => {
    it('Earth Army Contract at ≥ 1 is a timeline; at 0 it is not; Nitrite\'s and Titan\'s spends are not', () => {
      const {p, cards} = table();
      expect(capsuleTimeline(branchesOf(p, cards.eac)[0])).deep.eq({
        gain: {direction: 'gain', icon: 'fighter', amount: 1, current: 1, resulting: 2, note: 'on this card'},
        spend: {direction: 'cost', icon: 'fighter', amount: 2, current: 2, resulting: 0, note: 'on this card'},
      });
      cards.eac.resourceCount = 0;
      expect(capsuleTimeline(branchesOf(p, cards.eac)[0]), 'at 0 the action is the +1 alone').is.undefined;
      expect(capsuleTimeline(branchesOf(p, cards.nitrite)[0]), 'a spend with no gain before it').is.undefined;
      expect(capsuleTimeline(branchesOf(p, cards.titan)[0])).is.undefined;
      expect(capsuleTimeline(branchesOf(p, cards.titan)[1]), 'a gain with no spend after it').is.undefined;
    });

    it('the rail plan: three links in the printed order — the landing, the two leaving, the TR — and the surface held', () => {
      const {p, cards} = table();
      const branch = branchesOf(p, cards.eac)[0];
      const greens = [{channel: 'stock' as const, resource: 'megacredits', amount: 2}];
      const plan = commitRailPlan(cards.eac.name, branch, {}, greens);
      expect(plan?.reward.cause).deep.eq([
        {channel: 'card-resource', resource: 'fighter', amount: 1, targetCard: cards.eac.name},
        {channel: 'card-resource', resource: 'fighter', amount: 2, targetCard: cards.eac.name, direction: 'loss'},
        {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1},
      ]);
      expect(plan?.links).deep.eq([[0], [1], [2]]);
      expect(plan?.holdsSurface).is.true;
      expect(plan?.reward.reactions).deep.eq(greens);
      expect(commitWaveSpecs(cards.eac.name, branch, {}), 'the landing is the rail\'s first link — never a second chip').deep.eq([]);
    });

    it('UNMI (the rail-spend law, PL-099): the price leaves the rail FIRST, the TR is the last link — the surface held while the card absorbs the price', () => {
      const {p, cards} = table();
      const plan = commitRailPlan(cards.unmi.name, branchesOf(p, cards.unmi)[0], {}, []);
      expect(plan?.reward.cause).deep.eq([{channel: 'stock', resource: 'megacredits', amount: 3, direction: 'loss'}, ...TR]);
      expect(plan?.links).deep.eq([[0], [1]]);
      expect(plan?.spendLinks).deep.eq([0]);
      expect(plan?.holdsSurface).is.true;
      expect(plan?.reward.known, 'the price is the chain\'s own promise, never a «known» move beside it').deep.eq({});
      expect(plan?.capsules).deep.eq([]);
    });

    it('a PRODUCTION price before the TR (Equatorial Magnetizer): the badge\'s token leaves FIRST, the TR is the last link — the surface held while the card absorbs it (R33, 2026-10-23)', () => {
      const {p, cards} = table();
      const plan = commitRailPlan(cards.equatorial.name, branchesOf(p, cards.equatorial)[0], {}, []);
      expect(plan?.reward.cause).deep.eq([{channel: 'production', resource: 'energy', amount: 1, direction: 'loss'}, ...TR]);
      expect(plan?.links).deep.eq([[0], [1]]);
      expect(plan?.spendLinks).deep.eq([0]);
      expect(plan?.holdsSurface).is.true;
      expect(plan?.reward.known, 'the price is the chain\'s own promise, never a «known» move beside it').deep.eq({});
    });

    it('a price before a TILE (Aquifer Pumping, Water Import): the price alone is the rail half — one link, the surface held until the card has absorbed it; nothing else', () => {
      const {p, cards} = table();
      // With steel in hand Aquifer Pumping's price becomes a PAYMENT step (steel may pay it) — the Europa shape
      // below; without it the price is a plain cost chip, the shape asserted here.
      p.steel = 0;
      const aquifer = commitRailPlan(cards.aquifer.name, branchesOf(p, cards.aquifer)[0], {}, []);
      expect(aquifer?.reward.cause).deep.eq([{channel: 'stock', resource: 'megacredits', amount: 8, direction: 'loss'}]);
      expect(aquifer?.links).deep.eq([[0]]);
      expect(aquifer?.holdsSurface).is.true;
      expect(aquifer?.reward.known).deep.eq({});
      // Water Import prints NO cost chip — its price is the payment STEP; before the step is answered there is
      // nothing to fly, after it the captured payment's rows are the price (steel and titanium count here).
      const europa = branchesOf(p, cards.europa)[0];
      expect(commitRailPlan(cards.europa.name, europa, {}, []), 'no answer yet — no link').is.undefined;
      const paid = commitRailPlan(cards.europa.name, europa, {0: {type: 'payment', payment: {megacredits: 9, titanium: 1}}}, []);
      expect(paid?.reward.cause).deep.eq([
        {channel: 'stock', resource: 'megacredits', amount: 9, direction: 'loss'},
        {channel: 'stock', resource: 'titanium', amount: 1, direction: 'loss'},
      ]);
      expect(paid?.links).deep.eq([[0], [1]]);
      expect(paid?.reward.known).deep.eq({});
    });

    it('no rail half for a branch without a direct TR, a timeline, a price, a spend or a gain on the card itself', () => {
      const free = {index: 0, title: '', available: true, renderKeys: [], steps: [], effects: [{direction: 'gain', icon: 'cards', amount: 1}]} as unknown as ActionPreviewBranch;
      expect(commitRailPlan(CardName.INVENTORS_GUILD, free, {}, [])).is.undefined;
    });

    /**
     * PL-063: «+N на эту карту» with nothing spent before it lands in the HERO's capsule (the card standing in the
     * composer), never in the board's satellite over a folding workspace: one link, the surface held to its
     * touchdown, the capsule held until then, no second chip in the wave. Earth Army Contract at 0 is exactly that
     * (its timeline needs a fighter to spend).
     */
    it('a gain on THIS card: one link into the hero\'s capsule, the surface held (Titan — after its titanium leaves, PL-099 · EAC at 0)', () => {
      const {p, cards} = table();
      const titan = branchesOf(p, cards.titan)[1];
      const plan = commitRailPlan(cards.titan.name, titan, {}, []);
      // The titanium price is the chain's FIRST link now (PL-099); the floaters follow it into the capsule.
      expect(plan?.reward.cause).deep.eq([
        {channel: 'stock', resource: 'titanium', amount: 1, direction: 'loss'},
        {channel: 'card-resource', resource: 'floater', amount: 2, targetCard: cards.titan.name},
      ]);
      expect(plan?.links).deep.eq([[0], [1]]);
      expect(plan?.holdsSurface, 'the workspace stands to the touchdown').is.true;
      expect(plan?.capsules).deep.eq([cards.titan.name]);
      expect(plan?.reward.known, 'the titanium price is the chain\'s own promise now').deep.eq({});
      expect(commitWaveSpecs(cards.titan.name, titan, {}, plan), 'never a second floater chip in the wave').deep.eq([]);

      cards.eac.resourceCount = 0;
      const eac = commitRailPlan(cards.eac.name, branchesOf(p, cards.eac)[0], {}, []);
      expect(eac?.reward.cause[0]).deep.eq({channel: 'card-resource', resource: 'fighter', amount: 1, targetCard: cards.eac.name});
      expect(eac?.holdsSurface).is.true;
      expect(commitRailPlan(cards.titan.name, titan, {}, [], {departsElsewhere: true}), 'another scene owns that flow').is.undefined;
    });

    /**
     * PL-162 (the polish remediation iteration № 1): a gain onto the card the TARGET STEP chose — a composer-row
     * miniature — is the same last link as a gain onto the hero. Until then it rode the shell's wave, whose ladder
     * knows no composer row, and flew from the hero's printed floater INTO the ДОП. РЕСУРСЫ satellite under the
     * composer's opaque glass («летит в никуда», the owner's TV 2026-10-10). The link lands on the miniature, the
     * surface stands to the touchdown, the miniature's capsule is held, the wave carries no second chip.
     */
    it('TR44 — a gain through an OPTIONAL choice\'s pick («may add 1 data to ANY card» → the Census): the animal onto the hero and the data onto the miniature are ONE last link; declined, the data is not flown at all', () => {
      const {p} = table();
      const station = new AquaticResearchStation();
      station.resourceCount = 1;
      const census = new MartianCensus();
      census.resourceCount = 2;
      p.playedCards.push(station, new Supercomputer(), census);
      const branch = branchesOf(p, station)[0];
      expect(branch, 'the station\'s one branch').is.not.undefined;
      const stepIndex = branch.steps.findIndex((s) => s.kind === 'input' && s.input.type === 'or');
      expect(stepIndex, 'the optional data pick is an `or` step').is.greaterThan(-1);
      const picked = {[stepIndex]: {type: 'or', index: 0, response: {type: 'card', cards: [CardName.MARTIAN_CENSUS]}}};
      const plan = commitRailPlan(station.name, branch, picked, []);
      expect(plan?.reward.cause, 'the pick is read THROUGH the choice\'s wrapper').deep.eq([
        {channel: 'card-resource', resource: 'animal', amount: 1, targetCard: CardName.AQUATIC_RESEARCH_STATION},
        {channel: 'card-resource', resource: 'data', amount: 1, targetCard: CardName.MARTIAN_CENSUS},
      ]);
      expect(plan?.links).deep.eq([[0, 1]]);
      expect(plan?.holdsSurface, 'the workspace stands to the touchdown on the miniature').is.true;
      expect(plan?.capsules, 'both capsules held').deep.eq([CardName.AQUATIC_RESEARCH_STATION, CardName.MARTIAN_CENSUS]);
      expect(commitWaveSpecs(station.name, branch, picked, plan), 'no second chip in the wave').deep.eq([]);
      const declined = {[stepIndex]: {type: 'or', index: 1, response: {type: 'option'}}};
      const planDeclined = commitRailPlan(station.name, branch, declined, []);
      expect(planDeclined?.reward.cause, 'declined: the animal alone — a refused gain is not flown').deep.eq([
        {channel: 'card-resource', resource: 'animal', amount: 1, targetCard: CardName.AQUATIC_RESEARCH_STATION},
      ]);
      expect(commitWaveSpecs(station.name, branch, declined, planDeclined), 'nor does the wave carry it').deep.eq([]);
    });

    it('a gain on ANOTHER card the composer\'s own step chose (Aerial Mappers → Dirigibles): one link onto the miniature, the surface held, its capsule held', () => {
      const {p} = table();
      const mappers = new AerialMappers();
      mappers.resourceCount = 1;
      const dirigibles = new Dirigibles();
      dirigibles.resourceCount = 2;
      p.playedCards.push(mappers, dirigibles);
      const branch = branchesOf(p, mappers).find((b) => /ANY card/i.test(typeof b.title === 'string' ? b.title : b.title.message));
      expect(branch, 'the «add 1 floater to ANY card» variant').is.not.undefined;
      const stepIndex = branch!.steps.findIndex((s) => s.kind === 'input');
      expect(stepIndex, 'the target step').is.greaterThan(-1);
      const picked = {[stepIndex]: {type: 'card', cards: [CardName.DIRIGIBLES]}};
      const plan = commitRailPlan(mappers.name, branch, picked, []);
      expect(plan?.reward.cause).deep.eq([{channel: 'card-resource', resource: 'floater', amount: 1, targetCard: CardName.DIRIGIBLES}]);
      expect(plan?.links).deep.eq([[0]]);
      expect(plan?.holdsSurface, 'the workspace stands to the touchdown on the miniature').is.true;
      expect(plan?.capsules, 'the miniature\'s capsule is held while the token flies').deep.eq([CardName.DIRIGIBLES]);
      expect(commitWaveSpecs(mappers.name, branch, picked, plan), 'never a second floater chip in the wave').deep.eq([]);
      // The hero as the target reads exactly as before.
      const self = commitRailPlan(mappers.name, branch, {[stepIndex]: {type: 'card', cards: [CardName.AERIAL_MAPPERS]}}, []);
      expect(self?.reward.cause).deep.eq([{channel: 'card-resource', resource: 'floater', amount: 1, targetCard: CardName.AERIAL_MAPPERS}]);
      expect(self?.capsules).deep.eq([CardName.AERIAL_MAPPERS]);
    });
  });

  describe('the branch\'s known moves — what the diff check allows beside the reward', () => {
    it('UNMI: −3 M€ (the cost); Caretaker: −8 heat; Equatorial: −1 energy production', () => {
      const {p, cards} = table();
      expect(actionKnownRailMoves(branchesOf(p, cards.unmi)[0], {}, {})).deep.eq({'stock:megacredits': -3});
      expect(actionKnownRailMoves(branchesOf(p, cards.caretaker)[0], {}, {})).deep.eq({'stock:heat': -8});
      expect(actionKnownRailMoves(branchesOf(p, cards.equatorial)[0], {}, {})).deep.eq({'production:energy': -1});
    });

    it('a captured payment replaces the M€ cost it settles (Helion paying with heat)', () => {
      const {p, cards} = table();
      const branch = branchesOf(p, cards.unmi)[0];
      expect(actionKnownRailMoves(branch, {0: {type: 'payment', payment: {megacredits: 1, heat: 2}}}, {}))
        .deep.eq({'stock:megacredits': -1, 'stock:heat': -2});
    });

    it('a card resource is not a rail row', () => {
      const {p, cards} = table();
      expect(actionKnownRailMoves(branchesOf(p, cards.eac)[0], {}, {})).deep.eq({});
    });
  });

  /*
   * PL-064 IN GENERAL — «A SPEND IS A DEPARTURE FROM ITS REAL SOURCE» (TR29): the losses a branch takes off a CARD
   * before its result fly FROM that card, and the result is born where the spend landed. Swept over the server's own
   * previews: TR29 A / B (the source a card-level step chose) ✓, Nitrite's and Titan Air-scrapping's TR branches
   * (the hero's own capsule) ✓, Ants with a source of the viewer's own ✓; Ants taking from another seat ✗ (an
   * attack's business), Earth Army Contract ✗ (a timeline already owns its spend), Formula Zero / Security Fleet ✗
   * (a stock price, no card spent).
   */
  describe('the SPEND — a departure from its real source (PL-064, TR29)', () => {
    function spendTable() {
      const [game, p, rival] = testGame(2, {coloniesExtension: true, turmoilReduxExpansion: true});
      game.phase = Phase.ACTION;
      p.megaCredits = 30;
      p.titanium = 5;
      const recycling = new SpaceshipRecycling();
      recycling.resourceCount = 2;
      const formula = new FormulaZero();
      formula.resourceCount = 1;
      const eva = new EvaMechs();
      const sports = new MechSports();
      const nitrite = new NitriteReducingBacteria();
      nitrite.resourceCount = 3;
      const titan = new TitanAirScrapping();
      titan.resourceCount = 2;
      const eac = new EarthArmyContract();
      eac.resourceCount = 1;
      const ants = new Ants();
      const decomposers = new Decomposers();
      decomposers.resourceCount = 2;
      const fleet = new SecurityFleet();
      p.playedCards.push(recycling, formula, eva, sports, nitrite, titan, eac, ants, decomposers, fleet);
      const tardigrades = new Tardigrades();
      tardigrades.resourceCount = 1;
      rival.playedCards.push(tardigrades);
      const own = (name: CardName) => p.playedCards.has(name);
      return {p, recycling, formula, eva, sports, nitrite, titan, eac, ants, decomposers, tardigrades, fleet, own};
    }
    const fighterSource = (card: CardName) => ({0: {type: 'card', cards: [card]}});
    const loss = (resource: string, amount: number, targetCard: CardName) =>
      ({channel: 'card-resource', resource, amount, targetCard, direction: 'loss'});

    it('TR29 A — the fighter leaves the card the SOURCE STEP chose; the titanium is the chain\'s last link, never a wave chip', () => {
      const t = spendTable();
      const preview = actionPreview(t.p, t.recycling);
      const [a] = preview.branches;
      const ctx = {preSteps: preview.preSteps, preResponses: fighterSource(t.formula.name), ownCard: t.own};
      expect(spendLinkSpecs(t.recycling.name, a, {}, ctx)).deep.eq([loss('fighter', 1, t.formula.name)]);
      const plan = commitRailPlan(t.recycling.name, a, {}, [], ctx);
      expect(plan?.reward.cause).deep.eq([loss('fighter', 1, t.formula.name), {channel: 'stock', resource: 'titanium', amount: 2}]);
      expect(plan?.links, 'the spend, then the result — link 2 starts on link 1\'s touchdown').deep.eq([[0], [1]]);
      expect(plan?.spendLinks).deep.eq([0]);
      expect(plan?.holdsSurface, 'the source stands on the surface').is.true;
      expect(plan?.capsules).deep.eq([t.formula.name]);
      expect(plan?.reward.vp, 'Formula Zero\'s point leaves WITH its fighter').deep.eq([-1, 0]);
      expect(plan?.reward.known, 'the titanium is the chain\'s promise, never a «known» move beside it').deep.eq({});
      expect(commitWaveSpecs(t.recycling.name, a, {}, plan), 'no second titanium chip in the wave').deep.eq([]);
      expect(commitKindForBranch(a)).eq('resources');
    });

    it('TR29 A from THIS card — the hero\'s own capsule is the source', () => {
      const t = spendTable();
      const preview = actionPreview(t.p, t.recycling);
      const ctx = {preSteps: preview.preSteps, preResponses: fighterSource(t.recycling.name), ownCard: t.own};
      const plan = commitRailPlan(t.recycling.name, preview.branches[0], {}, [], ctx);
      expect(plan?.reward.cause[0]).deep.eq(loss('fighter', 1, t.recycling.name));
      expect(plan?.capsules).deep.eq([t.recycling.name]);
      expect(plan?.reward.vp, 'no VP on either card').is.undefined;
    });

    it('TR29 B — the spend, then the mech onto the card the TARGET step chose (its VP with it)', () => {
      const t = spendTable();
      const preview = actionPreview(t.p, t.recycling);
      const b = preview.branches[1];
      expect(b.available).is.true;
      const ctx = {preSteps: preview.preSteps, preResponses: fighterSource(t.formula.name), ownCard: t.own};
      const plan = commitRailPlan(t.recycling.name, b, {0: {type: 'card', cards: [t.sports.name]}}, [], ctx);
      expect(plan?.reward.cause).deep.eq([
        loss('fighter', 1, t.formula.name),
        {channel: 'card-resource', resource: 'mech', amount: 1, targetCard: t.sports.name},
      ]);
      expect(plan?.links).deep.eq([[0], [1]]);
      expect(plan?.capsules, 'the source and the target both stand in the composer\'s rows').deep.eq([t.formula.name, t.sports.name]);
      expect(plan?.reward.vp, 'Formula Zero −1 at the departure, Mech Sports +1 at the touchdown').deep.eq([-1, 1]);
      expect(commitWaveSpecs(t.recycling.name, b, {0: {type: 'card', cards: [t.sports.name]}}, plan)).deep.eq([]);
    });

    it('Nitrite-Reducing Bacteria\'s TR branch — «−3 here», then the TR born under its ring', () => {
      const t = spendTable();
      const branch = branchesOf(t.p, t.nitrite)[0];
      const plan = commitRailPlan(t.nitrite.name, branch, {}, [], {ownCard: t.own});
      expect(plan?.reward.cause).deep.eq([loss('microbe', 3, t.nitrite.name), ...TR]);
      expect(plan?.links).deep.eq([[0], [1]]);
      expect(plan?.capsules).deep.eq([t.nitrite.name]);
      expect(commitKindForBranch(branch), 'the impulse still lands on the printed TR').eq('rating');
    });

    it('Titan Air-scrapping\'s TR branch — «−2 here», then the TR', () => {
      const t = spendTable();
      const plan = commitRailPlan(t.titan.name, branchesOf(t.p, t.titan)[0], {}, [], {ownCard: t.own});
      expect(plan?.reward.cause).deep.eq([loss('floater', 2, t.titan.name), ...TR]);
      expect(plan?.spendLinks).deep.eq([0]);
    });

    it('Ants — a source of the viewer\'s OWN is a departure; another seat\'s card is not (an attack)', () => {
      const t = spendTable();
      const branch = branchesOf(t.p, t.ants)[0];
      expect(spendLinkSpecs(t.ants.name, branch, {0: {type: 'card', cards: [t.decomposers.name]}}, {ownCard: t.own}))
        .deep.eq([loss('microbe', 1, t.decomposers.name)]);
      expect(spendLinkSpecs(t.ants.name, branch, {0: {type: 'card', cards: [t.tardigrades.name]}}, {ownCard: t.own})).deep.eq([]);
    });

    it('✗ — a timeline owns its spend (Earth Army Contract); a stock price spends no CARD — it leaves the RAIL (Formula Zero\'s 1 M€, Security Fleet\'s titanium — PL-099)', () => {
      const t = spendTable();
      expect(spendLinkSpecs(t.eac.name, branchesOf(t.p, t.eac)[0], {}, {ownCard: t.own})).deep.eq([]);
      expect(spendLinkSpecs(t.formula.name, branchesOf(t.p, t.formula)[0], {}, {ownCard: t.own}))
        .deep.eq([{channel: 'stock', resource: 'megacredits', amount: 1, direction: 'loss'}]);
      expect(spendLinkSpecs(t.fleet.name, branchesOf(t.p, t.fleet)[0], {}, {ownCard: t.own}))
        .deep.eq([{channel: 'stock', resource: 'titanium', amount: 1, direction: 'loss'}]);
      // …and the fighter is the chain's LAST link, born after the titanium has been absorbed — into the hero's capsule.
      const fleet = commitRailPlan(t.fleet.name, branchesOf(t.p, t.fleet)[0], {}, [], {ownCard: t.own});
      expect(fleet?.links).deep.eq([[0], [1]]);
      expect(fleet?.reward.cause[1]).deep.eq({channel: 'card-resource', resource: 'fighter', amount: 1, targetCard: t.fleet.name});
      expect(fleet?.holdsSurface).is.true;
    });

    it('a spend whose departure another scene owns is no link (TR15\'s vote: the data leave WITH the cube)', () => {
      const t = spendTable();
      const branch = branchesOf(t.p, t.nitrite)[0];
      expect(spendLinkSpecs(t.nitrite.name, branch, {}, {ownCard: t.own, departsElsewhere: true})).deep.eq([]);
      const plan = commitRailPlan(t.nitrite.name, branch, {}, [], {ownCard: t.own, departsElsewhere: true});
      expect(plan?.reward.cause, 'the TR still rides the rail — only the spend is somebody else\'s').deep.eq([...TR]);
      expect(plan?.spendLinks).is.undefined;
      expect(plan?.capsules, 'no capsule held: the scene that owns the departure holds it').deep.eq([]);
    });

    it('PL-201 — a DRAW\'s spend off its own card (TR46 «all the data → the deck»): ONE link, the loss alone — the deck answers the result', () => {
      const [game, p] = testGame(2, {coloniesExtension: true, turmoilReduxExpansion: true});
      game.phase = Phase.ACTION;
      const startups = new ResearchStartups();
      startups.resourceCount = 5;
      p.playedCards.push(startups);
      const branch = branchesOf(p, startups)[0];
      expect(commitKindForBranch(branch, {}), 'the commit is a draw').eq('draw');
      const own = (name: CardName) => p.playedCards.has(name);
      const plan = commitRailPlan(startups.name, branch, {}, [], {ownCard: own, resultElsewhere: true});
      expect(plan?.reward.cause).deep.eq([{channel: 'card-resource', resource: 'data', amount: 5, targetCard: CardName.RESEARCH_STARTUPS, direction: 'loss'}]);
      expect(plan?.links).deep.eq([[0]]);
      expect(plan?.spendLinks).deep.eq([0]);
      expect(plan?.capsules, 'the hero\'s capsule held until the token leaves').deep.eq([CardName.RESEARCH_STARTUPS]);
    });

    it('a spend with no answered source yet holds nothing (the pick is still open)', () => {
      const t = spendTable();
      const preview = actionPreview(t.p, t.recycling);
      expect(spendLinkSpecs(t.recycling.name, preview.branches[0], {}, {preSteps: preview.preSteps, preResponses: {}, ownCard: t.own})).deep.eq([]);
    });
  });

  /**
   * THE PRICE ON THE RAIL IS A DEPARTURE TOO (the owner's decision 2026-10-08, PL-099): a stock cost of the
   * branch is a link of its own — born on its row, absorbed at the printed cost icon, the row ticking on the
   * departure — and the result is the chain's last link. Swept over the server's own previews.
   */
  describe('the PRICE on the rail — a departure from its row (PL-099)', () => {
    const loss = (resource: string, amount: number) => ({channel: 'stock', resource, amount, direction: 'loss'});

    it('a price in RATING (a play\'s «−1 TR», Pristar\'s and Terralabs\' shape) leaves the rating cell — the play\'s shipment carries it, nothing else rides the rail', () => {
      const [game, p] = testGame(2, {coloniesExtension: true, turmoilReduxExpansion: true});
      game.phase = Phase.ACTION;
      p.megaCredits = 30;
      // No project card in the pool pays in rating any more (TR70 Backroom Deal's «−1» is its VP badge), so the
      // shape is pinned on a card that declares it.
      const deal = fakeCard({cost: 2, behavior: {tr: -1}});
      p.cardsInHand.push(deal);
      const [branch] = cardPlayPreview(p, deal).branches;
      expect(branch.effects.map((e) => [e.direction, e.icon, e.amount])).deep.eq([['cost', 'tr', 1]]);
      expect(spendLinkSpecs(deal.name, branch)).deep.eq([loss(RATING_RAIL_KEY, 1)]);
      const reward = playSpendReward(deal.name, branch, {}, {}, undefined)!;
      expect(reward.cause).deep.eq([loss(RATING_RAIL_KEY, 1)]);
      expect(reward.known, 'the rating is the chain\'s own promise, never a «known» move beside it').deep.eq({});
      expect(playRailTrSpecs(branch, branch.effects), 'a LOSS is never the reward beat\'s TR').deep.eq([]);
    });

    it('Electro Catapult: the plant (branch 0) or the steel (branch 1) leaves first; the 7 M€ are the last link; the wave flies nothing', () => {
      const {p, cards} = table();
      const [plant, steel] = branchesOf(p, cards.electro);
      expect(spendLinkSpecs(cards.electro.name, plant)).deep.eq([loss('plants', 1)]);
      expect(spendLinkSpecs(cards.electro.name, steel)).deep.eq([loss('steel', 1)]);
      const plan = commitRailPlan(cards.electro.name, plant, {}, [])!;
      expect(plan.reward.cause).deep.eq([loss('plants', 1), {channel: 'stock', resource: 'megacredits', amount: 7}]);
      expect(plan.links).deep.eq([[0], [1]]);
      expect(plan.spendLinks).deep.eq([0]);
      expect(plan.holdsSurface, 'the card absorbs the price — the surface stands to it').is.true;
      expect(plan.reward.known, 'both rows are the chain\'s own promise').deep.eq({});
      expect(commitWaveSpecs(cards.electro.name, plant, {}, plan), 'the 7 M€ ride the chain — never a second chip').deep.eq([]);
      expect(commitKindForBranch(plant)).eq('resources');
    });

    it('Space Mirrors: the 7 M€ leave first, the energy PRODUCTION is the last link', () => {
      const {p, cards} = table();
      const branch = branchesOf(p, cards.mirrors)[0];
      const plan = commitRailPlan(cards.mirrors.name, branch, {}, [])!;
      expect(plan.reward.cause).deep.eq([loss('megacredits', 7), {channel: 'production', resource: 'energy', amount: 1}]);
      expect(plan.links).deep.eq([[0], [1]]);
      expect(plan.reward.known).deep.eq({});
    });

    it('Caretaker Contract: the 8 heat leave first, the TR after (two links, the surface held)', () => {
      const {p, cards} = table();
      const plan = commitRailPlan(cards.caretaker.name, branchesOf(p, cards.caretaker)[0], {}, [])!;
      expect(plan.reward.cause).deep.eq([loss('heat', 8), ...TR]);
      expect(plan.links).deep.eq([[0], [1]]);
      expect(plan.holdsSurface).is.true;
    });

    it('a price a PAYMENT step settled leaves from the rows the player actually paid from — each its own token, the M€ chip never twice', () => {
      const {p, cards} = table();
      const branch = branchesOf(p, cards.unmi)[0];
      const paid = {0: {type: 'payment', payment: {megacredits: 1, heat: 2}}};
      expect(spendLinkSpecs(cards.unmi.name, branch, paid)).deep.eq([loss('megacredits', 1), loss('heat', 2)]);
      const plan = commitRailPlan(cards.unmi.name, branch, paid, [])!;
      expect(plan.links).deep.eq([[0], [1], [2]]);
      expect(plan.reward.known, 'the payment\'s rows are the chain\'s promise too').deep.eq({});
    });

    it('a PRODUCTION cost leaves its row\'s badge as a token too (Equatorial Magnetizer — R33, 2026-10-23)', () => {
      const {p, cards} = table();
      expect(spendLinkSpecs(cards.equatorial.name, branchesOf(p, cards.equatorial)[0])).deep.eq([{channel: 'production', resource: 'energy', amount: 1, direction: 'loss'}]);
    });

    it('UTOPIA INVEST (R33): each variant\'s production price leaves FIRST, then its +4 rides the last link — every variant its own resource', () => {
      const {p} = table();
      const utopia = new UtopiaInvest();
      p.playedCards.push(utopia);
      p.production.override({megacredits: 1, steel: 1, titanium: 1, plants: 1, energy: 1, heat: 1});
      const branches = branchesOf(p, utopia);
      expect(branches).length(6);
      branches.forEach((branch, i) => {
        const r = Object.keys(utopia.actionBehavior?.or?.behaviors[i].stock ?? {})[0];
        const plan = commitRailPlan(utopia.name, branch, {}, [])!;
        expect(plan.reward.cause, r).deep.eq([
          {channel: 'production', resource: r, amount: 1, direction: 'loss'},
          {channel: 'stock', resource: r, amount: 4},
        ]);
        expect(plan.links, r).deep.eq([[0], [1]]);
        expect(plan.spendLinks, r).deep.eq([0]);
        expect(plan.holdsSurface, r).is.true;
        expect(plan.reward.known, r).deep.eq({});
      });
    });
  });
});

describe('a DRAW that also pays a stock (ONE FRAMEWORK — Open IP Trade)', () => {
  const branch = {
    index: -1, title: 'sale', available: true, renderKeys: [], steps: [],
    effects: [{direction: 'gain', icon: 'megacredits', amount: 6}, {direction: 'gain', icon: 'cards', amount: 2}],
  } as unknown as ActionPreviewBranch;
  it('the stock rides the half\'s LAST link beside the deck\'s cards; with no flag a draw keeps no result link', () => {
    const plan = commitRailPlan({key: 'RESOLUTION_X'}, branch, {}, [], {resultElsewhere: true, stockBesideDraw: true});
    expect(plan?.reward.cause).deep.eq([{channel: 'stock', resource: 'megacredits', amount: 6}]);
    expect(plan?.links).deep.eq([[0]]);
    expect(plan?.reward.known, 'the chain carries the M€ row — never a known move beside it').not.to.have.property('stock:megacredits');
    expect(commitRailPlan({key: 'RESOLUTION_X'}, branch, {}, [], {resultElsewhere: true}), 'a plain draw: nothing on the rail').is.undefined;
  });
});

describe('the action commit · a DIAL-BOUND branch (P49 Floating Trade Hub · FA)', () => {
  it('the price leaves the hero\'s capsule FIRST (X floaters), the result (X of the chosen lane) is born AFTER it', () => {
    const [/* game */, player] = testGame(2, {preludeExtension: true});
    const hub = new FloatingTradeHub();
    hub.resourceCount = 4;
    player.playedCards.push(hub);
    const branch = actionPreview(player, hub).branches[1];
    const plan = wildDialPlan(branch, 1)!;
    const captured = {[plan.resourceStep]: {type: 'resource', resource: 'plants'}};
    const read = withDialCommitEffects(branch, plan, captured, 3, 4, () => 2);
    const rail = commitRailPlan(CardName.FLOATING_TRADE_HUB, read, captured, [])!;
    expect(rail.reward.cause[0]).deep.include({channel: 'card-resource', resource: 'floater', amount: 3, targetCard: CardName.FLOATING_TRADE_HUB, direction: 'loss'});
    expect(rail.spendLinks).deep.eq([0]);
    expect(rail.reward.cause.slice(1).some((spec) => spec.resource === 'plants' && spec.amount === 3 && spec.direction !== 'loss')).is.true;
    // Unanswered: nothing invented.
    expect(withDialCommitEffects(branch, plan, {}, 3, 4, () => 0)).eq(branch);
  });
});

/*
 * STAGE 8, SLICE 3 — the first door it opened (the branch's E2E 48655727463, TR58 Reprocessing Plant (C) Stormcraft):
 * «stock:heat: expected −5, applied −1; card-resource:floater@Stormcraft Incorporated: expected +3, applied +1». The
 * heat price was split over Stormcraft's floaters BEFORE the commit (1 heat + 2 floaters at 2 heat each), and the
 * check's known moves still read the branch's bare «−5 heat»: the reward was refused and its tokens ticked untold.
 * The answer of the split is the play's own move — the heat it took off the row and the floaters it took off the card
 * the prompt names. The server's own preview, through the real client derivation.
 */
describe('the heat price split over a card\'s floaters is the play\'s own move (TR58 under Stormcraft)', () => {
  it('Reprocessing Plant\'s heat variant, paid 1 heat + 2 floaters: −1 heat, −2 floaters off Stormcraft — never «−5 heat»', () => {
    const [game, p] = testGame(2, {coloniesExtension: true, turmoilReduxExpansion: true});
    game.phase = Phase.ACTION;
    const stormcraft = new StormCraftIncorporated();
    p.playedCards.push(stormcraft);
    stormcraft.play(p);
    stormcraft.resourceCount = 3;
    p.heat = 1;
    const plant = new ReprocessingPlant();
    p.playedCards.push(plant);
    const branch = actionPreview(p, plant).branches.find((b) => b.steps.some((st) => st.kind === 'spendHeat'));
    expect(branch, 'the heat variant asks the split first').to.not.eq(undefined);
    const split = branch!.steps.findIndex((st) => st.kind === 'spendHeat');
    const answer = {type: 'and', responses: [{type: 'amount', amount: 1}, {type: 'amount', amount: 2}]};
    const known = actionKnownRailMoves(branch!, {[split]: answer}, {});
    expect(known['stock:heat'], 'the heat the split took off the row').eq(-1);
    expect(known[`card-resource:floater@${CardName.STORMCRAFT_INCORPORATED}`], 'the floaters it spent off the card the prompt names').eq(-2);
    // …and the price LEAVES as it was paid: one heat off the row, two floaters off Stormcraft. The chip's printed five left
    // a row that held one, and its counter stood below nothing (the gate on records, E2E 49035845978: «hold −5, took −1»).
    const links = spendLinkSpecs(CardName.REPROCESSING_PLANT, branch!, {[split]: answer});
    expect(links).deep.eq([
      {channel: 'stock', resource: 'heat', amount: 1, direction: 'loss'},
      {channel: 'card-resource', resource: 'floater', amount: 2, targetCard: CardName.STORMCRAFT_INCORPORATED, direction: 'loss'},
    ]);
    const rail = commitRailPlan(CardName.REPROCESSING_PLANT, branch!, {[split]: answer}, []);
    expect(rail?.reward.known?.[`card-resource:floater@${CardName.STORMCRAFT_INCORPORATED}`], 'a link is the chain\'s own promise, never a known move beside it').eq(undefined);
    expect(rail?.reward.known?.['stock:heat']).eq(undefined);
  });

  /*
   * A PRICE PRINTED ON THE CARD ITSELF is split BEFORE the branch (`preview.preSteps`), and the readings looked among the branch's steps alone: the impatient
   * hands of 2026-12-28 paid Hartlan Heating's 12 heat with 10 and a floater, and the row that lost ten was told «−12».
   */
  it('Hartlan Heating\'s 12 heat, paid 10 and a floater — and a card PLAYED for heat the same way', () => {
    const [game, p] = testGame(2, {coloniesExtension: true, turmoilReduxExpansion: true});
    game.phase = Phase.ACTION;
    const stormcraft = new StormCraftIncorporated();
    p.playedCards.push(stormcraft);
    stormcraft.resourceCount = 3;
    const paid = (heat: number, floaters: number) => ({type: 'and', responses: [{type: 'amount', amount: heat}, {type: 'amount', amount: floaters}]});
    const floaterRow = `card-resource:floater@${CardName.STORMCRAFT_INCORPORATED}`;
    const links = (heat: number, floaters: number) => [
      {channel: 'stock', resource: 'heat', amount: heat, direction: 'loss'},
      {channel: 'card-resource', resource: 'floater', amount: floaters, targetCard: CardName.STORMCRAFT_INCORPORATED, direction: 'loss'},
    ];

    p.heat = 10;
    const hartlan = new HartlanHeating();
    p.playedCards.push(hartlan);
    const action = actionPreview(p, hartlan);
    expect(action.preSteps?.map((step) => step.kind), 'the split stands before the branch').deep.eq(['spendHeat']);
    const cardLevel = {preSteps: action.preSteps, preResponses: {0: paid(10, 1)}};
    expect(actionKnownRailMoves(action.branches[0], {}, cardLevel)).deep.eq({'stock:heat': -10, [floaterRow]: -1});
    expect(spendLinkSpecs(hartlan.name, action.branches[0], {}, cardLevel)).deep.eq(links(10, 1));

    p.heat = 3;
    const play = cardPlayPreview(p, new LocalHeatTrapping());
    expect(play.preSteps?.map((step) => step.kind)).deep.eq(['spendHeat']);
    const played = {preSteps: play.preSteps, preResponses: {0: paid(3, 1)}};
    expect(playSpendReward(CardName.LOCAL_HEAT_TRAPPING, play.branches[0], {}, played, undefined)?.cause, 'the row loses three, never the printed five')
      .deep.eq(links(3, 1).slice(0, 1));
    expect(playTargetSpendSpecs(CardName.LOCAL_HEAT_TRAPPING, play.branches[0], {}, played), 'and the floater leaves Stormcraft').deep.eq(links(3, 1).slice(1));
  });
});
