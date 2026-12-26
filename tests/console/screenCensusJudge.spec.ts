import {expect} from 'chai';
import {judgeScreens} from '../e2e/screenCensusJudge';
import type {ScreenSeen} from '../e2e/screenReader';
import type {LayoutRead, TextMeasure, UnitMeasure} from '../e2e/layoutAuditJudge';

/*
 * THE JUDGE HALF OF THE SCREEN CENSUS (`tests/e2e/screenCensusJudge.ts`; the page half is played by
 * `tests/client/screenCensusReader.spec.ts`, what a read MEANS by `layoutAuditJudge.spec.ts`).
 *
 * A SCENE IS READ WHILE IT MOVES — it never rests — and a screen that moves carries things across its edges: a plate
 * flying in from beyond the viewport is «off-screen» for the frames of its flight. So a moving screen is looked at
 * TWICE, and only what both looks name stands: the oceans' scale cut through its digits for the whole of a scene is
 * where it was a quarter of a second later; the plate is not.
 */
describe('the screen census\'s judge — a moving screen is believed on its second look', () => {
  const KEY = '1920×1080 | board | terraformed show pfocus+pfocus-ceremony+pfocus-settled | ';
  const text = (over: Partial<TextMeasure> = {}): TextMeasure => ({
    sig: 'div.arc-scale__tick', label: '', text: '5', box: [900, 1070, 20, 24], scrollable: false, ellipsis: false, ...over,
  });
  const read = (texts: Array<TextMeasure>, units: Array<UnitMeasure> = []): LayoutRead => ({viewport: [1920, 1080], page: [1920, 1080], texts, skipped: 0, units});
  const seen = (r: LayoutRead, over: Partial<ScreenSeen> = {}): ScreenSeen => ({key: KEY, f: 1, moving: false, read: r, ...over});
  const classes = (screens: Array<ScreenSeen>) => judgeScreens(screens).map((v) => v.findings.map((f) => f.cls));

  it('a screen read at rest is asked everything, at once', () => {
    const verdicts = judgeScreens([seen(read([text({text: '⚠ a notice', box: [100, 100, 200, 24]})]))]);
    expect(verdicts.map((v) => v.findings.map((f) => f.kind))).to.deep.equal([['warning-sign']]);
    expect(verdicts[0].unconfirmed).to.equal(undefined);
  });

  it('the administrator\'s stand is no screen of a game: seen, and not judged', () => {
    const r = read([text({text: '⚠ a notice', box: [100, 100, 200, 24]})]);
    expect(classes([seen(r, {blocks: ['cm-stand', 'con-rxpg']}), seen(r, {key: KEY + 'game', blocks: ['con-root']})]).map((found) => found.length)).to.deep.equal([0, 1]);
  });

  it('a moving screen whose two looks name the same thing HOLDS it: the scale cut through its digits', () => {
    const cut = read([text()]); // 14 px of a digit under the viewport's bottom edge
    expect(classes([seen(cut, {moving: true}), seen(cut, {moving: true, confirm: true, f: 16})]))
      .to.deep.equal([['text/off-screen/div.arc-scale__tick']]);
  });

  it('a verdict names the picture of its screen\'s FIRST look — and wears no picture where the pass took none', () => {
    const cut = read([text()]);
    const still = read([text({text: 'a label', box: [100, 100, 200, 24]})]);
    const verdicts = judgeScreens([
      seen(cut, {moving: true, shot: '1920x1080-k1-1'}), seen(cut, {moving: true, confirm: true, shot: '1920x1080-k1-2'}),
      seen(still, {shot: '1920x1080-k1-3'}),
      seen(still),
    ]);
    expect(verdicts.map((v) => v.shot)).to.deep.equal(['1920x1080-k1-1', '1920x1080-k1-3', undefined]);
    expect('shot' in verdicts[2], 'no key at all — a census without pictures reads as it always did').to.equal(false);
  });

  it('a verdict carries the blocks its screen\'s first look saw drawn — and none where the look named none', () => {
    const r = read([text({text: 'a label', box: [100, 100, 200, 24]})]);
    const verdicts = judgeScreens([seen(r, {blocks: ['con-dacts', 'con-root'], profile: 'tv'}), seen(r, {key: KEY + 'other'})]);
    expect(verdicts.map((v) => v.blocks)).to.deep.equal([['con-dacts', 'con-root'], undefined]);
    expect(verdicts.map((v) => v.profile), 'and the profile that drew it').to.deep.equal(['tv', undefined]);
  });

  it('…and the second look is its first look\'s — never a screen of its own', () => {
    const cut = read([text()]);
    expect(judgeScreens([seen(cut, {moving: true}), seen(cut, {moving: true, confirm: true})]).length).to.equal(1);
  });

  it('what a flight carries across the edge is elsewhere by the second look — and is not named', () => {
    const flying = text({sig: 'div.con-gen__plate', text: 'ПОКОЛЕНИЕ 7', box: [1800, 400, 300, 40]});
    const landed = text({sig: 'div.con-gen__plate', text: 'ПОКОЛЕНИЕ 7', box: [1500, 400, 300, 40]});
    const closer = text({sig: 'div.con-gen__plate', text: 'ПОКОЛЕНИЕ 7', box: [1700, 400, 300, 40]});
    expect(classes([seen(read([flying]), {moving: true}), seen(read([landed]), {moving: true, confirm: true})])).to.deep.equal([[]]);
    // Still across the edge, but by another amount: it MOVES — a held cut does not.
    expect(classes([seen(read([flying]), {moving: true}), seen(read([closer]), {moving: true, confirm: true})])).to.deep.equal([[]]);
  });

  it('a line that lives inside a scene is asked for its words: «…» and a print under the couch\'s floor, held by both looks', () => {
    const word = (over: Partial<TextMeasure>): LayoutRead => ({...read([text({sig: 'span.con-band__kicker', text: 'ВАША НАГРАДА', ...over})]), floor: 32});
    const twice = (first: LayoutRead, second: LayoutRead) => classes([seen(first, {moving: true}), seen(second, {moving: true, confirm: true})]);
    const cut = word({box: [100, 100, 118, 24], clip: [100, 100, 25, 24], ellipsis: true, em: 40});
    const atRest = classes([seen(cut)]);
    expect(atRest, 'the premise: a resting screen names it').to.deep.equal([['text/ellipsis/span.con-band__kicker']]);
    expect(twice(cut, cut)).to.deep.equal(atRest);
    expect(twice(cut, word({box: [100, 100, 118, 24], clip: [100, 100, 80, 24], ellipsis: true, em: 40})), 'a box that opens is a motion').to.deep.equal([[]]);
    const small = word({box: [100, 100, 118, 24], em: 22});
    expect(twice(small, small)).to.deep.equal([['text/tiny/span.con-band__kicker']]);
    expect(twice(small, word({box: [100, 100, 130, 30], em: 29})), 'a print that grows is a motion').to.deep.equal([[]]);
  });

  it('a moving screen is asked only what holds through a motion', () => {
    const sign = read([text({text: '⚠ a notice', box: [100, 100, 200, 24]})]);
    expect(classes([seen(sign, {moving: true}), seen(sign, {moving: true, confirm: true})])).to.deep.equal([[]]);
    const card: UnitMeasure = {sig: 'div.pcard', label: '', box: [100, 900, 200, 280], lost: [0, 0, 0, 0]};
    const held = read([], [card]);
    expect(classes([seen(held, {moving: true}), seen(held, {moving: true, confirm: true})])).to.deep.equal([['unit/cut/div.pcard/viewport']]);
  });

  it('a moving screen whose second look never came says nothing — and says that it does', () => {
    const cut = read([text()]);
    const alone = judgeScreens([seen(cut, {moving: true})]);
    expect(alone.map((v) => [v.unconfirmed, v.findings.length])).to.deep.equal([[true, 0]]);
    // The next read is ANOTHER screen's: no second look of this one.
    const other = judgeScreens([seen(cut, {moving: true}), seen(read([]), {key: `${KEY}ДЕЙСТВИЯ КАРТ`})]);
    expect(other.map((v) => v.unconfirmed)).to.deep.equal([true, undefined]);
    // …and a second look that stands alone (its first one fell to the recorder's cap) is nobody's.
    expect(judgeScreens([seen(cut, {moving: true, confirm: true})])).to.deep.equal([]);
  });

  it('a FLIGHT LOOK is the coverage map\'s evidence alone — judged for nothing, and no second look of the screen it fell between', () => {
    const cut = read([text()]);
    const flight = seen(read([]), {key: '1920×1080 | flight |  | ', moving: true, flight: true, blocks: ['con-armfly'], profile: 'tv'});
    const verdicts = judgeScreens([seen(cut, {moving: true}), flight, seen(cut, {moving: true, confirm: true, f: 16})]);
    expect(verdicts.map((v) => [v.flight, v.unconfirmed, v.findings.map((f) => f.cls)]), 'the screen keeps its second look')
      .to.deep.equal([[undefined, undefined, ['text/off-screen/div.arc-scale__tick']], [true, undefined, []]]);
    expect([verdicts[1].blocks, verdicts[1].profile, verdicts[1].moving]).to.deep.equal([['con-armfly'], 'tv', true]);
  });

  it('CONTROL — believed on ONE look, the flight is a class', () => {
    const flying = read([text({sig: 'div.con-gen__plate', text: 'ПОКОЛЕНИЕ 7', box: [1800, 400, 300, 40]})]);
    // (What a single look would have said — the judge of a screen at rest, asked of the flight's frame.)
    expect(classes([seen(flying)])).to.deep.equal([['text/off-screen/div.con-gen__plate']]);
  });
});
