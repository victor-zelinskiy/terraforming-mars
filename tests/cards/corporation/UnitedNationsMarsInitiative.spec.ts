import {expect} from 'chai';
import {UnitedNationsMarsInitiative} from '../../../src/server/cards/corporation/UnitedNationsMarsInitiative';
import {IGame} from '../../../src/server/IGame';
import {TestPlayer} from '../../TestPlayer';
import {Helion} from '../../../src/server/cards/corporation/Helion';
import {churn, runAllActions} from '../../TestingUtils';
import {SelectPayment} from '../../../src/server/inputs/SelectPayment';
import {Payment} from '../../../src/common/inputs/Payment';
import {testGame} from '../../TestGame';
import {cast} from '../../../src/common/utils/utils';
import {addressVerdict} from '../../../src/common/inputs/preselectAddress';
import {actionPreview} from '../../../src/server/models/actionPreview';

describe('UnitedNationsMarsInitiative', () => {
  let card: UnitedNationsMarsInitiative;
  let player: TestPlayer;
  let game: IGame;

  beforeEach(() => {
    card = new UnitedNationsMarsInitiative();
    [game, player] = testGame(2);
    player.playedCards.push(card);
  });

  it('Can not act if TR was not raised', () => {
    player.megaCredits = 10;
    expect(card.canAct(player)).is.not.true;
  });

  it('Can not act if not enough MC', () => {
    player.setTerraformRating(21);
    player.megaCredits = 2;
    expect(card.canAct(player)).is.not.true;
  });

  it('Should act', () => {
    player.increaseTerraformRating();
    player.megaCredits = 3;
    expect(card.canAct(player)).is.true;

    card.action(player);
    runAllActions(game);
    expect(player.megaCredits).to.eq(0);
    expect(player.terraformRating).to.eq(22);
  });

  it('Helion + UNMI', () => {
    const helion = new Helion();
    helion.play(player);
    player.playedCards.push(helion);

    player.increaseTerraformRating();
    expect(player.terraformRating).to.eq(21);
    player.megaCredits = 2;
    expect(card.canAct(player)).is.false;
    player.heat = 1;
    expect(card.canAct(player)).is.true;

    // Setting a larger amount of heat just to make the test results more interesting
    player.heat = 5;

    const selectPayment = cast(churn(card.action(player), player), SelectPayment);
    selectPayment.cb({...Payment.EMPTY, megacredits: 1, heat: 2});
    expect(player.terraformRating).to.eq(22);
    expect(player.megaCredits).to.eq(1);
    expect(player.heat).to.eq(3);
  });

  it('the composer asks HOW to pay where the seat has a choice — the very question the action would ask (#426)', () => {
    player.increaseTerraformRating();
    player.megaCredits = 10;
    const flat = actionPreview(player, card).branches[0];
    expect(flat.steps, 'M€ alone: nothing to ask').is.empty;
    expect(flat.effects.map((effect) => [effect.icon, effect.direction, effect.amount])).to.deep.eq([['megacredits', 'cost', 3], ['tr', 'gain', 1]]);

    player.canUseHeatAsMegaCredits = true;
    player.heat = 5;
    const chosen = actionPreview(player, card).branches[0];
    expect(chosen.effects.map((effect) => effect.icon), 'the price is the widget\'s, not a chip').to.deep.eq(['tr']);
    const step = chosen.steps[0];
    const live = cast(churn(card.action(player), player), SelectPayment);
    expect(step.kind === 'input' && step.input.type === 'payment' && step.input.amount).to.eq(live.amount);
    expect(step.kind === 'input' && step.input.title).to.deep.eq(live.title);
    expect(step.kind === 'input' && step.for !== undefined && addressVerdict(step.for, live), 'the collected answer is addressed to the question').to.eq('own');
  });
});
