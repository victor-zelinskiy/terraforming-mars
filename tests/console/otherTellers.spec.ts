import {expect} from 'chai';
import {BonusCardId} from '../../src/common/automa/AutomaTypes';
import {CardName} from '../../src/common/cards/CardName';
import {Color} from '../../src/common/Color';
import {Resource} from '../../src/common/Resource';
import {CardReactionRecord} from '../../src/common/models/CardReactionModel';
import {PlayerViewModel} from '../../src/common/models/PlayerModel';
import {IGame} from '../../src/server/IGame';
import {Birds} from '../../src/server/cards/base/Birds';
import {Server} from '../../src/server/models/ServerModel';
import {movesBesideThePress, otherSeatsMoves, undeclaredAnswers} from '../../src/client/console/resourceTransfer/otherTellers';
import {verifyRailReward} from '../../src/client/console/resourceTransfer/railReward';
import {placementPriceVerdict} from '../../src/client/console/tilePlacement/tilePlacementModel';
import {noteBonusGainRows, resetBonusGainReward} from '../../src/client/console/startBonusGain';
import {Phase} from '../../src/common/Phase';
import {Payment} from '../../src/common/inputs/Payment';
import {Supercapacitors} from '../../src/server/cards/promo/Supercapacitors';
import {HeadStart} from '../../src/server/cards/promo/HeadStart';
import {Loan} from '../../src/server/cards/prelude/Loan';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {SelectProjectCardToPlay} from '../../src/server/inputs/SelectProjectCardToPlay';
import {cast} from '../../src/common/utils/utils';
import {testAutomaGame} from '../automa/AutomaTestGame';
import {testGame} from '../TestGame';
import {runAllActions} from '../TestingUtils';
import {TestPlayer} from '../TestPlayer';

/*
 * ONE RESPONSE IS NOT ONE MOVE (FREEZE ZERO stage 8, slice 3). The player's action ends the turn and the bot's whole turn
 * rides the same answer: a check that reads its own promise off the two views met the bot's attack on the same row and
 * refused its reward — the freeze gate on `fz/teller-ledger`, seed fz0: «Electro Catapult: stock:plants expected −1,
 * applied −6». The server recorded whose move each was; these rows hold the REAL recording, from a real bot turn.
 */
const copy = (view: unknown): PlayerViewModel => JSON.parse(JSON.stringify(view)) as PlayerViewModel;
const viewOf = (p: TestPlayer): PlayerViewModel => copy(Server.getPlayerModel(p));

/** The human ends the turn without passing: the bot resolves exactly one card, in the same answer. */
function botAnswersWith(game: IGame, human: TestPlayer, id: BonusCardId): void {
  game.automa!.actionDeck = [{kind: 'bonus', id}];
  human.popWaitingFor();
  game.playerIsFinishedTakingActions();
}

describe('otherTellers — what the rest of the response did to the viewer\'s rows', () => {
  function table(): {game: IGame, human: TestPlayer} {
    const [game, human] = testAutomaGame();
    game.playerIsFinishedWithResearchPhase(human);
    return {game, human};
  }

  it('Electro Catapult under the bot\'s Meteor Shower: the plant paid and the five the bot took are told apart — the reward is held', () => {
    const {game, human} = table();
    human.plants = 8;
    human.megaCredits = 10;
    const before = viewOf(human);
    human.plants -= 1; // the action: one plant…
    human.megaCredits += 7; // …for seven M€
    botAnswersWith(game, human, BonusCardId.B01_METEOR_SHOWER);
    const after = viewOf(human);
    expect(before.thisPlayer.plants - after.thisPlayer.plants, 'the row reads both at once').eq(6);

    expect(otherSeatsMoves(before, after)['stock:plants'], 'the bot\'s own, as the server recorded it').eq(-5);
    const verdict = verifyRailReward({
      cause: [
        {channel: 'stock', resource: 'plants', amount: 1, direction: 'loss'},
        {channel: 'stock', resource: 'megacredits', amount: 7},
      ],
      reactions: [],
    }, before, after);
    expect(verdict.mismatches).deep.eq([]);
    expect(verdict.cause.map((s) => s.resource)).deep.eq(['plants', 'megacredits']);
  });

  it('a tile paid with plants under the same attack: the price is the price — never «moved otherwise»', () => {
    const {game, human} = table();
    human.plants = 13;
    const before = viewOf(human);
    human.plants -= 8;
    botAnswersWith(game, human, BonusCardId.B01_METEOR_SHOWER);
    const after = viewOf(human);
    const price = {resource: 'plants', amount: 8};
    const seats = otherSeatsMoves(before, after)['stock:plants'] ?? 0;
    expect(seats).eq(-5);
    expect(placementPriceVerdict(price, {plants: 13}, {plants: after.thisPlayer.plants}, 0)).to.have.property('mismatch');
    expect(placementPriceVerdict(price, {plants: 13}, {plants: after.thisPlayer.plants}, 0, {seats, answers: 0})).deep.eq({price});
  });

  it('a cube the bot took off a card is that card\'s own row — the attack names the card', () => {
    const {game, human} = table();
    const birds = new Birds();
    birds.resourceCount = 2;
    human.playedCards.push(birds);
    const before = viewOf(human);
    botAnswersWith(game, human, BonusCardId.B02_INVASIVE_SPECIES);
    const after = viewOf(human);
    expect(otherSeatsMoves(before, after)[`card-resource:animal@${CardName.BIRDS}`]).eq(-1);
  });

  /*
   * «ФОРА» PAYS AS ITS WINDOW CLOSES (#593 — CI's browser and player, game 357002): two steel bought Supercapacitors as the last bonus action, and the same answer paid
   * the two steel the prelude still owed. The row stood where it stood, and the price read «expected −2, applied +0».
   */
  it('the last bonus action is bought with steel, and the window pays its steel in the same answer: the price is the price', () => {
    const [game, player] = testGame(2, {preludeExtension: true});
    game.phase = Phase.PRELUDES;
    player.preludeCardsInHand = [new HeadStart(), new Loan()];
    player.cardsInHand = [new Supercapacitors()];
    player.steel = 2;
    player.takeAction();
    const [prelude, played] = player.popWaitingFor2();
    cast(prelude, SelectCard).cb([player.preludeCardsInHand[0]]);
    played?.();
    runAllActions(game);
    player.bonusActions = 1;
    try {
      const before = viewOf(player);
      noteBonusGainRows(before);
      const [menu, done] = player.popWaitingFor2();
      const play = cast(cast(menu, OrOptions).options.find((option) => option instanceof SelectProjectCardToPlay), SelectProjectCardToPlay);
      play.process({type: 'projectCard', card: CardName.SUPERCAPACITORS, payment: {...Payment.EMPTY, steel: 2}});
      done?.();
      runAllActions(game);
      const after = viewOf(player);
      expect([before.thisPlayer.steel, after.thisPlayer.steel, player.bonusActions, player.pendingBonusGains], 'paid and paid back in one answer, the window closed')
        .deep.eq([2, 2, 0, []]);
      expect(otherSeatsMoves(before, after)['stock:steel'], 'nobody else\'s seat').eq(undefined);
      expect(movesBesideThePress(before, after)['stock:steel']).eq(2);
      const verdict = verifyRailReward({cause: [{channel: 'stock', resource: 'steel', amount: 2, direction: 'loss'}], reactions: []}, before, after);
      expect(verdict.mismatches).deep.eq([]);
      expect(verdict.cause).length(1);
    } finally {
      resetBonusGainReward();
    }
  });

  it('a turn the view before already held is not this response\'s; no bot, no pair of views — nothing', () => {
    const {game, human} = table();
    human.plants = 8;
    const before = viewOf(human);
    botAnswersWith(game, human, BonusCardId.B01_METEOR_SHOWER);
    const after = viewOf(human);
    expect(otherSeatsMoves(after, after)).deep.eq({});
    expect(otherSeatsMoves(undefined, after)).deep.eq({});
    expect(otherSeatsMoves(before, {...after, game: {...after.game, automa: undefined}} as PlayerViewModel)).deep.eq({});
  });

  describe('a card of the table that answered undeclared', () => {
    const BLUE = 'blue' as Color;
    const RED = 'red' as Color;
    const record = (over: Partial<CardReactionRecord> = {}): CardReactionRecord => ({
      seq: 7, root: {player: BLUE}, owner: BLUE, kind: 'card', card: CardName.VENUS_SHUTTLES, channel: 'card-played',
      impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: 2, to: BLUE}], ...over,
    } as CardReactionRecord);
    const view = (mc: number, reactions: ReadonlyArray<CardReactionRecord>): PlayerViewModel => ({
      id: 'p-viewer', thisPlayer: {color: BLUE, megacredits: mc, tableau: []}, game: {cardReactions: reactions},
    }) as unknown as PlayerViewModel;
    const reward = {channel: 'stock' as const, resource: 'megacredits', amount: 3};

    it('is counted when it is EXACTLY what is left: the reward\'s own three are held, the answer\'s two are the reaction stage\'s', () => {
      const [before, after] = [view(10, []), view(15, [record()])];
      expect(undeclaredAnswers(before, after, [])).deep.eq({'stock:megacredits': 2});
      expect(verifyRailReward({cause: [reward], reactions: []}, before, after).mismatches).deep.eq([]);
    });

    it('an answer the owner already declared is never counted twice — as a reaction, or among its known moves', () => {
      const [before, after] = [view(10, []), view(15, [record()])];
      const answer = {channel: 'stock' as const, resource: 'megacredits', amount: 2};
      expect(undeclaredAnswers(before, after, [answer])).deep.eq({'stock:megacredits': 0});
      expect(verifyRailReward({cause: [reward], reactions: [answer]}, before, after).mismatches).deep.eq([]);
      expect(verifyRailReward({cause: [reward], reactions: [], known: {'stock:megacredits': 2}}, before, after).mismatches).deep.eq([]);
    });

    it('a remainder that is NOT the answer stays a mismatch — the record explains its own units only', () => {
      const [before, after] = [view(10, []), view(16, [record()])];
      expect(verifyRailReward({cause: [reward], reactions: []}, before, after).mismatches)
        .deep.eq(['stock:megacredits: expected +3, applied +6']);
    });

    /*
     * THE TABLE ANSWERS A STEP AT A TIME (the pass at the brink of the scales, 2026-12-28: `field-start-deploy-param`, `venus-l1-shade-enhancers`). The card lifts
     * the temperature over 0 °C and the ocean of that mark is a step too: four are promised, two paid now and two with the ocean, once the player has placed
     * it. All four were held, and the rail read two less than the player ever had.
     */
    it('an answer paid in part is held in part: what waits for the player\'s next answer is told when it is paid', () => {
      const [before, after] = [view(10, []), view(12, [record()])];
      const answer = {channel: 'stock' as const, resource: 'megacredits', amount: 4};
      const cause = {channel: 'production' as const, resource: 'heat', amount: 1};
      for (const [seen, mc] of [[before, 10], [after, 12]] as const) {
        Object.assign(seen.thisPlayer, {megacredits: mc, heatProduction: seen === after ? 1 : 0});
      }
      const verdict = verifyRailReward({cause: [cause], reactions: [answer]}, before, after);
      expect(verdict.cause.map((spec) => spec.amount), 'the cause is shown').deep.eq([1]);
      expect(verdict.reactions.map((spec) => spec.amount), 'and what the table paid now').deep.eq([2]);
      expect(verdict.mismatches).deep.eq([]);
    });

    it('…and an answer paid in full beside a loss nobody declared, or partly with no record of it, is held whole', () => {
      const answer = {channel: 'stock' as const, resource: 'megacredits', amount: 2};
      const loss = record({seq: 8, impacts: [{kind: 'stock', resource: Resource.MEGACREDITS, amount: -1, to: BLUE}]} as Partial<CardReactionRecord>);
      expect(verifyRailReward({cause: [], reactions: [answer]}, view(10, []), view(11, [record(), loss])).reactions.map((spec) => spec.amount)).deep.eq([2]);
      expect(verifyRailReward({cause: [], reactions: [{...answer, amount: 4}]}, view(10, []), view(14, [record()])).reactions.map((spec) => spec.amount)).deep.eq([4]);
    });

    it('a record raised inside another seat\'s turn is that turn\'s — its net already holds it', () => {
      const [before, after] = [view(10, []), view(15, [record({root: {player: RED}})])];
      expect(undeclaredAnswers(before, after, [])).deep.eq({});
    });
  });
});
