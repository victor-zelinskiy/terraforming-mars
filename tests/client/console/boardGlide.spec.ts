import {expect} from 'chai';
import {
  paintedBoardLook,
  BOARD_GLIDE_MAX_MS, BOARD_GLIDE_STABLE_LOOKS, BOARD_LONGEST_TRANSFORM_MS, BoardGlideEnd, BoardGlideLook, createBoardGlide,
} from '@/client/console/boardGlide';
import {BOARD_GEOMETRY_CEILING_MS} from '@/client/console/boardSpaceGeometry';
import {PLANET_FOCUS_ENTER_MS, PLANET_FOCUS_EXIT_MS} from '@/client/console/planetFocus';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {FlowScope, openFlowRoot, waitTable} from '@/client/console/kernel/flowScope';
import {ceilingStats, resetCeilingStats} from '@/client/console/waitGraph/ceilingWait';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';

/*
 * THE BOARD GLIDES — a fact with an owner that ends it (`src/client/console/boardGlide.ts`; FREEZE ZERO, issue #198 ·
 * the box's game 3097). The property, with a denominator: over a random walk of everything that can happen to a glide
 * — a fit that moves the planet (arm, re-arm), a look at a board painted on / off its target, a hidden stage, a stage
 * with no board, a look that throws, an owner whose `rested` throws, frames, LONG frames of a starved page (no frame
 * for the whole gap — the bound comes due between two looks), the section's unmount — after EVERY step:
 *  ① a glide that stands has its look standing in the wait table (nobody is ever owed a look nobody takes) — and its
 *    standing says so, read off that table;
 *  ② no glide outlives its bound;
 *  ③ every end but the owner's is told exactly once, and told BEFORE the flag falls (what the rest owes — a pass —
 *    is asked while the board still reads «moving»), whatever the owner does with it.
 * L1 · L2 · L3 of the field were three walks of this; the next road nobody has thought of is a fourth.
 */
type Page = {kind: 'painted' | 'off-stage' | 'no-board' | 'throws', atTarget: boolean, restThrows?: boolean};

function lookAt(page: Page): BoardGlideLook {
  if (page.kind === 'throws') {
    throw new Error('the look threw (a spec page)');
  }
  return page.kind === 'painted' ? {kind: 'painted', atTarget: page.atTarget, words: page.atTarget ? 'at target' : 'off target'} :
    {kind: page.kind, words: page.kind};
}

/**
 * A PAGE THAT CAN STARVE — the manual clock whose FRAMES can be held back: inside a long frame no frame callback comes
 * until the gap is over, while the kernel's timers still fire (the compositor stalls, the clock does not — a page
 * hidden, behind another window, a renderer starved to a slide show). The frame already asked comes at the gap's start;
 * the next one at its end — so a bound can come due BETWEEN two looks.
 */
type StarvingClock = ManualFlowClock & {longFrame(ms: number): void};
function starvingClock(start = 0): StarvingClock {
  const base = createManualClock(start);
  let paintsFrom = start;
  return {
    ...base,
    nextFrame: (fn) => {
      const handle = base.setTimeout(fn, Math.max(16, paintsFrom - base.now()));
      return () => base.clearTimeout(handle);
    },
    longFrame: (ms) => {
      paintsFrom = base.now() + ms;
      base.advance(ms);
    },
  };
}

/** A small deterministic PRNG — a red names its seed. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('the board glide — an owner that ends it, on every road', () => {
  let clock: StarvingClock;
  let owner: FlowScope;
  /** The kernel's `[flow] … threw` lines — a look that throws is said by its loop (the spec's own throws only). */
  const warned: Array<string> = [];
  const realWarn = console.warn;

  beforeEach(() => {
    clock = starvingClock(0);
    setFlowClock(clock);
    resetCeilingStats();
    owner = openFlowRoot('test', 'board-section');
    warned.splice(0);
    console.warn = (...args: Array<unknown>) => {
      const line = args.map(String).join(' ');
      if (line.startsWith('[flow]') && /spec page|the owner threw/.test(line)) {
        warned.push(line);
        return;
      }
      realWarn(...args);
    };
  });
  afterEach(() => {
    owner.end();
    clock.advance(60_000);
    setFlowClock(undefined);
    console.warn = realWarn;
  });

  function make(page: Page, scope: FlowScope = owner) {
    const ends: Array<{end: BoardGlideEnd, glidingWhenTold: boolean}> = [];
    const glide = createBoardGlide({owner: scope, look: () => lookAt(page), rested: (end) => {
      ends.push({end, glidingWhenTold: glide.gliding()});
      if (page.restThrows === true) {
        throw new Error('the owner threw (a spec owner)');
      }
    }});
    return {glide, ends};
  }
  const looking = () => waitTable().some((row) => /^task:board-glide#/.test(row.owner) && row.family === 'timer' && /next look/.test(row.what));

  it('its bound covers the longest transform the board runs, and the geometry ceiling covers the camera\'s leg AND a whole glide', () => {
    expect(BOARD_LONGEST_TRANSFORM_MS, 'the camera\'s return — the board\'s longest transform (console.less § PLANET FOCUS)').eq(PLANET_FOCUS_EXIT_MS);
    expect(BOARD_LONGEST_TRANSFORM_MS).to.be.at.least(PLANET_FOCUS_ENTER_MS);
    expect(BOARD_GLIDE_MAX_MS).to.be.greaterThan(BOARD_LONGEST_TRANSFORM_MS + BOARD_GLIDE_STABLE_LOOKS * 16);
    expect(BOARD_GEOMETRY_CEILING_MS, 'a wait for a calm board outlasts the camera\'s leg and the glide it starts').to.be.greaterThan(PLANET_FOCUS_EXIT_MS + 60 + BOARD_GLIDE_MAX_MS);
  });

  it('at its target: two looks in a row, then the end is told while the flag still stands — and the look is gone with it', () => {
    const page: Page = {kind: 'painted', atTarget: false};
    const {glide, ends} = make(page);
    glide.arm();
    expect(glide.gliding()).is.true;
    expect(looking(), 'a glide is looked at from its first frame').is.true;
    clock.advance(16);
    page.atTarget = true;
    clock.advance(16);
    expect(glide.gliding(), 'one look at the target can be the frame before the last').is.true;
    clock.advance(16);
    expect(glide.gliding()).is.false;
    expect(ends).deep.eq([{end: 'at-target', glidingWhenTold: true}]);
    expect(looking()).is.false;
    expect(waitTable().filter((row) => /board-glide/.test(row.owner))).deep.eq([]);
    expect(ceilingStats.met, 'its node of the wait graph met its thing').eq(1);
  });

  it('a HIDDEN stage ends it by name (the field\'s L1 / L2) — and so does a stage with NO board (L3): never a silent return', () => {
    const page: Page = {kind: 'painted', atTarget: false};
    const {glide, ends} = make(page);
    glide.arm();
    page.kind = 'off-stage';
    clock.advance(16);
    expect(glide.gliding(), 'a board out of the layout has no transition left').is.false;
    expect(glide.standing()).to.contain('off-stage');
    page.kind = 'painted';
    glide.arm();
    page.kind = 'no-board';
    clock.advance(16);
    expect(glide.gliding()).is.false;
    expect(ends.map((e) => e.end)).deep.eq(['off-stage', 'no-board']);
    expect(ends.every((e) => e.glidingWhenTold)).is.true;
    expect(ceilingStats.hits, 'neither is a ceiling').eq(0);
  });

  it('a look that never reads its target ends on its BOUND — said once by the ceiling primitive; a re-arm starts the bound over', () => {
    const page: Page = {kind: 'painted', atTarget: false};
    const {glide, ends} = make(page);
    const bound = motionCeilingMs(BOARD_GLIDE_MAX_MS);
    glide.arm();
    clock.advance(bound - 100);
    glide.arm(); // a second fit moved the planet again: its own whole time
    clock.advance(bound - 50);
    expect(glide.gliding(), 'the re-arm counts from the new write').is.true;
    clock.advance(100);
    expect(glide.gliding()).is.false;
    expect(ends).deep.eq([{end: 'bound', glidingWhenTold: true}]);
    expect(ceilingStats.recent.map((hit) => hit.id)).deep.eq(['board-glide:at-target']);
  });

  it('the section\'s end takes the glide with it — the flag falls, nothing is told, nothing is said', () => {
    const page: Page = {kind: 'painted', atTarget: false};
    const {glide, ends} = make(page);
    glide.arm();
    owner.end();
    expect(glide.gliding()).is.false;
    expect(ends).deep.eq([]);
    clock.advance(60_000);
    expect(ceilingStats.hits).eq(0);
    glide.arm();
    expect(glide.gliding(), 'a section that is gone glides nothing').is.false;
  });

  it('an owner whose `rested` THROWS still ends the glide — the flag is the scope\'s life, never the callback\'s', () => {
    const page: Page = {kind: 'painted', atTarget: false, restThrows: true};
    const {glide, ends} = make(page);
    glide.arm();
    page.kind = 'off-stage';
    clock.advance(16);
    expect(ends.map((e) => e.end), 'told').deep.eq(['off-stage']);
    expect(glide.gliding(), 'the flag fell with the scope').is.false;
    expect(waitTable().filter((row) => /board-glide/.test(row.owner)), 'nothing of it stands').deep.eq([]);
    clock.advance(60_000);
    expect(ends, 'told once').has.length(1);
    // …and on its bound (the end that runs in a timer of its own).
    page.kind = 'painted';
    glide.arm();
    clock.advance(motionCeilingMs(BOARD_GLIDE_MAX_MS) + 16);
    expect(glide.gliding()).is.false;
    expect(ends.map((e) => e.end)).deep.eq(['off-stage', 'bound']);
    expect(warned.length, 'each throw is said by the kernel').eq(2);
  });

  it('a look that THROWS ends the glide by name — it cannot measure either', () => {
    const page: Page = {kind: 'painted', atTarget: false};
    const {glide, ends} = make(page);
    glide.arm();
    page.kind = 'throws';
    clock.advance(16);
    expect(glide.gliding()).is.false;
    expect(ends.map((e) => e.end)).deep.eq(['no-board']);
    expect(glide.standing()).to.contain('the look threw');
    expect(warned, 'the loop says the throw').has.length(1);
  });

  it('a bound on a page that did not PAINT its looks ends the glide QUIETLY — the line is the look\'s defect, never the page\'s', () => {
    const page: Page = {kind: 'painted', atTarget: false};
    const {glide, ends} = make(page);
    const bound = motionCeilingMs(BOARD_GLIDE_MAX_MS);
    glide.arm();
    clock.advance(16); // one look, then the page stops painting — the bound comes due between two looks
    clock.longFrame(bound + 400);
    expect(glide.gliding(), 'no glide outlives its bound').is.false;
    expect(ends.map((e) => e.end)).deep.eq(['bound']);
    expect(ceilingStats.hits, 'a page that gave the transform no frames to judge owes no line').eq(0);
    expect(glide.standing()).to.contain('bound');
    // The control: the same bound over a page that painted every frame — the look ran and never read its target.
    glide.arm();
    clock.advance(bound + 16);
    expect(ends.map((e) => e.end)).deep.eq(['bound', 'bound']);
    expect(ceilingStats.recent.map((hit) => hit.id), 'said').deep.eq(['board-glide:at-target']);
  });

  it('a bound whose page painted the board AT its target, one look short of confirming it, ends QUIETLY — the line counts the looks that MISSED', () => {
    // The box's run of 2026-12-02 (console-modular-floodgates, a starved page: 2 looks in the glide's whole bound): the
    // last look read the board at its target, the confirming look never came — and the line said «did not come»
    // (`2 looks, 2 past the transform's time, 1 at target`). The law (`boardGlide.ts`): the line is said when the page
    // painted, past the transform's time, at least BOARD_GLIDE_STABLE_LOOKS looks that did NOT read the target.
    const page: Page = {kind: 'painted', atTarget: false};
    const {glide, ends} = make(page);
    const bound = motionCeilingMs(BOARD_GLIDE_MAX_MS);
    glide.arm();
    clock.longFrame(BOARD_LONGEST_TRANSFORM_MS + 40); // a look inside the transform's time, then one past it — off target
    page.atTarget = true;
    clock.longFrame(bound); // one look AT the target, then the page paints no more until past the bound
    expect(ends.map((e) => e.end)).deep.eq(['bound']);
    expect(glide.standing(), 'the last look read the target').to.match(/bound: .*at target/);
    expect(ceilingStats.hits, 'ONE look past the transform\'s time missed: the page gave the confirmation no frame — no line').eq(0);
    // The control: the same road with TWO looks past the transform's time that missed — the look's own defect, said.
    page.atTarget = false;
    glide.arm();
    clock.longFrame(BOARD_LONGEST_TRANSFORM_MS + 40);
    clock.longFrame(200);
    page.atTarget = true;
    clock.longFrame(bound);
    expect(ends.map((e) => e.end)).deep.eq(['bound', 'bound']);
    expect(ceilingStats.recent.map((hit) => hit.id), 'two misses past the transform\'s time: said').deep.eq(['board-glide:at-target']);
  });

  for (const seed of [1, 7, 42, 3097, 630, 198]) {
    it(`the property over a random walk — seed ${seed}: a standing glide is looked at, no glide outlives its bound, every end told once before the flag falls`, () => {
      const random = rng(seed);
      const page: Page = {kind: 'painted', atTarget: true};
      let scope = openFlowRoot('test', 'board-section');
      let made = make(page, scope);
      const bound = motionCeilingMs(BOARD_GLIDE_MAX_MS);
      let armedAt: number | undefined;
      let falls = 0;
      let ownerEnds = 0;
      let told = 0;
      for (let step = 0; step < 400; step++) {
        const was = made.glide.gliding();
        const r = random();
        if (r < 0.18) {
          made.glide.arm();
          armedAt = clock.now();
        } else if (r < 0.38) {
          page.kind = 'painted';
          page.atTarget = random() < 0.6;
        } else if (r < 0.44) {
          page.kind = 'off-stage';
        } else if (r < 0.48) {
          page.kind = 'no-board';
        } else if (r < 0.50) {
          page.kind = 'throws';
        } else if (r < 0.53) {
          page.restThrows = page.restThrows !== true;
        } else if (r < 0.90) {
          clock.advance(16);
        } else if (r < 0.98) {
          clock.longFrame(Math.round(300 + random() * 2600)); // a long frame of a starved page — no look for the whole gap
        } else {
          // The section unmounts and a new one mounts.
          if (made.glide.gliding()) {
            ownerEnds++;
          }
          told += made.ends.length;
          scope.end();
          scope = openFlowRoot('test', 'board-section');
          made = make(page, scope);
          armedAt = undefined;
        }
        const now = made.glide.gliding();
        if (was && !now) {
          falls++;
        }
        // ①
        expect(!now || looking(), `seed ${seed} step ${step}: a glide stands with nobody looking`).is.true;
        expect(!now || made.glide.standing().includes('looking every frame'), `seed ${seed} step ${step}: its standing reads the table`).is.true;
        // ②
        if (now && armedAt !== undefined) {
          expect(clock.now() - armedAt, `seed ${seed} step ${step}: a glide outlived its bound`).to.be.at.most(bound + 16);
        }
        // ③
        expect(made.ends.every((e) => e.glidingWhenTold), `seed ${seed} step ${step}: an end told after the flag fell`).is.true;
      }
      told += made.ends.length;
      scope.end();
      expect(told, `seed ${seed}: every end but the owner's is told exactly once`).eq(falls - ownerEnds);
    });
  }
});

/*
 * #278 — THE LOOK READS THE TRANSFORM FROM THE BOARD's OWN LAYOUT BOX. The e2e gate's Moon game: the Moon's board (570 px)
 * stands beside Mars in the stage's centred flex row, so Mars's untransformed box sits 285 px left of the stage's
 * centre; the look took the stage's centre for the box and read «painted s1.688 off -206,-25 vs target s1.688 off
 * 79,-25» on 122 of 122 looks of a transform that had landed — the glide ended on its ceiling over a board at rest.
 */
describe('the glide\'s look reads the transform from the board\'s own layout box (#278)', () => {
  const W = 670;
  const H = 600;
  const SCALE = 1.688;
  /** The field's stage (1600 × 900): a board whose layout box starts at `offsetLeft`, painted at `dx, dy` from it. */
  const geometry = (offsetLeft: number, dx: number, dy: number) => {
    const layoutCx = offsetLeft + W / 2;
    const layoutCy = (900 - H) / 2 + H / 2;
    const pw = W * SCALE;
    const ph = H * SCALE;
    return {
      stage: {left: 0, top: 0, width: 1600, height: 900, clientLeft: 0, clientTop: 0},
      board: {
        left: layoutCx + dx - pw / 2, top: layoutCy + dy - ph / 2, width: pw, height: ph,
        offsetLeft, offsetTop: (900 - H) / 2, offsetWidth: W, offsetHeight: H,
      },
      natural: {w: W, h: H},
      target: {x: 79, y: -25, scale: SCALE},
      eps: {scale: 0.001, offset: 0.5},
    };
  };
  // Mars and the Moon's 570 px in one centred row: the row starts at (1600 − 1240) / 2 = 180.
  const BESIDE_THE_MOON = 180;
  const ALONE = (1600 - W) / 2;

  it('a board beside a frontier block, painted at its target, IS at its target — and the line says where its box stands', () => {
    const look = paintedBoardLook(geometry(BESIDE_THE_MOON, 79, -25));
    expect(look).to.deep.include({kind: 'painted', atTarget: true});
    expect(look.words).to.equal('painted s1.688 off 79,-25 vs target s1.688 off 79,-25 (its box -285,0 off the stage\'s centre)');
  });

  it('…and the same board short of its target is not (the look still judges the transform)', () => {
    expect(paintedBoardLook(geometry(BESIDE_THE_MOON, 69, -25))).to.deep.include({atTarget: false});
    expect(paintedBoardLook(geometry(BESIDE_THE_MOON, 79, -24))).to.deep.include({atTarget: false});
  });

  it('a lone board whose WHOLE-PIXEL offsets put its box half a pixel off the centre still reads at its target (the box\'s e2e: «off 24,-14 vs target 24,-13»)', () => {
    // A stage of an odd height: the board's true box is centred at 450.5, its `offsetTop` rounds to 151; the compositor
    // paints the transform a third of a pixel from its target.
    const g = geometry(ALONE, 24, -13.3);
    const odd = {
      ...g,
      stage: {...g.stage, height: 901},
      board: {...g.board, top: 450.5 - 13.3 - (H * SCALE) / 2, offsetTop: 151},
      target: {...g.target, x: 24, y: -13},
    };
    expect(paintedBoardLook(odd), 'a lone box is AT the centre — no rounding of a layout offset stands between').to.deep.include({atTarget: true});
    expect(paintedBoardLook(odd).words, 'and no word about a box beside a block').to.not.contain('its box');
  });

  it('a board ALONE in the stage reads exactly as before: its box at the centre, no word about it', () => {
    const look = paintedBoardLook(geometry(ALONE, 79, -25));
    expect(look).to.deep.include({kind: 'painted', atTarget: true});
    expect(look.words).to.equal('painted s1.688 off 79,-25 vs target s1.688 off 79,-25');
    expect(paintedBoardLook(geometry(ALONE, 80, -25))).to.deep.include({atTarget: false});
  });
});
