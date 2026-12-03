import {expect} from 'chai';
import {judgeLayout, layoutLines, LayoutRead, layoutTolerance, overhang, TextMeasure} from '../e2e/layoutAuditJudge';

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
});
