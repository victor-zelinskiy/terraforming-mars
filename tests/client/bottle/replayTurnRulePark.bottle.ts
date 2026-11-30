/*
 * THE END OF A TURN NEVER TAKES THE WAY BACK TO A QUESTION THE SERVER STILL ASKS (CI #224 / #225 / #153 — the monkey's
 * `field-start-deploy-leave`, seed fz0, net400).
 *
 * The field: Robinson Industries' seat plays its last prelude, Established Methods, which asks two standard projects in
 * a row. All five stranded walks of CI 46325567356 print ONE trail: the start's root closed, the Standard Projects
 * opened with nothing under them, the first project was answered and the second asked on the same screen, the player
 * pressed B — `collapseWorkspaceStack@1 › anchor-drop:parked standard-projects@0` — and nothing on screen led back to
 * prompt #4 until the wait graph re-opened it. The off-stage TURN rule (issues #180 / #191) read «not the action phase»
 * as «the turn is over»: in the prelude phase the turn has not begun.
 *
 * THE STATE, NEVER THE CLOCK: whether the start closes before the screen opens is a race of the machine (the walk's own
 * presses, replayed to the millisecond over a 400 ms wire, left the start standing under the screen). The start's root is
 * closed here by the verb the trail records (`closeWorkspaceRoot:start`), while the first project is asked and nothing
 * serves it yet; everything after that is the player's keys and the product's own doors. The second case is the
 * control — the start under the screen — and it stood before the cure.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const NET = /STRANDED PROMPT|\[screen-shadow\] unserved|\[wait-graph\] (cure|dead-end)|\[workspace-anchor\]/;

describe('THE TURN RULE AND A QUESTION SET ASIDE — the second standard project of Established Methods', function() {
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

  const promptId = (live: ConsoleBottle): number => Number((live.view()?.waitingFor as {promptId?: number} | undefined)?.promptId ?? 0);
  const nets = (live: ConsoleBottle): Array<string> => live.lines().filter((line) => NET.test(line));

  /** The seat's way to the SECOND project, its first asked while nothing serves it yet (`closeStart`: the start gone then). */
  async function standOnTheSecondProject(closeStart: boolean): Promise<{live: ConsoleBottle, viewer: string, second: number}> {
    const table = await bottleServer().bootFixture('field-start-deploy-leave');
    const live = await bootBottle(table);
    await live.advance(5_000);
    for (let i = 0; i < 12 && live.view()?.waitingFor?.type !== 'projectCard'; i++) {
      if (live.offered().length > 0) {
        await live.press('Enter');
      }
      await live.until(() => live.view()?.waitingFor?.type === 'projectCard', 1_500, 20);
    }
    expect(live.view()?.waitingFor?.type, 'the first standard project is asked').to.equal('projectCard');
    expect(live.frames(), 'and nothing serves it yet').to.deep.equal(['start:browse']);
    expect(live.view()?.game.phase, 'in the prelude phase: the turn has not begun').to.equal('preludes');
    const first = promptId(live);
    if (closeStart) {
      live.pageModules.consoleWorkspaceStack.closeWorkspaceRoot('start');
    }
    const stack = closeStart ? ['standard-projects:browse'] : ['start:browse', 'standard-projects:browse'];
    expect(await live.until(() => live.frames().join() === stack.join(), 20_000, 100), `the screen opens — frames ${live.frames().join(' > ')}`).to.equal(true);
    for (let i = 0; i < 8 && promptId(live) === first; i++) {
      if (live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter');
      }
      await live.advance(900);
    }
    const second = promptId(live);
    expect(second, 'the second project is asked').to.be.greaterThan(first);
    await live.advance(1_500);
    expect(live.frames(), 'on the same screen, at rest').to.deep.equal(stack);
    expect(nets(live), 'no net spoke before B').to.deep.equal([]);
    return {live, viewer: table.seats[0].id, second};
  }

  for (const [name, closeStart, parked] of [
    ['the start gone — the screen is the park\'s root', true, ['standard-projects']],
    ['control: the start under it', false, ['start', 'standard-projects']],
  ] as const) {
    it(`B sets the second project aside, the board's A brings it back, and no net has a hand in it — ${name}`, async () => {
      const {live, viewer, second} = await standOnTheSecondProject(closeStart);
      const stood = live.frames();
      await live.press('Escape');
      // Past the nets' own windows: «A brings it back» alone proves nothing — the wait graph re-opens a lost question.
      await live.advance(8_000);
      expect(bottleServer().seatTruth(viewer).promptId, 'the server still asks it').to.equal(second);
      expect({frames: live.frames(), parked: live.ready().wsParked}, `set aside whole · bar «${live.bar()}» · ${live.pageModules.consoleWorkspaceStack.workspaceVerbTrail().slice(-160)} · nets ${nets(live).map((line) => line.slice(0, 130)).join(' ¦ ') || '—'}`)
        .to.deep.equal({frames: [], parked});
      expect(live.bar(), 'the way back is on screen').to.match(/Return to/);
      expect(nets(live), 'nobody\'s loss: no net named it and none re-opened it').to.deep.equal([]);

      expect(await live.press('Enter')).to.equal('consumed');
      expect(await live.until(() => live.frames().length > 0, 5_000, 100), `A brings it back — bar «${live.bar()}»`).to.equal(true);
      await live.advance(1_500);
      expect(live.frames(), 'the same screen, at the same depth').to.deep.equal(stood);
      expect(promptId(live), 'over the same question').to.equal(second);
      for (let i = 0; i < 8 && bottleServer().seatTruth(viewer).promptId === second; i++) {
        if (live.offered().some((o) => o.key === 'Enter')) {
          await live.press('Enter');
        }
        await live.advance(900);
      }
      expect(bottleServer().seatTruth(viewer).promptId, 'and its A answers it').to.not.equal(second);
      // THE STEP TELLS ITS OWN END (the ×16 walk on 31706cf38a, 11 walks of 16 — every one whose start stood under the
      // screen): the answer brings the action menu while the Standard Projects still conclude over the start, and for
      // those 160 ms the opening's measure read «the game must serve, a step stands» — a hosted step on its own leave is
      // a beat, whichever step it is.
      expect(await live.until(() => live.frames().length === 0, 10_000, 50), `the screen leaves — frames ${live.frames().join(' > ')}`).to.equal(true);
      await live.advance(1_000);
      const measured = live.servingOwner();
      expect(measured?.looks ?? 0, 'the measure looked').to.be.greaterThan(0);
      expect(measured?.rows.opening?.['opening-disagree'] ?? 0, `the opening agrees with its screen — ${JSON.stringify(Object.keys((measured as {spans?: Record<string, unknown>} | undefined)?.spans ?? {}).filter((s) => s.startsWith('opening|')))}`)
        .to.equal(0);
      expect(nets(live), 'no net, start to end').to.deep.equal([]);
    });
  }

  // THE OTHER SIDE OF «A LEAVE IS A BEAT»: one that never ends is hidden by nobody. Measured with the reading and with it
  // switched off — the same to the second, whether the start still serves its question or serves nothing.
  for (const startServes of [true, false]) {
    it(`a hosted step that never ends its leave is named and taken down — the start ${startServes ? 'serving its question' : 'serving nothing'}`, async () => {
      const table = await bottleServer().bootFixture('hydro-terminal-surge');
      const live = await bootBottle(table);
      await live.advance(4_000);
      const stack = live.pageModules.consoleWorkspaceStack;
      expect(live.frames(), 'the start stands').to.deep.equal(['start:browse']);
      if (!startServes) {
        stack.workspaceStackState.frames[0].serves = [];
      }
      stack.pushWorkspaceFrame({kind: 'colonies', phase: 'completing', serves: [], anchor: {type: 'prompt'}} as unknown as Parameters<typeof stack.pushWorkspaceFrame>[0]);
      expect(stack.hostedStepLeaving('start'), 'read as a leave').to.equal(true);
      expect(await live.until(() => live.lines().some((line) => line.includes('[liveness] stall') && line.includes('beat: colonies:completing')), 12_000, 100),
        'the arbiter names the beat that never ended').to.equal(true);
      expect(await live.until(() => !live.frames().some((frame) => frame.startsWith('colonies')), 5_000, 100),
        `and takes the step down — frames ${live.frames().join(' > ')}`).to.equal(true);
      expect(live.frames()).to.deep.equal(['start:browse']);
    });
  }
});
