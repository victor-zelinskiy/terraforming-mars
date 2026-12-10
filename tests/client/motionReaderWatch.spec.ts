import {expect} from 'chai';
import {MOTION_WITNESS_DEFAULTS, motionReader, MotionWitnessConfig} from '../e2e/motionReader';
import {foldMotion, judgeMotion, MotionObservation, motionRuleFor} from '../e2e/motionContinuityJudge';

/*
 * THE PAGE HALF OF THE MOTION-CONTINUITY WITNESS, on a document whose boxes are scripted (the browser's own planted
 * controls are `console-motion-continuity.spec.ts`; what the records MEAN is `tests/console/motionContinuityJudge.spec.ts`).
 *
 * THE WATCH. A mover that stops is not let out of sight: it leaves the full read for a cheap watch (its box, once per
 * frame). The frame it moves again the reader FIRST says where it stood the frame before (`p` — by a motion of its own,
 * or DISPLACED with nothing of its own moving it), then its new pose; where the watch ended (hidden while it stood, the
 * cap, the witness asleep) it says so (`q`). Let go outright — as the reader did before — a card displaced with its page
 * was compared, at the LATER frame its own motion woke it, with the pose it had before the page moved: «a jump in one
 * frame» at a frame it stood still.
 */
describe('the motion witness\'s page reader — a mover that stopped stays under the watch', () => {
  type Box = [number, number, number, number];
  type WitnessState = {rest: Map<number, {el: Element}>, live: Map<number, {el: Element}>};
  const FRAME = 16.7;
  const CFG: MotionWitnessConfig = {...MOTION_WITNESS_DEFAULTS, stillFrames: 3};
  const boxes = new Map<Element, Box>();
  let clock = 1000;
  let samples: Array<{t: number, v: MotionObservation | null, doc: string}> = [];
  let realComputed: typeof window.getComputedStyle;

  const state = () => (window as unknown as {__tmMotion?: WitnessState}).__tmMotion;
  const forget = () => {
    delete (window as unknown as {__tmMotion?: WitnessState}).__tmMotion;
  };

  beforeEach(() => {
    forget();
    clock = 1000;
    samples = [];
    boxes.clear();
    document.body.innerHTML = '';
    // THE FRAME CLOCK is the document timeline's (the reader's own stamp) — scripted here, a frame per `frame()`.
    Object.defineProperty(document, 'timeline', {configurable: true, value: {get currentTime() {
      return clock;
    }}});
    // (jsdom computes no opacity of its own: every element is seen at full opacity, so the judge's «seen» holds.)
    realComputed = window.getComputedStyle;
    window.getComputedStyle = (() => ({opacity: '1'})) as unknown as typeof window.getComputedStyle;
  });
  afterEach(() => {
    window.getComputedStyle = realComputed;
    delete (document as unknown as {timeline?: unknown}).timeline;
    forget();
    document.body.innerHTML = '';
  });

  /** An element whose box is whatever the script says it is. */
  function card(name: string, box: Box): HTMLElement {
    const el = document.createElement('div');
    el.className = name;
    // (A PAINTED card: a mover is read by its paint — an empty box with no ground of its own shows nothing, and the
    // reader does not see it. The rows at the end of this spec are that law's.)
    el.style.backgroundColor = 'rgb(43, 108, 176)';
    boxes.set(el, box);
    el.getBoundingClientRect = () => {
      const [x, y, w, h] = boxes.get(el)!;
      return {x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON: () => ({})} as DOMRect;
    };
    document.body.appendChild(el);
    return el;
  }
  /** One read of the page in the CURRENT frame window. */
  const read = (cfg = CFG): MotionObservation | null => {
    const v = motionReader(cfg);
    samples.push({t: clock, v, doc: 'd'});
    return v;
  };
  /** The next frame, and its read. */
  const frame = (cfg = CFG): MotionObservation | null => {
    clock += FRAME;
    return read(cfg);
  };
  /** The product MOVES the element by a write of its own (an inline geometry write, as a tween makes) to this box. */
  const moveItself = (el: HTMLElement, box: Box) => {
    boxes.set(el, box);
    el.style.left = `${box[0]}px`;
  };
  /** LAYOUT moves the element: its box is another, and nothing was written on it. */
  const displace = (el: HTMLElement, box: Box) => boxes.set(el, box);
  /** Frames until the element stands under the watch (bounded: the config lets a mover go after three still frames). */
  const untilWatched = (el: HTMLElement, cfg = CFG) => {
    for (let i = 0; i < 12; i++) {
      if (Array.from(state()?.rest.values() ?? []).some((r) => r.el === el)) {
        return;
      }
      frame(cfg);
    }
    throw new Error('the mover never went under the watch');
  };
  /** A mover that made a motion of its own and then stood until the watch has it. */
  const standing = (name: string, box: Box, cfg = CFG): HTMLElement => {
    const el = card(name, [box[0] - 10, box[1], box[2], box[3]]);
    moveItself(el, [box[0] - 10, box[1], box[2], box[3]]);
    frame(cfg);
    moveItself(el, box);
    frame(cfg);
    untilWatched(el, cfg);
    return el;
  };
  const verdict = () => judgeMotion(foldMotion(samples), motionRuleFor(1920));

  it('a mover is followed from its own write; standing, it leaves the full read for the watch — never out of sight', () => {
    const el = card('mover', [100, 100, 320, 448]);
    expect(read(), 'armed on a page that stands (a write made BEFORE the witness is armed is not its to see)').to.equal(null);
    moveItself(el, [100, 100, 320, 448]);
    const first = frame();
    expect(first?.n?.map((n) => n[1]), 'named once').to.deep.equal(['div.mover']);
    expect(first?.m?.map((m) => m.slice(1, 5)), 'its pose').to.deep.equal([[100, 100, 320, 448]]);
    untilWatched(el);
    expect(state()!.live.size, 'no longer read in full').to.equal(0);
    expect(state()!.rest.size, 'watched').to.equal(1);
    expect(frame(), 'a page that stands writes nothing').to.equal(null);
  });

  it('AN INSTRUMENT\'S READING IS NO MOTION: a running animation on a `data-motion-instrument` element (a lifetime bar) is not followed — the same animation on any other element is', () => {
    const bar = card('con-notif__progress', [100, 100, 320, 4]);
    bar.setAttribute('data-motion-instrument', '');
    const panel = card('con-notif', [100, 40, 320, 120]);
    const running = (target: Element) => ({playState: 'running', effect: {target, getComputedTiming: () => ({iterations: 1})}});
    const doc = document as unknown as {getAnimations?: () => Array<unknown>};
    doc.getAnimations = () => [running(bar)];
    try {
      read();
      frame();
      expect(state()!.live.size, 'the lifetime bar shrinks — and the screen is not moving for it').to.equal(0);
      doc.getAnimations = () => [running(bar), running(panel)];
      frame();
      expect(Array.from(state()!.live.values()).map((l) => l.el), 'CONTROL: the card itself sliding in is followed').to.deep.equal([panel]);
    } finally {
      delete doc.getAnimations;
    }
  });

  it('CONTROL: DISPLACED while it stood — the reader says where it stood the frame BEFORE, then where it is; the judge names a shift at THAT frame', () => {
    const el = standing('card', [100, 500, 320, 448]);
    frame();
    frame();
    displace(el, [100, 400, 320, 448]);
    const seen = frame()!;
    expect(seen.p, 'where it stood').to.have.length(1);
    const [, f, ft, x, y, w, h, , own] = seen.p![0];
    expect([x, y, w, h], 'the box it stood in').to.deep.equal([100, 500, 320, 448]);
    expect(f, 'a look of the frame before').to.equal(seen.f - 1);
    expect(seen.ft - ft, 'one frame apart on the frame clock').to.be.closeTo(FRAME, 0.11);
    expect(own, 'nothing of its own moved it').to.equal(0);
    expect(seen.m?.map((m) => m.slice(1, 5)), 'its new pose, in the same observation').to.deep.equal([[100, 400, 320, 448]]);
    expect(state()!.live.size, 'read in full again').to.equal(1);
    frame();
    frame();
    expect(verdict().findings.map((x) => [x.kind, x.f, x.px]), 'a shift, at the frame it happened').to.deep.equal([['shift', seen.f, 100]]);
  });

  it('the same step by a motion of its OWN is said as its own (and is the jump law\'s) — never «displaced»', () => {
    const el = standing('card', [100, 500, 320, 448]);
    frame();
    moveItself(el, [300, 500, 320, 448]);
    const seen = frame()!;
    expect(seen.p?.map((p) => [p[3], p[4], p[8]]), 'it stood at 100,500 — and moves itself').to.deep.equal([[100, 500, 1]]);
    expect(seen.p![0][1], 'a look of the frame before').to.equal(seen.f - 1);
    frame();
    expect(verdict().findings.map((x) => [x.kind, x.px])).to.deep.equal([['jump', 200]]);
  });

  it('CARRIED by a neighbour\'s glide it is followed frame by frame from the first step — and nothing is named', () => {
    const el = standing('card', [100, 500, 320, 448]);
    frame();
    const glide = Array.from({length: 12}, (_, i) => Math.round(96 * (1 - Math.pow(1 - (i + 1) / 12, 3)) * 10) / 10);
    const poses: Array<number> = [];
    for (const d of glide) {
      displace(el, [100, 500 + d, 320, 448]);
      const seen = frame()!;
      poses.push(seen.m![0][2]);
    }
    frame();
    expect(poses, 'every frame of the ride was read').to.deep.equal(glide.map((d) => Math.round((500 + d) * 10) / 10));
    expect(verdict().findings, 'a ride is no shift').to.deep.equal([]);
  });

  it('THE STALE POSE (the error this replaces): displaced at one frame, woken by its own motion much later — the shift is named at the frame it HAPPENED, nothing at the later one', () => {
    const el = standing('card', [100, 500, 320, 448]);
    frame();
    displace(el, [100, 400, 320, 448]);
    const moved = frame()!;
    for (let i = 0; i < 20; i++) {
      frame();
    }
    // Twenty frames later the product touches the card itself (a pick: a write of its own, the box unchanged).
    el.style.top = '1px';
    const touched = frame()!;
    expect(touched.p?.map((p) => [p[3], p[4], p[8]]), 'it stood where the page had put it — and moves itself now').to.deep.equal([[100, 400, 1]]);
    frame();
    expect(touched.f - moved.f, 'the touch came much later').to.be.greaterThan(15);
    expect(verdict().findings.map((x) => [x.kind, x.f]), 'named once, at the frame the page moved').to.deep.equal([['shift', moved.f]]);
  });

  it('HIDDEN while it stood: the watch says it stopped looking (once); shown elsewhere is no step — and a later displacement is read from where it was SHOWN', () => {
    const el = standing('card', [100, 500, 320, 448]);
    frame();
    displace(el, [0, 0, 0, 0]);
    const hid = frame()!;
    expect(hid.q, 'the watch ended').to.have.length(1);
    expect(frame(), 'said once').to.equal(null);
    displace(el, [900, 200, 320, 448]);
    expect(frame(), 'shown elsewhere: nothing to say (it stands there from now)').to.equal(null);
    frame();
    displace(el, [900, 212, 320, 448]);
    const seen = frame()!;
    expect(seen.p?.map((p) => [p[3], p[4], p[8]]), 'it stood where it was shown').to.deep.equal([[900, 200, 0]]);
    frame();
    expect(verdict().findings.map((x) => [x.kind, x.px]), 'the 12 px — never the 800 px nobody looked across').to.deep.equal([['shift', 12]]);
  });

  it('PAST THE CAP the oldest is let go — and that is said, so no step is read to its next pose', () => {
    const cfg: MotionWitnessConfig = {...CFG, maxRest: 1};
    const old = standing('old', [100, 500, 320, 448], cfg);
    const let_go: Array<number> = [];
    const young = card('young', [600, 500, 320, 448]);
    moveItself(young, [600, 500, 320, 448]);
    for (let i = 0; i < 8; i++) {
      let_go.push(...(frame(cfg)?.q ?? []));
    }
    expect(Array.from(state()!.rest.values()).map((r) => r.el.className), 'the watch holds the younger one').to.deep.equal(['young']);
    expect(let_go, 'the older one was let go, said once').to.have.length(1);
    displace(old, [100, 100, 320, 448]);
    frame(cfg);
    moveItself(old, [100, 100, 320, 448]);
    frame(cfg);
    frame(cfg);
    expect(judgeMotion(foldMotion(samples), motionRuleFor(1920)).findings, 'nobody looked: no jump of 400 px').to.deep.equal([]);
  });

  it('TWO READS OF ONE FRAME: woken in the second, where it stood is still stamped with the frame BEFORE', () => {
    const el = standing('card', [100, 500, 320, 448]);
    frame();
    expect(frame(), 'the first read of this frame window: all stands').to.equal(null);
    moveItself(el, [300, 500, 320, 448]);
    const seen = read()!; // the same frame window: the clock did not move
    expect(seen.p![0][1], 'the frame before this window').to.equal(seen.f - 1);
    expect(seen.ft - seen.p![0][2], 'a frame apart').to.be.closeTo(FRAME, 0.11);
    const folded = foldMotion(samples).tracks[0].poses;
    expect(folded[folded.length - 2].stood, 'the pose it stood in survives the fold of the frame').to.equal('moved');
  });

  it('ASLEEP under the caller\'s veil everything is let go — and the first observation after says so for every mover', () => {
    const cfg: MotionWitnessConfig = {...CFG, dormantWhile: '.veil'};
    const el = standing('card', [100, 500, 320, 448], cfg);
    const veil = card('veil', [0, 0, 10, 10]);
    expect(frame(cfg), 'asleep').to.equal(null);
    displace(el, [100, 100, 320, 448]);
    frame(cfg);
    veil.remove();
    const woke = frame(cfg);
    expect(woke?.q, 'nobody looked from here').to.have.length(1);
    moveItself(el, [100, 100, 320, 448]);
    frame(cfg);
    frame(cfg);
    expect(judgeMotion(foldMotion(samples), motionRuleFor(1920)).findings, 'no step across the sleep').to.deep.equal([]);
  });

  // ── A HOLDER THAT PAINTS NOTHING IS NOT SEEN — a mover is read by its paint, never by its box ──
  // (A slot whose card is held keeps a laid-out box and shows nothing: read by its box it was «seen» until its own
  // cut, and the copy that had long taken the place of its CARD was named a missed hand-over of the slot.)

  /** A holder: a box with no ground, no edge and no text of its own. */
  const holder = (name: string, box: Box): HTMLElement => {
    const el = card(name, box);
    el.style.backgroundColor = '';
    return el;
  };
  const watchedBoxes = (): Array<unknown> => Array.from(state()!.rest.values()).map((r) => (r as unknown as {box?: unknown}).box);

  it('an EMPTY holder is read unpainted: its pose is written with the mark off, and the watch holds no box for it', () => {
    const el = holder('slot', [100, 500, 320, 448]);
    read();
    moveItself(el, [100, 500, 320, 448]);
    const first = frame()!;
    expect(first.m?.map((m) => [m[1], m[2], m[6]]), 'where it is — and that nothing of it is painted').to.deep.equal([[100, 500, 0]]);
    for (let i = 0; i < 6; i++) {
      frame();
    }
    expect(watchedBoxes(), 'under the watch with no box to vouch for').to.deep.equal([undefined]);
    // Displaced while it shows nothing: there is no step to read.
    displace(el, [100, 100, 320, 448]);
    frame();
    frame();
    expect(verdict().findings, 'nothing was seen to move').to.deep.equal([]);
  });

  it('a holder with a card IN it is seen by that card — and stops being seen the frame the card is taken out', () => {
    const el = holder('slot', [100, 500, 320, 448]);
    const inside = document.createElement('div');
    el.appendChild(inside);
    read();
    moveItself(el, [100, 500, 320, 448]);
    expect(frame()!.m?.map((m) => m[6]), 'painted: its card shows').to.deep.equal([1]);
    untilWatched(el);
    expect(watchedBoxes(), 'the watch holds its box').to.deep.equal([[100, 500, 320, 448]]);
    // The card is taken out of it (held under a copy elsewhere): the holder stands where it stood and shows nothing.
    inside.remove();
    const gone = frame()!;
    expect(gone.q, 'the watch says it stopped looking — once').to.have.length(1);
    expect(frame(), 'said once').to.equal(null);
    expect(verdict().findings, 'a holder that went hollow was not cut: the picture that left was its card').to.deep.equal([]);
  });

  // ── A HOLDER IS CUT WHERE ITS PICTURE WAS — the cut’s question is asked of the paint box, not of the holder’s box ──

  /** A holder with a card in it standing LIFTED `lift` px off the holder’s own box — the card nobody writes. */
  const lifted = (box: Box, lift: number): {slot: HTMLElement, inside: HTMLElement} => {
    const slot = holder('slot', box);
    const inside = card('inside', [box[0], box[1] - lift, box[2], box[3]]);
    slot.appendChild(inside);
    return {slot, inside};
  };
  /** The holder is hidden WITH its card, and a copy is shown at `at` — one task. */
  const handOver = (pair: {slot: HTMLElement, inside: HTMLElement}, at: Box): void => {
    displace(pair.slot, [0, 0, 0, 0]);
    displace(pair.inside, [0, 0, 0, 0]);
    card('copy', at);
  };

  it('the copy shown over the lifted CARD takes the picture where it stood: no hand-over is missed', () => {
    const pair = lifted([100, 500, 320, 448], 12);
    read();
    moveItself(pair.slot, [100, 500, 320, 448]);
    frame();
    handOver(pair, [100, 488, 320, 448]);
    const cutFrame = frame()!;
    expect(cutFrame.h?.map((h) => h.from), 'the question is asked of the picture’s box').to.deep.equal([[100, 488, 320, 448]]);
    frame();
    expect(verdict().findings).to.deep.equal([]);
  });

  it('CONTROL: the copy shown over the holder’s BOX stands off the picture that was there — a missed hand-over, by the lift', () => {
    const pair = lifted([100, 500, 320, 448], 12);
    read();
    moveItself(pair.slot, [100, 500, 320, 448]);
    frame();
    handOver(pair, [100, 500, 320, 448]);
    frame();
    frame();
    expect(verdict().findings.map((x) => [x.kind, x.px, x.sig]), 'named on the holder').to.deep.equal([['handoff', 12, 'div.slot']]);
  });

  it('a card that is itself a mover asks for itself: its holder does not ask the same question twice', () => {
    const pair = lifted([100, 500, 320, 448], 12);
    read();
    moveItself(pair.slot, [100, 500, 320, 448]);
    moveItself(pair.inside, [100, 488, 320, 448]);
    frame();
    handOver(pair, [100, 500, 320, 448]);
    frame();
    frame();
    expect(verdict().findings.map((x) => [x.kind, x.px, x.sig]), 'one miss, named once — on the card').to.deep.equal([['handoff', 12, 'div.inside']]);
  });

  /*
   * A MOVER THAT CHANGED ITS WORDS IS ANOTHER PICTURE. The start's status chip — right-aligned — said other words and
   * had another left edge (229.6 ↔ 364.7 px wide, its right edge still): thirty «hops» in one spec, and nothing had
   * travelled. The words of a text LEAF are kept with it; other words at the frame its box changed, and the witness
   * says it stopped looking. The same words in another place stay a step.
   */
  describe('a pose taken in the frame a mover APPEARS is as faint as it appeared', () => {
    // A panel that materializes (opacity 0 → 1, a hair of scale) shows its children at an opacity nobody can see; a
    // frame later they are elsewhere and plain to see. The standing pose is written when the mover is woken — a frame
    // AFTER the pose — and its opacity was read then: the start pose was «seen», and the child was a shift.
    // (The PANEL's opacity, as the product fades it: an ancestor's — the card itself is written by nobody. The page's
    // body stands for the panel here; the reader multiplies the opacities up the tree.)
    const fade = (value: string) => {
      document.body.style.opacity = value;
    };
    afterEach(() => {
      document.body.style.opacity = '';
    });
    /** A watched card, hidden, then shown at `shownAt` in a start pose, then — the next frame — plain and elsewhere. */
    const materialize = (shownAt: string): HTMLElement => {
      const el = standing('card', [100, 500, 320, 448]);
      frame();
      displace(el, [0, 0, 0, 0]);
      expect(frame()!.q, 'hidden: the watch ended').to.have.length(1);
      fade(shownAt);
      displace(el, [904, 206, 312, 436]);
      const shown = frame(); // (the panel's own write may be said; of the CARD nothing is — it stands there from now)
      expect(shown?.p ?? [], 'no standing pose is written for a card that was hidden').to.deep.equal([]);
      fade('0.9');
      displace(el, [900, 200, 320, 448]);
      return el;
    };

    it('shown at 0.02 and plain a frame later: where it stood is written at the opacity it was SHOWN with — and no shift is read off a pose nobody saw', () => {
      materialize('0.02');
      const woken = frame()!;
      expect(woken.p?.map((p) => [p[3], p[4], p[7], p[8]]), 'the start pose, as faint as it was').to.deep.equal([[904, 206, 0.02, 0]]);
      frame();
      frame();
      expect(verdict().findings.map((x) => [x.kind, x.px])).to.deep.equal([]);
    });

    it('CONTROL — shown PLAIN and displaced a frame later is the shift it always was', () => {
      materialize('1');
      const woken = frame()!;
      expect(woken.p?.map((p) => [p[3], p[4], p[7]])).to.deep.equal([[904, 206, 0.9]]);
      frame();
      frame();
      expect(verdict().findings.map((x) => x.kind)).to.deep.equal(['shift']);
    });

    it('once it has STOOD a look more, its opacity is read when it moves — as ever (a fade in place is not remembered against it)', () => {
      const el = standing('card', [100, 500, 320, 448]);
      frame();
      displace(el, [0, 0, 0, 0]);
      frame();
      fade('0.02');
      displace(el, [904, 206, 312, 436]);
      frame();
      fade('1');
      frame(); // it stands, now plain — the appearance's faintness is let go
      frame();
      displace(el, [904, 226, 312, 436]);
      const woken = frame()!;
      expect(woken.p?.map((p) => [p[3], p[4], p[7]])).to.deep.equal([[904, 206, 1]]);
      frame();
      frame();
      expect(verdict().findings.map((x) => [x.kind, x.px])).to.deep.equal([['shift', 20]]);
    });
  });

  describe('a mover that changed its words is another picture', () => {
    /** A text chip — a leaf — that made a motion of its own and stands under the watch with these words. */
    const chip = (words: string, box: Box): HTMLElement => {
      const el = standing('chip', box);
      el.textContent = words;
      frame();
      untilWatched(el);
      frame();
      return el;
    };

    it('the SAME words in another place are a step — the jump it always was', () => {
      const el = chip('Выбрано', [100, 500, 320, 448]);
      moveItself(el, [300, 500, 320, 448]);
      const seen = frame()!;
      expect(seen.p?.map((p) => [p[3], p[4], p[8]]), 'it stood there — and moves itself').to.deep.equal([[100, 500, 1]]);
      frame();
      expect(verdict().findings.map((x) => [x.kind, x.px])).to.deep.equal([['jump', 200]]);
    });

    it('OTHER words at the frame its box changed (layout moved its edge): nobody looked — no «it stood», no finding', () => {
      const el = chip('Выбрано', [100, 500, 320, 448]);
      el.textContent = 'Можно выбрать: 2 из 3';
      displace(el, [-35, 500, 455, 448]); // right-aligned: the right edge stands at 420, the label is 135 px longer
      const seen = frame()!;
      expect(seen.p, 'no «it stood in that box»').to.equal(undefined);
      expect(seen.q, 'the witness says it stopped looking').to.have.length(1);
      frame();
      expect(verdict().findings).to.deep.equal([]);
    });

    it('…and by a write of its own in the same frame: the same word', () => {
      const el = chip('Выбрано', [100, 500, 320, 448]);
      el.textContent = 'Можно выбрать: 2 из 3';
      moveItself(el, [-35, 500, 455, 448]);
      const seen = frame()!;
      expect(seen.p).to.equal(undefined);
      expect(seen.q).to.have.length(1);
      frame();
      expect(verdict().findings).to.deep.equal([]);
    });

    it('a mover in motion that is re-worded mid-way starts a new stretch at that frame', () => {
      const el = card('chip', [100, 500, 320, 448]);
      el.textContent = 'Выбрано';
      read();
      moveItself(el, [100, 500, 320, 448]);
      frame();
      moveItself(el, [102, 500, 320, 448]);
      frame();
      el.textContent = 'Можно выбрать: 2 из 3';
      moveItself(el, [-33, 500, 455, 448]);
      const seen = frame()!;
      expect(seen.q, 'another picture: said before its pose').to.have.length(1);
      frame();
      expect(verdict().findings).to.deep.equal([]);
    });

    it('words that changed where it STOOD are the picture it is now — a later move with them is a step', () => {
      const el = chip('Выбрано', [100, 500, 320, 448]);
      el.textContent = 'Готово';
      frame();
      frame();
      moveItself(el, [300, 500, 320, 448]);
      frame();
      frame();
      expect(verdict().findings.map((x) => [x.kind, x.px])).to.deep.equal([['jump', 200]]);
    });

    it('only a LEAF: a holder whose child says other words is read by its box, as before', () => {
      const el = standing('holder', [100, 500, 320, 448]);
      const inner = document.createElement('span');
      inner.textContent = 'Выбрано';
      el.appendChild(inner);
      frame();
      untilWatched(el);
      frame();
      inner.textContent = 'Можно выбрать: 2 из 3';
      moveItself(el, [300, 500, 320, 448]);
      frame();
      frame();
      expect(verdict().findings.map((x) => [x.kind, x.px])).to.deep.equal([['jump', 200]]);
    });
  });
});
