/*
 * A PAGE THAT HAS LEFT ENDS ITS WALK; A CURTAIN NOBODY ASKED TO NAVIGATE FOR DOES NOT (#257, the same thing as #115).
 *
 * THE FIELD: the Freeze gate 46640532288 (2026-12-01), seed `d20261201`, table `finale-diverted-bare`:
 * `liveness/stall/presses-no-effect/none/endgame:browse/deaf`. Press 29 was A on the final screen. It asked the browser
 * to leave (`navigateWithCurtain`: the curtain, then `location.assign`), and a browser does. The bottle has no
 * navigation, so the curtain stood and absorbed the other 31 presses, and the arbiter called the GAME's screen deaf.
 * (The autopilot met this first, #115. Its stop read the curtain itself, so it would also have hidden a stuck one.)
 *
 * The three sides of the law:
 *  · the page asked to leave from the FINAL SCREEN (the game is over on the server AND on the page): the walk ends there,
 *    and nothing is filed for it;
 *  · it asked to leave BEFORE that: the walk ends there too (nothing after it can be pressed), and that is a FINDING. The
 *    first version of #257 let such a walk pass: its other presses were never made, and the gate was green;
 *  · a curtain stands with no request: the walk goes on, and the arbiter files the deaf screen.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle, PageLeave} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {autopilotGame, gameLastWord} from './autopilot';
import {lastWord, leaveDefect, leaveFinding, monkeyRng, MonkeyStep, monkeyWalk, pageLeft, replayNames, replaySteps, replayToLeave} from './monkeyWalk';

const TABLE = 'finale-diverted-bare';
const SEED = `d20261201:${TABLE}`;
/** A table in the middle of its game: two players, the action phase. */
const MID = 'aerial-mappers';
const MID_SEED = `d20261201:${MID}`;
const FINAL: PageLeave = {server: 'end', page: 'end'};
const PLAYING: PageLeave = {server: 'action', page: 'action'};

describe('A PAGE THAT HAS LEFT ENDS ITS WALK — a stuck curtain does not (#257)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  let restoreConsole: (() => void) | undefined;

  afterEach(async () => {
    restoreConsole?.();
    restoreConsole = undefined;
    await disposeLiveBottle();
    restoreRandom?.();
    restoreRandom = undefined;
    bottleServer().reset();
  });

  /** A table as the Monkey's gate boots it: the walk's whole world is its seed. */
  async function boot(table = TABLE, seed = SEED): Promise<{live: ConsoleBottle, seats: ReadonlyArray<{id: string}>}> {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${seed}:world`)());
    const booted = await bottleServer().bootFixture(table);
    const live = await bootBottle(booted, {query: 'coverage=1'});
    await live.advance(3_000);
    return {live, seats: booted.seats};
  }
  /** THE CURTAIN WITH NO NAVIGATION BEHIND IT: raised by the page's own verb, and nobody asks to leave. */
  const raiseCurtain = (live: ConsoleBottle): void => live.pageModules.loadingScreenState.beginLoading('expedition');
  const classes = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((defect) => defect.cls);
  const deaf = (live: ConsoleBottle): Array<string> => classes(live).filter((cls) => cls.startsWith('liveness/stall/presses-no-effect/'));
  const absorbed = (log: ReadonlyArray<string>): number => log.filter((line) => line.endsWith(':absorbed:scene-curtain')).length;
  const pressed = (log: ReadonlyArray<string>): number => log.filter((line) => !line.startsWith('[')).length;

  describe('the request, not the curtain', () => {
    it('of a page\'s asks the FIRST is its leave', () => {
      const asked: Array<PageLeave> = [];
      expect(pageLeft({pageLeaves: () => asked}), 'nobody asked').to.equal(undefined);
      asked.push({server: 'research', page: 'research'}, FINAL);
      expect(pageLeft({pageLeaves: () => asked}), 'never the last').to.deep.equal({server: 'research', page: 'research'});
    });

    it('THE LAST WORD: what the page asks in its untouched spell is a leave too, and a page that has left has none', async () => {
      const asked: Array<PageLeave> = [];
      let spells = 0;
      const bottle = {pageLeaves: () => asked, advance: async () => {
        spells++;
        asked.push(PLAYING);
      }};
      expect([await lastWord({bottle, left: FINAL}, 1_000), spells], 'it has left: no spell').to.deep.equal([FINAL, 0]);
      expect([await lastWord({bottle, left: undefined}, 1_000), spells], 'it asked in the spell').to.deep.equal([PLAYING, 1]);
    });

    it('ONLY THE FINAL SCREEN is a way out: the game is over on the SERVER and on the PAGE', () => {
      expect([leaveDefect(undefined), leaveDefect(FINAL)], 'no leave, and the final one').to.deep.equal([undefined, undefined]);
      for (const [server, page] of [['action', 'action'], ['end', 'action'], ['action', 'end'], ['unknown', 'end'], ['end', 'unknown'], ['unknown', 'unknown']]) {
        expect(leaveDefect({server, page}), `server ${server}, page ${page}`).to.equal(`bottle/page-left/server:${server}/page:${page}`);
      }
      expect(leaveFinding(FINAL, 'here'), 'nothing is filed for the one way out').to.equal(undefined);
      const finding = leaveFinding(PLAYING, 'table x, after 6 press(es)');
      expect(finding?.cls).to.equal('bottle/page-left/server:action/page:action');
      expect(finding?.text).to.contain('server phase action, page phase action, table x, after 6 press(es)');
    });

    it('A SHORTER WALK must end at the SAME leave: gone, the final one or another phase is not it', () => {
      const target = leaveDefect(PLAYING) ?? '';
      expect(replayNames(target, PLAYING, []), 'the same leave').to.equal(true);
      expect(replayNames(target, undefined, ['another/class']), 'the leave was cut away').to.equal(false);
      expect(replayNames(target, FINAL, []), 'the final screen').to.equal(false);
      expect(replayNames(target, {server: 'research', page: 'research'}, []), 'another phase').to.equal(false);
      expect(replayNames('another/class', undefined, ['another/class']), 'a class the page filed, as before').to.equal(true);
    });
  });

  describe('the Monkey', () => {
    it('THE GATE\'S OWN WALK: A on the final screen asks to leave, and the walk ends there, with nothing filed', async () => {
      const {live, seats} = await boot();
      const walked = await monkeyWalk(live, seats.length, SEED, 60);
      expect(walked.bottle.navigationsAsked(), `the page asked once · ${walked.log.join(' ')}`).to.equal(1);
      expect({left: walked.left, last: walked.log[walked.log.length - 1], before: walked.log[walked.log.length - 2]})
        .to.deep.equal({left: FINAL, last: '[LEFT]', before: 'Enter:consumed'});
      expect(leaveDefect(walked.left), 'the one way out').to.equal(undefined);
      expect(absorbed(walked.log), 'no press was made under the curtain').to.equal(0);
      expect(classes(walked.bottle), walked.log.join(' ')).to.deep.equal([]);
    });

    it('its recorded steps, replayed with the presses that followed, end at the same place', async () => {
      const first = await boot();
      const walked = await monkeyWalk(first.live, first.seats.length, SEED, 60);
      await disposeLiveBottle();
      restoreRandom?.();
      const {live, seats} = await boot();
      const more = Array.from({length: 12}, () => ({do: 'press' as const, key: 'Enter' as const, pauseMs: 700}));
      const replayed = await replaySteps(live, seats.length, [...walked.steps, ...more]);
      expect(replayed.navigationsAsked(), 'it asked to leave again').to.equal(1);
      expect(replayed.pageLeaves(), 'from the final screen').to.deep.equal([FINAL]);
      expect(classes(replayed), 'and none of the twelve presses after it was made').to.deep.equal([]);
    });

    it('CONTROL — a stuck curtain, no request: the walk makes every press, and the deaf screen is filed', async () => {
      const {live, seats} = await boot();
      raiseCurtain(live);
      const walked = await monkeyWalk(live, seats.length, SEED, 40);
      expect(walked.bottle.navigationsAsked(), 'nobody asked to leave').to.equal(0);
      expect({left: walked.left, presses: pressed(walked.log)}).to.deep.equal({left: undefined, presses: 40});
      expect(absorbed(walked.log), walked.log.join(' ')).to.be.greaterThan(10);
      expect(deaf(walked.bottle), `filed · ${classes(walked.bottle).join(' · ')}`).to.have.length.greaterThan(0);
    });
  });

  describe('a page that leaves BEFORE its game is over', () => {
    /**
     * THE TWO ROADS, each the product's own:
     *  · THE CURTAIN: `navigateWithCurtain`, the verb of the final screen's ways out and of the menus. No such press
     *    exists in the middle of a game, so a test says the verb (the gate would find a press that does);
     *  · A PLAIN RELOAD: the server was restarted, and THE PLAYER'S ANSWER OUTRUNS THE PAGE'S OWN LOOK. A look tells the
     *    page of another run, and it goes on from there by itself (`replayServerRestarted`); until one is answered, the
     *    server refuses the next answer (`INVALID_RUN_ID`), and after the player's A on the alert the transport reloads
     *    the page (`gameTransport.ts`). Here the page holds another run's id and its looks go unanswered from the walk's
     *    first press on (the answer is its fourth). The refusal, the alert and the reload are the product's.
     */
    type Road = {name: string, happens: (live: ConsoleBottle) => void, from: number, said: RegExp};
    const ROADS: ReadonlyArray<Road> = [
      {name: 'through the curtain', from: 5, said: /the page asked to navigate/,
        happens: (live) => live.pageModules.loadingScreenState.navigateWithCurtain('/')},
      {name: 'by a plain reload (the server was restarted)', from: 1, said: /reload — INVALID_RUN_ID/,
        happens: (live) => {
          live.wire.hold((_, url) => /waitingfor/i.test(url));
          const view = live.view() as {runId: string} | undefined;
          if (view !== undefined) {
            view.runId = 'another-run';
          }
        }},
    ];
    /** `live`, with `happens` right before the press `from`. */
    function fromPress(live: ConsoleBottle, road: Pick<Road, 'happens' | 'from'>): ConsoleBottle {
      let presses = 0;
      return {...live, press: async (key) => {
        presses++;
        if (presses === road.from) {
          road.happens(live);
        }
        return live.press(key);
      }};
    }
    /**
     * THE GAME ENDS ON THE SERVER IN THE VERY CALL THAT ASKED: right after the bottle was told and before the page's own
     * code goes on. Whatever reads the phase later (a timer, a microtask, the walk's next look) reads `end`.
     */
    function theGameEndsInTheSameCall(live: ConsoleBottle): void {
      const told = console.error;
      restoreConsole = () => {
        console.error = told;
      };
      console.error = (...args: Array<unknown>) => {
        const before = live.navigationsAsked();
        told(...args);
        if (live.navigationsAsked() > before) {
          bottleServer().gameIsOver(live.seatId);
        }
      };
    }

    for (const road of ROADS) {
      it(`${road.name}: the walk ends there, and it is a finding that names the phase`, async () => {
        const {live, seats} = await boot(MID, MID_SEED);
        expect(bottleServer().seatTruth(live.seatId).phase, 'the table is in the middle of its game').to.equal('action');
        const walked = await monkeyWalk(fromPress(live, road), seats.length, MID_SEED, 60);
        const word = walked.log.join(' ');
        expect({left: walked.left, last: walked.log[walked.log.length - 1], asked: live.navigationsAsked()}, word)
          .to.deep.equal({left: PLAYING, last: '[LEFT]', asked: 1});
        expect(live.lines().some((line) => road.said.test(line)), `by its own road · ${word}`).to.equal(true);
        expect(pressed(walked.log), `it stops long before 60 presses · ${word}`).to.be.within(4, 50);
        expect(leaveDefect(walked.left)).to.equal('bottle/page-left/server:action/page:action');
      });

      it(`${road.name}, and the game ENDS in that very call: it is still a leave from the middle`, async () => {
        const {live, seats} = await boot(MID, MID_SEED);
        theGameEndsInTheSameCall(live);
        const walked = await monkeyWalk(fromPress(live, road), seats.length, MID_SEED, 60);
        expect(bottleServer().seatTruth(live.seatId).phase, 'the game is over by now').to.equal('end');
        expect(walked.left, `the phase as it asked, never a later one · ${walked.log.join(' ')}`).to.deep.equal(PLAYING);
        expect(leaveDefect(walked.left)).to.equal('bottle/page-left/server:action/page:action');
      });
    }

    it('THE SERVER IS OVER AND THE PAGE STILL PLAYS: not the final screen, so a finding', async () => {
      const {live, seats} = await boot(MID, MID_SEED);
      const walked = await monkeyWalk(fromPress(live, {from: 5, happens: () => {
        bottleServer().gameIsOver(live.seatId);
        window.location.reload();
      }}), seats.length, MID_SEED, 60);
      expect(walked.left).to.deep.equal({server: 'end', page: 'action'});
      expect(leaveDefect(walked.left)).to.equal('bottle/page-left/server:end/page:action');
    });

    it('THE SERVER\'S PHASE CAN\'T BE READ: `unknown` is never the final screen', async () => {
      const {live} = await boot(MID, MID_SEED);
      bottleServer().reset(); // (the table is gone: nobody can say what its game is)
      window.location.reload();
      expect(pageLeft(live)).to.deep.equal({server: 'unknown', page: 'action'});
      expect(leaveDefect(pageLeft(live))).to.equal('bottle/page-left/server:unknown/page:action');
    });

    it('A REQUEST IN THE OLD PAGE\'S LAST TICK, before its reload: it counts, in the walk and in its replay', async () => {
      const first = await boot(MID, MID_SEED);
      const asksAsItGoes = (live: ConsoleBottle): ConsoleBottle => ({...live, reload: async () => {
        window.location.reload();
        return live.reload();
      }});
      const walked = await monkeyWalk(asksAsItGoes(first.live), first.seats.length, MID_SEED, 60, {reloadEvery: 1});
      expect({left: walked.left, log: walked.log}, 'the first thing the walk does is reload').to.deep.equal({left: PLAYING, log: ['[RELOAD]', '[LEFT]']});

      await disposeLiveBottle();
      restoreRandom?.();
      const second = await boot(MID, MID_SEED);
      const steps: ReadonlyArray<MonkeyStep> = [{do: 'reload'}, {do: 'press', key: 'Enter', pauseMs: 500}];
      expect((await replayToLeave(asksAsItGoes(second.live), second.seats.length, steps)).left, 'and the replay ends at the same leave').to.deep.equal(PLAYING);
    });

    it('asked BEFORE THE WALK\'S FIRST PRESS, as the page boots: the walk makes no press, and neither does its replay', async () => {
      const first = await boot(MID, MID_SEED);
      window.location.reload();
      const walked = await monkeyWalk(first.live, first.seats.length, MID_SEED, 60);
      expect({left: walked.left, log: walked.log}).to.deep.equal({left: PLAYING, log: ['[LEFT]']});
      const replayed = await replayToLeave(first.live, first.seats.length, [{do: 'press', key: 'Enter', pauseMs: 500}]);
      expect({left: replayed.left, asked: first.live.navigationsAsked()}).to.deep.equal({left: PLAYING, asked: 1});
    });

    // (The page's own timer: the reload comes 5 s into the untouched spell, after the walk has ended.)
    it('asked in its LAST WORD, after every press was made: it is a leave all the same', async () => {
      const {live, seats} = await boot(MID, MID_SEED);
      const walked = await monkeyWalk(live, seats.length, MID_SEED, 3);
      expect({left: walked.left, presses: pressed(walked.log)}, 'the walk saw nothing').to.deep.equal({left: undefined, presses: 3});
      window.setTimeout(() => window.location.reload(), 5_000);
      const left = await lastWord(walked, 30_000);
      expect([left, leaveDefect(left)]).to.deep.equal([PLAYING, 'bottle/page-left/server:action/page:action']);
    });

    it('THE SHRINKER: the recorded steps make the same leave again, and a walk cut short of it does not', async () => {
      const [, reload] = ROADS;
      const first = await boot(MID, MID_SEED);
      const walked = await monkeyWalk(fromPress(first.live, reload), first.seats.length, MID_SEED, 60);
      const target = leaveDefect(walked.left) ?? '';
      expect(target, walked.log.join(' ')).to.equal('bottle/page-left/server:action/page:action');
      const replays = async (steps: ReadonlyArray<MonkeyStep>): Promise<boolean> => {
        await disposeLiveBottle();
        restoreRandom?.();
        const {live, seats} = await boot(MID, MID_SEED);
        const ended = await replayToLeave(fromPress(live, reload), seats.length, steps);
        return replayNames(target, ended.left, classes(ended.bottle));
      };
      expect(await replays(walked.steps), 'the recorded walk leaves again').to.equal(true);
      expect(await replays(walked.steps.slice(0, 1)), 'one step is not enough to leave, so it is no shorter proof').to.equal(false);
    });
  });

  describe('the autopilot, before its game is over', () => {
    /** The pilot's bottle, whose page asks to leave right before the press `at`. */
    function asksAt(live: ConsoleBottle, at: number, asks: () => void): ConsoleBottle {
      let presses = 0;
      return {...live, press: async (key) => {
        presses++;
        if (presses === at) {
          asks();
        }
        return live.press(key);
      }};
    }
    const reloads = (): void => window.location.reload();

    it('in the middle of the game: the game ends there, `left`, and it is a finding that names the phase', async () => {
      const {live, seats} = await boot(MID, MID_SEED);
      const played = await autopilotGame(asksAt(live, 5, reloads), seats, MID_SEED, {maxPresses: 60});
      expect({end: played.end, left: played.log.includes('[LEFT]'), leave: played.leave}, played.log.join(' ')).to.deep.equal({end: 'left', left: true, leave: PLAYING});
      expect(played.presses, 'it stops long before 60 presses').to.be.within(5, 50);
      expect(played.findings.map((finding) => finding.cls)).to.deep.equal(['bottle/page-left/server:action/page:action']);
    });

    it('on the LAST press it may make: the cap is not the end of that game', async () => {
      const {live, seats} = await boot(MID, MID_SEED);
      const played = await autopilotGame(asksAt(live, 5, reloads), seats, MID_SEED, {maxPresses: 5});
      expect({end: played.end, presses: played.presses}, played.log.join(' ')).to.deep.equal({end: 'left', presses: 5});
      expect(played.findings.map((finding) => finding.cls)).to.deep.equal(['bottle/page-left/server:action/page:action']);
    });

    it('in its LAST WORD, after its last press: the game is `left`, not `capped`', async () => {
      const {live, seats} = await boot(MID, MID_SEED);
      const played = await autopilotGame(live, seats, MID_SEED, {maxPresses: 3});
      expect({end: played.end, leave: played.leave}, 'the game saw nothing').to.deep.equal({end: 'capped', leave: undefined});
      window.setTimeout(() => window.location.reload(), 5_000);
      await gameLastWord(live, played, 30_000);
      expect({end: played.end, leave: played.leave}).to.deep.equal({end: 'left', leave: PLAYING});
      expect(played.findings.map((finding) => finding.cls)).to.deep.equal(['bottle/page-left/server:action/page:action']);
      await gameLastWord({...live, advance: async () => {
        throw new Error('a page that left before its game was over has no last word');
      }}, played, 30_000);
      expect(played.findings, 'and nothing is filed twice').to.have.length(1);
    });

    // (The finale's presses start once the SERVER is over. A page that still plays then has no final screen to leave by.)
    it('THE SERVER IS OVER AND THE PAGE STILL PLAYS, on the finale\'s last press: a finding, never `finished`', async () => {
      const {live, seats} = await boot(MID, MID_SEED);
      bottleServer().gameIsOver(live.seatId);
      const played = await autopilotGame(asksAt(live, 1, reloads), seats, MID_SEED, {finalePresses: 1});
      expect({end: played.end, presses: played.presses, leave: played.leave}, played.log.join(' '))
        .to.deep.equal({end: 'left', presses: 1, leave: {server: 'end', page: 'action'}});
      expect(played.findings.map((finding) => finding.cls)).to.deep.equal(['bottle/page-left/server:end/page:action']);
    });
  });

  describe('the finale of the autopilot', () => {
    /** The pilot's bottle, and what happens to its page at the first press of the finale. */
    function atTheFinale(live: ConsoleBottle, happens: () => void): {under: ConsoleBottle, happened: () => boolean} {
      let done = false;
      return {happened: () => done, under: {...live, press: async (key) => {
        if (!done && bottleServer().seatTruth(live.seatId).phase === 'end') {
          done = true;
          happens();
        }
        return live.press(key);
      }}};
    }

    // (In 250 presses of six streams the pilot never took the final screen's way out itself, so the page asks by the
    // product's own verb for it, `navigateWithCurtain`: the curtain, then the browser's navigation.)
    it('the page asks to leave: its presses end there, with nothing filed', async () => {
      const {live, seats} = await boot();
      const {under, happened} = atTheFinale(live, () => live.pageModules.loadingScreenState.navigateWithCurtain('/'));
      const played = await autopilotGame(under, seats, SEED, {finalePresses: 60});
      expect({happened: happened(), phase: played.phase, end: played.end, leave: played.leave})
        .to.deep.equal({happened: true, phase: 'end', end: 'finished', leave: FINAL});
      expect(played.findings, 'the final screen is the way out').to.deep.equal([]);
      expect(live.navigationsAsked(), `the page asked to leave - ${played.log.slice(-12).join(' ')}`).to.equal(1);
      expect(absorbed(played.log), `the presses end once it has asked - ${played.log.slice(-12).join(' ')}`).to.be.at.most(1);
      expect(deaf(live), classes(live).join(', ')).to.deep.equal([]);
    });

    it('CONTROL: a stuck curtain in the finale, no request. Its presses go on, and the deaf screen is filed', async () => {
      const {live, seats} = await boot();
      const {under, happened} = atTheFinale(live, () => raiseCurtain(live));
      const played = await autopilotGame(under, seats, SEED, {finalePresses: 30});
      expect({happened: happened(), phase: played.phase}, 'the curtain was raised in the finale').to.deep.equal({happened: true, phase: 'end'});
      expect(live.navigationsAsked(), 'nobody asked to leave').to.equal(0);
      expect(absorbed(played.log), `the presses went on under it - ${played.log.slice(-12).join(' ')}`).to.be.greaterThan(10);
      expect(deaf(live), `filed: ${classes(live).join(', ')}`).to.have.length.greaterThan(0);
    });
  });
});
