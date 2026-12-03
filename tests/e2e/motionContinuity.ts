import type {Page} from '@playwright/test';
import {transientDocuments} from './transientRecorder';
import {armWitness} from './witness';
import {foldMotion, MotionObservation, MotionRecord} from './motionContinuityJudge';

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

export type MotionWitnessConfig = {
  /** Movers followed at once (more are dropped, and the drop is counted). */
  maxLive: number,
  /** A mover that stood this many frames leaves the full read for the cheap watch (its box, once per frame). */
  stillFrames: number,
  /** Movers kept under the cheap watch at once — past it the OLDEST is let go, and that is said (`q`). */
  maxRest: number,
  /** A receiver is followed this many frames after it took over. */
  recvFrames: number,
  /** A mover smaller than this (px, both sides) is a particle, not an object. */
  minSize: number,
  /** A cut is asked «what took its place» only from this size (px, the shorter side) and opacity. */
  cutMinSize: number,
  cutOpacity: number,
  /** The least overlap (intersection over union) that makes an element a receiver. */
  minIou: number,
  /**
   * The witness SLEEPS while an element matching this selector stands ('' — never): the caller's own word for «the
   * page is not the product's yet» (a boot veil). The witness itself still knows no selector of the product.
   */
  dormantWhile: string,
};

export const MOTION_WITNESS_DEFAULTS: MotionWitnessConfig = {
  maxLive: 256, stillFrames: 30, maxRest: 320, recvFrames: 30, minSize: 16, cutMinSize: 24, cutOpacity: 0.5, minIou: 0.6, dormantWhile: '',
};

const KEY = 'motion-continuity';

/** The page's reader — self-contained (it is serialized). */
function motionReader(cfg: MotionWitnessConfig): MotionObservation | null {
  /** `[x, y, w, h, opacity, painted]` — a pose without its mover's id. */
  type PoseT = [number, number, number, number, number, 0 | 1];
  type Live = {el: Element, id: number, last: string, seen: PoseT | undefined, changedAt: number, until: number, css: boolean};
  /** A mover under the cheap watch: the box it was last SEEN standing in (`undefined` — it is not painted), and when. */
  type Rest = {el: Element, box: [number, number, number, number] | undefined, at: number, atT: number};
  type ShiftT = {ft: number, value: number, input: boolean, sources: Array<{sig: string, from: [number, number, number, number], to: [number, number, number, number]}>};
  type State = {
    frame: number, ft: number, seq: number, ids: WeakMap<Element, number>, live: Map<number, Live>, dirty: Set<Element>,
    mo: MutationObserver, shifts: Array<ShiftT>, marks: Array<string>, animFrame: number, vpSent: boolean, dropped: number,
    /** The cheap watch (in the order its movers stopped), the frame it last looked, and the time of the frame before this one. */
    rest: Map<number, Rest>, restFrame: number, prevFt: number,
    /** Movers the witness stopped looking at with no observation to say it in (it fell asleep) — said in the next one. */
    unsaid: Array<number>,
  };
  const W = window as unknown as {__tmMotion?: State};
  const GEOMETRY = ['transform', 'translate', 'scale', 'rotate', 'left', 'top', 'right', 'bottom', 'width', 'height', 'opacity', 'visibility'];
  const sigOf = (el: Element): string => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter((c) => c !== '').slice(0, 2) : [];
    return `${el.tagName.toLowerCase()}${cls.map((c) => `.${c}`).join('')}`;
  };
  let st = W.__tmMotion;
  if (st === undefined) {
    const fresh: State = {
      frame: 0, ft: 0, seq: 0, ids: new WeakMap(), live: new Map(), dirty: new Set(),
      mo: new MutationObserver((records) => {
        for (const r of records) {
          fresh.dirty.add(r.target as Element);
        }
      }),
      shifts: [], marks: [], animFrame: -1, vpSent: false, dropped: 0,
      rest: new Map(), restFrame: -1, prevFt: 0, unsaid: [],
    };
    fresh.mo.observe(document.documentElement, {subtree: true, attributes: true, attributeFilter: ['style']});
    try {
      new PerformanceObserver((list) => {
        for (const raw of list.getEntries()) {
          const e = raw as unknown as {
            startTime: number, value: number, hadRecentInput: boolean,
            sources?: Array<{node: Node | null, previousRect: DOMRectReadOnly, currentRect: DOMRectReadOnly}>,
          };
          const rect = (r: DOMRectReadOnly): [number, number, number, number] => [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
          fresh.shifts.push({
            ft: Math.round(e.startTime * 10) / 10, value: Math.round(e.value * 100000) / 100000, input: e.hadRecentInput,
            sources: (e.sources ?? []).slice(0, 6).map((s) => ({
              sig: s.node instanceof Element ? sigOf(s.node) : (s.node?.parentElement !== null && s.node?.parentElement !== undefined ? `#text<${sigOf(s.node.parentElement)}` : '?'),
              from: rect(s.previousRect), to: rect(s.currentRect),
            })),
          });
        }
      }).observe({type: 'layout-shift', buffered: false});
    } catch {
      // no Layout Instability in this engine — the shifts stay empty
    }
    st = W.__tmMotion = fresh;
  }
  const s = st;
  // THE FRAME STAMP (see the head of the file): the frame this read belongs to is the timeline's, never a callback's turn.
  const timelineNow = document.timeline?.currentTime;
  const frameTime = typeof timelineNow === 'number' ? timelineNow : performance.now();
  if (frameTime !== s.ft) {
    s.frame++;
    s.prevFt = s.ft;
    s.ft = frameTime;
  }
  for (const r of s.mo.takeRecords()) {
    s.dirty.add(r.target as Element);
  }
  if (cfg.dormantWhile !== '' && document.querySelector(cfg.dormantWhile) !== null) {
    // ASLEEP: nothing is followed and nothing recorded under the caller's veil — what stands when it lifts starts fresh
    // (and every mover it was looking at is owed the word «nobody looked from here»: no step is read across the sleep).
    s.unsaid.push(...s.live.keys(), ...s.rest.keys());
    s.dirty.clear();
    s.live.clear();
    s.rest.clear();
    s.shifts.length = 0;
    return null;
  }
  const out: MotionObservation = {f: s.frame, ft: Math.round(s.ft * 10) / 10};
  if (s.unsaid.length > 0) {
    out.q = s.unsaid.splice(0, s.unsaid.length);
  }
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const visible = (el: Element): boolean => {
    const check = (el as unknown as {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    return check === undefined ? true : check.call(el, {opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true});
  };
  // THE OPACITY A MOVER IS SEEN THROUGH — its own times every ancestor's (a card inside a zone that is fading out is
  // as faint as the zone: read by its own opacity alone, its removal at the end of that fade was «a full-opacity
  // vanish»). One walk per read of the page, shared by every mover of it — never kept across reads (a write between
  // two reads of one frame would be missed).
  const through = new Map<Element, number>();
  const seenThrough = (el: Element | null): number => {
    if (el === null || el === document.documentElement) {
      return 1;
    }
    const known = through.get(el);
    if (known !== undefined) {
      return known;
    }
    const value = Number(getComputedStyle(el).opacity) * seenThrough(el.parentElement);
    through.set(el, value);
    return value;
  };
  const poseOf = (el: Element): PoseT => {
    const r = el.getBoundingClientRect();
    const painted: 0 | 1 = r.width > 0 && r.height > 0 && visible(el) ? 1 : 0;
    return [r1(r.left), r1(r.top), r1(r.width), r1(r.height), Math.round(seenThrough(el) * 100) / 100, painted];
  };
  const labelOf = (el: Element): string => Array.from(el.attributes)
    // (a scoped-style marker — `v-…` behind the prefix — names a stylesheet, not the object)
    .filter((a) => a.name.startsWith('data-') && a.name.slice(5, 7) !== 'v-' && a.value.length <= 40)
    .slice(0, 3).map((a) => (a.value === '' ? a.name.slice(5) : `${a.name.slice(5)}=${a.value}`)).join(' ');
  const idOf = (el: Element): number => {
    let id = s.ids.get(el);
    if (id === undefined) {
      id = ++s.seq;
      s.ids.set(el, id);
      (out.n ??= []).push([id, sigOf(el), labelOf(el)]);
    }
    return id;
  };
  // ── the cheap watch ──
  /** «It stood in this box through the frame before this one» — or, with no box to vouch for, «nobody looked». */
  const wake = (id: number, stood: Rest, own: 0 | 1): void => {
    if (stood.box === undefined) {
      (out.q ??= []).push(id);
      return;
    }
    // (A look of THIS frame window vouches for the frame before it: the box had not changed since that frame's look.)
    const sameFrame = stood.at >= s.frame;
    const [x, y, w, h] = stood.box;
    (out.p ??= []).push([id, sameFrame ? s.frame - 1 : stood.at, r1(sameFrame ? s.prevFt : stood.atT), x, y, w, h, Math.round(seenThrough(stood.el) * 100) / 100, own]);
  };
  const follow = (el: Element, css: boolean, until = 0): Live | undefined => {
    const known = s.ids.get(el);
    if (known !== undefined) {
      const live = s.live.get(known);
      if (live !== undefined) {
        live.until = Math.max(live.until, until);
        return live;
      }
    }
    if (s.live.size >= cfg.maxLive) {
      s.dropped++;
      return undefined;
    }
    const live: Live = {el, id: idOf(el), last: '', seen: undefined, changedAt: s.frame, until, css};
    // IT STOOD UNDER THE WATCH and moves by a motion of its own again: where it stood the frame before goes first.
    const stood = s.rest.get(live.id);
    if (stood !== undefined) {
      s.rest.delete(live.id);
      wake(live.id, stood, 1);
    }
    s.live.set(live.id, live);
    return live;
  };
  // ── who moves: the inline geometry the product wrote since the last call … ──
  for (const el of s.dirty) {
    if (!el.isConnected || !(el instanceof HTMLElement || el instanceof SVGElement)) {
      continue;
    }
    const style = el.style;
    if (GEOMETRY.some((p) => style.getPropertyValue(p) !== '')) {
      follow(el, false);
    }
  }
  s.dirty.clear();
  // … and the targets of the CSS transitions / animations running in this frame (asked once per frame).
  if (s.animFrame !== s.frame && typeof document.getAnimations === 'function') {
    s.animFrame = s.frame;
    try {
      for (const a of document.getAnimations()) {
        const effect = a.effect as KeyframeEffect | null;
        const target = effect?.target ?? null;
        if (target === null || a.playState !== 'running' || effect === null || effect.getComputedTiming().iterations === Infinity) {
          continue;
        }
        const prop = (a as unknown as {transitionProperty?: string}).transitionProperty;
        if (prop !== undefined && !GEOMETRY.includes(prop) && prop !== 'all' && !prop.startsWith('margin') && !prop.startsWith('inset')) {
          continue;
        }
        follow(target, true);
      }
    } catch {
      // an engine without the Web Animations reads — the inline movers stand alone
    }
  }
  // ── what took a cut mover's place ──
  const receiverOf = (mover: Element, at: PoseT): {el: Element, box: [number, number, number, number], iou: number} | undefined => {
    const [x, y, w, h] = at;
    const area = w * h;
    let best: {el: Element, box: [number, number, number, number], iou: number} | undefined;
    let bar = cfg.minIou;
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      if (el === mover || mover.contains(el) || el.contains(mover)) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width < w * 0.5 || r.width > w * 2 || r.height < h * 0.5 || r.height > h * 2) {
        continue;
      }
      const ix = Math.min(x + w, r.right) - Math.max(x, r.left);
      const iy = Math.min(y + h, r.bottom) - Math.max(y, r.top);
      if (ix <= 0 || iy <= 0) {
        continue;
      }
      const iou = (ix * iy) / (area + r.width * r.height - ix * iy);
      if (iou > bar && visible(el)) {
        bar = iou;
        best = {el, box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)], iou: Math.round(iou * 1000) / 1000};
      }
    }
    return best;
  };
  const cut = (live: Live, by: 'hidden' | 'removed', written: PoseT | undefined): void => {
    const seen = live.seen;
    if (seen === undefined || seen[4] < cfg.cutOpacity) {
      return;
    }
    const from = written !== undefined && written[2] > 0 && written[3] > 0 ? written : seen;
    if (Math.min(from[2], from[3]) < cfg.cutMinSize) {
      return;
    }
    const got = receiverOf(live.el, from);
    if (got === undefined) {
      (out.h ??= []).push({of: live.id, to: 0, from: [from[0], from[1], from[2], from[3]], o: seen[4], by});
      return;
    }
    const receiver = follow(got.el, false, s.frame + cfg.recvFrames);
    (out.h ??= []).push({of: live.id, to: receiver?.id ?? idOf(got.el), from: [from[0], from[1], from[2], from[3]], o: seen[4], at: got.box, iou: got.iou, by});
  };
  // ── the watch's look: once per frame window, every mover that stands ──
  if (s.restFrame !== s.frame) {
    s.restFrame = s.frame;
    for (const [id, stood] of Array.from(s.rest.entries())) {
      if (!stood.el.isConnected) {
        s.rest.delete(id);
        continue;
      }
      const r = stood.el.getBoundingClientRect();
      const box: [number, number, number, number] = [r1(r.left), r1(r.top), r1(r.width), r1(r.height)];
      const painted = r.width > 0 && r.height > 0 && visible(stood.el);
      const was = stood.box;
      if (!painted) {
        // HIDDEN WHILE IT STOOD: where it is shown next is no step of its own — the watch says it stopped looking.
        if (was !== undefined) {
          stood.box = undefined;
          (out.q ??= []).push(id);
        }
      } else if (was === undefined) {
        stood.box = box; // shown again: it stands HERE from now (the stretch before was closed when it hid)
      } else if (box[0] !== was[0] || box[1] !== was[1] || box[2] !== was[2] || box[3] !== was[3]) {
        // DISPLACED: nothing of its own moved it (that would have woken it above) and its box is another.
        s.rest.delete(id);
        if (s.live.size >= cfg.maxLive) {
          s.dropped++;
          (out.q ??= []).push(id);
          s.rest.set(id, {el: stood.el, box, at: s.frame, atT: s.ft});
          continue;
        }
        wake(id, stood, 0);
        s.live.set(id, {el: stood.el, id, last: '', seen: undefined, changedAt: s.frame, until: 0, css: false});
        continue;
      }
      stood.at = s.frame;
      stood.atT = s.ft;
    }
  }
  // ── the poses ──
  for (const live of Array.from(s.live.values())) {
    if (!live.el.isConnected) {
      (out.g ??= []).push(live.id);
      cut(live, 'removed', undefined);
      s.live.delete(live.id);
      continue;
    }
    const pose = poseOf(live.el);
    const key = pose.join(',');
    if (key !== live.last) {
      const first = live.last === '';
      if (first && pose[2] < cfg.minSize && pose[3] < cfg.minSize) {
        s.live.delete(live.id);
        continue;
      }
      live.last = key;
      live.changedAt = s.frame;
      (out.m ??= []).push([live.id, pose[0], pose[1], pose[2], pose[3], pose[4], pose[5]]);
      if (pose[5] === 1) {
        live.seen = pose;
      } else if (live.seen !== undefined) {
        cut(live, 'hidden', pose);
        live.seen = undefined;
      }
    } else if (s.frame - live.changedAt > cfg.stillFrames && s.frame > live.until) {
      // IT STANDS: from the full read to the cheap watch — never out of sight while it is in the document.
      s.live.delete(live.id);
      s.rest.set(live.id, {el: live.el, box: pose[5] === 1 ? [pose[0], pose[1], pose[2], pose[3]] : undefined, at: s.frame, atT: s.ft});
      if (pose[5] !== 1) {
        (out.q ??= []).push(live.id);
      }
      if (s.rest.size > cfg.maxRest) {
        const oldest = s.rest.keys().next().value;
        if (oldest !== undefined) {
          s.rest.delete(oldest);
          (out.q ??= []).push(oldest);
        }
      }
    }
  }
  if (s.shifts.length > 0) {
    out.s = s.shifts.splice(0, s.shifts.length);
  }
  if (s.marks.length > 0) {
    out.k = s.marks.splice(0, s.marks.length);
  }
  if (s.dropped > 0) {
    out.d = s.dropped;
    s.dropped = 0;
  }
  if (out.m === undefined && out.n === undefined && out.g === undefined && out.h === undefined && out.s === undefined && out.k === undefined && out.d === undefined &&
      out.p === undefined && out.q === undefined) {
    return null;
  }
  if (!s.vpSent) {
    s.vpSent = true;
    out.vp = [window.innerWidth, window.innerHeight];
  }
  return out;
}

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
 *   · `settle` — the real one moves `px` pixels two frames after it took over;
 *   · `vanish` — the flight is cut and nothing takes its place.
 * And a second scene, of an object that STANDS (a card in the flow under a spacer; it makes a short glide of its own,
 * so the witness has followed it, then stands until the cheap watch has it):
 *   · `shift` — the spacer above it grows by `px` in ONE frame: nothing is written on the card, and it is elsewhere;
 *   · `carried` — the spacer grows by 96 px over twelve frames: the card rides a neighbour's glide.
 * Each scene then leaves by a fade of its own (never a cut). Resolves when the scene is over (its own frames counted —
 * a state, never a duration).
 */
export type MotionControl = 'clean' | 'glide' | 'snap' | 'miss' | 'settle' | 'vanish' | 'shift' | 'carried';

export async function playMotionControl(page: Page, kind: MotionControl, px = 12): Promise<void> {
  await page.evaluate(({kind, px}) => new Promise<void>((resolve) => {
    const host = document.createElement('div');
    host.setAttribute('data-motion-control', kind);
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none;';
    if (kind === 'shift' || kind === 'carried') {
      // THE STANDING OBJECT: a card in the FLOW of its host, under a spacer. What moves it is layout, never a write on it.
      host.style.cssText = 'position:fixed;left:40px;top:24px;width:222px;z-index:2147483000;pointer-events:none;';
      const spacer = document.createElement('div');
      spacer.className = 'tm-motion-control__spacer';
      spacer.style.cssText = 'width:222px;height:0px;';
      const stander = document.createElement('div');
      stander.className = 'tm-motion-control__stander';
      stander.setAttribute('data-motion-control-part', 'stander');
      stander.style.cssText = 'width:222px;height:333px;background:#2b6cb0;border-radius:12px;';
      host.append(spacer, stander);
      document.body.append(host);
      type Watch = {rest?: Map<number, {el: Element}>};
      const watched = (): boolean => {
        const rest = (window as unknown as {__tmMotion?: Watch}).__tmMotion?.rest;
        return rest !== undefined && Array.from(rest.values()).some((r) => r.el === stander);
      };
      const OWN = 8;
      const RIDE = 12;
      let n = 0;
      let pushedAt = -1;
      const tick = () => {
        n++;
        if (n <= OWN) {
          // Its OWN short glide (an inline transform, as a tween writes): the witness follows it from here.
          stander.style.transform = `translateX(${Math.round(40 * (1 - Math.pow(1 - n / OWN, 3)) * 10) / 10}px)`;
        } else if (pushedAt < 0) {
          // It STANDS — until the cheap watch has it (the witness's own state; with no witness armed, a count of frames).
          if (watched() || n >= OWN + 240) {
            pushedAt = n;
          }
        }
        if (pushedAt >= 0) {
          const k = n - pushedAt;
          if (kind === 'shift' && k === 0) {
            spacer.style.height = `${px}px`;
          } else if (kind === 'carried' && k < RIDE) {
            spacer.style.height = `${Math.round(96 * (1 - Math.pow(1 - (k + 1) / RIDE, 3)) * 10) / 10}px`;
          } else if (k >= RIDE + 40 && k < RIDE + 50) {
            stander.style.opacity = String(Math.max(0, 1 - (k - (RIDE + 39)) / 10));
          } else if (k >= RIDE + 50) {
            host.remove();
            resolve();
            return;
          }
        }
        window.requestAnimationFrame(tick);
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
    host.append(real, proxy);
    document.body.append(host);
    const FLIGHT = 36;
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
    const step = () => {
      // (Bound by the transition's own event; the ceiling is for an engine that never started it — the judge then
      // reads a mover that never travelled, and the spec's «followed» check says so.)
      if (gliding && performance.now() - glideFrom < 10_000) {
        window.requestAnimationFrame(step);
        return;
      }
      if (kind === 'glide' && i < FLIGHT) {
        i = FLIGHT; // the glide has landed: the rest of the scene is the clean flight's
      }
      i++;
      if (i <= FLIGHT) {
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
