import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {CardType} from '../../src/common/cards/CardType';
import {Tag} from '../../src/common/cards/Tag';
import {SPENDABLE_CARD_RESOURCES} from '../../src/common/inputs/Spendable';
import {Units} from '../../src/common/Units';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {newCard} from '../../src/server/createCard';
import {accumulatedVp, resourceScoring} from '@/client/components/additionalResources/additionalResources';
import {expendableProduction, PRODUCTION_UNITS} from '@/client/console/consoleProductionLoss';
import {CONTEXT_FOR_CARD_UNIT, RailMcContext} from '@/client/console/railValueModel';
import {fakeCard} from '../TestingUtils';
import {testGame} from '../TestGame';

/**
 * WHERE A SCREEN COUNTS «AS THE SERVER DOES», THE SERVER IS ASKED. A mirror whose comment names the rule and whose spec
 * never calls it is a claim, not a check: the award's page projected «faithfully» and paid nobody at 0 : 0, where the
 * server pays five points to each (`awardVpProjection.spec.ts`). Every other mirror of the client's stands here.
 */
describe('The client\'s mirrors of the server\'s rules', () => {
  it('the points a card has gathered from what lies on it — every card that scores its own resources, 0 … 12 of them', () => {
    const asked: Array<string> = [];
    const apart: Array<string> = [];
    for (const name of Object.values(CardName)) {
      const card = resourceScoring(name) === undefined ? undefined : newCard(name);
      if (card === undefined) {
        continue;
      }
      asked.push(name);
      const [/* game */, player] = testGame(2);
      player.playedCards.push(card as IProjectCard);
      for (let amount = 0; amount <= 12; amount++) {
        card.resourceCount = amount;
        const paid = card.getVictoryPoints(player);
        if (paid !== accumulatedVp(name, amount)) {
          apart.push(`${name} × ${amount}: the screen says ${accumulatedVp(name, amount)}, the server counts ${paid}`);
        }
      }
    }
    expect(asked.length, 'the premise: the corpus of scorers').to.be.greaterThan(40);
    expect(apart).to.deep.eq([]);
  });

  it('how much production may be given up — every pool, from its floor up', () => {
    const [/* game */, player] = testGame(2);
    for (const unit of PRODUCTION_UNITS) {
      for (let current = unit === 'megacredits' ? -5 : 0; current <= 6; current++) {
        player.production.override({...Units.EMPTY, [unit]: current});
        const offered = expendableProduction(unit, current);
        const takes = (n: number) => player.production.canAdjust({...Units.EMPTY, [unit]: -n});
        expect([takes(offered), takes(offered + 1)], `${unit} at ${current}: ${offered} is the most`).to.deep.eq([true, false]);
      }
    }
  });

  it('where a card\'s own resource is legal tender — every unit against cards of every tag and the standard projects', () => {
    const admits: Readonly<Record<RailMcContext, (card: IProjectCard) => boolean>> = {
      'building': (c) => c.tags.includes(Tag.BUILDING),
      'space': (c) => c.tags.includes(Tag.SPACE),
      'non-space-ltf': (c) => !c.tags.includes(Tag.SPACE),
      'any-card': () => true,
      'plant': (c) => c.tags.includes(Tag.PLANT),
      'plant-or-greenery': (c) => c.tags.includes(Tag.PLANT) || c.name === CardName.GREENERY_STANDARD_PROJECT,
      'venus': (c) => c.tags.includes(Tag.VENUS),
      'moon': (c) => c.tags.includes(Tag.MOON),
      'city-or-space': (c) => c.tags.includes(Tag.CITY) || c.tags.includes(Tag.SPACE),
      'building-or-city': (c) => c.tags.includes(Tag.BUILDING) || c.tags.includes(Tag.CITY),
      'science': (c) => c.tags.includes(Tag.SCIENCE),
      'standard-project': (c) => c.type === CardType.STANDARD_PROJECT,
      'aquifer-asteroid': (c) => c.name === CardName.AQUIFER_STANDARD_PROJECT || c.name === CardName.ASTEROID_STANDARD_PROJECT,
    };
    const cards = [
      ...Object.values(Tag).map((tag) => fakeCard({name: `a ${tag} card` as CardName, tags: [tag]})),
      ...[CardName.GREENERY_STANDARD_PROJECT, CardName.AQUIFER_STANDARD_PROJECT, CardName.ASTEROID_STANDARD_PROJECT, CardName.CITY_STANDARD_PROJECT]
        .map((name) => fakeCard({name, type: CardType.STANDARD_PROJECT, tags: []})),
    ];
    const [/* game */, player] = testGame(2);
    const apart: Array<string> = [];
    for (const unit of SPENDABLE_CARD_RESOURCES) {
      for (const card of cards) {
        const server = player.paymentOptionsForCard(card)[unit] === true;
        const screen = admits[CONTEXT_FOR_CARD_UNIT[unit]](card);
        if (server !== screen) {
          apart.push(`${unit} for ${card.name}: the screen says ${screen}, the server ${server}`);
        }
      }
    }
    expect(apart).to.deep.eq([]);
  });
});
