import {expect} from 'chai';
import {
  hiddenCount, hiddenOnPurpose, judgeLayout, layoutLines, LayoutRead, layoutTolerance, overhang, RingMeasure, ringTolerance, TextMeasure, underAnotherLayer,
  UnitMeasure,
} from '../e2e/layoutAuditJudge';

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

  it('ONE THING IS SAID ONCE: two runs that stand against each other with the same words are an ECHO — a list, a short word and a far one are not', () => {
    const kicker = text({sig: 'span.con-mandatory__kicker', text: 'Разыграть карту', box: [900, 100, 200, 20], line: 20});
    const ask = (over: Partial<TextMeasure> = {}) => text({sig: 'div.con-mandatory__ask', text: 'Разыграть карту', box: [900, 124, 190, 24], line: 24, ...over});
    const said = (a: TextMeasure, b: TextMeasure) => judgeLayout(screen([a, b])).map((f) => [f.kind, f.cls]);
    expect(said(kicker, ask()), 'the plate of 2026-12-12').to.deep.equal([['echo', 'text/echo/span.con-mandatory__kicker/div.con-mandatory__ask']]);
    expect(said(kicker, ask({text: 'РАЗЫГРАТЬ  КАРТУ:'})), 'the case, the spaces and a colon are no difference').to.have.length(1);
    const label = text({sig: 'span.con-efx__fq-label', text: 'Условие', box: [100, 100, 120, 24], line: 24});
    expect(said(label, text({sig: 'span.con-efx__fq-state', text: 'Условие выполнено', box: [240, 100, 260, 24], line: 24})), 'a value that opens with its label').to.have.length(1);
    expect(said(kicker, ask({sig: 'span.con-mandatory__kicker'})), 'two rows of one list').to.deep.equal([]);
    expect(said(kicker, ask({box: [900, 400, 190, 24]})), 'the other end of the screen').to.deep.equal([]);
    expect(said(text({...kicker, text: 'Карты'}), ask({text: 'Карты'})), 'a word, not a phrase').to.deep.equal([]);
    expect(said(kicker, ask({text: 'Выберите клетку'}))).to.deep.equal([]);
  });

  it('A WORD OF THE COUCH STANDS OUT OF ITS GROUND: an ink under three times as light as what is under it is FAINT — a quiet voice, and one nobody can tell, are not', () => {
    const said = (contrast: number | undefined) => judgeLayout(screen([text({contrast, sig: 'span.con-infovp__line'})])).map((f) => [f.kind, f.cls]);
    expect(said(1.8), '«Пока без очков» on a tile that steps back whole').to.deep.equal([['faint', 'text/faint/span.con-infovp__line']]);
    expect(said(3), 'a quiet voice').to.deep.equal([]);
    expect(said(1.1), 'not painted yet').to.deep.equal([]);
    expect(said(undefined)).to.deep.equal([]);
  });

  it('A WORD OF THE COUCH IS READ FROM THE COUCH: well under the profile\'s type floor is TINY — a notch under it, a profile with no floor and a miniature are not', () => {
    // The couch at 4K: the floor .8rem is 32 px; the prelude's variants told themselves apart in chips of 13 px.
    const couch = (em: number | undefined, floor: number | undefined = 32) => screen([text({em, sig: 'span.action-effect-chip__amount'})], {viewport: [3840, 2160], page: [3840, 2160], floor});
    expect(judgeLayout(couch(13)).map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['tiny', 'text/tiny/span.action-effect-chip__amount', 19]]);
    expect(kinds(couch(24)), 'three quarters of the floor: small print').to.deep.equal(['tiny']);
    expect(kinds(couch(27)), 'a quiet voice').to.deep.equal([]);
    expect(kinds(couch(undefined)), 'a miniature — the read gives no size').to.deep.equal([]);
    expect(kinds(screen([text({em: 8})])), 'a profile that states no floor').to.deep.equal([]);
  });

  it('A SENTENCE HAS A LINE TO STAND ON: four lines in a column of three letters\' height are a COLUMN — a paragraph, two short lines and an unread size are not', () => {
    // «Добавьте 1 аэростат на любую карту» beside its enlarged formula, 4K: 183 px of a 56 px face, seven lines, six of them shown.
    const rule = (over: Partial<TextMeasure>): Array<string> => judgeLayout(screen([text({
      sig: 'p.con-cardactions__desc', text: 'Добавьте 1 аэростат на любую карту', box: [1465, 945, 183, 7 * 72], line: 72, em: 56, ...over,
    })], {viewport: [3840, 2160], page: [3840, 2160]})).map((f) => f.cls);
    expect(rule({})).to.deep.equal(['text/column/p.con-cardactions__desc']);
    expect(rule({box: [1465, 945, 446, 5 * 72]}), 'the same rule in a full page\'s column').to.deep.equal([]);
    expect(rule({box: [1465, 945, 183, 2 * 72]}), 'a name on two lines').to.deep.equal([]);
    expect(rule({em: undefined}), 'a miniature — the read gives no size').to.deep.equal([]);
  });

  it('ONE WORD, ONE HEIGHT: the same caption a part of a line lower in the next column is a STEP — rows of a list, a grown tile, a figure and a card\'s print are not', () => {
    const caption = (x: number, y: number, over: Partial<TextMeasure> = {}): TextMeasure =>
      text({sig: 'span.con-sitpd__kicker', text: 'Влияние', box: [x, y, 130, 36], line: 36, em: 33, ...over});
    const read = (texts: Array<TextMeasure>) => judgeLayout(screen(texts, {viewport: [3840, 2160], page: [3840, 2160]})).filter((f) => f.kind === 'step');
    // Three seats of a sitting's payouts, as the 4K stand read them.
    const seats = read([caption(618, 420), caption(1042, 405), caption(1466, 396)]);
    expect(seats.map((f) => [f.cls, f.px])).to.deep.equal([['text/step/span.con-sitpd__kicker', 15], ['text/step/span.con-sitpd__kicker', 9]]);
    expect(read([caption(618, 396), caption(1042, 396), caption(1466, 398)]), 'one height, a hair of rounding').to.deep.equal([]);
    expect(read([caption(618, 396), caption(618, 420)]), 'one over another: a column of its own').to.deep.equal([]);
    expect(read([caption(618, 396), caption(1042, 440)]), 'a line apart: two rows').to.deep.equal([]);
    expect(read([caption(2344, 1044), caption(3529, 1012)]), 'nine tenths of one: a tile\'s chip and the pane\'s').to.deep.equal([]);
    expect(read([caption(618, 420), caption(1042, 405, {em: 34.5})]), 'the tile under the cursor is grown').to.deep.equal([]);
    expect(read([caption(618, 420, {text: '500'}), caption(1042, 405, {text: '500'})]), 'figures').to.deep.equal([]);
    expect(read([caption(618, 420, {em: undefined}), caption(1042, 405, {em: undefined})]), 'a card\'s own print').to.deep.equal([]);
    // The colonies of the start: the tile under the cursor stands 9 px higher than its neighbours.
    const trade = [caption(648, 1187, {text: 'Торговать'}), caption(1178, 1196, {text: 'Торговать'}), caption(1708, 1196, {text: 'Торговать'})];
    const ring: RingMeasure = {sig: 'div.con-coltile', label: '', box: [290, 975, 505, 300], ring: 5, raw: [3, 1, 505, 505]};
    expect(read(trade), 'CONTROL: with no cursor there').to.have.length(1);
    expect(judgeLayout(screen(trade, {viewport: [3840, 2160], page: [3840, 2160], rings: [ring]})).filter((f) => f.kind === 'step')).to.deep.equal([]);
    expect(judgeLayout(screen(trade, {viewport: [3840, 2160], page: [3840, 2160], hosts: [ring.box]})).filter((f) => f.kind === 'step'), 'a host whose ring is inset').to.deep.equal([]);
    // The start's queue, as the 4K stand read it: a plate hangs on the picture of its own card.
    const reasons = [caption(2050, 901, {text: 'Недостаточно M€', box: [2050, 901, 200, 36]}), caption(2342, 891, {text: 'Недостаточно M€', box: [2342, 891, 200, 36]})];
    const card = (x: number): UnitMeasure => ({sig: 'div.pcard', label: '', box: [x, 711, 256, 368], lost: [0, 0, 0, 0]});
    expect(read(reasons), 'CONTROL: the same two with no card under them').to.have.length(1);
    expect(judgeLayout(screen(reasons, {viewport: [3840, 2160], page: [3840, 2160], units: [card(2022), card(2314)]})).filter((f) => f.kind === 'step')).to.deep.equal([]);
  });

  it('THE CURSOR STANDS CLEAR OF THE WORDS BESIDE IT: a run its ring lies over is named by the run — where it lies is the engine\'s answer (`layout-audit-marks.spec.ts`)', () => {
    const read = screen([text()], {touched: [{sig: 'span.cleg__tname', label: '', text: 'Открытый конкурс', by: 'article.con-tender', px: 9}]});
    expect(judgeLayout(read).map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['cursor-over', 'cursor/over/span.cleg__tname', 9]]);
    expect(judgeLayout(read)[0].detail).to.contain('Открытый конкурс').and.to.contain('article.con-tender');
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

  it('THE TOP OF A LINE IS NO INK: a clip that takes less than a fifth of ONE line from the top cuts no glyph — more does, the bottom always does, and a read with no line is asked as before', () => {
    // A band's «+2»: a line of 48 px, six pixels of its top over its row's edge — its pill whole on the screen.
    const run = (over: Partial<TextMeasure>): TextMeasure => text({box: [100, 94, 60, 48], clip: [0, 100, 400, 300], clipBy: 'div.con-cards__strip', ...over});
    expect(kinds(screen([run({line: 48})])), 'six of forty-eight: the leading').to.deep.equal([]);
    expect(kinds(screen([run({line: 24})])), 'six of twenty-four: a glyph\'s top').to.deep.equal(['cut']);
    // (A paragraph of five lines is asked by ONE line, never by its whole box.)
    expect(kinds(screen([run({box: [100, 88, 60, 240], line: 48})])), 'twelve px of a five-line run').to.deep.equal(['cut']);
    // The bottom keeps no share: descenders are ink.
    expect(kinds(screen([run({box: [100, 200, 60, 48], clip: [0, 100, 400, 142], line: 48})])), 'six px off the bottom').to.deep.equal(['cut']);
    expect(kinds(screen([run({})])), 'a read that carries no line\'s height').to.deep.equal(['cut']);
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

  it('…and it is named WITH what stands on the page: a console screen and a desktop page are two classes', () => {
    const named = (root: string) => judgeLayout({...screen([], {page: [1920, 1300]}), root}).map((f) => f.cls);
    expect(named('div.topmost-player-home')).to.deep.equal(['page/scrolls/div.topmost-player-home']);
    expect(named('div.topmost-game-home')).to.deep.equal(['page/scrolls/div.topmost-game-home']);
    expect(named(''), 'a page with no root keeps the bare class').to.deep.equal(['page/scrolls']);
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
  describe('A CARD IS WHOLE — a unit cut by an ancestor or by the viewport, on a side nobody can scroll towards', () => {
    const unit = (over: Partial<UnitMeasure> = {}): UnitMeasure => ({sig: 'div.pcard', label: '', box: [600, 300, 320, 448], lost: [0, 0, 0, 0], ...over});
    const cards = (units: Array<UnitMeasure>, viewport: [number, number] = [1920, 1080]): LayoutRead => ({viewport, page: viewport, texts: [], skipped: 0, units});
    const said = (read: LayoutRead) => judgeLayout(read).map((f) => [f.kind, f.cls, f.px]);

    it('a whole card is silent — and so is a read older than the question', () => {
      expect(said(cards([unit()]))).to.deep.equal([]);
      expect(judgeLayout({viewport: [1920, 1080], page: [1920, 1080], texts: [], skipped: 0})).to.deep.equal([]);
    });

    it('CONTROL — the field cases: a reward card cut at the bottom by its stage, a stack cut in half by its band, the first card of a row cut at the left', () => {
      const reward = judgeLayout(cards([unit({box: [1255, 310, 340, 600], lost: [0, 0, 0, 140], clipBy: 'div.con-parl__stage'})]));
      expect(reward.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['unit-cut', 'unit/cut/div.pcard/div.con-parl__stage', 140]]);
      expect(reward[0].detail).to.contain('bottom').and.to.contain('div.con-parl__stage').and.to.contain('23 %');
      expect(said(cards([unit({box: [412, 850, 115, 172], lost: [0, 0, 0, 82], clipBy: 'div.con-start__played'})]))).to.deep.equal([['unit-cut', 'unit/cut/div.pcard/div.con-start__played', 82]]);
      expect(said(cards([unit({box: [20, 176, 428, 610], lost: [18, 0, 0, 0], clipBy: 'div.con-legacy__row'})]))).to.deep.equal([['unit-cut', 'unit/cut/div.pcard/div.con-legacy__row', 18]]);
    });

    it('the viewport cuts as an ancestor does — and is named', () => {
      const off = judgeLayout(cards([unit({box: [1700, 300, 320, 448]})]));
      expect(off.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['unit-cut', 'unit/cut/div.pcard/viewport', 100]]);
      expect(off[0].detail).to.contain('the viewport').and.to.contain('right');
    });

    it('a side the list can still scroll towards arrives at 0 from the read: a row half out of a list that scrolls is no cut', () => {
      expect(said(cards([unit({box: [600, 900, 320, 448], lost: [0, 0, 0, 0]})], [1920, 2160]))).to.deep.equal([]);
    });

    it('a hair of a frame is not a cut card: under 2 % of its length (and under the tolerance) it is silent; just over, it is named', () => {
      expect(said(cards([unit({lost: [0, 0, 0, 8], clipBy: 'div.band'})]))).to.deep.equal([]);
      expect(said(cards([unit({lost: [0, 0, 0, 10], clipBy: 'div.band'})]))).to.deep.equal([['unit-cut', 'unit/cut/div.pcard/div.band', 10]]);
      expect(said(cards([unit({box: [600, 300, 40, 56], lost: [0, 0, 0, 1.4], clipBy: 'div.band'})])), 'a small unit: the tolerance, never less').to.deep.equal([]);
    });

    it('a unit of which NOTHING is shown is not on the screen — parked or scrolled away, never «cut»', () => {
      expect(said(cards([unit({lost: [0, 448, 0, 0], clipBy: 'div.band'})]))).to.deep.equal([]);
      expect(said(cards([unit({lost: [200, 0, 121, 0], clipBy: 'div.band'})]))).to.deep.equal([]);
      expect(said(cards([unit({box: [2000, 300, 320, 448]})])), 'wholly past the viewport').to.deep.equal([]);
      // …while a sliver of it IS a cut card.
      expect(said(cards([unit({lost: [0, 400, 0, 0], clipBy: 'div.band'})]))).to.deep.equal([['unit-cut', 'unit/cut/div.pcard/div.band', 400]]);
    });
  });

  describe('NOTHING IS PAINTED OVER A TEXT, and nothing stands outside its tile', () => {
    const text = (over: Partial<TextMeasure> = {}): TextMeasure => ({
      sig: 'b.con-bot__num', label: '', text: '6', box: [640, 770, 60, 80], scrollable: false, ellipsis: false, ...over,
    });
    const screen = (texts: Array<TextMeasure>): LayoutRead => ({viewport: [1920, 1080], page: [1920, 1080], texts, skipped: 0});
    const said = (read: LayoutRead) => judgeLayout(read).map((f) => [f.kind, f.cls]);

    it('CONTROL — the field case: a number under a glyph of its own tile is COVERED', () => {
      const findings = judgeLayout(screen([text({cover: {sig: 'span.con-bot__glyph', at: 3, of: 3, shared: 0.09}})]));
      expect(findings.map((f) => [f.kind, f.cls])).to.deep.equal([['covered', 'text/covered/b.con-bot__num/span.con-bot__glyph']]);
      expect(findings[0].detail).to.contain('span.con-bot__glyph').and.to.contain('3 of the 3').and.to.contain('9 %');
    });

    it('AN END OF A LINE UNDER A NEIGHBOUR\'S PLATE is named, once, and only inside one tile', () => {
      // «Тендеров пока н» under the corporation chip of the next column: the three points along the run saw nothing.
      const end = {sig: 'span.con-cmpov__seat-corp', shared: 0.03, whole: 0.05};
      expect(said(screen([text({end})]))).to.deep.equal([['covered', 'text/covered-end/b.con-bot__num/span.con-cmpov__seat-corp']]);
      expect(said(screen([text({end: {...end, shared: 0.9}})])), 'another layer').to.deep.equal([]);
      expect(said(screen([text({end: {...end, whole: 1}})])), 'the tile\'s other face').to.deep.equal([]);
      expect(said(screen([text({end, cover: {sig: 'img.icon', at: 2, of: 3, shared: 0.09}})])), 'named by the cover already').to.deep.equal([['covered', 'text/covered/b.con-bot__num/img.icon']]);
      expect(said(screen([text({end, under: [0.9, 0.9, 0.9]})])), 'a run under another layer is not on the screen').to.deep.equal([]);
    });

    it('most of the points must agree: one corner of an icon over one end of a word is not a cover', () => {
      expect(said(screen([text({cover: {sig: 'img.icon', at: 1, of: 3, shared: 0.09}})]))).to.deep.equal([]);
      expect(said(screen([text({cover: {sig: 'img.icon', at: 2, of: 3, shared: 0.09}})]))).to.deep.equal([['covered', 'text/covered/b.con-bot__num/img.icon']]);
      expect(said(screen([text({cover: {sig: 'img.icon', at: 0, of: 0, shared: 0.09}})])), 'no point could be asked').to.deep.equal([]);
    });

    it('A WORD IS NEVER LAID OVER A WORD: two runs whose inks meet are named once, by both of their signatures', () => {
      // The field case: «Можно разыграть» under two neighbouring queue cards, the first line's tail over the second's head.
      const line = (over: Partial<TextMeasure> = {}): TextMeasure => text({sig: 'span.con-start__qread-verdict', text: 'Можно разыграть', box: [584, 376, 142, 20], line: 20, ...over});
      const pair = [line({over: {at: 1, sig: 'span.con-start__qread-verdict', text: 'Можно разыграть', w: 7, h: 20, line: 20}}), line({box: [719, 376, 142, 20]})];
      const findings = judgeLayout(screen(pair));
      expect(findings.map((f) => [f.kind, f.cls])).to.deep.equal([['overlap', 'text/overlap/span.con-start__qread-verdict/span.con-start__qread-verdict']]);
      expect(findings[0].detail).to.contain('«Можно разыграть» and «Можно разыграть»').and.to.contain('7×20 px');
    });

    it('…and what is NOT that: two lines set close (leading on leading), a hair of a meeting, a partner hidden on purpose, a run the cover already named', () => {
      const a = (over: TextMeasure['over'], more: Partial<TextMeasure> = {}): TextMeasure => text({sig: 'span.a', text: 'first', box: [100, 100, 120, 20], line: 20, over, ...more});
      const b = (more: Partial<TextMeasure> = {}): TextMeasure => text({sig: 'span.b', text: 'second', box: [100, 116, 120, 20], line: 20, ...more});
      // Stacked lines: the inks share a strip a fifth of a line high — leading over leading.
      expect(said(screen([a({at: 1, sig: 'span.b', text: 'second', w: 120, h: 4, line: 20}), b()])), 'leading on leading').to.deep.equal([]);
      // …from two fifths of the lower line it is a glyph on a glyph.
      expect(said(screen([a({at: 1, sig: 'span.b', text: 'second', w: 120, h: 8, line: 20}), b()])).map(([kind]) => kind), 'two fifths of a line').to.deep.equal(['overlap']);
      // A hair: under the audit's tolerance on either axis.
      expect(said(screen([a({at: 1, sig: 'span.b', text: 'second', w: 1, h: 20, line: 20}), b()])), 'a hair').to.deep.equal([]);
      // The partner is hidden on purpose (a shape that is shut): the two are not on the screen together.
      expect(said(screen([a({at: 1, sig: 'span.b', text: 'second', w: 40, h: 20, line: 20}), b({tight: [0, 0]})])), 'a partner that is shut').to.deep.equal([]);
      // The cover named the run already: once is enough.
      expect(said(screen([a({at: 1, sig: 'span.b', text: 'second', w: 100, h: 20, line: 20}, {cover: {sig: 'span.b', at: 3, of: 3, shared: 0.05}}), b()])).map(([kind]) => kind),
        'covered, and not named twice').to.deep.equal(['covered']);
    });

    it('TWO LAYERS ARE NOT ONE TILE: a dialog over a stage covers its words by design — the common ancestor is the screen', () => {
      expect(said(screen([text({cover: {sig: 'div.con-confirm__panel', at: 3, of: 3, shared: 1}})]))).to.deep.equal([]);
      expect(said(screen([text({cover: {sig: 'div.con-confirm__panel', at: 3, of: 3, shared: 0.35}})]))).to.deep.equal([]);
      expect(said(screen([text({cover: {sig: 'div.con-confirm__panel', at: 3, of: 3, shared: 0.34}})]))).to.deep.equal([['covered', 'text/covered/b.con-bot__num/div.con-confirm__panel']]);
    });

    it('A PLATE OF ANOTHER SURFACE over a text is named by what hangs there; a layer of the screen over it is not asked', () => {
      const over = (plate?: string, at = 3) => text({
        cover: {sig: 'span.con-dpile__label', at, of: 3, shared: 1, ...(plate === undefined ? {} : {plate})}, ...(at === 3 ? {under: [1, 1, 1]} : {}),
      });
      expect(said(screen([over('div.con-dpile')])), 'wholly beneath — and not let go as «under another layer»')
        .to.deep.equal([['beneath', 'text/beneath/b.con-bot__num/div.con-dpile']]);
      expect(said(screen([over('div.con-dpile', 2)]))).to.deep.equal([['beneath', 'text/beneath/b.con-bot__num/div.con-dpile']]);
      expect(said(screen([over('div.con-dpile', 1)])), 'it touches the end of the run').to.deep.equal([]);
      expect(said(screen([over(undefined)])), 'a workspace over the board').to.deep.equal([]);
      const tile = text({cover: {sig: 'img.icon', at: 3, of: 3, shared: 0.09, plate: 'img.icon'}});
      expect(said(screen([tile])), 'two things of one tile stay the cover\'s').to.deep.equal([['covered', 'text/covered/b.con-bot__num/img.icon']]);
    });

    it('A COVER AS LARGE AS THE TILE IS ITS OTHER FACE: the words of a card turned face down are not «covered»', () => {
      expect(said(screen([text({cover: {sig: 'img.con-deal-proxy__back', at: 3, of: 3, shared: 0.12, whole: 0.97}})]))).to.deep.equal([]);
      expect(said(screen([text({cover: {sig: 'img.con-deal-proxy__back', at: 3, of: 3, shared: 0.12, whole: 0.8}})]))).to.deep.equal([]);
      expect(said(screen([text({cover: {sig: 'span.con-bot__glyph', at: 3, of: 3, shared: 0.09, whole: 0.05}})]))).to.deep.equal([['covered', 'text/covered/b.con-bot__num/span.con-bot__glyph']]);
    });

    it('THE EDGE OF A LIST THAT STILL SCROLLS: a row passing under the pill that sticks to its list\'s edge is not «covered»', () => {
      // (The context panel on the handheld, 2026-12-08: a dossier row's «0», «→», «/3» under the «scroll» pill that
      // rides the bottom fade — one push of the stick from whole.)
      expect(said(screen([text({cover: {sig: 'div.con-inspector__more', at: 3, of: 3, shared: 0.2, passing: true}})]))).to.deep.equal([]);
      expect(said(screen([text({cover: {sig: 'div.con-inspector__more', at: 3, of: 3, shared: 0.2}})])), 'CONTROL — the same pill over a row the list cannot carry out')
        .to.deep.equal([['covered', 'text/covered/b.con-bot__num/div.con-inspector__more']]);
    });

    it('CONTROL — the field case: a number that hangs over the border of the next tile stands OUTSIDE its own', () => {
      const findings = judgeLayout(screen([text({text: '2', box: [866, 770, 36, 56], frame: {sig: 'section.con-info__zone', box: [372, 643, 493, 368]}})]));
      expect(findings.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['outside', 'text/outside/b.con-bot__num', 37]]);
      expect(findings[0].detail).to.contain('right edge').and.to.contain('section.con-info__zone');
    });

    it('a run inside its tile, or beyond it by less than the tolerance, is silent — and both laws may name one run', () => {
      expect(said(screen([text({frame: {sig: 'section.zone', box: [600, 700, 200, 200]}})]))).to.deep.equal([]);
      expect(said(screen([text({box: [741, 770, 60, 80], frame: {sig: 'section.zone', box: [600, 700, 200, 200]}})]))).to.deep.equal([]);
      expect(said(screen([text({box: [790, 770, 60, 80], cover: {sig: 'img.icon', at: 3, of: 3, shared: 0.1}, frame: {sig: 'section.zone', box: [600, 700, 200, 200]}})])))
        .to.deep.equal([['covered', 'text/covered/b.con-bot__num/img.icon'], ['outside', 'text/outside/b.con-bot__num']]);
    });

    it('ABOVE AND BELOW the box of a run is the box of its LINE — leading is no ink: a digit a hair taller than its pill stands inside it; sideways there is no leading', () => {
      const pill = {sig: 'span.con-tagmx__numwrap', box: [640, 774, 60, 72] as [number, number, number, number]};
      expect(said(screen([text({frame: pill})])), '4 px of an 80 px line over the top').to.deep.equal([]);
      expect(said(screen([text({box: [640, 750, 60, 80], frame: pill})])), '24 px over the top is the glyph itself').to.deep.equal([['outside', 'text/outside/b.con-bot__num']]);
      expect(said(screen([text({box: [636, 774, 60, 72], frame: pill})])), '4 px over the LEFT is ink').to.deep.equal([['outside', 'text/outside/b.con-bot__num']]);
    });

    it('A TILE IS ASKED OF WHAT IS SEEN OF THE RUN: the lines a clamp holds back are not «outside» the tile under them', () => {
      // A caption of a row in a list that scrolls, clamped to two lines of five: its text's box runs 41 px under its
      // tile, its own clamp shows two lines of it (the first nightly census named it «outside»: the «cut» of a row in a
      // scrolling list is not asked, and the tile was asked of the whole text).
      const tile = {sig: 'div.con-cardactions__tile', box: [300, 200, 400, 120] as [number, number, number, number]};
      const caption = text({sig: 'p.con-cardactions__desc', box: [320, 261, 360, 100], clip: [320, 261, 360, 44], scrollable: true, ellipsis: true, frame: tile});
      expect(said(screen([caption]))).to.deep.equal([]);
      // CONTROL — the same text with nothing clamping it DOES stand under its tile.
      const px = (read: LayoutRead) => judgeLayout(read).map((f) => [f.kind, f.cls, f.px]);
      expect(px(screen([text({sig: 'p.con-cardactions__desc', box: [320, 261, 360, 100], frame: tile})])))
        .to.deep.equal([['outside', 'text/outside/p.con-cardactions__desc', 41]]);
      // …and what a clip leaves of a run may itself stand outside (a clip wider than the tile): asked of what is seen.
      expect(px(screen([text({sig: 'p.con-cardactions__desc', box: [320, 261, 360, 100], clip: [320, 261, 360, 80], scrollable: true, frame: tile})])))
        .to.deep.equal([['outside', 'text/outside/p.con-cardactions__desc', 21]]);
    });

    it('A FRAMED BAND HOLDS SOMETHING, and a warning sign in the copy is listed — two worklist classes', () => {
      const band = judgeLayout({viewport: [1920, 1080], page: [1920, 1080], texts: [], skipped: 0, empties: [{sig: 'div.con-start__carried', label: '', box: [38, 860, 1844, 60]}]});
      expect(band.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['empty-frame', 'frame/empty/div.con-start__carried', 60]]);
      expect(band[0].detail).to.contain('1844×60').and.to.contain('nothing painted');
      const sign = judgeLayout(screen([text({sig: 'div.con-start__warn', text: '⚠ Не исполнено: Авантюра: проекты'}), text({text: 'Не исполнено'})]));
      expect(sign.map((f) => [f.kind, f.cls])).to.deep.equal([['warning-sign', 'copy/warning-sign/div.con-start__warn']]);
      expect(said(screen([text({text: '⚠ hidden', tight: [1, 1]})])), 'a sign nobody sees is not listed').to.deep.equal([]);
    });

    it('A SIZE NOBODY GAVE: a run painted at the page\'s own size where that size did not grow with the couch is named — a small one a rule chose is not', () => {
      const couch = (em: number, unscaled?: number) => judgeLayout({viewport: [3840, 2160], page: [3840, 2160], floor: 32, ...(unscaled === undefined ? {} : {unscaled}), skipped: 0,
        texts: [text({sig: 'span.con-vpx__inspect-desc', em})]}).map((f) => [f.kind, f.cls, f.px]);
      expect(couch(27, 27)).to.deep.equal([['unscaled', 'text/unscaled/span.con-vpx__inspect-desc', 5]]);
      expect(couch(28, 27), 'a quiet voice of .7rem').to.deep.equal([]);
      expect(couch(27.2, 27), 'a size a rule gave, a hair off the page\'s own').to.deep.equal([]);
      expect(couch(27), 'a page whose own size is over the floor (1080)').to.deep.equal([]);
    });

    it('A PLATE KEEPS TO ITS COLUMN: one that runs past the edge its neighbours keep is named by the column', () => {
      const out = judgeLayout({viewport: [1920, 1080], page: [1920, 1080], texts: [], skipped: 0,
        jutting: [{sig: 'div.con-src__plate', column: 'div.con-context__source', label: 'ИСТОЧНИК', box: [1497, 278, 415, 38], px: 23}]});
      expect(out.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['frame-out', 'frame/out/div.con-src__plate/div.con-context__source', 23]]);
    });

    it('A CARD LIES ACROSS NO PLATE BUT ITS OWN: named by what holds the card and by the plate', () => {
      const out = judgeLayout({viewport: [3840, 2160], page: [3840, 2160], texts: [], skipped: 0,
        across: [{sig: 'div.con-start__qcard', plate: 'aside.con-start__played', label: 'Research Network', box: [1957, 1007, 384, 552], px: 166}]});
      expect(out.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['unit-across', 'unit/across/div.con-start__qcard/aside.con-start__played', 166]]);
    });

    it('ONE SCREEN AT A TIME: another screen standing with the board\'s quick wheel is named by it; the wheel alone is silent', () => {
      const together = judgeLayout({...screen([text()]), wheelWith: 'reveal'});
      expect(together.map((f) => [f.kind, f.cls])).to.deep.equal([['over-wheel', 'surfaces/over-wheel/reveal']]);
      expect(together[0].detail).to.contain('quick wheel');
      expect(kinds(screen([text()]))).to.deep.equal([]);
    });

    it('WORDS, NEVER THEIR BLANK: a slot nobody filled and a group of forms nobody chose from are named, read by the whole run', () => {
      const blank = judgeLayout(screen([text({sig: 'span.con-ovrich', text: 'простаивала 4 {поколение|поко', template: '{поколение|поколения|поколений}'}), text({text: 'простаивала 4 поколения'})]));
      expect(blank.map((f) => [f.kind, f.cls])).to.deep.equal([['template', 'copy/template/span.con-ovrich']]);
      expect(blank[0].detail).to.contain('{поколение|поколения|поколений}');
      expect(kinds(screen([text({text: 'x', template: '${0}', under: [0.9, 0.9, 0.9]})])), 'a blank under another layer is not on the screen').to.deep.equal([]);
    });

    it('A MARK PARTS TWO THINGS OF ONE LINE: a dot alone at a line\'s end and a line that opens with a colon are named — hidden ones are not', () => {
      const left = judgeLayout(screen([text({sig: 'span.con-src__plate-sep', text: '·', line: 24, hang: {edge: 'end', mark: '·'}})]));
      expect(left.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['hang', 'text/hang/span.con-src__plate-sep', 24]]);
      expect(left[0].detail).to.contain('alone at the end of a line');
      expect(judgeLayout(screen([text({text: ': 2 делегата', hang: {edge: 'start', mark: ':'}})]))[0].detail).to.contain('opens with the «:»');
      expect(kinds(screen([text({hang: {edge: 'end', mark: '·'}, under: [0.9, 0.9, 0.9]}), text()])), 'under another layer; a run with no mark').to.deep.equal([]);
    });

    it('A PICTURE IS SHOWN WHOLE: a sprite painted at its file\'s size in a smaller box is named with both sizes', () => {
      const art = judgeLayout({viewport: [3840, 2160], page: [3840, 2160], texts: [], skipped: 0, crops: [
        {sig: 'i.con-tans__unit', label: '', box: [2281, 1137, 30, 30], art: [512, 512], own: [38, 38], file: 'fighter.png'}]});
      expect(art.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['cropped', 'art/cropped/i.con-tans__unit', 474]]);
      expect(art[0].detail).to.contain('fighter.png').and.to.contain('512×512').and.to.contain('38×38');
    });

    it('A FACE IS MADE SMALL BY ZOOM: a card squeezed narrower than its sheet is named by its host', () => {
      const face = judgeLayout({viewport: [3840, 2160], page: [3840, 2160], texts: [], skipped: 0, squeezed: [
        {sig: 'span.con-composer__lane-mini', label: 'lane-card', box: [1723, 1056, 136, 456], own: 136, sheet: 320}]});
      expect(face.map((f) => [f.kind, f.cls, f.px])).to.deep.equal([['squeezed', 'art/squeezed/span.con-composer__lane-mini', 184]]);
      expect(face[0].detail).to.contain('320 px').and.to.contain('136 px');
    });

    it('AN ICON DRAWS ITS PICTURE: a box that names a sprite nobody paints is named with its key', () => {
      const hole = judgeLayout({viewport: [3840, 2160], page: [3840, 2160], texts: [], skipped: 0, holes: [
        {sig: 'i.con-ptsel__imp-icon', label: '', box: [2180, 1230, 44, 44], key: 'card-resource-resources'}]});
      expect(hole.map((f) => [f.kind, f.cls])).to.deep.equal([['missing', 'art/missing/i.con-ptsel__imp-icon/card-resource-resources']]);
    });

    it('text hidden on purpose is asked nothing', () => {
      expect(said(screen([text({tight: [1, 1], cover: {sig: 'img.icon', at: 3, of: 3, shared: 0.1}, frame: {sig: 'section.zone', box: [0, 0, 10, 10]}})]))).to.deep.equal([]);
    });
  });
  describe('UNDER ANOTHER LAYER OF THE SCREEN a run is not on the screen', () => {
    it('hidden at every point asked by something of another layer: nothing is asked of it — no cut, no «outside», nothing off the screen, no sign', () => {
      const under = [0.9, 0.9, 0.9];
      expect(kinds(screen([text({box: [100, 100, 200, 24], clip: [100, 100, 150, 24], under})]))).to.deep.equal([]);
      expect(kinds(screen([text({box: [1800, 100, 200, 24], under})]))).to.deep.equal([]);
      expect(kinds(screen([text({frame: {sig: 'div.board-cont', box: [0, 0, 150, 110]}, under})]))).to.deep.equal([]);
      expect(kinds(screen([text({text: '⚠ a notice', under})]))).to.deep.equal([]);
    });

    it('CONTROL — the same runs with nothing over them are named, each by its class', () => {
      expect(kinds(screen([text({box: [100, 100, 200, 24], clip: [100, 100, 150, 24]})]))).to.deep.equal(['cut']);
      expect(kinds(screen([text({box: [1800, 100, 200, 24]})]))).to.deep.equal(['off-screen']);
      expect(kinds(screen([text({frame: {sig: 'div.board-cont', box: [0, 0, 150, 110]}})]))).to.deep.equal(['outside']);
      expect(kinds(screen([text({text: '⚠ a notice'})]))).to.deep.equal(['warning-sign']);
    });

    it('a run under a thing of ITS OWN tile at every point is the question of the cover — everything else is still asked of it', () => {
      const local = [0.04, 0.04, 0.04];
      expect(underAnotherLayer(text({under: local}))).to.equal(false);
      expect(kinds(screen([text({box: [100, 100, 200, 24], clip: [100, 100, 150, 24], under: local})]))).to.deep.equal(['cut']);
      // One point of three under a thing of its own tile: half in its tile, half under a dialog — it is on the screen.
      expect(underAnotherLayer(text({under: [0.9, 0.04, 0.9]}))).to.equal(false);
    });

    it('a read older than the question (no `under`) is asked as before', () => {
      expect(underAnotherLayer(text())).to.equal(false);
    });
  });
});
