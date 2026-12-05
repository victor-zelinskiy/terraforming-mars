import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE CURSOR IS WHOLE — the static guard (`.claude/rules/console-ui.md` § THE CURSOR, law 6).
 *
 * The start's summary is a scroller, and the first tile of each of its rows stood on its very edge: the cursor lifts a
 * tile and rings it OUTSIDE its box, and the ring had a top, a right side and a bottom — and no left side (the Steam
 * Machine's own 4K screenshot, 2026-12-05; the layout audit's `cursor/cut`, red on four presets). The pane now bleeds
 * into the frame's padding by the cursor's reach.
 *
 * The proof in a browser is the audit's (`start-scene-profiles.spec.ts` — the cursor on the first tile of each row, on
 * four presets; its planted control in `console-motion-continuity.spec.ts`). This guard is the cheap net under it:
 *   ① the audit reads the token the cursor grammar WRITES (a renamed token would leave it reading no cursor at all —
 *      and «no cursor was cut» would be true for ever);
 *   ② the summary's bleed is a padding and the SAME negative margin (the content line stands), the prewarm takes
 *      neither (its box is written from a pane with no bleed), and the bleed fits the frame's own padding on every
 *      profile.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const less = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n');
const audit = fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'layoutAudit.ts'), 'utf8').replace(/\r\n/g, '\n');

/** The body of the first rule that opens with `head` at or after `from` (brace-matched). */
function ruleBody(source: string, head: string, from = 0): string {
  const at = source.indexOf(head, from);
  if (at < 0) {
    return '';
  }
  const open = source.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') {
      depth++;
    } else if (source[i] === '}' && --depth === 0) {
      return source.slice(open + 1, i);
    }
  }
  return '';
}
/** A length in rem out of a declaration (`NaN` — not a plain rem length). */
function rem(value: string | undefined): number {
  const m = /^\s*(-?[\d.]+)rem\s*$/.exec(value ?? '');
  return m === null ? NaN : Number(m[1]);
}

describe('the cursor is whole', () => {
  describe('① the audit reads the cursor\'s own token', () => {
    it('the grammar writes `--con-cursor-on` — at rest in every mixin, on the cursor in `.con-cursor-on()`', () => {
      for (const mixin of ['.con-cursor(@shadow;', '.con-cursor-shadow(@transform', '.con-cursor-glow()', '.con-cursor-ring(@shadow;']) {
        expect(ruleBody(less, mixin), `${mixin}…`).to.match(/--con-cursor-on:\s*0;/);
      }
      expect(ruleBody(less, '.con-cursor-on() {')).to.match(/--con-cursor-on:\s*var\(--con-cursor-gate, 1\);/);
    });

    it('…and the audit finds a cursor host by that very token, on the host where it turns ON', () => {
      expect(audit).to.contain('getPropertyValue(\'--con-cursor-on\')');
      // The token inherits: the host is where it is on while its parent's is not.
      expect(audit).to.match(/!lit\(el\) \|\| lit\(el\.parentElement\)/);
    });

    it('CONTROL — a grammar that wrote another token would leave the audit reading no cursor', () => {
      const renamed = less.replace(/--con-cursor-on/g, '--con-cursor-lit');
      expect(ruleBody(renamed, '.con-cursor-on() {')).to.not.match(/--con-cursor-on:/);
    });
  });

  describe('② the start\'s summary bleeds by the cursor\'s reach', () => {
    const start = less.indexOf('\n.con-start {');
    const summary = ruleBody(less, '    &__summary {', start);
    const prewarm = ruleBody(less, '    &__summary--prewarm {', start);
    const bleed = rem(/--con-start-summary-bleed:\s*([^;]+);/.exec(summary)?.[1]);

    it('the scan reads the summary\'s own rules', () => {
      expect(start).to.be.greaterThan(-1);
      expect(summary).to.contain('display: flex');
      expect(prewarm).to.contain('position: absolute');
    });

    it('the bleed is a padding and the SAME negative margin — the clip\'s edge moves out, the content line stands', () => {
      expect(bleed, 'the bleed is a plain rem length').to.be.greaterThan(0);
      expect(summary).to.match(/margin-left:\s*calc\(-1 \* var\(--con-start-summary-bleed\)\);/);
      expect(summary).to.match(/padding-left:\s*var\(--con-start-summary-bleed\);/);
    });

    it('the bleed holds the cursor\'s reach: the ring, and the lift of the widest tile the fit can make', () => {
      // The lift is 4 % of the tile about its centre (2 % a side); the fit's largest zoom makes an identity tile
      // 320 px × 0.86 × 1.12 = 308 px wide at ui scale 1 (16 px to the rem) — 0.39 rem a side. The ring is
      // `--con-focus-ring` (0.1 rem; the TV widens it to under 0.2).
      const lift = (320 * 0.86 * 1.12 * 0.02) / 16;
      expect(bleed).to.be.at.least(lift + 0.2);
    });

    it('…and never more than the frame\'s own padding, on every profile (the bleed stays inside the frame)', () => {
      const frame = ruleBody(less, '    &__frame {', less.indexOf('THE WORKSPACE PLATE', start) - 200);
      const base = /padding:\s*[\d.]+rem\s+([\d.]+)rem\s+[\d.]+rem;/.exec(frame);
      expect(base, 'the frame\'s padding (top · sides · bottom)').to.not.eq(null);
      const sides = [Number(base![1])];
      // The profiles' own frames (`.con-start { &__frame { … padding: … } }` further down the sheet).
      for (const m of less.matchAll(/\.con-start \{[\s\S]{0,2400}?&__frame \{[^}]*?padding:\s*[\d.]+rem\s+([\d.]+)rem(?:\s+[\d.]+rem)?;/g)) {
        sides.push(Number(m[1]));
      }
      expect(sides.length, 'the base frame and at least one profile\'s').to.be.greaterThan(1);
      for (const side of sides) {
        expect(bleed, `a frame with ${side} rem at its sides`).to.be.at.most(side);
      }
    });

    it('the prewarm takes no bleed: its box is written from a pane that has none', () => {
      expect(prewarm).to.match(/margin-left:\s*0;/);
      expect(prewarm).to.match(/padding-left:\s*0;/);
      expect(prewarm).to.match(/box-sizing:\s*border-box;/);
    });

    it('CONTROL — the pane as it stood (no bleed) is told apart', () => {
      const stood = summary.replace(/--con-start-summary-bleed:[^;]+;/, '').replace(/margin-left:[^;]+;/, '').replace(/padding-left:[^;]+;/, '');
      expect(stood).to.not.match(/margin-left:/);
      expect(rem(/--con-start-summary-bleed:\s*([^;]+);/.exec(stood)?.[1])).to.be.NaN;
    });
  });
});
