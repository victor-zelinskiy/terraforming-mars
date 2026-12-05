import {expect} from 'chai';
import {STALE_PROMPT} from '../../src/common/app/AppErrorId';
import {CardName} from '../../src/common/cards/CardName';
import {InputResponse, OrOptionsResponse} from '../../src/common/inputs/InputResponse';
import {Phase} from '../../src/common/Phase';
import {Resource} from '../../src/common/Resource';
import {cast} from '../../src/common/utils/utils';
import {DevelopmentCenter} from '../../src/server/cards/base/DevelopmentCenter';
import {Fish} from '../../src/server/cards/base/Fish';
import {RegolithEaters} from '../../src/server/cards/base/RegolithEaters';
import {Tardigrades} from '../../src/server/cards/base/Tardigrades';
import {BeginnerCorporation} from '../../src/server/cards/corporation/BeginnerCorporation';
import {GameLoader} from '../../src/server/database/GameLoader';
import {ServerDiagSignal, setServerDiagnosticsSink} from '../../src/server/diagnostics/serverDiagnostics';
import {Game} from '../../src/server/Game';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {answerJournalOf, tableRebuildInProgress} from '../../src/server/inputs/answerJournal';
import {applySeatAnswer, applySeatBatch} from '../../src/server/inputs/applySeatAnswer';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {stateLine} from '../../src/server/inputs/tableFacts';
import {Player} from '../../src/server/Player';
import {validatePromptId} from '../../src/server/routes/promptStaleness';
import {AppError} from '../../src/server/server/AppError';
import {FakeClock} from '../common/FakeClock';
import {questionLine} from '../fuzz/engineFuzz';
import {testGame} from '../TestGame';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {restoreTestDatabase, restoreTestGameLoader, setTestDatabase, setTestGameLoader} from '../testing/setup';

/*
 * AN ANSWER THAT THROWS HALF-WAY IS NOT KEPT (`src/server/inputs/answerRollback.ts`): the table is rebuilt from its last
 * save and the answers accepted since, and the rebuilt table takes the live one's place in the loader. Each case plays
 * a real table through the one function every seat's answer goes through (`applySeatAnswer`), with a defect PLANTED in
 * a class's prototype — so the rebuilt table, made of fresh instances, carries it too, as it would carry a real one.
 */
describe('answerRollback — an answer that throws half-way is not kept', () => {
  let loader: GameLoader;
  const undo: Array<() => void> = [];

  /** Replace a method of a class's prototype for this case. */
  function plant<T extends object, K extends keyof T>(proto: T, key: K, value: T[K]): void {
    const own = Object.getOwnPropertyDescriptor(proto, key);
    Object.defineProperty(proto, key, {value, configurable: true, writable: true});
    undo.push(() => {
      if (own === undefined) {
        Reflect.deleteProperty(proto, key);
      } else {
        Object.defineProperty(proto, key, own);
      }
    });
  }

  /** What a console channel says during the case. */
  function listen(channel: 'error' | 'warn'): Array<string> {
    const said: Array<string> = [];
    const real = console[channel];
    console[channel] = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    undo.push(() => {
      console[channel] = real;
    });
    return said;
  }

  /** What the server tells the hub during the case (`reportServerError`). */
  function hear(): Array<ServerDiagSignal> {
    const heard: Array<ServerDiagSignal> = [];
    setServerDiagnosticsSink((signal) => heard.push(signal));
    undo.push(() => setServerDiagnosticsSink(undefined));
    return heard;
  }

  beforeEach(() => {
    loader = GameLoader.newTestInstance({sleepMillis: 0, evictMillis: 100, idleMillis: 0, sweep: 'manual'}, new FakeClock());
    setTestGameLoader(loader);
    setTestDatabase(new InMemoryDatabase());
    loader.resetForTesting();
  });

  afterEach(() => {
    for (const restore of undo.splice(0).reverse()) {
      restore();
    }
    restoreTestDatabase();
    restoreTestGameLoader();
  });

  /** The table as a save holds it, without the pages' change cursor (a rebuild moves it on purpose). */
  function tableLine(game: IGame): string {
    return stateLine({...game.serialize(), gameAge: 0, undoCount: 0});
  }

  /**
   * A two-seat table in its action phase, served by the loader (unless `served` is false): Blue holds Tardigrades and
   * Fish (and whatever `setUp` gives it), and is asked its turn.
   */
  async function tableInPlay(setUp: (blue: IPlayer) => void = () => {}, served = true): Promise<{game: IGame, blue: IPlayer, red: IPlayer}> {
    const [game, blue, red] = testGame(2);
    for (const seat of [blue, red]) {
      seat.playedCards.push(new BeginnerCorporation());
      seat.megaCredits = 40;
    }
    blue.playedCards.push(new Tardigrades(), new Fish());
    setUp(blue);
    game.phase = Phase.ACTION;
    if (served) {
      await loader.add(game);
    }
    // The turn starts: undo is off, so THIS is the turn's save — the seat's first action will not be saved.
    blue.takeAction();
    return {game, blue, red};
  }

  /** The answer to the action menu that performs the action of `card`. */
  function cardAction(player: IPlayer, card: CardName): OrOptionsResponse {
    const menu = cast(player.getWaitingFor(), OrOptions);
    const index = menu.options.findIndex((option) => option instanceof SelectCard && option.cards.some((c) => c.name === card));
    expect(index, `the menu offers the action of ${card}`).to.be.greaterThanOrEqual(0);
    return {type: 'or', index, response: {type: 'card', cards: [card]}};
  }

  /** Fish's action, planted: it PAYS 3 M€, adds an animal — and throws. */
  function plantHalfWayThrow(): void {
    plant(Fish.prototype, 'action', function(this: Fish, player: IPlayer) {
      player.stock.deduct(Resource.MEGACREDITS, 3);
      player.addResourceTo(this, 1);
      throw new Error('a planted throw, half-way');
    });
  }

  function thrown(answer: () => void): Error {
    try {
      answer();
    } catch (err) {
      return err as Error;
    }
    throw new Error('the answer was taken');
  }

  it('undo off, the second action of a turn: the table is the one before the answer, the first action stands, the seat is asked again', async () => {
    const {game, blue, red} = await tableInPlay();
    const warned = listen('warn');
    const heard = hear();
    // The first action — accepted, and NOT saved (undo off: a turn saves at its start only).
    applySeatAnswer(blue, cardAction(blue, CardName.TARDIGRADES));
    expect(blue.actionsTakenThisRound, 'the first action is taken').to.eq(1);
    plantHalfWayThrow();
    const before = tableLine(game);
    const question = questionLine(blue);
    const serial = blue.waitingForSerial;

    const err = thrown(() => applySeatAnswer(blue, cardAction(blue, CardName.FISH)));
    expect(err.message, 'the refusal goes on to the route as it was').to.eq('a planted throw, half-way');

    const served = loader.peek(game.id);
    expect(served, 'the loader serves a table').not.to.be.undefined;
    expect(served, 'the rebuilt one — not the table the answer left half-done').not.to.eq(game);
    const table = served!;
    expect(tableLine(table), 'the table is the one before the answer').to.eq(before);
    const seat = table.getPlayerById(blue.id);
    expect(seat.megaCredits, 'nothing is paid').to.eq(40);
    expect(seat.playedCards.get(CardName.FISH)?.resourceCount, 'no animal is added').to.eq(0);
    expect(seat.playedCards.get(CardName.TARDIGRADES)?.resourceCount, 'the first action of the turn stands').to.eq(1);
    expect(seat.actionsTakenThisRound).to.eq(1);
    expect(seat.getWaitingFor()?.type, 'the seat is asked the same question again').to.eq('or');
    expect(questionLine(seat), '…the same, whole').to.eq(question);
    // (A NEW prompt, as after a reload or an undo: the page that still holds the old stamp is refused as stale and
    // reads the question again — and every page is told to read the table anew.)
    const stale = thrown(() => validatePromptId({promptId: serial}, seat));
    expect(stale instanceof AppError && stale.id, 'the old stamp makes the page re-read the question').to.eq(STALE_PROMPT);
    expect(table.undoCount, 'every page reads the table anew').to.eq(game.undoCount + 1);
    expect(table.gameAge).to.be.greaterThan(game.gameAge);
    expect(warned.filter((line) => line.startsWith('[answer-rollback]')), 'the rebuild is said').to.have.length(1);
    expect(heard.map((signal) => signal.text.split('\n')[0]), '…and reaches the hub').to.have.length(1);
    expect(heard[0].text).to.include('was rolled back').and.to.include('phase action').and.to.include('prompt or')
      .and.to.include('a planted throw, half-way').and.not.to.include(game.id);
    expect(heard[0].stack, 'with the stack of the throw').to.include('answerRollback.spec');
    // (What it undid: the table the answer left — the stale instance — kept the half-done payment.)
    expect(game.getPlayerById(blue.id).megaCredits).to.eq(37);

    expect(answerJournalOf(table).entries.map((entry) => entry.seat), 'the journal moved with the table: the first action').to.deep.eq([blue.id]);

    // The defect fixed, the seat answers again — on the rebuilt table.
    Reflect.deleteProperty(Fish.prototype, 'action');
    applySeatAnswer(seat, cardAction(seat, CardName.FISH));
    expect([seat.megaCredits, seat.playedCards.get(CardName.FISH)?.resourceCount], 'the retry lands, once').to.deep.eq([40, 1]);
    expect(table.getPlayerById(red.id).getWaitingFor(), 'the turn passes on').not.to.be.undefined;
  });

  it('a simultaneous phase: the answer another seat gave since the save survives the rebuild', async () => {
    const [game, blue, red, yellow] = testGame(3);
    for (const seat of [blue, red, yellow]) {
      seat.playedCards.push(new BeginnerCorporation());
      seat.megaCredits = 20;
    }
    game.generation = 2;
    await loader.add(game);
    game.gotoResearchPhase(); // saves, then deals and asks every seat
    const buyFirst = (seat: IPlayer): InputResponse => ({type: 'card', cards: [cast(seat.getWaitingFor(), SelectCard).cards[0].name]});
    // Blue buys a card — accepted; nothing saves until every seat is done.
    const bought = cast(blue.getWaitingFor(), SelectCard).cards[0].name;
    applySeatAnswer(blue, buyFirst(blue));
    const redBefore = {megaCredits: red.megaCredits, hand: red.cardsInHand.length, question: questionLine(red)};
    // Red's answer is taken whole by the engine — and then the process throws (a planted defect).
    const realProcess = Player.prototype.process;
    plant(Player.prototype, 'process', function(this: Player, input: InputResponse) {
      realProcess.call(this, input);
      if (this.color === 'red') {
        throw new Error('a planted throw after the purchase');
      }
    });
    listen('warn');

    thrown(() => applySeatAnswer(red, buyFirst(red)));

    const table = loader.peek(game.id)!;
    expect(table, 'the table is rebuilt').not.to.eq(game);
    const [blueAgain, redAgain, yellowAgain] = [blue, red, yellow].map((seat) => table.getPlayerById(seat.id));
    expect(blueAgain.cardsInHand.map((card) => card.name), 'Blue\'s purchase survives').to.deep.eq([bought]);
    expect(blueAgain.megaCredits).to.eq(17);
    expect(table.hasResearched(blueAgain), 'Blue is done').to.eq(true);
    expect([redAgain.megaCredits, redAgain.cardsInHand.length], 'Red paid nothing, took nothing').to.deep.eq([redBefore.megaCredits, redBefore.hand]);
    expect(table.hasResearched(redAgain), 'Red is not done').to.eq(false);
    expect(questionLine(redAgain), 'Red is asked its research again').to.eq(redBefore.question);
    expect(yellowAgain.getWaitingFor(), 'Yellow is still asked').not.to.be.undefined;
  });

  it('a throw that changed nothing is today\'s refusal — no rebuild, the journal untouched', async () => {
    const {game, blue} = await tableInPlay();
    applySeatAnswer(blue, cardAction(blue, CardName.TARDIGRADES));
    const journal = answerJournalOf(game);
    const [base, entries] = [journal.base, [...journal.entries]];
    const [warned, errors] = [listen('warn'), listen('error')];
    const before = tableLine(game);

    // A refusal: a card the menu does not offer.
    const refusal = thrown(() => applySeatAnswer(blue, {...cardAction(blue, CardName.FISH), response: {type: 'card', cards: [CardName.ANTS]}}));
    expect(refusal.message).to.match(/Ants not found/);
    // …and an engine throw before anything was touched.
    const realProcess = Player.prototype.process;
    plant(Player.prototype, 'process', function(this: Player, input: InputResponse) {
      if (this.color === 'blue') {
        throw new Error('a planted throw, before anything');
      }
      realProcess.call(this, input);
    });
    thrown(() => applySeatAnswer(blue, cardAction(blue, CardName.FISH)));

    expect(loader.peek(game.id), 'the live table stays').to.eq(game);
    expect(tableLine(game)).to.eq(before);
    expect(answerJournalOf(game).base, 'the journal is untouched').to.eq(base);
    expect(answerJournalOf(game).entries).to.deep.eq(entries);
    expect([...warned, ...errors], 'nothing is said').to.deep.eq([]);
  });

  it('a rebuild that is not the table the players saw is a defect, said once — and the live table is left as the answer left it', async () => {
    const {game, blue} = await tableInPlay();
    // A planted NONDETERMINISM: Tardigrades adds one microbe the first time, two every time after (the replays).
    let calls = 0;
    plant(Tardigrades.prototype, 'action', function(this: Tardigrades, player: IPlayer) {
      player.addResourceTo(this, ++calls === 1 ? 1 : 2);
      return undefined;
    });
    applySeatAnswer(blue, cardAction(blue, CardName.TARDIGRADES));
    plantHalfWayThrow();
    const errors = listen('error');
    const warned = listen('warn');
    const heard = hear();

    thrown(() => applySeatAnswer(blue, cardAction(blue, CardName.FISH)));

    expect(loader.peek(game.id), 'the live table stays').to.eq(game);
    expect([blue.megaCredits, blue.playedCards.get(CardName.FISH)?.resourceCount], 'as the answer left it — today\'s behaviour, never a half-rebuilt table').to.deep.eq([37, 1]);
    expect(blue.playedCards.get(CardName.TARDIGRADES)?.resourceCount, 'the live first action is the live one').to.eq(1);
    expect(errors, 'the defect is said once').to.have.length(1);
    expect(errors[0]).to.include('DEFECT').and.to.include(game.id).and.to.include('journal: 1 answer(s)')
      .and.to.include('phase action').and.to.include('generation 1').and.to.include('prompt or');
    expect(errors[0], 'it says why').to.include('the table before the answer is another');
    expect(errors[0], 'with the stack of the throw').to.include('answerRollback.spec');
    expect(warned, 'and no rebuild is told').to.deep.eq([]);
    expect(heard, 'the hub hears the defect').to.have.length(1);
    expect(heard[0].text).to.include('could not be rolled back').and.to.include('the table before the answer is another').and.not.to.include(game.id);

    // THE JOURNAL IS OFF until the next save: the next throw pays no rebuild, and is said as a known gap.
    expect(answerJournalOf(game).off).not.to.be.undefined;
    thrown(() => applySeatAnswer(blue, cardAction(blue, CardName.FISH)));
    expect(errors, 'no second defect').to.have.length(1);
    expect(heard, 'nothing more for the hub').to.have.length(1);
    expect(warned.filter((line) => line.includes('NOT COVERED') && line.includes('journal is off')), 'a known gap').to.have.length(1);
    game.save();
    expect([answerJournalOf(game).off, answerJournalOf(game).base === undefined], 'the next save turns it back on').to.deep.eq([undefined, false]);
  });

  it('what the design does not cover is said as such — a table the loader does not serve: no rebuild, no defect, nothing for the hub', async () => {
    const {game, blue} = await tableInPlay(() => {}, false);
    applySeatAnswer(blue, cardAction(blue, CardName.TARDIGRADES));
    plantHalfWayThrow();
    const [errors, warned, heard] = [listen('error'), listen('warn'), hear()];

    thrown(() => applySeatAnswer(blue, cardAction(blue, CardName.FISH)));

    expect(blue.megaCredits, 'the table is left as the answer left it').to.eq(37);
    expect(errors).to.deep.eq([]);
    expect(heard).to.deep.eq([]);
    expect(warned).to.have.length(1);
    expect(warned[0]).to.include('NOT COVERED').and.to.include(game.id).and.to.include('it is not the table the loader serves')
      .and.to.include('phase action').and.to.include('prompt or');
    expect(answerJournalOf(game).off, 'a known gap does not turn the journal off').to.be.undefined;
  });

  it('a batch the page has taken stays taken — the seats\' reveal queues are carried over, never replayed', async () => {
    const {game, blue} = await tableInPlay((seat) => {
      seat.playedCards.push(new DevelopmentCenter());
      seat.energy = 1;
    });
    listen('warn');
    // The first action draws a card: a batch on Blue's screen — and the page TAKES it (outside any answer, unsaved).
    applySeatAnswer(blue, cardAction(blue, CardName.DEVELOPMENT_CENTER));
    expect(blue.cardDrawReveals, 'a batch stands on the seat\'s screen').to.have.length(1);
    const drawn = blue.cardsInHand.map((card) => card.name);
    blue.acknowledgeCardDrawReveals('all');
    const nextId = blue.revealQueue().nextId;
    plantHalfWayThrow();

    thrown(() => applySeatAnswer(blue, cardAction(blue, CardName.FISH)));

    const table = loader.peek(game.id)!;
    expect(table, 'the table is rebuilt — not refused as another one').not.to.eq(game);
    const seat = table.getPlayerById(blue.id);
    expect(seat.cardsInHand.map((card) => card.name), 'the card drawn stands').to.deep.eq(drawn);
    expect(seat.cardDrawReveals, 'the batch the page took is not raised again').to.deep.eq([]);
    expect(seat.revealQueue().nextId, 'the batch ids go on').to.eq(nextId);
  });

  it('…and a batch still on the screen is the rebuilt table\'s own: its cards are the rebuilt hand\'s, its seal as it stood', async () => {
    const {game, blue} = await tableInPlay((seat) => {
      seat.playedCards.push(new DevelopmentCenter());
      seat.energy = 1;
    });
    listen('warn');
    applySeatAnswer(blue, cardAction(blue, CardName.DEVELOPMENT_CENTER));
    const [reveal] = blue.cardDrawReveals;
    const stood = {id: reveal.id, sealed: reveal.sealed === true, cards: reveal.cards.map((card) => card.name)};
    plantHalfWayThrow();

    thrown(() => applySeatAnswer(blue, cardAction(blue, CardName.FISH)));

    const seat = loader.peek(game.id)!.getPlayerById(blue.id);
    expect(seat.cardDrawReveals.map((batch) => ({id: batch.id, sealed: batch.sealed === true, cards: batch.cards.map((card) => card.name)}))).to.deep.eq([stood]);
    expect(seat.cardDrawReveals[0].cards[0], 'the very card in the rebuilt hand').to.eq(seat.cardsInHand[0]);
  });

  it('a BATCH — as a journal entry and as the throwing answer — is answered again by the batch route\'s own function', async () => {
    const {game, blue} = await tableInPlay((seat) => {
      const eaters = new RegolithEaters();
      eaters.resourceCount = 2;
      seat.playedCards.push(eaters);
    });
    listen('warn');
    // The first action as the composer posts it: the card, and the choice collected ahead (add a microbe).
    applySeatBatch(blue, [cardAction(blue, CardName.REGOLITH_EATERS), {type: 'or', index: 1, response: {type: 'option'}}]);
    expect(blue.playedCards.get(CardName.REGOLITH_EATERS)?.resourceCount, 'the batch landed whole').to.eq(3);
    expect(answerJournalOf(game).entries.map((entry) => entry.kind)).to.deep.eq(['batch']);
    plantHalfWayThrow();

    const err = thrown(() => applySeatBatch(blue, [cardAction(blue, CardName.FISH)]));

    expect(err.message).to.eq('a planted throw, half-way');
    const table = loader.peek(game.id)!;
    expect(table, 'the table is rebuilt').not.to.eq(game);
    const seat = table.getPlayerById(blue.id);
    expect(seat.playedCards.get(CardName.REGOLITH_EATERS)?.resourceCount, 'the batch entry, answered again').to.eq(3);
    expect([seat.megaCredits, seat.playedCards.get(CardName.FISH)?.resourceCount], 'the throwing batch, undone').to.deep.eq([40, 0]);
    expect(answerJournalOf(table).entries.map((entry) => entry.kind)).to.deep.eq(['batch']);
  });

  it('a rebuild that THROWS is a defect — and leaves no rebuild behind it: the next save is a save', async () => {
    const {game, blue} = await tableInPlay();
    applySeatAnswer(blue, cardAction(blue, CardName.TARDIGRADES));
    plantHalfWayThrow();
    plant(Game, 'deserialize', () => {
      throw new Error('a planted load failure');
    });
    const [errors, heard] = [listen('error'), hear()];
    listen('warn');

    thrown(() => applySeatAnswer(blue, cardAction(blue, CardName.FISH)));

    expect(loader.peek(game.id), 'the live table stays').to.eq(game);
    expect(errors).to.have.length(1);
    expect(errors[0]).to.include('DEFECT').and.to.include('the rebuild threw — Error: a planted load failure');
    expect(heard).to.have.length(1);
    expect(tableRebuildInProgress(), 'the process is not left «rebuilding»').to.eq(false);
    const saves = game.lastSaveId;
    game.save();
    expect(game.lastSaveId, 'the next save really saves').to.eq(saves + 1);
    expect(answerJournalOf(game).off, '…and turns the journal back on').to.be.undefined;
  });

  it('the journal is cleared at every save — the base moves, and an answer during which the table saved is no entry', async () => {
    const {game, blue, red} = await tableInPlay();
    const atTurnStart = answerJournalOf(game).base;
    expect(atTurnStart, 'the turn\'s save is the base').not.to.be.undefined;
    expect(answerJournalOf(game).entries).to.have.length(0);

    applySeatAnswer(blue, cardAction(blue, CardName.TARDIGRADES));
    expect(answerJournalOf(game).entries.map((entry) => entry.seat), 'an accepted answer is an entry').to.deep.eq([blue.id]);

    game.save();
    expect(answerJournalOf(game).entries, 'a save clears it').to.have.length(0);
    expect(answerJournalOf(game).base, 'and is the new base').not.to.eq(atTurnStart);
    expect(answerJournalOf(game).base?.text).not.to.eq(atTurnStart?.text);

    // Blue's second action ends the turn — Red's turn starts, and SAVES, inside Blue's answer: that save holds it.
    applySeatAnswer(blue, cardAction(blue, CardName.FISH));
    expect(red.getWaitingFor(), 'Red is asked').not.to.be.undefined;
    expect(answerJournalOf(game).entries, 'the answer during which the table saved is no entry').to.have.length(0);
  });
});
