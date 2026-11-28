/**
 * THE SETUP LETS GO UNDER THE RISING STAGE — AND HAS LET GO WHEN THE CARD LEAVES ITS LIFT (FREEZE ZERO, stage 8).
 *
 * A card played inside a workspace lands IN that workspace: the receiving stage rises as a layer over the composer's
 * setup, and the setup releases in place underneath while the card lifts (`ConsolePlayCardConfirm` — a play from the
 * hand; `ConsoleActionComposer` — a law's play, RX36). The promise the player reads is an ORDER: by the time the card
 * FLIES, the setup is gone — a card never flies over a decision column that still stands.
 *
 * It used to be two clocks that happened to agree, and one of them was driven twice:
 *
 *  - the release was a 110 ms fade, the lift hands the card to its arc at 150 × 0.7 = 105 ms: a tick that landed in
 *    the window between them published `flying` over a setup still painted;
 *  - and the law's surface carries a CSS transition of the same opacity (`con-composer--ledgerflow`, on for every
 *    political entry): every frame's write of the fade re-aimed that transition, the PAINTED opacity trailed the
 *    tween by most of its length, and the tween's end cut the column at whatever it had reached — a release that was
 *    promised as a fade and shown as a cut (`console-parliament-live` «the law's setup never shows through the
 *    landing»: 10 of 38 on a loaded 4K box, on every build of that night, the one before the suspected change too).
 *
 * So the release is ONE driver, and its end is the scene's own EDGE:
 *
 *  1. `releaseSetupUnderLanding` — the fade owns the opacity for its whole length (`transition: none` on the layer,
 *     until `restoreSetupAfterLanding`), and the layer says it is releasing (an ATTRIBUTE — the layer's classes are
 *     bound, `animations.md` § A MOTION IS RIGHT ON A SLOW FRAME);
 *  2. `settleLandingSetupRelease` — the played-hero scene calls it in the very task it leaves its lift, before it
 *     publishes the next phase: whatever is left of a release is finished there. The fade is created no later than
 *     the lift (the stage rises at `preparing`, the lift starts at `lifting`), on the same clock, so what is left at
 *     the hand-over is under a tenth of the opacity — the settle is never a visible cut, and on a starved frame the
 *     end state is right by construction.
 *
 * No module state: the registry of releasing layers is the DOM (the attribute), so nothing outlives its element.
 */
import {gsap} from 'gsap';
import {motionMs} from '@/client/components/motion/motionTokens';

/** The release's own length — a short let-go under the lift, never a beat of its own. */
export const LANDING_SETUP_RELEASE_MS = 110;

/** The mark of a layer whose release is still playing (the scene's edge finds it by this). */
export const LANDING_SETUP_RELEASING_ATTR = 'data-landing-setup-releasing';

/** The stage rose over `layers`: they let go in place — one driver, marked until the fade or the scene's edge ends it. */
export function releaseSetupUnderLanding(layers: ReadonlyArray<HTMLElement>): void {
  if (layers.length === 0) {
    return;
  }
  gsap.killTweensOf(layers);
  for (const el of layers) {
    el.setAttribute(LANDING_SETUP_RELEASING_ATTR, '');
    // ONE DRIVER: a CSS transition of the same property under a per-frame write turns the fade into a chase.
    el.style.transition = 'none';
  }
  gsap.to(layers, {
    autoAlpha: 0,
    duration: motionMs(LANDING_SETUP_RELEASE_MS) / 1000,
    ease: 'power1.in',
    onComplete: () => {
      for (const el of layers) {
        el.removeAttribute(LANDING_SETUP_RELEASING_ATTR);
      }
    },
  });
}

/**
 * THE CARD LEAVES ITS LIFT: every release still playing is finished NOW — called by the scene in the task that
 * publishes the next phase, so no frame can paint a card in the air over a setup that still stands.
 */
export function settleLandingSetupRelease(): void {
  if (typeof document === 'undefined') {
    return;
  }
  const layers = Array.from(document.querySelectorAll<HTMLElement>(`[${LANDING_SETUP_RELEASING_ATTR}]`));
  if (layers.length === 0) {
    return;
  }
  gsap.killTweensOf(layers);
  gsap.set(layers, {autoAlpha: 0});
  for (const el of layers) {
    el.removeAttribute(LANDING_SETUP_RELEASING_ATTR);
  }
}

/** The scene was refused (or the step was left with nothing sent): the setup stands again, as the stylesheet draws it. */
export function restoreSetupAfterLanding(layers: ReadonlyArray<HTMLElement>): void {
  if (layers.length === 0) {
    return;
  }
  gsap.killTweensOf(layers);
  gsap.set(layers, {clearProps: 'opacity,visibility,transition'});
  for (const el of layers) {
    el.removeAttribute(LANDING_SETUP_RELEASING_ATTR);
  }
}
