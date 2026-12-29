/*
 * EVERY LIT BUTTON ANSWERS (FREEZE ZERO, 2026-12-27) — on every table, on every screen the pass reaches.
 *
 * A lit command of the bar is a promise: press it and something happens. The page judges its own presses (`unansweredIntent.ts`), and it speaks after
 * three dead presses of one verb on one question — a random walk has to be lucky three times. The journal's «Inspect» over a colony that had left the
 * game stood dead for months, and two nights of random presses found it once each (#534).
 *
 * This pass is not lucky, it is patient: on every screen, for every row the cursor stands on, each lit verb the pass has not tried THERE is pressed; the
 * page's own judge says whether anything answered; a dead one is pressed once more, and named. When a screen has nothing left the cursor walks on, then
 * B goes back, then A goes deeper.
 *
 * OPT-IN: `TM_LIT=1 npm run test:client:one -- tests/client/bottle/litVerbs.bottle.ts`
 *   (on CI: the workflow «Lit verbs», every table on sixteen machines)
 *   TM_LIT_ONLY (a regex over fixture names) · TM_LIT_SHARD (`k/n`) · TM_LIT_PRESSES (160) · TM_LIT_OUT (a file the findings are appended to).
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle, START_FACES} from './consoleBottle';
import {BottleKey} from './consoleBottle';
import {bottleServer, nodeProcess, nodeRequire} from './bottleNode';
import {ColonyName} from '@/common/colonies/ColonyName';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';

const env = nodeProcess().env;
const ENABLED = env.TM_LIT === '1';
const ONLY = env.TM_LIT_ONLY === undefined ? undefined : new RegExp(env.TM_LIT_ONLY);
const [SHARD, SHARDS] = (env.TM_LIT_SHARD ?? '1/1').split('/').map(Number);
const PRESSES = Number(env.TM_LIT_PRESSES ?? 160);
const OUT = env.TM_LIT_OUT;

/** The verbs that move the game or leave the screen come last, by the pass's own order (never as a verb «to try»). */
const LAST: ReadonlyArray<BottleKey> = ['Enter', 'Escape'];
/** The ways out of a board where every row and verb was tried: the two wheels, the journal, the information mode, the sections. */
const DOORS: ReadonlyArray<BottleKey> = ['Comma', 'Period', 'KeyR', 'KeyE', 'KeyY', 'KeyQ'];
/** …and the rounds of a walk: first whatever stands when the table opens, then each door by itself (a wheel twice — it has several rooms). */
const ROUNDS: ReadonlyArray<BottleKey | undefined> = [undefined, 'KeyR', 'KeyY', 'Comma', 'Period', 'KeyX', 'KeyE', 'KeyQ', 'Period', 'Comma'];
const RETIRED: ReadonlyArray<ColonyName> = [ColonyName.LUNA, ColonyName.CERES, ColonyName.TRITON, ColonyName.IO, ColonyName.GANYMEDE, ColonyName.EUROPA];
const WALK: ReadonlyArray<BottleKey> = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft'];

describe('EVERY LIT BUTTON ANSWERS — each offered verb, on every screen a table leads to', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  if (!ENABLED) {
    it.skip('opt-in: TM_LIT=1', () => undefined);
    return;
  }
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const fs = nodeRequire()('fs') as typeof import('fs');
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const words = (text: string | null | undefined, max: number): string => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  /** Where the cursor stands: the innermost element wearing a cursor's class — its words name the row. */
  const row = (): string => words([...doc().querySelectorAll('[class*="--focused"], [class*="--focus "], [class*="--cursor"], [class*="--selected"]')].at(-1)?.textContent, 70);
  const total = (live: ConsoleBottle): number => Object.values(live.unansweredVerbs()).reduce((sum, n) => sum + n, 0);

  const names = bottleServer().fixtureNames().filter((name) => ONLY === undefined || ONLY.test(name)).sort().filter((_, i) => i % SHARDS === SHARD - 1);
  for (const fixture of names) {
    it(fixture, async () => {
      const live = await bootBottle(await bottleServer().bootFixture(fixture, (game) => {
        // (What an opening of a colonies game leaves in its journal: the tile it took away. The pass's own measure too — it must name #534 on the code
        //  from before its cure.)
        const gone = game.colonies.length === 0 ? undefined : RETIRED.find((name) => !game.colonies.some((colony) => colony.name === name));
        if (gone !== undefined) {
          game.gameLog.push({message: 'You discarded ${0}', data: [{type: LogMessageDataType.COLONY, value: gone}], timestamp: Date.now()} as never);
        }
      }), {layout: 'synthetic', onscreen: START_FACES});
      for (let i = 0; i < 20 && (i < 3 || (live.ready().absorbers ?? []).length > 0); i++) {
        await live.advance(1_000); // (the curtain of the page's own opening keeps the pad, by name)
      }
      const tried = new Set<string>();
      const steps = new Map<string, number>();
      const trail: Array<string> = [];
      const seen: Array<string> = [];
      const dead: Array<string> = [];
      let tries = 0;
      let doors = 0;
      const press = async (key: BottleKey, ms = 450): Promise<void> => {
        trail.push(key);
        await live.press(key);
        await live.advance(ms);
      };
      // EVERY DOOR OF THE BOARD GETS ITS SHARE: a walk that goes where the first door leads never came to the journal at all.
      const share = Math.ceil(PRESSES / ROUNDS.length);
      for (let n = 0; n < PRESSES && live.navigationsAsked() === 0; n++) {
        if (n % share === 0) {
          for (let i = 0; i < 5 && live.offered().some((verb) => verb.key === 'Escape'); i++) {
            await press('Escape', 500);
          }
          const door = ROUNDS[n / share];
          if (door !== undefined && live.frames().length === 0) {
            await press(door, 900);
          }
        }
        const screen = `${live.frames().join('>')}|${live.screen()}|${live.bar()}`;
        if (!steps.has(screen)) {
          seen.push(`${live.frames().join('>') || 'board'} «${words(live.bar(), 60)}»`);
          steps.set(screen, 0);
        }
        const at = `${screen}|${row()}`;
        const next = live.offered().find((verb) => !LAST.includes(verb.key) && !tried.has(`${at}|${verb.key}`));
        if (next !== undefined) {
          tried.add(`${at}|${next.key}`);
          tries++;
          const before = total(live);
          await press(next.key);
          if (total(live) > before) {
            // (Once more, after a breath: a press into a screen that was still settling is not the promise broken.)
            const again = total(live);
            await live.advance(1_200);
            if (live.offered().some((verb) => verb.key === next.key && verb.label === next.label)) {
              await press(next.key);
              if (total(live) > again) {
                const line = `DEAD ${fixture} · «${next.label}» (${next.key}) · row «${row()}» · ${live.frames().join('>') || 'no frame'} · bar «${words(live.bar(), 110)}» · after ${trail.slice(-9).join(' ')}`;
                console.log(line);
                dead.push(line);
                if (OUT !== undefined) {
                  fs.appendFileSync(OUT, `${line}\n`);
                }
              }
            }
          }
          continue;
        }
        // NOTHING LEFT TO TRY HERE: the cursor walks on; on a row it has not been on, A goes deeper (a pass last of all); then B; then a door again.
        const k = steps.get(screen) ?? 0;
        steps.set(screen, k + 1);
        const a = live.offered().find((verb) => verb.key === 'Enter');
        const deeper = a !== undefined && !tried.has(`${at}|Enter`) && (n > PRESSES * 0.8 || !/pass|end turn/i.test(a.label));
        if (deeper && k > 0) {
          tried.add(`${at}|Enter`);
          await press('Enter', 1_200);
        } else if (k < 4) {
          await press(WALK[k % WALK.length], 130);
        } else if (live.offered().some((verb) => verb.key === 'Escape')) {
          steps.set(screen, 0); // (…and the next visit walks on from another row)
          await press('Escape', 700);
        } else {
          steps.set(screen, 0);
          await press(DOORS[doors++ % DOORS.length], 900);
        }
      }
      console.log(`LIT ${fixture} · ${tries} verbs tried on ${seen.length} screens in ${trail.length} presses${env.TM_LIT_SEEN === '1' ? ` · ${seen.join(' ¦ ')} · ${trail.join(' ')}` : ''}`);
      expect(dead, 'a lit button was pressed twice and nothing on the page answered').deep.eq([]);
    });
  }
});
