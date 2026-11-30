import {expect} from 'chai';
import {BoardName} from '../../src/common/boards/BoardName';
import {IGame} from '../../src/server/IGame';
import {TestPlayer} from '../TestPlayer';
import {FuzzConfig, fuzzConfig, FuzzHooks, runFuzzGame, silenceEvictionNotes} from './engineFuzz';
import {describeShrunk, shrink} from './shrink';

/*
 * THE SHRINKER (`shrink.ts`): a violation of a whole random game cut down to what still names it. Each defect here is
 * PLANTED into the engine's game by a hook, so what it needs is known — and the shrinker must find exactly that.
 */
describe('shrink — a violation, cut down to what still names it', () => {
  let unsilence = () => {};
  before(() => {
    unsilence = silenceEvictionNotes();
  });
  after(async () => {
    await new Promise((resolve) => setImmediate(resolve));
    unsilence();
  });

  /** Every question goes from the table the moment `when` is true of it — the dead table of I1. */
  function plant(when: (game: IGame) => boolean): FuzzHooks {
    return {afterAnswer: (game) => {
      if (when(game)) {
        game.players.forEach((player) => (player as TestPlayer).popWaitingFor?.());
      }
    }};
  }

  /** The first game of these seeds whose planted class stands at least `late` answers in — something to shrink. */
  function late(hooks: FuzzHooks, kind: RegExp, at: number): {config: FuzzConfig, key: string, step: number} {
    for (let seed = 990000; seed < 990040; seed++) {
      const config = fuzzConfig(seed, {space: 2, viewEvery: 50});
      const found = runFuzzGame(config, hooks).violations.find((violation) => kind.test(violation.key));
      if (found !== undefined && found.step >= at) {
        return {config, key: found.key, step: found.step};
      }
    }
    throw new Error('no game of these seeds has the planted class so late');
  }

  it('a class that needs a second generation keeps the passes that led there — and no rule of the table', () => {
    const hooks = plant((game) => game.generation >= 2);
    const {config, key, step} = late(hooks, /^I1\|/, 25);
    const shrunk = shrink(config, key, hooks, {runs: 600, ms: 60_000});
    expect(shrunk, `${key} names itself again by its own tape`).not.to.eq(undefined);
    expect([shrunk?.key, shrunk?.from]).to.deep.eq([key, step]);
    expect(shrunk?.answers, `from ${step} answers`).to.be.lessThan(step / 2);
    // (Nothing about this defect needs a rule. MarsBot may stay: a class is named by the answer that raised it, and
    // without the bot the generation is ended by another one.)
    expect(shrunk?.rules.boardName).to.eq(BoardName.THARSIS);
    expect(Object.keys(shrunk?.rules ?? {}).filter((rule) => !['boardName', 'automa'].includes(rule)), 'rules it does not need').to.deep.eq([]);
    expect(shrunk?.humans, 'and one seat is enough').to.eq(1);

    // The case stands by itself: played again by its tape, it names the same class — and nothing without the defect.
    const again = runFuzzGame(shrunk!.config, {...hooks, tape: shrunk!.tape});
    expect(again.violations.map((violation) => violation.key)).to.include(key);
    expect(runFuzzGame(shrunk!.config, {tape: shrunk!.tape}).violations.map((violation) => violation.key)).to.deep.eq([]);
    const told = describeShrunk(shrunk!);
    expect(told.trace.length, 'every answer of it is told').to.be.greaterThan(0);
  }).timeout(90_000);

  it('a rule the class does need is kept', () => {
    const hooks = plant((game) => game.gameOptions.venusNextExtension && game.generation >= 2);
    const {config, key} = late({...hooks}, /^I1\|/, 10);
    const shrunk = shrink(config, key, hooks, {runs: 400, ms: 60_000});
    expect(shrunk?.rules.venusNextExtension, 'Venus is part of it').to.eq(true);
    expect(Object.keys(shrunk?.rules ?? {}).filter((rule) => !['boardName', 'venusNextExtension'].includes(rule)), 'and nothing else').to.deep.eq([]);
  }).timeout(90_000);

  it('the limits hold — a shrink stopped early still gives a smaller case that names the class', () => {
    const hooks = plant((game) => game.generation >= 2);
    const {config, key, step} = late(hooks, /^I1\|/, 25);
    const shrunk = shrink(config, key, hooks, {runs: 12, ms: 60_000});
    expect(shrunk?.runs).to.be.at.most(13);
    expect(shrunk?.answers).to.be.at.most(step);
    expect(runFuzzGame(shrunk!.config, {...hooks, tape: shrunk!.tape}).violations.map((violation) => violation.key)).to.include(key);
  }).timeout(60_000);

  it('a class the game does not name again has nothing to shrink', () => {
    expect(shrink(fuzzConfig(7, {maxSteps: 40}), 'I1|never|named', {}, {runs: 5, ms: 5_000})).to.eq(undefined);
  }).timeout(20_000);
});
