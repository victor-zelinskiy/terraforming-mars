import type {MotionObservation} from './motionContinuityJudge';

/**
 * THE PAGE'S READER of the motion-continuity witness (`motionContinuity.ts` arms it; the judge is
 * `motionContinuityJudge.ts`). It stands in a module of its own, with NO import of the e2e runner, so its logic — who is
 * followed, when a mover that stopped goes under the cheap watch, what is said the frame it moves again — is pinned by
 * a unit spec on a document with scripted boxes (`tests/client/motionReaderWatch.spec.ts`), not only by the planted
 * controls in a browser.
 *
 * ⚠ SELF-CONTAINED: the function is SERIALIZED into the page. It may use nothing from this module's scope — no
 * helper, no constant; every name it needs is declared inside it.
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

/** The reader — self-contained (it is serialized). Returns what CHANGED since its last call, `null` while all stands. */
export function motionReader(cfg: MotionWitnessConfig): MotionObservation | null {
  /** `[x, y, w, h, opacity, painted]` — a pose without its mover's id. */
  type PoseT = [number, number, number, number, number, 0 | 1];
  type Live = {
    el: Element, id: number, last: string, seen: PoseT | undefined, changedAt: number, until: number, css: boolean,
    /** A HOLDER's picture: the box of its visible children when it paints nothing of its own (read with `seen`) —
     *  or `'child'`: one of them is a mover the witness follows, and the picture's question is that child's own. */
    paint?: [number, number, number, number] | 'child',
    /** A TEXT LEAF's words as they stood at the last frame (`undefined` — it is no leaf): a mover whose words are
     *  other words at the frame its box changed is ANOTHER PICTURE, and no step is read across. */
    words?: string,
  };
  /** A mover under the cheap watch: the box it was last SEEN standing in (`undefined` — it is not painted), and when. */
  /** (`o` — the opacity it was SHOWN with, kept until it has stood one look more: a pose taken in the frame a mover
   *  appears is as faint as it appeared — see `wake`.) */
  type Rest = {el: Element, box: [number, number, number, number] | undefined, at: number, atT: number, words?: string, o?: number};
  type ShiftT = {ft: number, value: number, input: boolean, sources: Array<{sig: string, from: [number, number, number, number], to: [number, number, number, number], o: number}>};
  /** A run of frames in which a script wrote `prop` inline on an element whose stylesheet TRANSITIONS it: the frame of
   *  its last write, how many frames in a row, the transition's length (ms, as the browser reports it). */
  type FightT = {at: number, n: number, ms: number};
  type FoughtProp = 'opacity' | 'transform';
  type State = {
    frame: number, ft: number, seq: number, ids: WeakMap<Element, number>, live: Map<number, Live>, dirty: Set<Element>,
    mo: MutationObserver, shifts: Array<ShiftT>, marks: Array<string>, animFrame: number, vpSent: boolean, dropped: number,
    /** The cheap watch (in the order its movers stopped), the frame it last looked, and the time of the frame before this one. */
    rest: Map<number, Rest>, restFrame: number, prevFt: number, prev2Ft: number,
    /** Movers the witness stopped looking at with no observation to say it in (it fell asleep) — said in the next one. */
    unsaid: Array<number>,
    /** THE FIGHT (see `fought` below): the inline values last seen on a written element, and the runs still open. */
    inline: WeakMap<Element, Record<FoughtProp, string>>, fights: Map<Element, Partial<Record<FoughtProp, FightT>>>,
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
      rest: new Map(), restFrame: -1, prevFt: 0, prev2Ft: 0, unsaid: [],
      inline: new WeakMap(), fights: new Map(),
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
          // HOW MUCH OF IT COULD BE SEEN as the entry is delivered: the product of the opacities up its ancestors, 0 when
          // it is not visible. The browser's record is of LAYOUT — it carries boxes, never this — and a box displaced
          // under an entrance's first transparent frames is no jerk. Unknown (a node already gone) is never «unseen».
          const seen = (node: Node | null): number => {
            let el: Element | null = node instanceof Element ? node : node?.parentElement ?? null;
            if (el === null || !el.isConnected) {
              return 1;
            }
            if (getComputedStyle(el).visibility !== 'visible') {
              return 0;
            }
            let o = 1;
            for (; el !== null && o > 0; el = el.parentElement) {
              const own = Number(getComputedStyle(el).opacity);
              o *= isFinite(own) ? own : 1;
            }
            return Math.round(o * 100) / 100;
          };
          fresh.shifts.push({
            ft: Math.round(e.startTime * 10) / 10, value: Math.round(e.value * 100000) / 100000, input: e.hadRecentInput,
            sources: (e.sources ?? []).slice(0, 6).map((s) => ({
              sig: s.node instanceof Element ? sigOf(s.node) : (s.node?.parentElement !== null && s.node?.parentElement !== undefined ? `#text<${sigOf(s.node.parentElement)}` : '?'),
              from: rect(s.previousRect), to: rect(s.currentRect), o: seen(s.node),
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
    s.prev2Ft = s.prevFt;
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
    s.fights.clear();
    s.shifts.length = 0;
    return null;
  }
  // (`pt` · `qt` — when the frame BEFORE this one was, and the one before that: the length of the frame a step is made
  // in, and of the frame before it, said even where those frames left no observation of their own. Not a reason to file
  // an observation by themselves.)
  const out: MotionObservation = {
    f: s.frame, ft: Math.round(s.ft * 10) / 10,
    ...(s.prevFt > 0 ? {pt: Math.round(s.prevFt * 10) / 10} : {}), ...(s.prev2Ft > 0 ? {qt: Math.round(s.prev2Ft * 10) / 10} : {}),
  };
  if (s.unsaid.length > 0) {
    out.q = s.unsaid.splice(0, s.unsaid.length);
  }
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const visible = (el: Element): boolean => {
    const check = (el as unknown as {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    return check === undefined ? true : check.call(el, {opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true});
  };
  // A HOLDER THAT PAINTS NOTHING IS NOT SEEN. A mover's box says where it IS, never that anything is painted there: a
  // slot whose card is held (its one painting child at opacity 0 under a flying copy) keeps a laid-out, «visible» box
  // and shows nothing. Read by its box it was «seen» until its own cut, and the copy that had long taken the CARD's
  // place — which stood lifted off the slot's box — was named a missed hand-over of the slot (the played album's close,
  // 2026-12-05: 32–77 px, eight per close, and not one pixel of it on the frames). A mover is HOLLOW when no element
  // child of it is visible and it paints nothing of its own (no text, no picture, no ground, no edge, no shadow, no
  // generated box); a hollow mover is not painted — the question of what took its picture's place is its CHILD's.
  // Asked once per read of the page.
  const hollowKnown = new Map<Element, boolean>();
  const paintsItself = (el: Element): boolean => {
    if (/^(?:img|canvas|svg|video|picture|input|textarea|select|button|iframe)$/i.test(el.tagName)) {
      return true;
    }
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === 3 && (node.textContent ?? '').trim() !== '') {
        return true;
      }
    }
    const clear = (color: string): boolean => color === 'transparent' || /,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color);
    const cs = getComputedStyle(el);
    if (cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' || !clear(cs.backgroundColor)) {
      return true;
    }
    if (['top', 'right', 'bottom', 'left'].some((side) => parseFloat(cs.getPropertyValue(`border-${side}-width`)) > 0 && !clear(cs.getPropertyValue(`border-${side}-color`)))) {
      return true;
    }
    if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) {
      return true;
    }
    // A generated box (a cursor's ring, a plate drawn by `::before`) is paint of its own.
    return ['::before', '::after'].some((pseudo) => {
      const content = getComputedStyle(el, pseudo).content;
      return content !== 'none' && content !== 'normal';
    });
  };
  const hollow = (el: Element): boolean => {
    let known = hollowKnown.get(el);
    if (known === undefined) {
      known = !Array.from(el.children).some((child) => visible(child)) && !paintsItself(el);
      hollowKnown.set(el, known);
    }
    return known;
  };
  // A HOLDER IS CUT WHERE ITS PICTURE WAS. A mover that paints nothing of its own is seen in the box of its visible
  // children — a slot whose card stands lifted by the cursor shows the CARD's box, and the proxy that takes the card
  // over is born over that (the proxy law), 14–25 px off the slot's own box: asked of the slot's box, every such pick
  // read as a missed hand-over (the start's deal slots in the deck pick, 2026-12-05). `undefined` — it paints itself
  // (its own box is the picture), or nothing of it is painted. `'child'` — a visible child is itself a mover the
  // witness follows: what took the picture's place is asked by THAT child's cut, once (a holder that asked too named
  // one miss twice — the planted `offset` scene's first form).
  const paintBoxOf = (el: Element): [number, number, number, number] | 'child' | undefined => {
    if (paintsItself(el)) {
      return undefined;
    }
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const child of Array.from(el.children)) {
      if (!visible(child)) {
        continue;
      }
      const known = s.ids.get(child);
      if (known !== undefined && (s.live.has(known) || s.rest.has(known))) {
        return 'child';
      }
      const c = child.getBoundingClientRect();
      if (c.width <= 0 || c.height <= 0) {
        continue;
      }
      left = Math.min(left, c.left);
      top = Math.min(top, c.top);
      right = Math.max(right, c.right);
      bottom = Math.max(bottom, c.bottom);
    }
    return Number.isFinite(left) ? [left, top, right - left, bottom - top] : undefined;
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
    const painted: 0 | 1 = r.width > 0 && r.height > 0 && visible(el) && !hollow(el) ? 1 : 0;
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
  /**
   * A MOVER THAT CHANGED ITS WORDS IS ANOTHER PICTURE. A right-aligned status chip that says other words has another
   * left edge — nothing travelled, one label was replaced by another in the same element (the start's status chip:
   * 229.6 ↔ 364.7 px wide with its right edge still, read as thirty «hops» in one spec, 2026-12-06). The words of a
   * TEXT LEAF (an element with no element child) are kept with it; other words at the frame its box changed, and the
   * witness says it stopped looking — exactly what it says of a mover hidden while it stood. The same words in another
   * place stay a step. (Only a leaf: a holder's picture is its child's.)
   */
  const wordsOf = (el: Element): string | undefined => (el.childElementCount === 0 ? (el.textContent ?? '').trim().slice(0, 160) : undefined);
  const reworded = (was: string | undefined, now: string | undefined): boolean => was !== undefined && now !== undefined && was !== now;
  // ── the cheap watch ──
  /** «It stood in this box through the frame before this one» — or, with no box to vouch for (or other WORDS in
   *  it), «nobody looked». */
  const wake = (id: number, stood: Rest, own: 0 | 1): void => {
    if (stood.box === undefined || reworded(stood.words, wordsOf(stood.el))) {
      (out.q ??= []).push(id);
      return;
    }
    // (A look of THIS frame window vouches for the frame before it: the box had not changed since that frame's look.)
    const sameFrame = stood.at >= s.frame;
    const [x, y, w, h] = stood.box;
    // HOW WELL IT WAS SEEN THERE. The opacity is read NOW — the frame AFTER the one the pose is of — and for a mover
    // that has stood for a while the two are one. Not for a mover that has just APPEARED: a panel that materializes
    // (opacity 0 → 1, a hair of scale) shows its children at an opacity nobody can see, and one frame later they are
    // elsewhere and plain to see. Read at today's opacity, that start pose was «seen standing», and every child of
    // every materializing panel was a shift (the milestones screen: 21 of them, at a pose worn at opacity 0.01).
    const now = seenThrough(stood.el);
    (out.p ??= []).push([id, sameFrame ? s.frame - 1 : stood.at, r1(sameFrame ? s.prevFt : stood.atT), x, y, w, h,
      Math.round((stood.o === undefined ? now : Math.min(now, stood.o)) * 100) / 100, own]);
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
  // ── FOUGHT: a script writes a property frame by frame on an element whose STYLESHEET TRANSITIONS that property ──
  // Every write of the script then restarts the stylesheet's transition: what is painted lags the script by about the
  // transition's length, the script's curve is never seen, and whatever the script does at its END (hide, hand over,
  // remove) cuts the element mid-way — the quick wheel's neighbours were hidden at an opacity of 0.68 by a fade that
  // had «ended» (2026-12-05). A SINGLE write is the stylesheet's own use (one write, then the transition plays) and is
  // no fight: a run is said only once it is over, with its length — the law (how many frames, how long a transition)
  // is the judge's.
  const transitionMs = (el: Element, prop: FoughtProp): number => {
    const cs = getComputedStyle(el);
    const props = cs.transitionProperty.split(',');
    const durations = cs.transitionDuration.split(',');
    let ms = 0;
    for (let i = 0; i < props.length; i++) {
      const p = props[i].trim();
      if (p === prop || p === 'all') {
        const d = durations[i % durations.length].trim();
        ms = d.endsWith('ms') ? parseFloat(d) : parseFloat(d) * 1000;
      }
    }
    return isFinite(ms) ? Math.round(ms) : 0;
  };
  const fought = (el: HTMLElement | SVGElement): void => {
    let known = s.inline.get(el);
    const first = known === undefined;
    if (known === undefined) {
      known = {opacity: '', transform: ''};
      s.inline.set(el, known);
    }
    for (const prop of ['opacity', 'transform'] as const) {
      const now = el.style.getPropertyValue(prop);
      const was = known[prop];
      known[prop] = now;
      // (The first sight of an element says nothing of what was written before it — its value is only remembered.)
      if (first || now === was || now === '') {
        continue;
      }
      const ms = transitionMs(el, prop);
      const runs = s.fights.get(el);
      const run = runs?.[prop];
      if (ms <= 0) {
        continue; // (an open run ends by the frames that pass — below)
      }
      if (run !== undefined && run.at === s.frame) {
        continue; // a second write of one frame
      }
      if (run !== undefined && run.at === s.frame - 1) {
        run.n++;
        run.at = s.frame;
        run.ms = Math.max(run.ms, ms);
      } else {
        s.fights.set(el, {...runs, [prop]: {at: s.frame, n: 1, ms}});
      }
    }
  };
  // A run is OVER when a whole frame passed with no write of its property (or its element left the document) — closed
  // BEFORE this read's writes are counted, so a write after a gap starts a run of its own.
  for (const [el, runs] of Array.from(s.fights.entries())) {
    for (const prop of ['opacity', 'transform'] as const) {
      const run = runs[prop];
      if (run !== undefined && (run.at < s.frame - 1 || !el.isConnected)) {
        if (run.n >= 2) {
          (out.x ??= []).push([idOf(el), prop, run.ms, run.n]);
        }
        delete runs[prop];
      }
    }
    if (runs.opacity === undefined && runs.transform === undefined) {
      s.fights.delete(el);
    }
  }
  // ── who moves: the inline geometry the product wrote since the last call … ──
  for (const el of s.dirty) {
    if (!el.isConnected || !(el instanceof HTMLElement || el instanceof SVGElement)) {
      continue;
    }
    const style = el.style;
    if (GEOMETRY.some((p) => style.getPropertyValue(p) !== '')) {
      follow(el, false);
    }
    fought(el);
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
        // (AN INSTRUMENT'S READING IS NO MOTION: a notification's lifetime bar shrinks for the card's whole life, and
        // a screen that holds one stood «moving» from its arrival to its dismissal — the census never read a
        // notification card at rest on the couch, 2026-12-10. The product names such an element `data-motion-instrument`:
        // what it moves IS what it says — a lifetime, a fill — never a layout in motion.)
        if (typeof target.closest === 'function' && target.closest('[data-motion-instrument]') !== null) {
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
    let from = written !== undefined && written[2] > 0 && written[3] > 0 ? written : seen;
    if (live.paint === 'child') {
      return; // the picture is a followed child's — its own cut asks
    }
    if (live.paint !== undefined) {
      // (The picture's box as it was last seen, carried by the holder's own displacement since.)
      const [px, py, pw, ph] = live.paint;
      from = [r1(px + from[0] - seen[0]), r1(py + from[1] - seen[1]), r1(pw), r1(ph), from[4], from[5]];
    }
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
      const painted = r.width > 0 && r.height > 0 && visible(stood.el) && !hollow(stood.el);
      const was = stood.box;
      if (!painted) {
        // HIDDEN WHILE IT STOOD: where it is shown next is no step of its own — the watch says it stopped looking.
        if (was !== undefined) {
          stood.box = undefined;
          (out.q ??= []).push(id);
        }
      } else if (was === undefined) {
        stood.box = box; // shown again: it stands HERE from now (the stretch before was closed when it hid)
        stood.o = seenThrough(stood.el); // …as faint as it is shown (one read, at the appearance — never per look)
      } else if (box[0] !== was[0] || box[1] !== was[1] || box[2] !== was[2] || box[3] !== was[3]) {
        // DISPLACED: nothing of its own moved it (that would have woken it above) and its box is another.
        s.rest.delete(id);
        if (s.live.size >= cfg.maxLive) {
          s.dropped++;
          (out.q ??= []).push(id);
          s.rest.set(id, {el: stood.el, box, at: s.frame, atT: s.ft, words: wordsOf(stood.el)});
          continue;
        }
        wake(id, stood, 0);
        s.live.set(id, {el: stood.el, id, last: '', seen: undefined, changedAt: s.frame, until: 0, css: false});
        continue;
      }
      if (was !== undefined) {
        stood.o = undefined; // it has stood a look more: from here its opacity is read when it moves, as ever
      }
      stood.at = s.frame;
      stood.atT = s.ft;
      stood.words = wordsOf(stood.el); // (words changed where it stands: the picture it IS now — a later move is that one's)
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
    const words = wordsOf(live.el);
    const otherWords = reworded(live.words, words);
    live.words = words;
    if (key !== live.last) {
      const first = live.last === '';
      if (!first && otherWords) {
        // ANOTHER PICTURE (see `wordsOf`): no step is read from the box the old words stood in.
        (out.q ??= []).push(live.id);
      }
      if (first && pose[2] < cfg.minSize && pose[3] < cfg.minSize) {
        s.live.delete(live.id);
        continue;
      }
      live.last = key;
      live.changedAt = s.frame;
      (out.m ??= []).push([live.id, pose[0], pose[1], pose[2], pose[3], pose[4], pose[5]]);
      if (pose[5] === 1) {
        live.seen = pose;
        live.paint = paintBoxOf(live.el);
      } else if (live.seen !== undefined) {
        // (A mover that only went HOLLOW was not cut: it stands where it stood, and the picture that left was its
        // child's — whose own cut asks what took its place.)
        if (!(pose[2] > 0 && pose[3] > 0 && visible(live.el))) {
          cut(live, 'hidden', pose);
        }
        live.seen = undefined;
      }
    } else if (s.frame - live.changedAt > cfg.stillFrames && s.frame > live.until) {
      // IT STANDS: from the full read to the cheap watch — never out of sight while it is in the document.
      s.live.delete(live.id);
      s.rest.set(live.id, {el: live.el, box: pose[5] === 1 ? [pose[0], pose[1], pose[2], pose[3]] : undefined, at: s.frame, atT: s.ft, words});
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
      out.p === undefined && out.q === undefined && out.x === undefined) {
    return null;
  }
  if (!s.vpSent) {
    s.vpSent = true;
    out.vp = [window.innerWidth, window.innerHeight];
  }
  return out;
}
