import {expect} from 'chai';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {testAutomaGame} from '../automa/AutomaTestGame';
import {Resource} from '../../src/common/Resource';
import {Phase} from '../../src/common/Phase';
import {PartyName} from '../../src/common/turmoil/PartyName';
import {CardName} from '../../src/common/cards/CardName';
import {Tag} from '../../src/common/cards/Tag';
import {Priority} from '../../src/server/deferredActions/Priority';
import {MarsBotCorpId} from '../../src/common/automa/AutomaTypes';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {actionPreview} from '../../src/server/models/actionPreview';
import {effectForecastForAction, effectForecastForPlay, grantOfEffect, rewardReactionForecast, tilesOfBranch} from '../../src/server/models/effectForecast';
import {allForecastFacts, forecastIsEmpty} from '../../src/common/models/EffectForecastModel';
import {CarbonNanosystems} from '../../src/server/cards/promo/CarbonNanosystems';
import {OlympusConference} from '../../src/server/cards/base/OlympusConference';
import {PharmacyUnion} from '../../src/server/cards/promo/PharmacyUnion';
import {RoverConstruction} from '../../src/server/cards/base/RoverConstruction';
import {Pets} from '../../src/server/cards/base/Pets';
import {EarthCatapult} from '../../src/server/cards/base/EarthCatapult';
import {GeologicalSurvey} from '../../src/server/cards/ares/GeologicalSurvey';
import {ImmigrantCity} from '../../src/server/cards/base/ImmigrantCity';
import {Manutech} from '../../src/server/cards/venusNext/Manutech';
import {ArtificialPhotosynthesis} from '../../src/server/cards/base/ArtificialPhotosynthesis';
import {Bushes} from '../../src/server/cards/base/Bushes';
import {ViralEnhancers} from '../../src/server/cards/base/ViralEnhancers';
import {NitriteReducingBacteria} from '../../src/server/cards/base/NitriteReducingBacteria';
import {MartianRepository} from '../../src/server/cards/pathfinders/MartianRepository';
import {SaturnSystems} from '../../src/server/cards/corporation/SaturnSystems';
import {TharsisRepublic} from '../../src/server/cards/corporation/TharsisRepublic';
import {GanymedeColony} from '../../src/server/cards/base/GanymedeColony';
import {DomedCrater} from '../../src/server/cards/base/DomedCrater';
import {IoMiningIndustries} from '../../src/server/cards/base/IoMiningIndustries';
import {MediaGroup} from '../../src/server/cards/base/MediaGroup';
import {MeatIndustry} from '../../src/server/cards/promo/MeatIndustry';
import {MartianCensus} from '../../src/server/cards/turmoilRedux/MartianCensus';
import {MartianFiber} from '../../src/server/cards/turmoilRedux/MartianFiber';
import {Aphrodite} from '../../src/server/cards/venusNext/Aphrodite';
import {NitrogenRichAsteroid} from '../../src/server/cards/base/NitrogenRichAsteroid';
import {HomeostasisBureau} from '../../src/server/cards/promo/HomeostasisBureau';
import {SpinInducingAsteroid} from '../../src/server/cards/venusNext/SpinInducingAsteroid';
import {Livestock} from '../../src/server/cards/base/Livestock';
import {AquiferPumping} from '../../src/server/cards/base/AquiferPumping';
import {ArcticAlgae} from '../../src/server/cards/base/ArcticAlgae';
import {Asteroid} from '../../src/server/cards/base/Asteroid';
import {OptimalAerobraking} from '../../src/server/cards/base/OptimalAerobraking';
import {Decomposers} from '../../src/server/cards/base/Decomposers';
import {TopsoilContract} from '../../src/server/cards/promo/TopsoilContract';
import {Splice} from '../../src/server/cards/promo/Splice';
import {Research} from '../../src/server/cards/base/Research';
import {ImportedHydrogen} from '../../src/server/cards/base/ImportedHydrogen';
import {NeptunianPowerConsultants} from '../../src/server/cards/promo/NeptunianPowerConsultants';
import {LakeMarineris} from '../../src/server/cards/base/LakeMarineris';
import {maxOutOceans, runAllActions, setOxygenLevel, setTemperature, setVenusScaleLevel} from '../TestingUtils';
import {IGame} from '../../src/server/IGame';
import {Payment} from '../../src/common/inputs/Payment';
import {EcologicalExperiment} from '../../src/server/cards/turmoilRedux/EcologicalExperiment';
import {GiantSolarShade} from '../../src/server/cards/venusNext/GiantSolarShade';
import {PreservationProgram} from '../../src/server/cards/prelude2/PreservationProgram';
import {SponsoredAcademies} from '../../src/server/cards/venusNext/SponsoredAcademies';
import {UNMI_VETO_ID} from '../../src/server/parliament/resolutions/reds/UnmiVeto';
import {seatEnacted} from '../parliament/parliamentArrange';
import {PlasmaFans} from '../../src/server/cards/turmoilRedux/PlasmaFans';
import {globalGain} from '../../src/server/cards/actionPreviews';
import {MAX_TEMPERATURE, OXYGEN_LEVEL_FOR_TEMPERATURE_BONUS, TEMPERATURE_BONUS_FOR_HEAT_1, VENUS_LEVEL_FOR_CARD_BONUS, VENUS_LEVEL_FOR_TR_BONUS} from '../../src/common/constants';
import {MAX_OCEAN_TILES} from '../../src/common/constants';
import {ICard} from '../../src/server/cards/ICard';
import {IPlayer} from '../../src/server/IPlayer';
import {asBranchFact, chipPool, ownTilesOf, sharedTilesOf, stripTouchedPools} from '../../src/server/models/effectForecast';
import {EffectForecastTile} from '../../src/server/cards/EffectForecastContext';
import {SuitableInfrastructure} from '../../src/server/cards/prelude2/SuitableInfrastructure';
import {IndustrialMicrobes} from '../../src/server/cards/base/IndustrialMicrobes';
import * as forecastPreviews from '../../src/server/cards/effectForecastPreviews';
import {TileType} from '../../src/common/TileType';
import {anyPlayerTagReason, tagReason} from '../../src/server/cards/effectForecastPreviews';
import {ActionEffect} from '../../src/common/models/ActionPreviewModel';
import {EffectForecastFact} from '../../src/common/models/EffectForecastModel';

/**
 * THE EFFECT FORECAST ENGINE — a MIRROR of the live fan-out, never a
 * simulation. Each spec pins one law of `effectForecast.ts`:
 *  · read-only (the game serializes identically before and after);
 *  · the same walk `Player.onCardPlayed` makes, including the played card
 *    itself («including this») and every other seat's reactors, addressed to
 *    their recipient;
 *  · the certainty ladder (exact / asks / conditional / deferred / unknown /
 *    skipped / no) decided by the SAME predicates the live hooks read;
 *  · the second-order and tile passes, the discounts and the payment values;
 *  · the «current → resulting» arrow stripped off a pool the card touches.
 */
function playForecast(player: IPlayer, card: ICard) {
  return effectForecastForPlay(player, card, cardPlayPreview(player, card));
}

function tileOfType(tileType: TileType, placementType = 'ocean'): EffectForecastTile {
  return {
    tileType, count: 1, placementType, offMars: false,
    countsAsCity: tileType === TileType.CITY, countsAsOcean: tileType === TileType.OCEAN, countsAsGreenery: false,
  };
}

describe('effectForecast (engine)', () => {
  it('is read-only: a full table of triggers, forecast, and the game is byte-identical', () => {
    const [game, player, opponent] = testGame(2);
    player.playedCards.push(new CarbonNanosystems(), new OlympusConference(), new RoverConstruction(), new EarthCatapult(), new Manutech(), new MeatIndustry(), new Pets());
    opponent.playedCards.push(new PharmacyUnion(), new SaturnSystems(), new ArcticAlgae());
    player.cardsInHand.push(new ImmigrantCity(), new GeologicalSurvey(), new IoMiningIndustries(), new Livestock());
    player.megaCredits = 60;
    player.production.override({energy: 2});
    const before = JSON.stringify(game.serialize());
    const eventsBefore = game.events.events.length;
    const deferredBefore = game.deferredActions.length;
    for (const card of player.cardsInHand) {
      playForecast(player, card);
    }
    expect(JSON.stringify(game.serialize())).to.eq(before);
    expect(game.events.events.length, 'no event recorded').to.eq(eventsBefore);
    expect(game.deferredActions.length, 'nothing deferred').to.eq(deferredBefore);
    expect(player.getWaitingFor(), 'no prompt raised').to.be.undefined;
  });

  it('answers an empty table honestly: no facts, no discount, coverage complete', () => {
    const [/* game */, player] = testGame(2);
    const survey = new GeologicalSurvey();
    player.cardsInHand.push(survey);
    const forecast = playForecast(player, survey);
    expect(forecast.facts).to.deep.eq([]);
    expect(forecast.coverage).to.eq('complete');
    expect(forecast.discounts).to.deep.eq({base: 8, final: 8, items: [], other: 0});
    expect(forecast.paymentValues).to.deep.eq([]);
    expect(forecastIsEmpty(forecast)).to.be.true;
  });

  it('mirrors the own-table walk: Carbon Nanosystems gains a graphene, Olympus Conference adds its first science silently', () => {
    const [/* game */, player] = testGame(2);
    const nano = new CarbonNanosystems();
    const olympus = new OlympusConference();
    player.playedCards.push(nano, olympus);
    const survey = new GeologicalSurvey();
    player.cardsInHand.push(survey);
    const forecast = playForecast(player, survey);
    const nanoFact = forecast.facts.find((f) => f.source.name === CardName.CARBON_NANOSYSTEMS);
    expect(nanoFact?.certainty).to.eq('exact');
    expect(nanoFact?.source.channel).to.eq('card-played');
    expect(nanoFact?.recipient).to.deep.eq({kind: 'you'});
    expect(nanoFact?.timing).to.eq('immediate');
    expect(nanoFact?.effects[0]).to.include({direction: 'gain', icon: 'graphene', amount: 1, current: 0, resulting: 1});
    expect(nanoFact?.reasonTag).to.eq(Tag.SCIENCE);
    // Zero science stored: the live callback ADDS without asking.
    const olympusFact = forecast.facts.find((f) => f.source.name === CardName.OLYMPUS_CONFERENCE);
    expect(olympusFact?.certainty).to.eq('exact');
    expect(olympusFact?.sequence).to.eq(Priority.OLYMPUS_CONFERENCE);
    expect(olympusFact?.timing).to.eq('before-card-choices');
    expect(forecast.coverage).to.eq('complete');
  });

  it('Olympus Conference with a science stored ASKS — the same test the deferred callback makes', () => {
    const [/* game */, player] = testGame(2);
    const olympus = new OlympusConference();
    olympus.resourceCount = 1;
    player.playedCards.push(olympus);
    const survey = new GeologicalSurvey();
    player.cardsInHand.push(survey);
    const fact = playForecast(player, survey).facts.find((f) => f.source.name === CardName.OLYMPUS_CONFERENCE);
    expect(fact?.certainty).to.eq('asks');
    expect(fact?.effects.map((e) => e.icon)).to.deep.eq(['science', 'cards']);
    expect(fact?.alternatives?.[0].label).to.eq('Add a science resource to this card');
    expect(fact?.note).to.eq('Answer inside this play');
  });

  it('«including this»: the played card is a reactor of its own play', () => {
    const [/* game */, player] = testGame(2);
    const nano = new CarbonNanosystems();
    player.cardsInHand.push(nano);
    const facts = playForecast(player, nano).facts;
    expect(facts.map((f) => f.source.name)).to.include(CardName.CARBON_NANOSYSTEMS);
  });

  it('addresses another seat\'s reaction to THAT seat: an opponent\'s Pharmacy Union takes a disease and loses 4 M€', () => {
    const [/* game */, player, opponent] = testGame(2);
    const union = new PharmacyUnion();
    opponent.playedCards.push(union);
    opponent.megaCredits = 10;
    const bacteria = new NitriteReducingBacteria();
    player.cardsInHand.push(bacteria);
    const facts = playForecast(player, bacteria).facts;
    const fact = facts.find((f) => f.source.name === CardName.PHARMACY_UNION);
    expect(fact?.certainty).to.eq('exact');
    expect(fact?.source.channel).to.eq('card-played-by-any');
    expect(fact?.recipient).to.deep.eq({kind: 'player', color: opponent.color});
    expect(fact?.sequence).to.eq(Priority.PHARMACY_UNION);
    // Chips are written from the RECIPIENT's point of view (their pool).
    const loss = fact?.effects.find((e) => e.icon === Resource.MEGACREDITS);
    expect(loss).to.include({direction: 'cost', amount: 4, current: 10, resulting: 6});
    expect(fact?.effects.find((e) => e.icon === 'disease')).to.include({direction: 'gain', amount: 1});
  });

  it('reports a live hook with NO forecast as `unknown` and marks the coverage partial — never silence', () => {
    const [/* game */, player] = testGame(2);
    player.playedCards.push(new MartianRepository()); // pathfinders — out of scope, no forecast hook (P61 Soil Bacteria, the Prelude 2 corporations — the old examples — got their twins)
    const bushes = new Bushes();
    player.cardsInHand.push(bushes);
    const forecast = playForecast(player, bushes);
    const fact = forecast.facts.find((f) => f.source.name === CardName.MARTIAN_REPOSITORY);
    expect(fact?.certainty).to.eq('unknown');
    expect(fact?.note).to.eq('Not calculated');
    expect(forecast.coverage).to.eq('partial');
  });

  it('itemizes the discounts through getCardCostBreakdown', () => {
    const [/* game */, player] = testGame(2);
    player.playedCards.push(new EarthCatapult());
    const io = new IoMiningIndustries();
    player.cardsInHand.push(io);
    const {discounts} = playForecast(player, io);
    expect(discounts.base).to.eq(41);
    expect(discounts.final).to.eq(39);
    expect(discounts.items).to.deep.eq([{source: {kind: 'card', card: CardName.EARTH_CATAPULT, owner: player.color}, amount: 2}]);
    expect(discounts.other).to.eq(0);
  });

  it('lists the payment values the play accepts (graphene on a space card) with the live count', () => {
    const [/* game */, player] = testGame(2);
    const nano = new CarbonNanosystems();
    nano.resourceCount = 2;
    player.playedCards.push(nano);
    const io = new IoMiningIndustries(); // space tag
    player.cardsInHand.push(io);
    const {paymentValues} = playForecast(player, io);
    expect(paymentValues).to.deep.eq([{
      source: {kind: 'card', card: CardName.CARBON_NANOSYSTEMS, owner: player.color},
      resource: 'Graphene', value: 4, count: 2,
    }]);
    // A plant card accepts no graphene — the value is a fact about THIS play.
    const bushes = new Bushes();
    player.cardsInHand.push(bushes);
    expect(playForecast(player, bushes).paymentValues).to.deep.eq([]);
  });

  it('A CITY THAT ASKS NO CELL IS PAID WITH THE CARD: what it brings the purse is said beside its price, never «after the tile is placed» (autopilot 315514)', () => {
    const [game, player] = testGame(2);
    player.playedCards.push(new TharsisRepublic());
    player.megaCredits = 60;
    const cash = (card: GanymedeColony | DomedCrater) => playForecast(player, card).facts.filter((f) => f.source.name === CardName.THARSIS_REPUBLIC && f.effects[0]?.note === undefined)
      .map((f) => [f.certainty, f.timing, f.effects.map((e) => e.amount)]);
    setOxygenLevel(game, 0);
    expect(cash(new GanymedeColony()), 'its own reserved place').to.deep.eq([['exact', 'immediate', [3]]]);
    expect(cash(new DomedCrater()), 'the player chooses the cell').to.deep.eq([['deferred', 'after-placement', [3]]]);
    // …and the live answer agrees: it is in the purse when the play has run.
    const before = player.megaCredits;
    new GanymedeColony().play(player);
    runAllActions(game);
    expect(player.megaCredits - before).to.eq(3);
  });

  it('runs the tile pass for a city the play will place — every seat\'s trigger, the played card included, as `deferred`', () => {
    const [/* game */, player, opponent] = testGame(2);
    player.playedCards.push(new RoverConstruction());
    opponent.playedCards.push(new Pets());
    player.production.override({energy: 1});
    const city = new ImmigrantCity();
    player.cardsInHand.push(city);
    const forecast = playForecast(player, city);
    const rover = forecast.facts.find((f) => f.source.name === CardName.ROVER_CONSTRUCTION);
    expect(rover?.certainty).to.eq('deferred');
    expect(rover?.timing).to.eq('after-placement');
    expect(rover?.effects[0]).to.include({icon: Resource.MEGACREDITS, amount: 2});
    const pets = forecast.facts.find((f) => f.source.name === CardName.PETS);
    expect(pets?.recipient).to.deep.eq({kind: 'player', color: opponent.color});
    expect(pets?.sequence).to.eq(Priority.OPPONENT_TRIGGER);
    // «including this» — Immigrant City reacts to its own city.
    const self = forecast.facts.find((f) => f.source.name === CardName.IMMIGRANT_CITY);
    expect(self?.certainty).to.eq('deferred');
    expect(self?.effects[0]).to.include({icon: Resource.MEGACREDITS, amount: 1, note: 'production'});
  });

  it('ties branch-dependent reactions to the branch POSITION (`byBranch`), never to `facts`', () => {
    const [/* game */, player] = testGame(2);
    player.playedCards.push(new Manutech());
    const photosynthesis = new ArtificialPhotosynthesis(); // «ИЛИ»: plant production or energy production
    player.cardsInHand.push(photosynthesis);
    const forecast = playForecast(player, photosynthesis);
    expect(forecast.facts.filter((f) => f.source.name === CardName.MANUTECH)).to.deep.eq([]);
    expect(forecast.byBranch).to.not.be.undefined;
    const byBranch = forecast.byBranch ?? {};
    expect(Object.keys(byBranch).map(Number)).to.deep.eq([0, 1]);
    for (const pos of [0, 1]) {
      const fact = byBranch[pos][0];
      expect(fact.certainty).to.eq('conditional');
      expect(fact.condition).to.include({state: 'depends', branchPos: pos});
      expect(fact.source.channel).to.eq('production-gain');
    }
    expect(byBranch[0][0].effects[0].icon).to.eq(Resource.ENERGY);
    expect(byBranch[1][0].effects[0].icon).to.eq(Resource.PLANTS);
  });

  it('runs the second-order pass on the play\'s own grants and CASCADES the first-order facts', () => {
    const [/* game */, player] = testGame(2);
    player.playedCards.push(new Manutech(), new MeatIndustry(), new TopsoilContract(), new Decomposers());
    const bushes = new Bushes(); // plant production +2, plants +2 → Manutech; plant tag → Decomposers' microbe → Topsoil
    player.cardsInHand.push(bushes);
    const forecast = playForecast(player, bushes);
    const manutech = forecast.facts.find((f) => f.source.name === CardName.MANUTECH);
    expect(manutech?.certainty).to.eq('exact');
    expect(manutech?.effects[0]).to.include({icon: Resource.PLANTS, amount: 2});
    const topsoil = forecast.facts.find((f) => f.source.name === CardName.TOPSOIL_CONTRACT);
    expect(topsoil, 'Decomposers\' microbe cascades into Topsoil Contract').to.not.be.undefined;
    expect(topsoil?.effects[0]).to.include({icon: Resource.MEGACREDITS, amount: 1});
    expect(forecast.facts.find((f) => f.source.name === CardName.MEAT_INDUSTRY), 'no animal moved').to.be.undefined;

    const pets = new Pets(); // adds an animal to itself on play
    player.cardsInHand.push(pets);
    const meat = playForecast(player, pets).facts.find((f) => f.source.name === CardName.MEAT_INDUSTRY);
    expect(meat?.effects[0]).to.include({icon: Resource.MEGACREDITS, amount: 2});
  });

  it('strips the «current → resulting» arrow off a pool the card touches itself, and keeps it elsewhere', () => {
    const [/* game */, player] = testGame(2);
    player.playedCards.push(new ViralEnhancers(), new MediaGroup());
    player.plants = 5;
    const bushes = new Bushes(); // its OWN chips move plants
    player.cardsInHand.push(bushes);
    const viral = playForecast(player, bushes).facts.find((f) => f.source.name === CardName.VIRAL_ENHANCERS);
    expect(viral?.effects[0]).to.include({icon: Resource.PLANTS, amount: 1});
    expect(viral?.effects[0].current, 'the play already moves plants — no arrow').to.be.undefined;
    // An untouched pool keeps its arrow.
    const [/* g2 */, p2] = testGame(2, undefined, '-media');
    p2.playedCards.push(new MediaGroup());
    p2.megaCredits = 20;
    const asteroid = new Asteroid();
    p2.cardsInHand.push(asteroid);
    const media = playForecast(p2, asteroid).facts.find((f) => f.source.name === CardName.MEDIA_GROUP);
    expect(media?.effects[0]).to.include({icon: Resource.MEGACREDITS, amount: 3, current: 20, resulting: 23});
  });

  describe('the POOL rule — a card resource pool is `icon + host card`', () => {
    it('Decomposers + a microbe card that stores microbes on ITSELF: the reaction lands on Decomposers\' own pool, so its «0 → 1» survives (and the host is stamped)', () => {
      const [/* game */, player] = testGame(2);
      player.playedCards.push(new Decomposers());
      const bacteria = new NitriteReducingBacteria(); // its OWN chips put 3 microbes on itself
      player.cardsInHand.push(bacteria);
      const fact = playForecast(player, bacteria).facts.find((f) => f.source.name === CardName.DECOMPOSERS);
      expect(fact?.effects[0]).to.include({icon: 'microbe', amount: 1, current: 0, resulting: 1, host: CardName.DECOMPOSERS});
    });

    it('Splice + the same card: the microbe «on the played card» is the PLAYED card\'s pool, which the play touches — no arrow, the host is the played card', () => {
      const [/* game */, player] = testGame(2);
      player.playedCards.push(new Splice());
      const bacteria = new NitriteReducingBacteria();
      player.cardsInHand.push(bacteria);
      const asks = playForecast(player, bacteria).facts.find((f) => f.source.name === CardName.SPLICE && f.certainty === 'asks');
      expect(asks, 'Splice asks the card player').to.not.be.undefined;
      const microbe = asks?.effects.find((e) => e.icon === 'microbe');
      expect(microbe).to.include({host: CardName.NITRITE_REDUCING_BACTERIA});
      expect(microbe?.current, 'the played card\'s pool is the play\'s own').to.be.undefined;
    });

    it('Manutech + a card raising energy production: the energy pool is the player\'s own — the arrow is stripped, the delta stays', () => {
      const [/* game */, player] = testGame(2);
      player.playedCards.push(new Manutech());
      const photosynthesis = new ArtificialPhotosynthesis(); // branch 0: +2 energy production
      player.cardsInHand.push(photosynthesis);
      const manutech = (playForecast(player, photosynthesis).byBranch ?? {})[0]?.find((f) => f.source.name === CardName.MANUTECH);
      expect(manutech?.effects[0]).to.include({icon: Resource.ENERGY, amount: 2});
      expect(manutech?.effects[0].current, 'stock and production of one resource read as ONE pool for the arrow').to.be.undefined;
    });

    it('the rule itself, over synthetic chips: the host decides, a host-less card chip is touched by any own chip of that icon', () => {
      const played = new NitriteReducingBacteria();
      const own: Array<ActionEffect> = [{direction: 'gain', icon: 'microbe', amount: 3, note: 'on this card'}];
      expect(chipPool(own[0], played.name)).to.eq(`microbe|card:${played.name}`);
      expect(chipPool({direction: 'gain', icon: 'microbe', amount: 1, host: CardName.DECOMPOSERS})).to.eq(`microbe|card:${CardName.DECOMPOSERS}`);
      expect(chipPool({direction: 'gain', icon: 'microbe', amount: 1, note: 'to a card'})).to.eq('microbe|card:*');
      expect(chipPool({direction: 'gain', icon: 'energy', amount: 1, note: 'production'})).to.eq('energy|player');
      expect(chipPool({direction: 'gain', icon: 'energy', amount: 1})).to.eq('energy|player');
      const source = {kind: 'card' as const, name: CardName.DECOMPOSERS, owner: 'blue' as never, channel: 'card-played' as const};
      const base: Omit<EffectForecastFact, 'id' | 'effects'> = {source, certainty: 'exact', recipient: {kind: 'you'}, timing: 'immediate', reason: 'r'};
      const facts: Array<EffectForecastFact> = [
        {...base, id: 'source-pool', effects: [{direction: 'gain', icon: 'microbe', amount: 1, host: CardName.DECOMPOSERS, current: 0, resulting: 1}]},
        {...base, id: 'played-pool', effects: [{direction: 'gain', icon: 'microbe', amount: 1, host: played.name, current: 3, resulting: 4}]},
        {...base, id: 'unknown-host', effects: [{direction: 'gain', icon: 'microbe', amount: 1, current: 0, resulting: 1}]},
        {...base, id: 'foreign', recipient: {kind: 'player', color: 'red' as never}, effects: [{direction: 'gain', icon: 'microbe', amount: 1, host: played.name, current: 3, resulting: 4}]},
      ];
      const stripped = stripTouchedPools(facts, own, played);
      expect(stripped[0].effects[0].current, 'the source\'s own pool is untouched').to.eq(0);
      expect(stripped[1].effects[0].current, 'the played card\'s pool is touched').to.be.undefined;
      expect(stripped[2].effects[0].current, 'an unknown host is conservatively touched').to.be.undefined;
      expect(stripped[3].effects[0].current, 'a foreign pool is never the actor\'s own').to.eq(3);
    });
  });

  describe('the card-declared printed block and the per-tag reasons', () => {
    it('Pharmacy Union declares its blocks: the microbe half is #0, the science half #1, the order question neither', () => {
      const [/* game */, player, opponent] = testGame(2);
      opponent.playedCards.push(new PharmacyUnion());
      const bacteria = new NitriteReducingBacteria();
      player.cardsInHand.push(bacteria);
      const microbe = playForecast(player, bacteria).facts.find((f) => f.source.name === CardName.PHARMACY_UNION);
      expect(microbe?.source.printedEffect).to.eq(0);
      expect(microbe?.reason).to.eq('Any player plays a card with a microbe tag');

      const [/* g2 */, owner] = testGame(2, undefined, '-pu-science');
      const union = new PharmacyUnion();
      union.resourceCount = 1;
      owner.playedCards.push(union);
      const research = new Research(); // two science tags
      owner.cardsInHand.push(research);
      const science = playForecast(owner, research).facts.filter((f) => f.source.name === CardName.PHARMACY_UNION);
      expect(science.length).to.be.greaterThan(0);
      for (const fact of science) {
        expect(fact.source.printedEffect, `${fact.id}`).to.eq(1);
        expect(fact.reason).to.eq('You play a card with a science tag');
      }
    });

    it('a tag reason is ONE key per tag in the player\'s grammar, never a `${0}` sentence — the twelve scope tags are named, the rest keep the parameterised fallback', () => {
      expect(tagReason(Tag.SCIENCE)).to.eq('You play a card with a science tag');
      expect(tagReason(Tag.EARTH)).to.eq('You play a card with an Earth tag');
      expect(anyPlayerTagReason(Tag.JOVIAN)).to.eq('Any player plays a card with a Jovian tag');
      expect(tagReason(Tag.WILD)).to.eq('You play a card with a ${0} tag');
      const [/* game */, player] = testGame(2);
      player.playedCards.push(new CarbonNanosystems(), new SaturnSystems());
      const io = new IoMiningIndustries(); // space + Jovian
      const survey = new GeologicalSurvey(); // science
      player.cardsInHand.push(io, survey);
      expect(playForecast(player, survey).facts.find((f) => f.source.name === CardName.CARBON_NANOSYSTEMS)?.reason).to.eq('You play a card with a science tag');
      expect(playForecast(player, io).facts.find((f) => f.source.name === CardName.SATURN_SYSTEMS)?.reason).to.eq('Any player plays a card with a Jovian tag');
    });
  });

  it('a tile EVERY branch places is branch-INDEPENDENT: Imported Hydrogen\'s ocean fires the opponent\'s Neptunian Power Consultants in `facts`, never inside an «ИЛИ» option', () => {
    const [/* game */, player, opponent] = testGame(2);
    opponent.playedCards.push(new NeptunianPowerConsultants());
    opponent.megaCredits = 20;
    const hydrogen = new ImportedHydrogen(); // gain 3 plants OR microbes OR animals to ANOTHER card — and an ocean, always
    player.cardsInHand.push(hydrogen);
    const forecast = playForecast(player, hydrogen);
    const shared = forecast.facts.filter((f) => f.source.name === CardName.NEPTUNIAN_POWER_CONSULTANTS);
    expect(shared, 'the ocean is placed whatever the player picks — the reaction is not tied to a branch').to.have.length(1);
    expect(shared[0].certainty).to.eq('asks');
    expect(shared[0].recipient).to.deep.eq({kind: 'player', color: opponent.color});
    expect(shared[0].timing).to.eq('after-placement');
    for (const list of Object.values(forecast.byBranch ?? {})) {
      expect(list.some((f) => f.source.name === CardName.NEPTUNIAN_POWER_CONSULTANTS), 'no copy inside a branch').to.be.false;
    }
  });

  describe('what will NOT happen is not forecast', () => {
    it('oceans maxed: the ocean the card prints is never placed (the live PlaceOceanTile skips) — no ocean reaction, no placement step', () => {
      const [/* game */, player, opponent] = testGame(2);
      opponent.playedCards.push(new ArcticAlgae(), new NeptunianPowerConsultants());
      opponent.megaCredits = 20;
      maxOutOceans(player);
      const hydrogen = new ImportedHydrogen();
      player.cardsInHand.push(hydrogen);
      const preview = cardPlayPreview(player, hydrogen);
      for (const branch of preview.branches) {
        expect(branch.steps.some((s) => s.kind === 'boardPlacement'), 'no placement is promised').to.be.false;
      }
      const forecast = effectForecastForPlay(player, hydrogen, preview);
      expect(allForecastFacts(forecast).filter((f) => f.source.channel === 'tile-placed')).to.deep.eq([]);
    });

    it('one ocean left: a two-ocean card places ONE — Arctic Algae pays for one, and the step says one', () => {
      const [/* game */, player, opponent] = testGame(2);
      opponent.playedCards.push(new ArcticAlgae());
      maxOutOceans(player, MAX_OCEAN_TILES - 1);
      const lake = new LakeMarineris(); // ocean: {count: 2}
      player.cardsInHand.push(lake);
      const preview = cardPlayPreview(player, lake);
      const step = preview.branches[0].steps.find((s) => s.kind === 'boardPlacement');
      expect(step !== undefined && step.kind === 'boardPlacement' && (step.count ?? 1)).to.eq(1);
      const algae = effectForecastForPlay(player, lake, preview).facts.find((f) => f.source.name === CardName.ARCTIC_ALGAE);
      expect(algae?.effects[0]).to.include({icon: Resource.PLANTS, amount: 2});
      // …and with two left, both oceans count.
      const [/* g2 */, p2, o2] = testGame(2, undefined, '-two-left');
      o2.playedCards.push(new ArcticAlgae());
      maxOutOceans(p2, MAX_OCEAN_TILES - 2);
      const lake2 = new LakeMarineris();
      p2.cardsInHand.push(lake2);
      expect(playForecast(p2, lake2).facts.find((f) => f.source.name === CardName.ARCTIC_ALGAE)?.effects[0]).to.include({amount: 4});
    });

    it('the engine clamps a bespoke ocean step on its own (a preview that did not): none left → no tile, one left → one', () => {
      const [/* game */, player] = testGame(2);
      const branch = (count: number | undefined) => ({index: -1, title: '', available: true, renderKeys: [], effects: [], steps: [
        {kind: 'boardPlacement' as const, placementType: 'ocean', tileType: TileType.OCEAN, count},
      ]});
      maxOutOceans(player, MAX_OCEAN_TILES - 1);
      expect(tilesOfBranch(player, branch(2), undefined).map((t) => t.count)).to.deep.eq([1]);
      maxOutOceans(player);
      expect(tilesOfBranch(player, branch(undefined), undefined)).to.deep.eq([]);
      // A composite laid over an ocean is not a new ocean and is never clamped.
      expect(tilesOfBranch(player, {...branch(undefined), steps: [{kind: 'boardPlacement', placementType: 'ocean', tileType: TileType.OCEAN_CITY}]}, undefined)).to.have.length(1);
    });

    it('a gain that changes NOTHING (a parameter at its cap) is no grant; a lone branch the rules refuse grants and places nothing', () => {
      expect(grantOfEffect({direction: 'gain', icon: 'oxygen', amount: 1, current: 14, resulting: 14, unit: '%'})).to.be.undefined;
      expect(grantOfEffect({direction: 'gain', icon: 'steel', amount: 2, current: 3, resulting: 5, note: 'production'})).to.deep.eq({kind: 'production', resource: Resource.STEEL, amount: 2});
      const [/* game */, player, opponent] = testGame(2);
      player.playedCards.push(new Manutech());
      opponent.playedCards.push(new ArcticAlgae());
      const pumping = new AquiferPumping();
      player.playedCards.push(pumping);
      player.megaCredits = 0; // cannot pay the 8 M€ — the action is refused
      const preview = actionPreview(player, pumping);
      expect(preview.branches[0].available).to.be.false;
      expect(allForecastFacts(effectForecastForAction(player, pumping, preview))).to.deep.eq([]);
    });
  });

  it('a fact tied to an option keeps a degree that already says «will not run»: skipped stays skipped, no stays no, unknown stays unknown; the rest read conditional', () => {
    const source = {kind: 'card' as const, name: CardName.NEPTUNIAN_POWER_CONSULTANTS, owner: 'red' as never, channel: 'tile-placed' as const};
    const base = {id: 'x', source, recipient: {kind: 'player' as const, color: 'red' as never}, timing: 'after-placement' as const, effects: [], reason: 'An ocean tile is placed'};
    expect(asBranchFact({...base, certainty: 'skipped'}, 1)).to.include({certainty: 'skipped'});
    expect(asBranchFact({...base, certainty: 'no'}, 1)).to.include({certainty: 'no'});
    expect(asBranchFact({...base, certainty: 'unknown'}, 1)).to.include({certainty: 'unknown'});
    expect(asBranchFact({...base, certainty: 'exact'}, 1)).to.include({certainty: 'conditional'});
    expect(asBranchFact({...base, certainty: 'asks'}, 1)).to.include({certainty: 'conditional'});
    expect(asBranchFact({...base, certainty: 'deferred'}, 1).condition).to.deep.eq({
      text: 'An ocean tile is placed', state: 'depends', branchPos: 1, chosen: {certainty: 'deferred'},
    });
  });

  it('a fact tied to an option keeps what it IS once chosen — its own degree and its own condition (a fixed variant restores them)', () => {
    const source = {kind: 'card' as const, name: CardName.MARTIAN_FIBER, owner: 'blue' as never, channel: 'resource-added' as const};
    const base = {id: 'y', source, recipient: {kind: 'you' as const}, timing: 'immediate' as const, effects: [], reason: 'You add data to a card'};
    expect(asBranchFact({...base, certainty: 'exact'}, 0).condition?.chosen).to.deep.eq({certainty: 'exact'});
    const own = {text: 'Only on Mars', state: 'met' as const};
    expect(asBranchFact({...base, certainty: 'asks', condition: own}, 2).condition).to.deep.eq({
      text: 'Only on Mars', state: 'depends', branchPos: 2, chosen: {certainty: 'asks', condition: own},
    });
  });

  it('TR15 «+1 data here» on a table with TR18: the M€ is TIED to that option — and once the option is chosen it is exact', () => {
    const [, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
    const census = new MartianCensus();
    player.playedCards.push(census, new MartianFiber());
    const forecast = effectForecastForAction(player, census, actionPreview(player, census));
    expect(forecast.facts.filter((f) => f.source.name === CardName.MARTIAN_FIBER), 'not the operation\'s until the option is chosen').to.deep.eq([]);
    const tied = forecast.byBranch?.[0]?.find((f) => f.source.name === CardName.MARTIAN_FIBER);
    expect(tied?.certainty).eq('conditional');
    expect(tied?.condition).to.deep.include({state: 'depends', branchPos: 0});
    expect(tied?.condition?.chosen?.certainty).eq('exact');
    expect(tied?.effects[0]).to.include({icon: Resource.MEGACREDITS, amount: 1});
    expect(forecast.byBranch?.[1]?.some((f) => f.source.name === CardName.MARTIAN_FIBER) ?? false, 'the delegate option adds no data').is.false;
  });

  it('splits shared and own tiles as MULTISETS: what every available option places is the play\'s, the remainder stays the option\'s', () => {
    const ocean = tileOfType(TileType.OCEAN);
    const city = tileOfType(TileType.CITY, 'city');
    // Three options; the third is unavailable (no steps) and cannot vote.
    const perBranch = [[ocean, city], [ocean], []];
    const shared = sharedTilesOf(perBranch, [true, true, false]);
    expect(shared.map((t) => t.tileType)).to.deep.eq([TileType.OCEAN]);
    expect(ownTilesOf(perBranch[0], shared).map((t) => t.tileType)).to.deep.eq([TileType.CITY]);
    expect(ownTilesOf(perBranch[1], shared)).to.deep.eq([]);
    // Two oceans in one option, one in the other → ONE is shared, one stays own.
    const twoVsOne = sharedTilesOf([[ocean, ocean], [ocean]], [true, true]);
    expect(twoVsOne).to.have.length(1);
    expect(ownTilesOf([ocean, ocean], twoVsOne)).to.have.length(1);
    // No available option → nothing is certain.
    expect(sharedTilesOf([[ocean], [ocean]], [false, false])).to.deep.eq([]);
  });

  it('reports the «almost» as `no` (a space card that is not an event, for Optimal Aerobraking)', () => {
    const [/* game */, player] = testGame(2);
    player.playedCards.push(new OptimalAerobraking());
    const io = new IoMiningIndustries(); // space, not an event
    player.cardsInHand.push(io);
    const fact = playForecast(player, io).facts.find((f) => f.source.name === CardName.OPTIMAL_AEROBRAKING);
    expect(fact?.certainty).to.eq('no');
    expect(fact?.reason).to.eq('The card is not an event');
    expect(fact?.condition?.state).to.eq('unmet');
  });

  it('forecasts an ACTION: the tile pass for an ocean-placing action, no card-played pass, no discount', () => {
    const [/* game */, player, opponent] = testGame(2);
    const pumping = new AquiferPumping();
    player.playedCards.push(pumping);
    opponent.playedCards.push(new ArcticAlgae());
    player.megaCredits = 20;
    const preview = actionPreview(player, pumping);
    const forecast = effectForecastForAction(player, pumping, preview);
    const algae = forecast.facts.find((f) => f.source.name === CardName.ARCTIC_ALGAE);
    expect(algae?.certainty).to.eq('deferred');
    expect(algae?.recipient).to.deep.eq({kind: 'player', color: opponent.color});
    expect(algae?.effects[0]).to.include({icon: Resource.PLANTS, amount: 2});
    expect(forecast.discounts.items).to.deep.eq([]);
    expect(forecast.paymentValues).to.deep.eq([]);
  });

  it('mirrors the MarsBot corporation: Saturn Systems advances the event track for the bot on a Jovian card', () => {
    const [game, human] = testAutomaGame({corporation: MarsBotCorpId.C08_SATURN_SYSTEMS}, '-fc-saturn');
    game.playerIsFinishedWithResearchPhase(human); // seats the corporation
    const io = new IoMiningIndustries();
    human.cardsInHand.push(io);
    const forecast = playForecast(human, io);
    const fact = forecast.facts.find((f) => f.source.kind === 'automa-corporation');
    expect(fact?.source.name).to.eq(CardName.SATURN_SYSTEMS);
    expect(fact?.certainty).to.eq('exact');
    expect(fact?.recipient.kind).to.eq('bot');
    expect(fact?.effects[0]).to.include({icon: 'track', amount: 1});
    expect(forecast.coverage).to.eq('complete');
  });

  it('derives grants from chips the way the second-order hooks see them', () => {
    expect(grantOfEffect({direction: 'gain', icon: 'steel', amount: 2, note: 'production'})).to.deep.eq({kind: 'production', resource: Resource.STEEL, amount: 2});
    expect(grantOfEffect({direction: 'gain', icon: 'animal', amount: 1, note: 'on this card'})).to.deep.eq({kind: 'cardResource', resource: 'Animal', amount: 1, target: 'self'});
    expect(grantOfEffect({direction: 'gain', icon: 'microbe', amount: 3, note: 'to a card'})).to.deep.eq({kind: 'cardResource', resource: 'Microbe', amount: 3, target: 'any'});
    expect(grantOfEffect({direction: 'cost', icon: 'steel', amount: 2, note: 'production'})).to.be.undefined;
    expect(grantOfEffect({direction: 'gain', icon: 'tr', amount: 1})).to.deep.eq({kind: 'tr', amount: 1});
    // A chip that RESTATES a scale's own step (Water Hauling's TR beside its ocean) is no grant (PL-066).
    expect(grantOfEffect({direction: 'gain', icon: 'tr', amount: 1, implied: true})).to.be.undefined;
  });

  it('a SCALE STEP is a TR STEP for the raiser: the ruling Greens answer an asteroid\'s degree — the explicit TR and the scale\'s own added, an implied chip not counted (PL-066)', () => {
    const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
    game.phase = Phase.ACTION;
    expect(game.parliament!.rulingParty(), 'a fresh Redux table: the Greens').eq(PartyName.GREENS);
    player.megaCredits = 40;
    // Nitrogen-Rich Asteroid: +2 TR AND +1 temperature step = 3 TR steps → 6 M€ (the live hook pays exactly that).
    const asteroid = new NitrogenRichAsteroid();
    player.cardsInHand.push(asteroid);
    const greens = playForecast(player, asteroid).facts.filter((f) => f.source.kind === 'party' && f.source.name === PartyName.GREENS && f.source.channel === 'tr-increase');
    expect(greens.map((f) => f.effects[0].amount), '2 M€ × (2 explicit + 1 from the scale)').deep.eq([6]);
    const before = player.megaCredits;
    asteroid.play(player);
    game.deferredActions.runAll(() => {});
    expect(player.megaCredits - before, 'the live Greens pay the forecast\'s number').eq(6);
  });

  it('a SCALE chip grants its STEPS, never its percent / degrees — and only the steps the ceiling leaves (TR24)', () => {
    // Venus «+4 %» from 10 % is two steps; temperature «+2 °C» one; oxygen «+1 %» one.
    expect(grantOfEffect({direction: 'gain', icon: 'venus', amount: 4, current: 10, resulting: 14, unit: '%'})).deep.eq({kind: 'global', parameter: 'venus', steps: 2});
    expect(grantOfEffect({direction: 'gain', icon: 'temperature', amount: 2, current: -20, resulting: -18, unit: '°C'})).deep.eq({kind: 'global', parameter: 'temperature', steps: 1});
    expect(grantOfEffect({direction: 'gain', icon: 'oxygen', amount: 1, current: 3, resulting: 4, unit: '%'})).deep.eq({kind: 'global', parameter: 'oxygen', steps: 1});
    // «+4 %» asked at 28 %: the chip is clamped to 30 — ONE step, the number the engine pays its reactors.
    expect(grantOfEffect({direction: 'gain', icon: 'venus', amount: 4, current: 28, resulting: 30, unit: '%'})).deep.eq({kind: 'global', parameter: 'venus', steps: 1});
    // At the maximum: no grant at all.
    expect(grantOfEffect({direction: 'gain', icon: 'venus', amount: 2, current: 30, resulting: 30, unit: '%'})).to.be.undefined;
    // The oceans count tiles (no scale step).
    expect(grantOfEffect({direction: 'gain', icon: 'oceans', amount: 2, current: 3, resulting: 5})).deep.eq({kind: 'global', parameter: 'oceans', steps: 2});
  });

  it('the SCALE PASS asks EVERY seat\'s «whoever raised» reactors, and only the raiser\'s own rewarded ones (TR24)', () => {
    const scaleFacts = (player: TestPlayer, card: SpinInducingAsteroid | NitrogenRichAsteroid) => {
      player.megaCredits = 40;
      player.cardsInHand.push(card);
      return playForecast(player, card).facts.filter((f) => f.source.channel === 'global-parameter');
    };
    // A Venus raise (2 steps): Aphrodite answers wherever she sits — the raiser's own seat AND a foreign one.
    const [/* game */, player, opponent] = testGame(2, {venusNextExtension: true});
    player.playedCards.push(new Aphrodite());
    opponent.playedCards.push(new Aphrodite(), new HomeostasisBureau());
    const venus = scaleFacts(player, new SpinInducingAsteroid());
    expect(venus.map((f) => [f.source.name, f.recipient.kind, f.certainty])).deep.eq([
      [CardName.APHRODITE, 'you', 'exact'],
      [CardName.APHRODITE, 'player', 'exact'],
    ]);
    expect(venus.map((f) => f.effects[0].amount), 'two steps × 2 M€, per owner').deep.eq([4, 4]);
    // A temperature raise: Homeostasis Bureau answers only its OWNER's raise (inside the reward gate).
    expect(scaleFacts(player, new NitrogenRichAsteroid())).deep.eq([]);
    const own = scaleFacts(opponent, new NitrogenRichAsteroid());
    expect(own.map((f) => [f.source.name, f.recipient.kind])).deep.eq([[CardName.HOMEOSTASIS_BUREAU, 'you']]);
  });

  it('reads the tiles a branch will place off its board placement steps (markers place nothing)', () => {
    const [/* game */, player] = testGame(2);
    const city = new ImmigrantCity();
    player.production.override({energy: 1});
    const preview = cardPlayPreview(player, city);
    const tiles = tilesOfBranch(player, preview.branches[0], city.behavior);
    expect(tiles).to.have.length(1);
    expect(tiles[0]).to.include({countsAsCity: true, countsAsOcean: false, count: 1, offMars: false});
  });

  it('collects every fact, branch-tied ones included', () => {
    const [/* game */, player] = testGame(2);
    player.playedCards.push(new Manutech());
    const photosynthesis = new ArtificialPhotosynthesis();
    player.cardsInHand.push(photosynthesis);
    const forecast = playForecast(player, photosynthesis);
    expect(allForecastFacts(forecast)).to.have.length(2);
  });
});

/**
 * PL-147 (TR41): the BONUS STEPS a raise crosses are the engine's own thresholds
 * (`Game.claimCrossedScaleBonuses`); the composer read «Venus 6 % → 8 %» and said
 * nothing of the card the press draws. Each crossing is a fact under a RULE source,
 * and what it grants joins the grants the party effects read.
 */
describe('effectForecast — the bonus steps a raise crosses (PL-147)', () => {
  function reduxVenusTable(venus: number): {player: TestPlayer, card: PlasmaFans} {
    const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true, venusNextExtension: true});
    game.phase = Phase.ACTION;
    expect(game.parliament!.rulingParty(), 'a fresh Redux table: the Greens').eq(PartyName.GREENS);
    setVenusScaleLevel(game, venus);
    const card = new PlasmaFans();
    player.playedCards.push(card);
    player.heat = 8;
    return {player, card};
  }
  const actionFacts = (player: TestPlayer, card: PlasmaFans) => effectForecastForAction(player, card, actionPreview(player, card)).facts;

  it('Venus 6 % → 8 %: the card the track draws is a fact of its own — rule-sourced, yours, exact — beside the Greens\' 2 M€', () => {
    const {player, card} = reduxVenusTable(VENUS_LEVEL_FOR_CARD_BONUS - 2);
    const facts = actionFacts(player, card);
    const bonus = facts.find((f) => f.id.endsWith('venus-card-bonus'));
    expect(bonus, JSON.stringify(facts.map((f) => f.id))).is.not.undefined;
    expect(bonus!.source).deep.include({kind: 'rule', name: 'Venus track bonus', owner: player.color});
    expect(bonus!.recipient.kind).eq('you');
    expect(bonus!.certainty).eq('exact');
    expect(bonus!.effects).deep.eq([{direction: 'gain', icon: 'cards', amount: 1, note: 'draw'}]);
    expect(bonus!.reason).eq('Crossing 8 % Venus draws a card');
    expect(facts.find((f) => f.id.endsWith('greens-tr'))!.effects[0].amount, 'one rating step → 2 M€').eq(2);
    expect(facts.find((f) => f.id.endsWith('venus-tr-bonus')), 'the 16 % step is not crossed').is.undefined;
  });

  it('Venus 14 % → 16 %: the track\'s rating step is a fact AND a TR step the Greens pay for — 4 M€, the number the live hook pays', () => {
    const {player, card} = reduxVenusTable(VENUS_LEVEL_FOR_TR_BONUS - 2);
    const facts = actionFacts(player, card);
    const bonus = facts.find((f) => f.id.endsWith('venus-tr-bonus'));
    expect(bonus, JSON.stringify(facts.map((f) => f.id))).is.not.undefined;
    // The card's own chips touch the TR pool (the implied rating), so the bonus reads as a bare delta — two readings of one pool cannot both be right.
    expect(bonus!.effects).deep.eq([{direction: 'gain', icon: 'tr', amount: 1}]);
    expect(facts.find((f) => f.id.endsWith('greens-tr'))!.effects[0].amount).eq(4);
    expect(facts.find((f) => f.id.endsWith('venus-card-bonus')), 'the 8 % card lies behind').is.undefined;
    const before = player.megaCredits;
    card.action(player);
    player.game.deferredActions.runAll(() => {});
    expect(player.megaCredits - before, 'the live Greens pay the forecast\'s number').eq(4);
  });

  it('a step the ceiling cuts crosses nothing', () => {
    const {player, card} = reduxVenusTable(30);
    const facts = actionFacts(player, card);
    expect(facts.filter((f) => f.source.kind === 'rule')).deep.eq([]);
    expect(facts.find((f) => f.id.endsWith('greens-tr')), 'no step, no rating, no answer').is.undefined;
  });

  it('oxygen 7 % → 8 %: the temperature step is a fact of the oxygen track, a scale step of its own (the Greens count both), and it walks ITS thresholds too', () => {
    const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
    game.phase = Phase.ACTION;
    setOxygenLevel(game, OXYGEN_LEVEL_FOR_TEMPERATURE_BONUS - 1);
    setTemperature(game, TEMPERATURE_BONUS_FOR_HEAT_1 - 2);
    const facts = rewardReactionForecast(player, undefined, [globalGain(player, 'oxygen', 1)])?.facts ?? [];
    const temperature = facts.find((f) => f.id.endsWith('oxygen-temperature-bonus'));
    expect(temperature, JSON.stringify(facts.map((f) => f.id))).is.not.undefined;
    expect(temperature!.source).deep.include({kind: 'rule', name: 'Oxygen track bonus'});
    expect(temperature!.certainty).eq('exact');
    expect(temperature!.effects[0]).deep.include({direction: 'gain', icon: 'temperature', amount: 2, current: TEMPERATURE_BONUS_FOR_HEAT_1 - 2, resulting: TEMPERATURE_BONUS_FOR_HEAT_1, unit: '°C'});
    expect(facts.find((f) => f.id.endsWith('temperature-heat-bonus-1')), 'the granted temperature step crosses −24 °C: the heat production too').is.not.undefined;
    expect(facts.find((f) => f.id.endsWith('greens-tr'))!.effects[0].amount, 'oxygen step + temperature step = 4 M€').eq(4);
    expect(facts.find((f) => f.id.endsWith('greens-production'))!.effects[0].amount, 'the heat production step: +1 M€ production').eq(1);
  });

  it('oxygen 7 % → 8 % at the temperature\'s maximum: the bonus is a NAMED skip and counts no step', () => {
    const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
    game.phase = Phase.ACTION;
    setOxygenLevel(game, OXYGEN_LEVEL_FOR_TEMPERATURE_BONUS - 1);
    setTemperature(game, MAX_TEMPERATURE);
    const facts = rewardReactionForecast(player, undefined, [globalGain(player, 'oxygen', 1)])?.facts ?? [];
    const temperature = facts.find((f) => f.id.endsWith('oxygen-temperature-bonus'));
    expect(temperature!.certainty).eq('skipped');
    expect(temperature!.note).eq('The temperature is at its maximum');
    expect(facts.find((f) => f.id.endsWith('greens-tr'))!.effects[0].amount, 'the oxygen step alone').eq(2);
  });
});

describe('effectForecast — in the engine\'s own order', () => {
  function reduxTable(): {game: IGame, player: TestPlayer, other: TestPlayer} {
    const [game, player, other] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true, venusNextExtension: true, prelude2Expansion: true});
    game.phase = Phase.ACTION;
    player.megaCredits = 60;
    return {game, player, other};
  }

  it('the track\'s rating at 16 % Venus is paid before the raise\'s own: under UNMI\'s veto the bonus lifts the seat, and the raise is what is refused', () => {
    // (Behind the top by three, a raise of three with the bonus degree on the way: the engine pays the bonus, then the three.)
    for (const [behind, gained] of [[5, 4], [3, 4], [1, 1], [0, 0]]) {
      const {game, player, other} = reduxTable();
      seatEnacted(game.parliament!, UNMI_VETO_ID);
      setVenusScaleLevel(game, 10);
      other.setTerraformRating(player.terraformRating + behind);
      const card = new GiantSolarShade();
      const preview = cardPlayPreview(player, card);
      const own = preview.branches[0].effects.filter((effect) => effect.icon === 'tr' && effect.vetoed === undefined).reduce((sum, effect) => sum + effect.amount, 0);
      const bonus = effectForecastForPlay(player, card, preview).facts.filter((fact) => fact.id.endsWith('venus-tr-bonus') && fact.certainty === 'exact').length;
      const before = player.terraformRating;
      card.play(player);
      runAllActions(game);
      expect(player.terraformRating - before, `${behind} behind the top: the engine`).eq(gained);
      expect(own + bonus, `${behind} behind the top: the composer`).eq(gained);
    }
  });

  it('Ecological Experiment raises the temperature first: at its last degree the 8 % oxygen bonus is a named skip', () => {
    const {game, player} = reduxTable();
    setOxygenLevel(game, OXYGEN_LEVEL_FOR_TEMPERATURE_BONUS - 1);
    setTemperature(game, MAX_TEMPERATURE - 2);
    const bonus = playForecast(player, new EcologicalExperiment()).facts.find((fact) => fact.id.endsWith('oxygen-temperature-bonus'));
    expect(bonus?.certainty).eq('skipped');
  });

  it('a rating Preservation Program eats wakes nobody: Pharmacy Union\'s step pays the ruling Greens nothing', () => {
    const {game, player} = reduxTable();
    const union = new PharmacyUnion();
    union.resourceCount = 2;
    const program = new PreservationProgram();
    game.phase = Phase.PRELUDES;
    program.play(player);
    game.phase = Phase.ACTION;
    player.playedCards.push(union, program);
    const card = new Research();
    player.cardsInHand.push(card);
    const greens = playForecast(player, card).facts.find((fact) => fact.id.endsWith('greens-tr'));
    const before = {rating: player.terraformRating, cash: player.megaCredits};
    player.playCard(card);
    runAllActions(game);
    expect([player.terraformRating - before.rating, player.megaCredits - before.cash], 'two science tags: the first step is eaten').deep.eq([1, 2]);
    expect(greens?.effects[0].amount).eq(2);
  });

  it('a loss «of up to 4 M€» reads the purse with what the play has brought by then: Topsoil Contract\'s M€ behind an empty one', () => {
    const {game, player} = reduxTable();
    player.playedCards.push(new PharmacyUnion(), new TopsoilContract());
    const card = new Decomposers();
    player.cardsInHand.push(card);
    player.megaCredits = player.getCardCost(card);
    const loss = playForecast(player, card).facts.find((fact) => fact.id.endsWith('microbe'))?.effects.find((effect) => effect.icon === 'megacredits');
    player.playCard(card, {...Payment.EMPTY, megacredits: player.megaCredits});
    runAllActions(game);
    expect(player.megaCredits, 'the microbe brought one, the union took it').eq(0);
    expect(loss?.amount).eq(1);
  });

  it('the M€ a play pays MarsBot may empty Mining Guild\'s bank: the building track\'s advance is told', () => {
    const [game, human] = testAutomaGame({corporation: MarsBotCorpId.C06_MINING_GUILD}, '-fc-bank');
    game.playerIsFinishedWithResearchPhase(human);
    const card = new SponsoredAcademies();
    human.cardsInHand.push(card, new Research(), new Bushes());
    const answer = () => playForecast(human, card).facts.find((fact) => fact.source.kind === 'automa-corporation');
    game.automa!.corpResources = 5;
    expect(answer(), 'four stay on the card').is.undefined;
    game.automa!.corpResources = 1;
    expect(answer()?.effects).deep.eq([{direction: 'gain', icon: 'track', amount: 1, note: 'building track'}]);
  });
});

describe('effectForecast — one answer per operation (P63 · GD)', () => {
  const owner = 'red';
  function fact(id: string, once: boolean): EffectForecastFact {
    const source = {kind: 'card' as const, name: CardName.SUITABLE_INFRASTRUCTURE, owner: owner as never, channel: 'production-gain' as const};
    return forecastPreviews.exact(source, [], 'You raise a production this action', once ? {id, once: true} : {id});
  }

  it('the pass keeps the FIRST `once` fact of an id, drops its repeats and what was already stated — every other fact untouched', () => {
    const a = fact('once-per-action', true);
    const b = fact('once-per-action', true);
    const plain1 = fact('plain', false);
    const plain2 = fact('plain', false);
    expect(forecastPreviews.isOncePerOperation(a)).is.true;
    expect(forecastPreviews.isOncePerOperation(plain1)).is.false;
    expect(forecastPreviews.oncePerOperation([a, plain1, b, plain2])).deep.eq([a, plain1, plain2]);
    // An option's list beside the play's own facts: what the play already said is not said again.
    expect(forecastPreviews.oncePerOperation([b, plain1], forecastPreviews.onceIdsOf([a]))).deep.eq([plain1]);
  });

  it('a `once` fact without its fixed id is refused (an auto id never repeats — the pass could not see it)', () => {
    const source = {kind: 'card' as const, name: CardName.SUITABLE_INFRASTRUCTURE, owner: owner as never, channel: 'production-gain' as const};
    expect(() => forecastPreviews.exact(source, [], 'x', {once: true})).to.throw(/fixed id/);
  });

  it('a play raising TWO productions: the `once` reactor answers once, a per-step reactor (Manutech) per chip', () => {
    const [game, player] = testGame(1);
    game.phase = Phase.ACTION;
    player.playedCards.push(new SuitableInfrastructure(), new Manutech());
    const microbes = new IndustrialMicrobes();
    player.cardsInHand.push(microbes);
    const facts = effectForecastForPlay(player, microbes, cardPlayPreview(player, microbes)).facts;
    expect(facts.filter((f) => f.source.name === CardName.SUITABLE_INFRASTRUCTURE)).has.lengthOf(1);
    expect(facts.filter((f) => f.source.name === CardName.MANUTECH).map((f) => f.effects[0].icon)).deep.eq([Resource.STEEL, Resource.ENERGY]);
  });

  it('a reward whose raise crosses BOTH heat-production steps (the bonus pass grants two): the `once` reactor answers once', () => {
    const [game, player] = testGame(1);
    game.phase = Phase.ACTION;
    player.playedCards.push(new SuitableInfrastructure());
    setTemperature(game, TEMPERATURE_BONUS_FOR_HEAT_1 - 2);
    const facts = rewardReactionForecast(player, undefined, [globalGain(player, 'temperature', 3)])?.facts ?? [];
    expect(facts.filter((f) => f.id.includes('temperature-heat-bonus'))).has.lengthOf(2);
    expect(facts.filter((f) => f.source.name === CardName.SUITABLE_INFRASTRUCTURE)).has.lengthOf(1);
  });
});
