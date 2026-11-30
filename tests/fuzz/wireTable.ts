/*
 * A TABLE ONE SEAT OF WHICH IS ANSWERED OVER THE WIRE — whole games of the engine fuzz's tables, where one human seat
 * answers as the browser autopilot's other seats do (`tests/testing/rivalSeat.ts`): its only input is the JSON of
 * `/api/player`, its only output a POST to `/player/input`, both through the server's own handlers (so an answer is
 * refused in the server's own words, a stale one by its own gate). Nothing of the engine crosses: the body is text.
 * The other seats answer with the engine's facts, as in the fuzz.
 *
 * At every question of the wired seat its facts are HELD TO THE ENGINE's (`factsDifference`) — the page's reading of a
 * payment, of a card's ways to pay, of the Hydronetwork's stocks, of the opening's budget is the server's, or the
 * difference is named with the node it stands at.
 */
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {SPENDABLE_RESOURCES} from '../../src/common/inputs/Spendable';
import {PaymentOptions} from '../../src/common/inputs/Payment';
import {PlayerInputModel} from '../../src/common/models/PlayerInputModel';
import {Phase} from '../../src/common/Phase';
import {SeededRandom} from '../../src/common/utils/Random';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {ServerDiagSignal, setServerDiagnosticsSink} from '../../src/server/diagnostics/serverDiagnostics';
import {Server} from '../../src/server/models/ServerModel';
import {ApiPlayer} from '../../src/server/routes/ApiPlayer';
import {PlayerInput} from '../../src/server/routes/PlayerInput';
import {FakeGameLoader} from '../routes/FakeGameLoader';
import {MockRequest, MockResponse} from '../routes/HttpMocks';
import {RouteTestScaffolding} from '../routes/RouteTestScaffolding';
import {answerSeat, replyOf, rivalSteering, SeatDoor} from '../testing/rivalSeat';
import {FuzzConfig, newGame} from './engineFuzz';
import {engineSeatFacts} from './engineSeatFacts';
import {randomAnswer, SeatFacts} from './randomAnswer';
import {SeatView, wireSeatFacts} from './wireSeatFacts';

/** A request that hands its body over the moment the handler listens for it. */
class BodyRequest extends MockRequest {
  constructor(private readonly body: string) {
    super();
  }
  public override once(type: 'end', cb: () => void): void {
    super.once(type, cb);
    queueMicrotask(() => {
      this.emitter.emit('data', Buffer.from(this.body, 'utf8'));
      this.emitter.emit('end');
    });
  }
}

/** A seat's door through the server's own handlers: text in, text out. */
export function seatDoor(game: IGame, player: IPlayer, heard: (answer: InputResponse, taken: boolean) => void = () => {}): SeatDoor {
  const gameLoader = new FakeGameLoader();
  void gameLoader.add(game);
  return {
    read: async () => {
      const response = new MockResponse();
      const route = new RouteTestScaffolding();
      route.ctx.gameLoader = gameLoader;
      route.url = `/api/player?id=${player.id}`;
      await route.get(ApiPlayer.INSTANCE, response);
      return JSON.parse(response.content) as SeatView;
    },
    send: async (answer, promptId) => {
      const response = new MockResponse();
      const route = new RouteTestScaffolding(new BodyRequest(JSON.stringify({...answer, promptId})));
      route.ctx.gameLoader = gameLoader;
      route.url = `/player/input?id=${player.id}`;
      await route.post(PlayerInput.INSTANCE, response);
      const reply = replyOf(response.statusCode, response.content);
      heard(answer, reply.kind === 'taken');
      return reply;
    },
  };
}

/** What a bill that takes `options` can be paid with, as `facts` read it: each resource the seat holds that pays there. */
function purse(facts: SeatFacts, options: Partial<PaymentOptions>): string {
  const held = facts.holdings();
  return SPENDABLE_RESOURCES.filter((resource) => resource === 'megacredits' || held[resource] > 0)
    .map((resource) => ({resource, worth: facts.worth(resource, options)}))
    .filter(({worth}) => worth > 0)
    .map(({resource, worth}) => `${resource} ${held[resource]}×${worth}`).join(' ');
}

/** The first node of the question where the two implementations of `SeatFacts` read something else, or `undefined`. */
export function factsDifference(model: PlayerInputModel, wire: SeatFacts, engine: SeatFacts, at = ''): string | undefined {
  const differ = (what: string, a: unknown, b: unknown): string | undefined => {
    const [wired, real] = [JSON.stringify(a), JSON.stringify(b)];
    return wired === real ? undefined : `${at}${model.type}: ${what} — the wire reads ${wired}, the engine ${real}`;
  };
  switch (model.type) {
  case 'payment':
    return differ('the bill', purse(wire, model.paymentOptions), purse(engine, model.paymentOptions));
  case 'projectCard':
    for (const card of model.cards.filter((offered) => offered.isDisabled !== true)) {
      // (THE ENGINE's FACTS KNOW A STANDARD PROJECT's OWN UNITS LESS THAN THE SERVER DOES: its list never held the three
      // corporations' — Kuiper Cooperative's asteroids, Aurorai's data, Spire's science — and it stays so, or every
      // recorded seed of the fuzz would answer differently. The wire is held to the server's own list, the one
      // `SelectStandardProjectToPlay.validate` takes.)
      const own = card.standardProjectCanPayWith;
      const ways = {...engine.waysToPay(model, card), ...(own !== undefined ? {kuiperAsteroids: own.kuiperAsteroids === true, auroraiData: true, spireScience: true} : {})};
      const found = differ(`the bill of ${card.name}`, purse(wire, wire.waysToPay(model, card)), purse(engine, ways));
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  case 'deltaProject':
    return differ('the stocks of an advance', wire.hydroPools(), engine.hydroPools());
  case 'initialCards': {
    // (Every corporation of the deal: what each one's purse buys.)
    const corporations = model.options[0];
    for (const corporation of corporations.type === 'card' ? corporations.cards : []) {
      const picked: Array<InputResponse> = [{type: 'card', cards: [corporation.name]}];
      const found = differ(`the opening of ${corporation.name}`, wire.openingLimit(model, picked), engine.openingLimit(model, picked));
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }
  case 'or':
  case 'and':
    for (const [index, option] of model.options.entries()) {
      const found = factsDifference(option, wire.at(index), engine.at(index), `${at}${model.type}#${index} › `);
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  default:
    return undefined;
  }
}

export type WireGame = {
  seed: number,
  end: 'ended' | 'capped' | 'stuck',
  /** The questions the wired seat answered, and the attempts the server refused on the way. */
  questions: number,
  refusals: Array<string>,
  /** What the wired seat could not answer (the seat's own words), and where the two readings of its facts part. */
  unanswered: Array<string>,
  differences: Array<string>,
  /** What the server reported while it applied an answer of the wired seat (a plain throw, not a refusal). */
  reported: Array<string>,
  /** The wired seat's taken answers by type, the nested ones included. */
  answered: Record<string, number>,
  /** Where the seat went, by the walk's own words (`sp:Aquifer`, `pass`, `or#3`…) — numbers of branches left out. */
  moves: Record<string, number>,
};

/** Every type an answer answers with, the nested ones included. */
function typesOf(answer: InputResponse): Array<string> {
  return [answer.type, ...(answer.type === 'or' ? typesOf(answer.response) :
    answer.type === 'and' || answer.type === 'initialCards' ? answer.responses.flatMap(typesOf) : [])];
}

/** An answer of ANOTHER seat — drawn with the engine's facts, as in the fuzz, and sent through the same door. */
async function engineSeatAnswers(game: IGame, player: IPlayer, config: FuzzConfig, rng: SeededRandom): Promise<void> {
  const door = seatDoor(game, player);
  for (let attempt = 0; attempt < config.maxRefusals; attempt++) {
    const standing = player.getWaitingFor();
    const model = Server.getWaitingFor(player, standing);
    if (model === undefined) {
      return;
    }
    const answer = randomAnswer(model, {facts: engineSeatFacts(player, standing), top: true, knobs: config.knobs, visited: []}, rng);
    if ((await door.send(answer, model.promptId)).kind === 'taken') {
      return;
    }
  }
  throw new Error(`seed ${config.seed}: a seat answered with the ENGINE's facts had no answer taken — the engine fuzz's finding, not the wire's`);
}

/** ONE GAME of `config` (a seed's table — `fuzzConfig`), one seat of it answered over the wire. */
export async function playWireGame(config: FuzzConfig): Promise<WireGame> {
  const out: WireGame = {seed: config.seed, end: 'capped', questions: 0, refusals: [], unanswered: [], differences: [], reported: [], answered: {}, moves: {}};
  const rng = new SeededRandom(config.answerSeed);
  const processRng = new SeededRandom(config.processSeed);
  const real = {random: Math.random, log: console.log, warn: console.warn, error: console.error, info: console.info};
  let wiredAnswers = false;
  Math.random = () => processRng.next();
  console.log = console.info = console.warn = console.error = () => {};
  setServerDiagnosticsSink((signal: ServerDiagSignal) => {
    if (wiredAnswers) {
      out.reported.push(signal.text.split('\n')[0]);
    }
  });
  try {
    const game = newGame(config);
    const humans = game.players.filter((player) => !player.isMarsBot);
    const wired = humans[config.seed % humans.length];
    const door = seatDoor(game, wired, (answer, taken) => {
      for (const type of taken ? typesOf(answer) : []) {
        out.answered[type] = (out.answered[type] ?? 0) + 1;
      }
    });
    const over = () => game.phase === Phase.END;
    for (let step = 0; step < config.maxSteps && !over(); step++) {
      const asked = humans.filter((player) => player.getWaitingFor() !== undefined);
      // (An optional question — the draft's re-pick, a sitting's early close — is answered now and then, as in the fuzz.)
      const mandatory = asked.filter((player) => player.getWaitingFor()?.optional !== true);
      const pool = mandatory.length === 0 || rng.next() < 0.1 ? asked : mandatory;
      if (pool.length === 0) {
        out.end = 'stuck';
        out.unanswered.push(`seed ${config.seed}, step ${step}: the table asks no human seat — phase ${game.phase}`);
        return out;
      }
      const player = pool[rng.nextInt(pool.length)];
      if (player !== wired) {
        await engineSeatAnswers(game, player, config, rng);
        continue;
      }
      const standing = wired.getWaitingFor();
      const where = `seed ${config.seed}, step ${step}, ${game.phase} of generation ${game.generation} — ${standing?.type}`;
      wiredAnswers = true;
      const move = await answerSeat(door, (view) => {
        // (Read where the seat reads its question: nothing has moved between the two readings.)
        const difference = view.waitingFor === undefined ? undefined : factsDifference(view.waitingFor, wireSeatFacts(view), engineSeatFacts(wired, standing));
        if (difference !== undefined) {
          out.differences.push(`${where}: ${difference}`);
        }
        return rivalSteering(view, rng);
      }, rng);
      wiredAnswers = false;
      out.refusals.push(...move.refused.map((refusal) => `${where} · ${refusal.word}: ${refusal.said} — ${JSON.stringify(refusal.answer).slice(0, 400)}`));
      if (move.kind !== 'answered') {
        out.end = 'stuck';
        out.unanswered.push(`${where} — ${move.kind === 'idle' ? 'the seat was asked nothing at its own question' : move.why}`);
        return out;
      }
      out.questions++;
      const word = move.word.replace(/#\d+$/, '');
      out.moves[word] = (out.moves[word] ?? 0) + 1;
    }
    out.end = over() ? 'ended' : 'capped';
    return out;
  } finally {
    Math.random = real.random;
    console.log = real.log;
    console.info = real.info;
    console.warn = real.warn;
    console.error = real.error;
    setServerDiagnosticsSink(undefined);
  }
}
