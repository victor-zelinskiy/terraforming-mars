/**
 * A TWEEN OWNS ITS PROPERTY — the script side of the law (`.claude/rules/animations.md` § A TWEEN OWNS ITS PROPERTY).
 *
 * A script that writes a property on an element frame by frame, and a stylesheet that TRANSITIONS that property on
 * that element, fight: every write restarts the transition, what is painted trails the script by about the
 * transition's length, the script's curve is never seen, and whatever the script does at its end — hide, hand over,
 * remove — cuts the element mid-way. The transitions are not wrong: they are a STATE's (a cursor's lift, a dimmed
 * step back, a face's crossfade) and the tween is a MOTION's (a cascade, a recede, a leave); the two were never meant
 * to run together, and nothing said so. The motion witness names the class in a browser (its kind `fought`); the
 * census of 2026-12-05 found it on the quick wheel, the start's queue, the hand's chrome, the Parliament's vote
 * blocks, a colony's result, the dossier's tiles and a flying clone of a card.
 *
 * While a tween writes, the element's stylesheet transition is SUSPENDED, and given back where the tween ENDS —
 * completed or interrupted. Holds are counted: a tween that takes over from another (`overwrite`) never has the
 * transition returned under it.
 *
 * THE SUSPENSION IS AN ATTRIBUTE THE STYLESHEET READS — `data-tween-owned`, and ONE rule
 * (`[data-tween-owned] { transition: none !important; }`, console.less) — never an inline `transition: none`. State
 * written imperatively onto an element a template patches is an attribute (`.claude/rules/animations.md` § A MOTION IS
 * RIGHT ON A SLOW FRAME BY CONSTRUCTION): a `:style` bound as a string replaces the whole inline style at its next
 * patch — mid-tween, and the fight is back in silence; a `:style` that binds `transition` itself overwrites the
 * value, or the restore overwrites the binding's. The attribute survives every class and style patch, the release is a
 * removal with nothing to remember, and `!important` outranks an inline transition a binding writes.
 *
 * THE HOLD LIVES ON WHAT IT HOLDS — a count on the element, the releases a timeline owes on the timeline. No table of
 * this module remembers anything: a hold cannot outlive its element, nor a game (`moduleStateGuard`).
 *
 * ⚠ What comes back with the transition is the STATE's own arrival: an element whose state pose differs from the
 * tween's last frame (a focused tile's lift under a cascade that ended at `y: 0`) goes there by the stylesheet's
 * transition — after the motion, never against it.
 */
/** The mark the stylesheet reads (`[data-tween-owned] { transition: none !important; }`). */
export const TWEEN_OWNED_ATTR = 'data-tween-owned';

const HELD = Symbol('held for a tween');
const OWED = Symbol('releases owed by a timeline');
const LEAVE = Symbol('the release of a leave');
/** How many tweens hold the element — kept on the element. */
type Holder = (HTMLElement | SVGElement) & {[HELD]?: number};

function hold(el: Holder): void {
  const n = (el[HELD] ?? 0) + 1;
  el[HELD] = n;
  if (n === 1) {
    el.setAttribute(TWEEN_OWNED_ATTR, '');
  }
}

function letGo(el: Holder): void {
  const n = el[HELD];
  if (n === undefined) {
    return;
  }
  if (n > 1) {
    el[HELD] = n - 1;
    return;
  }
  delete el[HELD];
  el.removeAttribute(TWEEN_OWNED_ATTR);
}

/**
 * Take the elements for a script's writes NOW. The returned release gives them back — once, however often it is
 * called. For a motion with ends of its own (a leave hook's `done`, a cancel).
 */
export function ownForTween(els: ReadonlyArray<Element | null | undefined>): () => void {
  const mine = els.filter((el): el is HTMLElement | SVGElement => el instanceof HTMLElement || el instanceof SVGElement);
  mine.forEach(hold);
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    mine.forEach(letGo);
  };
}

/**
 * What the owner needs of a timeline and of a tween's vars — STRUCTURAL: this module animates nothing itself and
 * imports no animation library (a GSAP timeline and its `TweenVars` fit as they are).
 */
type EndCallback = 'onComplete' | 'onInterrupt';
type OwningTimeline = {
  eventCallback(type: EndCallback): unknown,
  eventCallback(type: EndCallback, callback: (...args: Array<unknown>) => void): unknown,
};
/** (An index signature, not two optional fields: a type of optional fields alone is WEAK, and a tween's vars — which
 *  name neither callback — would not be inferred through it.) */
type OwnedVars = {[key: string]: unknown};

/** The releases a timeline still owes (kept on the timeline) — given at its own end, whichever way it ends. */
function releaseWith(tl: OwningTimeline & {[OWED]?: Set<() => void>}, release: () => void): void {
  let owed = tl[OWED];
  if (owed === undefined) {
    const mine = new Set<() => void>();
    owed = mine;
    tl[OWED] = mine;
    // THE RELEASE IS CHAINED — never «whoever set the callback last». The timeline's own two ends are kept BESIDE the
    // releases and called after them, and so is an end set LATER: `eventCallback` REPLACES a callback, and a timeline
    // whose `onComplete` / `onInterrupt` is set after its owned tweens were added (a director that learns its
    // completion late — about twenty such setters stand in the client) would drop the releases; a kill of that
    // timeline then left `data-tween-owned` on a child that never rendered — its state's transition suspended for
    // good, a latch (both reviewers of the first cut named it, 2026-12-05). So the timeline's SETTER for these two
    // ends is taken once: it stores the caller's callback (and its params) where the wrapper reads it, and answers a
    // read with the caller's own callback. Every other callback type passes through untouched.
    const own = tl as unknown as {eventCallback: (type: string, ...rest: Array<unknown>) => unknown};
    const native = own.eventCallback.bind(tl);
    const theirs: Record<EndCallback, {fn: unknown, params: unknown}> = {
      onComplete: {fn: native('onComplete'), params: undefined},
      onInterrupt: {fn: native('onInterrupt'), params: undefined},
    };
    for (const type of ['onComplete', 'onInterrupt'] as const) {
      native(type, (...args: Array<unknown>) => {
        for (const fn of Array.from(mine)) {
          fn();
        }
        mine.clear();
        const their = theirs[type];
        if (typeof their.fn === 'function') {
          (their.fn as (...a: Array<unknown>) => void)(...(Array.isArray(their.params) ? their.params : args));
        }
      });
    }
    own.eventCallback = (type: string, ...rest: Array<unknown>): unknown => {
      if (type !== 'onComplete' && type !== 'onInterrupt') {
        return native(type, ...rest);
      }
      if (rest.length === 0) {
        return theirs[type].fn;
      }
      theirs[type] = {fn: rest[0], params: rest[1]};
      return tl;
    };
  }
  owed.add(release);
}

/**
 * The vars of a tween on `els`, OWNED: the elements are taken now (before the tween's first write — a `fromTo`
 * renders at once), and given back when the tween completes or is interrupted — or when its timeline does, whichever
 * comes first (a child killed before its first render says nothing; its timeline does). The caller's own
 * `onComplete` / `onInterrupt` in the vars are kept and called as they were.
 */
export function owned<T extends OwnedVars>(tl: OwningTimeline | undefined, els: ReadonlyArray<Element | null | undefined>, vars: T): T {
  const release = ownForTween(els);
  if (tl !== undefined) {
    releaseWith(tl, release);
  }
  const {onComplete, onInterrupt} = vars;
  return {
    ...vars,
    onComplete: (...args: Array<unknown>) => {
      release();
      (onComplete as ((...a: Array<unknown>) => void) | undefined)?.(...args);
    },
    onInterrupt: (...args: Array<unknown>) => {
      release();
      (onInterrupt as ((...a: Array<unknown>) => void) | undefined)?.(...args);
    },
  };
}

/**
 * A LEAVE owns its panels from its first frame to its `done` — or to its CANCEL, which is another hook's turn: the
 * release is kept on the leaving element itself, where that hook finds it.
 */
export function ownLeave(el: Element & {[LEAVE]?: () => void}, panels: ReadonlyArray<Element>): () => void {
  el[LEAVE]?.();
  const release = ownForTween(panels);
  const end = () => {
    release();
    if (el[LEAVE] === end) {
      delete el[LEAVE];
    }
  };
  el[LEAVE] = end;
  return end;
}

/** The leave was cancelled: its panels are the stylesheet's again. Nothing held — nothing done. */
export function releaseLeave(el: Element & {[LEAVE]?: () => void}): void {
  el[LEAVE]?.();
}

/** Test seam: is the element's transition suspended by a tween right now? */
export function isOwnedForTween(el: Element): boolean {
  return (el as Holder)[HELD] !== undefined;
}
