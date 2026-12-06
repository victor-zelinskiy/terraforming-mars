import type {Page} from '@playwright/test';
import {transientDocuments} from './transientRecorder';
import {armWitness} from './witness';
import {foldMotion, MotionObservation, MotionRecord} from './motionContinuityJudge';
import {MOTION_WITNESS_DEFAULTS, motionReader, MotionWitnessConfig} from './motionReader';

export {MOTION_WITNESS_DEFAULTS, type MotionWitnessConfig} from './motionReader';

/**
 * ⭐ THE MOTION-CONTINUITY WITNESS — the page half (the judge: `motionContinuityJudge.ts`).
 *
 * It follows EVERYTHING the product moves, by what the product DOES and never by a selector of it:
 *   · an element whose inline geometry the product writes (`transform` / `translate` / `scale` / `rotate` / `left` /
 *     `top` / `width` / `height` / `opacity` / `visibility` — a GSAP tween's target, a director's `set`);
 *   · the target of a running CSS transition or animation (a class flipped, the stylesheet moves it) — a loop that
 *     never ends (an ambient breath) is not a motion and is left alone.
 * For each mover it records the pose per FRAME WINDOW (its box, the opacity it is seen through — its own times its ancestors' —, whether it is painted at all), and —
 * the moment a painted mover is CUT (hidden or removed in one frame) — what stood in its place: the element whose box
 * overlaps the mover's last written box the most. That receiver is then followed for a while: a landed object stands.
 * The browser's own layout shifts (Layout Instability) are recorded beside them.
 *
 * A MOVER THAT STOPS IS NOT LET OUT OF SIGHT. After `stillFrames` it leaves the full read (pose, opacity) for a CHEAP
 * WATCH — its box and «is it painted», once per frame. The frame it is found elsewhere, or moves by a motion of its
 * own again, the witness first says where it STOOD the frame before (`p`), then its new pose: the step is one
 * frame's, and an object that nothing of its own moved is named as DISPLACED (the judge's SHIFT — layout moved it).
 * Where the watch ends — the object is hidden while it stands, or the cap lets the oldest go — that is said too (`q`),
 * and no step is read across. (Let go outright, a card displaced with its page was compared, at the LATER frame its
 * own motion woke it, with the pose it had before the page moved — «a jump in one frame» at a frame it stood still.)
 * ⚠ The watch knows only what was once a MOVER. Content that never moved by itself and is pushed by layout is the
 * browser's own record's subject (the `shifts` beside the tracks) — said, not judged.
 *
 * It rides the replace-proof recorder (`armWitness`): the reader runs in the task the product wrote in and at every
 * frame tick, each change pushed to the Node side at once. The reader returns what CHANGED (an observation, never a
 * count of its own calls) and `null` while everything stands.
 *
 * ⚠ THE FRAME STAMP is the document timeline's own time (`document.timeline.currentTime`): ONE value for everything
 * that runs in a frame — a tween's write, a transition's computed pose, the recorder's tick — whatever the order of
 * its callbacks. A frame is counted when that time moves. (A counter on a `requestAnimationFrame` of its own stamped by
 * the ORDER of two callbacks: registered after the recorder's tick, it gave every per-frame sample — the only path
 * that sees a CSS transition — the PREVIOUS frame's stamp, and a smooth glide over one long frame read as a burst.)
 * ⚠ A receiver is searched over the whole document — once per cut, never per frame.
 */

const KEY = 'motion-continuity';

export type MotionWitness = {
  /** Name the phase that starts now — a verdict can then be asked of the frames between two marks. */
  mark(name: string): Promise<void>,
  /** What was recorded so far, folded into tracks. */
  record(): Promise<MotionRecord>,
  /** Stop recording; returns the record. */
  stop(): Promise<MotionRecord>,
  /** The documents the observations came from (more than one — the page was replaced; none — nothing was ever read). */
  documents(): Promise<Array<string>>,
  /** Does the reader stand in the document the page shows NOW (it has run there at least once)? */
  live(): Promise<boolean>,
};

/**
 * ARM the motion-continuity witness — BEFORE the press whose motion is the subject. `settled`: a handoff is a
 * coexistence claim (the mover cut, the receiver standing) — the state a task LEAVES is what a frame can paint.
 */
export async function armMotionWitness(page: Page, config: Partial<MotionWitnessConfig> = {}): Promise<MotionWitness> {
  const witness = await armWitness<MotionObservation | null, MotionWitnessConfig>(page, KEY, motionReader, {
    args: {...MOTION_WITNESS_DEFAULTS, ...config}, settled: true, max: 200_000,
  });
  return {
    mark: async (name) => {
      await page.evaluate((n) => {
        const w = window as unknown as {__tmMotion?: {marks: Array<string>}};
        w.__tmMotion?.marks.push(n);
      }, name);
      // The mark rides the next observation — ask for one now (a still page writes nothing by itself).
      await witness.samples();
    },
    record: async () => foldMotion(await witness.samples()),
    stop: async () => foldMotion(await witness.stop()),
    documents: async () => transientDocuments(await witness.samples()),
    live: () => page.evaluate(() => (window as unknown as {__tmMotion?: unknown}).__tmMotion !== undefined),
  };
}

/**
 * THE PLANTED CONTROL — a scene the witness must NAME (a guard that finds nothing proves nothing). It plays, in the
 * product's own page and on the product's own frames, a 222 × 333 «card» (a box no object of the product stands in) that flies 600 px on an ease-out written
 * frame by frame into its inline transform (as GSAP writes), is CUT, and is taken over by a «real» one:
 *   · `clean` — the flight eases to its end, the real one stands exactly under it and never moves;
 *   · `snap` — the flight covers its last `px` pixels in ONE frame;
 *   · `miss` — the real one stands `px` pixels off the flight's end;
 *   · `settle` — the real one moves `px` pixels two frames after it took over (in ONE frame — a hop);
 *   · `lift` — the real one glides twice `px` over twelve frames after it took over (a motion of its own — silent);
 *   · `vanish` — the flight is cut and nothing takes its place.
 * And a second scene, of an object that STANDS (a card in the flow under a spacer; it makes a short glide of its own,
 * so the witness has followed it, then stands until the cheap watch has it):
 *   · `shift` — the spacer above it grows by `px` in ONE frame: nothing is written on the card, and it is elsewhere;
 *   · `carried` — the spacer grows by 96 px over twelve frames: the card rides a neighbour's glide;
 *   · `unseen` — the scene fades FIRST to an opacity under the judge's «seen» (0.2 — still painted: the browser
 *     records nothing of a box at 0), and the spacer then grows by `px` in one frame: the card is displaced exactly
 *     as in `shift`.
 * And a third, of a script's tween against the stylesheet (a card whose opacity is written on twelve frames in a row):
 *   · `fought` — under a stylesheet transition of that very property: what is painted lags the script (NAMED);
 *   · `tweened` — the same writes, no transition (silent);
 *   · `driven` — ONE write under the transition: the stylesheet's own use (silent);
 *   · `crossed` — its transform written every frame under a transition of ANOTHER property (silent);
 *   · `owned` — the fight's very card wearing the product's mark `data-tween-owned` (the sheet suspends the
 *     transition on it): silent — the cure, and the proof that the sheet's rule is live in the page;
 *   · `patched` — the mark taken off after four writes, as a template's patch would: NAMED again.
 * And a fourth, of a HOLDER and the card it holds (a slot whose card stands lifted off the slot's own box): the card
 * is hidden under a copy born exactly over it, the copy rises away, and the holder is taken off the page later:
 *   · `hollow` — the holder paints nothing of its own: once its card is hidden NOTHING of it is on screen, and its
 *     end is no hand-over (silent — the box of a holder is where it is, never what is painted);
 *   · `shelled` — the same holder with a ground of its own: a painted box cut while the copy stands `4 × px` off it
 *     (NAMED — the witness still sees a holder that paints).
 * And of a holder cut WITH its card in it (the card standing lifted `px` off the holder's box):
 *   · `lifted` — the holder is hidden and a copy shown exactly over the CARD, in one task: the picture was handed
 *     over where it stood (silent — a holder is cut where its picture was, never where its box is);
 *   · `offset` — the same, the copy shown over the holder's BOX: `px` off the picture that was there (NAMED).
 *   · `eaten` — A REST THAT ENDS UNDER A MOUNT: the card stands, a press mounts something (180 ms of script in one
 *     task) and its ride is built IN that task — the animation clock stands at the tick before it, so the ride is that
 *     task old at its first painted frame: more than half of its travel in one step (NAMED `eaten`);
 *   · `born` — the same press, the ride built at the tick AFTER the task, on its birth frame: its first step is one
 *     frame's (silent);
 *   · `reworded` — A LABEL THAT SAYS OTHER WORDS: beside a clean flight stands a right-aligned text chip the witness
 *     follows; it says longer words in one frame — its left edge is two hundred pixels further left and nothing
 *     travelled (silent: a mover that changed its words is another picture).
 * Each scene then leaves by a fade of its own (never a cut). Resolves when the scene is over (its own frames counted —
 * a state, never a duration).
 */
export type MotionControl = 'clean' | 'glide' | 'snap' | 'miss' | 'settle' | 'lift' | 'vanish' | 'shift' | 'carried' | 'unseen' | 'kick' | 'launch' |
  'fought' | 'tweened' | 'driven' | 'crossed' | 'owned' | 'patched' | 'hollow' | 'shelled' | 'lifted' | 'offset' | 'eaten' | 'born' | 'reworded';

export async function playMotionControl(page: Page, kind: MotionControl, px = 12): Promise<void> {
  await page.evaluate(({kind, px}) => new Promise<void>((resolve) => {
    const host = document.createElement('div');
    host.setAttribute('data-motion-control', kind);
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none;';
    const fight = kind === 'fought' || kind === 'tweened' || kind === 'driven' || kind === 'crossed' || kind === 'owned' || kind === 'patched';
    if (kind === 'shift' || kind === 'carried' || kind === 'unseen' || fight) {
      host.style.cssText = 'position:fixed;left:40px;top:24px;width:222px;z-index:2147483000;pointer-events:none;';
      // THE FIGHT: a card whose opacity a «tween» writes on twelve frames in a row (1 → 0.4) — under a stylesheet
      // transition of that very property (`fought`), with none (`tweened`), written ONCE under it (`driven` — the
      // stylesheet's own use), or its transform written under a transition of ANOTHER property (`crossed`). The scene
      // leaves by a fade of its HOST (an element with no transition — the leave is no fight of its own).
      // `owned` / `patched` — THE PRODUCT'S OWN CURE, asked of the page: the card wears the owner's mark
      // (`data-tween-owned` — the product's stylesheet suspends the transition on it) for all twelve writes (`owned`:
      // silent, and so a proof that the sheet's rule is live in this page), or loses it after the fourth (`patched` — as
      // a template's patch would take it: the fight is back, and it is NAMED).
      const fighter = document.createElement('div');
      fighter.className = 'tm-motion-control__fighter';
      fighter.setAttribute('data-motion-control-part', 'fighter');
      fighter.style.cssText = `width:222px;height:333px;background:#2b6cb0;border-radius:12px;${
        kind === 'tweened' ? '' : kind === 'crossed' ? 'transition:box-shadow 120ms ease;' : 'transition:opacity 110ms linear;'}`;
      if (kind === 'owned' || kind === 'patched') {
        fighter.setAttribute('data-tween-owned', '');
      }
      const WRITES = 12;
      const STAND = 8;
      const LEAVE = 10;
      let w = 0;
      const fighting = (): boolean => {
        w++;
        if (kind === 'patched' && w === 5) {
          fighter.removeAttribute('data-tween-owned');
        }
        if (w <= WRITES) {
          if (kind === 'crossed') {
            fighter.style.transform = `translateX(${w * 2}px)`;
          } else if (kind !== 'driven' || w === 1) {
            fighter.style.opacity = String(kind === 'driven' ? 0.4 : Math.round((1 - 0.05 * w) * 100) / 100);
          }
        } else if (w > WRITES + STAND && w <= WRITES + STAND + LEAVE) {
          host.style.opacity = String(Math.max(0, 1 - (w - WRITES - STAND) / LEAVE));
        } else if (w > WRITES + STAND + LEAVE) {
          host.remove();
          resolve();
          return false;
        }
        return true;
      };
      // THE STANDING OBJECT: a card in the FLOW of its host, under a spacer. What moves it is layout, never a write on it.
      const spacer = document.createElement('div');
      spacer.className = 'tm-motion-control__spacer';
      spacer.style.cssText = 'width:222px;height:0px;';
      const stander = document.createElement('div');
      stander.className = 'tm-motion-control__stander';
      stander.setAttribute('data-motion-control-part', 'stander');
      stander.style.cssText = 'width:222px;height:333px;background:#2b6cb0;border-radius:12px;';
      host.append(...(fight ? [fighter] : [spacer, stander]));
      document.body.append(host);
      type Watch = {rest?: Map<number, {el: Element}>};
      const watched = (): boolean => {
        const rest = (window as unknown as {__tmMotion?: Watch}).__tmMotion?.rest;
        return rest !== undefined && Array.from(rest.values()).some((r) => r.el === stander);
      };
      const OWN = 8;
      const RIDE = 12;
      /** `unseen`: the scene's own fade OUT, before anything displaces the card (ten frames — never a cut). */
      const FADE = kind === 'unseen' ? 10 : 0;
      /** …to this opacity: under the judge's «seen» (`seenOpacity`, 0.3), and well painted. */
      const UNSEEN = 0.2;
      let n = 0;
      let pushedAt = -1;
      const standing = (): boolean => {
        n++;
        if (n <= OWN) {
          // Its OWN short glide (an inline transform, as a tween writes): the witness follows it from here.
          stander.style.transform = `translateX(${Math.round(40 * (1 - Math.pow(1 - n / OWN, 3)) * 10) / 10}px)`;
        } else if (n <= OWN + FADE) {
          // NEARLY transparent, never 0: the browser records no layout shift at all of a box that is not painted (the
          // hunt of 2026-12-03 — every run of the scene at opacity 0 said «no entry»), and the rule under test is
          // about what IS recorded and could not be seen.
          host.style.opacity = String(Math.max(UNSEEN, 1 - (n - OWN) / FADE));
        } else if (pushedAt < 0) {
          // It STANDS — until the cheap watch has it (the witness's own state; with no witness armed, a count of frames).
          if (watched() || n >= OWN + 240) {
            pushedAt = n;
          }
        }
        if (pushedAt >= 0) {
          const k = n - pushedAt;
          if ((kind === 'shift' || kind === 'unseen') && k === 0) {
            spacer.style.height = `${px}px`;
          } else if (kind === 'carried' && k < RIDE) {
            spacer.style.height = `${Math.round(96 * (1 - Math.pow(1 - (k + 1) / RIDE, 3)) * 10) / 10}px`;
          } else if (k >= RIDE + 40 && k < RIDE + 50) {
            stander.style.opacity = String(Math.max(0, 1 - (k - (RIDE + 39)) / 10));
          } else if (k >= RIDE + 50) {
            host.remove();
            resolve();
            return false;
          }
        }
        return true;
      };
      const scene = fight ? fighting : standing;
      const tick = () => {
        if (scene()) {
          window.requestAnimationFrame(tick);
        }
      };
      window.requestAnimationFrame(tick);
      return;
    }
    const card = (name: string, color: string): HTMLDivElement => {
      const el = document.createElement('div');
      el.className = `tm-motion-control__${name}`;
      el.setAttribute('data-motion-control-part', name);
      el.style.cssText = `position:fixed;left:0;top:0;width:222px;height:333px;background:${color};border-radius:12px;`;
      return el;
    };
    const proxy = card('proxy', '#2b6cb0');
    const real = card('real', '#2b6cb0');
    const START = {x: 40, y: 24};
    const END = {x: 640, y: 24};
    proxy.style.transform = `translate(${START.x}px, ${START.y}px)`;
    real.style.transform = `translate(${END.x + (kind === 'miss' ? px : 0)}px, ${END.y}px)`;
    real.style.visibility = 'hidden';
    // THE HOLDER AND ITS CARD (`hollow` / `shelled`): a slot at the flight's end, its card standing `px` above the
    // slot's own box (a cursor's lift), and the copy that will take the CARD's place.
    const held = kind === 'hollow' || kind === 'shelled' || kind === 'lifted' || kind === 'offset';
    /** …and the pair in which the holder is cut WITH its card in it (the copy over the card, or over the box). */
    const whole = kind === 'lifted' || kind === 'offset';
    const holder = document.createElement('div');
    holder.className = 'tm-motion-control__holder';
    holder.setAttribute('data-motion-control-part', 'holder');
    holder.style.cssText = `position:fixed;left:0;top:0;width:222px;height:333px;border-radius:12px;${kind === 'shelled' ? 'background:#1a365d;' : ''}`;
    const lifted = card('lifted', '#2b6cb0');
    lifted.style.position = 'absolute';
    const copy = card('copy', '#2b6cb0');
    copy.style.visibility = 'hidden';
    const HOLD_AT = 40;
    const RISE = 18;
    /** One frame of the holder's scene; `true` once it is over. */
    const heldFrame = (n: number): boolean => {
      if (whole) {
        // The holder's place after its settle (2 px lower); its card stands `px` above that.
        const restY = END.y + 62;
        if (n === 1) {
          // (The card's lift was laid at its birth, below: the card is NO mover of its own here — a slot's card that
          // nobody writes — so the picture's question is the holder's.)
          holder.style.transform = `translate(${END.x}px, ${END.y + 60}px)`;
          copy.style.transform = `translate(${END.x}px, ${kind === 'lifted' ? restY - px : restY}px)`;
        } else if (n > HOLD_AT - 5 && n < HOLD_AT) {
          // The holder settles a hair: it is a MOVER when it is cut (a mover hidden from rest is asked nothing).
          holder.style.transform = `translate(${END.x}px, ${END.y + 60 + (n - (HOLD_AT - 5)) * 0.5}px)`;
        } else if (n === HOLD_AT) {
          // THE HAND-OVER, in one task: the holder — its card in it — hidden, the copy shown.
          holder.style.visibility = 'hidden';
          copy.style.visibility = 'visible';
        } else if (n >= HOLD_AT + 70 && n < HOLD_AT + 80) {
          copy.style.opacity = String(Math.max(0, 1 - (n - (HOLD_AT + 69)) / 10));
        }
        return n >= HOLD_AT + 80;
      }
      if (n === 1) {
        // Both are WRITTEN — movers the witness follows: the holder to its place, the card lifted off it.
        holder.style.transform = `translate(${END.x}px, ${END.y + 60}px)`;
        lifted.style.transform = `translate(0px, ${-px}px)`;
        copy.style.transform = `translate(${END.x}px, ${END.y + 60 - px}px)`;
      } else if (n === HOLD_AT) {
        // THE HOLD, in one task: the card hidden under a copy born exactly over it.
        lifted.style.opacity = '0';
        copy.style.visibility = 'visible';
      } else if (n > HOLD_AT && n <= HOLD_AT + RISE) {
        // The copy rises away: three more `px`, eased out.
        const q = 1 - Math.pow(1 - (n - HOLD_AT) / RISE, 3);
        copy.style.transform = `translate(${END.x}px, ${END.y + 60 - px - Math.round(3 * px * q * 10) / 10}px)`;
      } else if (n > HOLD_AT + RISE && n <= HOLD_AT + RISE + 4) {
        // The holder settles a hair (a slot re-laid as its row closes — half a pixel a frame): it is a MOVER again
        // when it is taken away. (A mover hidden straight from rest is asked nothing: the question «what took its
        // place» is a moving object's.)
        holder.style.transform = `translate(${END.x}px, ${END.y + 60 + (n - HOLD_AT - RISE) * 0.5}px)`;
      } else if (n === HOLD_AT + RISE + 6) {
        // THE HOLDER is taken off the page — the copy long off its box.
        holder.style.visibility = 'hidden';
      } else if (n >= HOLD_AT + 70 && n < HOLD_AT + 80) {
        // The scene leaves by its OWN motion (a fade over ten frames).
        copy.style.opacity = String(Math.max(0, 1 - (n - (HOLD_AT + 69)) / 10));
      }
      return n >= HOLD_AT + 80;
    };
    if (held) {
      if (whole) {
        lifted.style.transform = `translate(0px, ${-px}px)`;
      }
      holder.append(lifted);
      host.append(holder, copy);
    } else {
      host.append(real, proxy);
    }
    // `reworded` — the chip: a text LEAF, right-aligned, with a ground of its own.
    const chip = document.createElement('div');
    chip.className = 'tm-motion-control__chip';
    chip.setAttribute('data-motion-control-part', 'chip');
    chip.style.cssText = 'position:fixed;right:300px;top:420px;padding:8px 16px;font:600 28px/1.2 sans-serif;white-space:nowrap;color:#fff;background:#1a365d;border-radius:8px;';
    chip.textContent = 'Выбрано';
    if (kind === 'reworded') {
      host.append(chip);
    }
    document.body.append(host);
    const FLIGHT = 36;
    const LIFT = 12;
    let i = 0;
    // `glide` — THE ENGINE'S OWN MOTION: a CSS transition, nothing written per frame (the path most of the product
    // moves by, and the one only the per-frame read sees). The scene's clock waits for the transition's own end.
    let gliding = kind === 'glide';
    const glideFrom = performance.now();
    if (gliding) {
      void getComputedStyle(proxy).transform; // the pose it glides FROM is a computed one
      const landed = () => {
        gliding = false;
      };
      proxy.addEventListener('transitionend', landed, {once: true});
      proxy.addEventListener('transitioncancel', landed, {once: true});
      proxy.style.transition = 'transform 600ms cubic-bezier(0.22, 0.61, 0.36, 1)';
      proxy.style.transform = `translate(${END.x}px, ${END.y}px)`;
    }
    // `kick` / `launch` — «CREEPING, AND AT SPEED ONE FRAME LATER», and its clean twin. The card creeps for twelve
    // frames (the tail of a motion that never quite stopped: 1 px a 60 Hz frame), then runs to its place: `kick` at its
    // cruise from the first frame of the run, `launch` from rest (the same cruise, reached in 200 ms). Every position is
    // written from the FRAME'S OWN TIME — a long frame makes a longer step at the same speed, so what the judge reads is
    // the scene's speeds, never the machine's frames — and the run begins ON a frame (a run that began between two
    // would paint one partial step, and a partial step is no kick).
    const CREEP_FRAMES = 12;
    const CREEP_PX_MS = 0.06;
    const CRUISE_PX_MS = 1.8;
    const RAMP_MS = 200;
    let running = kind === 'kick' || kind === 'launch';
    let ran = 0;
    let creepFrom = 0;
    let runFrom = 0;
    let crept = 0;
    const run = (ts: number): void => {
      ran++;
      if (ran === 1) {
        creepFrom = ts;
        runFrom = ts;
        return;
      }
      let way = 0;
      if (ran <= CREEP_FRAMES) {
        crept = CREEP_PX_MS * (ts - creepFrom);
        runFrom = ts;
      } else {
        const tau = ts - runFrom;
        way = kind === 'kick' ? CRUISE_PX_MS * tau : (tau < RAMP_MS ? 0.5 * (CRUISE_PX_MS / RAMP_MS) * tau * tau : CRUISE_PX_MS * (tau - RAMP_MS / 2));
      }
      const reach = Math.min(600, crept + way);
      proxy.style.transform = `translate(${START.x + Math.round(reach * 10) / 10}px, ${START.y}px)`;
      running = reach < 600;
    };
    // `eaten` / `born` — A REST THAT ENDS UNDER A MOUNT, and its clean twin (see the head). The card settles three
    // pixels (so the witness follows it), stands forty frames — long enough for the watch to take it — and then a
    // press MOUNTS something: 180 ms of script in one task. `eaten` builds its ride IN that task: its clock starts at
    // that tick (this frame's own time — an animation clock advances only at a tick), so the ride is the whole task
    // old at its first painted frame. `born` builds it at the tick AFTER the task and stands through that frame. Both
    // then ride the same 600 ms ease-out to the flight's end, every pose from the frame's own time.
    const STAND = 40;
    const MOUNT_MS = 180;
    const RIDE_MS = 600;
    let riding = kind === 'eaten' || kind === 'born';
    let rode = 0;
    let rideFrom: number | undefined;
    const ride = (ts: number): void => {
      rode++;
      if (rode <= 3) {
        proxy.style.transform = `translate(${START.x + rode}px, ${START.y}px)`;
        return;
      }
      if (rode < 3 + STAND) {
        return;
      }
      if (rode === 3 + STAND) {
        if (kind === 'eaten') {
          rideFrom = ts;
        }
        const until = performance.now() + MOUNT_MS;
        while (performance.now() < until) {
          // the mounting task
        }
        return;
      }
      if (rideFrom === undefined) {
        rideFrom = ts; // `born`: this tick is the ride's birth frame — the card stands through it
        return;
      }
      const q = Math.min(1, (ts - rideFrom) / RIDE_MS);
      const reach = 3 + (600 - 3) * (1 - Math.pow(1 - q, 2));
      proxy.style.transform = `translate(${START.x + Math.round(reach * 10) / 10}px, ${START.y}px)`;
      riding = q < 1;
    };
    const step = (ts: number) => {
      if (running) {
        run(ts);
      }
      if (riding) {
        ride(ts);
      }
      // (Bound by the transition's own event; the ceiling is for an engine that never started it — the judge then
      // reads a mover that never travelled, and the spec's «followed» check says so. A run ends by its own clock.)
      if ((gliding && performance.now() - glideFrom < 10_000) || running || riding) {
        window.requestAnimationFrame(step);
        return;
      }
      if ((kind === 'glide' || kind === 'kick' || kind === 'launch' || kind === 'eaten' || kind === 'born') && i < FLIGHT) {
        i = FLIGHT; // the glide has landed (the run has arrived): the rest of the scene is the clean flight's
      }
      i++;
      if (kind === 'reworded') {
        if (i >= 2 && i <= 4) {
          // A settle of its own (three writes): the witness follows the chip from here.
          chip.style.transform = `translateY(${4 - i}px)`;
        } else if (i === FLIGHT + 20) {
          // OTHER WORDS, in one task: the chip is right-aligned, so its left edge stands two hundred pixels further on.
          chip.textContent = 'Можно выбрать: 2 из 3';
        } else if (i >= FLIGHT + 40 && i < FLIGHT + 50) {
          chip.style.opacity = String(Math.max(0, 1 - (i - (FLIGHT + 39)) / 10));
        }
      }
      if (held) {
        if (heldFrame(i)) {
          host.remove();
          resolve();
          return;
        }
      } else if (i <= FLIGHT) {
        // An ease-out: the flight's last frames are sub-pixel. `snap` eases to `px` short of its place and covers the
        // rest in the last frame.
        const q = 1 - Math.pow(1 - i / FLIGHT, 3);
        const reach = i === FLIGHT ? 600 : q * (kind === 'snap' ? 600 - px : 600);
        proxy.style.transform = `translate(${START.x + reach}px, ${START.y}px)`;
      } else if (i === FLIGHT + 6) {
        // THE HANDOFF, in one task: the real one revealed, the proxy cut.
        if (kind !== 'vanish') {
          real.style.visibility = 'visible';
        }
        proxy.style.visibility = 'hidden';
      } else if (i === FLIGHT + 8 && kind === 'settle') {
        real.style.transform = `translate(${END.x + px}px, ${END.y}px)`;
      } else if (kind === 'lift' && i >= FLIGHT + 8 && i < FLIGHT + 8 + LIFT) {
        // THE RECEIVER GOES ON into a motion of its own: twice `px` over twelve frames, eased out — a lift, never a hop.
        const q = 1 - Math.pow(1 - (i - (FLIGHT + 7)) / LIFT, 3);
        real.style.transform = `translate(${END.x + Math.round(2 * px * q * 10) / 10}px, ${END.y}px)`;
      } else if (i >= FLIGHT + 40 && i < FLIGHT + 50) {
        // The scene leaves by its OWN motion (a fade over ten frames) — its end is no cut for the witness to name.
        real.style.opacity = String(Math.max(0, 1 - (i - (FLIGHT + 39)) / 10));
      } else if (i >= FLIGHT + 50) {
        host.remove();
        resolve();
        return;
      }
      window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }), {kind, px});
}
