import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {Phase} from '../../src/common/Phase';
import {GameEvent} from '../../src/common/events/GameEvent';
import {EffectForecastFact} from '../../src/common/models/EffectForecastModel';
import {Payment} from '../../src/common/inputs/Payment';
import {PartyName} from '../../src/common/turmoil/PartyName';
import {ICard} from '../../src/server/cards/ICard';
import {impliedRatingOf} from '../../src/server/cards/actionPreviews';
import {AquiferPumping} from '../../src/server/cards/base/AquiferPumping';
import {BusinessContacts} from '../../src/server/cards/base/BusinessContacts';
import {IoSulphurResearch} from '../../src/server/cards/venusNext/IoSulphurResearch';
import {InventorsGuild} from '../../src/server/cards/base/InventorsGuild';
import {Ironworks} from '../../src/server/cards/base/Ironworks';
import {MarsUniversity} from '../../src/server/cards/base/MarsUniversity';
import {RedSpotObservatory} from '../../src/server/cards/colonies/RedSpotObservatory';
import {AppliedScience} from '../../src/server/cards/prelude2/AppliedScience';
import {SoilBacteria} from '../../src/server/cards/prelude2/SoilBacteria';
import {TopsoilContract} from '../../src/server/cards/promo/TopsoilContract';
import {UNMI_VETO_ID} from '../../src/server/parliament/resolutions/reds/UnmiVeto';
import {seatEnacted} from '../parliament/parliamentArrange';
import {HugeAsteroid} from '../../src/server/cards/prelude/HugeAsteroid';
import {Manutech} from '../../src/server/cards/venusNext/Manutech';
import {PharmacyUnion} from '../../src/server/cards/promo/PharmacyUnion';
import {TechnologyDemonstration} from '../../src/server/cards/base/TechnologyDemonstration';
import {IndustrialMicrobes} from '../../src/server/cards/base/IndustrialMicrobes';
import {Moss} from '../../src/server/cards/base/Moss';
import {FocusedOrganization} from '../../src/server/cards/prelude2/FocusedOrganization';
import {Recyclon} from '../../src/server/cards/promo/Recyclon';
import {SaturnSurfing} from '../../src/server/cards/promo/SaturnSurfing';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {actionPreview} from '../../src/server/models/actionPreview';
import {effectForecastForAction, effectForecastForPlay} from '../../src/server/models/effectForecast';
import {IGame} from '../../src/server/IGame';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {maxOutOceans, runAllActions, setOxygenLevel, setTemperature} from '../TestingUtils';

/*
 * WHAT A CARD PROMISES, WHAT IT PAYS, AND WHAT THE RECORD SAYS IT PAID — the defects the engine fuzz's chip judge
 * (`tests/fuzz/chipsArePaid.ts`) named in its first night, each on the smallest real table that shows it.
 */
describe('the chips, the payout and the record are one number', () => {
  let game: IGame;
  let player: TestPlayer;
  beforeEach(() => {
    [game, player] = testGame(2, {preludeExtension: true, prelude2Expansion: true, venusNextExtension: true});
    game.phase = Phase.ACTION;
    player.popWaitingFor();
    player.megaCredits = 100;
  });

  /** One action of the player's, as the menu runs it — its root, and every event of its chain after `answers`. */
  function chainOf(run: () => void, answers: ReadonlyArray<object> = []): Array<GameEvent> {
    const seen = game.events.events.length;
    run();
    runAllActions(game);
    for (const answer of answers) {
      player.process(answer as never);
      runAllActions(game);
    }
    const fresh = game.events.events.slice(seen);
    const root = fresh.find((event) => event.type === 'action');
    return fresh.filter((event) => event.correlationId === root?.correlationId);
  }
  const act = (card: ICard) => () => {
    player.setWaitingFor(player.playActionCard());
    player.process({type: 'card', cards: [card.name]});
  };
  const stockOf = (events: ReadonlyArray<GameEvent>, unit: 'plants' | 'megacredits' | 'energy') =>
    events.filter((event) => event.type === 'resource-changed' && event.source?.kind === 'card').map((event) => event.impact.stock?.[unit] ?? 0).filter((n) => n !== 0);

  it('a chain of questions keeps its chain: the third answer of Focused Organization is on the card\'s record', () => {
    const card = new FocusedOrganization();
    player.playedCards.push(card);
    player.energy = 1;
    const [spare, other] = [new Moss(), new BusinessContacts()];
    player.cardsInHand.push(spare, other);
    const chain = chainOf(act(card), [
      {type: 'resource', resource: 'energy'}, {type: 'card', cards: [spare.name]}, {type: 'resource', resource: 'plants'},
    ]);
    expect(stockOf(chain, 'energy'), 'the first answer').deep.eq([-1]);
    expect(chain.some((event) => event.type === 'cards-drawn' && event.impact.cardsDrawn === 1), 'the second: the draw').is.true;
    expect(stockOf(chain, 'plants'), 'the third: the gain').deep.eq([1]);
  });

  it('a question an effect RETURNS is that effect\'s: Recyclon\'s production is Recyclon\'s, never the played card\'s', () => {
    const corporation = new Recyclon();
    corporation.resourceCount = 2;
    player.playedCards.push(corporation);
    const chain = chainOf(() => player.playCard(new IndustrialMicrobes()), [{type: 'or', index: 0, response: {type: 'option'}}]);
    const plants = chain.find((event) => event.impact.production?.plants === 1);
    expect(plants?.source).deep.include({card: CardName.RECYCLON});
    const marker = chain.find((event) => event.id === plants?.parentId);
    expect(marker?.type).eq('effect-triggered');
  });

  it('what a card demands of its own play is recorded: Moss\'s plant, and the floater Saturn Surfing spends', () => {
    maxOutOceans(player, 3);
    player.plants = 1;
    const moss = chainOf(() => player.playCard(new Moss()));
    expect(stockOf(moss, 'plants')).deep.eq([-1]);

    const surfing = new SaturnSurfing();
    surfing.resourceCount = 3;
    player.playedCards.push(surfing);
    const chain = chainOf(act(surfing));
    expect(chain.flatMap((event) => event.impact.cardResources ?? []).map((moved) => moved.amount)).deep.eq([-1]);
    expect(stockOf(chain, 'megacredits'), 'counted before the floater leaves').deep.eq([3]);
  });

  it('a look says what it keeps: Business Contacts turns over four and takes two', () => {
    const draw = cardPlayPreview(player, new BusinessContacts()).branches[0].effects.find((effect) => effect.icon === 'cards');
    expect(draw).deep.include({amount: 2, look: {revealed: 4, keep: 2}});
  });

  it('a Venus step past 30 % of a 33 % track is one step of 1 %, and carries its rating', () => {
    const chip = (current: number, resulting: number) => ({direction: 'gain' as const, icon: 'venus', amount: resulting - current, current, resulting});
    expect(impliedRatingOf(chip(28, 30))?.amount).eq(1);
    expect(impliedRatingOf(chip(30, 31))?.amount).eq(1);
    expect(impliedRatingOf(chip(28, 31))?.amount).eq(2);
    expect(impliedRatingOf(chip(30, 30)), 'the ceiling: no step').is.undefined;
  });

  it('oxygen\'s 8 % degree is told with the rating it pays', () => {
    setOxygenLevel(game, 7);
    const facts = effectForecastForAction(player, new SaturnSurfing(), {
      card: CardName.SATURN_SURFING, isCorporation: false, kind: 'bespoke', branches: [{
        index: -1, title: '', available: true, renderKeys: [], steps: [],
        effects: [{direction: 'gain', icon: 'oxygen', amount: 1, current: 7, resulting: 8}],
      }],
    }).facts;
    const degree = facts.find((fact) => fact.id.endsWith('oxygen-temperature-bonus'));
    expect(degree?.effects.map((effect) => effect.icon)).deep.eq(['temperature', 'tr']);
    const before = {rating: player.terraformRating, temperature: game.getTemperature()};
    game.increaseOxygenLevel(player, 1);
    runAllActions(game);
    expect(game.getTemperature()).eq(before.temperature + 2);
    expect(player.terraformRating - before.rating, 'the oxygen step and the degree').eq(2);
  });

  it('an ocean is promised only where one will be placed: on a full board Aquifer Pumping names the skip, and no rating', () => {
    const card = new AquiferPumping();
    player.playedCards.push(card);
    const branchOf = () => actionPreview(player, card).branches[0];
    expect(branchOf().steps.map((step) => step.kind)).include('boardPlacement');
    maxOutOceans(player);
    expect(branchOf().steps.map((step) => step.kind), 'no cell to choose').not.include('boardPlacement');
    expect(branchOf().steps.some((step) => step.kind === 'note' && step.skipped !== undefined), 'the loss is named').is.true;
    expect(branchOf().effects.filter((effect) => effect.icon === 'tr')).deep.eq([]);
  });

  describe('what the table answers', () => {
    const factsOf = (card: ICard) => effectForecastForPlay(player, card, cardPlayPreview(player, card)).facts;
    const unitsOf = (facts: ReadonlyArray<EffectForecastFact>, source: string, icon: string) =>
      facts.filter((fact) => fact.source.name === source && fact.certainty === 'exact').flatMap((fact) => fact.effects).filter((effect) => effect.icon === icon)
        .reduce((sum, effect) => sum + (effect.direction === 'gain' ? effect.amount : -effect.amount), 0);

    it('a bonus step\'s production is answered once: Manutech pays one heat for the −24 °C step', () => {
      player.playedCards.push(new Manutech());
      setTemperature(game, -30);
      const asteroid = new HugeAsteroid();
      expect(unitsOf(factsOf(asteroid), CardName.MANUTECH, 'heat')).eq(1);
      const before = player.heat;
      player.playCard(asteroid);
      runAllActions(game);
      expect(player.heat - before).eq(1);
    });

    it('a rating the table pays is a rating: Pharmacy Union\'s step brings the Greens\' two M€', () => {
      [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
      game.phase = Phase.ACTION;
      player.popWaitingFor();
      player.megaCredits = 20;
      const union = new PharmacyUnion();
      union.resourceCount = 2;
      player.playedCards.push(union);
      const demonstration = new TechnologyDemonstration();
      expect(unitsOf(factsOf(demonstration), CardName.PHARMACY_UNION, 'tr')).eq(1);
      expect(unitsOf(factsOf(demonstration), PartyName.GREENS, 'megacredits')).eq(2);
      player.playCard(demonstration);
      runAllActions(game);
      expect(player.megaCredits).eq(22);
    });

    it('a corporation\'s own tags cost the M€ it starts with: Pharmacy Union loses eight at its play', () => {
      player.megaCredits = 0;
      expect(unitsOf(factsOf(new PharmacyUnion()), CardName.PHARMACY_UNION, 'megacredits')).eq(-8);
    });

    it('«up to 4 M€» comes out of what the price leaves: nine M€, Topsoil Contract for eight — Pharmacy Union takes one', () => {
      player.playedCards.push(new PharmacyUnion());
      player.megaCredits = 9;
      const contract = new TopsoilContract();
      player.cardsInHand.push(contract);
      expect(unitsOf(factsOf(contract), CardName.PHARMACY_UNION, 'megacredits')).eq(-1);
      player.steel = 5;
      expect(unitsOf(factsOf(contract), CardName.PHARMACY_UNION, 'megacredits'), 'steel pays nothing of a card without a building tag').eq(-1);
      player.steel = 0;
      player.playCard(contract, {...Payment.EMPTY, megacredits: 8});
      runAllActions(game);
      expect(player.megaCredits).eq(0);
    });

    it('the cards a play draws are in hand when Mars University asks: its last card, and still no skip', () => {
      player.playedCards.push(new MarsUniversity());
      const observatory = new RedSpotObservatory();
      player.cardsInHand.push(observatory);
      const line = (card: ICard) => factsOf(card).find((fact) => fact.source.name === CardName.MARS_UNIVERSITY);
      expect(line(observatory)?.certainty).eq('asks');
      player.cardsInHand.pop();
      const demonstration = new TechnologyDemonstration();
      player.cardsInHand.push(demonstration);
      expect(line(demonstration)?.certainty, 'two cards drawn').eq('asks');
      player.cardsInHand.pop();
      // (…and a draw no `behavior` declares — Io Sulphur Research's own.)
      const sulphur = new IoSulphurResearch();
      player.cardsInHand.push(sulphur);
      expect(line(sulphur)?.certainty, 'one card drawn by the card\'s own hand').eq('asks');
      player.cardsInHand.pop();
      const guild = new InventorsGuild();
      player.cardsInHand.push(guild);
      expect(line(guild)?.certainty, 'a play that draws nothing leaves an empty hand').eq('skipped');
    });

    it('a copied prelude is not played and takes nothing onto itself: Double Down\'s copy says so', () => {
      const [science, bacteria] = [new AppliedScience(), new SoilBacteria()];
      const units = (card: ICard) => cardPlayPreview(player, card).branches[0].effects.filter((effect) => effect.note === 'on this card').length;
      expect(units(science), 'played for the first time').eq(1);
      expect(unitsOf(factsOf(bacteria), CardName.SOIL_BACTERIA, 'plants')).eq(1);
      player.playedCards.push(science, bacteria);
      game.inDoubleDown = true;
      expect(units(science)).eq(0);
      const lost = cardPlayPreview(player, science).branches[0].steps.find((step) => step.kind === 'note' && step.skipped !== undefined);
      expect(lost?.kind === 'note' ? lost.skipped?.effect?.amount : undefined, 'the six that will not come are named').eq(6);
      expect(factsOf(bacteria).filter((fact) => fact.source.name === CardName.SOIL_BACTERIA), 'nobody answers a copy').deep.eq([]);
    });

    it('under UNMI\'s veto the step that levels with the top is gained, and the track\'s degree behind it is not', () => {
      let other: TestPlayer;
      [game, player, other] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
      game.phase = Phase.ACTION;
      player.popWaitingFor();
      seatEnacted(game.parliament!, UNMI_VETO_ID);
      const works = new Ironworks();
      player.playedCards.push(works);
      setOxygenLevel(game, 7);
      const degreeAt = (behind: number) => {
        player.energy = 4;
        other.setTerraformRating(player.terraformRating + behind);
        const preview = actionPreview(player, works);
        return effectForecastForAction(player, works, preview).facts.find((fact) => fact.id.endsWith('oxygen-temperature-bonus'))?.effects.map((effect) => effect.icon);
      };
      expect(degreeAt(2)).deep.eq(['temperature', 'tr']);
      expect(degreeAt(1)).deep.eq(['temperature']);
      const before = player.terraformRating;
      works.action(player);
      runAllActions(game);
      expect([player.terraformRating - before, game.getOxygenLevel(), game.getTemperature()]).deep.eq([1, 8, -28]);
    });
  });
});
