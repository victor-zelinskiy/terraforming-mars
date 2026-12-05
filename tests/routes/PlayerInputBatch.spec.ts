import {expect} from 'chai';
import {PlayerInput} from '../../src/server/routes/PlayerInput';
import {PlayerInputBatch, reconcileBatchResponse} from '../../src/server/routes/PlayerInputBatch';
import {MockRequest, MockResponse} from './HttpMocks';
import {STALE_PROMPT} from '../../src/common/app/AppErrorId';
import {Game} from '../../src/server/Game';
import {RouteTestScaffolding} from './RouteTestScaffolding';
import {TestPlayer} from '../TestPlayer';
import {statusCode} from '../../src/common/http/statusCode';
import {Payment} from '../../src/common/inputs/Payment';
import {GiantIceAsteroid} from '../../src/server/cards/base/GiantIceAsteroid';
import {parkedBatchTailLength, parkedStagedPlacement} from '../../src/server/inputs/deferredInputBatch';
import {setTemperature} from '../TestingUtils';
import {IGame} from '../../src/server/IGame';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectOption} from '../../src/server/inputs/SelectOption';
import {InputResponse, isSelectColonyResponse, isSelectSpaceResponse} from '../../src/common/inputs/InputResponse';
import {Factorum} from '../../src/server/cards/promo/Factorum';
import {testGame} from '../TestGame';
import {runAllActions} from '../TestingUtils';
import {cast} from '../../src/common/utils/utils';
import {SelectParty} from '../../src/server/inputs/SelectParty';
import {PartyName} from '../../src/common/turmoil/PartyName';
import {CardName} from '../../src/common/cards/CardName';
import {SpaceId} from '../../src/common/Types';
import {SelectColony} from '../../src/server/inputs/SelectColony';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {Luna} from '../../src/server/colonies/Luna';
import {Ceres} from '../../src/server/colonies/Ceres';

/*
 * THE ROUTE ITSELF: an answer is applied by the same steps as the single-input route's (`applySeatAnswer`). Until
 * 2026-11-30 each route kept its own copy of them, and the batch's copy lacked two laws the single one had.
 */
describe('PlayerInputBatch — the route', () => {
  /** POST `body` to a route for `player`, as the console does. */
  async function postTo(route: 'batch' | 'single', game: IGame, player: TestPlayer, body: unknown): Promise<MockResponse> {
    const req = new MockRequest();
    const res = new MockResponse();
    const scaffolding = new RouteTestScaffolding(req);
    scaffolding.url = (route === 'batch' ? '/player/input/batch?id=' : '/player/input?id=') + player.id;
    await scaffolding.ctx.gameLoader.add(game);
    const posted = scaffolding.post(route === 'batch' ? PlayerInputBatch.INSTANCE : PlayerInput.INSTANCE, res);
    const emitted = Promise.resolve().then(() => {
      req.emitter.emit('data', JSON.stringify(body));
      req.emitter.emit('end');
    });
    await Promise.all([emitted, posted]);
    return res;
  }

  const post = (game: IGame, player: TestPlayer, batch: ReadonlyArray<InputResponse>) => postTo('batch', game, player, {responses: batch});

  /**
   * The card's first ocean stands live, with the cell its composer chose still parked for that very question. (The
   * bonus ocean before it is answered outside the seat's own route — another seat's request, as in a game.)
   */
  async function cellParkedUnderItsQuestion(): Promise<{game: IGame, player: TestPlayer, asteroid: GiantIceAsteroid, pin: SpaceId, first: SelectSpace}> {
    const [game, player, opponent] = testGame(2);
    setTemperature(game, -2);
    opponent.plants = 0;
    const asteroid = new GiantIceAsteroid();
    player.cardsInHand = [asteroid];
    player.megaCredits = 50;
    player.takeAction();
    const oceans = game.board.getAvailableSpacesForOcean(player);
    const pin = oceans[0].id;
    await post(game, player, playOf(player, asteroid, [{type: 'space', spaceId: pin, stagedFor: asteroid.name}]));
    expect(parkedBatchTailLength(player), 'the pinned cell waits behind the bonus ocean').eq(1);
    player.process({type: 'space', spaceId: oceans[1].id});
    const first = cast(player.getWaitingFor(), SelectSpace);
    expect(first.sourceCard).eq(asteroid.name);
    expect(parkedBatchTailLength(player), 'it is parked under its own question').eq(1);
    return {game, player, asteroid, pin, first};
  }

  /** A menu answer that plays `card`, and what the composer collected behind it. */
  function playOf(player: TestPlayer, card: GiantIceAsteroid, tail: ReadonlyArray<InputResponse>): Array<InputResponse> {
    const menu = cast(player.getWaitingFor(), OrOptions);
    const index = menu.options.findIndex((option) => option.type === 'projectCard');
    return [
      {type: 'or', index, response: {type: 'projectCard', card: card.name, payment: Payment.of({megacredits: player.getCardCost(card)})}},
      ...tail,
    ];
  }

  it('a batch whose FIRST answer is refused changes nothing — the batches on the seat\'s screen stay open', async () => {
    const [game, player] = testGame(2);
    player.takeAction();
    player.drawCard(1);
    expect(player.cardDrawReveals.length, 'a batch stands on the seat\'s screen').to.be.greaterThan(0);
    const openBefore = player.cardDrawReveals.map((reveal) => reveal.sealed === true);
    const menu = cast(player.getWaitingFor(), OrOptions);
    menu.options.push(new SelectOption('Throw').andThen(() => {
      throw new Error('You cannot overspend heat');
    }));

    const res = await post(game, player, [{type: 'or', index: menu.options.length - 1, response: {type: 'option'}}]);

    expect(res.statusCode).eq(statusCode.badRequest);
    expect(JSON.parse(res.content)).deep.include({message: 'You cannot overspend heat'});
    expect(player.cardDrawReveals.map((reveal) => reveal.sealed === true), 'nothing was sealed by a refused batch').deep.eq(openBefore);
  });

  it('an ACCEPTED batch closes them: what it draws is a batch of its own', async () => {
    const [game, player] = testGame(2);
    player.takeAction();
    player.drawCard(1);
    const open = player.cardDrawReveals[player.cardDrawReveals.length - 1];
    expect(open.sealed === true).is.false;
    const menu = cast(player.getWaitingFor(), OrOptions);
    menu.options.push(new SelectOption('Nothing at all'));

    const res = await post(game, player, [{type: 'or', index: menu.options.length - 1, response: {type: 'option'}}]);

    expect(res.statusCode, res.content.slice(0, 200)).eq(statusCode.ok);
    expect(open.sealed).is.true;
  });

  // (The console answers a STANDING question with a batch too: a colony to build on, with what its bonus asks behind it.)
  it('a batch that answers a standing question SUPERSEDES the answer parked for it — the parked one never lands on the next', async () => {
    const {game, player, asteroid, pin, first} = await cellParkedUnderItsQuestion();
    const chosen = first.spaces.find((space) => space.id !== pin)!;
    const res = await post(game, player, [{type: 'space', spaceId: chosen.id}]);

    expect(res.statusCode, res.content.slice(0, 200)).eq(statusCode.ok);
    expect(game.board.getSpaceOrThrow(chosen.id).tile, 'the player\'s own choice stands').is.not.undefined;
    expect(game.board.getSpaceOrThrow(pin).tile, 'the superseded cell never landed').is.undefined;
    expect(cast(player.getWaitingFor(), SelectSpace).sourceCard, 'the second ocean is asked').eq(asteroid.name);
    expect(parkedBatchTailLength(player)).eq(0);
  });

  /*
   * …AND A REFUSED ANSWER SUPERSEDES NOTHING, whichever route it came by (the support session's review of the one way
   * in): the parked answer was dropped BEFORE the answer was applied, and nothing put it back — the single route had
   * always lost it, and the batch route began to with the shared steps. The cell the player had chosen was forgotten,
   * and they had to choose it again.
   */
  for (const route of ['batch', 'single'] as const) {
    it(`${route}: a REFUSED answer leaves the answer parked for the question it did not answer — and an accepted one still supersedes it`, async () => {
      const {game, player, asteroid, pin, first} = await cellParkedUnderItsQuestion();
      const bodyOf = (spaceId: SpaceId) => {
        const answer = {type: 'space', spaceId};
        return route === 'batch' ? {responses: [answer]} : answer;
      };
      const impossible = game.board.spaces.find((space) => !first.spaces.includes(space))!.id;

      const refused = await postTo(route, game, player, bodyOf(impossible));
      expect(refused.statusCode, 'refused').eq(statusCode.badRequest);
      expect(player.getWaitingFor(), 'the same question stands').eq(first);
      expect(parkedBatchTailLength(player), 'the parked cell waits for it').eq(1);
      expect(parkedStagedPlacement(player), 'and the seat is told which').deep.eq({card: asteroid.name, spaceId: pin});

      // (…refused twice, it is still there; then the player's own choice supersedes it.)
      await postTo(route, game, player, bodyOf(impossible));
      expect(parkedBatchTailLength(player)).eq(1);
      const chosen = first.spaces.find((space) => space.id !== pin)!;
      const accepted = await postTo(route, game, player, bodyOf(chosen.id));
      expect(accepted.statusCode, accepted.content.slice(0, 200)).eq(statusCode.ok);
      expect(game.board.getSpaceOrThrow(chosen.id).tile, 'the player\'s own choice stands').is.not.undefined;
      expect(game.board.getSpaceOrThrow(pin).tile, 'the superseded cell never landed').is.undefined;
      expect(parkedBatchTailLength(player)).eq(0);
    });
  }

  /*
   * A TABLE THE LOADER NO LONGER SERVES IS NOT ANSWERED (`promptStaleness.ts` — `validateResidentTable`). Both routes
   * fetch the table, then read the body: an answer that threw half-way in between makes the loader serve a table
   * rebuilt from its last save (`inputs/answerRollback.ts`). The request still holds the stale one — on which its prompt
   * stamp is still good — and must not answer it (a save of it would write the half-done table back).
   */
  for (const route of ['single', 'batch'] as const) {
    it(`${route}: the table was replaced while the body was on its way — refused as stale, and not answered`, async () => {
      const [game, player] = testGame(2);
      player.takeAction();
      const menu = cast(player.getWaitingFor(), OrOptions);
      let answered = 0;
      menu.options.push(new SelectOption('Mark').andThen(() => {
        answered++;
        return undefined;
      }));
      const answer = {type: 'or', index: menu.options.length - 1, response: {type: 'option'}};
      const body = {...(route === 'batch' ? {responses: [answer]} : answer), promptId: player.waitingForSerial};
      const rebuilt = Game.deserialize(JSON.parse(JSON.stringify(game.serialize())));

      const req = new MockRequest();
      const res = new MockResponse();
      const scaffolding = new RouteTestScaffolding(req);
      scaffolding.url = (route === 'batch' ? '/player/input/batch?id=' : '/player/input?id=') + player.id;
      await scaffolding.ctx.gameLoader.add(game);
      const posted = scaffolding.post(route === 'batch' ? PlayerInputBatch.INSTANCE : PlayerInput.INSTANCE, res);
      const emitted = Promise.resolve().then(async () => {
        // The route has read the table; before the body ends, the loader serves another one.
        await scaffolding.ctx.gameLoader.add(rebuilt);
        req.emitter.emit('data', JSON.stringify(body));
        req.emitter.emit('end');
      });
      await Promise.all([emitted, posted]);

      expect(res.statusCode, res.content.slice(0, 200)).eq(statusCode.badRequest);
      expect(JSON.parse(res.content).id, 'the page re-reads and the player retries').eq(STALE_PROMPT);
      expect(answered, 'the stale table is not answered').eq(0);
      // (…and the very same request, on the table the loader serves, is answered: the stamp and the answer are good.)
      const again = await postTo(route, game, player, body);
      expect(again.statusCode, again.content.slice(0, 200)).eq(statusCode.ok);
      expect(answered).eq(1);
    });
  }
});

describe('PlayerInputBatch.reconcileBatchResponse', () => {
  const orWrap: InputResponse = {type: 'or', index: 1, response: {type: 'option'}};

  it('UNWRAPS an OR-wrapped response when the live input is NOT an OrOptions', () => {
    // The card's action() collapsed to a bare SelectOption (Factorum with
    // energy) — the pre-collected {or, index:1} must fall through to {option}.
    const bare = new SelectOption('Spend 3 M€ to draw a building card', 'Draw card');
    expect(reconcileBatchResponse(orWrap, bare)).to.deep.eq({type: 'option'});
  });

  it('leaves an OR-wrapped response UNCHANGED against a real OrOptions', () => {
    const or = new OrOptions(new SelectOption('a'), new SelectOption('b'));
    expect(reconcileBatchResponse(orWrap, or)).to.eq(orWrap);
  });

  it('WRAPS a bare response against a SINGLE-option OrOptions', () => {
    const one = new OrOptions(new SelectOption('only'));
    const bareOption: InputResponse = {type: 'option'};
    expect(reconcileBatchResponse(bareOption, one)).to.deep.eq({type: 'or', index: 0, response: {type: 'option'}});
  });

  it('leaves a bare response UNCHANGED against a MULTI-option OrOptions (a genuine divergence fails later)', () => {
    const two = new OrOptions(new SelectOption('a'), new SelectOption('b'));
    const bareOption: InputResponse = {type: 'option'};
    expect(reconcileBatchResponse(bareOption, two)).to.eq(bareOption);
  });

  it('leaves a matching bare↔bare response UNCHANGED', () => {
    const bare = new SelectOption('x');
    const bareOption: InputResponse = {type: 'option'};
    expect(reconcileBatchResponse(bareOption, bare)).to.eq(bareOption);
  });

  /*
   * HISTORY, worth keeping: reconcile was built for Factorum and did not fix it.
   *
   * It reshapes a branch wrapper the batch ALREADY CONTAINS. But Factorum's
   * preview auto-resolves its lone available branch (`orBranches`'
   * `autoResolveSingle` → every branch at index -1), so the composer sent NO
   * branch response at all — there was nothing for reconcile to unwrap, and the
   * bare `SelectOption` `action()` returned stayed on screen as the redundant
   * «Потратьте 3 M€…» confirmation. The mitigation was only ever verified
   * against a hand-built `{or, index:1}`, never against the batch the composer
   * actually builds from the preview.
   *
   * The source is fixed now — `action()` RESOLVES a lone option (see
   * `tests/models/actionPromptCoverage.spec.ts` for the contract, enforced
   * across every in-scope action card). Reconcile stays as defence in depth for
   * the case it does cover, exercised by the synthetic unit tests above.
   */
  describe('Factorum (the reported bug): the source, not the wrapper', () => {
    it('a lone legal branch is RESOLVED — no bare SelectOption to reconcile', () => {
      const [game, player] = testGame(2);
      const card = new Factorum();
      player.playedCards.push(card);
      player.megaCredits = 10;
      player.energy = 1; // energy > 0 → only the draw branch is legal

      // Nothing is returned, so nothing is left waiting: the batch that submits
      // no branch response is a COMPLETE answer to this action.
      expect(card.action(player)).is.undefined;
      runAllActions(game);
      expect(player.cardsInHand).has.lengthOf(1);
      expect(player.megaCredits).to.eq(7);
      expect(player.getWaitingFor()).to.eq(undefined);
    });

    it('the reconciler still lands an OR-wrapper on a bare input generally', () => {
      const [game, player] = testGame(2);
      const bare = cast(new SelectOption('draw', 'Draw').andThen(() => {
        player.drawCard(1);
        return undefined;
      }), SelectOption);
      player.setWaitingFor(bare, () => {});
      const live = player.getWaitingFor();
      expect(live).to.not.eq(undefined);
      player.process(reconcileBatchResponse(orWrap, live as OrOptions));
      runAllActions(game);
      expect(player.cardsInHand).has.lengthOf(1);
      expect(player.getWaitingFor()).to.eq(undefined);
    });
  });

  it('does not disturb a Helion-style follow-up payment prompt', () => {
    // Sanity: an action whose collapse leads to a REAL follow-up (a payment
    // choice) still presents that follow-up — reconcile only reshapes the
    // branch wrapper, never swallows a genuine next step.
    const [game, player] = testGame(2);
    const card = new Factorum();
    player.playedCards.push(card);
    // Both branches live → action() returns a real 2-option OrOptions; the
    // wrapper matches as-is (index 1 = draw building card).
    player.megaCredits = 10;
    player.energy = 0;

    const or = cast(card.action(player), OrOptions);
    player.setWaitingFor(or, () => {});
    const live = player.getWaitingFor();
    player.process(reconcileBatchResponse(orWrap, live as OrOptions));
    runAllActions(game);
    expect(player.cardsInHand).has.lengthOf(1);
    expect(player.megaCredits).to.eq(7);
  });
});

/*
 * THE ADDRESSED PARTY TAIL (Turmoil Redux TR03 — the staged vote): the batch
 * route reshapes WRAPPERS only, so the tail's address survives it untouched,
 * and the input it finally meets accepts the addressed form as it accepts the
 * plain one. Who the tail may LAND on is `deferredInputBatch`'s decision
 * (tests/inputs/deferredInputBatch.spec.ts § addressed staged resolution).
 */
describe('PlayerInputBatch — the addressed party tail', () => {
  const tail: InputResponse = {type: 'party', partyName: PartyName.MARS, stagedFor: CardName.POLITICAL_DONATION};
  const grant = () => {
    const picked: Array<PartyName> = [];
    const input = new SelectParty('Add 1 delegate to a resolution', 'Add', [PartyName.MARS, PartyName.GREENS]).andThen((party) => {
      picked.push(party);
      return undefined;
    });
    return {input, picked};
  };

  it('the reconciler leaves it UNCHANGED against its own prompt — the address is not a wrapper', () => {
    expect(reconcileBatchResponse(tail, grant().input)).to.eq(tail);
  });

  it('wrapped for a single-option menu, the address rides INSIDE the wrapper', () => {
    const one = new OrOptions(grant().input);
    expect(reconcileBatchResponse(tail, one)).to.deep.eq({type: 'or', index: 0, response: tail});
  });

  it('the input accepts the addressed form and answers with the party; an unknown key is still refused', () => {
    const {input, picked} = grant();
    input.process(tail);
    expect(picked).to.deep.eq([PartyName.MARS]);
    expect(() => grant().input.process({...tail, extra: 1} as unknown as InputResponse)).to.throw('Not a valid SelectPartyResponse');
    expect(() => grant().input.process({type: 'party', partyName: PartyName.UNITY, stagedFor: CardName.POLITICAL_DONATION})).to.throw('Invalid party selected');
  });
});

/**
 * THE ADDRESSED COLONY TAIL (Turmoil Redux TR07 — the staged colony): the
 * third form of the colony answer. The route reshapes wrappers only, so the
 * address survives it; the input accepts `{colonyName, stagedFor}` as it
 * accepts a bare tile; a DOCK is never staged. Who the tail may LAND on is
 * `deferredInputBatch`'s decision (§ addressed staged colony).
 */
describe('PlayerInputBatch — the addressed colony tail', () => {
  const tail: InputResponse = {type: 'colony', colonyName: ColonyName.LUNA, stagedFor: CardName.ANTS};
  const pick = () => {
    const picked: Array<ColonyName> = [];
    const input = new SelectColony('Select a colony track to move to its highest position', 'Select', [new Luna(), new Ceres()]).andThen((colony) => {
      picked.push(colony.name);
      return undefined;
    });
    return {input, picked};
  };

  it('the reconciler leaves it UNCHANGED against its own prompt — the address is not a wrapper', () => {
    expect(reconcileBatchResponse(tail, pick().input)).to.eq(tail);
  });

  it('the input accepts all three forms\' tile answers, and refuses a dock beside an address', () => {
    const {input, picked} = pick();
    input.process(tail);
    expect(picked).to.deep.eq([ColonyName.LUNA]);
    const plain = pick();
    plain.input.process({type: 'colony', colonyName: ColonyName.CERES});
    expect(plain.picked).to.deep.eq([ColonyName.CERES]);
    expect(() => pick().input.process({type: 'colony', fleetDock: CardName.ANTS, stagedFor: CardName.ANTS} as unknown as InputResponse))
      .to.throw('Not a valid SelectColonyResponse');
    expect(() => pick().input.process({...tail, extra: 1} as unknown as InputResponse)).to.throw('Not a valid SelectColonyResponse');
    expect(() => pick().input.process({type: 'colony', colonyName: ColonyName.EUROPA, stagedFor: CardName.ANTS})).to.throw('Colony Europa not found');
  });
});

/**
 * THE REPLACEMENT (Turmoil Redux TR10 — the roster): the FOURTH form of the
 * colony answer, `{colonyName, replaces}` with or without the staged address.
 * The validator accepts exactly FIVE key sets; a replacement is the ONLY form
 * a `replace` prompt takes, and no other prompt takes it. Who the addressed
 * tail may LAND on is `deferredInputBatch`'s decision.
 */
describe('PlayerInputBatch — the replacement colony answer', () => {
  const replacement = (): {input: SelectColony, swapped: Array<[ColonyName, ColonyName]>} => {
    const swapped: Array<[ColonyName, ColonyName]> = [];
    const input = new SelectColony('Select a colony tile to remove and a new colony tile to replace it', 'Replace colony tile', [new Luna()]);
    input.rosterChange = {
      kind: 'replace',
      outgoing: [{colony: ColonyName.CERES}, {colony: ColonyName.EUROPA, reason: 'This colony tile has colonies on it'}],
      incoming: [{colony: ColonyName.LUNA, entersActive: true}],
    };
    input.onReplace = (incoming, outgoing) => {
      swapped.push([incoming.name, outgoing]);
      return undefined;
    };
    return {input, swapped};
  };

  it('the five key sets — and nothing else — are a colony answer', () => {
    const valid: Array<InputResponse> = [
      {type: 'colony', colonyName: ColonyName.LUNA},
      {type: 'colony', colonyName: ColonyName.LUNA, stagedFor: CardName.ANTS},
      {type: 'colony', fleetDock: CardName.ANTS},
      {type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES},
      {type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES, stagedFor: CardName.ANTS},
    ];
    for (const response of valid) {
      expect(isSelectColonyResponse(response), JSON.stringify(response)).is.true;
    }
    const invalid = [
      {type: 'colony'},
      {type: 'colony', replaces: ColonyName.CERES},
      {type: 'colony', fleetDock: CardName.ANTS, replaces: ColonyName.CERES},
      {type: 'colony', fleetDock: CardName.ANTS, stagedFor: CardName.ANTS},
      {type: 'colony', colonyName: ColonyName.LUNA, fleetDock: CardName.ANTS},
      {type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES, extra: 1},
    ];
    for (const response of invalid) {
      expect(isSelectColonyResponse(response as unknown as InputResponse), JSON.stringify(response)).is.false;
    }
  });

  it('the reconciler leaves the addressed replacement UNCHANGED against its own prompt', () => {
    const tail: InputResponse = {type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES, stagedFor: CardName.ANTS};
    expect(reconcileBatchResponse(tail, replacement().input)).to.eq(tail);
  });

  it('a replace prompt takes both tiles, with or without the address', () => {
    const plain = replacement();
    plain.input.process({type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES});
    expect(plain.swapped).to.deep.eq([[ColonyName.LUNA, ColonyName.CERES]]);
    const addressed = replacement();
    addressed.input.process({type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES, stagedFor: CardName.ANTS});
    expect(addressed.swapped).to.deep.eq([[ColonyName.LUNA, ColonyName.CERES]]);
  });

  it('…and refuses an answer without `replaces`, a tile outside its list and a tile that cannot leave', () => {
    expect(() => replacement().input.process({type: 'colony', colonyName: ColonyName.LUNA})).to.throw('No colony tile to replace selected');
    expect(() => replacement().input.process({type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.IO}))
      .to.throw('Colony Io cannot be replaced');
    expect(() => replacement().input.process({type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.EUROPA}))
      .to.throw('This colony tile has colonies on it');
    expect(() => replacement().input.process({type: 'colony', colonyName: ColonyName.TITAN, replaces: ColonyName.CERES}))
      .to.throw('Colony Titan not found');
  });

  it('every OTHER colony pick refuses a `replaces` it never asked about', () => {
    const picked: Array<ColonyName> = [];
    const input = new SelectColony('Select where to build a colony', 'Build', [new Luna(), new Ceres()]).andThen((colony) => {
      picked.push(colony.name);
      return undefined;
    });
    expect(() => input.process({type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES}))
      .to.throw('This colony pick does not replace a colony tile');
    expect(picked).to.deep.eq([]);
  });
});

/**
 * THE MOVE (Turmoil Redux TR14 Re-settlement): the THIRD form of the space
 * answer, `{spaceId, movedFrom}` with or without the staged address. The
 * validator accepts exactly FOUR key sets; who the addressed tail may LAND on
 * is `deferredInputBatch`'s decision, what a move prompt does with the two
 * cells is `SelectSpace.process`'s (tests/deferredActions/MoveCityTile.spec.ts).
 */
describe('PlayerInputBatch — the move space answer', () => {
  it('the four key sets — and nothing else — are a space answer', () => {
    const valid: Array<InputResponse> = [
      {type: 'space', spaceId: '03'},
      {type: 'space', spaceId: '03', stagedFor: CardName.ANTS},
      {type: 'space', spaceId: '03', movedFrom: '04'},
      {type: 'space', spaceId: '03', movedFrom: '04', stagedFor: CardName.ANTS},
    ];
    for (const response of valid) {
      expect(isSelectSpaceResponse(response), JSON.stringify(response)).is.true;
    }
    const invalid = [
      {type: 'space'},
      {type: 'space', movedFrom: '04'},
      {type: 'space', stagedFor: CardName.ANTS},
      {type: 'space', movedFrom: '04', stagedFor: CardName.ANTS},
      {type: 'space', spaceId: '03', movedFrom: '04', extra: 1},
      {type: 'space', spaceId: '03', movedTo: '04'},
    ];
    for (const response of invalid) {
      expect(isSelectSpaceResponse(response as unknown as InputResponse), JSON.stringify(response)).is.false;
    }
  });

  it('the reconciler leaves an addressed move UNCHANGED against a bare space prompt', () => {
    const tail: InputResponse = {type: 'space', spaceId: '03', movedFrom: '04', stagedFor: CardName.ANTS};
    const [game] = testGame(1);
    const prompt = new SelectSpace('Select space', [game.board.getSpaceOrThrow('03')]);
    expect(reconcileBatchResponse(tail, prompt)).to.eq(tail);
  });
});
