import {expect} from 'chai';
import fc from 'fast-check';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {FlowScope} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, consoleSessionScope, endConsoleSession, leaveConsoleSession} from '@/client/console/session/consoleSession';
import {declareStory, setStoryWorld, Story, storyBookSnapshot, StoryClass, StoryEnd} from '@/client/console/story/storyBook';
import {ownersWord, transferDegraded} from '@/client/console/story/storyWitness';
import {causeOf} from '@/common/diagnostics/cause';
import {storyEnds, unbalanced, UntoldReason} from '@/common/diagnostics/stories';

/*
 * THE STORY BOOK UNDER ANY SCHEDULE (FREEZE ZERO, stage 8 — `src/client/console/story/storyBook.ts`): the laws of the
 * book are not laws of the happy path. Whatever is promised, held, told, cut, ended by a net, ended twice, left under a
 * host that goes away or under a clock that runs on — in whatever order — at EVERY step:
 *
 *   1. CONSERVATION — per class, opened = told + cut + design + blind + untold + open;
 *   2. a story's end, once said, never changes;
 *   3. a lie it holds is let go exactly once — never while the story stands, never twice after;
 *   4. what stands open in the book is exactly the stories nobody ended;
 *   5. the book printed one `[story] untold` line per story it ended untold by its OWN word — a net's end, a blind
 *      end, a cut, a design, a told story printed none — and every such line is filed as the defect row;
 *   6. a second end is named, once per attempt, and counted nowhere;
 * and when the game screen leaves: nothing stands, every lie and every safety has been let go exactly once, and the
 * leave itself printed nothing.
 *
 * Deterministic: a fixed seed, the kernel's manual clock.
 */
const WAVE = declareStory('token:prop-wave', {says: 'a wave of the property spec', witness: 'touchdown', measured: true});
const SCENE = declareStory('scene:prop-scene', {says: 'a scene of the property spec', witness: 'edge', measured: false});
const CLASSES: ReadonlyArray<StoryClass> = [WAVE, SCENE];
const REASONS: ReadonlyArray<UntoldReason> = ['no-source', 'mismatch', 'covered', 'superseded', 'interrupted', 'not-measured'];

type Op =
  | {op: 'owner'}
  | {op: 'endOwner', owner: number}
  | {op: 'open', cls: number, owner: number, keyed: boolean, units: number}
  | {op: 'hold', story: number}
  | {op: 'telling', story: number}
  | {op: 'unit', story: number, told: boolean}
  | {op: 'told', story: number}
  | {op: 'cut', story: number}
  | {op: 'design', story: number}
  | {op: 'untold', story: number, reason: number}
  | {op: 'net', story: number}
  | {op: 'safety', story: number, ms: number}
  | {op: 'door', cls: number, reason: number}
  | {op: 'tail', cls: number}
  | {op: 'byDesign', cls: number}
  | {op: 'world', layout: boolean}
  | {op: 'advance', ms: number};

const pick = fc.nat(30);
const opArb: fc.Arbitrary<Op> = fc.oneof(
  {weight: 2, arbitrary: fc.constant<Op>({op: 'owner'})},
  {weight: 2, arbitrary: pick.map<Op>((owner) => ({op: 'endOwner', owner}))},
  {weight: 8, arbitrary: fc.tuple(fc.nat(1), pick, fc.boolean(), fc.integer({min: 1, max: 3})).map<Op>(([cls, owner, keyed, units]) => ({op: 'open', cls, owner, keyed, units}))},
  {weight: 4, arbitrary: pick.map<Op>((story) => ({op: 'hold', story}))},
  {weight: 2, arbitrary: pick.map<Op>((story) => ({op: 'telling', story}))},
  {weight: 4, arbitrary: fc.tuple(pick, fc.boolean()).map<Op>(([story, told]) => ({op: 'unit', story, told}))},
  {weight: 3, arbitrary: pick.map<Op>((story) => ({op: 'told', story}))},
  {weight: 2, arbitrary: pick.map<Op>((story) => ({op: 'cut', story}))},
  {weight: 1, arbitrary: pick.map<Op>((story) => ({op: 'design', story}))},
  {weight: 3, arbitrary: fc.tuple(pick, fc.nat(REASONS.length - 1)).map<Op>(([story, reason]) => ({op: 'untold', story, reason}))},
  {weight: 2, arbitrary: pick.map<Op>((story) => ({op: 'net', story}))},
  {weight: 2, arbitrary: fc.tuple(pick, fc.integer({min: 1, max: 4_000})).map<Op>(([story, ms]) => ({op: 'safety', story, ms}))},
  {weight: 2, arbitrary: fc.tuple(fc.nat(1), fc.nat(REASONS.length - 1)).map<Op>(([cls, reason]) => ({op: 'door', cls, reason}))},
  {weight: 1, arbitrary: fc.nat(1).map<Op>((cls) => ({op: 'tail', cls}))},
  {weight: 1, arbitrary: fc.nat(1).map<Op>((cls) => ({op: 'byDesign', cls}))},
  {weight: 1, arbitrary: fc.boolean().map<Op>((layout) => ({op: 'world', layout}))},
  {weight: 4, arbitrary: fc.integer({min: 0, max: 3_000}).map<Op>((ms) => ({op: 'advance', ms}))},
);

type Tracked = {story: Story, said: StoryEnd | undefined, lies: Array<{released: number}>};

describe('story book · properties', () => {
  const warn = console.warn;
  afterEach(() => {
    console.warn = warn;
    endConsoleSession('the property spec is over');
    setStoryWorld({layout: true});
    setFlowClock(undefined);
  });

  it('holds its laws under any schedule', async () => {
    await fc.assert(fc.asyncProperty(fc.array(opArb, {minLength: 5, maxLength: 60}), async (ops) => {
      const clock = createManualClock(0);
      setFlowClock(clock);
      beginConsoleSession();
      setStoryWorld({layout: true});
      const lines: Array<string> = [];
      console.warn = (...args: Array<unknown>) => {
        lines.push(args.map(String).join(' '));
      };
      const owners: Array<FlowScope> = [];
      const tracked: Array<Tracked> = [];
      const safeties: Array<{released: number}> = [];
      /** Stories the book ended untold by a NET's word (its own line carries the tail) — they print no line of the book's. */
      let byNets = 0;
      /** Ends attempted on a story that had already ended. */
      let seconds = 0;
      let doors = 0;
      const at = <T>(list: ReadonlyArray<T>, i: number): T | undefined => (list.length === 0 ? undefined : list[i % list.length]);
      /** An end is attempted: on a story already over it is a SECOND end. */
      const ending = (t: Tracked): void => {
        if (t.story.ended !== undefined) {
          seconds++;
        }
      };

      const check = (step: string): void => {
        const now = storyBookSnapshot();
        expect(unbalanced(now.tally, now.open), `1 · conservation ${step}`).to.deep.eq([]);
        let open = 0;
        for (const t of tracked) {
          if (t.said !== undefined) {
            expect(t.story.ended, `2 · an end never changes ${step}`).to.eq(t.said);
          }
          t.said = t.story.ended;
          const over = t.story.ended !== undefined;
          open += over ? 0 : 1;
          for (const lie of t.lies) {
            expect(lie.released, `3 · a lie is let go exactly at the end ${step}`).to.eq(over ? 1 : 0);
          }
        }
        expect(Object.values(now.open).reduce((sum, n) => sum + n, 0), `4 · what stands open ${step}`).to.eq(open);
        const opened = Object.values(now.tally).reduce((sum, row) => sum + row.opened, 0);
        expect(opened, `4 · every promise is counted once ${step}`).to.eq(tracked.length + doors);
        const untold = Object.values(now.tally).reduce((sum, row) => sum + Object.values(row.untold).reduce((a, n) => a + n, 0), 0);
        const said = lines.filter((line) => line.startsWith('[story] untold '));
        expect(said.length, `5 · one line per story the book ended untold by its own word ${step}`).to.eq(untold - byNets);
        for (const line of said) {
          expect(causeOf(line, 'warn')?.shape, line).to.eq('story/untold');
        }
        expect(lines.filter((line) => line.startsWith('[invariant] story-book:ended-twice:')).length, `6 · a second end is named ${step}`).to.eq(seconds);
        expect(Object.values(now.tally).reduce((sum, row) => sum + storyEnds(row), 0) + open, `6 · …and counted nowhere ${step}`).to.eq(opened);
      };

      for (const [i, op] of ops.entries()) {
        const story = 'story' in op ? at(tracked, op.story) : undefined;
        switch (op.op) {
        case 'owner':
          owners.push(consoleSessionScope().open('scene', 'prop-owner'));
          break;
        case 'endOwner':
          at(owners, op.owner)?.end();
          break;
        case 'open': {
          const opened = CLASSES[op.cls].open({owner: at(owners, op.owner), units: op.units, ...(op.keyed ? {key: 'one'} : {})});
          // (A re-promise under the key while the story is owed is the SAME story.)
          if (!tracked.some((t) => t.story === opened)) {
            tracked.push({story: opened, said: undefined, lies: []});
          }
          break;
        }
        case 'hold':
          if (story !== undefined) {
            // (A lie declared on a story that is already over is let go at once.)
            const lie = {released: 0};
            story.lies.push(lie);
            story.story.holds(() => lie.released++, 'ticked');
          }
          break;
        case 'telling':
          story?.story.telling();
          break;
        case 'unit':
          if (story !== undefined) {
            ending(story);
            story.story.unit(op.told ? ownersWord() : transferDegraded('no-destination'));
          }
          break;
        case 'told':
          if (story !== undefined) {
            ending(story);
            story.story.told(ownersWord());
          }
          break;
        case 'cut':
          if (story !== undefined) {
            ending(story);
            story.story.cut('hurry', () => true);
          }
          break;
        case 'design':
          if (story !== undefined) {
            ending(story);
            story.story.design('reduced-motion');
          }
          break;
        case 'untold':
          if (story !== undefined) {
            ending(story);
            story.story.untold(REASONS[op.reason], 'ticked', 'a word of the property spec');
          }
          break;
        case 'net':
          if (story !== undefined) {
            // (A NET's entry is idempotent: a net that comes after the story's own end is no second end — its line is its
            // own, with no tail.)
            byNets += story.story.untoldBy('ceiling', 'ticked', 'prop:net') === '' ? 0 : 1;
          }
          break;
        case 'safety':
          if (story !== undefined) {
            const safety = {released: 0};
            safeties.push(safety);
            story.story.guarantee(op.ms, 'a safety of the property spec', () => safety.released++, 'snapped');
          }
          break;
        case 'door':
          doors++;
          CLASSES[op.cls].untold(REASONS[op.reason], 'ticked', 'a door of the property spec');
          break;
        case 'tail':
          doors++;
          byNets += CLASSES[op.cls].tail('safety', 'snapped') === '' ? 0 : 1;
          break;
        case 'byDesign':
          doors++;
          CLASSES[op.cls].design('fx-lite');
          break;
        case 'world':
          setStoryWorld({layout: op.layout});
          break;
        case 'advance':
          clock.advance(op.ms);
          break;
        }
        // (A safety asked of a story that is over lets go in a task of its own.)
        await Promise.resolve();
        await Promise.resolve();
        check(`after step ${i} (${op.op})`);
      }

      // THE GAME SCREEN LEAVES.
      const before = lines.filter((line) => line.startsWith('[story]') || line.startsWith('[invariant]')).length;
      leaveConsoleSession();
      endConsoleSession('the game screen left');
      await Promise.resolve();
      await Promise.resolve();
      for (const t of tracked) {
        expect(t.story.ended, 'nothing stands after the leave').to.not.eq(undefined);
        expect(t.story.scope.ended, 'its scope is over').to.not.eq(undefined);
        if (t.said !== undefined) {
          expect(t.story.ended).to.eq(t.said);
        }
        for (const lie of t.lies) {
          expect(lie.released, 'every lie was let go exactly once').to.eq(1);
        }
      }
      for (const safety of safeties) {
        expect(safety.released, 'every safety let go exactly once').to.eq(1);
      }
      const after = storyBookSnapshot();
      expect(after.open, 'the book is at rest').to.deep.eq({});
      expect(unbalanced(after.tally, after.open)).to.deep.eq([]);
      expect(lines.filter((line) => line.startsWith('[story]') || line.startsWith('[invariant]')).length, 'the leave itself says nothing').to.eq(before);
      console.warn = warn;
      setFlowClock(undefined);
    }), {seed: 20261129, numRuns: 150});
  });
});
