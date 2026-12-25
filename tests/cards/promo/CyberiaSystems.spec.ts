import {expect} from 'chai';
import {CyberiaSystems} from '../../../src/server/cards/promo/CyberiaSystems';
import {Mine} from '../../../src/server/cards/base/Mine';
import {NoctisFarming} from '../../../src/server/cards/base/NoctisFarming';
import {DomedCrater} from '../../../src/server/cards/base/DomedCrater';
import {FueledGenerators} from '../../../src/server/cards/base/FueledGenerators';
import {MarsUniversity} from '../../../src/server/cards/base/MarsUniversity';
import {SolarWindPower} from '../../../src/server/cards/base/SolarWindPower';
import {UrbanizedArea} from '../../../src/server/cards/base/UrbanizedArea';
import {ICard} from '../../../src/server/cards/ICard';
import {IGame} from '../../../src/server/IGame';
import {SelectCard} from '../../../src/server/inputs/SelectCard';
import {TestPlayer} from '../../TestPlayer';
import {testGame} from '../../TestGame';
import {cast, toName} from '../../../src/common/utils/utils';
import {runAllActions} from '../../TestingUtils';
import {Units} from '../../../src/common/Units';
import {ActionPreviewStep} from '../../../src/common/models/ActionPreviewModel';

describe('CyberiaSystems', () => {
  let card: CyberiaSystems;
  let player: TestPlayer;
  let game: IGame;

  beforeEach(() => {
    card = new CyberiaSystems();
    [game, player] = testGame(1);
  });

  it('Cannot play without two building cards', () => {
    expect(card.canPlay(player)).is.false;

    player.playedCards.push(new Mine());
    expect(card.canPlay(player)).is.false;

    player.playedCards.push(new NoctisFarming());
    expect(card.canPlay(player)).is.true;
  });

  it('Building tag without production does not count', () => {
    player.playedCards.push(new Mine(), new MarsUniversity());
    expect(card.canPlay(player)).is.false;
  });

  it('Production without building tag does not count', () => {
    player.playedCards.push(new Mine(), new SolarWindPower());
    expect(card.canPlay(player)).is.false;
  });

  it('Should play - copies two cards', () => {
    const mine = new Mine();
    const noctisFarming = new NoctisFarming();
    player.playedCards.push(mine, noctisFarming);

    cast(card.play(player), undefined);
    // +1 steel from the card itself.
    expect(player.production.steel).to.eq(1);

    runAllActions(game);
    const firstSelectCard = cast(player.popWaitingFor(), SelectCard);
    expect(firstSelectCard.cards.map(toName)).to.have.members([mine.name, noctisFarming.name]);
    firstSelectCard.cb([mine]);

    runAllActions(game);
    const secondSelectCard = cast(player.popWaitingFor(), SelectCard);
    expect(secondSelectCard.cards.map(toName)).to.deep.eq([noctisFarming.name]);
    secondSelectCard.cb([noctisFarming]);

    // +1 steel (card) + 1 steel (Mine copy) = 2; +1 M€ (Noctis Farming copy).
    expect(player.production.steel).to.eq(2);
    expect(player.production.megacredits).to.eq(1);
  });

  it('Cannot select Urbanized Area without energy production to spend', () => {
    const mine = new Mine();
    const noctisFarming = new NoctisFarming();
    const urbanizedArea = new UrbanizedArea();
    player.playedCards.push(mine, noctisFarming, urbanizedArea);
    expect(player.production.energy).to.eq(0);

    cast(card.play(player), undefined);
    runAllActions(game);

    const selectCard = cast(player.popWaitingFor(), SelectCard);
    expect(selectCard.cards.map(toName)).to.not.include(urbanizedArea.name);
    expect(selectCard.cards.map(toName)).to.have.members([mine.name, noctisFarming.name]);
  });

  it('Can select Urbanized Area with energy production; both energy and M€ are copied', () => {
    const mine = new Mine();
    const urbanizedArea = new UrbanizedArea();
    player.playedCards.push(mine, urbanizedArea);
    player.production.override({energy: 1});

    cast(card.play(player), undefined);
    runAllActions(game);

    const selectCard = cast(player.popWaitingFor(), SelectCard);
    expect(selectCard.cards.map(toName)).to.have.members([mine.name, urbanizedArea.name]);
    selectCard.cb([urbanizedArea]);

    expect(player.production.energy).to.eq(0);
    expect(player.production.megacredits).to.eq(2);
  });

  it('cardPlayPreview: each step carries the server-computed copied production per candidate', () => {
    const mine = new Mine();
    const noctisFarming = new NoctisFarming();
    const urbanizedArea = new UrbanizedArea();
    player.production.override({energy: 1}); // makes Urbanized Area applicable
    player.playedCards.push(mine, noctisFarming, urbanizedArea);

    const branch = card.cardPlayPreview(player).branches[0];
    const inputs = branch.steps.filter((s): s is ActionPreviewStep & {kind: 'input'} => s.kind === 'input');
    expect(inputs).has.length(2);

    const box = inputs[0].copyProductionBox as Partial<Record<string, Units>> | undefined;
    expect(box, 'copyProductionBox map present').is.not.undefined;
    // Declarative production (computed from behavior.production).
    expect(box![mine.name]).to.include({steel: 1});
    expect(box![noctisFarming.name]).to.include({megacredits: 1});
    // Urbanized Area copies via a BESPOKE productionBox() method — the old
    // client-manifest field would MISS this; the server computes it authoritatively.
    expect(box![urbanizedArea.name]).to.include({energy: -1});
    expect(box![urbanizedArea.name]!.megacredits).to.be.greaterThan(0);
    // The second step's map de-dupes nothing yet (candidate set built the same way).
    expect(inputs[1].copyProductionBox).is.not.undefined;
  });

  /*
   * THE FIRST COPY MOVES THE PRODUCTION THE SECOND IS JUDGED BY (#464 · #465 — the autopilot's game 276004): the preview
   * offered one list twice, read before either copy, and the second pick of a pair the live play refuses was asked again
   * after the press.
   */
  describe('the second copy is judged after the first one', () => {
    type CardStep = ActionPreviewStep & {kind: 'input'};
    const steps = (): Array<CardStep> => card.cardPlayPreview(player).branches[0].steps.filter((s): s is CardStep => s.kind === 'input');
    const offered = (step: CardStep): Array<string> => (step.input as {cards: ReadonlyArray<{name: string}>}).cards.map((c) => c.name);
    /** The live picks of the same table: what the first prompt offers, and what the second does after `first`. */
    const livePicks = (first: ICard): {first: Array<string>, second: Array<string>} => {
      cast(card.play(player), undefined);
      runAllActions(game);
      const one = cast(player.popWaitingFor(), SelectCard);
      one.cb([first]);
      runAllActions(game);
      const two = cast(player.popWaitingFor(), SelectCard);
      return {first: one.cards.map(toName), second: two.cards.map(toName)};
    };

    it('a first box that TAKES the energy the second needs rules that second card out — in the preview as in the play', () => {
      const [mine, urbanized, crater] = [new Mine(), new UrbanizedArea(), new DomedCrater()];
      player.playedCards.push(mine, urbanized, crater);
      player.production.override({energy: 1});
      const [first, second] = steps();
      expect(offered(first)).to.have.members([mine.name, urbanized.name, crater.name]);
      expect(second.candidatesAfter).to.deep.equal({step: 0, byCard: {
        [mine.name]: [urbanized.name, crater.name], [urbanized.name]: [mine.name], [crater.name]: [mine.name],
      }});
      expect(livePicks(urbanized)).to.deep.equal({first: offered(first), second: [mine.name]});
    });

    it('a first box that BRINGS the energy lets the second be copied — the one order in which both can be', () => {
      const [generators, urbanized] = [new FueledGenerators(), new UrbanizedArea()];
      player.playedCards.push(generators, urbanized);
      expect(player.production.energy).to.equal(0);
      expect(card.canPlay(player)).to.equal(true);
      const [first, second] = steps();
      expect(offered(first), 'the city first would leave the energy below zero').to.deep.equal([generators.name]);
      expect(offered(second)).to.deep.equal([urbanized.name]);
      expect(livePicks(generators)).to.deep.equal({first: [generators.name], second: [urbanized.name]});
    });

    it('two boxes that cannot both be copied in any order: the card is not played, and says why', () => {
      player.playedCards.push(new UrbanizedArea(), new DomedCrater());
      player.production.override({energy: 1});
      expect(card.canPlay(player)).to.equal(false);
      expect(card.unplayableReason(player)?.type).to.equal('target');
    });
  });

  it('Cannot select Cyberia Systems as a copy target', () => {
    const mine = new Mine();
    const noctisFarming = new NoctisFarming();
    player.playedCards.push(mine, noctisFarming, card);

    cast(card.play(player), undefined);
    runAllActions(game);

    const selectCard = cast(player.popWaitingFor(), SelectCard);
    expect(selectCard.cards.map(toName)).to.not.include(card.name);
    expect(selectCard.cards.map(toName)).to.have.members([mine.name, noctisFarming.name]);
  });
});
