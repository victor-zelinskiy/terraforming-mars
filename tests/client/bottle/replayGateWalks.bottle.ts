import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng, MonkeyStep, replaySteps} from './monkeyWalk';
import {oneOfEachCard} from './oneOfEachCard';

/**
 * WALKS OF THE GATE, as they were recorded (`monkey.bottle.ts` prints them): hands that hold a button and press into a beat, a wire that breaks.
 * `planted` — what the page says of the fault itself: it happened. `ends` — what the server asks when the walk is over, over the board with nothing of the walk left on it.
 */
const WALKS: ReadonlyArray<{seed: string, table: string, what: string, ends?: string, planted?: RegExp, steps: ReadonlyArray<MonkeyStep>}> = [
  {
    seed: 'mashg20261230',
    table: 'pr-office',
    what: 'B in the last look of a finished trade is its ending: the board, never the trade\'s own list (#579, `flow-landing:colonies.committed`)',
    ends: 'or',
    steps: [
      {do: 'press', key: 'Comma', pauseMs: 23}, {do: 'press', key: 'Period', pauseMs: 45}, {do: 'press', key: 'Period', pauseMs: 384},
      {do: 'press', key: 'Period', pauseMs: 74}, {do: 'press', key: 'Period', pauseMs: 74}, {do: 'press', key: 'Period', pauseMs: 74},
      {do: 'press', key: 'Period', pauseMs: 364}, {do: 'press', key: 'Period', pauseMs: 134}, {do: 'press', key: 'Escape', pauseMs: 838},
      {do: 'press', key: 'Period', pauseMs: 73}, {do: 'press', key: 'Period', pauseMs: 73}, {do: 'press', key: 'Period', pauseMs: 434},
      {do: 'hold', key: 'ArrowDown', ms: 400, repeats: 11, pauseMs: 1593}, {do: 'press', key: 'ArrowLeft', pauseMs: 200},
      {do: 'press', key: 'Enter', pauseMs: 319}, {do: 'press', key: 'Enter', pauseMs: 122}, {do: 'press', key: 'Enter', pauseMs: 271}, {do: 'seats'},
      {do: 'press', key: 'Enter', pauseMs: 3246}, {do: 'press', key: 'Escape', pauseMs: 63}, {do: 'press', key: 'Escape', pauseMs: 326},
      {do: 'press', key: 'Enter', pauseMs: 292}, {do: 'press', key: 'Enter', pauseMs: 1778},
      {do: 'hold', key: 'ArrowUp', ms: 400, repeats: 16, pauseMs: 1632}, {do: 'press', key: 'Enter', pauseMs: 264},
      {do: 'press', key: 'ArrowDown', pauseMs: 217}, {do: 'press', key: 'ArrowDown', pauseMs: 208}, {do: 'press', key: 'ArrowDown', pauseMs: 1987},
      {do: 'press', key: 'ArrowLeft', pauseMs: 48}, {do: 'press', key: 'ArrowUp', pauseMs: 26}, {do: 'press', key: 'ArrowUp', pauseMs: 26},
      {do: 'press', key: 'ArrowUp', pauseMs: 26}, {do: 'press', key: 'ArrowUp', pauseMs: 340}, {do: 'press', key: 'ArrowLeft', pauseMs: 68},
      {do: 'press', key: 'ArrowLeft', pauseMs: 68}, {do: 'press', key: 'ArrowLeft', pauseMs: 68}, {do: 'press', key: 'ArrowLeft', pauseMs: 219},
      {do: 'seats'}, {do: 'press', key: 'Enter', pauseMs: 231}, {do: 'press', key: 'ArrowRight', pauseMs: 302},
      {do: 'press', key: 'Escape', pauseMs: 362}, {do: 'press', key: 'Enter', pauseMs: 69}, {do: 'press', key: 'Enter', pauseMs: 496},
      {do: 'press', key: 'Enter', pauseMs: 32}, {do: 'press', key: 'Enter', pauseMs: 388}, {do: 'press', key: 'Enter', pauseMs: 1911},
      {do: 'press', key: 'Enter', pauseMs: 37}, {do: 'press', key: 'Enter', pauseMs: 37}, {do: 'press', key: 'Enter', pauseMs: 1585},
      {do: 'press', key: 'Enter', pauseMs: 455}, {do: 'press', key: 'ArrowDown', pauseMs: 306}, {do: 'press', key: 'KeyC', pauseMs: 6435},
      {do: 'press', key: 'KeyX', pauseMs: 428}, {do: 'seats'}, {do: 'press', key: 'KeyX', pauseMs: 49}, {do: 'press', key: 'KeyX', pauseMs: 1896},
      {do: 'press', key: 'ArrowUp', pauseMs: 242}, {do: 'press', key: 'ArrowUp', pauseMs: 396}, {do: 'press', key: 'ArrowLeft', pauseMs: 81},
      {do: 'press', key: 'ArrowLeft', pauseMs: 81}, {do: 'press', key: 'ArrowLeft', pauseMs: 81}, {do: 'press', key: 'ArrowLeft', pauseMs: 493},
      {do: 'press', key: 'ArrowLeft', pauseMs: 151}, {do: 'press', key: 'ArrowUp', pauseMs: 271}, {do: 'press', key: 'ArrowDown', pauseMs: 135},
      {do: 'press', key: 'ArrowRight', pauseMs: 384}, {do: 'press', key: 'ArrowDown', pauseMs: 41}, {do: 'press', key: 'ArrowDown', pauseMs: 1416},
      {do: 'press', key: 'Escape', pauseMs: 35}, {do: 'press', key: 'Escape', pauseMs: 341},
    ],
  },
  {
    seed: 'wire20261230',
    table: 'parliament-live-helion',
    what: 'the server answers the view with an error, and the next look of the poll is silent: the view is asked again by itself (#581, `liveness/stall/unserved/…/view:nobody`)',
    planted: /caught by the view's fetch: Error: Error getting game data: 500/,
    steps: [
      {do: 'press', key: 'Period', pauseMs: 5265}, {do: 'press', key: 'ArrowDown', pauseMs: 734}, {do: 'fault', fault: 'error500', target: 'view'},
      {do: 'press', key: 'Escape', pauseMs: 201}, {do: 'press', key: 'Escape', pauseMs: 304}, {do: 'press', key: 'Period', pauseMs: 1865},
      {do: 'press', key: 'Enter', pauseMs: 401}, {do: 'press', key: 'KeyX', pauseMs: 232}, {do: 'press', key: 'Escape', pauseMs: 221},
      {do: 'press', key: 'KeyX', pauseMs: 988}, {do: 'press', key: 'ArrowLeft', pauseMs: 657}, {do: 'press', key: 'KeyX', pauseMs: 1471},
      {do: 'seats'}, {do: 'press', key: 'Escape', pauseMs: 415}, {do: 'press', key: 'Period', pauseMs: 351},
      {do: 'fault', fault: 'error500', target: 'view'}, {do: 'press', key: 'Escape', pauseMs: 283}, {do: 'fault', fault: 'silent', target: 'poll'},
      {do: 'press', key: 'Comma', pauseMs: 232}, {do: 'press', key: 'ArrowDown', pauseMs: 304}, {do: 'press', key: 'Period', pauseMs: 409},
    ],
  },
];

describe('replay · walks of the gate', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: () => void = () => {};
  afterEach(async () => {
    restoreRandom();
    await disposeLiveBottle();
  });

  for (const walk of WALKS) {
    it(`${walk.table}: ${walk.what}`, async () => {
      restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${walk.seed}:${walk.table}:world`)());
      const table = await bottleServer().bootFixture(walk.table, oneOfEachCard);
      let live = await bootBottle(table);
      await live.advance(3_000);
      live = await replaySteps(live, table.seats.length, walk.steps);
      await live.advance(18_000);
      expect(live.liveness().defects.filter((defect) => walk.planted?.test(defect.text) !== true).map((defect) => `${defect.cls} — ${defect.text.slice(0, 200)}`)).to.deep.equal([]);
      if (walk.ends !== undefined) {
        expect({asked: live.view()?.waitingFor?.type, frames: live.frames()}).to.deep.equal({asked: walk.ends, frames: []});
      }
    });
  }
});
