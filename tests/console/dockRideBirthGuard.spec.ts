import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A STANDING BODY'S MOVE IS BUILT ON ITS BIRTH FRAME — the docked pack's pose RIDE as well as its re-spread
 * (`src/client/components/console/ConsoleHandRevealLayer.vue`, `handDock/dockRespread.ts`;
 * `.claude/rules/animations.md` § A MOTION IS RIGHT ON A SLOW FRAME BY CONSTRUCTION, law 18).
 *
 * The pack steps back into the tray («→ compact») in the very task that mounts the surface it steps back for. GSAP's
 * clock stands at the tick before that task, so a ride built there had spent the whole mount by its first painted
 * frame: 76 % of the sink and the scale in ONE step when the wheel opened the Parliament (a probe on the Steam
 * Machine, 2026-12-05: a 173 ms task between two ticks) — the motion census's largest class, a docked body «found in
 * another pose one frame later». The re-spread had been moved to its birth frame for the same reason; the ride was
 * left «synchronous on purpose».
 *
 * What the door does is pinned by `tests/client/console/dockRespread.spec.ts` (real GSAP, the defect as its control).
 * This guard is the cheap net over the layer: the pose function builds NO tween of a standing body itself — every
 * animated move, ride or re-spread, is asked of the one door — and what it still writes directly is a seat (`set`)
 * and a fresh body's rise.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const layer = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'console', 'ConsoleHandRevealLayer.vue'), 'utf8').replace(/\r\n/g, '\n');

/** A function's body, from its declaration to the declaration (or the comment block) that follows it. */
const bodyOf = (source: string, head: string, next: string): string => {
  const at = source.indexOf(head);
  expect(at, `«${head}»`).to.be.greaterThan(-1);
  const end = source.indexOf(next, at + head.length);
  expect(end, `«${next}» after «${head}»`).to.be.greaterThan(at);
  return source.slice(at, end);
};
/** Does this code build a tween TO a pose by itself? */
const buildsATween = (text: string): boolean => /\bgsap\.(?:to|fromTo|timeline)\(/.test(text);

describe('a standing body\'s move is built on its birth frame — the dock\'s pose ride', () => {
  const pose = bodyOf(layer, 'function applyDockedPoses(', '\nfunction resettleBodies(');

  it('the pose function builds no tween to a seat itself', () => {
    expect(buildsATween(pose), 'no gsap.to / fromTo / timeline in applyDockedPoses').to.equal(false);
  });

  it('every animated move of a standing body is ASKED of the one door — a ride as well as a re-spread', () => {
    // The filter of what is asked no longer leaves the rides out…
    expect(pose).to.contain('const later = seats.filter((seat) => animate && !reduced && !seat.fresh);');
    expect(pose).to.not.contain('ride === undefined && !seat.fresh');
    // …and a ride's own curve, length and stagger travel with the ask.
    expect(pose).to.match(/respread\.ask\(later\.map\(\(seat\) => \(\{\s*name: seat\.name,\s*target: \{\s*el: seat\.el, flip: seat\.flip, pose: seat\.pose, durS, ease,\s*delayS: ride === undefined \? 0 : motionMs\(ride\.spec\.delayMs \+ seat\.norm \* ride\.spec\.staggerMaxMs\) \/ 1000,/);
  });

  it('the door is built on the birth frame, in the layer\'s own scope, and moves only a body still docked', () => {
    const door = bodyOf(layer, 'const respread = createDockRespread<RespreadTarget>({', '\nfunction applyDockedPoses(');
    expect(door).to.contain('born: (what) => birthFrame(what, flow),');
    expect(door).to.contain('docked: (name) => handBodyMode(name) === \'docked\',');
    expect(door).to.match(/gsap\.to\(target\.el, \{\.\.\.target\.pose, autoAlpha: 1, duration: target\.durS, ease: target\.ease, delay: target\.delayS, overwrite: 'auto'\}\);/);
  });

  it('the pose watcher asks through that function — it builds nothing of its own', () => {
    const watcher = bodyOf(layer, 'watch(() => props.pose, (now: PackPose, was: PackPose) => {', '\n});');
    expect(watcher).to.contain('applyDockedPoses(true, {spec: poseRideSpec(was, now), from: was});');
    expect(buildsATween(watcher)).to.equal(false);
  });

  it('what the pose function still writes directly is a seat and a fresh body\'s rise', () => {
    expect(pose.match(/\bgsap\.set\(/g) ?? []).to.have.length(2);
    expect(pose.match(/\bgsap\.from\(/g) ?? []).to.have.length(1);
  });

  it('CONTROL — the ride as it stood (built where it was asked) is told apart', () => {
    const stood = '    const delayS = ride === undefined ? 0 :\n      motionMs(ride.spec.delayMs + norm * ride.spec.staggerMaxMs) / 1000;\n' +
      '    gsap.to(el, {...pose, autoAlpha: 1, duration: durS, ease, delay: delayS, overwrite: \'auto\'});\n';
    expect(buildsATween(stood)).to.equal(true);
  });
});
