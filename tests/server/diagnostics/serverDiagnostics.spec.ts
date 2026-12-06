import {expect} from 'chai';
import {createHash} from 'crypto';
import {CardName} from '../../../src/common/cards/CardName';
import {causeOf} from '../../../src/common/diagnostics/cause';
import {classifyLine, tagOf} from '../../../src/common/diagnostics/classify';
import {fingerprintId, scrubText} from '../../../src/common/diagnostics/privacy';
import {Resource} from '../../../src/common/Resource';
import {illegalStateLine, ServerDiagSignal, setServerDiagnosticsSink} from '../../../src/server/diagnostics/serverDiagnostics';
import {Game} from '../../../src/server/Game';
import {TestPlayer} from '../../TestPlayer';

/**
 * THE GAME SERVER'S DIAGNOSTICS FACADE (`src/server/diagnostics/serverDiagnostics.ts`, docs/claude/diagnostics.md § 1).
 *
 * #281: a rule charged a seat M€ it could not pay; `Stock.add` clamped the deduction (the seat lost what it had) and
 * `Game.logIllegalState` only PRINTED it — the diagnostics got no record, no class and no way back to the table. An
 * illegal state of the engine is an `integrity` record of its own: the facade's second door, one signal, filed under
 * the class the shape table gives it, naming the game and its newest save in the form the scrub turns into the
 * references `npm run diag -- save` takes.
 */
const GAME = 'g1a2b3c4d5e6';
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

describe('serverDiagnostics — an ILLEGAL STATE of the engine is an integrity record of its own', () => {
  let heard: Array<ServerDiagSignal>;
  let warn: typeof console.warn;
  let printed: Array<string>;

  beforeEach(() => {
    heard = [];
    printed = [];
    setServerDiagnosticsSink((signal) => heard.push(signal));
    warn = console.warn;
    // (The server's own log line stays — `tests/player/Stock.spec.ts` holds its words.)
    console.warn = (...args: Array<unknown>) => {
      printed.push(String(args[0]));
    };
  });

  afterEach(() => {
    console.warn = warn;
    setServerDiagnosticsSink(undefined);
  });

  function table(): {game: Game, player: TestPlayer} {
    const player = TestPlayer.BLUE.newPlayer({name: 'player1'});
    const game = Game.newInstance(GAME, [player], player, 'spectator-id');
    // The NEXT save of this table takes 42: the newest one on disk is 41.
    game.lastSaveId = 42;
    return {game, player};
  }

  it('a deduction a seat cannot pay is ONE signal: tagged, filed under its class, naming the game and its newest save', () => {
    const {player} = table();
    player.megaCredits = 6;
    player.stock.add(Resource.MEGACREDITS, -18);

    // The rule is untouched: the seat still loses what it had, and the server still prints its own line.
    expect(player.megaCredits).eq(0);
    expect(printed).deep.eq(['Illegal state: Adjusting -18 megacredits when player has 6']);

    expect(heard, 'the diagnostics hear the illegal state').has.length(1);
    const [signal] = heard;
    const line = signal.text.split('\n')[0];
    expect(signal.level).eq('warn');
    expect(tagOf(line)).eq('illegal-state');
    expect(classifyLine(line, 'warn')).deep.eq({family: 'illegal-state', kind: 'integrity', known: true});
    expect(causeOf(signal.text, 'warn')).deep.include({cls: 'illegal-state/stock/megacredits', shape: 'illegal-state/stock', tier: 'defect'});
    expect(line).contains(`game ${GAME} · save 41`);
    // Filed by its class, never by its frames: a `stack` would make the hub file it as an exception.
    expect(signal.stack).eq(undefined);
    // …and the frames under the line say which rule asked.
    expect(signal.text.split('\n').slice(1).join('\n')).contains('Stock.add');
    // Every automatic event is scrubbed: the game becomes the reference `npm run diag -- save <g#…> <n>` takes.
    expect(scrubText(line, {ids: [], names: []}, sha256)).contains(`game ${fingerprintId(GAME, sha256)} · save 41`);
  });

  it('the class carries no amount: two deductions of one resource are one class, another resource is another', () => {
    const {player} = table();
    player.megaCredits = 2;
    player.stock.add(Resource.MEGACREDITS, -5);
    player.plants = 1;
    player.stock.add(Resource.PLANTS, -8);
    expect(heard.map((signal) => causeOf(signal.text, 'warn')?.cls)).deep.eq(['illegal-state/stock/megacredits', 'illegal-state/stock/plants']);
  });

  it('a lawful clamp says nothing — a deduction with a SOURCE (an attack) takes what there is', () => {
    const {player} = table();
    player.megaCredits = 2;
    player.stock.add(Resource.MEGACREDITS, -5, {from: {card: CardName.SABOTAGE}});
    expect(player.megaCredits).eq(0);
    expect(heard).deep.eq([]);
  });

  it('every other rule\'s illegal state reads as a class of its own words — never an amount, a seat or the game', () => {
    const at = {gameId: GAME, lastSaveId: 7, generation: 3, phase: 'action'};
    const classOf = (description: string) => causeOf(illegalStateLine(description, at), 'warn')?.cls;
    expect(classOf('A greenery tile reached the engine\'s seating door for blue under a law that replaces it — an entry is missing'))
      .eq('illegal-state/diverted-net/greenery');
    expect(classOf('A ocean tile reached the engine\'s seating door for red under a law that replaces it — an entry is missing'))
      .eq('illegal-state/diverted-net/ocean');
    expect(classOf('MarsBot Mining Guild bank recursion')).eq('illegal-state/rule/marsbot-mining-guild-bank-recursion');
    expect(classOf('neutral rally: the recount disagrees with the plan')).eq('illegal-state/rule/neutral-rally:-the-recount-disagrees-with-the-plan');
    expect(classOf('neutral rally: the recount disagrees with the plan'), 'another game, another save — one class')
      .eq(causeOf(illegalStateLine('neutral rally: the recount disagrees with the plan', {gameId: 'gffffeeee0000', lastSaveId: 300, generation: 9, phase: 'production'}), 'warn')?.cls);
  });

  it('a game with no save yet says so — never a save number nobody can fetch', () => {
    expect(illegalStateLine('x', {gameId: GAME, lastSaveId: 0, generation: 1, phase: 'research'})).eq(`[illegal-state] x — game ${GAME} · no save yet (generation 1, phase research)`);
    expect(illegalStateLine('x', {gameId: GAME, lastSaveId: 1, generation: 1, phase: 'research'})).eq(`[illegal-state] x — game ${GAME} · save 0 (generation 1, phase research)`);
  });

  it('with no sink the door is silent, and a sink that throws never breaks the game', () => {
    const {player} = table();
    setServerDiagnosticsSink(undefined);
    player.megaCredits = 1;
    player.stock.add(Resource.MEGACREDITS, -3);
    setServerDiagnosticsSink(() => {
      throw new Error('the carrier is gone');
    });
    player.megaCredits = 1;
    expect(() => player.stock.add(Resource.MEGACREDITS, -3)).not.to.throw();
    expect(player.megaCredits).eq(0);
  });
});
