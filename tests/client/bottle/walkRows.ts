/*
 * A WALK KEPT WHOLE — the presses and the moves of one walk of the monkey, as the gate walked it, and what may be asked of it: no class named, the question it ends
 * on, or the player going on from a step of it. The rows stand in files of their own (`replayLifeElsewhere`, `replayWalks20270102`): one file is one job's.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng, MonkeyStep, replaySteps} from './monkeyWalk';
import {oneOfEachCard} from './oneOfEachCard';

export type LiveBottle = Awaited<ReturnType<typeof bootBottle>>;
export type Step = [BottleKey, number] | 'seats' | {elsewhere: ReadonlyArray<number>};
/** `ends` — what the server asks at the end, over a board with nothing of the walk left on it: the player got THROUGH, not only past the judges. `tail` — how long the page is looked at after the last press (ms; the story's own due is thirty seconds). `dressed` — recorded on a table that holds one of each card (`oneOfEachCard`), as the gate's are since 2026-12-29. `then` — what the player does instead of the walk's last steps, from the step `after`, and what must stand. */
export type WalkRow = {seed: string, table: string, dressed?: boolean, tail?: number, ends?: string, then?: {after: number, play: (live: LiveBottle) => Promise<void>}, what: string, steps: ReadonlyArray<Step>};

const stepOf = (step: Step): MonkeyStep => step === 'seats' ? {do: 'seats'} : Array.isArray(step) ? {do: 'press', key: step[0], pauseMs: step[1]} : {do: 'elsewhere', seeds: step.elsewhere};

export function replayWalks(title: string, walks: ReadonlyArray<WalkRow>): void {
  describe(title, function() {
    // eslint-disable-next-line no-invalid-this
    this.timeout(600_000);
    let restoreRandom: (() => void) | undefined;
    afterEach(async () => {
      restoreRandom?.();
      await disposeLiveBottle();
    });
    for (const walk of walks) {
      it(`${walk.table}: ${walk.what}`, async () => {
        restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${walk.seed}:${walk.table}:world`)());
        const table = await bottleServer().bootFixture(walk.table, walk.dressed === true ? oneOfEachCard : undefined);
        let live = await bootBottle(table);
        await live.advance(3_000);
        live = await replaySteps(live, table.seats.length, walk.steps.map(stepOf));
        await live.advance(walk.tail ?? 18_000);
        expect(live.liveness().defects.map((defect) => `${defect.cls} — ${defect.text.slice(0, 200)}`)).to.deep.equal([]);
        if (walk.ends !== undefined) {
          expect({asked: live.view()?.waitingFor?.type, frames: live.frames()}).to.deep.equal({asked: walk.ends, frames: []});
        }
      });
      const then = walk.then;
      if (then !== undefined) {
        it(`${walk.table}: …and the player goes on from the step ${then.after}`, async () => {
          restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`${walk.seed}:${walk.table}:world`)());
          const table = await bottleServer().bootFixture(walk.table, walk.dressed === true ? oneOfEachCard : undefined);
          let live = await bootBottle(table);
          await live.advance(3_000);
          live = await replaySteps(live, table.seats.length, walk.steps.slice(0, then.after).map(stepOf));
          await then.play(live);
          expect(live.liveness().defects.map((defect) => `${defect.cls} — ${defect.text.slice(0, 200)}`)).to.deep.equal([]);
        });
      }
    }
  });
}
