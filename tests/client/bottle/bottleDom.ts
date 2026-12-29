/*
 * THE BOTTLE'S PAGE (FREEZE ZERO · B3, the spike) — what jsdom is given so the REAL application can stand in it.
 *
 * jsdom is a DOM with no browser around it. Each thing the bottle adds is listed here WITH ITS REASON AND ITS EVIDENCE
 * (what the application did without it), because every one of them is a place where the bottle's page differs from
 * the suite's bare jsdom (`tests/client/components/setup.ts` adds constructors only, on purpose) — and all of it is
 * taken back by `giveBack()`:
 *
 *   location        the suite's page is `about:blank` (an opaque origin: `history.replaceState` throws, the root's
 *                   route reads no path). The bottle's page is `http://bottle.local/player?id=<seat>&<flags>` — set the
 *                   way `JSDOM#reconfigure` sets it (the suite does not hand its JSDOM object out).
 *   storage         `localStorage` / `sessionStorage`: one in-memory store per bottle (a reload keeps it — `reload()`).
 *   matchMedia      absent in jsdom. Answers «no match» to every query (not reduced motion, not coarse, no HDR).
 *   observers       `ResizeObserver` / `IntersectionObserver`: absent in jsdom. INERT stand-ins (observe nothing).
 *   «has a box»     jsdom lays nothing out: `getClientRects()` is ALWAYS empty and `offsetParent` ALWAYS null — and
 *                   those two are how the console's NETS ask «is this surface rendered» (`consoleLeakDetector.ts`
 *                   `paints` / `anyServingSurfaceRendered`). Without a stand-in every question is STRANDED at once:
 *                   measured on the first mount — `[console-leak-detector] STRANDED PROMPT: waitingFor "initialCards"`
 *                   → `[wait-graph] dead-end` → `[liveness] stall (unserved)` → the ladder's `stack-home`. The stand-in
 *                   answers from the DOM alone: an element has a box when it is connected and neither it nor an
 *                   ancestor is `display: none` INLINE (what `v-show` writes) or `hidden`. A surface a STYLESHEET hides
 *                   still reads «rendered» — the bottle loads no CSS; that difference is the browser monkey's to see.
 *   rects           `getBoundingClientRect()` stays jsdom's 0×0 at 0,0 — left AS IS (the report lists who reads one).
 *   canvas          `getContext()` answers `null` quietly (jsdom prints «Not implemented: HTMLCanvasElement's
 *                   getContext()» through `console.error` — an error record of every bottle).
 *   image decode    `HTMLImageElement#decode` is absent: `GameAtmosphere.vue` calls it bare in `mounted` and throws
 *                   (`TypeError: img.decode is not a function`), and its scene hold then ends by its 4 s bound. A warm
 *                   cache: decoded at once. (`load` events are NOT invented — an `<img @load>` never fires.)
 *   dialog          `HTMLDialogElement` has no `showModal` / `show` / `close`: the product's `showModal(el)`
 *                   (`HTMLDialogElementCompatibility` — `showModal?.()`) was a silent no-op, the card viewer was NEVER
 *                   `[open]` in a bottle, and the pilot's «a look stands open — close it» could not see it (bottle seed
 *                   ap0:5218: 81 presses to the pad's `zoom` rung under a viewer the page never opened, then the door).
 *                   The stand-in is a browser's: `open` set and taken, the `close` event QUEUED, Esc nobody took cancels
 *                   the top modal (a cancelable `cancel`, then the close). Nothing is laid out in its top layer.
 *   CSS             the `CSS` global is absent: `CSS.escape` is called bare by a pad handler
 *                   (`ConsoleScoreExplorer.vue` `descendCategory` — «ReferenceError: CSS is not defined» on A).
 *   Notification    absent: the transport's `notifyTurn()` reads `Notification.permission` bare inside the poll's
 *                   `onload`, BEFORE the chain re-arms. A stand-in that is never granted.
 *   WAAPI           `Element#animate` / `getAnimations` are absent: `BottleAnimation` — a Web Animation on the bottle's
 *                   clock (its header says what asked for it). ⚠ `takePage` must run BEFORE `takeTime` gives the
 *                   globals away only in the sense that nothing here captures a timer: every `setTimeout` /
 *                   `Date.now` below is read at the CALL, when the bottle's clock stands.
 *   CSS lifetime    jsdom runs no stylesheet and no animation, so an element whose END the product binds to
 *                   `animationend` never ends: the notification card's lifetime is the end of its own bar's shrink
 *                   (`ConsoleNotificationCard.vue` — `:style="{animationDuration: ttl + 'ms'}"` + `@animationend`), and
 *                   in the bottle a flow-holding card stood until a press took it (the `hidden` pass, 2026-11-18 ·
 *                   `price-fold-bot-second`: «overdue admission:host:presentation — standing 58 s» behind a bot's turn
 *                   card a browser dismisses in seconds). The stand-in: an element that stands in the DOM with an
 *                   INLINE `animation-duration` — a duration the component set itself — is given ONE `animationend`
 *                   that long after it was first seen, on the bottle's clock, IN A FRAME (a browser dispatches
 *                   animation events in its rendering step: on a page that is not painted the end waits for the page
 *                   to come back); never if it left the DOM or is not displayed by then (the animation was
 *                   cancelled). A pause a STYLESHEET writes (`animation-play-state` under a class — the X-hold) is
 *                   not seen: the bottle loads no CSS.
 *   scrolling       `Element#scrollBy` / `scrollTo` / `scrollIntoView` are absent, `window.scrollTo` prints «Not
 *                   implemented»: no-ops (nothing scrolls without layout).
 *   listeners       every listener the page adds to `window` / `document` is remembered and removed with the page (a
 *                   real reload gets a new window; the bottle keeps jsdom's one).
 */
import {SHEET_ONE_SHOTS} from '../../testing/sheetOneShots';
type Globals = Record<string, unknown>;

export type BottlePage = {
  /** The page's storage (survives `reload()`). */
  storage: Map<string, string>,
  setUrl(url: string): void,
  /** Every read that found an element under a premise declared both ways (`syntheticRect` § never both ways) — empty, always. */
  premiseConflicts(): ReadonlyArray<string>,
  giveBack(): void,
};

class MemoryStorage {
  constructor(private readonly data: Map<string, string>) {}
  get length(): number {
    return this.data.size;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
}

export type BottleAnimationOptions = {duration?: number, delay?: number, endDelay?: number, iterations?: number, fill?: string, easing?: string, id?: string};

/**
 * A WEB ANIMATION ON THE BOTTLE'S CLOCK. jsdom has no `Element#animate`; most callers test for it and take their «no
 * motion» branch, but not all (`AnimatedScaleMarker.vue` calls `markerNow.animate(…)` bare — the random search found
 * it: «TypeError: markerNow.animate is not a function» inside a watcher, after a heat conversion moved the scale).
 * With a stand-in the product takes its REAL branches — a leave that is in flight for its duration, a marker that
 * ARRIVES — and what it waits for comes: `finished` / `onfinish` after `delay + duration × iterations` of the clock
 * (the global `setTimeout` is the bottle's by then), `cancel()` rejecting `finished` (handled, as the standard says),
 * `getAnimations()` listing what still plays or still fills. It paints nothing: jsdom has no style to animate.
 */
export class BottleAnimation {
  public id: string;
  public playState: 'idle' | 'running' | 'paused' | 'finished' = 'running';
  public pending = false;
  public playbackRate = 1;
  public onfinish: ((event: {type: string, target: BottleAnimation}) => void) | null = null;
  public oncancel: ((event: {type: string, target: BottleAnimation}) => void) | null = null;
  public onremove: (() => void) | null = null;
  public readonly finished: Promise<BottleAnimation>;
  public readonly ready: Promise<BottleAnimation>;
  public readonly effect: {target: Element, getKeyframes(): unknown, getTiming(): Required<BottleAnimationOptions>, getComputedTiming(): Required<BottleAnimationOptions> & {endTime: number, activeDuration: number, progress: number | null}};
  private readonly timing: Required<BottleAnimationOptions>;
  private readonly listeners = new Map<string, Set<(event: {type: string, target: BottleAnimation}) => void>>();
  private readonly total: number;
  private startedAt = Date.now();
  private heldAt: number | undefined;
  private timer: unknown;
  private settle: {resolve: (animation: BottleAnimation) => void, reject: (error: Error) => void} = {resolve: () => {}, reject: () => {}};

  constructor(public readonly target: Element, keyframes: unknown, options: number | BottleAnimationOptions | undefined, private readonly registry: Set<BottleAnimation>) {
    const given = typeof options === 'number' ? {duration: options} : options ?? {};
    this.timing = {
      duration: Number(given.duration) || 0, delay: Number(given.delay) || 0, endDelay: Number(given.endDelay) || 0,
      iterations: given.iterations ?? 1, fill: given.fill ?? 'auto', easing: given.easing ?? 'linear', id: given.id ?? '',
    };
    this.id = this.timing.id;
    this.total = this.timing.delay + this.timing.duration * this.timing.iterations + this.timing.endDelay;
    this.effect = {
      target,
      getKeyframes: () => keyframes,
      getTiming: () => ({...this.timing}),
      getComputedTiming: () => ({
        ...this.timing, endTime: this.total, activeDuration: this.timing.duration * this.timing.iterations,
        progress: this.playState === 'idle' ? null : Math.min(1, this.timing.duration === 0 ? 1 : Math.max(0, (this.currentTime ?? 0) - this.timing.delay) / this.timing.duration),
      }),
    };
    this.finished = new Promise<BottleAnimation>((resolve, reject) => {
      this.settle = {resolve, reject};
    });
    // A cancelled animation's `finished` rejects WITHOUT being an unhandled rejection (Web Animations § cancel).
    this.finished.catch(() => {});
    this.ready = Promise.resolve(this);
    registry.add(this);
    this.arm();
  }

  get currentTime(): number | null {
    if (this.playState === 'idle') {
      return null;
    }
    if (this.playState === 'finished') {
      return this.total;
    }
    return Math.min(this.total, (this.heldAt ?? Date.now()) - this.startedAt);
  }
  set currentTime(value: number | null) {
    if (value === null || this.playState === 'idle') {
      return;
    }
    this.startedAt = (this.heldAt ?? Date.now()) - value;
    if (this.playState === 'running') {
      this.arm();
    }
  }
  get startTime(): number {
    return this.startedAt;
  }

  private arm(): void {
    clearTimeout(this.timer as ReturnType<typeof setTimeout>);
    if (Number.isFinite(this.total)) {
      this.timer = setTimeout(() => this.finish(), Math.max(0, this.total - (Date.now() - this.startedAt)));
    }
  }
  private emit(type: 'finish' | 'cancel'): void {
    const event = {type, target: this as BottleAnimation};
    (type === 'finish' ? this.onfinish : this.oncancel)?.(event);
    for (const listener of [...this.listeners.get(type) ?? []]) {
      listener(event);
    }
  }
  play(): void {
    if (this.playState === 'paused' && this.heldAt !== undefined) {
      this.startedAt += Date.now() - this.heldAt;
    } else if (this.playState !== 'running') {
      this.startedAt = Date.now();
    }
    this.heldAt = undefined;
    this.playState = 'running';
    this.registry.add(this);
    this.arm();
  }
  pause(): void {
    if (this.playState === 'running') {
      this.heldAt = Date.now();
      this.playState = 'paused';
      clearTimeout(this.timer as ReturnType<typeof setTimeout>);
    }
  }
  finish(): void {
    if (this.playState === 'finished' || this.playState === 'idle') {
      return;
    }
    clearTimeout(this.timer as ReturnType<typeof setTimeout>);
    this.playState = 'finished';
    // An animation that does not fill forwards stops being one of the element's animations once it is over.
    if (this.timing.fill !== 'forwards' && this.timing.fill !== 'both') {
      this.registry.delete(this);
    }
    this.settle.resolve(this);
    this.emit('finish');
  }
  cancel(): void {
    if (this.playState === 'idle') {
      return;
    }
    clearTimeout(this.timer as ReturnType<typeof setTimeout>);
    const wasFinished = this.playState === 'finished';
    this.playState = 'idle';
    this.registry.delete(this);
    if (!wasFinished) {
      this.settle.reject(Object.assign(new Error('The user aborted a request.'), {name: 'AbortError'}));
    }
    this.emit('cancel');
  }
  reverse(): void {}
  persist(): void {}
  commitStyles(): void {}
  updatePlaybackRate(rate: number): void {
    this.playbackRate = rate;
  }
  addEventListener(type: string, listener: (event: {type: string, target: BottleAnimation}) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: (event: {type: string, target: BottleAnimation}) => void): void {
    this.listeners.get(type)?.delete(listener);
  }
}

/** `JSDOM#reconfigure({url})`, done from inside: the document's URL, its origin, the session history's entry. */
function reconfigureUrl(url: string, parse: (url: string) => unknown, originOf: (parsed: unknown) => string): void {
  const win = (globalThis as unknown as Globals).window as {
    _document: {_URL: unknown, _origin: string, _clearBaseURLCache(): void},
    _sessionHistory: {currentEntry: {url: unknown}},
  };
  const parsed = parse(url);
  if (parsed === null) {
    throw new TypeError(`Could not parse "${url}" as a URL`);
  }
  win._document._URL = parsed;
  win._document._origin = originOf(parsed);
  win._sessionHistory.currentEntry.url = parsed;
  win._document._clearBaseURLCache();
}

/**
 * A SYNTHETIC LAYOUT (opt-in — `BottleOptions.layout: 'synthetic'`). jsdom lays nothing out, so every measured END is
 * 0×0: a card's flight has no slot to land in, the hold behind it stands to its ceiling, and a walk spends its presses
 * in front of waits a browser ends in half a second (the monkey's first full pass: `ma-price:price-end` on 116 tables,
 * `played-hero:target` on 63, the arrivals' admission block on 17 — and 38 % of the declared flows reached on a
 * sample where a browser reaches far more). The synthetic layout gives every DISPLAYED element a rect that is
 *   · NON-EMPTY (120 × 60 — past every «is there a slot» threshold), so a flight has two ends and lands on the
 *     bottle's clock;
 *   · DETERMINISTIC — its position is a hash of the element's path among its ancestors' children, so a walk is the
 *     same run every time;
 *   · SCATTERED over a 1920 × 1080 viewport rather than one box for all — a geometric judgement that asks «is A's
 *     centre inside B» (`sceneCovers`) answers «no» for almost every pair instead of «yes» for every pair.
 * It is NOT a layout: nothing about WHERE things are is true, and what stands on geometry stays the browser monkey's.
 * What it buys is the DECISIONS behind measured ends — they run at their time, not a ceiling later.
 *
 * A GEOMETRIC PREMISE IS DECLARED, NEVER INHERITED (`BottleOptions.offscreen` / `onscreen`, 2026-12-05). A rect here is
 * a hash of the element's path, so «this face is off the screen» — or «on it» — was never a fact of a replay: it was
 * that hash's luck, a coin of about 39 % on and 61 % off (the scatter is 1920 × 1080, jsdom's viewport 1024 × 768), and
 * one element put beside the face (the start seat's own ring) moved its made-up rect onto the screen: a replay whose
 * premise was «the place has no face to show» went red with the product untouched. A replay whose verdict stands on
 * WHERE an element is says so:
 *   · `offscreen` — the element's own hash rect is moved a whole scatter to the right (past the edge of any viewport the
 *     scatter covers), the same size;
 *   · `onscreen` — the element's own hash rect is FOLDED into the page's viewport (`left = h % (innerWidth − 120)`,
 *     `top = (h >>> 11) % (innerHeight − 60)`): the whole box inside, the same size, and still a function of the path,
 *     so two declared elements do not all stand on one point.
 * A declaration covers a SUBTREE — an element is placed when it OR AN ANCESTOR matches (`el.closest(selector)`): what the
 * product measures is rarely the element a replay names. A face is read through its children (the shelf's top slot
 * through its `.con-splayed__face`, a capsule through its `.pcard__res`), and a premise that moved the slot but left the
 * face's children on the hash would hand every reader inside it the old coin. Every other element keeps the rect it has
 * without a declaration. One model, so every reader of geometry — a rect, a list of rects — sees it.
 * THE SAME ELEMENT IS NEVER DECLARED BOTH WAYS: a selector named in both lists is refused at boot
 * (`checkSyntheticPremise`), and an element that falls under both (an off-screen shelf with an on-screen face inside it)
 * throws at its first read — and the page remembers it, so the bottle's `dispose()` says it even when a reader swallowed
 * the throw. A premise that contradicts itself is the replay's error, never a coin to toss.
 */
export const SYNTHETIC_SCATTER_WIDTH = 1920;
export const SYNTHETIC_SCATTER_HEIGHT = 1080;
export const SYNTHETIC_RECT_WIDTH = 120;
export const SYNTHETIC_RECT_HEIGHT = 60;

/** What a replay declares about WHERE elements stand (the synthetic layout only): lists of selectors, each a subtree. */
export type SyntheticPremise = {offscreen?: ReadonlyArray<string>, onscreen?: ReadonlyArray<string>};

export type SyntheticRect = {x: number, y: number, top: number, left: number, right: number, bottom: number, width: number, height: number, toJSON: () => object};

/** A premise that cannot hold is refused before the page is taken: a geometric premise with no layout, a selector both ways. */
export function checkSyntheticPremise(layout: 'none' | 'synthetic', premise: SyntheticPremise): void {
  const offscreen = premise.offscreen ?? [];
  const onscreen = premise.onscreen ?? [];
  if (layout !== 'synthetic' && offscreen.length + onscreen.length > 0) {
    throw new Error('a geometric premise needs the synthetic layout — with no layout every rect is 0×0 and nothing is anywhere ' +
      `(offscreen ${JSON.stringify(offscreen)}, onscreen ${JSON.stringify(onscreen)})`);
  }
  const both = offscreen.filter((selector) => onscreen.includes(selector));
  if (both.length > 0) {
    throw new Error(`a geometric premise declared both ways: ${JSON.stringify(both)} is named off the screen AND on it`);
  }
}

/** The hash of an element's PATH — its index among its siblings, for itself and for every ancestor (FNV-1a). */
export function syntheticHash(el: Element): number {
  let h = 2166136261;
  for (let at: Element | null = el; at !== null && at.parentElement !== null; at = at.parentElement) {
    let index = 0;
    for (let sibling = at.previousElementSibling; sibling !== null; sibling = sibling.previousElementSibling) {
      index++;
    }
    h = Math.imul(h ^ (index + 1), 16777619) >>> 0;
  }
  return h;
}

/** The first of `selectors` that the element or one of its ancestors matches — the declaration that places it. */
function declaredBy(el: Element, selectors: ReadonlyArray<string>): string | undefined {
  return selectors.find((selector) => el.closest(selector) !== null);
}

export function syntheticRect(el: Element, premise: SyntheticPremise = {}): SyntheticRect {
  const h = syntheticHash(el);
  const width = SYNTHETIC_RECT_WIDTH;
  const height = SYNTHETIC_RECT_HEIGHT;
  const away = declaredBy(el, premise.offscreen ?? []);
  const near = declaredBy(el, premise.onscreen ?? []);
  if (away !== undefined && near !== undefined) {
    throw new Error(`a geometric premise declared both ways: <${el.tagName.toLowerCase()} class="${el.getAttribute('class') ?? ''}"> ` +
      `stands under offscreen «${away}» and under onscreen «${near}»`);
  }
  let left = h % (SYNTHETIC_SCATTER_WIDTH - width);
  let top = (h >>> 11) % (SYNTHETIC_SCATTER_HEIGHT - height);
  if (away !== undefined) {
    left += SYNTHETIC_SCATTER_WIDTH;
  } else if (near !== undefined) {
    const view = el.ownerDocument.defaultView;
    if (view === null) {
      throw new Error('an element declared on the screen belongs to no window — there is no viewport to fold it into');
    }
    left = h % (view.innerWidth - width);
    top = (h >>> 11) % (view.innerHeight - height);
  }
  return {x: left, y: top, top, left, right: left + width, bottom: top + height, width, height, toJSON: () => ({})};
}

/**
 * WHERE A RECT STANDS for every reader of a visible end: `on` — its centre inside the viewport, `off` — outside it,
 * `empty` — no box (the arithmetic of `transferEndVerdict`: `empty` at a width or a height ≤ 4, `off-screen` by the
 * centre).
 */
export function screenSideOf(rect: {left: number, top: number, width: number, height: number}, viewport: {innerWidth: number, innerHeight: number}): 'on' | 'off' | 'empty' {
  if (rect.width <= 4 || rect.height <= 4) {
    return 'empty';
  }
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return cx < 0 || cy < 0 || cx > viewport.innerWidth || cy > viewport.innerHeight ? 'off' : 'on';
}

export function takePage(nodeRequire: (id: string) => unknown, url: string, storage: Map<string, string> = new Map(), layout: 'none' | 'synthetic' = 'none', premise: SyntheticPremise = {}): BottlePage {
  checkSyntheticPremise(layout, premise);
  const globals = globalThis as unknown as Globals;
  const win = globals.window as Globals;
  const doc = globals.document as Document;
  const whatwg = nodeRequire('whatwg-url') as {parseURL(url: string): unknown, serializeURLOrigin(parsed: unknown): string};
  const setUrl = (next: string) => reconfigureUrl(next, whatwg.parseURL, whatwg.serializeURLOrigin);
  setUrl(url);

  const saved: Array<() => void> = [];
  const replace = (host: Globals, key: string, value: unknown): void => {
    const descriptor = Object.getOwnPropertyDescriptor(host, key);
    Object.defineProperty(host, key, {value, configurable: true, writable: true, enumerable: descriptor?.enumerable ?? true});
    saved.push(() => {
      if (descriptor !== undefined) {
        Object.defineProperty(host, key, descriptor);
      } else {
        delete host[key];
      }
    });
  };
  const both = (key: string, value: unknown): void => {
    replace(globals, key, value);
    replace(win, key, value);
  };
  /** What the page left on `window` (its probes: `__conReady`, `__conFieldRecorder`, `_translations` …) goes with it. */
  const windowKeysBefore = new Set(Object.getOwnPropertyNames(win));
  /** …and on the document: only what THIS page added is taken away (another spec's leftovers are not the bottle's). */
  const nodesBefore = new Set<Element>([...doc.body.children, ...doc.head.children]);
  const attributesBefore = new Map<Element, Map<string, string>>(
    [doc.documentElement, doc.body].map((element) => [element, new Map([...element.attributes].map((a) => [a.name, a.value]))]));
  const titleBefore = doc.title;

  both('localStorage', new MemoryStorage(storage));
  both('sessionStorage', new MemoryStorage(new Map()));
  both('matchMedia', (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }));
  class InertObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
    takeRecords(): Array<unknown> {
      return [];
    }
  }
  for (const name of ['ResizeObserver', 'IntersectionObserver']) {
    if (globals[name] === undefined) {
      both(name, InertObserver);
    }
  }
  if (globals.CSS === undefined) {
    both('CSS', {
      // (Every ASCII character that is not a name character is escaped; anything above ASCII is a name character.)
      escape: (value: string) => String(value).replace(/[^a-zA-Z0-9_\-\x80-\uffff]/g, (ch) => '\\' + ch),
      supports: () => false,
    });
  }
  if (globals.Notification === undefined) {
    both('Notification', {permission: 'denied', requestPermission: () => Promise.resolve('denied')});
  }
  // THE PAGE IS IN PLAIN VIEW. jsdom's document is `prerender` — hidden — unless told otherwise, and the product asks
  // «is somebody looking at this page» in earnest: the witness of the supervisor's pulse judges only a visible page,
  // the turn handoff and the overflow guard likewise. A bottle is a page somebody plays.
  replace(doc as unknown as Globals, 'visibilityState', 'visible');
  replace(doc as unknown as Globals, 'hidden', false);

  // ── «has a box» ──
  const displayed = (el: Element): boolean => {
    if (!el.isConnected) {
      return false;
    }
    for (let at: Element | null = el; at !== null; at = at.parentElement) {
      if ((at as HTMLElement).style?.display === 'none' || at.hasAttribute('hidden')) {
        return false;
      }
    }
    return true;
  };
  const ElementProto = (globals.Element as {prototype: Globals}).prototype;
  const HtmlProto = (globals.HTMLElement as {prototype: Globals}).prototype;
  const box = {x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({})};
  /** Every element whose read found its premise declared both ways (`syntheticRect` throws; a reader may swallow it). */
  const premiseConflicts: Array<string> = [];
  const rectOf = (el: Element): SyntheticRect => {
    try {
      return syntheticRect(el, premise);
    } catch (error) {
      premiseConflicts.push(error instanceof Error ? error.message : String(error));
      throw error;
    }
  };
  replace(ElementProto, 'getClientRects', function(this: Element) {
    return displayed(this) ? [layout === 'synthetic' ? rectOf(this) : box] : [];
  });
  if (layout === 'synthetic') {
    replace(ElementProto, 'getBoundingClientRect', function(this: Element) {
      return displayed(this) ? rectOf(this) : box;
    });
    for (const [name, size] of [['offsetWidth', 120], ['offsetHeight', 60], ['clientWidth', 120], ['clientHeight', 60]] as const) {
      const own = Object.getOwnPropertyDescriptor(HtmlProto, name) ?? Object.getOwnPropertyDescriptor(ElementProto, name);
      const holder = Object.getOwnPropertyDescriptor(HtmlProto, name) !== undefined ? HtmlProto : ElementProto;
      Object.defineProperty(holder, name, {
        configurable: true,
        get(this: Element) {
          return displayed(this) ? size : 0;
        },
      });
      saved.push(() => {
        if (own !== undefined) {
          Object.defineProperty(holder, name, own);
        }
      });
    }
  }
  const offsetParent = Object.getOwnPropertyDescriptor(HtmlProto, 'offsetParent');
  Object.defineProperty(HtmlProto, 'offsetParent', {
    configurable: true,
    get(this: Element) {
      return displayed(this) ? this.parentElement : null;
    },
  });
  saved.push(() => {
    if (offsetParent !== undefined) {
      Object.defineProperty(HtmlProto, 'offsetParent', offsetParent);
    }
  });
  const CanvasProto = (globals.HTMLCanvasElement as {prototype: Globals} | undefined)?.prototype;
  if (CanvasProto !== undefined) {
    replace(CanvasProto, 'getContext', () => null);
  }
  const ImageProto = (globals.HTMLImageElement as {prototype: Globals} | undefined)?.prototype;
  if (ImageProto !== undefined && ImageProto.decode === undefined) {
    replace(ImageProto, 'decode', () => Promise.resolve());
  }

  // ── a modal DIALOG ── (the header's «dialog»): jsdom has the element and its `open`, no methods.
  const DialogProto = (globals.HTMLDialogElement as {prototype: Globals} | undefined)?.prototype;
  if (DialogProto !== undefined && DialogProto.showModal === undefined) {
    /** The modal dialogs standing, in their order (the top one is the one Esc cancels). */
    const modals: Array<HTMLDialogElement> = [];
    const open = (el: HTMLDialogElement, modal: boolean): void => {
      if (el.hasAttribute('open')) {
        return;
      }
      el.setAttribute('open', '');
      if (modal) {
        modals.push(el);
      }
    };
    replace(DialogProto, 'showModal', function(this: HTMLDialogElement) {
      open(this, true);
    });
    replace(DialogProto, 'show', function(this: HTMLDialogElement) {
      open(this, false);
    });
    replace(DialogProto, 'close', function(this: HTMLDialogElement, returnValue?: string) {
      if (!this.hasAttribute('open')) {
        return;
      }
      this.removeAttribute('open');
      if (returnValue !== undefined) {
        (this as unknown as {returnValue: string}).returnValue = returnValue;
      }
      const at = modals.indexOf(this);
      if (at !== -1) {
        modals.splice(at, 1);
      }
      // (A browser QUEUES the `close` event — an element task, never inside the call.)
      setTimeout(() => this.dispatchEvent(new (win.Event as typeof Event)('close')), 0);
    });
    // Esc on the top modal — the browser's close watcher: a keydown NOBODY took (not default-prevented once every
    // listener has run) fires a cancelable `cancel`, and an un-vetoed cancel closes the dialog.
    const onEsc = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') {
        return;
      }
      queueMicrotask(() => {
        const top = modals[modals.length - 1];
        if (e.defaultPrevented || top === undefined || !top.isConnected || !top.hasAttribute('open')) {
          return;
        }
        const cancel = new (win.Event as typeof Event)('cancel', {cancelable: true});
        if (top.dispatchEvent(cancel)) {
          top.close();
        }
      });
    };
    doc.defaultView?.addEventListener('keydown', onEsc);
    saved.push(() => {
      doc.defaultView?.removeEventListener('keydown', onEsc);
      modals.splice(0);
    });
  }

  // ── scrolling ── nothing scrolls without layout; the calls must exist (`viewportEl?.scrollBy is not a function` —
  // `ConsoleScoreExplorer.vue` `scrollCatBody`), and jsdom's own `window.scrollTo` prints «Not implemented».
  for (const name of ['scrollBy', 'scrollTo', 'scrollIntoView']) {
    if (ElementProto[name] === undefined) {
      replace(ElementProto, name, () => {});
    }
  }
  both('scrollTo', () => {});
  both('scrollBy', () => {});

  // ── WAAPI ── see `BottleAnimation` below.
  const animations = new Set<BottleAnimation>();
  const relevant = (within: (target: Element) => boolean): Array<BottleAnimation> =>
    [...animations].filter((animation) => animation.playState !== 'idle' && animation.target.isConnected && within(animation.target));
  if (ElementProto.animate === undefined) {
    replace(ElementProto, 'animate', function(this: Element, keyframes: unknown, options?: number | BottleAnimationOptions) {
      return new BottleAnimation(this, keyframes, options, animations);
    });
    replace(ElementProto, 'getAnimations', function(this: Element, options?: {subtree?: boolean}) {
      return relevant((target) => target === this || (options?.subtree === true && this.contains(target)));
    });
    replace(doc as unknown as Globals, 'getAnimations', () => relevant(() => true));
  }
  // (The page is gone by the time this runs: what still played is dropped, nobody is told.)
  saved.push(() => animations.clear());

  // ── a CSS animation's END ── (the header's «CSS lifetime»)
  const ended = new WeakSet<Element>();
  const timeOf = (text: string): number => {
    const value = parseFloat(text);
    return Number.isFinite(value) ? (/ms\s*$/.test(text) ? value : value * 1000) : NaN;
  };
  const armLifetime = (el: Element): void => {
    const style = (el as HTMLElement).style;
    const ms = style === undefined ? NaN : timeOf(style.animationDuration ?? '');
    if (ended.has(el) || !Number.isFinite(ms) || ms <= 0) {
      return;
    }
    ended.add(el);
    // (Read at the CALL: by the time a component mounts, the bottle's clock stands.)
    const later = globals.setTimeout as (fn: () => void, ms: number) => unknown;
    const frame = globals.requestAnimationFrame as (fn: () => void) => unknown;
    later(() => frame(() => {
      if (displayed(el)) {
        const PageEvent = win.Event as new (type: string, init?: object) => Event;
        el.dispatchEvent(new PageEvent('animationend', {bubbles: true}));
      }
    }), ms);
  };
  // ── THE SHEET's ONE-SHOTS (`tests/testing/sheetOneShots.ts`) ── played once for as long as their element wears the class: one that loses it, or is made anew,
  // was cancelled, as a browser cancels it.
  const playing = new Map<string, Map<Element, object>>(SHEET_ONE_SHOTS.map((shot) => [shot.name, new Map()]));
  /** (A class is often worn by an ancestor: whoever plays is asked again at every change, not only the one that changed.) */
  const dropCancelled = (): void => {
    for (const shot of SHEET_ONE_SHOTS) {
      for (const el of [...playing.get(shot.name)!.keys()].filter((one) => !one.isConnected || !one.matches(shot.at))) {
        playing.get(shot.name)!.delete(el);
      }
    }
  };
  const playOneShots = (el: Element): void => {
    for (const shot of SHEET_ONE_SHOTS) {
      const mine = playing.get(shot.name)!;
      if (el.matches(shot.at) && !mine.has(el)) {
        const spell = {};
        mine.set(el, spell);
        const row = el.closest('[style*="--i"]') as HTMLElement | null;
        const later = globals.setTimeout as (fn: () => void, ms: number) => unknown;
        const frame = globals.requestAnimationFrame as (fn: () => void) => unknown;
        later(() => frame(() => {
          if (mine.get(el) === spell && displayed(el)) {
            const PageEvent = win.Event as new (type: string, init?: object) => Event;
            el.dispatchEvent(Object.assign(new PageEvent('animationend', {bubbles: true}), {animationName: shot.name}));
          }
        }), shot.ms + (shot.delayMs?.(Number(row?.style.getPropertyValue('--i') ?? 0) || 0) ?? 0));
      }
    }
  };
  const ONE_SHOTS = SHEET_ONE_SHOTS.map((shot) => shot.at).join(', ');
  const Observer = win.MutationObserver as (new (cb: (records: Array<{addedNodes: ArrayLike<Node>, target: Node, type: string}>) => void) => {observe(target: Node, init: object): void, disconnect(): void}) | undefined;
  if (Observer !== undefined) {
    const lifetimes = new Observer((records) => {
      dropCancelled();
      for (const record of records) {
        const roots = record.type === 'attributes' ? [record.target] : Array.from(record.addedNodes);
        for (const root of roots) {
          if (root.nodeType !== 1) {
            continue;
          }
          armLifetime(root as Element);
          playOneShots(root as Element);
          (root as Element).querySelectorAll(ONE_SHOTS).forEach(playOneShots);
          if (record.type !== 'attributes') {
            (root as Element).querySelectorAll('[style*="animation-duration"]').forEach(armLifetime);
          }
        }
      }
    });
    lifetimes.observe(doc.documentElement, {childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class']});
    saved.push(() => lifetimes.disconnect());
  }

  // ── the page's listeners on the two objects that outlive it ──
  type Listens = {
    addEventListener(type: string, listener: unknown, options?: unknown): void,
    removeEventListener(type: string, listener: unknown, options?: unknown): void,
  };
  type Listening = {target: Listens, type: string, listener: unknown, options: unknown};
  const listening: Array<Listening> = [];
  for (const target of [win as unknown as Listens, doc as unknown as Listens]) {
    const add = target.addEventListener.bind(target);
    replace(target as unknown as Globals, 'addEventListener', (type: string, listener: unknown, options?: unknown) => {
      listening.push({target, type, listener, options});
      add(type, listener, options);
    });
  }

  return {
    storage,
    setUrl,
    premiseConflicts: () => [...premiseConflicts],
    giveBack: () => {
      for (const {target, type, listener, options} of listening.splice(0)) {
        target.removeEventListener(type, listener, options);
      }
      for (const restore of saved.reverse()) {
        restore();
      }
      saved.length = 0;
      for (const key of Object.getOwnPropertyNames(win)) {
        if (!windowKeysBefore.has(key)) {
          delete win[key];
        }
      }
      // What the page wrote on the document (teleports, the root's classes and variables, injected styles).
      for (const parent of [doc.body, doc.head]) {
        for (const child of [...parent.children]) {
          if (!nodesBefore.has(child)) {
            child.remove();
          }
        }
      }
      for (const element of [doc.documentElement, doc.body]) {
        const before = attributesBefore.get(element) ?? new Map<string, string>();
        for (const attribute of [...element.attributes]) {
          if (!before.has(attribute.name)) {
            element.removeAttribute(attribute.name);
          }
        }
        for (const [name, value] of before) {
          element.setAttribute(name, value);
        }
      }
      doc.title = titleBefore;
      setUrl('about:blank');
    },
  };
}
