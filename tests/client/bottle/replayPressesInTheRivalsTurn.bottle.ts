/*
 * THE RIVAL'S TURN UNDER THE THUMB, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * `home-arrows` — at home with no «A» on the bar (nothing asks the viewer), the browser's autopilot presses only the
 * arrows once a question's budget is half gone; the wheels, the looks and the bumpers there are what the rule avoids.
 * `rival-sync` — after a rival's move the browser's autopilot waits up to 5 s for the page to apply it before it
 * presses; a press in the very task the rival's move lands in is what the rule avoids. This replay walks both by the
 * player's keys at a fresh table of two humans: the viewer's opening walked (the other seat answering by the server's
 * door), the viewer passes; then, while the rival plays its turns by the door, the viewer presses LT, RT, X, Y, the
 * bumpers and B at home — the first of them in the same task as each rival move — and nothing of it answers anything
 * or breaks; when the next generation asks the viewer again, the page serves it.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · presses at home in the rival\'s turn, the first in the task its move lands (pilot rules home-arrows, rival-sync)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;

  it('two humans: the viewer passes, then presses at home through the rival\'s turns — the next generation\'s question is served', async () => {
    const table = bottleServer().bootNewGame(2, {}, '-rival-turn');
    const viewer = table.seats[0].id;
    const rival = table.seats[1].id;
    const live = await bootBottle(table);
    await live.advance(4_000);
    let seed = 7;
    let actions = 0;
    const rivalMoves = async (passChance?: number): Promise<boolean> => {
      if (bottleServer().seatTruth(rival).waitingFor === undefined) {
        return false;
      }
      await bottleServer().seatAnswersRandomly(rival, seed++, passChance);
      return true;
    };
    // The viewer's opening by the pilots' hands; the rival answers by the door between the presses.
    const start = live.pageModules.consoleStartState.consoleStartState;
    const myMenu = (): boolean => bottleServer().seatPlayed(viewer).length > 0 && bottleServer().seatTruth(viewer).waitingFor === 'or';
    for (let i = 0; i < 200 && !myMenu(); i++) {
      if (await rivalMoves()) {
        await live.clock.drain();
      }
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const opening = start.stepIds.length > 0 && start.stepIdx < start.stepIds.length;
      const key: BottleKey = opening ?
        (/^(Select|Choose|Pick)$/.test(a) && !(start.stepIds[start.stepIdx] === 'corp' && start.corp !== undefined) ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight') :
        (offered.some((o) => o.key === 'Enter') ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight');
      await live.press(key);
      await live.advance(900);
    }
    expect(myMenu(), `the viewer's first move is asked (bar «${live.bar()}»)`).to.equal(true);
    const generation = bottleServer().seatTruth(viewer).generation;
    // The viewer passes (LT, the pass, A) — once home stands at rest (the opening's own scenes let go of the screen).
    expect(await live.until(() => live.frames().length === 0 && live.offered().some((o) => o.key === 'Comma'), 20_000, 100), `home stands (bar «${live.bar()}»)`).to.equal(true);
    for (let i = 0; i < 6 && !has('.con-quick'); i++) {
      await live.press('Comma');
      await live.until(() => has('.con-quick'), 1_500, 50);
    }
    // The pass by its own place on the cross (`con-quick__slot--<dir>`) — at a table of two the wheel's cross differs.
    const pass = (): Element | null => doc().querySelector('.con-quick [data-quick-id="pass"]');
    const dirOf = (): string => (pass()?.className ?? '').match(/con-quick__slot--(up|down|left|right|center)/)?.[1] ?? '';
    await live.until(() => dirOf() !== '', 2_000, 50);
    const toPass: BottleKey = ({up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', center: 'Enter'} as const)[dirOf() as 'up'] ?? 'ArrowDown';
    for (let i = 0; i < 3 && !has('.con-confirm'); i++) {
      await live.press(toPass);
      await live.advance(900);
    }
    expect(has('.con-confirm'), `the pass confirm stands (the pass at «${dirOf()}», class «${pass()?.className ?? '-'}», bar «${live.bar()}»)`).to.equal(true);
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).waitingFor !== 'or', 10_000, 50), 'the viewer\'s pass lands').to.equal(true);

    // The rival's turns, by the door — and the viewer's thumb at home through them.
    const keys: ReadonlyArray<BottleKey> = ['Comma', 'Escape', 'Period', 'Escape', 'KeyX', 'Escape', 'KeyY', 'KeyY', 'KeyE', 'KeyQ', 'Escape'];
    let rivalTurns = 0;
    let pressed = 0;
    // WALKS PILOT-RULE home-arrows
    // WALKS PILOT-RULE rival-sync
    for (let i = 0; i < 60 && bottleServer().seatTruth(viewer).waitingFor === undefined; i++) {
      // (Six moves that are not a pass first — a turn the thumb can press through — then the rival may pass.)
      if (await rivalMoves(actions++ < 6 ? 0 : undefined)) {
        rivalTurns++;
        // The first press in the very task the rival's move landed in — before the page has applied it.
        await live.press(keys[pressed++ % keys.length]);
        await live.clock.drain();
      }
      for (let k = 0; k < 2; k++) {
        await live.press(keys[pressed++ % keys.length]);
        await live.advance(500);
      }
      await live.advance(1_500);
    }
    const next = bottleServer().seatTruth(viewer);
    expect({rivalTurns: rivalTurns >= 4, pressed: pressed > 10}, `the rival played turns and the viewer pressed through them (${rivalTurns} turns, ${pressed} presses)`)
      .to.deep.equal({rivalTurns: true, pressed: true});
    expect(next.waitingFor !== undefined && next.generation >= generation, `the viewer is asked again (${JSON.stringify(next)})`).to.equal(true);
    // Home again, and the page serves the viewer's question: its A on the bar (or a screen of it standing).
    for (let i = 0; i < 4 && (has('.con-quick') || has('.con-info') || has('dialog.con-zoom[open], dialog.card-zoom-dialog[open]')); i++) {
      await live.press(has('.con-info') ? 'KeyY' : 'Escape');
      await live.advance(800);
    }
    expect(await live.until(() => live.offered().some((o) => o.key === 'Enter'), 10_000, 100), `the viewer's question is served (bar «${live.bar()}»)`).to.equal(true);
    const geometry = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !geometry.test(d)), 'nothing broke on the way').to.deep.equal([]);
  });
});
