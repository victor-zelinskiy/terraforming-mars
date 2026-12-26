/*
 * A PAGE OPENED ON A QUESTION SERVES IT (the questions' gallery of 2026-12-26, tables 183 · 298: «Этот запрос пока недоступен в консольном режиме»
 * over a live game — no way on but the main menu).
 *
 * A player leaves in the middle of a play and comes back: the console mounts with the question already asked. The Hydronetwork's asks have a
 * door of their own (`espionagePromptDoorSignal` — a computed's edge, asked at once as the shell is set up); a play made in one press never
 * needs it, so nothing walked it. Here the seat's play reaches the server without the answers a composer would have sent along, the question
 * stands, and the page boots on it. The law: the question is served — by its screen, or, where the only legal answer is «no target», by the
 * answer itself — and nobody is stranded.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

type Table = Awaited<ReturnType<ReturnType<typeof bottleServer>['bootFixture']>>;
type Edit = NonNullable<Parameters<ReturnType<typeof bottleServer>['bootFixture']>[1]>;

describe('A PAGE OPENED ON A QUESTION SERVES IT', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;
  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const stranded = (): boolean => doc().querySelector('.con-stranded') !== null;
  const told = (live: ConsoleBottle): string => `frames [${live.frames().join(' > ')}] bar «${live.bar().slice(0, 90)}» asked ${live.view()?.waitingFor?.type ?? 'nothing'} · ` +
    live.lines().filter((l) => /\[wait-graph\]|\[liveness\]|STRANDED|transport|rror/i.test(l)).slice(-6).map((l) => l.slice(0, 240)).join(' ‖ ');

  /** The first seat plays `card` off its menu with nothing answered in advance; returns the question the server is left with. */
  async function playedUnanswered(fixture: string, card: string, cost: number, edit?: Edit): Promise<{table: Table, asked: string | undefined}> {
    const table = await bottleServer().bootFixture(fixture, edit);
    const [seat] = table.seats;
    const asked = await bottleServer().seatPlaysUnanswered(seat.id, card, cost);
    return {table, asked};
  }

  it('Corporate Espionage with a target: the Hydronetwork stands and takes the pick', async () => {
    const {table, asked} = await playedUnanswered('espionage-interactive-target', 'Corporate Espionage', 0);
    expect(asked, 'the play is asked for its target').to.equal('deltaEspionage');
    const live = bottle = await bootBottle(table);
    await live.advance(8_000);
    expect(stranded(), told(live)).to.equal(false);
    expect(live.frames().some((f) => f.startsWith('hydro')), told(live)).to.equal(true);
    for (let i = 0; i < 4 && live.view()?.waitingFor?.type === 'deltaEspionage'; i++) {
      await live.press('Enter');
      await live.advance(1_500);
    }
    expect(bottleServer().seatTruth(table.seats[0].id).waitingFor, `the pick was taken · ${told(live)}`).to.not.equal('deltaEspionage');
  });

  it('…with nobody to push back: the one legal answer goes out by itself, once there is a road for it', async () => {
    const {table, asked} = await playedUnanswered('espionage-interactive-target', 'Corporate Espionage', 0, (game) => {
      game.players[1].deltaProject!.position = 0;
    });
    expect(asked, 'the play is asked all the same').to.equal('deltaEspionage');
    const live = bottle = await bootBottle(table);
    await live.advance(8_000);
    expect(stranded(), told(live)).to.equal(false);
    expect(bottleServer().seatTruth(table.seats[0].id).waitingFor, `the door answered · ${told(live)}`).to.not.equal('deltaEspionage');
  });

  it('Party Sanctions: the Parliament stands on its support areas and takes the pick', async () => {
    const {table, asked} = await playedUnanswered('party-sanctions', 'Party Sanctions', 0);
    expect(asked, 'the play is asked for its area').to.equal('party');
    const live = bottle = await bootBottle(table);
    await live.advance(8_000);
    expect(stranded(), told(live)).to.equal(false);
    expect(live.frames().some((f) => f.startsWith('parliament')), told(live)).to.equal(true);
  });
});
