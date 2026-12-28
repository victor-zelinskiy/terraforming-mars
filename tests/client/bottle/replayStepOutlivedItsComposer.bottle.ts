/*
 * A STEP STANDS IN ITS COMPOSER'S PLACE, AND THE COMPOSER IS GONE (the monkey with a life elsewhere, 2026-12-28 — `colonial-envoys`).
 *
 * Unity's trade opens the colonies INSIDE the action being laid out. The seat's turn was ended on another device, the action left the menu and its
 * composer folded — the colonies' frame stood on over the list with no place to be drawn in: «Card actions», no verb lit, for as long as anybody looked.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · a step inside an action whose turn ended elsewhere', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  it('the colonies opened by Unity\'s trade, the generation ended there: the step goes with its action, and the screen has a way on', async () => {
    const server = bottleServer();
    const table = await server.bootFixture('colonial-envoys');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    await live.advance(4_000);
    const log: Array<string> = [];
    const doc = (globalThis as unknown as {window: {document: Document}}).window.document;
    const press = async (key: Parameters<typeof live.press>[0], ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
      log.push(`${key} ${live.frames().join('>') || 'board'} «${live.bar().replace(/\s+/g, ' ').slice(0, 46)}»`);
    };
    for (let i = 0; i < 6 && live.frames().length > 0; i++) {
      await press('Escape', 1_500);
    }
    await press('Period', 900);
    await press('ArrowUp', 2_500);
    const focused = (): string => doc.querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') ?? '';
    const seen: Array<string> = [];
    for (let i = 0; i < 24 && !live.frames().includes('colonies:browse'); i++) {
      seen.push(focused());
      if (/unity/i.test(focused()) || /^Setup/.test(live.bar())) {
        await press('Enter', 2_000);
      } else {
        await press(i % 5 === 4 ? 'ArrowDown' : 'ArrowRight', 500);
      }
    }
    expect(live.frames(), `the premise: the colonies stand inside the action — tiles ${[...new Set(seen)].join(', ')} — ${log.join(' ¦ ')}`).to.deep.equal(['card-actions:browse', 'colonies:browse']);
    const generation = live.view()?.game.generation ?? 0;
    for (let i = 0; i < 60 && (JSON.parse((await server.request('GET', `/api/player?id=${viewer}`)).body) as {game: {generation: number}}).game.generation === generation; i++) {
      const asked = table.seats.find((seat) => server.seatTruth(seat.id).waitingFor !== undefined);
      await server.seatAnswersRandomly(asked?.id ?? viewer, 90 + i, 1);
    }
    await live.advance(8_000);
    log.push(`ended there: ${live.frames().join('>') || 'board'} «${live.bar().slice(0, 60)}»`);
    expect(live.frames(), log.join(' ¦ ')).to.not.include('colonies:browse');
    expect(live.offered().length, `a verb is offered — ${log.join(' ¦ ')}`).to.be.greaterThan(0);
    await live.advance(16_000);
    expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls)), log.join(' ¦ ')).to.deep.equal([]);
  });
});
