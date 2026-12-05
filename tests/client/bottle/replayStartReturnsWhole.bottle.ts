/*
 * THE START TAKES THE SCREEN BACK WHOLE — #25 (the Monkey's `wait-graph/ceiling/start:reactor-face`, table
 * `venus-trade-unity-bonus-2p`, seed `fz-s1`, 2026-12-01).
 *
 * THE FIELD: nine saved frames (CI and the Steam Machine), one picture. The RT wheel stands over the start, at
 * «ПЕРВОЕ ДЕЙСТВИЕ», and the command bar has the START's verbs. In one of those walks, traced, the wheel covered the
 * corporation's face for the whole wait, and neither B took it away.
 *
 * The first action places a city, and the start stands aside for the board: a PAINT yield (`startSceneVisible`), its
 * frame stays on the live stack. While it's away the board is home, and RT opens the board's wheel. The law «the return
 * takes the screen back whole» (#218 / #219) closes the board home's layers at the stack's two return doors
 * (`resumeStackFromBoard`, `restoreWorkspaceStack`). The start's return goes through neither. So the wheel was left
 * over the start, and the start's own rung took every press: B was consumed, and the wheel stayed.
 *
 * Walked by the player's keys. The moment is the board's own offer of the wheel while the start is away, never a time.
 * (The layout is synthetic: without one the tile's scene is over at once, and the bar never offers the wheel there.)
 *
 * THE GEOMETRIC PREMISE IS DECLARED: the start's faces (`START_FACES` — the seat, the shelf's slots) stand ON the screen,
 * as they do in a browser once the wheel has gone. Tharsis Republic answers its own city, and a reaction that takes its
 * place in the start reads its face there (`startVisibleFace`): left to the layout's hash, that face was a coin — about
 * 39 % on the screen — and an off-screen one is waited for 2.4 s and files `wait-graph/ceiling/start:reactor-face` (the
 * class this header names, a defect since 2026-12-05), whenever the start's return falls inside that wait. «Nothing new
 * is filed» stands on the face being seen; it is declared, and asserted where the start comes back.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle, expectGeometry, START_FACES} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('THE START TAKES THE SCREEN BACK WHOLE (#25)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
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

  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const wheel = (): boolean => doc().querySelector('.con-quick') !== null;
  /** The start's scene: on screen, standing aside, or gone. */
  const scene = (): 'shown' | 'aside' | 'gone' => {
    const root = doc().querySelector('.con-start');
    return root === null ? 'gone' : root.classList.contains('con-start--yielded') ? 'aside' : 'shown';
  };
  const offers = (live: ConsoleBottle, key: BottleKey): string | undefined => live.offered().find((offer) => offer.key === key)?.label;
  /** The defect classes filed. (The synthetic layout alone files two of the board's fit and glide, wheel or no wheel.) */
  const filed = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((defect) => defect.cls);
  const told = (live: ConsoleBottle): string => `scene ${scene()} · wheel ${wheel()} · frames [${live.frames().join(' > ')}] · ` +
    `asks ${bottleServer().seatTruth(live.seatId).waitingFor} · bar «${live.bar()}» · ` +
    `reactors [${live.ready().reaction.declared.map((d) => `${d.card}:${d.via}`).join(', ')}]`;

  /** B for the wheel. (A notification card takes the first B, by design: so none may stand when it is pressed.) */
  async function pressB(live: ConsoleBottle): Promise<void> {
    expect(await live.until(() => doc().querySelector('.con-notif') === null, 60_000, 200), `no notification card stands · ${told(live)}`).to.equal(true);
    expect(wheel(), `the wheel still stands · ${told(live)}`).to.equal(true);
    await live.press('Escape');
    await live.advance(600);
  }

  /** The corporation's first action is taken, and the board asks for its city: the start stands aside. */
  async function askedForTheCity(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('venus-trade-unity-bonus-2p'), {layout: 'synthetic', onscreen: START_FACES});
    expect(await live.until(() => offers(live, 'Enter') === 'Take first action' && live.ready().absorbers.length === 0, 20_000, 200),
      `the first action stands · ${told(live)}`).to.equal(true);
    await live.advance(1_000);
    expect(await live.press('Enter'), `A takes it · ${told(live)}`).to.equal('consumed');
    expect(await live.until(() => scene() === 'aside' && offers(live, 'Enter') === 'Select cell', 10_000, 100),
      `the board asks for a city, the start stands aside · ${told(live)}`).to.equal(true);
    return live;
  }

  /** The city is placed. The start is still away, the board is home and offers its wheels. */
  async function boardHomeWhileTheStartIsAway(): Promise<ConsoleBottle> {
    const live = await askedForTheCity();
    await live.advance(1_000);
    await live.press('Enter');
    expect(await live.until(() => offers(live, 'Enter') === 'Confirm placement', 5_000, 100), `A locks the cell · ${told(live)}`).to.equal(true);
    await live.advance(1_000);
    await live.press('Enter');
    expect(await live.until(() => scene() === 'aside' && offers(live, 'Period') === 'Actions', 10_000, 20),
      `the city is placed, the start is still away, the board offers its wheels · ${told(live)}`).to.equal(true);
    return live;
  }

  for (const [key, name, other] of [['Period', 'RT', 'Basic actions'], ['Comma', 'LT', 'Actions']] as const) {
    it(`THE CLASS — ${name} opens its wheel while the start is away: the start comes back without it`, async () => {
      const live = await boardHomeWhileTheStartIsAway();
      const before = filed(live);
      await live.press(key);
      expect({wheel: wheel(), scene: scene(), b: offers(live, 'Escape'), other: offers(live, key === 'Period' ? 'Comma' : 'Period')},
        `the board's wheel stands, and the bar is its own · ${told(live)}`)
        .to.deep.equal({wheel: true, scene: 'aside', b: 'Close', other});

      expect(await live.until(() => scene() === 'shown', 10_000, 20), `the start comes back · ${told(live)}`).to.equal(true);
      // THE PREMISE, where the verdict stands on it: the start is back, and its faces stand on the screen.
      expectGeometry(live, START_FACES, 'on', `the start's faces stand on the screen as it comes back · ${told(live)}`);
      // (The wheel leaves with its own short tween; on the old code it never leaves, however long this waits.)
      await live.until(() => !wheel(), 2_000, 20);
      expect({wheel: wheel(), scene: scene(), b: offers(live, 'Escape')},
        `the start stands alone, and the bar is its own · ${told(live)}`)
        .to.deep.equal({wheel: false, scene: 'shown', b: 'Minimize'});
      expect(filed(live).filter((cls) => !before.includes(cls)), `nothing new is filed · ${told(live)}`).to.deep.equal([]);
    });
  }

  it('CONTROL — no wheel: the start comes back, and the bar is its own', async () => {
    const live = await boardHomeWhileTheStartIsAway();
    expect(wheel(), told(live)).to.equal(false);
    expect(await live.until(() => scene() === 'shown', 10_000, 20), `the start comes back · ${told(live)}`).to.equal(true);
    await live.advance(50);
    expect({wheel: wheel(), b: offers(live, 'Escape')}, told(live)).to.deep.equal({wheel: false, b: 'Minimize'});
  });

  it('CONTROL — the board is still home: the wheel stays while the start is away, and B closes it', async () => {
    const live = await askedForTheCity();
    await live.press('Period');
    expect({wheel: wheel(), b: offers(live, 'Escape')}, `RT over the placement · ${told(live)}`).to.deep.equal({wheel: true, b: 'Close'});
    await live.advance(3_000);
    expect({wheel: wheel(), scene: scene()}, `nothing took it away · ${told(live)}`).to.deep.equal({wheel: true, scene: 'aside'});
    await pressB(live);
    expect({wheel: wheel(), scene: scene(), a: offers(live, 'Enter')}, `B closed it, and the placement is asked · ${told(live)}`)
      .to.deep.equal({wheel: false, scene: 'aside', a: 'Select cell'});
  });

  // (No road of a game is known where the opening ends while the start is away: here its frame is closed by the phase's own
  // verb. It shows what the edge does then, not that a game can do it.)
  it('CONTROL — the start ENDS while it is away (by the stack\'s own verb): the board is still home, its wheel stays, and B closes it', async () => {
    const live = await boardHomeWhileTheStartIsAway();
    await live.press('Period');
    expect({wheel: wheel(), scene: scene()}, told(live)).to.deep.equal({wheel: true, scene: 'aside'});
    live.pageModules.consoleWorkspaceStack.closePhaseRoot('start');
    await live.advance(1_000);
    expect({wheel: wheel(), scene: scene(), frames: live.frames(), b: offers(live, 'Escape')}, `the board's wheel stays · ${told(live)}`)
      .to.deep.equal({wheel: true, scene: 'gone', frames: [], b: 'Close'});
    await pressB(live);
    expect(wheel(), `B closed it · ${told(live)}`).to.equal(false);
  });

  it('CONTROL — the start is over: the board\'s wheel stays, and B closes it', async () => {
    const live = await boardHomeWhileTheStartIsAway();
    expect(await live.until(() => scene() === 'gone' && offers(live, 'Period') === 'Actions', 30_000, 200),
      `the opening is over, the board is home · ${told(live)}`).to.equal(true);
    await live.press('Period');
    await live.advance(3_000);
    expect({wheel: wheel(), b: offers(live, 'Escape')}, `the wheel stays · ${told(live)}`).to.deep.equal({wheel: true, b: 'Close'});
    await pressB(live);
    expect({wheel: wheel(), rt: offers(live, 'Period')}, `B closed it · ${told(live)}`).to.deep.equal({wheel: false, rt: 'Actions'});
  });
});
