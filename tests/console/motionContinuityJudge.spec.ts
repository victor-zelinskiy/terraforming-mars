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
  const flight = (xs: ReadonlyArray<number | null>, opts: {frameMs?: number | ((i: number) => number), y?: number, o?: number, painted?: 0 | 1, stamped?: boolean} = {}) => {
    const samples: Array<{t: number, v: MotionObservation | null, doc: string}> = [];
    let ft = 1000;
    let earlier = ft;
    xs.forEach((x, i) => {
      const before2 = earlier;
      const before = ft;
      earlier = ft;
      ft += typeof opts.frameMs === 'function' ? opts.frameMs(i) : (opts.frameMs ?? FRAME);
      if (x === null) {
        return;
      }
      const pose: MotionPoseTuple = [1, x, opts.y ?? 100, 320, 448, opts.o ?? 1, opts.painted ?? 1];
      // (`stamped` — the observation says when the frame before it was, as the page does since the kind «eaten».)
      samples.push({t: ft, doc: DOC, v: {f: i + 1, ft, ...(opts.stamped === true && i > 0 ? {pt: before} : {}), ...(opts.stamped === true && i > 1 ? {qt: before2} : {}), m: [pose], ...(i === 0 ? {n: [[1, 'div.proxy', 'card=Mohole']], vp: [1920, 1080]} : {})} as MotionObservation});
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

    it('a jump carries its RAW NUMBERS — the two frames, their times and the steps that followed (a first step that ate its own start reads off them)', () => {
      // A lift whose first painted frame is already most of the way: 60 px at once, then 6 · 5 · 4 px a frame.
      const verdict = judgeMotion(foldMotion(flight([100, 160, 166, 171, 175, null, null])), FHD);
      expect(verdict.findings.map((f) => [f.kind, f.f, f.px])).to.deep.equal([['jump', 2, 60]]);
      expect(verdict.findings[0].detail).to.contain('frames 1→2 at 1016.7→1033.4 ms').and.to.contain('then 6 px / 16.7 ms, 5 px / 16.7 ms, 4 px / 16.7 ms');
      // …and a hop with nothing after it says so.
      const hop = judgeMotion(foldMotion(flight([100, null, null, null, 160, null, null])), FHD);
      expect(hop.findings[0].detail).to.contain('frames 1→5').and.to.contain('then nothing');
    });

    it('a jump that is the mover\'s FIRST step says so — the class of «born, then flown»; a jump later on its way does not', () => {
      // The lift above: its first painted pose is the pose it was born in, and the very next one is most of the way.
      const [pop] = judgeMotion(foldMotion(flight([100, 160, 166, 171, 175, null, null])), FHD).findings;
      expect([pop.kind, pop.first], 'the first step the witness saw').to.deep.equal(['jump', true]);
      expect(pop.detail).to.contain('(the mover\'s first step)');
      // The snap at a flight's END is a jump of another class: the mover had long been on its way.
      const [snap] = judgeMotion(foldMotion(flight([...easeOut(35, 588), 600])), FHD).findings;
      expect([snap.kind, snap.first]).to.deep.equal(['jump', undefined]);
      expect(snap.detail).to.not.contain('first step');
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

  /*
   * A KICK — «creeping, and at speed one frame later» (2026-12-05): the played card's lift ended in a near stop and the
   * next frame the card flew. No jump — what follows is as fast. The rows are in px a frame at 1080p: a creep is at
   * most 4 px, a kick at least 6.
   */
  describe('a KICK — creeping, and at speed one frame later', () => {
    const kicks = (samples: ReturnType<typeof flight>) => judgeMotion(foldMotion(samples), FHD).findings.filter((f) => f.kind === 'kick');
    /** Positions from a list of per-frame steps. */
    const walk = (steps: ReadonlyArray<number>): Array<number> => steps.reduce<Array<number>>((xs, d) => [...xs, xs[xs.length - 1] + d], [0]);

    it('CONTROL: the launch as it was recorded — a creep of 1 px a frame, then 30 · 44 · 46 · 46 — is a kick, and says its numbers', () => {
      const found = kicks(flight(walk([1, 1, 1, 30, 44, 46, 46, 46])));
      expect(found.map((f) => [f.cls, f.px])).to.deep.equal([['motion/kick/div.proxy', 30]]);
      expect(found[0].detail).to.contain('after a creep of 1 px').and.to.contain('the speed ×30 in one frame').and.to.contain('65 % of its cruise');
      // …and it is not ALSO a jump: the motion goes on.
      expect(kinds(flight(walk([1, 1, 1, 30, 44, 46, 46, 46])))).to.deep.equal(['kick']);
    });

    it('the launch from rest — the same creep, then 6 · 14 · 26 · 40 · 46 — is silent', () => {
      expect(kinds(flight(walk([1, 1, 1, 6, 14, 26, 40, 46, 46])))).to.deep.equal([]);
    });

    it('a motion that RESTED and then starts at its top speed is an ease-out, never a kick — a press is answered at once', () => {
      // (stood three frames, then an ease-out of 300 px)
      expect(kinds(flight([0, null, null, null, ...easeOut(14, 300)]))).to.deep.equal([]);
      // …and so is one that only FADED on the spot before it left: a step of zero length is rest.
      const faded = flight([0, 0, 0, ...easeOut(14, 300)]);
      expect(judgeMotion(foldMotion(faded), FHD).findings.map((f) => f.kind)).to.deep.equal([]);
    });

    it('ONE motion sampled between two frames is not a kick: a rest, a short first step, then the long step of the same ease-out', () => {
      // (An ease-out that began late in its first frame: 3 px, then 18 · 13 · 5 · 1 — the first step out of a rest is no creep.)
      expect(kicks(flight([0, null, null, null, 3, 21, 34, 39, 40]))).to.deep.equal([]);
    });

    it('a step a float made is not a creep: a mover that stood within a quarter of a pixel (half at 4K) and then left was at REST', () => {
      expect(kicks(flight([0, 0, 1e-13, 2e-13, 30, 74, 120, 166, 212]))).to.deep.equal([]);
      expect(kicks(flight(walk([0.2, 0.2, 0.2, 30, 44, 46, 46, 46])))).to.deep.equal([]);
      // …and the floor grows with the raster: 0.4 px a frame is a creep at 1080p, and rest at 4K.
      const crept = flight(walk([0.4, 0.4, 0.4, 30, 44, 46, 46, 46]));
      expect(judgeMotion(foldMotion(crept), FHD).findings.map((f) => f.kind)).to.deep.equal(['kick']);
      expect(judgeMotion(foldMotion(crept), motionRuleFor(3840)).findings.map((f) => f.kind)).to.deep.equal([]);
    });

    it('a true jump stays a jump: a creep, one step of 100 px, and the creep again', () => {
      expect(kinds(flight(walk([1, 1, 1, 100, 1, 1, 1])))).to.deep.equal(['jump']);
    });

    it('a creep, one fast step and a slowing tail is the jump law\'s too — nothing goes ON at that speed', () => {
      expect(kinds(flight(walk([1, 1, 1, 30, 7, 5, 3, 1])))).to.deep.equal(['jump']);
    });

    it('an IMPULSE is not a kick: a creep, then a bump that decays at once — the motion does not go ON (and it is no jump: under threefold)', () => {
      // (A card's 1 % pulse after it arrived: 18 · 13 · 5 · 1 — the first census named a hundred of these.)
      expect(kinds(flight(walk([1, 1, 1, 18, 13, 5, 1, 0.5])))).to.deep.equal([]);
      // …and a two-frame resize that stops dead is not one either.
      expect(kicks(flight(walk([2, 2, 2, 60, 55, 2, 0.5, 0.5])))).to.deep.equal([]);
    });

    it('a step that only doubles a slow motion is no kick (×5 is the floor), nor is one under the size the eye catches', () => {
      expect(kicks(flight(walk([3, 3, 3, 12, 14, 15, 15])))).to.deep.equal([]);
      expect(kicks(flight(walk([0.5, 0.5, 0.5, 5, 6, 6, 6])))).to.deep.equal([]);
    });

    it('a kick needs its run: with fewer than two steps after it there is no cruise to lay it against', () => {
      expect(kicks(flight(walk([1, 1, 1, 30, 44])))).to.deep.equal([]);
    });

    it('nobody watched, or the frames were starved: not a kick', () => {
      expect(kicks(flight(walk([1, 1, 1, 30, 44, 46, 46, 46]), {o: 0.1}))).to.deep.equal([]);
      expect(kicks(flight(walk([1, 1, 1, 30, 44, 46, 46, 46]), {frameMs: 60}))).to.deep.equal([]);
    });
  });

  /*
   * EATEN — the one verdict of a starved frame. The docked hand's pack stepped back into its tray under every surface
   * that opened: its ride was built in the reaction of the press that MOUNTS the surface, the animation clock stood at
   * the tick before that 173 ms task, and 76 % of the ride was its first painted frame (a probe on the Steam Machine,
   * 2026-12-05). The witness named it only by an accident of its own arithmetic — a body that had stood twelve frames
   * unrecorded had its step divided by the MEAN of the gap, «in one frame (18 ms)»; a body the watch had taken (thirty
   * frames) was «not measured». A mover that STOOD and is far away at the end of a starved frame did not start a
   * motion the player could see: a motion born on its birth frame makes its first step one frame after a frame it
   * stood through.
   */
  describe('EATEN — a rest that ends at the end of a starved frame', () => {
    const MOUNT = 173;
    /** Three steps of its own (so the witness follows it), twelve frames standing, then `after` — the first of them at
     *  the end of a frame `first` ms long. */
    const stoodThen = (after: ReadonlyArray<number>, first = MOUNT) => {
      const xs: Array<number | null> = [0, 2, 4, ...Array.from({length: 12}, () => null), ...after];
      return flight(xs, {frameMs: (i) => (i === 15 ? first : FRAME), stamped: true});
    };
    const verdict = (samples: ReturnType<typeof flight>) => judgeMotion(foldMotion(samples), FHD);

    it('CONTROL: it stood, and at the end of a 173 ms frame most of its travel is behind it — EATEN, with the frame\'s own length and its share', () => {
      const v = verdict(stoodThen([80, 100, 104]));
      expect(v.findings.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['eaten', 'motion/eaten/div.proxy', 76]]);
      expect(v.findings[0].detail).to.contain('STARVED frame (173 ms)').and.to.contain('76 % of the 100 px').and.to.contain('goes on');
      // (The mean of the gap — what the jump law divided by — is under 30 ms: «in one frame (18 ms)» was that mean.)
    });

    it('CONTROL: the whole motion in that one step — its only step — is named too, and says what it cannot tell apart', () => {
      const v = verdict(stoodThen([80]));
      expect(v.findings.map((f) => [f.kind, f.px])).to.deep.equal([['eaten', 76]]);
      expect(v.findings[0].detail).to.contain('its only step').and.to.contain('a seat written under the frame');
    });

    it('a record that does not say when the frame before was (an older one) reads the mean of the gap — and is not judged by this law', () => {
      const xs: Array<number | null> = [0, 2, 4, ...Array.from({length: 12}, () => null), 80, 100, 104];
      const kindsOf = verdict(flight(xs, {frameMs: (i) => (i === 15 ? MOUNT : FRAME)})).findings.map((f) => f.kind);
      expect(kindsOf).to.not.include('eaten');
    });

    it('BORN ON ITS BIRTH FRAME — it stands through the starved frame and its first step is one frame\'s: silent', () => {
      // The same ride built at the tick after the mount: frame 16 is the long one (it stands), then an ease-in-out.
      const born = flight([0, 2, 4, ...Array.from({length: 13}, () => null), 5, 14, 30, 52, 74, 90, 99, 104], {frameMs: (i) => (i === 15 ? MOUNT : FRAME), stamped: true});
      expect(verdict(born).findings).to.deep.equal([]);
    });

    it('CONTROL: two thirds in the first step and a third in the next (a slow frame follows the mount) — eaten by its SHARE', () => {
      // (The dock's ride in the vote panel under the census: 66 %, then 30 % — not three times the next step.)
      const v = verdict(stoodThen([70, 100, 104]));
      expect(v.findings.map((f) => [f.kind, f.px])).to.deep.equal([['eaten', 66]]);
      expect(v.findings[0].detail).to.contain('66 % of the 100 px');
    });

    it('BORN, THEN STARVED — it stands through one starved frame and steps at the end of the NEXT starved one: the frame budget, not measured', () => {
      const xs: Array<number | null> = [0, 2, 4, ...Array.from({length: 13}, () => null), 70, 100, 104];
      const v = verdict(flight(xs, {frameMs: (i) => (i === 15 || i === 16 ? MOUNT : FRAME), stamped: true}));
      expect(v.findings).to.deep.equal([]);
      expect(v.unmeasured).to.be.greaterThan(0);
    });

    it('the same step on DENSE frames is not this law\'s — it is the jump it always was', () => {
      expect(verdict(stoodThen([80, 100, 104], FRAME)).findings.map((f) => f.kind)).to.deep.equal(['jump']);
    });

    it('a mover the WATCH had taken (it stood long) is judged the same — it was «not measured» there', () => {
      type Obs = {t: number, v: MotionObservation | null, doc: string};
      const at = (f: number) => 1000 + f * FRAME + (f >= 120 ? MOUNT - FRAME : 0);
      const pose = (f: number, x: number): Obs => ({t: f, doc: DOC, v: {f, ft: at(f), m: [[1, x, 100, 320, 448, 1, 1]], ...(f === 1 ? {n: [[1, 'div.body', 'card=Comet']]} : {})} as MotionObservation});
      // «It stood at 104 through frame 119 — and at frame 120 (173 ms later) it is at 180», by its own motion.
      const wakes: Obs = {t: 120, doc: DOC, v: {f: 120, ft: at(120), p: [[1, 119, at(119), 104, 100, 320, 448, 1, 1]], m: [[1, 180, 100, 320, 448, 1, 1]]}};
      const v = judgeMotion(foldMotion([pose(1, 100), pose(2, 102), pose(3, 104), wakes, pose(121, 200), pose(122, 204)]), FHD);
      expect(v.findings.map((f) => [f.kind, f.cls, f.f, f.px])).to.deep.equal([['eaten', 'motion/eaten/div.body', 120, 76]]);
    });

    it('an object LAYOUT displaced under a starved frame is not eaten (it had no motion to lose) — not judged, as before', () => {
      type Obs = {t: number, v: MotionObservation | null, doc: string};
      const at = (f: number) => 1000 + f * FRAME + (f >= 120 ? MOUNT - FRAME : 0);
      const pose = (f: number, x: number): Obs => ({t: f, doc: DOC, v: {f, ft: at(f), m: [[1, x, 100, 320, 448, 1, 1]], ...(f === 1 ? {n: [[1, 'div.body', 'card=Comet']]} : {})} as MotionObservation});
      const displaced: Obs = {t: 120, doc: DOC, v: {f: 120, ft: at(120), p: [[1, 119, at(119), 104, 100, 320, 448, 1, 0]], m: [[1, 180, 100, 320, 448, 1, 1]]}};
      const v = judgeMotion(foldMotion([pose(1, 100), pose(2, 102), pose(3, 104), displaced]), FHD);
      expect(v.findings).to.deep.equal([]);
      expect(v.unmeasured).to.equal(1);
    });

    it('a motion that lost a PART of its start and goes on at steps of the same order is not named — counted «not measured»', () => {
      const v = verdict(stoodThen([40, 70, 92, 104]));
      expect(v.findings).to.deep.equal([]);
      expect(v.unmeasured).to.be.greaterThan(0);
    });

    it('a nudge under a long frame is nobody\'s lost motion (three jump-sizes is the floor)', () => {
      expect(verdict(stoodThen([14])).findings).to.deep.equal([]);
    });
  });

  describe('a mover that STOOD — the watch, the SHIFT, and what the witness did not look at', () => {
    type Obs = {t: number, v: MotionObservation | null, doc: string};
    const at = (f: number) => 1000 + f * FRAME;
    const pose = (f: number, x: number, y = 100, o = 1): Obs => ({t: f, doc: DOC, v: {f, ft: at(f), m: [[1, x, y, 320, 448, o, 1]], ...(f === 1 ? {n: [[1, 'div.card', 'card=Comet']]} : {})} as MotionObservation});
    /** The mover's own short motion (frames 1…3), which made the witness follow it; it stands at x 104 after. */
    const born = (): Array<Obs> => [pose(1, 100), pose(2, 102), pose(3, 104)];
    /** «It stood at (x, y) through frame f − 1 — and at frame f it is at (toX, toY)»: `own` 1 — by its own motion. */
    const wakes = (f: number, from: [number, number], to: [number, number], own: 0 | 1, o = 1): Obs => ({t: f, doc: DOC, v: {
      f, ft: at(f), p: [[1, f - 1, at(f - 1), from[0], from[1], 320, 448, o, own]], m: [[1, to[0], to[1], 320, 448, o, 1]],
    }});
    const found = (samples: Array<Obs>, rule = FHD) => judgeMotion(foldMotion(samples), rule).findings.map((f) => [f.kind, f.f, f.px]);

    it('the fold: where it stood is a pose of the frame BEFORE the move, and it comes before that observation\'s own poses', () => {
      const record = foldMotion([...born(), wakes(120, [104, 100], [104, 0], 0)]);
      expect(record.tracks[0].poses.map((p) => [p.f, p.y, p.stood ?? '', p.start ?? false])).to.deep.equal([
        [1, 100, '', false], [2, 100, '', false], [3, 100, '', false], [119, 100, 'displaced', false], [120, 0, '', false],
      ]);
    });

    it('CONTROL: seen standing, found 100 px away one frame later with no motion of its own — a SHIFT, at THAT frame', () => {
      const verdict = judgeMotion(foldMotion([...born(), wakes(120, [104, 100], [104, 0], 0)]), FHD);
      expect(verdict.findings.map((f) => [f.kind, f.cls, f.f, f.px])).to.deep.equal([['shift', 'motion/shift/div.card', 120, 100]]);
      expect(verdict.findings[0].detail).to.contain('no motion of its own').and.to.contain('rest before');
    });

    it('the same step made by a motion of its OWN is a jump — another cause, another name', () => {
      expect(found([...born(), wakes(120, [104, 100], [104, 0], 1)])).to.deep.equal([['jump', 120, 100]]);
    });

    it('an object CARRIED by a neighbour\'s glide moves on after its first step — silent, shifted or not', () => {
      // (Frame 120 — the glide's first step, its longest; 121… — the next ones, frame after frame.)
      const glide = easeOut(12, 100);
      const ride = glide.slice(1).map((d, i) => pose(121 + i, 104, 100 - d));
      for (const own of [0, 1] as const) {
        expect(found([...born(), wakes(120, [104, 100], [104, 100 - glide[0]], own), ...ride]), `own ${own}`).to.deep.equal([]);
      }
    });

    it('a shift under the visible size, or of an object nobody could see, is not named', () => {
      expect(found([...born(), wakes(120, [104, 100], [104, 97], 0)])).to.deep.equal([]);
      expect(found([...born(), wakes(120, [104, 100], [104, 0], 0, 0.1)])).to.deep.equal([]);
    });

    it('CONTROL (the witness\'s own error, 2026-12-03): NO step is read across a stretch it did not look at', () => {
      // The mover stood, the watch ended (`q` — hidden at rest / past the cap), and 100 frames later it is followed
      // again elsewhere. Where it went meanwhile, and in how many frames, nobody looked: no jump, and nothing judged.
      const unwatched: Obs = {t: 40, doc: DOC, v: {f: 40, ft: at(40), q: [1]}};
      const verdict = judgeMotion(foldMotion([...born(), unwatched, pose(140, 700), pose(141, 701)]), FHD);
      expect(verdict.findings).to.deep.equal([]);
      // …while the same poses WITHOUT the «not looked» word are what they were: a mover that stood and changed place.
      expect(found([...born(), pose(140, 700), pose(141, 701)])).to.deep.equal([['jump', 140, 596]]);
    });

    it('where it stood AFTER an unwatched stretch starts the new stretch — only the step from there is read', () => {
      const unwatched: Obs = {t: 40, doc: DOC, v: {f: 40, ft: at(40), q: [1]}};
      // Hidden at x 104, shown again at x 400 (nobody looked between), stood there — and THEN displaced by 12 px.
      expect(found([...born(), unwatched, wakes(120, [400, 100], [400, 88], 0)])).to.deep.equal([['shift', 120, 12]]);
    });

    it('a stretch\'s first step has no neighbour before it — the step before the break is not its «before»', () => {
      // A fast flight (30 px a frame), the watch ends, a new stretch: stands, hops 12 px, stands. Judged against the
      // flight's speed the hop would hide (12 < 3 × 30); its own stretch has only rest around it.
      const flightBefore = Array.from({length: 8}, (_, i) => pose(i + 1, 100 + i * 30));
      const unwatched: Obs = {t: 40, doc: DOC, v: {f: 40, ft: at(40), q: [1]}};
      expect(found([...flightBefore, unwatched, pose(50, 1000), pose(51, 1012)])).to.deep.equal([['jump', 51, 12]]);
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

    /*
     * A SETTLE IS A HOP. «A landed object that moves» named every receiver that went on into a motion of its own — a lift
     * before the next flight, the dock's re-spread — 80 findings in 15 classes of one census, most of them 17–24 frames
     * long; and the «one defect, one finding» fold hid the receiver's own jumps behind them. The defect is the STEP.
     */
    it('a receiver that GLIDES on after it took over is in a motion of its own — not a settle; the hop in the middle of such a glide is a jump', () => {
      // 40 px over 24 frames, eased out (its first step the largest — under a quarter of the way).
      const eased = (n: number, px: number): Array<[number, number]> => Array.from({length: n}, (_, i) => [i + 1, 600 + Math.round(px * (1 - Math.pow(1 - (i + 1) / n, 3)) * 10) / 10]);
      expect(kinds(handoff([600, 100, 320, 448], eased(24, 40))), 'an eased glide of 40 px').to.deep.equal([]);
      // (…the control: the very same 40 px in ONE frame is a settle.)
      expect(kinds(handoff([600, 100, 320, 448], [[2, 640]])), 'the same way as a hop').to.deep.equal(['settle']);
      // A glide that crawls and then HOPS: 12 frames of 1 px, 20 px in one frame, 8 more frames of 1 px — the hop is
      // exactly half of the way: a settle (and the jump law's same step is folded behind it, one finding).
      const crawl: Array<[number, number]> = [];
      for (let i = 1; i <= 12; i++) {
        crawl.push([i, 600 + i]);
      }
      crawl.push([13, 632]);
      for (let i = 14; i <= 21; i++) {
        crawl.push([i, 632 + (i - 13)]);
      }
      expect(kinds(handoff([600, 100, 320, 448], crawl)), 'a hop carrying half of the way').to.deep.equal(['settle']);
      // The same crawl with a hop UNDER half of the way is not a settle — and its hop is no longer hidden: the jump
      // law names it on the receiver's own track.
      const longCrawl: Array<[number, number]> = [];
      for (let i = 1; i <= 10; i++) {
        longCrawl.push([i, 600 + i * 3]);
      }
      longCrawl.push([11, 650]);
      for (let i = 12; i <= 20; i++) {
        longCrawl.push([i, 650 + (i - 11) * 3]);
      }
      expect(kinds(handoff([600, 100, 320, 448], longCrawl)), 'a hop inside a longer motion').to.deep.equal(['jump']);
    });

    it('a TWITCH is a settle however it was split: the whole way within three frames of its first step', () => {
      // 12 px in three equal steps, right after the hand-over: no step carries half — and it is over in three frames.
      expect(kinds(handoff([600, 100, 320, 448], [[1, 604], [2, 608], [3, 612]]))).to.deep.equal(['settle']);
      // The same three steps after the receiver STOOD four frames: the frames count from its first step.
      expect(kinds(handoff([600, 100, 320, 448], [[5, 604], [6, 608], [7, 612]]))).to.deep.equal(['settle']);
      // (…the control of the bound: the same 12 px in FOUR equal steps is a short motion, not a twitch.)
      expect(kinds(handoff([600, 100, 320, 448], [[1, 603], [2, 606], [3, 609], [4, 612]]))).to.deep.equal([]);
      // A finding says its shape.
      const [finding] = judgeMotion(foldMotion(handoff([600, 100, 320, 448], [[1, 604], [2, 608], [3, 612]])), FHD).findings;
      expect(finding.detail).to.contain('its largest step 4 px; the way took 3 frame(s)');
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

  describe('a VANISH — removed at a STANDING opacity, in dense frames', () => {
    /** The mover flies (20 frames), then is cut with nothing in its place: `fade` — the opacities of its last frames
     *  before the cut; `cutAfterMs` — how long after its last frame the cut's frame came. */
    const cutAfter = (fade: ReadonlyArray<number>, cutAfterMs = FRAME) => {
      const samples = flight(easeOut(20, 600));
      let f = 20;
      let ft = 1000 + f * FRAME;
      for (const o of fade) {
        f++;
        ft += FRAME;
        samples.push({t: 0, doc: DOC, v: {f, ft, m: [[1, 600, 100, 320, 448, o, 1]]}});
      }
      f++;
      ft += cutAfterMs;
      samples.push({t: 0, doc: DOC, v: {f, ft, m: [[1, 600, 100, 320, 448, fade[fade.length - 1] ?? 1, 0]],
        h: [{of: 1, to: 0, from: [600, 100, 320, 448], o: fade[fade.length - 1] ?? 1, by: 'hidden'}]}});
      return judgeMotion(foldMotion(samples), FHD);
    };

    it('CONTROL: cut at full opacity one frame after it stood — a vanish, and it says how it was last seen', () => {
      const verdict = cutAfter([]);
      expect(verdict.findings.map((f) => f.kind)).to.deep.equal(['vanish']);
      expect(verdict.findings[0].detail).to.contain('last seen at opacity').and.to.contain('came 16.7 ms after the frame before it');
    });

    it('a mover whose opacity was FALLING left by its own motion — a fade the sampler saw two frames of is no vanish', () => {
      expect(cutAfter([0.8, 0.6]).findings, '1 → 0.8 → 0.6, cut').to.deep.equal([]);
      // …while one that stood at 0.6 (a dimmed object, not a fade) and was cut is one.
      expect(cutAfter([0.6, 0.6]).findings.map((f) => f.kind), 'standing at 0.6').to.deep.equal(['vanish']);
    });

    it('the fall is read as the record keeps it — two decimals: 0.99 → 0.89 IS a fall of 0.1 (a float says 0.0999…)', () => {
      expect(0.99 - 0.89 >= 0.1, 'the float the law used to trust').to.equal(false);
      expect(cutAfter([0.99, 0.89]).findings, '0.99 → 0.89, cut').to.deep.equal([]);
      // …and one hundredth short of the step is still a standing mover.
      expect(cutAfter([0.99, 0.9]).findings.map((f) => f.kind), '0.99 → 0.90, cut').to.deep.equal(['vanish']);
    });

    it('a cut on a STARVED frame is «not measured» — counted, never a verdict', () => {
      const verdict = cutAfter([], 120);
      expect(verdict.findings).to.deep.equal([]);
      expect(verdict.unmeasured, 'said').to.equal(1);
      // (the dense cut of the control is not counted there)
      expect(cutAfter([]).unmeasured).to.equal(0);
    });

    it('a page that STOOD before the cut is not starved: frames with nothing to say are the mean of the gap', () => {
      // The mover stands 10 frames (no observation at all), then is cut — the control of the handoff section.
      const samples = flight(easeOut(20, 600));
      samples.push({t: 0, doc: DOC, v: {f: 30, ft: 1000 + 30 * FRAME, m: [[1, 600, 100, 320, 448, 1, 0]], h: [{of: 1, to: 0, from: [600, 100, 320, 448], o: 1, by: 'hidden'}]}});
      expect(judgeMotion(foldMotion(samples), FHD).findings.map((f) => f.kind)).to.deep.equal(['vanish']);
    });
  });

  describe('FOUGHT — the tween of a script on a property the stylesheet transitions', () => {
    /** A mover (id 1) and the runs the page said of it: `[frame, property, the transition's ms, frames in a row]`. */
    const fights = (runs: ReadonlyArray<[number, string, number, number]>, extra: ReadonlyArray<[number, string, number, number]> = []) => {
      const samples: Array<{t: number, v: MotionObservation | null, doc: string}> = [
        {t: 0, doc: DOC, v: {f: 1, ft: 1000, n: [[1, 'div.con-quick__slot', 'quick-id=cards'], [2, 'span.con-quick__slot-icon', '']], vp: [1920, 1080]}},
      ];
      for (const [f, prop, ms, n] of runs) {
        samples.push({t: 0, doc: DOC, v: {f, ft: 1000 + f * FRAME, x: [[1, prop, ms, n]]}});
      }
      for (const [f, prop, ms, n] of extra) {
        samples.push({t: 0, doc: DOC, v: {f, ft: 1000 + f * FRAME, x: [[2, prop, ms, n]]}});
      }
      return judgeMotion(foldMotion(samples), FHD);
    };

    it('CONTROL: opacity written on five frames in a row under a 110 ms transition of opacity — named, with both numbers', () => {
      const verdict = fights([[20, 'opacity', 110, 5]]);
      expect(verdict.findings.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['fought', 'motion/fought/div.con-quick__slot', 110]]);
      expect(verdict.findings[0].detail).to.contain('wrote opacity on it for 5 frames in a row').and.to.contain('transitions opacity over 110 ms');
      expect(verdict.findings[0].label, 'the label of the mover').to.equal('quick-id=cards');
    });

    it('a single write is what a transition is FOR, and two frames are a write and its correction — three is a tween', () => {
      expect(fights([[20, 'opacity', 110, 2]]).findings, 'two frames').to.deep.equal([]);
      expect(fights([[20, 'opacity', 110, 3]]).findings.map((f) => f.kind), 'three frames').to.deep.equal(['fought']);
    });

    it('a transition too short to lag anything is no fight (under 50 ms, as the browser reports it)', () => {
      expect(fights([[20, 'transform', 45, 12]]).findings).to.deep.equal([]);
      expect(fights([[20, 'transform', 50, 12]]).findings.map((f) => f.kind)).to.deep.equal(['fought']);
    });

    it('one finding per mover and property — its longest run; another property, another mover are their own', () => {
      const verdict = fights([[20, 'opacity', 110, 4], [60, 'opacity', 110, 9], [90, 'opacity', 110, 3], [61, 'transform', 110, 6]], [[62, 'transform', 90, 5]]);
      expect(verdict.findings.map((f) => `${f.sig} ${/wrote (\w+) on it for (\d+)/.exec(f.detail)?.slice(1).join(' ')}`)).to.deep.equal([
        'div.con-quick__slot opacity 9', 'div.con-quick__slot transform 6', 'span.con-quick__slot-icon transform 5',
      ]);
    });

    it('a run is judged in the window it was SAID in (a phase asks of its own frames)', () => {
      const samples = [
        {t: 0, doc: DOC, v: {f: 1, ft: 1000, n: [[1, 'div.x', '']], vp: [1920, 1080]} as MotionObservation},
        {t: 0, doc: DOC, v: {f: 20, ft: 1334, x: [[1, 'opacity', 110, 5]]} as MotionObservation},
      ];
      const record = foldMotion(samples);
      expect(judgeMotion(record, FHD, {from: 10, to: 30}).findings.map((f) => f.kind)).to.deep.equal(['fought']);
      expect(judgeMotion(record, FHD, {from: 30, to: 60}).findings).to.deep.equal([]);
    });
  });

  describe('DISPLACED — the shift record of the browser itself, judged: the same box, elsewhere, alone in time', () => {
    type Box4 = [number, number, number, number];
    /** A recording of the browser's layout-shift entries alone: `[frame, signature, from, to, input?]`. */
    const shifts = (entries: ReadonlyArray<[number, string, Box4, Box4, boolean?]>) => foldMotion(entries.map(([f, sig, from, to, input]) => ({
      t: f, doc: DOC, v: {f, ft: 1000 + f * FRAME, ...(f === entries[0][0] ? {vp: [1920, 1080]} : {}), s: [{ft: 1000 + f * FRAME, value: 0.001, input: input === true, sources: [{sig, from, to}]}]} as MotionObservation,
    })));
    const named = (record: ReturnType<typeof foldMotion>, rule = FHD) => judgeMotion(record, rule).findings.map((f) => `${f.kind} ${f.sig} ${f.px}${f.label === '' ? '' : ' · ' + f.label}`);
    const CELL: Box4 = [1400, 1040, 165, 30];
    const moved = (b: Box4, dx: number, dw = 0): Box4 => [b[0] + dx, b[1], b[2] + dw, b[3]];

    it('CONTROL: a cell that never moved by itself stands 120 px away one frame later — named, though no track ever held it', () => {
      const record = shifts([[40, 'span.cell', CELL, moved(CELL, 120)]]);
      expect(record.tracks, 'the watch never followed it').to.have.length(0);
      expect(named(record)).to.deep.equal(['displaced span.cell 120']);
      const [finding] = judgeMotion(record, FHD).findings;
      expect(finding.cls).to.equal('motion/displaced/span.cell');
      expect(finding.detail).to.contain('1400,1040 165×30 → 1520,1040 165×30');
    });

    it('it says when a press came just before it', () => {
      expect(named(shifts([[40, 'span.cell', CELL, moved(CELL, 120), true]]))).to.deep.equal(['displaced span.cell 120 · at a press']);
    });

    it('a box whose SIZE changed is its own content re-laid — a text swap, a counter, a zoom — and is not this kind', () => {
      expect(named(shifts([[40, 'span.cell', CELL, moved(CELL, -101, 101)]]))).to.deep.equal([]);
      // (…the control of the filter: the very same step with the size kept IS named.)
      expect(named(shifts([[40, 'span.cell', CELL, moved(CELL, -101)]]))).to.deep.equal(['displaced span.cell 101']);
      // A pixel of rounding in the size is the same box.
      expect(named(shifts([[40, 'span.cell', CELL, moved(CELL, -101, 1)]]))).to.have.length(1);
    });

    it('a layout that moves over a RUN of frames is a travel of the product — its steps are judged by the tracks', () => {
      const travel = shifts([40, 41, 42, 43].map((f, i): [number, string, Box4, Box4] => [f, 'span.swap', moved(CELL, i * 30), moved(CELL, (i + 1) * 30)]));
      expect(named(travel)).to.deep.equal([]);
      // (…the control of the filter: its middle frame alone IS a hop.)
      expect(named(shifts([[42, 'span.swap', moved(CELL, 60), moved(CELL, 90)]]))).to.deep.equal(['displaced span.swap 30']);
      // Two frames apart is still one travel (a frame with nothing to report between two steps); far apart is two hops.
      expect(named(shifts([[40, 'span.swap', CELL, moved(CELL, 30)], [42, 'span.swap', moved(CELL, 30), moved(CELL, 60)]]))).to.deep.equal([]);
      expect(named(shifts([[40, 'span.swap', CELL, moved(CELL, 30)], [60, 'span.swap', moved(CELL, 30), moved(CELL, 60)]]))).to.have.length(2);
    });

    it('a travel whose entries the browser handed over in ONE batch is still a travel — the entries keep their own time', () => {
      // Three frames of a travel reach the reader in one observation (one frame number), 33 ms apart on their own clock.
      const batch = foldMotion([{t: 1, doc: DOC, v: {f: 44, ft: 1800, vp: [1920, 1080], s: [0, 1, 2].map((i) => (
        {ft: 1700 + i * 33, value: 0.001, input: false, sources: [{sig: 'span.swap', from: moved(CELL, i * 30), to: moved(CELL, (i + 1) * 30)}]}
      ))} as MotionObservation}]);
      expect(named(batch)).to.deep.equal([]);
    });

    it('a slow renderer spaces a travel wider than the clock bound — the frame numbers still stand side by side', () => {
      const slow = foldMotion([40, 41, 42].map((f, i) => ({t: f, doc: DOC, v: {f, ft: 1000 + i * 180, ...(i === 0 ? {vp: [1920, 1080]} : {}), s: [
        {ft: 1000 + i * 180, value: 0.001, input: false, sources: [{sig: 'span.swap', from: moved(CELL, i * 30), to: moved(CELL, (i + 1) * 30)}]},
      ]} as MotionObservation})));
      expect(named(slow)).to.deep.equal([]);
    });

    it('a travel of ANOTHER signature beside it hides nothing', () => {
      const record = shifts([
        [40, 'span.swap', CELL, moved(CELL, 30)], [41, 'span.swap', moved(CELL, 30), moved(CELL, 60)],
        [41, 'span.cell', CELL, moved(CELL, 120)],
      ]);
      expect(named(record)).to.deep.equal(['displaced span.cell 120']);
    });

    it('under the floor of a jump it is not named — and the floor grows with the raster', () => {
      expect(named(shifts([[40, 'span.cell', CELL, moved(CELL, 3)]]))).to.deep.equal([]);
      expect(named(shifts([[40, 'span.cell', CELL, moved(CELL, 6)]]))).to.have.length(1);
      expect(named(shifts([[40, 'span.cell', CELL, moved(CELL, 6)]]), motionRuleFor(3840)), '6 px of a 4K frame is under its floor of 8').to.deep.equal([]);
    });

    it('several cells of one signature in one entry are ONE finding — the largest step', () => {
      const record = foldMotion([{t: 1, doc: DOC, v: {f: 40, ft: 1700, vp: [1920, 1080], s: [{ft: 1700, value: 0.002, input: true, sources: [
        {sig: 'span.cell', from: CELL, to: moved(CELL, 168)},
        {sig: 'span.cell', from: moved(CELL, 180), to: moved(CELL, 348)},
        {sig: 'span.cell', from: moved(CELL, -120), to: moved(CELL, 105)},
      ]}]} as MotionObservation}]);
      expect(named(record)).to.deep.equal(['displaced span.cell 225 · at a press']);
    });

    it('a step outside the window belongs to another phase', () => {
      const record = shifts([[40, 'span.cell', CELL, moved(CELL, 120)]]);
      expect(judgeMotion(record, FHD, {from: 1, to: 40}).findings).to.deep.equal([]);
      expect(judgeMotion(record, FHD, {from: 40, to: 99}).findings).to.have.length(1);
    });

    /*
     * WHAT CANNOT BE SEEN IS NOT DISPLACED. The browser's record is of layout — it carries boxes, never opacity: a stage
     * shown in the first transparent frames of its entrance and re-laid a frame later is «the same box, elsewhere» to
     * the browser and nothing at all to the player. The reader says how much of each source could be seen (`o`).
     */
    it('a box displaced while UNSEEN is not named — below the threshold; at it, above it, and when the record does not say, it is', () => {
      const seenAt = (o: number | undefined) => foldMotion([{t: 1, doc: DOC, v: {f: 40, ft: 1700, vp: [1920, 1080], s: [
        {ft: 1700, value: 0.001, input: false, sources: [{sig: 'div.plate', from: CELL, to: moved(CELL, 120), ...(o === undefined ? {} : {o})}]},
      ]} as MotionObservation}]);
      expect(named(seenAt(0)), 'transparent').to.deep.equal([]);
      // «Seen» is ONE word in the judge: the rule's own `seenOpacity`, the same a mover's step is judged by.
      expect(named(seenAt(FHD.seenOpacity - 0.01)), 'just under the threshold').to.deep.equal([]);
      expect(named(seenAt(FHD.seenOpacity)), 'at the threshold it is seen').to.deep.equal(['displaced div.plate 120']);
      expect(named(seenAt(1)), 'in full view').to.deep.equal(['displaced div.plate 120']);
      // A record taken before the reader said it assumes nothing unseen.
      expect(named(seenAt(undefined)), 'the record does not say').to.deep.equal(['displaced div.plate 120']);
      // A finding seen through a fade says so.
      expect(judgeMotion(seenAt(0.4), FHD).findings[0].detail).to.contain('seen at opacity 0.4');
      expect(judgeMotion(seenAt(1), FHD).findings[0].detail).to.not.contain('seen at opacity');
    });

    it('the unseen part of a travel still makes it a travel — a step seen right after an unseen one is not a hop', () => {
      const entry = (f: number, i: number, o: number) => ({t: f, doc: DOC, v: {f, ft: 1000 + f * FRAME, ...(i === 0 ? {vp: [1920, 1080]} : {}), s: [
        {ft: 1000 + f * FRAME, value: 0.001, input: false, sources: [{sig: 'div.plate', from: moved(CELL, i * 30), to: moved(CELL, (i + 1) * 30), o}]},
      ]} as MotionObservation});
      // A plate that glides in while it fades in: its first step at opacity 0, the next ones seen.
      expect(named(foldMotion([entry(40, 0, 0), entry(41, 1, 0.4), entry(42, 2, 0.7)]))).to.deep.equal([]);
      // (…the control: the seen step ALONE is a hop.)
      expect(named(foldMotion([entry(41, 0, 0.4)]))).to.deep.equal(['displaced div.plate 30']);
    });

    it('it is filed BESIDE the findings of the tracks, never instead of them', () => {
      const samples = flight([...easeOut(35, 588), 600]);
      samples.push({t: 0, doc: DOC, v: {f: 60, ft: 1000 + 60 * FRAME, s: [{ft: 1000 + 60 * FRAME, value: 0.001, input: false, sources: [{sig: 'span.cell', from: CELL, to: moved(CELL, 120)}]}]}});
      expect(judgeMotion(foldMotion(samples), FHD).findings.map((f) => f.kind)).to.deep.equal(['jump', 'displaced']);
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
