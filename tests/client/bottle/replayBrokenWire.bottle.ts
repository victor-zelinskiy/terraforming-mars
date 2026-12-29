/*
 * THE WIRE BREAKS — walks of the monkey's seeds `wire…`, kept whole: each named a class no replay had, and each is the presses and the broken requests
 * that made it. A walk is read by its classes: none may be named, the last word included.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng, MonkeyStep, replaySteps} from './monkeyWalk';

type Fault = Extract<MonkeyStep, {do: 'fault'}>;
type Step = [BottleKey, number] | 'seats' | {fault: Fault['fault'], target: Fault['target']};
const WALKS: ReadonlyArray<{seed: string, table: string, what: string, steps: ReadonlyArray<Step>}> = [
  {
    seed: 'wire2',
    table: 'scientific-breakthrough-bot',
    what: 'one card of two is kept, and the server answers 500: the other is on the table again (`card-hidden:rejected`)',
    steps: [
      ['ArrowLeft', 300], ['KeyX', 263], ['ArrowRight', 1810], ['Enter', 378], ['KeyX', 286], ['KeyX', 6877], ['ArrowDown', 291],
      ['ArrowLeft', 120], ['ArrowRight', 452], {fault: 'silent', target: 'poll'}, ['KeyX', 154], {fault: 'stale', target: 'view'}, ['Escape', 269],
      'seats', ['KeyX', 218], ['ArrowDown', 1491], ['KeyX', 294], ['Escape', 143], ['Enter', 337], {fault: 'lost', target: 'poll'}, ['Escape', 140],
      ['KeyQ', 136], ['Enter', 377], ['Enter', 286], {fault: 'network', target: 'view'}, ['Enter', 315], {fault: 'lost', target: 'submit'},
      ['Enter', 769], ['ArrowUp', 239], 'seats', ['Escape', 193], ['ArrowRight', 1913], ['ArrowLeft', 1428], ['Enter', 385], ['ArrowRight', 1777],
      ['ArrowRight', 322], ['KeyE', 188], ['Enter', 775], ['ArrowDown', 467], ['Escape', 271], {fault: 'stale', target: 'submit'}, ['KeyQ', 1092],
      ['Escape', 1149], 'seats', ['Period', 1564], {fault: 'malformed', target: 'submit'}, ['ArrowLeft', 419], ['ArrowUp', 322], ['Enter', 129],
      ['KeyX', 435], {fault: 'lost', target: 'submit'}, ['Period', 288], ['Enter', 1879], ['KeyQ', 139], ['Enter', 1820], ['Enter', 419],
      ['ArrowRight', 1301], ['ArrowDown', 1734], 'seats', ['ArrowUp', 220], {fault: 'network', target: 'submit'}, ['KeyX', 331], ['Enter', 325],
      ['ArrowDown', 872], ['Enter', 1787], ['Enter', 262], {fault: 'network', target: 'poll'}, ['ArrowLeft', 1790], ['ArrowLeft', 344],
      {fault: 'error500', target: 'submit'}, ['Enter', 450], ['Enter', 6971],
    ],
  },
];
const stepOf = (step: Step): MonkeyStep => step === 'seats' ? {do: 'seats'} : Array.isArray(step) ? {do: 'press', key: step[0], pauseMs: step[1]} : {do: 'fault', ...step};

describe('replay · walks on a broken wire', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  for (const walk of WALKS) {
    it(`${walk.table}: ${walk.what}`, async () => {
      restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${walk.seed}:${walk.table}:world`)());
      const table = await bottleServer().bootFixture(walk.table);
      let live = await bootBottle(table);
      await live.advance(3_000);
      live = await replaySteps(live, table.seats.length, walk.steps.map(stepOf));
      await live.advance(12_000);
      expect(live.liveness().defects.map((defect) => `${defect.cls} — ${defect.text.slice(0, 200)}`)).to.deep.equal([]);
    });
  }
});
