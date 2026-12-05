import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A COPY HANDS OVER TO A SLOT AT REST — the static guard (`src/client/console/startDockMotion.ts` § handoff).
 *
 * The start's flights reveal the real slot UNDER the copy and take the copy away two frames later. The reveal used to
 * open the slot's cursor gate under the copy: a focused queue card grew 6 % from its foot while its copy stood at the
 * resting size, and had grown a quarter (60 Hz) to a half (30 Hz) of that by the frame the copy left — 11.5 and
 * 21.5 px at 4K, the witness's `handoff` on the start's queue in every census (2026-12-05). The handoff now marks the
 * slot it lands on (`data-landing`) for exactly the copy's last frames, and the stylesheet shuts the gate on the mark.
 *
 * The behaviour is pinned on real elements by `tests/client/components/console/startDockMotion.spec.ts`; the proof in
 * a browser is the census of the start's queue. This guard is the cheap net: the mark is set BEFORE the reveal and
 * given back WITH the copy, every flight that knows the slot it lands on names it, and the gate is shut on the mark.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const director = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'startDockMotion.ts'), 'utf8').replace(/\r\n/g, '\n');
const less = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n');

describe('a copy hands over to a slot at rest — the start\'s flights', () => {
  const at = director.indexOf('function handoff(');
  const handoff = director.slice(at, director.indexOf('\n}\n', at));

  it('the scan reads the handoff', () => {
    expect(at).to.be.greaterThan(-1);
    expect(handoff).to.contain('reveal?.();').and.to.contain('afterFrame(');
  });

  it('the mark is set BEFORE the reveal — the gate is shut when the slot is first painted', () => {
    const mark = handoff.indexOf('landing.setAttribute(\'data-landing\', \'\')');
    expect(mark, 'the handoff marks the slot').to.be.greaterThan(-1);
    expect(mark).to.be.lessThan(handoff.indexOf('reveal?.();'));
  });

  it('…and is given back in the very callback that takes the copy away (and on the road with no frames)', () => {
    const frames = handoff.slice(handoff.indexOf('afterFrame('));
    expect(frames).to.match(/outer\.style\.visibility = 'hidden';\s*unmarkLanding\(outer\);/);
    expect(handoff.match(/unmarkLanding\(outer\)/g)?.length, 'both roads give it back').to.eq(2);
    // …and so does WHATEVER ELSE takes the copy away (the frames are a scope's — they never run after it has ended):
    // the mark is kept on the copy (`LANDS_ON`), lifted by a disposed batch and by the motion's reset.
    expect(handoff).to.contain('outer[LANDS_ON] = landing;');
    expect(director).to.contain('copy[LANDS_ON]?.removeAttribute(\'data-landing\');');
    expect(director.match(/unmarkLanding\(el\);/g)?.length, 'the dispose of a batch, and the reset').to.eq(2);
  });

  it('every flight that knows the slot it lands on names it: the same element it re-reads its place from', () => {
    const flights = [...director.matchAll(/retarget: \(\) => restingCardRectOf\(([\w.]+)\),\s*\n\s*landing: ([\w.]+),/g)];
    const retargets = [...director.matchAll(/retarget: \(\) => restingCardRectOf\(([\w.]+)\)/g)];
    expect(retargets.length, 'the flights that re-read their slot').to.be.at.least(4);
    expect(flights.length, 'each of them names it as its landing').to.eq(retargets.length);
    for (const m of flights) {
      expect(m[2], `landing of the flight that re-reads ${m[1]}`).to.eq(m[1]);
    }
    // The generic flight passes it on, and the slide hands over onto the slot it follows.
    expect(director).to.contain('handoff(proxy, opts.onDock, opts.landing)');
    expect(director).to.match(/handoff\(outer, \(\) => onLanded\?\.\(m\.name\), m\.toEl\)/);
  });

  it('the stylesheet shuts the cursor gate on the mark — the token the cursor grammar reads', () => {
    expect(less).to.match(/\[data-landing\]\s*\{\s*--con-cursor-gate:\s*0;\s*\}/);
    expect(less).to.match(/--con-cursor-on:\s*var\(--con-cursor-gate, 1\);/);
  });

  it('a slot that is ARRIVING rests under its copy: both cursor hosts of the start shut the gate while they are held', () => {
    // (Without it the summary's focused tile was lifted while hidden, and the mark made it dip for the copy's two
    // frames and rise again — a 2.6 px twitch at 1080p on every landing, the first census after the mark.)
    const HELD = /&\.con-deal-hold\s*\{\s*--con-cursor-gate:\s*0;\s*\}/;
    const miniAt = less.indexOf('    &__mini {', less.indexOf('PREWARM — the summary mounted'));
    expect(miniAt, 'the summary tile\'s rule').to.be.greaterThan(-1);
    expect(less.slice(miniAt, less.indexOf('The LAUNCH block', miniAt)), 'the summary tile').to.match(HELD);
    const qcardAt = less.indexOf('    &__qcard {');
    expect(less.slice(qcardAt, qcardAt + 3000), 'the queue card').to.match(HELD);
  });

  it('CONTROL — the handoff as it stood (a reveal with no mark) is told apart', () => {
    const stood = 'function handoff(outer: HTMLElement, reveal: (() => void) | undefined): void {\n  reveal?.();\n  consoleSessionScope().afterFrame(\'x\', () => {\n    outer.style.visibility = \'hidden\';\n  }, 2);';
    expect(stood.indexOf('data-landing')).to.eq(-1);
  });
});
