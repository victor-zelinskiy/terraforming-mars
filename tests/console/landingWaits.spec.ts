import {expect} from 'chai';
import {nextTick, ref} from 'vue';
import {createManualClock, ManualFlowClock, setFlowClock} from '../../src/client/console/kernel/flowClock';
import {openFlowRoot, resetFlowKernel, waitTable} from '../../src/client/console/kernel/flowScope';
import {SCENE_RUN_CEILING_MS} from '../../src/client/console/session/flowRun';
import {LANDING_FOLD_MAX_MS, landingEnd, landingFoldedHome, landingPlayerDone, landingSceneDone, landingSceneOver} from '../../src/client/console/landingWaits';
import {motionCeilingMs} from '../../src/client/components/motion/motionTokens';
import {codeOnly} from './shellSource';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A LANDING's WAITS (`landingWaits.ts`): each is the kernel's, the frame's, and bounded or the player's. What each would
 * do without its law is what it did: a watcher with no owner, a promise nobody ends, and a flag nobody lowers.
 */
async function settle(): Promise<void> {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

describe('the waits of a landing', () => {
  let clock: ManualFlowClock;
  let warn: typeof console.warn;
  let warned: Array<string>;

  beforeEach(() => {
    resetFlowKernel();
    clock = createManualClock(1_000);
    setFlowClock(clock);
    warned = [];
    warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(String(args[0]));
    };
  });
  afterEach(() => {
    console.warn = warn;
    resetFlowKernel();
    setFlowClock(undefined);
  });

  it('a scene that is over lets the landing go on — at once, and when it ends', async () => {
    const frame = openFlowRoot('test', 'colonies');
    const playing = ref(false);
    expect(await landingSceneOver(frame, 'the scene', () => playing.value), 'nothing plays').to.eq(true);
    playing.value = true;
    let went: boolean | undefined;
    void landingSceneOver(frame, 'the scene', () => playing.value).then((value) => {
      went = value;
    });
    await settle();
    expect(went, 'it plays').to.eq(undefined);
    expect(waitTable().map((row) => `${row.what} ≤${row.boundMs}`), 'it stands in the table, with its bound').to.deep.eq([`the scene ≤${SCENE_RUN_CEILING_MS}`]);
    playing.value = false;
    await settle();
    expect(went).to.eq(true);
    expect(waitTable(), 'and leaves nothing there').to.deep.eq([]);
  });

  it('a scene that never ends is bounded by a scene\'s own last bound — said by name, and the landing goes on', async () => {
    const frame = openFlowRoot('test', 'colonies');
    let went: boolean | undefined;
    void landingSceneOver(frame, 'the cube\'s scene', () => true).then((value) => {
      went = value;
    });
    await settle();
    clock.advance(SCENE_RUN_CEILING_MS - 1);
    await settle();
    expect(went).to.eq(undefined);
    expect(warned).to.deep.eq([]);
    clock.advance(1);
    await settle();
    expect(went, 'the landing goes home without it').to.eq(true);
    expect(warned.length, warned.join(' | ')).to.eq(1);
    expect(warned[0]).to.contain('the cube\'s scene');
  });

  it('a scene that says its own end by a promise: the same — its end, its last bound, its frame', async () => {
    const frame = openFlowRoot('test', 'colonies');
    expect(await landingSceneDone(frame, 'the city', Promise.resolve()), 'it has ended').to.eq(true);
    const said: Array<boolean> = [];
    void landingSceneDone(frame, 'the city', new Promise(() => undefined)).then((value) => said.push(value));
    await settle();
    expect(waitTable().map((row) => `${row.what} ≤${row.boundMs}`)).to.deep.eq([`the city ≤${SCENE_RUN_CEILING_MS}`]);
    clock.advance(SCENE_RUN_CEILING_MS);
    await settle();
    expect(said, 'its last bound lets the landing go home').to.deep.eq([true]);
    expect(warned.some((line) => line.includes('the city')), warned.join(' | ')).to.eq(true);
    void landingSceneDone(frame, 'the city', new Promise(() => undefined)).then((value) => said.push(value));
    await settle();
    frame.end();
    await settle();
    expect(said, 'and its frame ends it').to.deep.eq([true, false]);
  });

  it('a stage that folds home is looked at, since no reaction tells of a node: its leaving, its own bound (said), its frame', async () => {
    const frame = openFlowRoot('test', 'colonies');
    let stands = true; // (a fact of the page, not of a reactive state)
    const said: Array<boolean> = [];
    void landingFoldedHome(frame, 'the stage', () => !stands).then((value) => said.push(value));
    await settle();
    expect(waitTable().map((row) => `${row.what} ≤${row.boundMs}`)).to.deep.eq([`the stage ≤${motionCeilingMs(LANDING_FOLD_MAX_MS)}`]);
    stands = false;
    await settle();
    expect(said, 'nothing has told it').to.deep.eq([]);
    clock.advance(60);
    await settle();
    expect(said, 'its next look has seen it').to.deep.eq([true]);
    expect(warned).to.deep.eq([]);

    void landingFoldedHome(frame, 'a stage that stays', () => false).then((value) => said.push(value));
    await settle();
    clock.advance(motionCeilingMs(LANDING_FOLD_MAX_MS));
    await settle();
    expect(said, 'the landing goes home without it').to.deep.eq([true, true]);
    expect(warned.some((line) => line.includes('a stage that stays')), warned.join(' | ')).to.eq(true);

    void landingFoldedHome(frame, 'a stage whose frame leaves', () => false).then((value) => said.push(value));
    await settle();
    frame.end();
    await settle();
    expect(said).to.deep.eq([true, true, false]);
  });

  it('a landing whose frame leaves is over: neither wait outlives it', async () => {
    const frame = openFlowRoot('test', 'colonies');
    const said: Array<boolean> = [];
    void landingSceneOver(frame, 'the scene', () => true).then((value) => said.push(value));
    void landingPlayerDone(frame, 'the player', () => true).then((value) => said.push(value));
    await settle();
    expect(waitTable()).to.have.length(2);
    frame.end({how: 'cancelled', reason: 'the colonies left'});
    await settle();
    expect(said, 'both say «over»').to.deep.eq([false, false]);
    expect(waitTable(), 'nothing waits on').to.deep.eq([]);
  });

  it('…and so is one whose frame left already, or leaves in the flush that answers it', async () => {
    const gone = openFlowRoot('test', 'colonies');
    gone.end();
    expect(await landingSceneOver(gone, 'the scene', () => true)).to.eq(false);
    expect(await landingPlayerDone(gone, 'the player', () => false), 'answered or not').to.eq(false);

    const frame = openFlowRoot('test', 'colonies');
    const owed = ref(true);
    let went: boolean | undefined;
    void landingPlayerDone(frame, 'the player', () => owed.value).then((value) => {
      went = value;
    });
    await settle();
    owed.value = false;
    frame.end();
    await settle();
    expect(went).to.eq(false);
  });

  it('the player takes as long as they like: no clock ends their wait, and nothing is said', async () => {
    const frame = openFlowRoot('test', 'colonies');
    const owed = ref(true);
    let went: boolean | undefined;
    void landingPlayerDone(frame, 'a draw to take', () => owed.value).then((value) => {
      went = value;
    });
    await settle();
    clock.advance(60 * 60_000);
    await settle();
    expect(went, 'an hour later').to.eq(undefined);
    expect(waitTable().map((row) => row.what), 'it stands in the table').to.deep.eq(['a draw to take']);
    expect(warned).to.deep.eq([]);
    owed.value = false;
    await settle();
    expect(went).to.eq(true);
  });

  it('CONFIRMED OFF THE FLUSH: a gap between two writes of one stretch is no end', async () => {
    const frame = openFlowRoot('test', 'colonies');
    for (const wait of [landingSceneOver, landingPlayerDone]) {
      const claim = ref(true);
      const prompt = ref(false);
      let went: boolean | undefined;
      void wait(frame, 'the bonus', () => claim.value || prompt.value).then((value) => {
        went = value;
      });
      await settle();
      claim.value = false; // (the claim is let go …
      prompt.value = true; // … and the question it was followed by comes, in one stretch)
      await settle();
      expect(went, `${wait.name}: the landing did not leave in the gap`).to.eq(undefined);
      prompt.value = false;
      await settle();
      expect(went).to.eq(true);
    }
  });

  it('a landing is let go ONCE, by whichever end comes first — and the end says whether it was the one', () => {
    let letGo = 0;
    const end = landingEnd(() => letGo++);
    expect(end(), 'the end').to.eq(true);
    expect(end(), 'a second one ends nothing: the landing after it keeps its own').to.eq(false);
    expect(letGo).to.eq(1);
  });
});

/*
 * …AND THE THREE LANDINGS STAND ON THEM: each raises its flag, owes its end once, and says it in a `finally` — where it
 * came home, or cut short. A landing that awaits anything else of its own is a wait nobody owns again.
 */
describe('the landings of the colonies stand on them', () => {
  const CONTROLLER = codeOnly(fs.readFileSync(path.resolve(__dirname, '../../src/client/console/shell/colonyController.ts'), 'utf8'));
  const bodyOf = (name: string): string => {
    const at = CONTROLLER.indexOf(`function ${name}(`);
    expect(at, `${name} is declared`).to.be.greaterThan(-1);
    return CONTROLLER.slice(at, CONTROLLER.indexOf('\n  }\n', at));
  };
  for (const [name, raise, clear] of [
    ['landColonyRoster', 'setColonyRosterLanding(true);', 'clearColonyRoster'],
    ['landColonyCity', 'setColonyCityHoming(true);', 'clearColonyCity'],
    ['landColonyBuild', 'setColonyBuildHoming(true);', 'clearColonyBuildReceipt'],
  ]) {
    it(`${name}: one end, in a \`finally\`, for the frame's own waits`, () => {
      const body = bodyOf(name);
      const at = (text: string) => body.indexOf(text);
      expect(at(raise), 'the flag').to.be.greaterThan(-1);
      expect(body, 'its owner is the frame it brings home').to.contain('const frame = workspaceFrameScope(\'colonies\') ?? flow;');
      expect(body, 'its end lets the flag and the receipt go').to.contain(`const end = landingEnd(${clear});`);
      expect(at('try {'), 'everything after the flag stands in the `try`').to.be.greaterThan(at(raise));
      expect(body.slice(at(raise), at('try {')), 'and nothing in between may throw or wait').to.not.match(/\bawait\b|\bshell\./);
      expect(body, 'the end is said in the `finally`, and the leave with it').to.match(/\} finally \{\s*endCutLanding\(end\);\s*leave\(\);\s*\}\s*$/);
      expect(body.split(`${clear}()`).length - 1, 'the flag is lowered nowhere else').to.eq(0);
      const awaited = [...body.matchAll(/\bawait\s+([\w.]+)/g)].map((m) => m[1]);
      const own = new Set(['landingSceneOver', 'landingSceneDone', 'landingFoldedHome', 'landingPlayerDone', 'nextTick', 'frames', 'dwell']);
      expect([...new Set(awaited.filter((what) => !own.has(what)))], 'what it awaits').to.deep.eq([]);
      expect(body, 'and it has no look of its own').to.not.match(/probeTick\(|new Promise/);
    });
  }

  it('a landing is its step\'s leave — a roster change\'s and a city\'s from their first turn, a build\'s only when its player has nothing left to answer', () => {
    for (const name of ['landColonyRoster', 'landColonyCity']) {
      expect(bodyOf(name), name).to.match(/const leave = leaveWithLanding\(frame\);[^]*?try \{/);
    }
    const build = bodyOf('landColonyBuild');
    const order = ['colonyBuildContinuationOwed.value', 'leave = leaveWithLanding(frame);', 'leave();', 'shell.openShellTaskSurface(task)', 'colonyBuildSectionStepOwed.value', 'leave = leaveWithLanding(frame);'];
    let from = 0;
    for (const step of order) {
      const at = build.indexOf(step, from);
      expect(at, `«${step}» in order`).to.be.greaterThan(-1);
      from = at + 1;
    }
    expect(build, 'none under a grant still to be voted').to.contain('if (!colonyBuildGrantPrompt.value) {\n        leave = leaveWithLanding(frame);');
    expect(bodyOf('leaveWithLanding'), 'only where the colonies go with it: a visit the player made stays').to
      .match(/const goes = workspaceFramePushedByPrompt\('colonies'\) \|\| stagedColonyOf\(stagedPlayState\.arm\) !== undefined;\s*return goes \? beginStepLeave\('colonies', frame\)/);
    expect(bodyOf('dwellColonyFollowUp'), 'and the read that follows a landing is its rest').to.match(/const leave = beginStepLeave\([^]*?\} finally \{\s*leave\(\);\s*\}/);
  });

  it('a landing has been read: the hand-over after it waits for the tokens, and for no second read', () => {
    for (const name of ['landColonyRoster', 'landColonyCity', 'landColonyBuild']) {
      expect(bodyOf(name), name).to.match(/settleColonyFollowUp\(true\);\s*\} finally \{/);
    }
    expect(bodyOf('settleColonyFollowUp')).to.contain('void dwellColonyFollowUp(read);');
    expect(bodyOf('dwellColonyFollowUp'), 'the tokens first, whatever was read').to
      .match(/await waitScreenHandoff\('colony-step-return'[^]*?if \(outcome !== 'dead' && !read\) \{\s*await span\(/);
  });

  it('a landing cut short ends the staged play it was the last step of — while the game screen stands', () => {
    expect(bodyOf('endCutLanding')).to.match(/if \(end\(\) && flow\.ended === undefined && stagedColonyOf\(stagedPlayState\.arm\) !== undefined\) \{\s*endStagedColony\(\);\s*\}/);
  });
});
