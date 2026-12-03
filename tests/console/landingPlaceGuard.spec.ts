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
 * layout: 0.00 %, as on the shelf). (The one-pixel ring of the frame before it is NOT this: it is the seat's own
 * hairline and shadow, which arrive with the card.)
 *
 * The law: a place marked `data-landing-laid` is centred by layout (auto margins, alignment). A transform may MOVE a
 * place — an entrance, a tuck — it is never what the place rests on.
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
