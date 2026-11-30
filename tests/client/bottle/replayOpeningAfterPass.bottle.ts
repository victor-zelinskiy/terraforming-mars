/*
 * A SEAT THAT PASSED OVER ITS FIRST ACTION HAS LEFT THE OPENING — FOR THE WHOLE GENERATION (FREEZE ZERO;
 * `mandatory-gate/loan-returned/parliament`, the whole suite on CI, `console-parliament-water` — green over it).
 *
 * The opening is «generation 1, not passed» (CI's autopilot, game 333: a first action passed over stays on its ledger).
 * The server clears the passes when the action phase ends (`Game.gotoProductionPhase`), so from there to the end of
 * generation 1 the same seat read as still in its opening: the start stood up again over the first sitting — «Play
 * now» on a first action nobody asks, the sitting's question behind it, and only B led out.
 *
 * THE TABLE is that spec's own: red (Aridor, its first action owed) has passed, blue holds its action menu. The page is
 * red's; blue's moves are its plainest through the server's own door, and red's are what its screen offers.
 *
 * …AND THE PAGE'S OWN PASS IS NO NEWS (the second test; five whole E2E runs, `console-first-action-pass`). A solo pass
 * ends the generation in the very answer that brings it, so no view ever lists the seat as passed. The parked opening
 * folding then was told as «finished where this page could not see it», and its frame's end beside it. What outlives
 * the list is the first action's LEDGER: a pass leaves it, an action taken elsewhere drains it (that one is still said:
 * `classReplays`, «the first action, answered elsewhere»).
 *
 * NOT WALKED HERE: what CI's trail goes on to say. There the sitting had opened OVER that start, and once generation 2
 * made the start's anchor dead, the cut at the first dead frame took the sitting from under its seat (its loan
 * returned, its plate the way back). That road begins with the start standing, which is what is judged.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, loanReturnsFiled} from './consoleBottle';
import {bottleServer} from './bottleNode';

type PageWindow = {document: {querySelector(q: string): unknown}};
const sees = (selector: string): boolean => (globalThis as unknown as {window: PageWindow}).window.document.querySelector(selector) !== null;
/** What the page said of the opening's end: the stage folded by the server's word, the start's frame dropped. */
const endingsSaid = (live: ConsoleBottle): Array<string> =>
  live.lines().filter((line) => line.includes('[start-stage]') || /\[workspace-anchor\] (dropped|took) .*start/.test(line));

describe('A SEAT THAT PASSED OVER ITS FIRST ACTION — the opening never comes back in generation 1', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  const server = bottleServer();
  const told = (live: ConsoleBottle): string => {
    const truth = server.seatTruth(live.seatId);
    return `frames [${live.frames().join(' > ')}] bar «${live.bar().slice(0, 70)}» server ${truth.phase} gen ${truth.generation} asks ${truth.waitingFor}`;
  };

  it('through the sitting into generation 2: no start frame in any home, and A alone opens the sitting', async () => {
    const table = await server.bootFixture('parliament-water-assembly');
    const live = await bootBottle(table, {seat: 1});
    bottle = live;
    const blue = table.seats[0].id;
    await live.advance(4_000);

    // The set-up is the case: generation 1's action phase, the seat passed, its first action still owed.
    const view = live.view();
    expect({phase: view?.game.phase, generation: view?.game.generation, passed: view?.game.passedPlayers?.includes(view.thisPlayer.color), owed: view?.pendingInitialActions?.length},
      told(live)).to.deep.equal({phase: 'action', generation: 1, passed: true, owed: 1});

    const startStood = new Set<string>();
    const look = (): void => {
      if (live.pageModules.consoleWorkspaceStack.workspaceFrameAnywhere('start')) {
        startStood.add(`${server.seatTruth(live.seatId).phase}, generation ${live.view()?.game.generation}`);
      }
    };
    const run = async (ms: number): Promise<void> => {
      for (let spent = 0; spent < ms; spent += 200) {
        await live.advance(200);
        look();
      }
    };
    const sits = (): boolean => live.frames().some((frame) => frame.startsWith('parliament:'));
    look();
    expect([...startStood], `the opening is behind the seat before the sitting · ${told(live)}`).to.deep.equal([]);

    // Blue ends the generation. Red goes to its sitting by A, as soon as its screen offers it; by B only where five
    // seconds offered nothing else.
    expect((await live.otherSeatMoves(0))?.startsWith('pass'), 'blue passes').to.equal(true);
    let steppedOut = 0;
    for (let i = 0, quiet = 0; i < 300 && !sits(); i++) {
      await run(200);
      const offered = live.offered().map((verb) => verb.key);
      quiet = offered.includes('Enter') ? 0 : quiet + 1;
      if (!sits() && offered.includes('Enter')) {
        await live.press('Enter');
      } else if (!sits() && offered.includes('Escape') && quiet >= 25) {
        await live.press('Escape');
        steppedOut++;
        quiet = 0;
      }
    }
    const sat = sits();
    expect(server.seatTruth(live.seatId), `generation 1's sitting still stands · ${told(live)}`).to.include({phase: 'parliament', generation: 1});

    // Blue answers what it is asked until generation 2 begins; red keeps its sitting and presses nothing.
    for (let i = 0; i < 60 && server.seatTruth(live.seatId).generation === 1; i++) {
      if (server.seatTruth(blue).waitingFor !== undefined) {
        await live.otherSeatMoves(0);
      }
      await run(1_000);
    }
    expect(server.seatTruth(live.seatId).generation, `generation 2 · ${told(live)}`).to.equal(2);
    await run(20_000);

    expect({startStood: [...startStood], sat, steppedOut, loansReturned: loanReturnsFiled(live).length, said: endingsSaid(live)}, told(live))
      .to.deep.equal({startStood: [], sat: true, steppedOut: 0, loansReturned: 0, said: []});
    expect(live.liveness().standing, `the screen stands on a door · ${told(live)}`).to.deep.equal([]);
  });

  it('the page\'s own pass ends generation 1 with the opening minimized: the opening ends without a word', async () => {
    const table = await server.bootFixture('first-action-owed-opening');
    const live = await bootBottle(table);
    bottle = live;
    const stack = live.pageModules.consoleWorkspaceStack;
    const stage = (): string => live.pageModules.consoleStartState.consoleStartState.firstAct.stage;
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      expect(await live.press(key), `${key} · ${told(live)}`).to.equal('consumed');
      await live.advance(ms);
    };
    await live.advance(4_000);
    expect(live.frames(), 'the start stands on the first action').to.deep.equal(['start:browse']);
    expect(stage(), 'its stage runs').to.not.equal('idle');

    // B minimizes the opening; LT, ↓ and A pass over the first action — a solo pass, so the generation ends with it.
    await press('Escape', 2_000);
    expect(stack.workspaceFrameParked('start'), `the opening is minimized · ${told(live)}`).to.equal(true);
    expect(stage(), 'its stage still stands').to.not.equal('idle');
    await press('Comma', 900);
    expect(sees('.con-quick [data-quick-id="pass"]'), 'the basic actions offer the pass').to.equal(true);
    await press('ArrowDown', 900);
    expect(sees('.con-confirm'), 'the pass asks to be confirmed').to.equal(true);
    await live.press('Enter');
    expect(await live.until(() => server.seatTruth(live.seatId).generation === 2, 30_000, 200), `the pass ended the generation · ${told(live)}`).to.equal(true);
    await live.advance(20_000);

    const view = live.view();
    expect({generation: view?.game.generation, listed: view?.game.passedPlayers?.length, owed: view?.pendingInitialActions?.length}, 'the list is cleared, the ledger stands')
      .to.deep.equal({generation: 2, listed: 0, owed: 1});
    expect({stage: stage(), known: stack.workspaceFrameKnown('start')}, 'the opening is over').to.deep.equal({stage: 'idle', known: false});
    expect(endingsSaid(live), 'and its end is no news').to.deep.equal([]);
    expect(live.liveness().standing, `the screen stands on a door · ${told(live)}`).to.deep.equal([]);
  });
});
