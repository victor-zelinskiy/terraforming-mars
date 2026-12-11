import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {Phase} from '../../src/common/Phase';
import {GameEvent} from '../../src/common/events/GameEvent';
import {ICard} from '../../src/server/cards/ICard';
import {impliedRatingOf} from '../../src/server/cards/actionPreviews';
import {BusinessContacts} from '../../src/server/cards/base/BusinessContacts';
import {IndustrialMicrobes} from '../../src/server/cards/base/IndustrialMicrobes';
import {Moss} from '../../src/server/cards/base/Moss';
import {FocusedOrganization} from '../../src/server/cards/prelude2/FocusedOrganization';
import {Recyclon} from '../../src/server/cards/promo/Recyclon';
import {SaturnSurfing} from '../../src/server/cards/promo/SaturnSurfing';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {effectForecastForAction} from '../../src/server/models/effectForecast';
import {IGame} from '../../src/server/IGame';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {maxOutOceans, runAllActions, setOxygenLevel} from '../TestingUtils';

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
});
