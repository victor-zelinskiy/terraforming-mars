/*
 * THE NEWS OF THE SERVER BREAK (FREEZE ZERO, stage 4) — a question answered on another device, and the page's look for it broken on the wire.
 *
 * Every fault of the wire had been tried on what the player SENDS; nobody had broken what the page ASKS. The first try (2026-12-26): one look
 * of the poll that ended on an error put a system error over the game and stopped the chain until somebody pressed A — three minutes later the
 * page still stood on the old table, with the network long back (`transport/newsOutage.ts` has the rule).
 *
 * Both requests the news come by (the poll's look, the view's fetch), each broken once in every way: the page stands where the server does
 * again, by itself, with no alert. Then the server is gone for half a minute: the player is told, and the word goes when it is back.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {WireFault} from './bottleNet';

const FAULTS: ReadonlyArray<WireFault> = ['network', 'error500', 'malformed', 'silent'];
/** A look that hangs is given up after fifteen seconds; everything else is a breath. */
const CAUGHT_UP_MS: Partial<Record<WireFault, number>> = {silent: 17_000};

describe('replay · the news of the server break on the wire', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });

  const alert = (): string => document.querySelector('.con-alert')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const standsWithTheServer = (live: ConsoleBottle, seat: string): boolean => {
    const truth = bottleServer().seatTruth(seat);
    return live.view()?.game.gameAge === truth.gameAge && live.view()?.waitingFor?.promptId === truth.promptId;
  };
  async function stand(): Promise<{live: ConsoleBottle, seat: string}> {
    const table = bottleServer().bootQuestion(5_000_000, 20);
    const at = table.seats.findIndex((one) => bottleServer().seatTruth(one.id).waitingFor !== undefined);
    const live = await bootBottle(table, {seat: at, query: 'coverage=1', layout: 'synthetic'});
    await live.advance(5_000);
    expect(standsWithTheServer(live, table.seats[at].id), 'the premise: the page stands where the server does').to.equal(true);
    return {live, seat: table.seats[at].id};
  }

  for (const spot of ['waitingfor', 'player']) {
    for (const fault of FAULTS) {
      it(`${spot} · ${fault}: once — the page catches up by itself, and says nothing to the player`, async () => {
        const {live, seat} = await stand();
        live.wire.faultNext((method, url) => method === 'GET' && url.startsWith(`/api/${spot}`), fault);
        expect(await bottleServer().seatAnswersRandomly(seat, 0.37), 'the question is answered elsewhere').to.not.equal(undefined);
        expect(await live.until(() => live.wire.faulted.length === 1 && standsWithTheServer(live, seat), CAUGHT_UP_MS[fault] ?? 3_000, 100),
          `the page stands where the server does · alert «${alert()}» · wire ${live.wire.log.slice(-6).map((row) => `${row.url.split('?')[0]}:${row.status}`).join(' ')}`).to.equal(true);
        expect(alert(), 'a hiccup is nobody\'s alert').to.equal('');
      });
    }
  }

  it('the server GONE for half a minute: the player is told once, the page asks on, and the word goes by itself when it is back', async () => {
    const {live, seat} = await stand();
    let down = true;
    const cut = (): void => {
      if (down && !live.wire.faultArmed()) {
        live.wire.faultNext((method, url) => method === 'GET' && /^\/api\/(?:waitingfor|player)/.test(url), 'network');
      }
    };
    cut();
    await bottleServer().seatAnswersRandomly(seat, 0.37);
    let toldAfter = 0;
    for (let ms = 0; ms < 30_000; ms += 100) {
      await live.advance(100);
      cut();
      toldAfter ||= alert() === '' ? 0 : ms;
    }
    expect(toldAfter, 'not at the first look, and not much later than the outage is one').to.be.within(5_000, 14_000);
    expect(document.querySelectorAll('.con-alert'), 'one word').to.have.length(1);
    down = false;
    expect(await live.until(() => standsWithTheServer(live, seat), 12_000, 100), 'nobody pressed anything, and the page is where the server is').to.equal(true);
    await live.advance(1_000);
    expect(alert(), 'what it said is over').to.equal('');
    expect(live.liveness().standing, 'and nothing stands in the player\'s way').to.deep.equal([]);
  });
});
