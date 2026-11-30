/*
 * A HOME ANSWERS A QUESTION BY ITS MODE, NEVER BY ITS KIND ALONE — the plate over a screen that cannot answer (FREEZE
 * ZERO; found while the task beat's loan was built, `reports/R6-task-loan.md` § 6).
 *
 * Two screens serve the kind `projectCard`: the hand (a card played from it) and the Standard Projects (a project
 * chosen there). #216's rule — a held beat whose question's own home stands on stage is acknowledged in place — read
 * the kind: a standard project asked while the player looked at their HAND was «served in place» by a hand that cannot
 * answer it. The beat was acknowledged with no plate, and the Standard Projects opened by themselves in place of what the
 * player was looking at. The law: a home is a home of the question by its kind AND its mode — the screen that
 * answers.
 *
 * The question is the server's own, raised off-turn by the engine's seam (`seatIsAskedOffTurn`). Everything else is the
 * player's keys. The control — the question asked over the screen that DOES answer it — is served in place. The other
 * way round (a card to play asked over the Standard Projects) is the same predicate and is not walked here: off-turn
 * the wheel does not open the Standard Projects. `screenAnswersTask` has its own spec.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

type Asked = 'play' | 'standardProject';

describe('A HOME ANSWERS BY ITS MODE — a question over a screen that cannot answer it keeps its plate', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  const server = bottleServer();
  const gate = (live: ConsoleBottle) => live.pageModules.consoleMandatoryGate.mandatoryGateState;
  const plate = (): boolean => (globalThis as unknown as {window: {document: {querySelector(q: string): unknown}}}).window.document
    .querySelector('.con-mandatory') !== null;
  const kinds = (live: ConsoleBottle): Array<string> => live.frames().map((frame) => frame.split(':')[0]);
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] held ${gate(live).held} acknowledged «${gate(live).acknowledgedKey}» plate ${plate()} bar «${live.bar().slice(0, 80)}»`;

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }

  /** The player looks at their hand (its wheel, its slot), and the server asks `asked` meanwhile. */
  async function askedOverTheHand(asked: Asked): Promise<ConsoleBottle> {
    const live = await bootBottle(await server.bootFixture('pluto-settlements-foreign'));
    bottle = live;
    await live.advance(4_000);
    await press(live, 'Period', 600);
    await press(live, 'Enter', 2_500);
    expect(kinds(live), `the player looks at their hand · ${told(live)}`).to.deep.equal(['hand']);
    expect(server.seatIsAskedOffTurn(live.seatId, asked), 'the server asks the seat').to.not.equal(undefined);
    expect(await live.until(() => live.view()?.waitingFor !== undefined, 15_000, 50), 'the page holds the question').to.equal(true);
    await live.advance(4_000);
    return live;
  }

  it('a standard project asked while the player looks at their HAND: the look stays, the plate stands after it, A leads to the answer', async () => {
    const live = await askedOverTheHand('standardProject');
    expect(kinds(live), `nothing takes the place of the player's own look · ${told(live)}`).to.deep.equal(['hand']);
    expect(gate(live).held, `and the question is still held for its plate · ${told(live)}`).to.equal(true);
    // …for as long as they look: the plate waits for the PLAYER — no cycle, no dead end, past every net's window.
    await live.advance(20_000);
    expect(kinds(live), `the look is the player's · ${told(live)}`).to.deep.equal(['hand']);
    expect(live.lines().filter((line) => /\[wait-graph\]|STRANDED PROMPT|\[liveness\] stall/.test(line)), 'no net speaks of it').to.deep.equal([]);

    await press(live, 'Escape', 2_500);
    expect(kinds(live), `B closes the look · ${told(live)}`).to.deep.equal([]);
    expect(plate(), `the plate announces the question · ${told(live)}`).to.equal(true);

    await press(live, 'Enter', 2_500);
    expect(kinds(live), `A opens the screen that answers it · ${told(live)}`).to.deep.equal(['standard-projects']);
    expect(gate(live).held, `and the question is open there · ${told(live)}`).to.equal(false);
    expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
  });

  it('control — a card to play asked over the hand, which answers it: served in place, no plate', async () => {
    const live = await askedOverTheHand('play');
    expect(kinds(live), told(live)).to.deep.equal(['hand']);
    expect({held: gate(live).held, plate: plate()}, told(live)).to.deep.equal({held: false, plate: false});
    expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
  });
});
