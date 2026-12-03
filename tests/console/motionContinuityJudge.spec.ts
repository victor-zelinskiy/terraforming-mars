import {expect} from 'chai';
import {
  edgeStep, foldMotion, judgeMotion, MotionObservation, MotionPoseTuple, motionRuleFor, phaseWindow, trackLine,
} from '../e2e/motionContinuityJudge';

/**
 * The pure half of the motion-continuity witness (`tests/e2e/motionContinuity.ts`): what «a jump», «a handoff that
 * misses», «a landed object that moves» and «not measured» MEAN is decided here, once, and pinned — the page half only
 * feeds it poses. Every law has its planted control: a guard that finds nothing proves nothing.
 */
describe('e2e motion-continuity judge', () => {
  const DOC = 'd';
  const FHD = motionRuleFor(1920);
  const FRAME = 16.7;

  /** A recording of ONE mover (id 1) from a list of x positions, one per frame (`null` — the mover stood that frame). */
  const flight = (xs: ReadonlyArray<number | null>, opts: {frameMs?: number | ((i: number) => number), y?: number, o?: number, painted?: 0 | 1} = {}) => {
    const samples: Array<{t: number, v: MotionObservation | null, doc: string}> = [];
    let ft = 1000;
    xs.forEach((x, i) => {
      ft += typeof opts.frameMs === 'function' ? opts.frameMs(i) : (opts.frameMs ?? FRAME);
      if (x === null) {
        return;
      }
      const pose: MotionPoseTuple = [1, x, opts.y ?? 100, 320, 448, opts.o ?? 1, opts.painted ?? 1];
      samples.push({t: ft, doc: DOC, v: {f: i + 1, ft, m: [pose], ...(i === 0 ? {n: [[1, 'div.proxy', 'card=Mohole']], vp: [1920, 1080]} : {})} as MotionObservation});
    });
    return samples;
  };
  const easeOut = (n: number, span: number, from = 0): Array<number> =>
    Array.from({length: n}, (_, i) => Math.round((from + span * (1 - Math.pow(1 - (i + 1) / n, 3))) * 10) / 10);
  const kinds = (samples: ReturnType<typeof flight>, rule = FHD) => judgeMotion(foldMotion(samples), rule).findings.map((f) => f.kind);

  describe('the rule grows with the raster', () => {
    it('2 px of a 1920-wide frame is 4 px of a 3840-wide one; a jump is twice a handoff', () => {
      expect(motionRuleFor(1920).handoffTolPx).to.equal(2);
      expect(motionRuleFor(3840).handoffTolPx).to.equal(4);
      expect(motionRuleFor(1280).handoffTolPx).to.equal(2);
      expect(motionRuleFor(3840).jumpMinPx).to.equal(8);
    });
  });

  describe('the fold', () => {
    it('several samples of one frame collapse to the last — a state between two writes is never painted', () => {
      const record = foldMotion([
        {t: 1, doc: DOC, v: {f: 5, ft: 80, n: [[1, 'div.proxy', '']], m: [[1, 10, 10, 320, 448, 1, 1]]}},
        {t: 2, doc: DOC, v: {f: 5, ft: 80, m: [[1, 400, 10, 320, 448, 1, 1]]}},
        {t: 3, doc: DOC, v: {f: 6, ft: 96, m: [[1, 410, 10, 320, 448, 1, 1]]}},
      ]);
      expect(record.tracks).to.have.length(1);
      expect(record.tracks[0].poses.map((p) => [p.f, p.x])).to.deep.equal([[5, 400], [6, 410]]);
    });

    it('two documents of one recording never share a track; marks bound a phase', () => {
      const record = foldMotion([
        {t: 1, doc: 'a', v: {f: 1, ft: 16, n: [[1, 'div.x', '']], m: [[1, 0, 0, 100, 100, 1, 1]], k: ['one']}},
        {t: 2, doc: 'b', v: {f: 1, ft: 16, n: [[1, 'div.y', '']], m: [[1, 0, 0, 100, 100, 1, 1]]}},
        {t: 3, doc: 'b', v: {f: 9, ft: 150, k: ['two']}},
      ]);
      expect(record.tracks.map((t) => t.key)).to.deep.equal(['a:1', 'b:1']);
      expect(phaseWindow(record, 'one')).to.deep.equal({from: 1, to: 9});
      expect(phaseWindow(record, 'two')).to.deep.equal({from: 9, to: Infinity});
      expect(phaseWindow(record, 'three')).to.equal(undefined);
    });

    it('a null sample (nothing changed) is nothing', () => {
      expect(foldMotion([{t: 1, doc: DOC, v: null}]).tracks).to.deep.equal([]);
    });
  });

  describe('a JUMP — one frame faster than both its neighbours', () => {
    it('a flight that eases to its end is silent', () => {
      expect(kinds(flight(easeOut(36, 600)))).to.deep.equal([]);
    });

    it('CONTROL: a flight that eases 12 px short and covers them in its last frame is a jump', () => {
      const xs = easeOut(35, 588);
      const verdict = judgeMotion(foldMotion(flight([...xs, 600])), FHD);
      expect(verdict.findings.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['jump', 'motion/jump/div.proxy', 12]]);
      expect(verdict.findings[0].label).to.equal('card=Mohole');
    });

    it('CONTROL: an object that changes place in one frame with no motion at all is a jump', () => {
      expect(kinds(flight([100, null, null, null, 160, null, null]))).to.deep.equal(['jump']);
    });

    it('the first step of an ease-out is its fastest and is not a jump; the last step of an ease-in is not one either', () => {
      expect(kinds(flight([0, ...easeOut(30, 600)]))).to.deep.equal([]);
      const easeIn = Array.from({length: 30}, (_, i) => Math.round(600 * Math.pow((i + 1) / 30, 3) * 10) / 10);
      expect(kinds(flight([0, ...easeIn, null, null, null]))).to.deep.equal([]);
    });

    it('a snap under the visible size is not named (a rounding step is not a defect)', () => {
      expect(kinds(flight([...easeOut(35, 597), 600]))).to.deep.equal([]);
    });

    it('a move nobody watched is not a jump — hidden, or under the seen opacity', () => {
      expect(kinds(flight([100, null, null, 700, null], {painted: 0}))).to.deep.equal([]);
      expect(kinds(flight([100, null, null, 700, null], {o: 0.1}))).to.deep.equal([]);
    });

    it('a STARVED frame is «not measured», never a verdict — and it is counted', () => {
      const xs = [...easeOut(35, 588), 600];
      const verdict = judgeMotion(foldMotion(flight(xs, {frameMs: 220})), FHD);
      expect(verdict.findings).to.deep.equal([]);
      expect(verdict.unmeasured).to.be.greaterThan(0);
    });

    it('one long frame in a healthy flight hides no jump elsewhere and invents none', () => {
      // Frame 12 took 300 ms: the flight carried on by its clock (a longer step over a longer frame — the same speed).
      const n = 36;
      let t = 0;
      const xs: Array<number> = [];
      const frameMs = (i: number) => (i === 12 ? 300 : FRAME);
      for (let i = 0; i < n; i++) {
        t += frameMs(i);
        xs.push(Math.round(600 * (1 - Math.pow(1 - Math.min(1, t / (n * FRAME + 283.3)), 3)) * 10) / 10);
      }
      expect(kinds(flight(xs, {frameMs}))).to.deep.equal([]);
    });

    it('a smooth ease read on a page that alternates 16 ms and 33 ms frames is not a jump (the first product run, 2026-12-03)', () => {
      // The queue card's re-centre at TV 4K as it was recorded: its steps and the frame times they were stamped with —
      // by a stamp that lagged a frame (the long frame's step stands beside the SHORT frame's time: the witness's own
      // error, fixed since). Kept as the shape «longer but not faster / faster but not longer is no jump».
      const steps: Array<[number, number]> = [[38.3, 16.7], [70.9, 16.7], [30.5, 33.3], [26.2, 16.7], [22.1, 16.7], [33.9, 16.6], [12.8, 33.3], [19.3, 16.7], [7.1, 33.4],
        [5.8, 16.6], [8.4, 16.7], [2.8, 33.3], [3.6, 16.7], [1.0, 33.3], [0.4, 16.7]];
      let x = 2451.1;
      const xs = [x, ...steps.map(([d]) => (x -= d))];
      const frames = [16.7, ...steps.map(([, dt]) => dt)];
      const samples = flight(xs.map((v) => Math.round(v * 10) / 10), {frameMs: (i) => frames[i]});
      expect(judgeMotion(foldMotion(samples), motionRuleFor(3840)).findings).to.deep.equal([]);
      // …and a real hop on the same uneven page is still one: 2 px steps, then 24 px in a frame, then rest.
      const hop = flight([100, 102, 104, 128, null, null], {frameMs: (i) => (i % 2 === 0 ? 16.7 : 33.3)});
      expect(judgeMotion(foldMotion(hop), FHD).findings.map((f) => f.kind)).to.deep.equal(['jump']);
    });

    it('a resize is a move of its edges: a scale that snaps is a jump too', () => {
      const samples: Array<{t: number, v: MotionObservation | null, doc: string}> = [];
      const widths = [...easeOut(20, 60, 200), 280];
      widths.forEach((w, i) => samples.push({t: i, doc: DOC, v: {f: i + 1, ft: 1000 + i * FRAME, m: [[1, 500 - w / 2, 100, w, w * 1.4, 1, 1]], ...(i === 0 ? {n: [[1, 'div.card', '']]} : {})} as MotionObservation}));
      expect(judgeMotion(foldMotion(samples), FHD).findings.map((f) => f.kind)).to.deep.equal(['jump']);
    });
  });

  describe('a HANDOFF — the mover\'s last written box against what took its place', () => {
    const handoff = (at: [number, number, number, number] | undefined, later: Array<[number, number]> = []) => {
      const samples = flight(easeOut(20, 600));
      const f = 30;
      samples.push({t: 0, doc: DOC, v: {
        f, ft: 1000 + f * FRAME,
        n: [[2, 'div.real', 'played-key=Mohole']],
        m: at === undefined ? [[1, 600, 100, 320, 448, 1, 0]] : [[1, 600, 100, 320, 448, 1, 0], [2, at[0], at[1], at[2], at[3], 1, 1]],
        h: [at === undefined ? {of: 1, to: 0, from: [600, 100, 320, 448], o: 1, by: 'hidden'} : {of: 1, to: 2, from: [600, 100, 320, 448], o: 1, at, iou: 0.95, by: 'hidden'}],
      }});
      for (const [df, x] of later) {
        samples.push({t: 0, doc: DOC, v: {f: f + df, ft: 1000 + (f + df) * FRAME, m: [[2, x, at![1], at![2], at![3], 1, 1]]}});
      }
      return samples;
    };

    it('the real one exactly under the flight\'s end is silent', () => {
      expect(kinds(handoff([600, 100, 320, 448]))).to.deep.equal([]);
      expect(kinds(handoff([601.5, 100, 320, 448]))).to.deep.equal([]);
    });

    it('CONTROL: the real one 9 px off the flight\'s end is a handoff that misses — on any frame rate', () => {
      const verdict = judgeMotion(foldMotion(handoff([609, 100, 320, 448])), FHD);
      expect(verdict.findings.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['handoff', 'motion/handoff/div.proxy', 9]]);
      expect(verdict.findings[0].detail).to.contain('dx 9');
    });

    it('CONTROL: a real one of another SIZE is a handoff that misses (the far edge moved)', () => {
      expect(judgeMotion(foldMotion(handoff([600, 100, 308, 431.2])), FHD).findings.map((f) => [f.kind, f.px])).to.deep.equal([['handoff', 16.8]]);
    });

    it('CONTROL: a receiver that moves after it took over is a settle — ONE finding (the jump law saw the same step); one that stands is silent', () => {
      expect(kinds(handoff([600, 100, 320, 448], [[2, 606]]))).to.deep.equal(['settle']);
      expect(kinds(handoff([600, 100, 320, 448], [[2, 601]]))).to.deep.equal([]);
    });

    it('a receiver that DEPARTS is a flight born on the place, never a settle (a proxy born over its source, then flown)', () => {
      // The cut source's «receiver» is the proxy standing exactly over it; two frames later it is half a screen away.
      const born = handoff([600, 100, 320, 448], [[1, 640], [2, 720], [3, 860]]);
      expect(judgeMotion(foldMotion(born), FHD).findings.map((f) => f.kind)).to.not.include('settle');
      // …while a nudge of a few pixels within the place still is one.
      expect(kinds(handoff([600, 100, 320, 448], [[2, 606]]))).to.deep.equal(['settle']);
    });

    it('a receiver that moves long after the landing is another story (the next scene), never a settle', () => {
      // (That it changed place in one frame is the jump law's to say — the same law as for any other object.)
      expect(kinds(handoff([600, 100, 320, 448], [[FHD.settleFrames + 1, 900]]))).to.deep.equal(['jump']);
    });

    it('CONTROL: a painted mover cut with nothing in its place is a vanish; a small or faded one left by its own motion', () => {
      expect(kinds(handoff(undefined))).to.deep.equal(['vanish']);
      const faded = handoff(undefined);
      faded[faded.length - 1].v!.h![0].o = 0.2;
      expect(kinds(faded)).to.deep.equal([]);
      const small = handoff(undefined);
      small[small.length - 1].v!.h![0].from = [600, 100, 40, 40];
      expect(kinds(small)).to.deep.equal([]);
    });
  });

  describe('a phase is judged by its own frames', () => {
    it('a finding outside the window is another phase\'s', () => {
      const record = foldMotion(flight([...easeOut(35, 588), 600]));
      expect(judgeMotion(record, FHD, {from: 1, to: 30}).findings).to.deep.equal([]);
      expect(judgeMotion(record, FHD, {from: 30, to: 99}).findings.map((f) => f.kind)).to.deep.equal(['jump']);
    });
  });

  describe('the helpers', () => {
    it('edgeStep is the farthest edge', () => {
      expect(edgeStep({x: 0, y: 0, w: 100, h: 100}, {x: 3, y: 0, w: 100, h: 100})).to.equal(3);
      expect(edgeStep({x: 0, y: 0, w: 100, h: 100}, {x: 0, y: 0, w: 110, h: 100})).to.equal(10);
      expect(edgeStep({x: 0, y: 0, w: 100, h: 100}, {x: -5, y: 0, w: 110, h: 100})).to.equal(5);
    });

    it('a track reads as one line', () => {
      const line = trackLine(foldMotion(flight(easeOut(10, 600))).tracks[0]);
      expect(line).to.contain('div.proxy').and.to.contain('card=Mohole').and.to.contain('10 painted');
    });
  });
});
