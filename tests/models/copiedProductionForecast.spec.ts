import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {EffectForecastFact} from '../../src/common/models/EffectForecastModel';
import {PartyName} from '../../src/common/turmoil/PartyName';
import {Phase} from '../../src/common/Phase';
import {Resource} from '../../src/common/Resource';
import {Units} from '../../src/common/Units';
import {cast} from '../../src/common/utils/utils';
import {forecastWithPicks} from '../../src/client/console/effectForecastModel';
import {ICard} from '../../src/server/cards/ICard';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {MoholeArea} from '../../src/server/cards/base/MoholeArea';
import {NoctisFarming} from '../../src/server/cards/base/NoctisFarming';
import {RoboticWorkforce} from '../../src/server/cards/base/RoboticWorkforce';
import {StripMine} from '../../src/server/cards/base/StripMine';
import {SpinoffDepartment} from '../../src/server/cards/colonies/SpinoffDepartment';
import {DevelopmentManager} from '../../src/server/cards/delta/DevelopmentManager';
import {CyberiaSystems} from '../../src/server/cards/promo/CyberiaSystems';
import {Manutech} from '../../src/server/cards/venusNext/Manutech';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {effectForecastForPlay} from '../../src/server/models/effectForecast';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {runAllActions} from '../TestingUtils';

/*
 * A COPIED PRODUCTION IS ANSWERED LIKE THE PLAY'S OWN (#547 — the bottle's game 358000): Robotic Workforce copied Spin-off Department, two M€ steps at once, and
 * Development Manager paid 2 M€ for them. The pick is made in the composer, so the forecast held no word of it: the sheet said «−9», the purse lost seven.
 * Here each candidate is copied for real, and what its pick says must be what moved.
 */
describe('the forecast of a pick that copies a production', () => {
  type Rows = Record<string, number>;
  const rowsOf = (p: TestPlayer): Rows => Object.fromEntries(Units.keys.flatMap((key) => [[`stock:${key}`, p.stock.get(key as Resource)], [`production:${key}`, p.production[key]]]));
  const moved = (before: Rows, after: Rows): Rows => Object.fromEntries(Object.entries(after).map(([row, n]) => [row, n - before[row]]).filter(([, n]) => n !== 0));
  const told = (box: Partial<Units>, facts: ReadonlyArray<EffectForecastFact>): Rows => {
    const out: Rows = {};
    const add = (row: string, n: number) => {
      out[row] = (out[row] ?? 0) + n;
    };
    Units.keys.forEach((key) => add(`production:${key}`, box[key] ?? 0));
    facts.filter((f) => f.recipient.kind === 'you' && f.certainty === 'exact').flatMap((f) => f.effects)
      .forEach((e) => add(`${e.note === 'production' ? 'production' : 'stock'}:${e.icon}`, e.direction === 'gain' ? e.amount : -e.amount));
    return Object.fromEntries(Object.entries(out).filter(([, n]) => n !== 0));
  };

  function table(...cards: Array<ICard>): TestPlayer {
    const [game, player] = testGame(2, {coloniesExtension: true});
    game.phase = Phase.ACTION;
    player.playedCards.push(...(cards as Array<IProjectCard>));
    player.production.override({energy: 4});
    return player;
  }

  /** The copies named, in order, for real: what moved beside the card's own price. */
  function copy(player: TestPlayer, card: IProjectCard, picks: ReadonlyArray<CardName>): Rows {
    const before = rowsOf(player);
    player.playCard(card);
    runAllActions(player.game);
    for (const name of picks) {
      const ask = cast(player.popWaitingFor(), SelectCard<ICard>);
      player.defer(ask.cb([ask.cards.find((c) => c.name === name)!]));
      runAllActions(player.game);
    }
    return moved(before, rowsOf(player));
  }

  for (const reactor of [() => new DevelopmentManager(), () => new Manutech()]) {
    for (const target of [CardName.SPINOFF_DEPARTMENT, CardName.STRIP_MINE, CardName.NOCTIS_FARMING]) {
      it(`Robotic Workforce on ${target}, ${reactor().name} on the table`, () => {
        const player = table(new SpinoffDepartment(), new StripMine(), new NoctisFarming(), reactor());
        const card = new RoboticWorkforce();
        const preview = cardPlayPreview(player, card);
        const forecast = effectForecastForPlay(player, card, preview);
        expect(forecast.facts.filter((f) => f.source.name === reactor().name), 'before the pick nothing is said of it').deep.eq([]);
        const step = preview.branches[0].steps[0];
        const box = step.kind === 'input' ? step.copyProductionBox?.[target] : undefined;
        const picked = forecastWithPicks(forecast, 0, () => target)!.facts;
        expect(told(box!, picked)).deep.eq(copy(player, card, [target]));
      });
    }
  }

  it('the facts of two picks of one play stand apart, each by its own step', () => {
    const player = table(new SpinoffDepartment(), new StripMine(), new DevelopmentManager());
    const card = new CyberiaSystems();
    const preview = cardPlayPreview(player, card);
    const forecast = effectForecastForPlay(player, card, preview);
    const picks = [CardName.SPINOFF_DEPARTMENT, CardName.STRIP_MINE];
    const facts = forecastWithPicks(forecast, 0, (step) => picks[step])!.facts;
    const paid = facts.filter((f) => f.source.name === CardName.DEVELOPMENT_MANAGER);
    expect(paid, 'two M€ steps, two steel steps').has.lengthOf(2);
    expect(new Set(facts.map((f) => f.id)).size, 'every fact has its own id').eq(facts.length);
    expect(forecastWithPicks(forecast, 1, (step) => picks[step]), 'another option\'s picks are not this one\'s').eq(forecast);
  });

  it('a party answers the copied box too: the ruling Greens raise the M€ production with a heat step, and Manutech pays for that step', () => {
    const [game, player] = testGame(2, {coloniesExtension: true, turmoilReduxExpansion: true});
    game.phase = Phase.ACTION;
    expect(game.parliament!.rulingParty(), 'a fresh Redux table').eq(PartyName.GREENS);
    player.playedCards.push(new MoholeArea(), new Manutech() as unknown as IProjectCard);
    const card = new RoboticWorkforce();
    const preview = cardPlayPreview(player, card);
    const step = preview.branches[0].steps[0];
    const box = step.kind === 'input' ? step.copyProductionBox?.[CardName.MOHOLE_AREA] : undefined;
    const facts = forecastWithPicks(effectForecastForPlay(player, card, preview), 0, () => CardName.MOHOLE_AREA)!.facts;
    expect(facts.some((f) => f.source.kind === 'party'), 'premise: the party answers').eq(true);
    expect(told(box!, facts)).deep.eq(copy(player, card, [CardName.MOHOLE_AREA]));
  });
});
