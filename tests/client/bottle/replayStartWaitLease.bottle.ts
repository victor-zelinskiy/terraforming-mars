/*
 * THE OPENING WAITS FOR ANOTHER SEAT — its claim of the foreground is its own answer (FREEZE ZERO;
 * `console-foreground-watchdog/expired/lease:mandatory-choice×n` under a green `console-start-held-placement`, on the
 * Steam Machine: 6 of 10 runs on clean main, 8 of 10 on the next build; never in six whole runs on CI).
 *
 * While another seat plays its preludes the server asks this one nothing, and the start stands on screen with nothing
 * to serve: its own answer is `none`. The shell held the foreground lease all the same, because the start STANDS, while
 * the watchdog asks whether it SERVES. The feed shows one card at a time, so a second event simply waits its turn. For
 * the watchdog that was a claim, nothing rendered and something waiting: three looks later it took every foreground
 * claim there was, the animation holds too, acknowledged the cards that hold the flow, and filed a defect.
 *
 * THE LAW: the start claims the foreground by the answer its witness reads (`startPresents`). With a live question the
 * claim stays whatever the start serves: a start that serves nothing over a question is a strand, and is to be seen.
 *
 * THE TABLE is the spec's own (the owner's game). The rival's moves are the seeded answerer's through the server's own
 * door, until one event is shown and another waits; then the rival thinks, for longer than the watchdog's three looks.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

type El = {getAttribute(n: string): string | null, textContent: string | null};
type PageWindow = {document: {querySelector(q: string): El | null}};
const find = (selector: string): El | null => (globalThis as unknown as {window: PageWindow}).window.document.querySelector(selector);
const text = (selector: string): string => (find(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('THE OPENING WAITS FOR ANOTHER SEAT — a start that serves nothing claims nothing', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });

  const server = bottleServer();
  const serves = (): string => find('.con-start')?.getAttribute('data-start-serves') ?? 'absent';
  /** The shell's claim of the foreground, as the watchdog reads it. */
  const claimed = (live: ConsoleBottle): boolean =>
    live.pageModules.presentationFlow.foregroundHoldLabels().some((label) => label.startsWith('lease:mandatory-choice'));

  it('a second event waits its turn while the rival thinks: no net calls it a stall, and it is shown', async () => {
    const table = await server.bootFixture('field-start-sbp-triton');
    const live = await bootBottle(table, {seat: 0});
    bottle = live;
    const [me, rival] = [table.seats[0].id, table.seats[1].id];
    const waiting = (): string => text('.con-notifq__count');
    const shown = (): string => text('.notifications-layer__stack');
    const told = (): string => `serves «${serves()}» asked «${server.seatTruth(me).waitingFor ?? '-'}» shown «${shown().slice(0, 60)}» waiting «${waiting()}»`;

    // The rival moves until one event is on screen and another waits behind it, and then it thinks.
    for (let i = 0; i < 40 && waiting() === ''; i++) {
      if (i % 5 === 2 && server.seatTruth(rival).waitingFor !== undefined) {
        await server.seatAnswersRandomly(rival, 7 + i, 0);
      }
      await live.advance(200);
    }
    const first = shown();
    expect({asked: server.seatTruth(me).waitingFor, serves: serves(), waiting: waiting(), first: first !== ''},
      `the case: this seat is asked nothing, the start serves nothing, one event is shown and one waits · ${told()}`)
      .to.deep.equal({asked: undefined, serves: 'none', waiting: '+1', first: true});
    const claims = new Set<boolean>();

    // Past the watchdog's three looks, and until the second event's own turn.
    const steps: Array<string> = [];
    expect(await live.until(() => {
      steps.push(`${serves()}/${server.seatTruth(me).waitingFor ?? '-'}`);
      claims.add(claimed(live));
      return waiting() === '' && shown() !== '' && shown() !== first;
    }, 20_000, 200), `the second event is shown in its turn · ${told()}`).to.equal(true);
    expect([...new Set(steps)], 'nothing else changed meanwhile').to.deep.equal(['none/-']);
    expect(steps.length * 200, 'it waited past the three looks').to.be.greaterThan(3_000);

    expect(live.lines().filter((line) => line.includes('[console-foreground-watchdog]')), `no net calls the wait a stall · ${told()}`).to.deep.equal([]);
    expect([...claims], 'and the start, serving nothing, claimed nothing').to.deep.equal([false]);
    expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
  });

  it('the question comes: the claim is back with it, and stays over a start that serves nothing', async () => {
    const table = await server.bootFixture('field-start-sbp-triton');
    const live = await bootBottle(table, {seat: 0});
    bottle = live;
    const [me, rival] = [table.seats[0].id, table.seats[1].id];
    await live.advance(1_000);

    // The rival answers until the server asks this seat; then the page is looked at frame by frame.
    for (let i = 0; i < 40 && server.seatTruth(me).waitingFor === undefined; i++) {
      expect({asked: live.view()?.waitingFor, serves: serves(), claimed: claimed(live)}, `look ${i}: the seat waits`)
        .to.deep.equal({asked: undefined, serves: 'none', claimed: false});
      await server.seatAnswersRandomly(rival, 7 + i, 0);
      if (server.seatTruth(me).waitingFor === undefined) {
        await live.advance(400);
      }
    }
    expect(server.seatTruth(me).waitingFor, 'the server asks this seat').to.equal('card');
    expect(await live.until(() => live.view()?.waitingFor !== undefined, 20_000, 16), 'the page holds the question').to.equal(true);
    expect(claimed(live), `the claim is back at the first look with the question (the start serves «${serves()}»)`).to.equal(true);

    // A STRAND: the question is live and the start says it serves nothing (its answer is written by hand, by state).
    expect(await live.until(() => serves() === 'queue', 10_000, 100), 'the start serves the question').to.equal(true);
    live.pageModules.consoleStartState.consoleStartState.serves = 'none';
    await live.advance(50);
    expect({answer: live.pageModules.consoleStartState.consoleStartState.serves, asked: live.view()?.waitingFor !== undefined, claimed: claimed(live)},
      'a start that serves nothing over a question still claims, so its witness can see it').to.deep.equal({answer: 'none', asked: true, claimed: true});
  });
});
