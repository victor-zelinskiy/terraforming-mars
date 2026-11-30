import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {Phase} from '../../src/common/Phase';
import {IGame} from '../../src/server/IGame';
import {addToReport, fuzzConfig, newReport, runFuzzGame, silenceEvictionNotes} from './engineFuzz';
import UNPLAYED from './engineFuzzUnplayed.json';
import {coverageOf, DENOMINATORS, FUZZ_AXES, FuzzAxis, GameContent, nothingPlayed} from './fuzzCoverage';
import {MODEL_TYPES} from './randomAnswer';

/*
 * THE AXES OF THE ENGINE FUZZ (`fuzzCoverage.ts`): what there is to play is read off the game's own code, and what was
 * played off the games. Both halves can be wrong in silence — a list that shrank, a name spelled another way — so each
 * has a floor, and a name played outside its list is named as loudly as one never played.
 */
describe('fuzzCoverage — what the fuzz played, against what there is', () => {
  let unsilence = () => {};
  before(() => {
    unsilence = silenceEvictionNotes();
  });
  after(async () => {
    await new Promise((resolve) => setImmediate(resolve));
    unsilence();
  });

  it('every axis has its list, read off the code — no name twice, and never fewer than there were', () => {
    // (Counted on 2026-11-30. A list grows with the game; one that shrinks is a card, a law or a board gone — or a
    // source that is read wrongly, which is what this floor is for.)
    const floors: Record<typeof FUZZ_AXES[number], number> = {
      projects: 535, corporations: 57, preludes: 80, botCorporations: 56, resolutions: 42, colonies: 14,
      milestones: 57, awards: 51, boards: 12,
    };
    for (const axis of FUZZ_AXES) {
      expect(new Set(DENOMINATORS[axis]).size, `${axis}: no name twice`).to.eq(DENOMINATORS[axis].length);
      expect(DENOMINATORS[axis].length, axis).to.be.at.least(floors[axis]);
    }
  });

  it('a name never played is MISSING, and a name played that is in no list is OUTSIDE — both are named', () => {
    const played = nothingPlayed();
    expect(coverageOf(played).colonies.missing).to.deep.eq([...DENOMINATORS.colonies]);
    played.colonies[DENOMINATORS.colonies[0]] = 2;
    played.colonies['No such colony'] = 1;
    const {of, covered, missing, outside} = coverageOf(played).colonies;
    expect([of, covered, missing.length, outside]).to.deep.eq([DENOMINATORS.colonies.length, 1, DENOMINATORS.colonies.length - 1, ['No such colony']]);
  });

  it('a whole game says what it played — and a run adds its games up, with their checks', () => {
    const report = newReport();
    let game: IGame | undefined;
    // (The first table of these seeds with a Parliament and MarsBot: laws, colonies, goals and the bot in one game.)
    const config = Array.from({length: 40}, (_, i) => fuzzConfig(920000 + i, {space: 2, viewEvery: 2}))
      .find((table) => table.options.turmoilReduxExpansion === true && table.options.automa !== undefined);
    if (config === undefined) {
      throw new Error('no table of these seeds has both — the config space changed');
    }
    const result = runFuzzGame(config, {reload: {every: 1}, afterAnswer: (table) => {
      game = table;
    }});
    expect(result.end).to.eq('ended');
    expect(game?.phase).to.eq(Phase.END);
    addToReport(report, result);
    addToReport(report, result);

    const {played} = report.coverage;
    for (const axis of ['projects', 'corporations', 'botCorporations', 'resolutions', 'boards'] as const) {
      expect(Object.keys(played[axis]).length, axis).to.be.greaterThan(0);
      expect(Object.values(played[axis]).every((count) => count % 2 === 0), `${axis}: the same game twice`).to.eq(true);
    }
    expect(Object.keys(played.botCorporations)).to.deep.eq([game?.automa?.corporation]);
    expect(played.boards).to.deep.eq({[config.options.boardName]: 2});
    for (const axis of FUZZ_AXES) {
      expect(coverageOf(played)[axis].outside, `${axis}: played, and in no list`).to.deep.eq([]);
      expect(report.coverage.missing[axis], axis).to.deep.eq(coverageOf(played)[axis].missing);
    }
    // A CARD IS PLAYED ON A TABLE — what a seat only holds is not.
    const held = game?.players.find((player) => !player.isMarsBot)?.cardsInHand.map((card) => card.name) ?? [];
    const onTable = game?.players.flatMap((player) => player.isMarsBot ? [] : [...player.tableau].map((card) => card.name)) ?? [];
    expect(held.filter((name) => played.projects[name] !== undefined && !onTable.includes(name as CardName))).to.deep.eq([]);

    expect(report.views, 'whole views built: one answer in two').to.be.within(report.steps / 2 - 2, report.steps / 2 + 2);
    expect(report.reload.judged, 'the saves judged are counted').to.eq(2 * (result.reload?.judged ?? 0)).and.greaterThan(0);
    expect(report.reload.saved).to.be.at.least(report.reload.judged + report.reload.moved);
  }).timeout(60_000);

  it('every name a night may miss is a real one, and says why — and there are no more of them', () => {
    const names = Object.entries(UNPLAYED.names);
    // (A ratchet: a new row is a new reason why something is not played, and has to be argued.)
    expect(names.length).to.be.at.most(4);
    for (const [entry, why] of names) {
      const [axis, name] = [entry.slice(0, entry.indexOf(':')), entry.slice(entry.indexOf(':') + 1)];
      expect(axis === 'question' ? MODEL_TYPES as ReadonlyArray<string> : DENOMINATORS[axis as FuzzAxis], entry).to.include(name);
      expect(why.length, `${entry}: a reason, not a word`).to.be.greaterThan(40);
    }
  });

  it('a law is played when it STANDS, however soon it is gone', () => {
    const content = new GameContent();
    const table = (instance: string | undefined) => ({parliament: {enacted: instance}}) as unknown as IGame;
    content.look(table(`${DENOMINATORS.resolutions[0]}#0`));
    content.look(table(undefined));
    content.look(table(`${DENOMINATORS.resolutions[1]}#1`));
    const over = {players: [], automa: undefined, colonies: [], claimedMilestones: [], fundedAwards: [], gameOptions: {boardName: 'tharsis'}} as unknown as IGame;
    expect(Object.keys(content.of(over).resolutions).sort()).to.deep.eq([DENOMINATORS.resolutions[0], DENOMINATORS.resolutions[1]].sort());
  });
});
