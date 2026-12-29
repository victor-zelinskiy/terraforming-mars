/*
 * A TRADE THAT FINISHES WHILE ITS FRAME IS PARKED LEAVES BY ITS OWN ENDING — never by the level door (FREEZE ZERO, stage 6:
 * the Autopilot's browser class `workspace-conclusion/level-door/colonies`, 4–5 a pass of 24 games, never the same game
 * twice — a race of one press against the trade's last beats).
 *
 * The window: the trade is answered, its drawn cards taken, and the frame stands `committed` with something still
 * holding its conclusion (the draw's claim, the glide and the settle still to play) — so B reads «Свернуть» and PARKS
 * it. The section unmounts with the park, and with it the only thing that reported the trade's end (its read pause and
 * its watchers, `ConsoleColoniesSection.completeFlow`). On 8deead477f two things then happened:
 *  · the closing glide wanted its stage, and `bringColoniesHome` asked the LIVE stack alone — a SECOND colonies frame
 *    stood up on the board the player had just cleared, played the glide, and was popped (the trail of the browser's
 *    games 209020 / 209022: `collapse › goBoardHome › phase:colonies committed→browse › leaveWorkspace › pop`);
 *  · the trade's end came while the frame was parked, nobody reported it to the guarded conclusion, nothing was owed —
 *    and the plate's «Вернуться к решению» brought back a `committed` frame with nothing to do, left 250 ms later by
 *    the level door (`owed: no · refused: never`; with no twin, the trail of game 209002).
 * The fixture is Water Hauling's table with Pluto (a trade that draws) for Luna, the synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {ColonyName} from '@/common/colonies/ColonyName';

type EditedColony = {name: string, colonies: Array<string>, trackPosition: number};

describe('replay · a colony trade that finishes while its frame is parked', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 6): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }
  const stackOf = (live: ConsoleBottle) => live.pageModules.consoleWorkspaceStack.workspaceStackState;
  const stack = (live: ConsoleBottle): string => {
    const s = stackOf(live);
    const show = (frames: ReadonlyArray<{kind: string, phase: string, anchor: {type: string}}>) => frames.map((f) => `${f.kind}:${f.phase}/${f.anchor.type}`).join(' > ');
    return `live[${show(s.frames)}] parked[${show(s.parked)}]`;
  };
  const bLabel = (live: ConsoleBottle): string => live.offered().find((o) => o.key === 'Escape')?.label ?? '-';
  /** What the nets said: the level door, a stall, the arbiter, an anchor drop. */
  const nets = (live: ConsoleBottle): Array<string> =>
    live.lines().filter((line) => /\[workspace-conclusion\]|\[workspace-stall\]|\[liveness\]|\[workspace-anchor\]/.test(line));

  /** The trading grid, the cursor on Pluto, X «Confirm trade» — answered; then B «Take all cards» on its draw. */
  async function plutoTradeTaken(log: Array<string>): Promise<ConsoleBottle> {
    const table = await bottleServer().bootFixture('water-hauling', (game) => {
      const luna = (game.colonies as unknown as Array<EditedColony>).find((c) => c.name === ColonyName.LUNA);
      luna!.name = ColonyName.PLUTO;
      luna!.trackPosition = 4;
    });
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const grid = (): boolean => /^colonies:browse/.test(live.frames()[live.frames().length - 1] ?? '');
    expect(await pressUntil(live, 'Period', () => has('.con-quick'), 4), 'RT opens the quick wheel').to.equal(true);
    expect(await pressUntil(live, 'ArrowRight', grid, 3), `→ opens the trading grid (${stack(live)})`).to.equal(true);
    await live.advance(1_500);
    const focused = (): string => doc().querySelector('.con-colonies__slot--focused')?.textContent ?? '';
    for (let i = 0; i < 8 && !focused().includes(ColonyName.PLUTO); i++) {
      await live.press('ArrowRight');
      await live.advance(300);
    }
    expect(focused(), 'the cursor stands on Pluto').to.contain(ColonyName.PLUTO);
    const age = bottleServer().seatTruth(viewer).gameAge;
    for (let i = 0; i < 20 && bottleServer().seatTruth(viewer).gameAge === age; i++) {
      const offered = live.offered();
      if (offered.some((o) => o.key === 'KeyX' && /Confirm trade/i.test(o.label))) {
        await live.press('KeyX');
        break;
      }
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : 'ArrowDown');
      await live.advance(1_200);
    }
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== age, 10_000, 20), 'the trade was sent').to.equal(true);
    let took = false;
    for (let i = 0; i < 400 && !took; i++) {
      if (/Take all/i.test(bLabel(live))) {
        await live.press('Escape');
        took = true;
      }
      await live.advance(20);
    }
    log.push(`the draw taken: ${stack(live)} · B «${bLabel(live)}»`);
    expect(took, `the trade's draw offers «Take all cards» (${stack(live)} · bar «${live.bar()}»)`).to.equal(true);
    return live;
  }

  it('B «Minimize» before the glide: the trade ends parked, no second colonies frame stands, the plate\'s A leaves nothing to a door', async () => {
    const log: Array<string> = [];
    const live = await plutoTradeTaken(log);
    // B on the first frame «Minimize» is offered (the window the Autopilot's pilot hits by its own timing).
    for (let i = 0; i < 200 && stackOf(live).parked.length === 0; i++) {
      if (/Minimize/i.test(bLabel(live))) {
        await live.press('Escape');
      }
      await live.advance(20);
    }
    log.push(`B: ${stack(live)} · bar «${live.bar()}»`);
    expect(stackOf(live).parked.map((f) => `${f.kind}:${f.phase}`), `B «Minimize» parks the committed trade (${log.join(' / ')})`).to.deep.equal(['colonies:committed']);
    // The trade plays out while parked: never a SECOND colonies frame on the board the player cleared.
    const before = nets(live).length;
    const twins: Array<string> = [];
    for (let i = 0; i < 100; i++) {
      await live.advance(200);
      if (stackOf(live).frames.some((f) => f.kind === 'colonies')) {
        twins.push(`+${i * 200} ms ${stack(live)}`);
      }
    }
    expect(twins, 'no colonies frame stands live beside the parked one').to.deep.equal([]);
    // THE TRADE IS OVER ON ITS SHELF, AND LEAVES FROM THERE (2026-12-29): the board is home, no plate offers a way back to a decision nobody has,
    // and nothing stays «set aside». (It used to wait for that plate's A and leave in the restore's own tick.)
    log.push(`it finished parked: ${stack(live)} · bar «${live.bar()}»`);
    expect(stackOf(live).parked, `the finished trade has left the shelf (${log.join(' / ')})`).to.deep.equal([]);
    expect(live.bar(), 'no way back is offered').to.not.match(/Return to the decision/);
    expect(live.pageModules.setAside.questionSetAside(), 'nothing is set aside').to.equal(false);
    expect(nets(live).slice(before), `no net ends the parked trade (${log.join(' / ')})`).to.deep.equal([]);
    expect(live.frames(), `the finished trade has left (${log.join(' / ')})`).to.deep.equal([]);
    expect(live.pageModules.consoleWorkspaceStack.workspaceVerbTrail(), 'it left by its own ending').to.match(/discardWorkspacePark colonies/);
  });

  it('the read pause is no window for «Свернуть»: once the resolution ended the frame is out of «committed» and B reads «Back»', async () => {
    const log: Array<string> = [];
    const live = await plutoTradeTaken(log);
    // THE RESOLUTION's END: its falling edge (`whenColonyResolutionLiveChanges`) writes the live trade frame out of
    // `committed` in the same reaction that releases the claim — before the section's read pause (300 ms) can fire.
    const phase = (): string => stackOf(live).frames.find((f) => f.kind === 'colonies')?.phase ?? 'gone';
    const minimizeAfterEnd: Array<string> = [];
    let ended = false;
    for (let i = 0; i < 1500 && !ended; i++) {
      await live.advance(10);
      ended = phase() !== 'committed';
    }
    log.push(`the resolution ended: ${stack(live)} · B «${bLabel(live)}»`);
    expect(ended, log.join(' / ')).to.equal(true);
    // Through the whole read pause B never reads «Minimize» — the park this class needs cannot be pressed here.
    const pressed = bLabel(live);
    if (/Minimize/i.test(pressed)) {
      minimizeAfterEnd.push(`+0 ms ${stack(live)}`);
    }
    expect({phase: phase(), b: pressed}, log.join(' / ')).to.deep.equal({phase: 'configure', b: 'Back'});
    await live.press('Escape');
    for (let i = 0; i < 40; i++) {
      await live.advance(20);
      if (/Minimize/i.test(bLabel(live))) {
        minimizeAfterEnd.push(`+${i * 20} ms ${stack(live)}`);
      }
    }
    for (let i = 0; i < 40; i++) {
      await live.advance(200);
    }
    log.push(`B «Back» in the pause, 9 s later: ${stack(live)} · bar «${live.bar()}»`);
    expect(minimizeAfterEnd, 'B never reads «Minimize» once the resolution ended').to.deep.equal([]);
    expect(stackOf(live).parked, `nothing is parked (${log.join(' / ')})`).to.deep.equal([]);
    expect(nets(live).filter((line) => /left by the level door/.test(line)), `no level door (${log.join(' / ')})`).to.deep.equal([]);
  });
});
