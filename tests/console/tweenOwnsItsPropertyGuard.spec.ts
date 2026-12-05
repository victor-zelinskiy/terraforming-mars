import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A TWEEN OWNS ITS PROPERTY — the wheel's leave (`.claude/rules/animations.md` § A TWEEN OWNS ITS PROPERTY).
 *
 * A script that writes a property on an element frame by frame, and a stylesheet that TRANSITIONS that property on
 * that element, fight: every write restarts the transition, what is painted trails the script by about the
 * transition's length, and whatever the script does at its end cuts the element mid-way. The quick wheel's leave
 * wrote transform / opacity on three kinds of tile that each carry such a transition; on every pick the four
 * neighbours were hidden at an opacity of 0.68 by a fade that had «ended» (frames of the Steam Machine, 2026-12-05).
 *
 * THE CLASS is found in a browser by the motion witness (its kind `fought` — `tests/e2e/motionReader.ts`, pinned by
 * a planted control in `console-motion-continuity.spec.ts` and by the judge's unit rows). This guard is the cheap
 * net for the ONE cure in the tree: what the wheel's leave writes, the stylesheet lets go of while the wheel leaves —
 * and the mark it lets go on stands before the leave's timeline is built.
 */
const ROOT = path.resolve(__dirname, '..', '..');
// (Read with ONE line ending: a checkout on Windows may hand the sheet over with CRLF, and the planted controls below
// cut whole lines out of it.)
const less = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n');
const director = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'surfaceMotion', 'surfaceMotionDirector.ts'), 'utf8').replace(/\r\n/g, '\n');

/** The selectors of the wheel's «the leave owns what it writes» rule, as written in the sheet. */
const released = (sheet: string): Array<string> => {
  const rule = /((?:\s*&\[data-motion-leaving\] &__[\w-]+,?)+)\s*\{\s*transition:\s*none;\s*\}/.exec(sheet);
  return rule === null ? [] : [...rule[1].matchAll(/&\[data-motion-leaving\] &(__[\w-]+)/g)].map((m) => m[1]);
};
/** The wheel's block of the sheet (`.con-quick { … }` up to the keyframes that follow it). */
const wheelSheet = (): string => {
  const from = less.indexOf('\n.con-quick {');
  return less.slice(from, less.indexOf('@keyframes con-quick-reason-pulse', from));
};

describe('a tween owns its property — the quick wheel\'s leave', () => {
  const leaveAt = director.indexOf('function playSurfaceLeave(');
  const leave = director.slice(leaveAt, director.indexOf('\nexport function ', leaveAt));
  const quickAt = leave.indexOf('if (id === \'quick\') {');
  const quick = leave.slice(quickAt, leave.indexOf('// THE PLAYED TABLE dismiss', quickAt));
  // What the wheel's leave MOVES is said once, in its score (played on the compositor's clock — `leaveScore.ts`).
  const scoreAt = director.indexOf('function wheelLeaveScore(');
  const score = director.slice(scoreAt, leaveAt);

  it('the scan reads the wheel\'s leave and the wheel\'s sheet', () => {
    expect(leaveAt, 'playSurfaceLeave').to.be.greaterThan(-1);
    expect(quickAt, 'the wheel\'s branch').to.be.greaterThan(-1);
    expect(scoreAt, 'the score of the wheel').to.be.greaterThan(-1).and.to.be.lessThan(leaveAt);
    expect(quick).to.contain('wheelLeaveScore(el, panel, takeWheelChosenSlot())').and.to.contain('playLeaveScore(score, finish)');
    expect(score).to.contain('opacity: 0');
    expect(wheelSheet()).to.contain('&__slot--muted {');
  });

  it('WHAT THE LEAVE MOVES: the chosen plate, its icon, the tiles — each found by the class the sheet styles', () => {
    expect(score).to.match(/querySelector<HTMLElement>\('\.con-quick__slot-body'\)/);
    expect(score).to.match(/querySelector<HTMLElement>\('\.con-quick__slot-icon'\)/);
    expect(score).to.match(/querySelectorAll<HTMLElement>\('\.con-quick__slot'\)/);
    // …and each of them carries a stylesheet transition of a property the leave moves (were it not so, no rule is owed:
    // a transition caught mid-way completes at once, so the leave starts from the value the state itself has).
    const sheet = wheelSheet();
    const transitionOf = (block: string): string => {
      const at = sheet.indexOf(`    &${block} {`);
      const body = sheet.slice(at, sheet.indexOf('\n    }', at));
      return /transition:([^;]+);/.exec(body)?.[1] ?? '';
    };
    expect(transitionOf('__slot-body'), 'the plate eases its lift').to.contain('transform');
    expect(transitionOf('__slot-icon'), 'the icon eases its lift').to.contain('transform');
    expect(transitionOf('__slot--muted'), 'a muted neighbour eases its step back').to.contain('opacity').and.to.contain('transform');
  });

  it('…and the sheet lets go of all three while the wheel leaves', () => {
    expect(released(wheelSheet()).sort()).to.deep.equal(['__slot', '__slot-body', '__slot-icon']);
  });

  it('the mark the sheet lets go on is set BEFORE the wheel\'s score is played', () => {
    const mark = leave.indexOf('el.dataset.motionLeaving = \'1\'');
    expect(mark, 'the leave marks its surface').to.be.greaterThan(-1);
    expect(mark).to.be.lessThan(quickAt);
    // (nothing between the mark and the wheel's branch may leave the hook with the mark unset for the wheel)
    expect(leave.slice(mark, quickAt)).to.not.contain('delete el.dataset.motionLeaving');
  });

  it('THE SCRIPT SIDE: every tween of the shared descend family is OWNED, and a leave owns its panels', () => {
    const descend = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'surfaceMotion', 'workspaceDescend.ts'), 'utf8').replace(/\r\n/g, '\n');
    const bodyOf = (source: string, name: string): string => {
      const at = source.indexOf(`export function ${name}(`);
      expect(at, name).to.be.greaterThan(-1);
      return source.slice(at, source.indexOf('\n}\n', at));
    };
    const ownedIn = (body: string): boolean => /tl\.(?:to|fromTo)\([^;]*owned\(tl, /s.test(body) || /= owned\(tl, /.test(body);
    for (const name of ['descendRecede', 'descendReturn', 'descendRelease', 'descendCascade', 'descendCascadeOut']) {
      expect(ownedIn(bodyOf(descend, name)), `${name} writes opacity / transform frame by frame — its tween is owned`).to.eq(true);
    }
    // The cascade takes its items BEFORE it reads their resting opacity (a transition in flight answers a value on its way).
    const cascade = bodyOf(descend, 'descendCascade');
    expect(cascade.indexOf('owned(tl, live')).to.be.greaterThan(-1).and.to.be.lessThan(cascade.indexOf('getComputedStyle(el).opacity'));
    // The leave: taken before it plays, given back in its `done` and in its cancel.
    const hook = director.slice(director.indexOf('export function surfaceLeaveHook('), director.indexOf('function playSurfaceLeave('));
    expect(hook.indexOf('ownLeave(el, panelsOf(el))')).to.be.greaterThan(-1).and.to.be.lessThan(hook.indexOf('playSurfaceLeave(el, '));
    expect(hook).to.match(/playSurfaceLeave\(el, \(\) => \{\s*release\(\);/);
    const cancel = director.slice(director.indexOf('export function surfaceLeaveCancelledHook('));
    expect(cancel.slice(0, 400)).to.contain('releaseLeave(el);');
    // CONTROL: a helper as it stood is told apart.
    expect(ownedIn('export function descendCascadeOut(tl) {\n  tl.to(live, {autoAlpha: 0, duration: durationS}, at);')).to.eq(false);
  });

  it('THE HAND AND THE MILESTONES FOCUS: no tween of their chrome is left bare', () => {
    const read = (...parts: Array<string>) => fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', ...parts), 'utf8').replace(/\r\n/g, '\n');
    const hand = read('consoleHandStageMotion.ts');
    // The siblings (head, verdict bar, page edges) carry a state's transition of opacity: every fade of them is owned.
    expect(hand.match(/(?:tl|gsap)\.to\(siblings, owned\(/g)?.length, 'the isolation, the bloom, the pick and its return').to.eq(4);
    expect(hand, 'none is left bare').to.not.match(/(?:tl|gsap)\.to\(siblings, \{/);
    const ma = read('consoleMaFocusMotion.ts');
    expect(ma.match(/tl\.to\(detail, owned\(tl, detail, /g)?.length, 'the detail steps aside — both roads').to.eq(2);
    expect(ma, 'the commit response of the focused card').to.contain('owned(tl, [card], {scale: 1.018');
    expect(ma).to.not.match(/tl\.to\(detail, \{/);
  });

  it('THE SUSPENSION IS AN ATTRIBUTE THE SHEET READS: one rule, written by the owner alone, bound by no template', () => {
    const owner = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'surfaceMotion', 'tweenOwnership.ts'), 'utf8').replace(/\r\n/g, '\n');
    // (An inline `transition: none` would be replaced by a `:style` bound as a string at its next patch — mid-tween.)
    expect(less).to.match(/^\[data-tween-owned\] \{ transition: none !important; \}$/m);
    expect(owner).to.contain('export const TWEEN_OWNED_ATTR = \'data-tween-owned\';');
    expect(owner).to.contain('el.setAttribute(TWEEN_OWNED_ATTR, \'\');').and.to.contain('el.removeAttribute(TWEEN_OWNED_ATTR);');
    expect(owner.replace(/\/\*[\s\S]*?\*\//g, ''), 'the owner writes no inline style').to.not.match(/\.style\b/);
    // No template may bind or write the mark: it is the owner's alone (a binding would take it off at a patch).
    const walk = (dir: string): Array<string> => fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : /\.(?:vue|ts)$/.test(entry.name) ? [full] : [];
    });
    const users = walk(path.join(ROOT, 'src', 'client'))
      .filter((file) => fs.readFileSync(file, 'utf8').includes('data-tween-owned'))
      .map((file) => path.relative(ROOT, file).replace(/\\/g, '/'));
    expect(users, 'the mark is named in the owner alone (others import its constant)').to.deep.equal(['src/client/console/surfaceMotion/tweenOwnership.ts']);
    // CONTROL: a template that binds it is told apart.
    expect('<div :data-tween-owned="busy">'.includes('data-tween-owned')).to.eq(true);
  });

  it('THE RELEASE IS CHAINED: the owner takes the setter of a timeline\'s two ends — a later callback stands BESIDE the releases', () => {
    // (`eventCallback` REPLACES a callback. With the release living in the callback, a director that set its completion
    // after the owned tweens were added dropped it; a kill then left the mark on a child that never rendered.)
    const owner = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'surfaceMotion', 'tweenOwnership.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(owner, 'the setter is taken once per timeline').to.contain('own.eventCallback = (type: string, ...rest: Array<unknown>): unknown => {');
    expect(owner, 'a late callback is stored where the wrapper reads it').to.contain('theirs[type] = {fn: rest[0], params: rest[1]};');
    expect(owner, 'a read answers the caller').to.contain('return theirs[type].fn;');
    // THE LIST: the modules that own tweens AND set an end of a timeline by `eventCallback`. Safe by the chaining above —
    // and still named here, so the pairing is a decision somebody read, never an accident. Empty today.
    const scan = (dir: string): Array<string> => fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? scan(full) : /\.(?:vue|ts)$/.test(entry.name) ? [full] : [];
    });
    const both = scan(path.join(ROOT, 'src', 'client'))
      .filter((file) => {
        const text = fs.readFileSync(file, 'utf8');
        return text.includes('surfaceMotion/tweenOwnership') && /\bowned\(/.test(text) && /eventCallback\('(?:onComplete|onInterrupt)'/.test(text);
      })
      .map((file) => path.relative(ROOT, file).replace(/\\/g, '/'));
    expect(both, 'an owner that also sets a timeline end late — add it here with the reason it must').to.deep.equal([]);
    // CONTROL: the owner as it stood (the wrapper set once, the setter left alone) is told apart.
    expect('tl.eventCallback(type, (...args) => { for (const fn of mine) fn(); });').to.not.contain('own.eventCallback =');
  });

  it('A CLONE HAS NO STATE: a flying clone carries no transition; the start\'s queue keeps none of its own', () => {
    const clones = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'cardFlight', 'cloneFlights.ts'), 'utf8').replace(/\r\n/g, '\n');
    const css = /clone\.style\.cssText = ([^;]+;[^;]+;)/s.exec(clones)?.[1] ?? '';
    expect(clones).to.contain('src.cloneNode(true)');
    expect(clones, `the clone wears the owner's mark for its whole life · ${css.slice(0, 60)}`).to.contain('clone.setAttribute(TWEEN_OWNED_ATTR, \'\');');
    const queueAt = less.indexOf('    &__queue {', less.indexOf('runQueueReturn in the scene'));
    expect(queueAt, 'the start queue\'s rule').to.be.greaterThan(-1);
    const queue = less.slice(queueAt, less.indexOf('    &__queue-row {', queueAt));
    expect(queue.replace(/\/\*[\s\S]*?\*\//g, ''), 'the queue is written by the scene alone').to.not.contain('transition');
    // CONTROL: the rule as it stood is told apart.
    expect('gap: .6rem 1.2rem;\n        transition:\n            opacity calc(280ms * var(--motion-scale, 1)) @con-ease-enter,').to.contain('transition');
  });

  it('CONTROL — the sheet as it stood (no rule), and a rule that forgets a tile, are told apart', () => {
    const stood = wheelSheet().replace(/(?:\s*&\[data-motion-leaving\] &__[\w-]+,?)+\s*\{\s*transition:\s*none;\s*\}/, '');
    expect(released(stood)).to.deep.equal([]);
    const partial = wheelSheet().replace('    &[data-motion-leaving] &__slot-icon { transition: none; }', '    &[data-motion-leaving] &__slot-body { transition: none; }')
      .replace('    &[data-motion-leaving] &__slot-body,\n', '');
    expect(released(partial).sort()).to.deep.equal(['__slot', '__slot-body']);
  });
});
