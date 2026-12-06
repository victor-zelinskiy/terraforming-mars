import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A LEAVE IS NOT EATEN BY THE MOUNT THAT FOLLOWS IT — the static guard (`surfaceMotion/leaveScore.ts`,
 * `.claude/rules/animations.md` § A MOTION IS RIGHT ON A SLOW FRAME BY CONSTRUCTION).
 *
 * A leave built on GSAP's clock in the task of the press that dismisses a surface is over at the first tick after the
 * mount of what replaces it: the quick wheel opening the Parliament was taken away whole — not one frame of its
 * 180 ms recede on the first pick, one on the second (the Steam Machine's frames and the compositor's own film,
 * 2026-12-05). The two leaves that hand the screen to a heavy mount are played on the COMPOSITOR's clock: the
 * section's (its own episode) and the wheel's (a score, `leaveScore.ts`).
 *
 * What a browser shows is the film's (the box). The players are pinned by `tests/client/console/leaveScore.spec.ts`
 * (the defect is its control, on real GSAP). This guard is the cheap net: the wheel's branch builds no timeline of
 * its own, the player prefers the compositor wherever an element can animate, and its end is the animations' finish.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'surfaceMotion', ...parts), 'utf8').replace(/\r\n/g, '\n');

const director = read('surfaceMotionDirector.ts');
const player = read('leaveScore.ts');
const leaveAt = director.indexOf('function playSurfaceLeave(');
const leave = director.slice(leaveAt, director.indexOf('\nexport function ', leaveAt));
/** A branch of the leave: from its `if (…) {` to the comment that opens the next one. */
const branch = (source: string, head: string, next: string): string => {
  const at = source.indexOf(head);
  expect(at, `the branch «${head}»`).to.be.greaterThan(-1);
  return source.slice(at, source.indexOf(next, at));
};
/** Does a leave's branch build its motion on GSAP's clock? */
const onGsapsClock = (text: string): boolean => /\bgsap\.(?:timeline|to|fromTo)\(/.test(text);

describe('a leave is not eaten by the mount that follows it', () => {
  const quick = branch(leave, 'if (id === \'quick\') {', '// THE PLAYED TABLE dismiss');

  it('THE WHEEL: its leave is a score, handed to the player — the branch builds nothing on GSAP\'s clock', () => {
    expect(quick).to.contain('const score = wheelLeaveScore(el, panel, takeWheelChosenSlot());');
    expect(quick).to.match(/guarded\(el, leaveScoreMs\(score\) \+ \d+, done, \(finish\) => playLeaveScore\(score, finish\)\);/);
    expect(onGsapsClock(quick), 'no timeline of its own').to.equal(false);
  });

  it('…and the score moves opacity and transform only — what the compositor can play alone', () => {
    const score = director.slice(director.indexOf('function wheelLeaveScore('), leaveAt);
    const poses = [...score.matchAll(/\bto: \{([^}]*)\}/g)].map((m) => m[1]);
    expect(poses.length, 'the voices of a pick and of a dismiss').to.be.greaterThan(5);
    for (const pose of poses) {
      const members = [...pose.matchAll(/(\w+):/g)].map((m) => m[1]);
      expect(members.every((name) => ['opacity', 'x', 'y', 'scale'].includes(name)), `the pose {${pose}}`).to.equal(true);
    }
    // Both ends of the wheel are in it: the pick's five voices and the dismiss's two.
    expect(score).to.contain('if (chosen === undefined) {');
  });

  it('THE PLAYER prefers the compositor wherever every element can animate; GSAP plays only a DOM that cannot', () => {
    const play = player.slice(player.indexOf('export function playLeaveScore('));
    expect(play).to.match(/return leavePlaysOnCompositor\(score\) \? playLeaveOnCompositor\(score, finish\) : playLeaveTweened\(score, finish\);/);
    const can = player.slice(player.indexOf('export function leavePlaysOnCompositor('), player.indexOf('/** The one keyframe'));
    expect(can).to.contain('typeof el.animate === \'function\'');
  });

  it('ON THE COMPOSITOR the end is the animations\' own finish, held to the end, on the motion scale and the family\'s curve', () => {
    const at = player.indexOf('export function playLeaveOnCompositor(');
    const body = player.slice(at, player.indexOf('\n}\n', at));
    // Both ends of every voice are WRITTEN (a start left to the underlying value is not every compositor's to run).
    expect(body).to.match(/el\.animate\(\[startKeyframe\(el, voice\.to\), frame\], \{\s*duration: motionMs\(voice\.ms\), delay: motionMs\(voice\.at\), easing: MOTION_EASE\.exit, fill: 'both',\s*\}\)/);
    expect(body).to.match(/a\.onfinish = \(\) => \{\s*settled\+\+;\s*if \(settled === animations\.length\) \{\s*finish\(\);/);
    // No clock of the main thread stands in the player: no timer, no tick, no frame callback.
    expect(body).to.not.match(/setTimeout|requestAnimationFrame|gsap\.|delayedCall/);
  });

  it('THE SECTION: its leave is the compositor\'s too (its own episode)', () => {
    expect(leave).to.match(/if \(id === 'section' && compositorLeaveSupported\(panels\)\) \{\s*guarded\(el, SECTION_OUT_MS, done, \(finish\) => sectionLeaveEpisode\(panels, finish\)\);/);
  });

  it('A BODY THAT ENDED INSIDE THE CALL IS NOT AN EPISODE: nothing is registered, no net is armed after its end', () => {
    // A score with no voice finishes inside the player's call. Registered after that, its episode stood in the live
    // registry under a net nobody disarms.
    const at = director.indexOf('\nfunction guarded(');
    expect(at, 'guarded').to.be.greaterThan(-1);
    const guardedBody = director.slice(at, director.indexOf('\n}\n', at));
    const ended = /const tween = body\(finish\);\s*(?:\/\/[^\n]*\s*)*if \(tween === undefined \|\| finished\) \{\s*finish\(\);\s*return;\s*\}\s*liveTweens\.set\(el, tween\);/;
    expect(guardedBody).to.match(ended);
    // CONTROL — the check as it stood is told apart.
    expect('  const tween = body(finish);\n  if (tween === undefined) {\n    finish();\n    return;\n  }\n  liveTweens.set(el, tween);').to.not.match(ended);
  });

  it('CONTROL — the wheel\'s branch as it stood is told apart', () => {
    const stood = 'if (id === \'quick\') {\n    const chosen = takeWheelChosenSlot();\n    guarded(el, WHEEL_OUT_MS + 150, done, (finish) => {\n      const tl = gsap.timeline({onComplete: finish});\n';
    expect(onGsapsClock(stood)).to.equal(true);
    expect(onGsapsClock('    guarded(el, leaveScoreMs(score) + 60, done, (finish) => playLeaveScore(score, finish));')).to.equal(false);
  });
});
