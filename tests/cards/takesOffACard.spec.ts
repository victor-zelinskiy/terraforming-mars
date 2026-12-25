import {expect} from 'chai';
import {ALL_MODULE_MANIFESTS} from '../../src/server/cards/AllManifests';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {newProjectCard} from '../../src/server/createCard';
import {InputError} from '../../src/server/inputs/InputError';
import {SelectProjectCardToPlay} from '../../src/server/inputs/SelectProjectCardToPlay';
import {cardPlayPreview} from '../../src/server/models/cardPlayPreview';
import {unplayableReasons} from '../../src/server/models/unplayableReasons';
import {CardName} from '../../src/common/cards/CardName';
import {PREMIUM_SCOPE_MODULES} from '../../src/common/cards/premiumScope';
import {DEFAULT_PAYMENT_VALUES, Payment} from '../../src/common/inputs/Payment';
import {CARD_FOR_SPENDABLE_RESOURCE, SPENDABLE_CARD_RESOURCES, SpendableCardResource} from '../../src/common/inputs/Spendable';
import {ICard} from '../../src/server/cards/ICard';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';

/**
 * A PLAY THAT TAKES A RESOURCE OFF A CARD, PAID FOR WITH THAT VERY RESOURCE (#484: the Autopilot's player game 278005).
 *
 * Stratospheric Birds takes a floater off a card, and Dirigibles' floaters pay for it. With Dirigibles the only holder the
 * play sheet offered all of them, the server refused the payment, and the lit verb was pressed five times in a row.
 * Scientific Breakthrough beside Supercomputer was worse: the server took the payment, and the removal found nothing.
 *
 * ONE declaration on the card (`takesOffACard`), read by the gate, by the payment the page offers and by the payment the
 * server takes. The first test finds the cards that must carry it: nobody keeps a list.
 */
const UNITS: ReadonlyArray<SpendableCardResource> = SPENDABLE_CARD_RESOURCES;

function bankOf(unit: SpendableCardResource, held: number): ICard | undefined {
  const bank = newProjectCard(CARD_FOR_SPENDABLE_RESOURCE[unit]);
  if (bank !== undefined) {
    bank.resourceCount = held;
  }
  return bank;
}

function seat(...played: ReadonlyArray<ICard>): TestPlayer {
  const [, player] = testGame(2, {venusNextExtension: true, promoCardsOption: true, turmoilReduxExpansion: true, coloniesExtension: true});
  player.popWaitingFor();
  player.playedCards.push(...played);
  return player;
}

/** What the play's sheet takes off `bank`, by its own steps. */
function takenOff(player: TestPlayer, card: IProjectCard, bank: ICard): number {
  const steps = cardPlayPreview(player, card).branches.flatMap((branch) => branch.steps);
  return Math.max(0, ...steps.map((step) =>
    step.kind === 'input' && step.input.type === 'card' && (step.input as {cards: ReadonlyArray<{name: CardName}>}).cards.some((c) => c.name === bank.name) ?
      -(step.amount ?? 0) : 0));
}

describe('a play that takes a resource off a card, paid for with that very resource', () => {
  it('every card of the scope whose sheet takes off a card that can pay for it declares so', function() {
    // eslint-disable-next-line no-invalid-this
    this.timeout(120_000); // (every project card of the scope, previewed beside each card that can pay for it)
    const found: Array<string> = [];
    const wrong: Array<string> = [];
    for (const manifest of ALL_MODULE_MANIFESTS.filter((m) => PREMIUM_SCOPE_MODULES.includes(m.module))) {
      for (const name of Object.keys(manifest.projectCards) as Array<CardName>) {
        for (const unit of UNITS) {
          const bank = bankOf(unit, 6);
          const card = newProjectCard(name);
          if (bank === undefined || card === undefined || bank.name === name) {
            continue;
          }
          const player = seat(bank);
          if (player.paymentOptionsForCard(card)[unit] !== true) {
            continue;
          }
          const taken = takenOff(player, card, bank);
          if (taken === 0) {
            continue;
          }
          found.push(`${name} · ${unit}`);
          if (card.takesOffACard?.resource !== bank.resourceType || card.takesOffACard?.count !== taken) {
            wrong.push(`${name}: its sheet takes ${taken} off ${bank.name}, and it declares ${JSON.stringify(card.takesOffACard)}`);
          }
        }
      }
    }
    expect(wrong).to.deep.eq([]);
    expect(found.sort()).to.deep.eq([
      `${CardName.SCIENTIFIC_BREAKTHROUGH} · supercomputerData`,
      `${CardName.SOIL_ENRICHMENT} · microbes`,
      `${CardName.STRATOSPHERIC_BIRDS} · floaters`,
    ]);
  });

  for (const [name, unit, other] of [
    [CardName.STRATOSPHERIC_BIRDS, 'floaters', CardName.EXTRACTOR_BALLOONS],
    [CardName.SOIL_ENRICHMENT, 'microbes', CardName.TARDIGRADES],
    [CardName.SCIENTIFIC_BREAKTHROUGH, 'supercomputerData', CardName.MARTIAN_CENSUS],
  ] as ReadonlyArray<[CardName, SpendableCardResource, CardName]>) {
    describe(name, () => {
      const play = () => {
        const card = newProjectCard(name)! as IProjectCard & {bespokeCanPlay(player: TestPlayer): boolean};
        // (Its board and party requirements are other tests' subject; the price is this one's.)
        card.canPlay = (player: TestPlayer) => card.bespokeCanPlay(player);
        return card;
      };
      const rate = DEFAULT_PAYMENT_VALUES[unit];

      it('the only holder keeps what the play takes: the offer says so, the server takes that payment and refuses one more', () => {
        const bank = bankOf(unit, 3)!;
        const player = seat(bank);
        player.megaCredits = 50;
        const card = play();
        const kept = card.takesOffACard!.count;
        expect(player.keptOnCards(card)).to.deep.eq({[unit]: kept});
        const offer = new SelectProjectCardToPlay(player, [card]);
        expect(offer.toModel(player).cards[0].keptOnCards, 'said to the page').to.deep.eq({[unit]: kept});
        const cost = player.getCardCost(card);
        const pay = (units: number): Payment => ({...Payment.EMPTY, [unit]: units, megacredits: Math.max(0, cost - units * rate)});
        expect(() => offer.payAndPlay(card, pay(3 - kept + 1))).to.throw(InputError, /^Cannot spend all /);
        expect(bank.resourceCount, 'nothing was taken').to.eq(3);
        offer.payAndPlay(card, pay(3 - kept));
        expect(bank.resourceCount, 'the play finds what it takes').to.eq(kept);
      });

      it('…and the gate counts the same: money short by the unit the play takes is no play, and says how much is missing', () => {
        const bank = bankOf(unit, card3().count)!;
        const player = seat(bank);
        const card = play();
        player.megaCredits = player.getCardCost(card) - 1;
        expect(player.canPlay(card)).to.eq(false);
        expect(player.affordabilityDeficit(card)).to.eq(1);
        expect(JSON.stringify(unplayableReasons(player, card)), 'the hand says why').to.match(/more M€/);
        player.megaCredits++;
        expect(player.canPlay(card)).to.eq(true);
      });

      it('another holder can give it: nothing is kept', () => {
        const second = newProjectCard(other)!;
        second.resourceCount = card3().count;
        const player = seat(bankOf(unit, 3)!, second);
        const card = play();
        expect(player.keptOnCards(card)).to.deep.eq({});
        expect(new SelectProjectCardToPlay(player, [card]).toModel(player).cards[0].keptOnCards).to.eq(undefined);
      });

      const card3 = () => newProjectCard(name)!.takesOffACard!;
    });
  }

  it('a card that takes nothing keeps nothing', () => {
    const player = seat(bankOf('floaters', 3)!);
    expect(player.keptOnCards(newProjectCard(CardName.DEUTERIUM_EXPORT)!)).to.deep.eq({});
  });
});
