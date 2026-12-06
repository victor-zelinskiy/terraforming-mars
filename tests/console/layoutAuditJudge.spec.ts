import {expect} from 'chai';
import {hiddenCount, hiddenOnPurpose, judgeLayout, layoutLines, LayoutRead, layoutTolerance, overhang, RingMeasure, ringTolerance, TextMeasure} from '../e2e/layoutAuditJudge';

/**
 * The pure half of the layout-honesty audit (`tests/e2e/layoutAudit.ts`): what «cut», «said by an ellipsis»,
 * «off-screen» and «the page scrolls» MEAN is decided here and pinned. Every law has its planted control.
 */
describe('e2e layout-honesty judge', () => {
  const text = (over: Partial<TextMeasure> = {}): TextMeasure => ({
    sig: 'span.con-res__value', label: '', text: 'Производство', box: [100, 100, 200, 24], scrollable: false, ellipsis: false, ...over,
  });
  const screen = (texts: Array<TextMeasure>, over: Partial<LayoutRead> = {}): LayoutRead => ({viewport: [1920, 1080], page: [1920, 1080], texts, skipped: 0, ...over});
  const kinds = (read: LayoutRead) => judgeLayout(read).map((f) => f.kind);

  it('the tolerance grows with the raster', () => {
    expect(layoutTolerance(1280)).to.equal(1.5);
    expect(layoutTolerance(1920)).to.equal(1.5);
    expect(layoutTolerance(3840)).to.equal(3);
  });

  it('overhang is how far a box sticks out, per side', () => {
    expect(overhang([10, 10, 100, 20], [0, 0, 200, 200])).to.deep.equal([0, 0, 0, 0]);
    expect(overhang([-5, 10, 100, 20], [0, 0, 90, 200])).to.deep.equal([5, 0, 5, 0]);
    expect(overhang([10, 190, 100, 20], [0, 0, 200, 200])).to.deep.equal([0, 0, 0, 10]);
  });

  it('text that fits its clip and the viewport is silent', () => {
    expect(kinds(screen([text(), text({clip: [90, 90, 400, 60], clipBy: 'div.con-res__row'})]))).to.deep.equal([]);
  });

  it('CONTROL: text painted outside its clipping ancestor with no ellipsis is CUT', () => {
    const findings = judgeLayout(screen([text({box: [100, 100, 200, 24], clip: [100, 100, 150, 24], clipBy: 'div.con-res__row'})]));
    expect(findings.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['cut', 'text/cut/span.con-res__value', 50]]);
    expect(findings[0].detail).to.contain('right').and.to.contain('div.con-res__row');
  });

  it('CONTROL: the same cut SAID by an ellipsis or a clamp is its own class — counted, never a defect by itself', () => {
    expect(kinds(screen([text({box: [100, 100, 200, 24], clip: [100, 100, 150, 24], ellipsis: true})]))).to.deep.equal(['ellipsis']);
  });

  it('a row of a list that scrolls is not a cut', () => {
    expect(kinds(screen([text({box: [100, 100, 200, 24], clip: [100, 0, 300, 110], scrollable: true})]))).to.deep.equal([]);
  });

  it('a sub-pixel overhang (a glyph\'s rounding) is not a cut', () => {
    expect(kinds(screen([text({box: [100, 100, 201, 24], clip: [100, 100, 200, 24]})]))).to.deep.equal([]);
  });

  it('CONTROL: text beyond the viewport\'s edge is OFF-SCREEN; what a clip already hid is not asked twice', () => {
    expect(kinds(screen([text({box: [1800, 100, 200, 24]})]))).to.deep.equal(['off-screen']);
    // Cut by its ancestor at the viewport's edge: ONE finding (the cut), not two.
    expect(kinds(screen([text({box: [1800, 100, 200, 24], clip: [1700, 90, 220, 60]})]))).to.deep.equal(['cut']);
    // Wholly hidden by its clip (a row scrolled out of a non-scrolling mask): the cut names it, the viewport is not asked.
    expect(kinds(screen([text({box: [2000, 100, 200, 24], clip: [1700, 90, 220, 60]})]))).to.deep.equal(['cut']);
  });

  it('a run in a box of one pixel by one pixel is text hidden ON PURPOSE — not cut, not off-screen, and counted', () => {
    // The vote panel's fact tile: the sentence is drawn as glyphs, and carried as words in the visually-hidden pattern.
    const words = text({sig: 'b.con-parl__fact-after', box: [640, 420, 230, 22], clip: [640, 420, 1, 1], clipBy: 'span.con-parl__fact-words', tight: [1, 1]});
    const off = text({box: [-300, 420, 230, 22], clip: [-300, 420, 1, 1], tight: [1, 1]});
    expect(kinds(screen([words, off]))).to.deep.equal([]);
    expect(hiddenOnPurpose(words)).to.equal(true);
    expect(hiddenCount(screen([words, off, text()]))).to.equal(2);
  });

  it('CONTROL: the same run with no word of its tightest box (a read older than the question) is CUT', () => {
    const findings = judgeLayout(screen([text({sig: 'b.con-parl__fact-after', box: [640, 420, 230, 22], clip: [640, 420, 1, 1], clipBy: 'span.con-parl__fact-words'})]));
    expect(findings.map((f) => [f.kind, f.px])).to.deep.equal([['cut', 229]]);
  });

  it('CONTROL: a column collapsed on ONE axis is not «hidden on purpose» — it is the worst cut there is', () => {
    const collapsed = text({box: [640, 420, 230, 22], clip: [640, 420, 0, 40], clipBy: 'div.con-res__col', tight: [0, 40]});
    expect(hiddenOnPurpose(collapsed)).to.equal(false);
    expect(kinds(screen([collapsed]))).to.deep.equal(['cut']);
    // …and so is a box that is small but not a pixel: a 2 px sliver of a real row.
    expect(kinds(screen([text({box: [640, 420, 230, 22], clip: [640, 420, 2, 2], tight: [2, 2]})]))).to.deep.equal(['cut']);
  });

  it('CONTROL: a document larger than its viewport SCROLLS', () => {
    const findings = judgeLayout(screen([], {page: [1920, 1300]}));
    expect(findings.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['scrolls', 'page/scrolls', 220]]);
  });

  it('the report groups a class and leads with its worst member', () => {
    const lines = layoutLines(judgeLayout(screen([
      text({box: [100, 100, 200, 24], clip: [100, 100, 190, 24], clipBy: 'div.a'}),
      text({box: [100, 200, 200, 24], clip: [100, 200, 120, 24], clipBy: 'div.b', text: 'Терраформирование'}),
      text({sig: 'b.other', box: [100, 300, 200, 24], clip: [100, 300, 180, 24]}),
    ])));
    expect(lines).to.have.length(2);
    expect(lines[0]).to.contain('text/cut/span.con-res__value ×2').and.to.contain('worst 80 px').and.to.contain('Терраформирование');
  });

  /*
   * THE CURSOR IS WHOLE (2026-12-05) — the audit's second question. Found by eye on the start's summary at 4K: the
   * cursor on the first tile of a row had a top, a right side and a bottom, and no left side (its scroller's edge).
   */
  describe('the cursor\'s ring', () => {
    // A 4K tile: 520×740 at 76,300, a 7 px ring (a spread of 10 px on a tile zoomed 0.7).
    const ring = (over: Partial<RingMeasure> = {}): RingMeasure => ({
      sig: 'div.con-start__mini.con-start__mini--id', label: 'zoom-slot=Valley Trust', box: [76, 300, 520, 740], ring: 7, raw: [10, 0.7, 520, 743], ...over,
    });
    const tv = (rings: Array<RingMeasure> | undefined): LayoutRead => ({viewport: [3840, 2160], page: [3840, 2160], texts: [], skipped: 0, ...(rings === undefined ? {} : {rings})});

    it('how much of a ring may be lost: the audit\'s tolerance, or half of a thin ring — never under the read\'s rounding', () => {
      expect(ringTolerance(3840, 7)).to.equal(3);
      expect(ringTolerance(1920, 3.2)).to.equal(1.5);
      expect(ringTolerance(1920, 1.6)).to.equal(0.8);
      expect(ringTolerance(1280, 1)).to.equal(0.75);
    });

    it('a ring nothing clips, and a ring its clip leaves whole, are silent — and so is a read older than the question', () => {
      expect(judgeLayout(tv([ring()]))).to.deep.equal([]);
      expect(judgeLayout(tv([ring({clip: [60, 280, 3000, 1800], clipBy: 'div.con-start__body'})]))).to.deep.equal([]);
      expect(judgeLayout(tv(undefined))).to.deep.equal([]);
    });

    it('CONTROL: the host on the very edge of its clipping ancestor — the ring has lost its whole left side', () => {
      // The summary as it stood: the pane's edge at 76, the tile's lift 10 px past it, the ring 7 px past that.
      const findings = judgeLayout(tv([ring({box: [66, 292, 540, 770], clip: [76, 200, 2800, 1800], clipBy: 'div.con-start__body'})]));
      expect(findings.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['cursor-cut', 'cursor/cut/div.con-start__mini.con-start__mini--id', 7]]);
      expect(findings[0].detail).to.contain('its whole left side (and 10 px of the lit host with it) to div.con-start__body')
        .and.to.contain('spread 10 px × zoom 0.7').and.to.contain('520 px painted / 743 laid out');
      expect(findings[0].label).to.equal('zoom-slot=Valley Trust');
    });

    it('a part of a side: more than the tolerance is a cut and says how much; less is not', () => {
      const partly = judgeLayout(tv([ring({clip: [73, 200, 2800, 1800], clipBy: 'div.pane'})]));
      expect(partly.map((f) => [f.kind, f.px])).to.deep.equal([['cursor-cut', 4]]);
      expect(partly[0].detail).to.contain('loses 4 px on the left to div.pane');
      expect(judgeLayout(tv([ring({clip: [71, 200, 2800, 1800], clipBy: 'div.pane'})]))).to.deep.equal([]);
    });

    it('CONTROL: a ring the VIEWPORT cuts is named, and says the viewport', () => {
      const findings = judgeLayout(tv([ring({box: [3318, 300, 520, 740]})]));
      expect(findings.map((f) => f.kind)).to.deep.equal(['cursor-cut']);
      expect(findings[0].detail).to.contain('right').and.to.contain('the viewport');
    });

    it('a lit host that is not on the screen at all shows no cursor — scrolled wholly out of its clip, or beyond the viewport', () => {
      // (The first wide census: a lit specimen 4 600 px above a stand's own scroller — «its whole top side and 4687 px of the host».)
      expect(judgeLayout(tv([ring({box: [122, -4578, 460, 653], clip: [100, 109, 3600, 1900], clipBy: 'div.con-scroll-area'})]))).to.deep.equal([]);
      expect(judgeLayout(tv([ring({box: [4000, 300, 520, 740]})]))).to.deep.equal([]);
      // …while a host HALF out of a clip that does not scroll is a cursor the player sees cut.
      expect(judgeLayout(tv([ring({box: [300, -300, 520, 740], clip: [100, 109, 3600, 1900], clipBy: 'div.pane'})])).map((f) => f.kind)).to.deep.equal(['cursor-cut']);
    });

    it('an axis the pane scrolls on is left open by the read: the ring is asked about the other axis alone', () => {
      // (The read leaves the scrolled axis open — ±1e6 — so a row half out of its list is no cut; its sides still are.)
      expect(judgeLayout(tv([ring({box: [300, 1700, 520, 740], clip: [76, -1e6, 2800, 2e6], clipBy: 'div.list'})]))
        .map((f) => f.detail.includes('bottom'))).to.deep.equal([true]); // …the viewport is still the viewport
      expect(judgeLayout(tv([ring({box: [300, 700, 520, 740], clip: [76, -1e6, 2800, 2e6], clipBy: 'div.list'})]))).to.deep.equal([]);
    });
  });
});
