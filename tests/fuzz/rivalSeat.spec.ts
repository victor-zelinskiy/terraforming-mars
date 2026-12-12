import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {STALE_PROMPT} from '../../src/common/app/AppErrorId';
import {CardName} from '../../src/common/cards/CardName';
import {Tag} from '../../src/common/cards/Tag';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {Payment} from '../../src/common/inputs/Payment';
import {Phase} from '../../src/common/Phase';
import {ConstRandom, SeededRandom} from '../../src/common/utils/Random';
import {newProjectCard} from '../../src/server/createCard';
import {Helion} from '../../src/server/cards/corporation/Helion';
import {DeltaWorks} from '../../src/server/cards/delta/DeltaWorks';
import {ModularFloodgates} from '../../src/server/cards/delta/ModularFloodgates';
import {Donation} from '../../src/server/cards/prelude/Donation';
import {Loan} from '../../src/server/cards/prelude/Loan';
import {HeadStart} from '../../src/server/cards/promo/HeadStart';
import {KuiperCooperative} from '../../src/server/cards/promo/KuiperCooperative';
import {PlayProjectCard} from '../../src/server/deferredActions/PlayProjectCard';
import {IGame} from '../../src/server/IGame';
import {testGame} from '../TestGame';
import {fakeCard, runAllActions} from '../TestingUtils';
import {TestPlayer} from '../TestPlayer';
import {answerSeat, ATTEMPTS, BARREN_DRAWS, passOf, replyOf, REREADS, rivalSteering, SEAT_KNOBS, SeatDoor, SeatReply} from '../testing/rivalSeat';
import {fuzzConfig, silenceEvictionNotes} from './engineFuzz';
import {randomAnswer} from './randomAnswer';
import {playWireGame, seatDoor, WireGame} from './wireTable';
import {SeatView, wireSeatFacts} from './wireSeatFacts';

/**
 * THE BROWSER AUTOPILOT's OTHER HUMAN SEATS, WITH NO BROWSER (FREEZE ZERO, CI #238 — `tests/testing/rivalSeat.ts`):
 * the answerer the pilot plays them with, on the real engine and through the server's own handlers.
 *
 *   · the question the seat stood on for ten minutes, and the three a special case was once written for — each with
 *     the one answer the harness used to have REFUSED (the control), and the seat's own taken;
 *   · WHOLE GAMES one seat of which has only its page's JSON: never left without an answer, and its facts are the
 *     engine's at every question (`wireTable.ts`);
 *   · what the answerer does at its bounds, and what it says there;
 *   · nothing of it drags the server's code into a Playwright process.
 *
 * A LONG RUN over other tables: `TM_WIRE_GAMES=<n> [TM_WIRE_SEED=<the first seed, default 1000>] npx mocha
 * --import=tsx --require tests/testing/setup.ts --no-timeouts tests/fuzz/rivalSeat.spec.ts` — it prints its numbers
 * and everything it found.
 */

/** Streams of answers each case is drawn with (a pass on one lucky draw says nothing). */
const STREAMS = [0.05, 0.17, 0.29, 0.41, 0.53, 0.65, 0.77, 0.89];

let tables = 0;
function table(options: Parameters<typeof testGame>[1]): [IGame, TestPlayer, TestPlayer] {
  const [game, seat, other] = testGame(2, options, `-rival-seat-${tables++}`);
  return [game, seat, other];
}

/** The seat's answer to what it stands on, taken with nothing refused on the way — once per stream, each on a fresh table. */
async function takenAtOnce(stand: () => Promise<SeatDoor>): Promise<void> {
  for (const stream of STREAMS) {
    const rng = new SeededRandom(stream);
    const move = await answerSeat(await stand(), (view) => rivalSteering(view, rng), rng);
    expect(move.refused.map((refusal) => `${refusal.said} — ${JSON.stringify(refusal.answer)}`), `stream ${stream}`).to.deep.eq([]);
    expect(move.kind, `stream ${stream}`).to.eq('answered');
  }
}

/** The answer the harness used to have is REFUSED here — the control: the case is the one it stood on. */
async function refusedWith(door: SeatDoor, answer: (view: SeatView) => InputResponse, words: string): Promise<void> {
  const view = await door.read();
  expect(await door.send(answer(view), view.waitingFor?.promptId)).to.deep.eq({kind: 'refused', word: `400 ${JSON.stringify({message: words})}`});
}

/** One step of the road to a case: the answer made of the view, taken by the server. */
async function walk(door: SeatDoor, answer: (view: SeatView) => InputResponse): Promise<void> {
  const view = await door.read();
  expect(await door.send(answer(view), view.waitingFor?.promptId)).to.deep.eq({kind: 'taken'});
}

describe('the rival seat — every question of a seat is answered over the wire', () => {
  // (The route prints a refused payment's stack, as it does in the product — the controls ask for it.)
  const real = {warn: console.warn, log: console.log};
  let unsilence = () => {};
  before(() => {
    unsilence = silenceEvictionNotes();
  });
  beforeEach(() => {
    console.warn = () => {};
  });
  afterEach(() => {
    console.warn = real.warn;
  });
  after(async () => {
    await new Promise((resolve) => setImmediate(resolve));
    unsilence();
  });

  describe('CI #238, game 159005 — «Фора»\'s bonus menu whose first branch M€ alone cannot pay', () => {
    /** The seat's own road of that game: the prelude, a greenery for 23 M€, its cell, the steel, the M€. */
    async function stand(helion: boolean): Promise<SeatDoor> {
      const [game, seat, other] = table({preludeExtension: true, promoCardsOption: true});
      game.phase = Phase.PRELUDES;
      if (helion) {
        // (The campaign seats Helion first in that seat's lineage: heat pays as M€.)
        seat.playedCards.push(new Helion());
        seat.canUseHeatAsMegaCredits = true;
        seat.heat = 2;
      }
      seat.preludeCardsInHand = [new HeadStart(), new Loan()];
      other.preludeCardsInHand = [new Donation(), new Loan()];
      seat.cardsInHand = [CardName.STRIP_MINE, CardName.INDUSTRIAL_MICROBES, CardName.MEDICAL_LAB].flatMap((name) => newProjectCard(name) ?? []);
      seat.megaCredits = 28;
      seat.takeAction();
      runAllActions(game);
      const door = seatDoor(game, seat);
      await walk(door, () => ({type: 'card', cards: [CardName.HEAD_START]}));
      await walk(door, ({waitingFor: menu}) => ({
        type: 'or',
        index: menu?.type === 'or' ? menu.options.findIndex((option) => option.type === 'projectCard' && option.cards.some((card) => card.name === CardName.GREENERY_STANDARD_PROJECT)) : -1,
        response: {type: 'projectCard', card: CardName.GREENERY_STANDARD_PROJECT, payment: Payment.of({megacredits: 23})},
      }));
      // (A cell that pays nothing: the seat's purse is the road's, whatever the board.)
      const bare = (id: string) => {
        const space = game.board.spaces.find((candidate) => candidate.id === id);
        return space !== undefined && space.bonus.length === 0 && game.board.getAdjacentSpaces(space).every((next) => next.tile === undefined);
      };
      await walk(door, ({waitingFor: cells}) => ({type: 'space', spaceId: cells?.type === 'space' ? cells.spaces.find(bare) ?? cells.spaces[0] : '00'}));
      for (const resource of ['steel', 'megacredits'] as const) {
        await walk(door, ({waitingFor: menu}) => ({
          type: 'or', index: menu?.bonusActionPrompt?.gains?.find((gain) => gain.resource === resource)?.index ?? -1, response: {type: 'option'}}));
      }
      return door;
    }

    for (const helion of [false, true]) {
      describe(helion ? 'a Helion seat' : 'a plain seat', () => {
        it('is that menu: the walk\'s line of the stuck game, to the branch — no pass, no plain option, no project to steer to', async () => {
          const view = await (await stand(helion)).read();
          const menu = view.waitingFor;
          expect(menu?.title).to.eq('Take your first action');
          expect(menu?.bonusActionPrompt?.source).to.eq(CardName.HEAD_START);
          expect(menu?.type === 'or' ? menu.options.map((option) => option.type) : []).to.deep.eq(['projectCard', 'or', 'projectCard', 'card']);
          expect(menu === undefined ? 0 : passOf(menu)).to.eq(-1);
          // (Ten minutes of the stuck game's looks rolled the steering again and again: no terraforming project was lit.)
          expect(rivalSteering(view, new ConstRandom(0))).to.deep.eq([]);
        });

        it('the harness\'s one answer — the first branch, its cheapest card paid in M€ — is refused in that game\'s words', async () => {
          await refusedWith(await stand(helion), ({waitingFor: menu}) => {
            const first = menu?.type === 'or' && menu.options[0].type === 'projectCard' ? [...menu.options[0].cards] : [];
            const card = first.sort((a, b) => (a.calculatedCost ?? 0) - (b.calculatedCost ?? 0))[0];
            return {type: 'or', index: 0, response: {type: 'projectCard', card: card.name, payment: Payment.of({megacredits: card.calculatedCost})}};
          }, 'You do not have that many resources to spend');
        });

        it('it is no dead question: an answer through EACH of its four branches is taken', async () => {
          for (const index of [0, 1, 2, 3]) {
            const door = await stand(helion);
            await walk(door, (view) => {
              const menu = view.waitingFor;
              expect(menu?.type).to.eq('or');
              const branch = menu?.type === 'or' ? menu.options[index] : undefined;
              return {type: 'or', index, response: randomAnswer(branch!, {facts: wireSeatFacts(view), top: false, knobs: SEAT_KNOBS, visited: []}, new SeededRandom(0.3))};
            });
          }
        });

        it('…and the seat answers it, at once', () => takenAtOnce(() => stand(helion)));
      });
    }
  });

  describe('the questions that each had a special case — the generator\'s now', () => {
    /** An action menu of the seat, with `arrange` done before it is asked. */
    function onTheMenu(options: Parameters<typeof testGame>[1], arrange: (seat: TestPlayer) => void): {game: IGame, seat: TestPlayer, door: SeatDoor} {
      const [game, seat] = table(options);
      game.phase = Phase.ACTION;
      arrange(seat);
      seat.takeAction();
      return {game, seat, door: seatDoor(game, seat)};
    }

    describe('THE HYDRONETWORK\'s ADVANCE short of energy (CI games 209 · 246): steel of the stock and steel on Modular Floodgates pay the rest', () => {
      async function stand(): Promise<SeatDoor> {
        const {door} = onTheMenu({deltaProjectExpansion: true, coloniesExtension: true}, (seat) => {
          const floodgates = new ModularFloodgates();
          floodgates.resourceCount = 1;
          seat.playedCards.push(new DeltaWorks(), floodgates, fakeCard({tags: [Tag.BUILDING, Tag.POWER, Tag.EARTH]}));
          seat.energy = 0;
          seat.steel = 1;
        });
        await walk(door, ({waitingFor: menu}) => ({
          type: 'or', index: menu?.type === 'or' ? menu.options.findIndex((option) => option.title === 'Advance on the Hydronetwork track') : -1, response: {type: 'option'}}));
        return door;
      }

      it('all of it in energy is refused', async () => {
        const door = await stand();
        const {waitingFor: advance} = await door.read();
        expect(advance?.type === 'deltaProject' ? advance.validSteps : []).to.deep.eq([1, 2]);
        const reply = await door.send({type: 'deltaProject', amount: 1, waiveReward: true}, advance?.promptId);
        expect(reply.kind).to.eq('refused');
      });
      it('the seat\'s mix is taken, at once', () => takenAtOnce(stand));
    });

    describe('A BILL M€ ALONE CANNOT PAY (CI game 246 — «Select how to pay…»): heat pays the rest', () => {
      async function stand(): Promise<SeatDoor> {
        const {door} = onTheMenu({}, (seat) => {
          seat.playedCards.push(new Helion());
          seat.canUseHeatAsMegaCredits = true;
          seat.megaCredits = 5;
          seat.heat = 5;
        });
        // (The award costs 8 M€, and how it is paid is the seat's next question.)
        await walk(door, ({waitingFor: menu}) => ({
          type: 'or', index: menu?.type === 'or' ? menu.options.findIndex((option) => option.type === 'or') : -1, response: {type: 'or', index: 0, response: {type: 'option'}}}));
        return door;
      }

      it('all of it in M€ is refused', async () => {
        await refusedWith(await stand(), ({waitingFor: bill}) => {
          expect(bill?.type).to.eq('payment');
          return {type: 'payment', payment: Payment.of({megacredits: bill?.type === 'payment' ? bill.amount : 0})};
        }, 'You do not have that many resources');
      });
      it('the seat\'s split is taken, at once', () => takenAtOnce(stand));
    });

    // (The steering used to pay a project in M€ and heat alone. A standard project's OWN units come from the model and
    // the page's reading of it, and no game of the sample below holds one — so they are asked here.)
    it('A PROJECT THE SEAT IS STEERED TO that only its own unit completes — Kuiper Cooperative\'s asteroids — is paid and taken', async () => {
      for (const stream of STREAMS) {
        const {door} = onTheMenu({}, (seat) => {
          const kuiper = new KuiperCooperative();
          kuiper.resourceCount = 5;
          seat.playedCards.push(kuiper);
          seat.megaCredits = 15;
        });
        const view = await door.read();
        const steered = rivalSteering(view, new SeededRandom(stream)).concat(rivalSteering(view, new ConstRandom(0)));
        const aquifer = steered.find(({word}) => word === 'sp:Aquifer');
        expect(aquifer, 'the aquifer is 18 M€, the seat holds 15').not.to.eq(undefined);
        expect(await door.send(aquifer!.answer, view.waitingFor?.promptId)).to.deep.eq({kind: 'taken'});
      }
    });

    describe('A CARD THE PROMPT ITSELF ASKS FOR (CI game 2123) that M€ alone cannot pay: steel pays the rest', () => {
      async function stand(): Promise<SeatDoor> {
        const [game, seat] = table({});
        game.phase = Phase.ACTION;
        seat.megaCredits = 8;
        seat.steel = 2;
        seat.cardsInHand = [CardName.INDUSTRIAL_MICROBES].flatMap((name) => newProjectCard(name) ?? []);
        seat.popWaitingFor();
        game.defer(new PlayProjectCard(seat));
        runAllActions(game);
        return seatDoor(game, seat);
      }

      it('all of it in M€ is refused', async () => {
        await refusedWith(await stand(), ({waitingFor: play}) => {
          expect(play?.type).to.eq('projectCard');
          return {type: 'projectCard', card: CardName.INDUSTRIAL_MICROBES, payment: Payment.of({megacredits: 12})};
        }, 'You do not have that many resources to spend');
      });
      it('the seat\'s payment is taken, at once', () => takenAtOnce(stand));
    });
  });

  // THE WIRE IS TOTAL. Six whole games (one seat of each; one, two and three humans, with MarsBot and without), chosen
  // for the questions they ask (≈ 6 s) — or a run of `TM_WIRE_GAMES` others (see the header).
  describe('whole games, one seat answered from its page\'s JSON alone', () => {
    const long = process.env.TM_WIRE_GAMES === undefined ? undefined :
      Array.from({length: Number(process.env.TM_WIRE_GAMES)}, (_, i) => Number(process.env.TM_WIRE_SEED ?? 1000) + i);
    const seeds = long ?? [1, 14, 27, 30, 37, 45];
    const games: Array<WireGame> = [];
    const all = <K extends 'refusals' | 'unanswered' | 'differences' | 'reported'>(key: K) => games.flatMap((game) => game[key]);

    before('the games are played', async function() {
      // eslint-disable-next-line no-invalid-this
      this.timeout(long === undefined ? 60_000 : 0);
      for (const seed of seeds) {
        games.push(await playWireGame(fuzzConfig(seed, {maxSteps: 4000})));
        // (The engine's saves and broadcasts settle as promises: let them go between games.)
        await new Promise((resolve) => setImmediate(resolve));
      }
      if (long !== undefined) {
        const answered: Record<string, number> = {};
        for (const [type, n] of games.flatMap((game) => Object.entries(game.answered))) {
          answered[type] = (answered[type] ?? 0) + n;
        }
        real.log(JSON.stringify({games: games.length, ended: games.filter((game) => game.end === 'ended').length, questions: games.reduce((n, game) => n + game.questions, 0),
          refused: all('refusals'), unanswered: all('unanswered'), differences: all('differences'), reported: all('reported'), answered}, null, 1));
      }
    });

    it('no question is left without an answer, and every game goes on to its end', () => {
      expect(all('unanswered')).to.deep.eq([]);
      expect(games.map((game) => `${game.seed}: ${game.end}`)).to.deep.eq(seeds.map((seed) => `${seed}: ended`));
    });

    it('the seat\'s facts are the engine\'s at every question (a payment, a card\'s ways to pay, the Hydronetwork, the opening)', () => {
      expect(all('differences')).to.deep.eq([]);
    });

    it('its answers are the rules\' — few refusals, and none of them makes the server report a failure', () => {
      const questions = games.reduce((n, game) => n + game.questions, 0);
      expect(questions).to.be.greaterThan(seeds.length * 50);
      expect(all('refusals').length, `refused:\n${all('refusals').join('\n')}`).to.be.at.most(Math.ceil(questions * 0.01));
      expect(all('reported')).to.deep.eq([]);
    });

    if (long === undefined) {
      it('…and the sample asks what it was chosen for', () => {
        const answered = new Set(games.flatMap((game) => Object.keys(game.answered)));
        for (const type of ['initialCards', 'or', 'and', 'option', 'card', 'projectCard', 'space', 'colony', 'party', 'player', 'amount', 'resource', 'resources',
          'productionToLose', 'deltaProject', 'deltaEspionage']) {
          expect(answered.has(type), `no «${type}» question was answered`).to.eq(true);
        }
        const went = new Set(games.flatMap((game) => Object.keys(game.moves)));
        expect(['pass', 'sp:Aquifer', 'sp:Asteroid:SP', 'sp:Greenery'].filter((word) => !went.has(word)), 'the steering').to.deep.eq([]);
      });
    }
  });

  describe('the answerer at its bounds (a door of the spec\'s own)', () => {
    type Sent = {answer: InputResponse, promptId: number | undefined};
    /** A door that serves `question(n)` at its n-th read and replies to every answer with `reply`. */
    function door(question: (read: number) => object | undefined, reply: (sent: Sent, n: number) => SeatReply): SeatDoor & {sent: Array<Sent>} {
      const sent: Array<Sent> = [];
      let reads = 0;
      return {
        sent,
        read: () => {
          const asked = question(reads++);
          return Promise.resolve({
            thisPlayer: {name: 'Rival', color: 'blue', tableau: []}, game: {generation: 3, gameOptions: {}},
            waitingFor: asked === undefined ? undefined : {title: 'A question', buttonLabel: '', promptId: 7, ...asked},
          } as unknown as SeatView);
        },
        send: (answer, promptId) => {
          sent.push({answer, promptId});
          return Promise.resolve(reply({answer, promptId}, sent.length));
        },
      };
    }
    const refuse = (): SeatReply => ({kind: 'refused', word: '400 {"message":"no"}'});
    const ask = (at: SeatDoor, steered: Parameters<typeof answerSeat>[1] = () => []) => answerSeat(at, steered, new SeededRandom(0.4));
    const many = (n: number) => Array.from({length: n}, (_, i) => `party-${i}`);
    const plain = {type: 'option', title: 'plain', buttonLabel: ''};
    const passing = {...plain, warnings: ['pass']};

    it(`${ATTEMPTS} DISTINCT answers, then it says so: the seat, the question, the count, the bound HIT, the last refusals`, async () => {
      const at = door(() => ({type: 'party', parties: many(40)}), (_sent, n) => n % 2 === 0 ? refuse() : {kind: 'refused', word: '400 {"message":"never"}'});
      const move = await ask(at);
      expect(at.sent.length).to.eq(ATTEMPTS);
      expect(new Set(at.sent.map(({answer}) => JSON.stringify(answer))).size).to.eq(ATTEMPTS);
      expect(move.kind === 'unanswered' ? move.why : '').to.eq(
        'the seat Rival (blue) stands on party «A question» in generation 3 — ' +
        `${ATTEMPTS} distinct answer(s) tried, none taken; the bound of ${ATTEMPTS} was hit; it has no pass; ` +
        `last refusals: 400 {"message":"no"} (${ATTEMPTS / 2}×) | 400 {"message":"never"} (${ATTEMPTS / 2}×). ` +
        'Observed, not judged: the question may have no answer the server takes (a defect of the product), or the answerer does not know its rule');
    });

    it('a question with fewer answers than the bound says the bound was NOT hit — and one the generator has none for is named with no answer sent', async () => {
      const two = door(() => ({type: 'player', players: ['red', 'green']}), refuse);
      const move = await ask(two);
      expect(two.sent.length).to.eq(2);
      expect(move.kind === 'unanswered' ? move.why : '').to.include(`2 distinct answer(s) tried, none taken; the bound of ${ATTEMPTS} was NOT hit: ${BARREN_DRAWS} draws in a row gave no other answer`);

      const none = door(() => ({type: 'player', players: []}), refuse);
      const dead = await ask(none);
      expect(none.sent).to.deep.eq([]);
      expect(dead.kind === 'unanswered' ? dead.why : '').to.include('0 distinct answer(s) tried, none taken; ')
        .and.to.include('was NOT hit: the generator has no other — a player asked with nobody to choose');
    });

    it('an OR refused through one branch is tried through every other before any branch twice — the pass after all of them', async () => {
      const menu = {type: 'or', options: [{...plain, type: 'party', parties: many(40)}, plain, passing, {...plain, type: 'party', parties: many(40)}]};
      const refused = door(() => menu, refuse);
      const move = await ask(refused);
      const branches = refused.sent.map(({answer}) => answer.type === 'or' ? answer.index : -1);
      expect(branches.slice(0, 3).sort()).to.deep.eq([0, 1, 3]);
      expect(branches.indexOf(2), 'the pass is the last').to.eq(branches.length - 1);
      expect(branches.length).to.eq(ATTEMPTS + 1);
      expect(move.kind === 'unanswered' ? move.why : '').to.include('options party,option,option,party (refused through 0,1,2,3)')
        .and.to.include(`the bound of ${ATTEMPTS} was hit; its pass was refused too`);

      const passed = door(() => menu, ({answer}) => answer.type === 'or' && answer.index === 2 ? {kind: 'taken'} : refuse());
      const last = await ask(passed);
      expect(last.kind === 'answered' ? last.word : '').to.eq('pass');
      expect(last.refused.length).to.eq(ATTEMPTS);
    });

    it('the steering goes first, in its order; one it has tried is not drawn again', async () => {
      const players = ['red', 'green', 'yellow'] as const;
      const at = door(() => ({type: 'player', players}), ({answer}) => answer.type === 'player' && answer.player === 'yellow' ? {kind: 'taken'} : refuse());
      const move = await ask(at, () => players.slice(0, 2).map((player) => ({answer: {type: 'player', player}, word: `to ${player}`})));
      expect(at.sent.map(({answer}) => answer.type === 'player' ? answer.player : '')).to.deep.eq([...players]);
      expect(move.refused.map(({word}) => word)).to.deep.eq(['to red', 'to green']);
      expect(move.kind).to.eq('answered');
    });

    it('a STALE answer is no refusal: the seat is read again and the question it now stands on is answered with its own number', async () => {
      const at = door((read) => ({type: 'player', players: ['red'], promptId: read === 0 ? 7 : 8}), (_sent, n) => n === 1 ? {kind: 'stale'} : {kind: 'taken'});
      const move = await ask(at);
      expect(at.sent.map(({promptId}) => promptId)).to.deep.eq([7, 8]);
      expect(move).to.deep.eq({kind: 'answered', word: 'player', refused: []});
    });

    it('a reply that was lost is never asked blind: the seat is read first — here it was applied, and nothing is asked', async () => {
      const at = door((read) => read === 0 ? {type: 'player', players: ['red']} : undefined, () => ({kind: 'lost'}));
      expect(await ask(at)).to.deep.eq({kind: 'idle', refused: []});
      expect(at.sent.length).to.eq(1);
    });

    it(`a question that moves under every answer ends the call after ${REREADS} re-reads, what moved it counted apart from the refusals`, async () => {
      const stale = await ask(door(() => ({type: 'player', players: ['red']}), () => ({kind: 'stale'})));
      expect(stale.kind === 'unanswered' ? stale.why : '').to.include('0 distinct answer(s) tried, none taken; ' +
        `the bound of ${REREADS} re-reads was hit (stale ${REREADS + 1} · reply lost 0 · replaced after a refusal 0)`);
      // (…and one replaced by another after each refusal.)
      const replaced = await ask(door((read) => ({type: 'player', players: ['red'], promptId: read}), refuse));
      expect(replaced.kind === 'unanswered' ? replaced.why : '').to.include(`replaced after a refusal ${REREADS + 1})`);
    });

    it('the server\'s own mark of a stale answer is read, never its words', () => {
      expect(replyOf(200, '{}')).to.deep.eq({kind: 'taken'});
      expect(replyOf(400, JSON.stringify({id: STALE_PROMPT, message: 'anything'}))).to.deep.eq({kind: 'stale'});
      expect(replyOf(400, '{"message":"stale prompt"}')).to.deep.eq({kind: 'refused', word: '400 {"message":"stale prompt"}'});
      expect(replyOf(503, 'Service\n  Unavailable')).to.deep.eq({kind: 'refused', word: '503 Service Unavailable'});
    });

    it('the steering on a menu: an action another console must see, every project that still terraforms, a pass — each in its chance', () => {
      const project = (name: string, extra: object = {}) => ({name, calculatedCost: 10, standardProjectCanPayWith: {}, standardProjectPreview: {effects: []}, ...extra});
      const view = {
        thisPlayer: {name: 'Rival', color: 'blue', tableau: [], megacredits: 40}, game: {generation: 3, gameOptions: {}},
        waitingFor: {type: 'or', title: 'A menu', buttonLabel: '', options: [
          {...plain, type: 'card', min: 1, max: 1, selectBlueCardAction: true, cards: [{name: 'Mars Nomads'}, {name: 'Search For Life'}]},
          {...plain, type: 'projectCard', paymentOptions: {}, cards: [
            project('Asteroid:SP', {standardProjectPreview: {effects: [], futile: 'maxed'}}), project('Aquifer'), project('Greenery', {isDisabled: true}),
            project('Air Scrapping', {calculatedCost: 99}), project('Power Plant:SP'),
          ]},
          passing,
        ]},
      } as unknown as SeatView;
      // (Always: the one action, the one project that is lit, terraforms and can be paid for, the pass — in this order.)
      const always = rivalSteering(view, new ConstRandom(0));
      expect(always.map(({word}) => word)).to.deep.eq(['or#0', 'sp:Aquifer', 'pass']);
      expect(always[0].answer).to.deep.eq({type: 'or', index: 0, response: {type: 'card', cards: ['Mars Nomads']}});
      expect(always[1].answer).to.deep.eq({type: 'or', index: 1, response: {type: 'projectCard', card: 'Aquifer', payment: Payment.of({megacredits: 10})}});
      expect(always[2].answer).to.deep.eq({type: 'or', index: 2, response: {type: 'option'}});
      // (…a project four times in five, an action every second time, a pass in three of ten.)
      expect(rivalSteering(view, new ConstRandom(0.6)).map(({word}) => word)).to.deep.eq(['sp:Aquifer']);
      expect(rivalSteering(view, new ConstRandom(0.9))).to.deep.eq([]);
    });

    it('a trade is one menu in four of a seat with a free fleet — and every one of them while the viewer looks at the colonies', () => {
      const view = {
        thisPlayer: {name: 'Rival', color: 'blue', tableau: [], megacredits: 40}, game: {generation: 3, gameOptions: {}},
        waitingFor: {type: 'or', title: 'A menu', buttonLabel: '', options: [
          {...plain, type: 'and', options: [
            {...plain, type: 'or', options: [{...plain, type: 'option', title: 'Pay 9 M€'}]},
            {...plain, type: 'colony', coloniesModel: [{name: 'Luna', isActive: true, colonies: []}]},
          ]},
          passing,
        ]},
      } as unknown as SeatView;
      const words = (n: number, watched?: boolean) => rivalSteering(view, new ConstRandom(n), watched).map(({word}) => word);
      expect([words(0.2), words(0.28), words(0.9), words(0.9, true)]).to.deep.eq([['trade', 'pass'], ['pass'], [], ['trade']]);
      expect(rivalSteering(view, new ConstRandom(0), true)[0].answer).to.deep.eq(
        {type: 'or', index: 0, response: {type: 'and', responses: [{type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', colonyName: 'Luna'}]}});
    });
  });

  it('A PLAYWRIGHT SPEC LOADS IT WITH NOTHING OF THE SERVER: every module it reaches is the tests\' own, `src/common`\'s or the page\'s pure functions', () => {
    const root = path.resolve(__dirname, '..', '..');
    const reached = new Set<string>();
    const outside = new Set<string>();
    const todo = [path.join(root, 'tests/testing/rivalSeat.ts')];
    for (let file = todo.pop(); file !== undefined; file = todo.pop()) {
      if (reached.has(file)) {
        continue;
      }
      reached.add(file);
      if (!file.endsWith('.ts')) {
        continue;
      }
      // (`import type` is erased by every loader; anything else may run.)
      for (const [, typed, from] of fs.readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s+(type\s)?(?:[^;'"]*?\sfrom\s+)?'([^']+)'/gm)) {
        if (typed !== undefined) {
          continue;
        }
        const base = from.startsWith('@/') ? path.join(root, 'src', from.slice(2)) : from.startsWith('.') ? path.resolve(path.dirname(file), from) : undefined;
        const found = base === undefined ? undefined : [base, `${base}.ts`, path.join(base, 'index.ts')].find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
        if (found === undefined) {
          outside.add(from);
        } else {
          todo.push(found);
        }
      }
    }
    const names = [...reached].map((file) => path.relative(root, file).replace(/\\/g, '/'));
    expect(names, 'the walk is real').to.include.members(['tests/fuzz/randomAnswer.ts', 'tests/fuzz/wireSeatFacts.ts', 'src/client/console/paymentPlan.ts', 'src/genfiles/cards.json']);
    expect(names.filter((name) => !/^(tests\/(fuzz|testing)\/|src\/common\/|src\/genfiles\/cards\.json$|src\/client\/(console\/paymentPlan|components\/(payment\/paymentModelUtils|actions\/poolPromise|PaymentLedger|PaymentDefaults))\.ts$)/.test(name))).to.deep.eq([]);
    expect([...outside], 'no package').to.deep.eq([]);
  });
});
