import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A LANDING PLACE RESTS WHERE THE BROWSER CAN SNAP IT — the static guard.
 *
 * A flying copy is laid on whole pixels at its touchdown (`heroTouchdownLayout`), and the place it hands its card
 * over to is painted on whole pixels too — WHEN LAYOUT PUTS IT THERE: a box at x .5 is snapped by the browser, a box
 * offset by `transform: translateY(-50%)` of a fractional height is not. The start's effect-source seat was centred
 * that way: its card was painted at y 926.8 (4K), re-sampled, and the hand-over re-drew the art's edges — 2.2 % of the
 * card's pixels in the second frame after the copy went (the film on the Steam Machine, 2026-12-03; centred by
 * layout: 0.00 %, as on the shelf).
 *
 * The law: a place marked `data-landing-laid` is centred by layout (auto margins, alignment). A transform may MOVE a
 * place — an entrance, a tuck — it is never what the place rests on.
 *
 * WHAT A PLACE WEARS IS THE PLACE'S — the second law of the same seat. The one-pixel ring of the FIRST frame after the
 * copy went (1.5 % of the seat's pixels, the same films) was the seat's hairline and shadow: they stand OUTSIDE the
 * card's box, where no copy covers them, and they stood on the card — which a hand-over hides and shows by a snap
 * (`.con-deal-hold`). So they arrived in the frame the landed copy went, and left in one frame under a departing one.
 * A ring, a shadow, a plate outside the card's box is drawn by an element the snap does not touch, on its own clock.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const less = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8');
const scene = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'console', 'ConsoleStartScene.vue'), 'utf8');

/** The body of the FIRST rule `&__<name> {` inside the `.con-start` block (comments blanked). */
function startRule(name: string): string {
  const start = less.indexOf('\n.con-start {');
  expect(start, 'the .con-start block').to.be.greaterThan(-1);
  const at = less.indexOf(`\n    &__${name} {`, start);
  expect(at, `the rule of .con-start__${name}`).to.be.greaterThan(-1);
  const body = less.slice(at, less.indexOf('\n    }', at));
  return body.replace(/\/\*[\s\S]*?\*\//g, '');
}

describe('a landing place rests where the browser can snap it', () => {
  it('the start\'s effect-source seat is still the place the played hero lands on', () => {
    // (If the mark moves to another element, this guard moves with it — or it guards nothing.)
    expect(scene).to.match(/class="con-start__embedsource-card"[\s\S]{0,400}data-landing-laid/);
  });

  it('the seat\'s column is centred by layout — no transform in its resting rule', () => {
    const rule = startRule('embedsource');
    expect(rule, 'a resting transform puts the card on a fraction of a pixel').to.not.match(/\btransform\s*:/);
    expect(rule, 'no translate either').to.not.match(/\btranslate\s*:/);
    expect(rule).to.match(/margin-block:\s*auto/);
    expect(rule).to.match(/top:\s*0;[\s\S]*bottom:\s*0;/);
    expect(rule).to.match(/height:\s*fit-content/);
  });

  it('the seat\'s card itself rests on no transform', () => {
    expect(startRule('embedsource-card')).to.not.match(/\btransform\s*:/);
  });
});

/** The bodies of EVERY rule of the `.con-start` block whose subject is `&__<name>` (the last compound of one of its
 *  selectors) — comments blanked. */
function rulesOfSubject(name: string, sheet: string = less): Array<string> {
  const block = sheet.slice(sheet.indexOf('\n.con-start {')).replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
  const bodies: Array<string> = [];
  const subject = new RegExp(`&__${name}\\s*(?:,[^{]*)?\\{`, 'g');
  for (let m = subject.exec(block); m !== null; m = subject.exec(block)) {
    const open = m.index + m[0].length;
    bodies.push(block.slice(open, block.indexOf('\n    }', open)));
  }
  return bodies;
}

describe('what a place wears is the place\'s, never the card\'s', () => {
  it('the card a hand-over snaps wears nothing outside its box — no rule of the seat\'s card declares a box-shadow', () => {
    const rules = rulesOfSubject('embedsource-card');
    // (The scan sees the card's rules — the base one and the larger seat's — or it guards nothing.)
    expect(rules.length, 'the rules whose subject is the seat\'s card').to.be.greaterThan(1);
    rules.forEach((body) => expect(body, 'a shadow on the held card arrives and leaves in the hand-over\'s frame').to.not.match(/\bbox-shadow\s*:/));
  });

  it('the scan SEES a shadow on the held card (the sheet as it stood, planted)', () => {
    // (Planted in the START's block: the hydro seat's rule of the same name stands earlier in the sheet.)
    const at = less.indexOf('\n    &__embedsource-card {', less.indexOf('\n.con-start {'));
    expect(at, 'the seat card\'s rule in the start\'s block').to.be.greaterThan(-1);
    const head = '\n    &__embedsource-card {';
    const planted = less.slice(0, at) + head + '\n        box-shadow: 0 .7rem 1.6rem rgba(0, 0, 0, 0.45), 0 0 0 .06rem cyan;' + less.slice(at + head.length);
    expect(rulesOfSubject('embedsource-card', planted).some((body) => /\bbox-shadow\s*:/.test(body))).to.eq(true);
  });

  it('the place\'s ring is its own element: unseen until a card is seated, fading through the motion scale, put out by a departing seat', () => {
    const ring = startRule('embedsource-ring');
    expect(ring).to.match(/\bbox-shadow\s*:/);
    expect(ring).to.match(/opacity:\s*0;/);
    expect(ring, 'the ring fades on its own clock, scaled by the motion setting').to.match(/transition:\s*opacity\s+calc\(\d+ms \* var\(--motion-scale, 1\)\)/);
    const seated = less.indexOf('&__embedsource-place:has(> &__embedsource-card:not(.con-deal-hold)) > &__embedsource-ring {');
    const departing = less.indexOf('&__embedsource--departing &__embedsource-place:has(> &__embedsource-card) > &__embedsource-ring {');
    expect(seated, 'the ring is seen in a place whose card is NOT held').to.be.greaterThan(-1);
    expect(departing, 'a departing seat puts it out — declared AFTER the seated rule (equal weight: the later wins)').to.be.greaterThan(seated);
    expect(less.slice(seated, less.indexOf('}', seated))).to.match(/opacity:\s*1;/);
    expect(less.slice(departing, less.indexOf('}', departing))).to.match(/opacity:\s*0;/);
  });

  it('in the scene the ring is the card\'s sibling in the place, and stands BEFORE it — painted under the card, as a box\'s own shadow is', () => {
    // (After the card it would be painted OVER whatever of the card leaves its box — a lifted card under its seat's hairline.)
    expect(scene).to.match(/<div class="con-start__embedsource-place">\s*<i class="con-start__embedsource-ring" aria-hidden="true"><\/i>\s*<div class="con-start__embedsource-card"/);
    expect(scene.match(/class="con-start__embedsource-ring"/g)?.length, 'one ring, one seat').to.eq(1);
  });
});
