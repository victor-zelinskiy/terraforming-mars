/*
 * A STEP OF THE TURN, AND THE SITTING THAT CAME AFTER IT (the monkey with a life elsewhere, 2026-12-28 — `parliament-chairman-quest-bot`, its own walk).
 *
 * The Reds' action owes a discard: the hand stands as its step inside «Действия карт». The discard and the rest of the turn were answered on another
 * device, and the sitting asked its winner's cell. A cell is a thing a step may ask next, so the hand stayed for it: the finished action stood over the
 * sitting with «A Play now», and B set it aside as the way back to a question it had never served.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng, MonkeyStep, replaySteps} from './monkeyWalk';

type Step = [BottleKey, number] | 'seats' | {elsewhere: ReadonlyArray<number>};
const WALK: ReadonlyArray<Step> = [
  ['Enter', 173], ['ArrowLeft', 379], {elsewhere: [1288691586, 925391597, 1765521589, 654419375, 1652348209]}, ['Enter', 458], ['Period', 1802],
  ['ArrowUp', 228], ['Period', 778], {elsewhere: [1654433948, 713075208, 1754631258, 1650265375, 2143509287]}, ['ArrowDown', 323], ['Escape', 464],
  {elsewhere: [2109083321]}, 'seats', ['KeyX', 302], ['ArrowDown', 372], ['ArrowLeft', 3813], ['ArrowUp', 1617], ['Enter', 286], ['ArrowDown', 1969],
  ['Enter', 1822], ['Enter', 820], ['Enter', 248], ['ArrowDown', 1330], ['Enter', 133], ['Enter', 294], 'seats', ['Enter', 355], ['Enter', 228],
  ['ArrowRight', 258], ['ArrowRight', 176], ['ArrowLeft', 143], ['Enter', 248], {elsewhere: [296299380, 1714262860]},
];
const stepOf = (step: Step): MonkeyStep => step === 'seats' ? {do: 'seats'} : Array.isArray(step) ? {do: 'press', key: step[0], pauseMs: step[1]} : {do: 'elsewhere', seeds: step.elsewhere};

describe('replay · a step of a turn that ended elsewhere, and the sitting after it', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng('else1:parliament-chairman-quest-bot:world')());
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  it('the discard and the turn answered there: the finished action leaves, and A opens the sitting', async () => {
    const table = await bottleServer().bootFixture('parliament-chairman-quest-bot');
    let live = await bootBottle(table);
    await live.advance(3_000);
    live = await replaySteps(live, table.seats.length, WALK.slice(0, -1).map(stepOf));
    expect(live.frames(), 'the premise: the discard is a step of the action').to.deep.equal(['card-actions:committed', 'hand:browse']);
    live = await replaySteps(live, table.seats.length, WALK.slice(-1).map(stepOf));
    expect({asked: live.view()?.waitingFor?.type, sitting: live.view()?.game.parliament?.phase !== undefined}, 'the premise: the sitting asks a cell').to.deep.equal({asked: 'space', sitting: true});
    expect(await live.until(() => live.frames().length === 0, 6_000, 100), `the finished action has left — ${live.frames().join('>')} «${live.bar()}»`).to.equal(true);
    await live.press('Enter');
    await live.advance(3_000);
    expect(live.frames(), `A opens the sitting — «${live.bar()}»`).to.deep.equal(['parliament:committed']);
    expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls))).to.deep.equal([]);
  });
});
