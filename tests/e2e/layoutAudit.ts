import type {Page} from '@playwright/test';
import {readSettled} from './settledRead';
import {judgeLayout, LayoutFinding, LayoutRead, RingMeasure, TextMeasure, UnitMeasure} from './layoutAuditJudge';

/**
 * ⭐ THE LAYOUT-HONESTY AUDIT — the page half (the judge: `layoutAuditJudge.ts`).
 *
 * A screen AT REST is asked one question of every run of text it paints: is all of it there? The read knows no
 * selector of the product — it walks the painted text of the document and measures, for each run, the box the text
 * takes (the union of its line boxes — what the glyphs need) against the box its clipping ancestors leave it (every
 * ancestor on its containing-block chain whose overflow is not `visible`) and against the viewport.
 *
 * …and a second one of every CURSOR it shows: is its ring whole? A cursor host is an element whose own
 * `--con-cursor-on` is on while its parent's is not (the cursor's one token — every host speaks it, `.con-cursor()`);
 * its hard ring is the largest outer box-shadow with no blur it paints — on itself, or on its `::after` / `::before`
 * layer — and the ring's box is asked of the same clipping chain (a layer's ring is clipped by the host's own overflow
 * too; an axis an ancestor really scrolls on is left open).
 *
 * …and three more, from the field (2026-12-06 — a reward card cut by its stage, glyphs over the numbers of a tile, a
 * digit over the next tile's border; none of it was a word cut by its own box):
 *   · of every UNIT — a card face (`.pcard`: the one picture of the product whose box is its content): what its
 *     clipping ancestors take of it, side by side, with a side its list can still be SCROLLED towards left open. The
 *     docked fan is not asked (it stands behind the bar by design: its crown is the design);
 *   · of every run of text — WHAT IS PAINTED OVER IT: the engine's own paint order at three points along the run
 *     (`elementsFromPoint` — for the length of the read every element takes pointer events, or the hit test would
 *     skip most of the console's layers; one style written and removed in one task, nothing painted between). The
 *     first thing in the stack that PAINTS decides: the run itself (or kin of it) — nothing covers it; an unrelated
 *     picture, word or opaque ground — a cover, told with the share of the screen their common ancestor takes;
 *   · and WHETHER IT STANDS OUTSIDE ITS TILE: the nearest ancestor that draws a frame of its own (a border or a
 *     ground), when that ancestor does not clip the run.
 *
 * Read through `readSettled` (two reads a frame apart that agree): a box read once is wherever the machine had got to.
 */

/** The units of a screen — pictures whose box is their content. The docked fan's bodies stand behind the bar by design. */
export const LAYOUT_UNITS = '.pcard';
/**
 * …and the hand's INTAKE with it (`ConsoleHandDeliveryLayer`): a card that arrives in the hand flips to its back and
 * dives BEHIND the bar into the dock — its layer stands under the footer by design, and its proxy at its landing is a
 * card in the dock's own pose (a census of whole games named one, 2026-12-06: «a unit of 170×244 at 876,1064 loses
 * 228 px on the bottom to the viewport» — sixteen pixels of a back above the screen's edge, where the pack's backs
 * stand). Whether a proxy LEAVES is the delivery's own contract (its hold and its watchdog), never a question of layout.
 *
 * …and the board of an expansion the console has NOT TAKEN yet (`MoonBoard` — the Moon is the frontier: the creator
 * offers no plate for it, and its board is the upstream's own, mounted whole in a stage that was never fitted to it).
 * A fixture turns the expansion on to read a tag's badge in the rail, and the census of the whole suite named the
 * board's scale digits, its legend and a habitat's name «cut by the stage» twenty-six times (2026-12-08). That layout is
 * asked from the day the expansion is taken into scope — a row of its adaptation, never a finding before it. The SAME
 * classes on the board of Mars stay asked: the exemption is the Moon's root, not a class.
 */
export const LAYOUT_UNITS_NOT_ASKED = '.con-handreveal-layer, .con-handdelivery-layer, .moon-board';

/** The page's read — self-contained (it is serialized; `screenCensus.ts` plants it in the page to take it at every rest). */
export function layoutRead({max, units: unitsSelector, unitsNotAsked, paged = '.con-hand__album, .con-album', plateShare = 0.08}: {max: number, units: string, unitsNotAsked: string, paged?: string, plateShare?: number}): LayoutRead {
  // A SIGNATURE IS THE FORM, NEVER THE VALUE: a class that ends in a number (`val-4`, `step-2`) is what the element
  // SHOWS, not what it is — five marks of one scale were five classes of the census, and five tickets of one night
  // (2026-12-06). Such a class is passed over; the form's next class takes its place. (The ATTRIBUTE, never
  // `className`: an SVG element's is no string, and a classed `<text>` of the board read as nameless.)
  const formOf = (el: Element): string => {
    const cls = (el.getAttribute('class') ?? '').trim().split(/\s+/).filter((c) => c !== '' && !/(?:^|[-_])\d+$/.test(c)).slice(0, 2);
    return cls.length === 0 ? '' : `${el.tagName.toLowerCase()}${cls.map((c) => `.${c}`).join('')}`;
  };
  // …AND A NAMELESS ELEMENT IS NAMED BY WHERE IT STANDS: a bare `<b>`, `<em>`, `<span>` is no class of anything —
  // `text/outside/b` was one name for a counter of the top strip and for a word of a vote's fact tile, and the ticket
  // that held the first hid the second for a night (2026-12-08). Its nearest named ancestor comes first: `<that> > b`.
  const sigOf = (el: Element): string => {
    const own = formOf(el);
    if (own !== '') {
      return own;
    }
    const tag = el.tagName.toLowerCase();
    for (let a = el.parentElement, depth = 0; a !== null && a !== document.body && depth < 6; a = a.parentElement, depth++) {
      const named = formOf(a);
      if (named !== '') {
        return `${named}>${tag}`;
      }
    }
    return tag;
  };
  // Whole pixels: two reads a frame apart must AGREE to be a read at rest, and a sub-pixel breath of an ambient loop
  // is not a move of the layout.
  const r1 = (n: number) => Math.round(n);
  const visible = (el: Element): boolean => {
    const check = (el as unknown as {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    return check === undefined ? true : check.call(el, {opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true});
  };
  type Box = [number, number, number, number];
  /** (`room` — how far the box can still be scrolled towards `[left, top, right, bottom]`, px; 0 where the player cannot.) */
  type Clipper = {sig: string, box: Box, scrollsX: boolean, scrollsY: boolean, ellipsis: boolean, own?: [number, number], room: Box, el: Element, shut?: boolean};
  /** The parts of a CSS list at its top level (a `calc()` keeps its commas and spaces). */
  const listOf = (text: string, separator: ',' | ' '): Array<string> => {
    const out: Array<string> = [];
    let depth = 0;
    let part = '';
    for (const ch of text) {
      depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
      if (depth === 0 && (separator === ',' ? ch === ',' : /\s/.test(ch))) {
        out.push(part);
        part = '';
      } else {
        part += ch;
      }
    }
    out.push(part);
    return out.map((v) => v.trim()).filter((v) => v !== '');
  };
  /**
   * A CLIP-PATH IS A CLIPPER TOO — what it leaves of its element, on the screen. The board's stage clips its planet by
   * one while a scene's camera holds it (`overflow: visible` + a polygon down to the dock's clearance): the oceans'
   * scale stood cut through its digits for a whole scene in the field, and an audit that asked `overflow` alone saw
   * nothing cut there. `inset()` is read as it is, a `polygon()` by its bounding box — never more of a clip than it
   * is (a chamfered plate clips to its own box); a circle, an ellipse or a path clips by a curve the audit does not
   * follow. The computed value keeps its percentages and its `calc()`: a length is its px and % parts summed, the px
   * in the element's OWN pixels (a scaled card face).
   */
  const clipPathBox = (a: Element, cs: CSSStyleDeclaration): Box | undefined => {
    const value = (cs.clipPath ?? '').trim();
    const shape = /^(inset|polygon)\(([\s\S]*)\)(?:\s+[a-z-]+)?$/.exec(value);
    if (shape === null) {
      return undefined;
    }
    const r = a.getBoundingClientRect();
    const own = a as HTMLElement;
    const sx = own.offsetWidth > 0 ? r.width / own.offsetWidth : 1;
    const sy = own.offsetHeight > 0 ? r.height / own.offsetHeight : 1;
    const length = (expr: string, size: number, scale: number): number => {
      let px = 0;
      let share = 0;
      for (const m of expr.matchAll(/([+-]?\s*\d*\.?\d+(?:e[+-]?\d+)?)(px|%)/g)) {
        const n = Number(m[1].replace(/\s+/g, ''));
        if (m[2] === '%') {
          share += n;
        } else {
          px += n;
        }
      }
      return share / 100 * size + px * scale;
    };
    if (shape[1] === 'inset') {
      const [top, right = top, bottom = top, left = right] = listOf(shape[2].split(' round ')[0], ' ');
      if (top === undefined) {
        return undefined;
      }
      const t = length(top, r.height, sy);
      const l = length(left, r.width, sx);
      return [r.left + l, r.top + t, r.width - l - length(right, r.width, sx), r.height - t - length(bottom, r.height, sy)];
    }
    const points = listOf(shape[2], ',').map((point) => listOf(point, ' ')).filter((point) => point.length === 2);
    if (points.length < 3) {
      return undefined;
    }
    const xs = points.map((point) => r.left + length(point[0], r.width, sx));
    const ys = points.map((point) => r.top + length(point[1], r.height, sy));
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  };
  const meet = (a: Box, b: Box): Box => {
    const l = Math.max(a[0], b[0]);
    const t = Math.max(a[1], b[1]);
    return [l, t, Math.min(a[0] + a[2], b[0] + b[2]) - l, Math.min(a[1] + a[3], b[1] + b[3]) - t];
  };
  /**
   * THE CLIPPING ANCESTORS of an element, nearest first (`self` — the element itself is asked too: it clips its own
   * text and its own pseudo layers, never its own box-shadow). Each with the box it clips to — an axis it does not clip
   * is open (±1e6) — and whether it really scrolls on each axis.
   *
   * ONLY THE CONTAINING-BLOCK CHAIN CLIPS. An ancestor with `overflow: hidden` clips what it CONTAINS: a fixed box
   * escapes every ancestor up to one that makes a containing block for it (a transform, a filter, `contain`), an
   * absolute one escapes a static ancestor between it and its containing block. (The console's whole shell is a
   * fixed layer under a zero-height `overflow: hidden` container — walked by parents, every word of it read «cut».)
   */
  const clippers = (el: Element, self: boolean): Array<Clipper> => {
    const list: Array<Clipper> = [];
    let followed = getComputedStyle(el).position;
    for (let a: Element | null = el; a !== null && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      // (A clip-path clips EVERYTHING its element paints — a fixed or an absolute descendant too: it is asked before
      // the containing-block chain is. Its own box is its own shape: an element is not «cut» by the outline it draws.)
      if (a !== el || self) {
        const shaped = clipPathBox(a, cs);
        if (shaped !== undefined) {
          // (SHUT: a shape that leaves nothing of its element — a reveal before it opens. What is under it is not on the
          // screen, and is no more «cut» than a thing that is not displayed.)
          list.push({el: a, sig: sigOf(a), box: shaped, scrollsX: false, scrollsY: false, ellipsis: false, room: [0, 0, 0, 0],
            ...(shaped[2] <= 0.5 || shaped[3] <= 0.5 ? {shut: true} : {})});
        }
      }
      if (a !== el) {
        // (Everything that makes a containing block for a fixed descendant: a transform, a perspective, a filter or a
        // backdrop filter, paint / layout containment, a query container, a `will-change` that promises one of them.)
        const more = cs as unknown as {backdropFilter?: string, webkitBackdropFilter?: string, containerType?: string, translate?: string, scale?: string, rotate?: string};
        const backdrop = more.backdropFilter ?? more.webkitBackdropFilter ?? 'none';
        const containsFixed = cs.transform !== 'none' || cs.perspective !== 'none' || cs.filter !== 'none' ||
          (backdrop !== 'none' && backdrop !== '') || (more.containerType !== undefined && more.containerType !== 'normal' && more.containerType !== '') ||
          [more.translate, more.scale, more.rotate].some((v) => v !== undefined && v !== 'none' && v !== '') ||
          /paint|layout|strict|content/.test(cs.contain) || /transform|perspective|filter|translate|scale|rotate/.test(cs.willChange);
        if (followed === 'fixed' && !containsFixed) {
          continue;
        }
        if (followed === 'absolute' && cs.position === 'static' && !containsFixed) {
          continue;
        }
        followed = cs.position;
      } else if (!self) {
        continue;
      }
      if (cs.display === 'inline') {
        continue;
      }
      const cx = cs.overflowX !== 'visible';
      const cy = cs.overflowY !== 'visible';
      if (!cx && !cy) {
        continue;
      }
      const r = a.getBoundingClientRect();
      // The client box is in the element's OWN pixels; the screen sees it through its ancestors' scale (a card face is
      // laid out at its natural width and scaled) — the ratio of the painted box to the laid-out one carries it over.
      const own = a as HTMLElement;
      const sx = own.offsetWidth > 0 ? r.width / own.offsetWidth : 1;
      const sy = own.offsetHeight > 0 ? r.height / own.offsetHeight : 1;
      list.push({
        el: a,
        sig: sigOf(a),
        box: [
          cx ? r.left + a.clientLeft * sx : -1e6, cy ? r.top + a.clientTop * sy : -1e6,
          cx ? a.clientWidth * sx : 2e6, cy ? a.clientHeight * sy : 2e6,
        ],
        scrollsX: (cs.overflowX === 'auto' || cs.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 1,
        scrollsY: (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && a.scrollHeight > a.clientHeight + 1,
        ellipsis: cs.textOverflow === 'ellipsis' || (cs.getPropertyValue('-webkit-line-clamp') !== 'none' && cs.getPropertyValue('-webkit-line-clamp') !== ''),
        // (Its laid-out box in its OWN pixels, where it clips on both axes — the judge reads «one pixel by one pixel»
        // as text hidden on purpose.)
        ...(cx && cy ? {own: [a.clientWidth, a.clientHeight] as [number, number]} : {}),
        // (Only a box the PLAYER scrolls: `hidden` can be moved by a script, never by a cursor walking a list.)
        room: [
          cs.overflowX === 'auto' || cs.overflowX === 'scroll' ? a.scrollLeft : 0,
          cs.overflowY === 'auto' || cs.overflowY === 'scroll' ? a.scrollTop : 0,
          cs.overflowX === 'auto' || cs.overflowX === 'scroll' ? a.scrollWidth - a.clientWidth - a.scrollLeft : 0,
          cs.overflowY === 'auto' || cs.overflowY === 'scroll' ? a.scrollHeight - a.clientHeight - a.scrollTop : 0,
        ],
      });
    }
    return list;
  };
  const labelOf = (el: Element): string => Array.from(el.attributes)
    // (a scoped-style marker — `v-…` behind the prefix — names a stylesheet, not the object)
    .filter((a) => a.name.startsWith('data-') && a.name.slice(5, 7) !== 'v-' && a.value.length <= 40)
    .slice(0, 2).map((a) => (a.value === '' ? a.name.slice(5) : `${a.name.slice(5)}=${a.value}`)).join(' ');
  // THE BOARD's QUICK WHEEL IS NOBODY ELSE's: a screen that rose over it leaves two of them on the glass at once — the reveal of a
  // card with the wheel's tiles left and right of it, a draft whose every step had the wheel under it (both on the census's own
  // frames, 2026-12-25). Named by the other one, the largest that is seen.
  const wheelWith = ((): string => {
    const wheel = document.querySelector('[data-motion-surface="quick"]');
    if (wheel === null || !visible(wheel)) {
      return '';
    }
    const others = Array.from(document.querySelectorAll('[data-motion-surface]'))
      .filter((el) => el !== wheel && !el.contains(wheel) && !wheel.contains(el) && visible(el))
      .map((el) => ({name: el.getAttribute('data-motion-surface') ?? '', box: el.getBoundingClientRect()}))
      .filter(({name, box}) => name !== '' && box.width * box.height >= 0.1 * window.innerWidth * window.innerHeight)
      .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
    return others[0]?.name ?? '';
  })();
  const out: LayoutRead = {
    ...(wheelWith === '' ? {} : {wheelWith}),
    viewport: [window.innerWidth, window.innerHeight],
    page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    // WHAT STANDS ON THE PAGE — the application's own root, by its form (`div.topmost-player-home` is a game,
    // `div.topmost-game-home` the old page of a game's links): a page that scrolls is named WITH it. Nameless,
    // «the page scrolls» was one class for a console screen taller than its frame — a defect of the project's first
    // goal — and for a desktop page the console does not own (the first whole-suite census, 2026-12-08).
    root: ((): string => {
      const app = document.querySelector('#app');
      for (const el of Array.from(app?.children ?? [])) {
        const named = formOf(el);
        if (named !== '') {
          return named;
        }
      }
      return app === null ? '' : formOf(app);
    })(),
    texts: [], skipped: 0,
  };
  /**
   * A WINDOW MADE FOR ONE CARD is a crop by design — the title band of a card lying in a pile: a clipping box as wide
   * as the card that holds this card and no other. What it shows IS the card there; the boxes around it are asked of
   * that band (the first whole-game census named seven such strips of the start's played piles as cut cards — while
   * the open top card, the one a band really cuts in the field, is in no window).
   */
  const widths = new Map<Element, number>();
  const widthOf = (el: Element): number => {
    let w = widths.get(el);
    if (w === undefined) {
      w = el.getBoundingClientRect().width;
      widths.set(el, w);
    }
    return w;
  };
  const windowFor = (c: Clipper, unit: Element): boolean =>
    c.el !== unit && c.el.contains(unit) && Math.abs(widthOf(c.el) - widthOf(unit)) <= 2 && c.el.querySelectorAll(unitsSelector).length === 1;
  /** A run of which its card's window holds less than this share is the LIP of the row under the window's edge. (A
   *  literal of this function: it is serialized into the page.) */
  const WINDOW_LIP_SHARE = 0.5;
  // THE COUCH'S TYPE FLOOR, px on the screen (`--con-t-floor` — «the absolute service-text floor»): only the television's
  // profile states one that a word may be held to; the others' small type is their own design.
  const rootStyle = getComputedStyle(document.documentElement);
  const floorRem = /^\s*([\d.]+)rem\s*$/.exec(rootStyle.getPropertyValue('--con-t-floor'));
  if (document.documentElement.classList.contains('con-profile-tv') && floorRem !== null) {
    out.floor = r1(Number(floorRem[1]) * (parseFloat(rootStyle.fontSize) || 16));
    // …AND THE PAGE's OWN SIZE, where it did not grow with the couch's (`body` is 23px, 1.15rem of a 1080 page and half of it on a real
    // 4K one): what no rule gave a size inherits it, and a census on a 1080 page cannot see it.
    const own = parseFloat(getComputedStyle(document.body).fontSize) || 0;
    if (own > 0 && own < out.floor) {
      out.unscaled = r1(own);
    }
  }
  /**
   * THE SIZE A RUN'S LETTERS ARE PAINTED AT, px on the screen. (A MINIATURE is not asked: a card's face at less than its
   * laid-out size — a card of a pile, a face on a shelf — and whatever a TRANSFORM has made smaller is a picture of a thing, read when it is
   * opened. The bot's board on its door is such a picture too, scaled by its own fit and not by a transform.)
   *
   * A `zoom` UNDER ONE IS NO MINIATURE: a pill, a band, a price takes its card's scale back out of itself (`calc(1 / var(--con-ui-scale))`) and is the
   * one thing to READ over that card. Taken for pictures, they were never asked: «A ПОЛУЧИТЬ» stood at 17 px of the 4K, «✓ ВЫБРАНА» over the first
   * choice of every game at 17, for as long as the audit has had this class (2027-01-02, found by an eye).
   */
  const emOf = (el: Element): number | undefined => {
    const own = el as HTMLElement;
    if (out.floor === undefined || !(own.offsetWidth > 0) || !/[\p{L}\p{N}]/u.test(el.textContent ?? '') || el.closest('.con-botscr__minboard') !== null) {
      return undefined;
    }
    const scale = el.getBoundingClientRect().width / own.offsetWidth;
    const zoom = (el as unknown as {currentCSSZoom?: number}).currentCSSZoom ?? 1;
    if (scale < 0.95 && (scale / zoom < 0.95 || el.closest('.pcard, .con-tender') !== null)) {
      return undefined;
    }
    return r1((parseFloat(getComputedStyle(el).fontSize) || 0) * scale);
  };
  /** The runs measured, each with its element — for the two questions asked once all of them are known. */
  // (`ink` — ONE LINE OF THE RUN'S INK, its widest: where a cover is asked. A run wrapped over two lines has a box
  // that is the union of both — the whole width of each — and whatever stands beside its words on either line is
  // inside that box without being over a letter of it.)
  const runs: Array<{el: Element, m: TextMeasure, ink: Box}> = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set<Element>();
  const range = document.createRange();
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const el = node.parentElement;
    const raw = (node.nodeValue ?? '').trim();
    if (el === null || raw === '' || seen.has(el)) {
      continue;
    }
    seen.add(el);
    if (!visible(el)) {
      continue;
    }
    // (A SIGN's letter gives up its ink — the silhouette is drawn in its place, `console_text_signs.less`: it is no word on the screen.)
    if (el.closest('.con-sign') !== null) {
      continue;
    }
    // (THE SEATS' BELT WHILE IT RUNS, `statusChipConveyor.ts`: at a turn's end the chip that left rides out past the strip's edge, by design —
    // on a slow machine both looks of a moving screen met it there.)
    if (el.closest('.con-status__players--conveyor') !== null) {
      continue;
    }
    // (The docked fan stands behind the bar BY DESIGN — its crown is the design: the words on its cards are no more
    // «cut» by its layer than the cards are. 430 of one autopilot census's findings were these.)
    if (el.closest(unitsNotAsked) !== null) {
      continue;
    }
    if (out.texts.length >= max) {
      out.skipped++;
      continue;
    }
    // The text's own box: the union of the line boxes of every text node of this element.
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    // (ONE LINE of it — the tallest of its line boxes: what the judge reads the leading from.)
    let line = 0;
    let ink: Box | undefined;
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType !== Node.TEXT_NODE || (child.nodeValue ?? '').trim() === '') {
        continue;
      }
      range.selectNodeContents(child);
      for (const r of Array.from(range.getClientRects())) {
        if (r.width <= 0 || r.height <= 0) {
          continue;
        }
        left = Math.min(left, r.left);
        top = Math.min(top, r.top);
        right = Math.max(right, r.right);
        bottom = Math.max(bottom, r.bottom);
        line = Math.max(line, r.height);
        if (ink === undefined || r.width > ink[2]) {
          ink = [r.left, r.top, r.width, r.height];
        }
      }
    }
    if (left === Infinity) {
      continue;
    }
    // What the clipping ancestors leave it.
    let clip: [number, number, number, number] | undefined;
    let clipBy: string | undefined;
    let scrollable = false;
    let ellipsis = false;
    let tight: [number, number] | undefined;
    // (THE PART OF ITS CARD A WINDOW DOES NOT SHOW: the words of a card lying under its title strip are no more «cut»
    // by the strip than the card is — the unit rule's own window. A run the window's edge runs THROUGH stays asked —
    // WHERE THE WINDOW HOLDS THE GREATER PART OF IT. The window is a crop along ONE line of its card, and the row under
    // that line shows its top edge: a card peeking out of a pile shows its title and the LIP of its requirements plate
    // — the printed design of every covered card («6» of a pile's head «lost 20 px» to its band, the screen census,
    // 2026-12-08). A run of which the window holds the LESSER part is that row's: the part of the card the window does
    // not show, as much as a run wholly under it. The half, not the leading's fifth: the lip stands at a fifth of its
    // digits by its geometry, and a law on the borderline of what it describes flaps between profiles. The law is the
    // card window's alone — a pager's edge and an ordinary box ask a run they run through whatever they leave of it.)
    const printedOn = el.closest(unitsSelector);
    let beyondWindow = false;
    const runArea = Math.max(1e-6, (right - left) * (bottom - top));
    for (const c of clippers(el, true)) {
      // (…AND ANOTHER PAGE OF A PAGER — `paged`: the hand's album, and the shared card album every other pick of cards
      // stands on (the campaign's carry-over — its band of the next page was «cut by 851 px» in the first whole-suite
      // census, 2026-12-08; the default is a LITERAL of this function — it is serialized into the page): a window that
      // shows one page of its row at a time,
      // walked by the cursor and never scrolled. What stands wholly on another page is not on the screen — the slots'
      // chips of the pages beside it were «cut» by the album on every screen of the hand, 2026-12-06. A run the page's
      // edge runs THROUGH stays asked, as under a window.)
      const whollyBeyond = right <= c.box[0] + 0.5 || left >= c.box[0] + c.box[2] - 0.5 || bottom <= c.box[1] + 0.5 || top >= c.box[1] + c.box[3] - 0.5;
      // (A WORD THAT STANDS WHOLE OR IS NOT DRAWN — `data-whole-or-none`, `.con-whole-or-none()`: it breaks onto a line the
      //  box does not show. One its box runs THROUGH is cut like any other.)
      if (whollyBeyond && ((printedOn !== null && windowFor(c, printedOn)) || (paged !== '' && c.el.matches(paged)) || c.el.hasAttribute('data-whole-or-none'))) {
        beyondWindow = true;
        break;
      }
      if (!whollyBeyond && printedOn !== null && windowFor(c, printedOn)) {
        const heldW = Math.min(right, c.box[0] + c.box[2]) - Math.max(left, c.box[0]);
        const heldH = Math.min(bottom, c.box[1] + c.box[3]) - Math.max(top, c.box[1]);
        if (heldW * heldH < WINDOW_LIP_SHARE * runArea) {
          beyondWindow = true;
          break;
        }
      }
      // (Under a shape that is SHUT the run is hidden on purpose — the judge's own class of it, counted and never cut.)
      if (c.shut === true) {
        tight = [0, 0];
      }
      // (WHAT NO SCROLL BRINGS BACK IS CUT: a run past the edge a list has no way left towards — over the top of a panel that stands at its
      //  top. The first line of an overflowing dossier was pulled there by a negative margin, and every read called it scrollable, 2026-12-26.)
      if (c.scrollsX || c.scrollsY) {
        const past = [c.box[0] - left, c.box[1] - top, right - (c.box[0] + c.box[2]), bottom - (c.box[1] + c.box[3])];
        scrollable = scrollable || !past.some((px, side) => px > 2 && c.room[side] <= 1);
      }
      if (c.own !== undefined && (tight === undefined || c.own[0] * c.own[1] < tight[0] * tight[1])) {
        tight = c.own;
      }
      const box = c.box;
      const cutsHere = left < box[0] - 0.5 || top < box[1] - 0.5 || right > box[0] + box[2] + 0.5 || bottom > box[1] + box[3] + 0.5;
      if (cutsHere && clipBy === undefined) {
        clipBy = c.sig;
        ellipsis = c.ellipsis;
      }
      clip = clip === undefined ? box : meet(clip, box);
    }
    if (beyondWindow) {
      continue;
    }
    // (THE CARD IT IS PRINTED ON IS NOT ON THE SCREEN — another page of an album, a pile parked off its band: nothing
    // of that card is left by the clip, and its words are asked nothing. A row hidden by a mask stays the cut's.)
    if (clip !== undefined) {
      const unit = printedOn;
      if (unit !== null) {
        const ur = unit.getBoundingClientRect();
        const left2 = meet([ur.left, ur.top, ur.width, ur.height], clip);
        if (left2[2] <= 0 || left2[3] <= 0) {
          continue;
        }
      }
    }
    // (A ROW ON ITS WAY OUT is read by nobody: the length of a `<Transition>`'s leave — the unsponsored awards folding away under the third
    //  sponsorship were «cut by the list», 2026-12-27.)
    if (el.closest('[class*="-leave-active"]') !== null) {
      continue;
    }
    const em = emOf(el);
    // (…and a key of the code's own: «#legacy», the focus of a row that is no card, stood on the start's bottom line.)
    const template = raw.match(/\$\{\d*\}|\{[^{}]*\|[^{}]*\}|^\s*#[a-z][\w-]*\s*$/);
    const m: TextMeasure = {
      sig: sigOf(el), label: labelOf(el), text: raw.replace(/\s+/g, ' ').slice(0, 48),
      box: [r1(left), r1(top), r1(right - left), r1(bottom - top)],
      line: r1(line),
      ...(clip === undefined ? {} : {clip: [r1(clip[0]), r1(clip[1]), r1(clip[2]), r1(clip[3])] as [number, number, number, number]}),
      ...(clipBy === undefined ? {} : {clipBy}),
      scrollable, ellipsis,
      ...(tight === undefined ? {} : {tight}),
      ...(printedOn !== null || em === undefined ? {} : {em}),
      // (Asked of the WHOLE run — the report's text keeps its first characters only.)
      ...(template === null ? {} : {template: template[0]}),
    };
    out.texts.push(m);
    runs.push({el, m, ink: ink ?? [left, top, right - left, bottom - top]});
  }

  // ── A MARK IS NEVER LEFT ALONE AT THE EDGE OF A LINE ─────────────────────
  // The facts of a line are parted by a dot, and the line wraps where it must: the dot stays at the end of the first line with
  // nothing after it («КЛЕТКА ПОЛЯ ·» over «Бонус размещения»), or the colon behind a chip opens the next («: 2 делегата»).
  // Asked of the glyphs themselves: where the mark stands and where the first letter behind it (before it) does.
  const measured = new Map(runs.map(({el, m}) => [el, m]));
  const pieces: Array<{node: Node, el: Element, text: string, first: number, last: number}> = [];
  const again = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = again.nextNode(); node !== null; node = again.nextNode()) {
    const el = node.parentElement;
    const text = node.nodeValue ?? '';
    // (A card's print is its own sheet, drawn at whatever size it stands at — the formula's «:» is a sign of it, not of a line.)
    if (el !== null && measured.has(el) && text.trim() !== '' && el.closest(unitsSelector) === null) {
      pieces.push({node, el, text, first: text.search(/\S/), last: text.trimEnd().length - 1});
    }
  }
  const glyphAt = (p: {node: Node}, at: number): DOMRect | undefined => {
    range.setStart(p.node, at);
    range.setEnd(p.node, at + 1);
    return Array.from(range.getClientRects()).find((r) => r.width > 0 && r.height > 0);
  };
  /** Do two pieces stand in ONE flow that wraps — words of one line, not two lines by design? */
  const oneFlow = (a: Element, b: Element): boolean => {
    let host: Element | null = a;
    while (host !== null && !host.contains(b)) {
      host = host.parentElement;
    }
    if (host === null) {
      return false;
    }
    const cs = getComputedStyle(host);
    if (cs.display.includes('grid') || (cs.display.includes('flex') && (cs.flexDirection.startsWith('column') || cs.flexWrap === 'nowrap'))) {
      return false;
    }
    // (In a flow of words a child that opens a line of its own does it by its display — a flex line takes any child as a word.)
    const inWords = (end: Element): boolean => {
      for (let c: Element | null = end, depth = 0; c !== null && c !== host; c = c.parentElement, depth++) {
        const own = getComputedStyle(c).display;
        if (depth > 3 || (c.parentElement === host && !cs.display.includes('flex') && !own.startsWith('inline') && own !== 'contents')) {
          return false;
        }
      }
      return true;
    };
    return inWords(a) && inWords(b);
  };
  const below = (a: DOMRect | undefined, b: DOMRect | undefined): boolean => a !== undefined && b !== undefined && b.top >= a.bottom - 1;
  const beside = (a: DOMRect | undefined, b: DOMRect | undefined): boolean => a !== undefined && b !== undefined && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5 * Math.min(a.height, b.height);
  pieces.forEach((p, i) => {
    const m = measured.get(p.el);
    if (m === undefined || m.hang !== undefined) {
      return;
    }
    const before = pieces[i - 1];
    const after = pieces[i + 1];
    const opening = /^[:;,.!?)»]/.exec(p.text.slice(p.first));
    if (opening !== null && before !== undefined && oneFlow(before.el, p.el) && below(glyphAt(before, before.last), glyphAt(p, p.first))) {
      m.hang = {edge: 'start', mark: opening[0]};
      return;
    }
    for (const found of p.text.matchAll(/[·•|›]/g)) {
      const at = found.index;
      const mark = glyphAt(p, at);
      const led = at > p.first || (before !== undefined && oneFlow(before.el, p.el) && beside(glyphAt(before, before.last), mark));
      const rest = p.text.slice(at + 1).search(/\S/);
      const next = rest >= 0 ? glyphAt(p, at + 1 + rest) : after !== undefined && oneFlow(p.el, after.el) ? glyphAt(after, after.first) : undefined;
      if (led && below(mark, next)) {
        m.hang = {edge: 'end', mark: found[0]};
        return;
      }
    }
  });

  // ── WHAT A BOX PAINTS ────────────────────────────────────────────────────
  const alphaOf = (color: string): number => {
    const m = /rgba?\(([^)]+)\)/.exec(color);
    if (m === null) {
      return color === 'transparent' || color === '' ? 0 : 1;
    }
    const parts = m[1].split(/[,/\s]+/).filter((v) => v !== '');
    return parts.length >= 4 ? Number(parts[3].endsWith('%') ? Number(parts[3].slice(0, -1)) / 100 : parts[3]) : 1;
  };
  const through = (el: Element | null): number => (el === null || el === document.documentElement ? 1 : Number(getComputedStyle(el).opacity) * through(el.parentElement));
  /**
   * A box draws a FRAME of its own: a border one can see, or a GROUND — a colour or a gradient. A box that only carries
   * a PICTURE is an object, never a tile: what stands around it is its legend (the planet's disc is the board's box, and
   * the marks of its scales stand round it by design — they were «outside their tile» on every board a pass could see).
   */
  // (…or a KANT: the hairline the console draws INSIDE its plates — `box-shadow: inset 0 0 0 .07rem` — over a ground too thin to count. A payout's
  //  name ran two hundred pixels out of such a plate, under the cards beside it, and the read saw no tile there, 2026-12-26.)
  const kant = (cs: CSSStyleDeclaration): boolean => (cs.boxShadow.match(/rgba?\([^)]*\)[^,]*/g) ?? []).some((shadow) => {
    const [x, y, blur, spread] = (shadow.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    return shadow.includes('inset') && x === 0 && y === 0 && blur === 0 && spread >= 0.8 && alphaOf(shadow.match(/rgba?\([^)]*\)/)![0]) >= 0.15;
  });
  // (A radial gradient that fades to NOTHING is a light, not a ground: it has no edge to run past a column's — the halo of a milestone's ceremony,
  //  1523 px round a medal, was «a plate 178 px past the edge of the surface», 2026-12-27.)
  const light = (cs: CSSStyleDeclaration): boolean => /^radial-gradient\(/.test(cs.backgroundImage) && !/\),\s*[a-z-]*(?:gradient|url)\(/.test(cs.backgroundImage) &&
    (cs.backgroundImage.match(/rgba?\([^)]*\)|transparent/g) ?? []).some((stop) => alphaOf(stop) === 0);
  const framed = (cs: CSSStyleDeclaration): boolean =>
    (parseFloat(cs.borderTopWidth) >= 1 && alphaOf(cs.borderTopColor) >= 0.15 && cs.borderTopStyle !== 'none') || alphaOf(cs.backgroundColor) >= 0.05 ||
    (/gradient\(/.test(cs.backgroundImage) && !light(cs)) || kant(cs);
  /** A box HIDES what is under it: a picture, words of its own, or a ground one cannot read through. */
  const hides = (el: Element): boolean => {
    if (/^(img|svg|canvas|video|picture)$/i.test(el.tagName) || el.closest('svg') !== null) {
      return true;
    }
    if (Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.nodeValue ?? '').trim() !== '')) {
      return true;
    }
    const cs = getComputedStyle(el);
    if (alphaOf(cs.backgroundColor) >= 0.6 || /url\(/.test(cs.backgroundImage)) {
      return true;
    }
    // (A GRADIENT GROUND HIDES TOO, when every stop of it does: a medallion drawn by a radial gradient stood over the
    // counter beside it in the field, 2026-12-05, and was «no ground» for a look that asked a colour or a picture. A
    // sheen or a vignette — a stop one sees through — hides nothing.)
    const stops = /gradient\(/.test(cs.backgroundImage) ? cs.backgroundImage.match(/rgba?\([^)]*\)/g) ?? [] : [];
    return stops.length > 0 && stops.every((stop) => alphaOf(stop) >= 0.6);
  };
  /** The LAYER a box stands in: its nearest fixed box (a modal, a viewer, a workspace band), or the document. */
  const layerOf = (el: Element): Element => {
    for (let a: Element | null = el; a !== null && a !== document.body; a = a.parentElement) {
      if (getComputedStyle(a).position === 'fixed') {
        return a;
      }
    }
    return document.body;
  };
  /**
   * A VEIL between two runs at a point: from `from` on in the point's stack (top first) and before the lower run, a box of
   * the upper run's side — never the lower run's own — that draws a ground (a colour, a gradient, a picture) or blurs
   * what is behind it, over most of the screen. A modal layer veils the screen it opened from; a toast's pill, a plate,
   * a panel the size of a part of the screen veil nothing — a word under them is a word under a word.
   */
  // (Most of the screen: a modal's scrim, never a panel — inside the read, which is serialized whole.)
  const VEIL_SHARE = 0.6;
  const veilBetween = (stack: ReadonlyArray<Element>, from: number, upper: Element, lower: Element): boolean => {
    for (let k = from; k < stack.length; k++) {
      const hit = stack[k];
      if (hit === lower || lower.contains(hit) || hit.contains(lower)) {
        return false;
      }
      if (hit === upper || upper.contains(hit) || !visible(hit)) {
        continue;
      }
      const cs = getComputedStyle(hit);
      const ground = alphaOf(cs.backgroundColor) >= 0.05 || /(gradient|url)\(/.test(cs.backgroundImage) || (cs.backdropFilter !== '' && cs.backdropFilter !== 'none');
      const r = hit.getBoundingClientRect();
      if (ground && r.width * r.height >= VEIL_SHARE * viewArea) {
        return true;
      }
    }
    return false;
  };
  /**
   * A MODAL DIALOG VEILS THE PAGE BY ITS `::backdrop` — a pseudo-element, which no point's stack lists (the card viewer is
   * a `<dialog>` opened modal: its words over the screen it veils were named on the replay, 2026-12-09). A layer that is
   * a modal dialog with a backdrop that draws a ground (or blurs) is a veil by itself.
   */
  const modalVeil = (layer: Element): boolean => {
    if (layer.tagName !== 'DIALOG' || !layer.matches(':modal')) {
      return false;
    }
    const bs = getComputedStyle(layer, '::backdrop');
    return alphaOf(bs.backgroundColor) >= 0.05 || /(gradient|url)\(/.test(bs.backgroundImage) || (bs.backdropFilter !== '' && bs.backdropFilter !== 'none');
  };
  /**
   * …OR A VEIL OF ITS OWN UNDER IT: the card viewer's backdrop paints nothing on purpose — its dim is a normal-layer
   * veil under the top layer (`.con-zoom-veil`), and while a modal dialog is open the page under it is INERT, so no
   * point's stack lists that veil or the word under it. A run inside a modal dialog over a run outside it is two layers
   * when the dialog's backdrop is a veil, or when a FIXED box with a ground over most of the screen stands above the
   * lower run's layer (its z above that layer's), outside the dialog and not around the lower run. Looked for only when
   * such a pair is met (the page's fixed boxes, once a read).
   */
  let pageVeils: Array<{el: Element, z: number}> | undefined;
  const modals = Array.from(document.getElementsByTagName('dialog')).filter((d) => d.open && d.matches(':modal'));
  const zOf = (el: Element): number => (el === document.body ? 0 : (parseInt(getComputedStyle(el).zIndex, 10) || 0));
  const veiledUnderModal = (upper: Element, lower: Element): boolean => {
    const dialog = upper.closest('dialog');
    if (dialog === null || !dialog.matches(':modal') || dialog.contains(lower)) {
      return false;
    }
    if (modalVeil(dialog)) {
      return true;
    }
    pageVeils ??= Array.from(document.body.querySelectorAll('*')).filter((el) => {
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || el.closest('dialog') !== null) {
        return false;
      }
      const r = el.getBoundingClientRect();
      const ground = alphaOf(cs.backgroundColor) >= 0.05 || /(gradient|url)\(/.test(cs.backgroundImage) || (cs.backdropFilter !== '' && cs.backdropFilter !== 'none');
      return ground && r.width * r.height >= VEIL_SHARE * viewArea && Number(cs.opacity) > 0.05;
    }).map((el) => ({el, z: zOf(el)}));
    const below = zOf(layerOf(lower));
    return pageVeils.some((v) => !v.el.contains(lower) && v.z > below);
  };
  /**
   * A PANEL'S OWN VEIL: a box placed over the whole of the panel it stands in, with a ground, that holds the upper run — the journal's «X
   * Осмотреть» dims its own list and stands a plate over it. The list under it is another layer, as the screen under a modal is; a plate laid
   * over the rows with no veil of its own is a word over a word.
   */
  const veilOfPanel = (upper: Element, lower: Element): boolean => {
    for (let a: Element | null = upper; a !== null && !a.contains(lower); a = a.parentElement) {
      const cs = getComputedStyle(a);
      const panel = cs.position === 'absolute' ? (a as HTMLElement).offsetParent : null;
      if (panel !== null && panel.contains(lower) && (alphaOf(cs.backgroundColor) >= 0.3 || (cs.backdropFilter !== '' && cs.backdropFilter !== 'none'))) {
        const own = a.getBoundingClientRect();
        const box = panel.getBoundingClientRect();
        if (own.width * own.height >= 0.95 * box.width * box.height) {
          return true;
        }
      }
    }
    return false;
  };
  /**
   * THE EDGE OF A LIST THAT STILL SCROLLS. A thing that STICKS to an edge of the run's own scroller — the pill that names
   * the scroll, a head that stays — stands over whatever row is passing under it. While that scroller can still carry
   * the run out from under it, the run is a row at the list's edge, passing.
   */
  const passingUnder = (over: Element, el: Element): boolean => {
    let stuck: Element | null = over;
    while (stuck !== null && getComputedStyle(stuck).position !== 'sticky') {
      stuck = stuck.parentElement;
    }
    for (let scroller = stuck?.parentElement ?? null; stuck !== null && scroller !== null; scroller = scroller.parentElement) {
      const cs = getComputedStyle(scroller);
      const onY = /auto|scroll/.test(cs.overflowY) && scroller.scrollHeight > scroller.clientHeight + 1;
      const onX = /auto|scroll/.test(cs.overflowX) && scroller.scrollWidth > scroller.clientWidth + 1;
      if (!onY && !onX) {
        continue;
      }
      // (The sticky thing's own scroller is the nearest one that scrolls; the run must be a row of the same list.)
      if (!scroller.contains(el)) {
        return false;
      }
      const sr = scroller.getBoundingClientRect();
      const kr = stuck.getBoundingClientRect();
      const room = onY ?
        ((kr.top + kr.bottom) / 2 > (sr.top + sr.bottom) / 2 ? scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop : scroller.scrollTop) :
        ((kr.left + kr.right) / 2 > (sr.left + sr.right) / 2 ? scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft : scroller.scrollLeft);
      return room > 1;
    }
    return false;
  };
  const viewArea = Math.max(1, window.innerWidth * window.innerHeight);

  // ── A WORD'S INK STANDS OUT OF ITS GROUND ────────────────────────────────
  // Read off the styles: the ink's own colour through every opacity it stands in, over what its ancestors paint under it. A ground nobody can
  // average (a picture with nothing opaque over it) is not asked, nor is an ink DARKER than its ground: a plate drawn by a sibling or a
  // pseudo-element is not seen from here, and dark letters on a bright one would read as dark letters on the dark screen.
  type Rgba = [number, number, number, number];
  const rgbaOf = (color: string): Rgba => {
    const parts = (/\(([^)]+)\)/.exec(color)?.[1] ?? '').replace(/^srgb\s+/, '').split(/[,/\s]+/).filter((v) => v !== '').map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : Number(v)));
    if (parts.length < 3 || parts.some((v) => Number.isNaN(v))) {
      return [0, 0, 0, 0];
    }
    const unit = color.startsWith('color(') ? 255 : 1;
    return [parts[0] * unit, parts[1] * unit, parts[2] * unit, parts[3] ?? 1];
  };
  const laid = (over: Rgba, share: number, under: Rgba): Rgba => {
    const a = Math.min(1, over[3] * share);
    return [over[0] * a + under[0] * (1 - a), over[1] * a + under[1] * (1 - a), over[2] * a + under[2] * (1 - a), 1];
  };
  const lightOf = (c: Rgba): number => [0.2126, 0.7152, 0.0722].reduce((sum, share, i) => {
    const v = c[i] / 255;
    return sum + share * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
  /** A gradient by its DARKEST stop that paints at all: where a word stands on it nobody asks, and the ratio said is the best it can have. */
  const darkestOf = (image: string): Rgba | undefined =>
    (image.match(/(?:rgba?|color)\([^)]*\)/g) ?? []).map(rgbaOf).filter((c) => c[3] > 0).sort((a, b) => lightOf(a) * a[3] - lightOf(b) * b[3])[0];
  // (A STRIP is no ground: a layer laid once over less than half of its box — the hatched lead of a «loss» tag, 6 px of its 100 — has no word on it.)
  const grounds = (cs: CSSStyleDeclaration, box: DOMRect): string => {
    const layers: Array<string> = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i <= cs.backgroundImage.length; i++) {
      const c = cs.backgroundImage[i];
      depth += c === '(' ? 1 : c === ')' ? -1 : 0;
      if (c === undefined || (c === ',' && depth === 0)) {
        layers.push(cs.backgroundImage.slice(from, i));
        from = i + 1;
      }
    }
    const [sizes, repeats] = [cs.backgroundSize.split(','), cs.backgroundRepeat.split(',')];
    const part = (size: string | undefined, whole: number): number => (size === undefined || !/^[\d.]+(?:px|%)$/.test(size) ? 1 : size.endsWith('%') ? parseFloat(size) / 100 : parseFloat(size) / Math.max(1, whole));
    return layers.filter((_, i) => {
      const [w, h] = (sizes[i % sizes.length] ?? '').trim().split(' ');
      return (repeats[i % repeats.length] ?? '').trim() !== 'no-repeat' || (part(w, box.width) >= 0.5 && part(h, box.height) >= 0.5);
    }).join(',');
  };
  for (const {el, m} of runs) {
    // (A button's own sign is no word: a verb that is off keeps its sign and its name, and the name is asked.)
    if (m.em === undefined || !/[\p{L}\p{N}]/u.test(m.text) || el.closest('.gp-glyph') !== null) {
      continue;
    }
    const chain: Array<Element> = [];
    for (let a: Element | null = el; a !== null; a = a.parentElement) {
      chain.unshift(a);
    }
    let ground: Rgba = [8, 12, 20, 1];
    let share = 1;
    let pictured = false;
    let clipped = false;
    for (const a of chain) {
      const cs = getComputedStyle(a);
      share *= Number(cs.opacity);
      const own = rgbaOf(cs.backgroundColor);
      const shade = /gradient\(/.test(cs.backgroundImage) ? darkestOf(grounds(cs, a.getBoundingClientRect())) : undefined;
      clipped = clipped || (a === el && cs.backgroundClip.includes('text'));
      pictured = (pictured || /url\(/.test(cs.backgroundImage)) && own[3] * share < 0.9 && (shade?.[3] ?? 0) * share < 0.9;
      ground = laid(own, share, ground);
      ground = shade === undefined ? ground : laid(shade, share, ground);
      // (A disc or a plate a box draws INSIDE itself by its `::before`: the place's number of the finale stands on one, over the seat's bright
      //  colour. Counted where it darkens — the best the word can have there.)
      const inner = getComputedStyle(a, '::before');
      if (inner.content !== 'none' && inner.content !== 'normal' && inner.position === 'absolute' && inner.display !== 'none') {
        const plate = laid(/gradient\(/.test(inner.backgroundImage) ? darkestOf(inner.backgroundImage) ?? [0, 0, 0, 0] : rgbaOf(inner.backgroundColor), share * Number(inner.opacity), ground);
        ground = lightOf(plate) < lightOf(ground) ? plate : ground;
      }
    }
    const letters = getComputedStyle(el);
    const ink = laid(rgbaOf(letters.webkitTextFillColor === '' ? letters.color : letters.webkitTextFillColor), share, ground);
    const [up, down] = [lightOf(ink), lightOf(ground)];
    if (!pictured && !clipped && up >= down) {
      const contrast = Math.round((up + 0.05) / (down + 0.05) * 10) / 10;
      if (contrast < 4.5) {
        m.contrast = contrast;
      }
    }
  }

  // ── NOTHING STANDS OUTSIDE ITS TILE ──────────────────────────────────────
  for (const {el, m} of runs) {
    // (From the run's OWN element: a chip that draws its ground is its word's tile — a connector that sits on the edge
    // of two tiles by design is inside itself.)
    for (let a: Element | null = el, depth = 0; a !== null && a !== document.body && depth < 8; a = a.parentElement, depth++) {
      const cs = getComputedStyle(a);
      if (cs.display === 'inline' || cs.display === 'contents' || !framed(cs)) {
        continue;
      }
      const r = a.getBoundingClientRect();
      // (A tile is a PART of the screen that holds the run: the screen's own frames — a workspace, the stage — are
      // not asked.)
      if (r.width * r.height > 0.6 * viewArea) {
        break;
      }
      const clipsIt = cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || clipPathBox(a, cs) !== undefined;
      // (WHAT IS SEEN of the run — what a clipper BETWEEN it and the tile leaves: a caption clamped to its lines keeps
      // the rest of its text in the tree, and that rest is not drawn «outside» the tile under it.)
      const vis: Box = m.clip === undefined ? m.box : meet(m.box, m.clip);
      const out2 = vis[2] > 0 && vis[3] > 0 &&
        (vis[0] < r.left - 0.5 || vis[1] < r.top - 0.5 || vis[0] + vis[2] > r.right + 0.5 || vis[1] + vis[3] > r.bottom + 0.5);
      if (out2 && !clipsIt) {
        m.frame = {sig: sigOf(a), box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)]};
      }
      break;
    }
  }

  // ── NOTHING IS PAINTED OVER A TEXT ───────────────────────────────────────
  const hitAll = document.createElement('style');
  hitAll.setAttribute('data-layout-audit', '');
  // (Elements only: a pseudo layer keeps what its sheet says — a tooltip's hidden bubble is `pointer-events: none`, and
  // forced to take the hit it would answer for its HOST wherever the bubble lies.)
  hitAll.textContent = '* { pointer-events: auto !important; }';
  document.head.appendChild(hitAll);
  /** What hides a run at a point: the first thing painted there that is neither the run nor its kin (absent — the run is). */
  const hiderAt = (el: Element, x: number, y: number): Element | undefined => {
    for (const top of document.elementsFromPoint(x, y)) {
      if (top === el || el.contains(top) || top.contains(el)) {
        return undefined;
      }
      if (!visible(top) || through(top) < 0.5 || !hides(top)) {
        continue;
      }
      // (Hit through a layer that lies OUTSIDE its box — a bubble, a glow: the element's own picture is not here.)
      const tr = top.getBoundingClientRect();
      if (x < tr.left || x > tr.right || y < tr.top || y > tr.bottom) {
        continue;
      }
      return top;
    }
    return undefined;
  };
  /** The nearest ancestor of a cover that holds the run too, and the share of the screen it takes. */
  const commonOf = (cover: Element, el: Element): {box: DOMRect, shared: number} => {
    let common: Element | null = cover.parentElement;
    while (common !== null && !common.contains(el)) {
      common = common.parentElement;
    }
    const box = (common ?? document.documentElement).getBoundingClientRect();
    return {box, shared: Math.round(Math.min(1, box.width * box.height / viewArea) * 100) / 100};
  };
  try {
    for (const {el, m, ink} of runs) {
      if (m.tight !== undefined && m.tight[0] <= 1 && m.tight[1] <= 1) {
        continue;
      }
      // (What a clip leaves of the run is what can be covered — asked along ONE LINE of its ink, never along the box
      // of a run that wraps: the journal's «…[a card's chip] чтобы выложить / озеленение» read its own chip as a cover
      // of the words after it, the box of the two lines taking the chip in — the screen census, 2026-12-08.)
      const seen: Box = m.clip === undefined ? ink : meet(ink, m.clip);
      if (seen[2] <= 0 || seen[3] <= 0) {
        continue;
      }
      // (UNDER A MODAL'S VEIL. The page a modal dialog stands over is inert, and no point's stack lists it or the veil: «Выбрать» of a command
      //  bar gone dim under the card viewer was read as said again beside the viewer's own «Выбрать». The page is asked in the looks where
      //  no dialog stands over it.)
      if (modals.some((dialog) => veiledUnderModal(dialog, el))) {
        m.under = [1];
        continue;
      }
      // (A RUN TOO NARROW TO BE ASKED ALONG — the «1» of a scale on a board that stands far. What lies over it is no question of its words, but
      //  whether it is on the screen AT ALL is, and its middle is asked: left out, it was the one digit of a covered board read as painted.)
      if (Math.min(m.box[2], m.box[3], seen[2], seen[3]) < 6) {
        const x = seen[0] + seen[2] / 2;
        const y = seen[1] + seen[3] / 2;
        const top = x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight ? undefined : hiderAt(el, x, y);
        if (top !== undefined) {
          m.under = [commonOf(top, el).shared];
        }
        continue;
      }
      const covers = new Map<Element, number>();
      let asked = 0;
      /** At each asked point where something hides the run: the share of the screen their common ancestor takes. */
      const under: Array<number> = [];
      for (const share of [0.25, 0.5, 0.75]) {
        const x = seen[0] + seen[2] * share;
        const y = seen[1] + seen[3] / 2;
        if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) {
          continue;
        }
        asked++;
        const top = hiderAt(el, x, y);
        if (top !== undefined) {
          covers.set(top, (covers.get(top) ?? 0) + 1);
          under.push(commonOf(top, el).shared);
        }
      }
      // …AND AT ITS TWO ENDS: a neighbour's plate over the last letters lies between the points above, and its own word may
      // begin past them — «Тендеров пока н» under the next column's corporation chip (the census, 4K: named by no class).
      const inset = Math.min(seen[3] * 0.3, seen[2] * 0.1);
      for (const x of [seen[0] + seen[2] - inset, seen[0] + inset]) {
        const y = seen[1] + seen[3] / 2;
        if (m.end !== undefined || x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) {
          continue;
        }
        const top = hiderAt(el, x, y);
        const unit = top?.closest(unitsSelector) ?? null;
        // (Inside ONE LAYER only: a modal's word over the end of a line it veils is two layers, read one at a time — the planted
        // modal of `console-motion-continuity`. A plate of another layer left over the words is «beneath», asked above.)
        if (top === undefined || (unit !== null && unit !== el.closest(unitsSelector)) || passingUnder(top, el) || layerOf(top) !== layerOf(el)) {
          continue;
        }
        const {box, shared} = commonOf(top, el);
        const tr = top.getBoundingClientRect();
        m.end = {sig: sigOf(top), shared, whole: Math.round(Math.min(1, tr.width * tr.height / Math.max(1, box.width * box.height)) * 100) / 100};
      }
      // (WHAT STANDS OVER THE RUN at every point asked — whatever it is, point by point: the judge reads a run that is
      // under ANOTHER LAYER of the screen at all of them as not on the screen.)
      if (asked > 0 && under.length === asked) {
        m.under = under;
      }
      let cover: Element | undefined;
      let at = 0;
      for (const [c, n] of Array.from(covers.entries())) {
        if (n > at) {
          cover = c;
          at = n;
        }
      }
      if (cover === undefined || asked === 0) {
        continue;
      }
      // (A CARD OVER A CARD is a stack or a fan — the design of every pile on the table: the words of the lower card
      // are not «covered» by the upper one. A cover is a thing of the run's own unit, or of no unit at all.)
      const coverUnit = cover.closest(unitsSelector);
      if (coverUnit !== null && coverUnit !== el.closest(unitsSelector)) {
        continue;
      }
      let common: Element | null = cover.parentElement;
      while (common !== null && !common.contains(el)) {
        common = common.parentElement;
      }
      const {box: cr, shared} = commonOf(cover, el);
      const vr = cover.getBoundingClientRect();
      m.cover = {
        sig: sigOf(cover), at, of: asked, shared,
        whole: Math.round(Math.min(1, vr.width * vr.height / Math.max(1, cr.width * cr.height)) * 100) / 100,
      };
      // A PLATE OF ANOTHER SURFACE, OR ANOTHER LAYER? The cover's chain up to the common ancestor: with a box in it as large
      // as a part of the screen the cover is a piece of a layer (a panel of a workspace, a row of a modal — the run is simply
      // not on the screen), whether that box paints a ground or leaves the gaps between its panels clear: «Информация» does,
      // and every digit of the board's scales behind it was «beneath a plate» (the first pass of the class, 2026-12-12).
      // With none of those the thing hangs there by itself, and the largest box of the chain is what it is called by.
      let plate: Element | undefined;
      for (let a: Element | null = cover; a !== null && a !== common; a = a.parentElement) {
        const r = a.getBoundingClientRect();
        if (r.width * r.height / viewArea < plateShare) {
          plate = a;
        } else {
          plate = undefined;
          break;
        }
      }
      // (A NOTICE hangs over whatever stands below by its nature — it comes by itself and goes by itself, and its own corner
      //  yields to a head line. The plate this class asks about was LEFT there by a stage.
      //  …But over the plate that ASKS it hangs under it (`notificationPlateFoot`): the word «Открыть» is what the player has to press.)
      if (plate !== undefined && (plate.closest('.notifications-layer, .con-notice') === null || el.closest('.con-mandatory') !== null)) {
        m.cover.plate = sigOf(plate);
      }
      // (THE EDGE OF A LIST THAT STILL SCROLLS — `passingUnder`: the measure says so, the judge decides.)
      if (passingUnder(cover, el)) {
        m.cover.passing = true;
      }
    }

    // ── A WORD IS NEVER LAID OVER A WORD ───────────────────────────────────
    // THE INK OF TWO RUNS MEETS. A run under another's words is the cover's when the other lies over most of it — the
    // cover is asked at three points along the run. Two neighbours that only meet at their ENDS stand over each other
    // between those points. So one line of every run's ink — what a clip leaves of it — is asked against the runs
    // beside it. Not of this law: a run and its own kin; words on two CARDS (a pile, a fan — the design of every
    // stack); a pair that is not drawn together where it meets (the first thing painted there is neither of them).
    const seenOf = runs.map(({m, ink}): Box => (m.clip === undefined ? ink : meet(ink, m.clip)));
    const ranked = runs.map((_, i) => i)
      .filter((i) => seenOf[i][2] >= 6 && seenOf[i][3] >= 6 && !(runs[i].m.tight !== undefined && runs[i].m.tight[0] <= 1 && runs[i].m.tight[1] <= 1))
      .sort((a, b) => seenOf[a][1] - seenOf[b][1]);
    for (let p = 0; p < ranked.length; p++) {
      const i = ranked[p];
      const a = seenOf[i];
      for (let q = p + 1; q < ranked.length; q++) {
        const j = ranked[q];
        const b = seenOf[j];
        // (Sorted by their tops: nothing further on starts inside this one.)
        if (b[1] >= a[1] + a[3]) {
          break;
        }
        const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
        const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
        if (w <= 0 || h <= 0) {
          continue;
        }
        const ea = runs[i].el;
        const eb = runs[j].el;
        if (ea.contains(eb) || eb.contains(ea)) {
          continue;
        }
        const ua = ea.closest(unitsSelector);
        const ub = eb.closest(unitsSelector);
        if (ua !== null && ub !== null && ua !== ub) {
          continue;
        }
        const x = Math.max(a[0], b[0]) + w / 2;
        const y = Math.max(a[1], b[1]) + h / 2;
        if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) {
          continue;
        }
        let first: Element | undefined;
        const stack = document.elementsFromPoint(x, y);
        let at = 0;
        for (; at < stack.length; at++) {
          const hit = stack[at];
          if (!visible(hit) || through(hit) < 0.5) {
            continue;
          }
          const ofThem = hit === ea || hit === eb || ea.contains(hit) || eb.contains(hit);
          if (ofThem || hides(hit)) {
            first = ofThem ? hit : undefined;
            break;
          }
        }
        if (first === undefined) {
          continue;
        }
        // A WORD ON A MODAL LAYER IS NOT LAID OVER THE SCREEN IT VEILS. The card viewer's glass panels and its lore stand
        // over the veiled Parliament; their words meet the words under the veil (the first whole-suite census,
        // 2026-12-09: every class of the gallery's playground was this). Two runs of two FIXED layers with the upper one's
        // VEIL between them — a ground over most of the screen, or a modal dialog's own backdrop (a pseudo-element no
        // point's stack lists) — are two layers, read one at a time. A toast's pill over a live line (the same census:
        // «Нельзя разыграть…» over the hand's status rail), a plate in the same layer over a word (the bonus window over
        // the shelf it was meant to clear), a layer with no ground — each is a word laid over a word.
        // …AND A ROW PASSING UNDER THE PILL THAT STICKS TO ITS LIST'S EDGE (the inspector's «R3 Прокрутка» over the row
        // that scrolls under it) is the cover's «passing», not a collision, while the list can still carry it out.
        const upper = ea === first || ea.contains(first) ? ea : eb;
        const lower = upper === ea ? eb : ea;
        const upperLayer = layerOf(upper);
        if ((upperLayer !== layerOf(lower) && (veilBetween(stack, at + 1, upper, lower) || modalVeil(upperLayer) || veiledUnderModal(upper, lower))) ||
          veilOfPanel(upper, lower) || passingUnder(upper, lower)) {
          continue;
        }
        // …AND A NOTICE OVER THE LINE IT HANGS BEFORE: the corner's card stands a few seconds over whatever line runs under
        // that corner — its glass covers the line, its own keys answer it. Two words of ONE card still collide. (The queue's tail under
        // the card, «Дальше +1», is a part of the same notice: it stands and goes with the card.)
        if ((upper.closest('.con-notif') !== null && upper.closest('.con-notif') !== lower.closest('.con-notif')) ||
          (upper.closest('.con-notifq') !== null && lower.closest('.notifications-layer') === null)) {
          continue;
        }
        // (Once a pair, on the run that comes first in the document; the widest meeting of a run is the one kept.)
        const lo = Math.min(i, j);
        const hi = Math.max(i, j);
        const kept = runs[lo].m.over;
        if (kept === undefined || w * h > kept.w * kept.h) {
          runs[lo].m.over = {at: hi, sig: runs[hi].m.sig, text: runs[hi].m.text, w: r1(w), h: r1(h), line: r1(Math.min(a[3], b[3]))};
        }
      }
    }
  } finally {
    hitAll.remove();
  }

  // ── A CARD IS WHOLE ──────────────────────────────────────────────────────
  const units: Array<UnitMeasure> = [];
  for (const el of Array.from(document.querySelectorAll(unitsSelector)).slice(0, 400)) {
    if (!visible(el) || el.closest(unitsNotAsked) !== null || (el.parentElement?.closest(unitsSelector) ?? null) !== null) {
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 24) {
      continue;
    }
    const lost: Box = [0, 0, 0, 0];
    let by: string | undefined;
    let most = 0;
    // WHAT IS SHOWN OF IT BY DESIGN — `[left, top, right, bottom]`, the whole card until a window says otherwise.
    let shown: Box = [r.left, r.top, r.right, r.bottom];
    // THE ROOM A LIST INSIDE STILL HAS, per side — carried OUTWARD: a frame round a scrolling list (the console's own
    // scroll area: a clipping shell round the viewport that scrolls) takes from a card exactly what the list does, and
    // the list can still be walked to it. Asked of the frame alone, every card of a gallery below its first row was
    // «cut, and nothing scrolls it back» — 140 findings of the first whole-suite census, on three stands (2026-12-08).
    const reach: Box = [0, 0, 0, 0];
    for (const c of clippers(el, false)) {
      if (c.shut === true) {
        shown = [0, 0, 0, 0]; // under a shape that is shut: not on the screen
        break;
      }
      // (A WINDOW MADE FOR ONE CARD — `windowFor`: what it shows IS the card there.)
      if (windowFor(c, el)) {
        shown = [Math.max(shown[0], c.box[0]), Math.max(shown[1], c.box[1]), Math.min(shown[2], c.box[0] + c.box[2]), Math.min(shown[3], c.box[1] + c.box[3])];
        continue;
      }
      const o: Box = [c.box[0] - shown[0], c.box[1] - shown[1], shown[2] - (c.box[0] + c.box[2]), shown[3] - (c.box[1] + c.box[3])];
      for (let i = 0; i < 4; i++) {
        // (A side the list can still be scrolled towards: the unit comes whole when the cursor walks there — this
        // clipper's own room, or a list's inside it.)
        if (o[i] > 0.5 && c.room[i] <= 1 && reach[i] <= 1) {
          lost[i] = Math.max(lost[i], o[i]);
          if (o[i] > most) {
            most = o[i];
            by = c.sig;
          }
        }
      }
      for (let i = 0; i < 4; i++) {
        reach[i] = Math.max(reach[i], c.room[i]);
      }
    }
    if (shown[2] - shown[0] < 4 || shown[3] - shown[1] < 4) {
      continue; // its window shows nothing of it
    }
    units.push({
      sig: sigOf(el), label: labelOf(el),
      box: [r1(shown[0]), r1(shown[1]), r1(shown[2] - shown[0]), r1(shown[3] - shown[1])],
      lost: [r1(lost[0]), r1(lost[1]), r1(lost[2]), r1(lost[3])],
      ...(by === undefined ? {} : {clipBy: by}),
    });
  }
  out.units = units;

  // ── A FRAMED BAND HOLDS SOMETHING ────────────────────────────────────────
  // A band: at least a third of the screen wide, a row or two tall. Asked by geometry first (the boxes are laid out
  // already), by style only of the few that pass.
  const empties: Array<{sig: string, label: string, box: Box}> = [];
  for (const el of Array.from(document.querySelectorAll('div, section, article, aside, ul, footer, header'))) {
    if (empties.length >= 40) {
      break;
    }
    const r = el.getBoundingClientRect();
    if (r.width < window.innerWidth / 3 || r.height < 28 || r.height > window.innerHeight / 4 || r.bottom <= 0 || r.top >= window.innerHeight) {
      continue;
    }
    if (!visible(el)) {
      continue;
    }
    // (Its own words — and nothing else yet: what it HOLDS is asked below of what one can SEE in it. A band whose
    // rows are mounted and unseen — a shelf waiting for its cards — is as empty to the player as one with none.)
    if (Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.nodeValue ?? '').trim() !== '')) {
      continue;
    }
    const cs = getComputedStyle(el);
    // (A frame is a border one can see — or the family's own hairline: an inset shadow with no blur. The legacy
    // overview's empty band draws itself with the second, and a rule that asked for a `border` did not see it.)
    const bordered = (parseFloat(cs.borderTopWidth) >= 1 && alphaOf(cs.borderTopColor) >= 0.15 && cs.borderTopStyle !== 'none') ||
      /inset/.test(cs.boxShadow);
    const grounded = alphaOf(cs.backgroundColor) >= 0.02 || (cs.backgroundImage !== 'none' && cs.backgroundImage !== '');
    if (!bordered || !grounded || through(el) < 0.5) {
      continue;
    }
    // (Nothing one can see in it: no visible child says a word, shows a picture, or draws a ground of its own.)
    if (Array.from(el.querySelectorAll('*')).some((c) => {
      if (!visible(c) || through(c) < 0.1) {
        return false;
      }
      const cr = c.getBoundingClientRect();
      if (cr.width < 2 || cr.height < 2) {
        return false;
      }
      if (/^(img|svg|canvas|video|input|button)$/i.test(c.tagName)) {
        return true;
      }
      if (Array.from(c.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.nodeValue ?? '').trim() !== '')) {
        return true;
      }
      const s = getComputedStyle(c);
      return alphaOf(s.backgroundColor) >= 0.05 || (s.backgroundImage !== 'none' && s.backgroundImage !== '');
    })) {
      continue;
    }
    empties.push({sig: sigOf(el), label: labelOf(el), box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)]});
  }
  out.empties = empties;

  // ── A PLATE KEEPS TO ITS COLUMN ──────────────────────────────────────────
  // (The placement panel's «ИСТОЧНИК · Бонусная отметка температуры» stood 12 px past the edge every other plate of the panel keeps:
  // its words were whole, its frame was whole, and no rule asked where the frame stood — an eye found it, 2026-12-25. Asked of a box
  // that draws a frame of its own and stands in the FLOW: the first ancestor it runs out of sideways, up to the one that clips,
  // is placed by itself, is moved by a transform, or is a tile — there the run's own question, `outside`, takes over.)
  const jutting: Array<{sig: string, column: string, label: string, box: Box, px: number}> = [];
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('[class*="con-"], [class*="cm-"]'))) {
    if (jutting.length >= 40) {
      break;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 14 || r.right <= 0 || r.left >= window.innerWidth || r.bottom <= 0 || r.top >= window.innerHeight) {
      continue;
    }
    let column: HTMLElement | null = el.parentElement;
    let past = 0;
    for (let up = 0; up < 4 && column !== null && column !== document.body; up++, column = column.parentElement) {
      const c = column.getBoundingClientRect();
      past = c.width < r.width / 3 ? 0 : Math.max(r.right - c.right, c.left - r.left);
      if (past > 4) {
        break;
      }
    }
    if (past <= 4 || column === null || column === document.body) {
      continue;
    }
    // (Moved on purpose — by a transform, an offset, a negative margin — is where its author put it.)
    const still = (cs: CSSStyleDeclaration): boolean => (cs.position === 'static' || (cs.position === 'relative' && (parseFloat(cs.left) || 0) === 0)) &&
      cs.transform === 'none' && cs.translate === 'none' && parseFloat(cs.marginLeft) >= 0 && parseFloat(cs.marginRight) >= 0;
    const own = getComputedStyle(el);
    if (!still(own) || own.display === 'inline' || !(framed(own) || /inset/.test(own.boxShadow)) || !visible(el) || through(el) < 0.5) {
      continue;
    }
    let flows = true;
    for (let a: HTMLElement | null = el.parentElement; a !== null && flows; a = a.parentElement) {
      const cs = getComputedStyle(a);
      flows = cs.display === 'contents' || (cs.overflowX === 'visible' && (a === column || (still(cs) && !framed(cs))));
      if (a === column) {
        break;
      }
    }
    if (flows) {
      jutting.push({sig: sigOf(el), column: sigOf(column), label: labelOf(el), box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)], px: r1(past)});
    }
  }
  // …AND NEITHER RUNS OUT OF ITS FRAME BELOW. (The verdict of a reveal nobody hosted wrapped under its two cards and stood fifty pixels past the
  // frame's edge, over the hand: every word of it whole, nothing clipped. An eye, 2026-12-26. Asked of a plate in the flow against the nearest frame
  // around it; what is pinned, moved or clipped on the way is somebody else's question.)
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('[class*="con-"], [class*="cm-"]'))) {
    if (jutting.length >= 40) {
      break;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 160 || r.height < 60 || r.right <= 0 || r.left >= window.innerWidth || r.bottom <= 0 || r.top >= window.innerHeight || el.closest(unitsSelector) !== null) {
      continue;
    }
    const inFlow = (cs: CSSStyleDeclaration): boolean => (cs.position === 'static' || (cs.position === 'relative' && (parseFloat(cs.top) || 0) === 0)) &&
      cs.transform === 'none' && cs.translate === 'none' && parseFloat(cs.marginTop) >= 0 && parseFloat(cs.marginBottom) >= 0;
    const own = getComputedStyle(el);
    if (!inFlow(own) || own.display === 'inline' || !(framed(own) || /inset/.test(own.boxShadow)) || !visible(el) || through(el) < 0.5) {
      continue;
    }
    let frame: HTMLElement | null = el.parentElement;
    let clear = true;
    for (; frame !== null && frame !== document.body && clear; frame = frame.parentElement) {
      const cs = getComputedStyle(frame);
      clear = cs.display === 'contents' || cs.overflowY === 'visible';
      if (framed(cs) || /inset/.test(cs.boxShadow)) {
        break;
      }
      clear &&= inFlow(cs);
    }
    if (!clear || frame === null || frame === document.body) {
      continue;
    }
    const c = frame.getBoundingClientRect();
    const past = Math.max(r.bottom - c.bottom, c.top - r.top);
    if (past > 6 && c.height >= 1.2 * r.height && c.width >= r.width && !jutting.some((j) => j.sig === sigOf(el))) {
      jutting.push({sig: sigOf(el), column: sigOf(frame), label: labelOf(el), box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)], px: r1(past)});
    }
  }
  // …AND A PLATE PINNED TO A CARD IS NO WIDER THAN THE CARD. (A mission's «СЛУЧАЙНЫЕ ДОСТИЖЕНИЯ», placed over the corner of its card, was wider than
  // the card with six of them on the route and hung over its edge: its words were whole in their own plate, and it stands in no flow — an eye
  // again, 2026-12-26. A mark on a card's corner sticks out by design and is small: asked of a line that could not fit however it was placed.)
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('[class*="con-"], [class*="cm"], [class*="ccard"], [class*="cleg"]'))) {
    if (jutting.length >= 40) {
      break;
    }
    const r = el.getBoundingClientRect();
    const own = r.width < 40 || r.height < 14 || r.height > 90 ? undefined : getComputedStyle(el);
    if (own === undefined || own.display === 'inline' || !(framed(own) || /inset/.test(own.boxShadow)) || (el.textContent ?? '').trim() === '') {
      continue;
    }
    let card: HTMLElement | null = el.parentElement;
    let clipped = false;
    // (Pinned: the plate, or what carries it on the card, is placed. One in the FLOW is the rule above's, which knows a negative margin —
    //  the armed head of a rail's zone hangs into its margin by design.)
    let pinned = own.position === 'absolute';
    for (let up = 0; up < 6 && card !== null && card !== document.body; up++, card = card.parentElement) {
      const cs = getComputedStyle(card);
      clipped ||= cs.overflowX !== 'visible';
      if (clipped || framed(cs) || /inset/.test(cs.boxShadow)) {
        break;
      }
      pinned ||= cs.position === 'absolute';
    }
    if (card === null || card === document.body || clipped || !pinned) {
      continue;
    }
    const c = card.getBoundingClientRect();
    const cs = getComputedStyle(card);
    const past = Math.max(r.right - c.right, c.left - r.left);
    if (past > 4 && c.width * c.height >= 3 * r.width * r.height && c.width <= 0.6 * window.innerWidth && (r.left >= c.left - 1 || r.right <= c.right + 1) &&
        r.width > c.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) && visible(el) && through(el) >= 0.5 && !jutting.some((j) => j.sig === sigOf(el))) {
      jutting.push({sig: sigOf(el), column: sigOf(card), label: labelOf(el), box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)], px: r1(past)});
    }
  }
  // …AND A PLATE THAT STANDS IS NOT CUT BY ITS STAGE. (The first action inside «Фора»: seven blocks in a zone for four — the panel's top edge and
  // its crown went under the stage's own, and no word of it did: every law here asked the words. An eye, 2026-12-26.) Asked of a plate mostly seen:
  // a page beside this one, a drawer put away, a row under the fold are not standing.
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('[class*="con-"], [class*="cm-"], [class*="ccard"], [class*="cleg"]'))) {
    if (jutting.length >= 40) {
      break;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 160 || r.height < 80 || r.width * r.height > 0.6 * window.innerWidth * window.innerHeight || el.closest(unitsSelector) !== null) {
      continue;
    }
    const own = getComputedStyle(el);
    if (own.display === 'inline' || !(framed(own) || /inset/.test(own.boxShadow)) || !visible(el) || through(el) < 0.5) {
      continue;
    }
    // (A PICTURE THAT BLEEDS is no plate that is cut: a world set into the corner of its colony's tile runs out of it on purpose — a picture without
    //  words, carried past the edge by a negative margin of its own or of what holds it, 2026-12-28.)
    const pulled = (cs: CSSStyleDeclaration): boolean => [cs.marginTop, cs.marginRight, cs.marginBottom, cs.marginLeft].some((m) => parseFloat(m) < 0);
    if ((el.textContent ?? '').trim() === '' && /url\(/.test(own.backgroundImage) && (pulled(own) || (el.parentElement !== null && pulled(getComputedStyle(el.parentElement))))) {
      continue;
    }
    // (A side a list scrolls to is that list's own: the frame around the list cuts the same row by the same edge — the layer of effects, 2026-12-26.)
    const scrolled = [false, false, false, false];
    for (const c of clippers(el, true)) {
      if (c.shut === true || (paged !== '' && c.el.matches(paged)) || c.el.hasAttribute('data-whole-or-none')) {
        break;
      }
      // (Its own shape is its own: a stamp turned on its corner is not «cut» by the outline it draws.)
      if (c.el === el) {
        continue;
      }
      c.room.forEach((room, side) => {
        scrolled[side] ||= room > 1;
      });
      const past = [c.box[0] - r.left, c.box[1] - r.top, r.right - (c.box[0] + c.box[2]), r.bottom - (c.box[1] + c.box[3])]
        .map((px, side) => scrolled[side] ? 0 : px / (side % 2 === 0 ? r.width : r.height) < 0.4 ? px : 0);
      const px = Math.max(...past);
      if (px > 6) {
        if (!jutting.some((j) => j.sig === sigOf(el))) {
          jutting.push({sig: sigOf(el), column: c.sig, label: labelOf(el), box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)], px: r1(px)});
        }
        break;
      }
    }
  }
  out.jutting = jutting;

  // ── A CARD LIES ACROSS NO PLATE BUT ITS OWN ──────────────────────────────────
  // (The last prelude of the start fell out of the queue's line and lay over the top edge of «РАЗЫГРАНО» — whole, no word of either touched, and every
  //  law here silent. An eye, 2026-12-29.) A card and a plate of ONE layer, neither inside the other, both in the page's flow, the plate's edge running
  // through the card. Not asked: a card moved on purpose (a place of its own, a transform between it and what holds both — a fan, a lift, a flight), and a
  // plate laid over the page the card stands on (a dossier over the overview: its cards are under it, all of them).
  const across: Array<{sig: string, plate: string, label: string, box: Box, px: number}> = [];
  const cardsHere = Array.from(document.querySelectorAll<HTMLElement>(unitsSelector)).slice(0, 400).filter((el) =>
    visible(el) && el.closest(unitsNotAsked) === null && (el.parentElement?.closest(unitsSelector) ?? null) === null && through(el) >= 0.5);
  const platesHere = cardsHere.length === 0 ? [] : Array.from(document.body.querySelectorAll<HTMLElement>('[class*="con-"], [class*="cm-"], [class*="ccard"], [class*="cleg"]')).filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 160 || r.height < 60 || r.width * r.height > 0.6 * window.innerWidth * window.innerHeight || el.closest(unitsSelector) !== null) {
      return false;
    }
    const cs = getComputedStyle(el);
    return cs.display !== 'inline' && cs.position !== 'fixed' && cs.position !== 'absolute' && (framed(cs) || /inset/.test(cs.boxShadow)) && visible(el) && through(el) >= 0.5;
  });
  for (const card of cardsHere) {
    const c = card.getBoundingClientRect();
    for (const plate of platesHere) {
      if (across.length >= 20 || plate.contains(card) || card.contains(plate) || layerOf(plate) !== layerOf(card)) {
        continue;
      }
      const p = plate.getBoundingClientRect();
      const w = Math.min(c.right, p.right) - Math.max(c.left, p.left);
      const h = Math.min(c.bottom, p.bottom) - Math.max(c.top, p.top);
      const share = w <= 0 || h <= 0 ? 0 : w * h / (c.width * c.height);
      if (share < 0.06 || share > 0.94) {
        continue;
      }
      let placed = false;
      for (const [from, other] of [[card, plate], [plate, card]] as const) {
        for (let a: Element | null = from; a !== null && !a.contains(other) && !placed; a = a.parentElement) {
          const cs = getComputedStyle(a);
          placed = cs.position === 'absolute' || cs.position === 'fixed' || (cs.transform !== 'none' && !/^matrix\(1, 0, 0, 1, 0, 0\)$/.test(cs.transform));
        }
      }
      const host = card.parentElement === null ? sigOf(card) : sigOf(card.parentElement);
      if (!placed && !across.some((f) => f.sig === host && f.plate === sigOf(plate))) {
        across.push({sig: host, plate: sigOf(plate), label: labelOf(card), box: [r1(c.left), r1(c.top), r1(c.width), r1(c.height)], px: r1(Math.min(w, h))});
      }
    }
  }
  out.across = across;

  // ── A PICTURE LARGER THAN ITS BOX ───────────────────────────────────────────────────────────────────────────────
  // (A sprite whose rule says no size — `background: url(…) no-repeat` — is painted at its file's own: a box of 1.2em
  // shows a corner of it. The file's size is asked of the browser's own cache; a picture not read yet is asked on the
  // next read — the audit's reads must agree, so an answer that arrives between two of them is never lost.)
  const sizes = ((window as unknown as {__tmArtSizes?: Map<string, HTMLImageElement>}).__tmArtSizes ??= new Map<string, HTMLImageElement>());
  const crops: Array<{sig: string, label: string, box: Box, art: [number, number], own: [number, number], file: string}> = [];
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('i, span, div, b, em'))) {
    if (el.offsetWidth < 6 || el.offsetHeight < 6 || el.offsetWidth > 400 || el.offsetHeight > 400 || el.childElementCount > 0) {
      continue;
    }
    const cs = getComputedStyle(el);
    const url = /^url\("([^"]+\.(?:png|jpe?g|webp|avif))(?:\?[^"]*)?"\)$/.exec(cs.backgroundImage);
    // (A position of its own is a sprite SHEET: the box is a window onto it by design.)
    if (url === null || !/^auto( auto)?$/.test(cs.backgroundSize) || !/^(0%|50%) (0%|50%)$/.test(cs.backgroundPosition) || !visible(el) || through(el) < 0.3) {
      continue;
    }
    let art = sizes.get(url[1]);
    if (art === undefined) {
      art = new Image();
      art.src = url[1];
      sizes.set(url[1], art);
    }
    if (!art.complete || art.naturalWidth === 0) {
      continue;
    }
    if (art.naturalWidth > el.offsetWidth * 1.25 || art.naturalHeight > el.offsetHeight * 1.25) {
      const r = el.getBoundingClientRect();
      crops.push({
        sig: sigOf(el), label: labelOf(el), box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)],
        art: [art.naturalWidth, art.naturalHeight], own: [el.offsetWidth, el.offsetHeight], file: url[1].split('/').pop() ?? '',
      });
    }
  }
  out.crops = crops;

  // ── A CARD'S FACE SQUEEZED BY ITS HOST ──────────────────────────────────────────────────────────────────────────
  // (The face is a fixed sheet, `--pcard-w`: a host makes it small by ZOOM. A host that states a width squeezes the sheet's
  //  box alone, and the print runs out of it over whatever stands beside. Both numbers are the face's own pixels.)
  const squeezed: Array<{sig: string, label: string, box: Box, own: number, sheet: number}> = [];
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('.pcard'))) {
    const sheet = parseFloat(getComputedStyle(el).getPropertyValue('--pcard-w'));
    if (!(sheet > 0) || el.offsetWidth === 0 || el.offsetWidth >= sheet * 0.95 || !visible(el) || through(el) < 0.3 || squeezed.length >= 20) {
      continue;
    }
    const r = el.getBoundingClientRect();
    squeezed.push({
      sig: el.parentElement === null ? sigOf(el) : sigOf(el.parentElement), label: labelOf(el),
      box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)], own: el.offsetWidth, sheet,
    });
  }
  out.squeezed = squeezed;

  // ── AN ICON WITH NO PICTURE ─────────────────────────────────────────────────────────────────────────────────────
  // (An icon's class names its sprite; a key no stylesheet knows leaves the box and paints nothing — a hole before a figure. The
  //  four families the console draws its icons by; a sprite may come as the box's background, its mask, or a pseudo-element's.)
  const holes: Array<{sig: string, label: string, box: Box, key: string}> = [];
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('[class*="card-resource-"], [class*="resource_icon--"], [class*="wgt-icon--"], [class*="con-plate-icon--"]'))) {
    if (holes.length >= 20 || el.childElementCount > 0 || (el.textContent ?? '').trim() !== '' || el.offsetWidth < 6 || el.offsetHeight < 6 || !visible(el) || through(el) < 0.3) {
      continue;
    }
    const draws = [null, '::before', '::after'].some((pseudo) => {
      const cs = getComputedStyle(el, pseudo);
      return cs.backgroundImage !== 'none' || (cs.maskImage ?? 'none') !== 'none' || /url\(/.test(cs.content);
    });
    if (draws) {
      continue;
    }
    const r = el.getBoundingClientRect();
    holes.push({
      sig: sigOf(el), label: labelOf(el), box: [r1(r.left), r1(r.top), r1(r.width), r1(r.height)],
      key: Array.from(el.classList).find((c) => /^(card-resource-|resource_icon--|wgt-icon--|con-plate-icon--)/.test(c)) ?? '',
    });
  }
  out.holes = holes;

  // ── THE CURSORS ─────────────────────────────────────────────────────────────────────────────────────────────────
  /** The thickness of the HARD RING a box-shadow list draws outside its box: the largest spread of a shadow that is
   *  not inset, has no blur and is opaque enough to be a line (0 — the list draws none). */
  const hardRing = (shadow: string): number => {
    if (shadow === 'none' || shadow === '') {
      return 0;
    }
    const parts: Array<string> = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i <= shadow.length; i++) {
      const ch = shadow[i];
      if (ch === '(') {
        depth++;
      } else if (ch === ')') {
        depth--;
      } else if (i === shadow.length || (ch === ',' && depth === 0)) {
        parts.push(shadow.slice(from, i));
        from = i + 1;
      }
    }
    let best = 0;
    for (const part of parts) {
      if (/\binset\b/.test(part)) {
        continue;
      }
      // The colour's alpha: `rgba(r, g, b, a)` · `rgb(r g b / a)` · `color(srgb r g b / a)`; no alpha said — opaque.
      const colour = /([a-z-]+)\(([^)]*)\)/.exec(part);
      let alpha = 1;
      if (colour !== null) {
        const slash = colour[2].split('/');
        const numbers: Array<string> = (slash.length > 1 ? slash[1] : colour[2]).match(/-?[\d.]+%?/g) ?? [];
        if (slash.length > 1) {
          alpha = numbers.length > 0 ? parseFloat(numbers[0]) / (numbers[0].endsWith('%') ? 100 : 1) : 1;
        } else if (/a$/.test(colour[1]) && numbers.length >= 4) {
          alpha = parseFloat(numbers[3]) / (numbers[3].endsWith('%') ? 100 : 1);
        }
      }
      // What is left of the colour: offset-x, offset-y, blur, spread.
      const px = (part.replace(/[a-z-]+\([^)]*\)/, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
      const blur = px[2] ?? 0;
      const spread = px[3] ?? 0;
      if (alpha >= 0.4 && blur <= 1 && spread > best) {
        best = spread;
      }
    }
    return best;
  };
  const lit = (el: Element | null): boolean => el !== null && parseFloat(getComputedStyle(el).getPropertyValue('--con-cursor-on')) > 0.5;
  // (Half pixels: a ring is a few pixels thick — whole pixels would be the read's own error; a cursor at rest is still.)
  const r2 = (n: number) => Math.round(n * 2) / 2;
  const rings: Array<RingMeasure> = [];
  const touched: NonNullable<LayoutRead['touched']> = [];
  /** The box of a run's LETTERS: a line's box has the font's room over and under them, and a ring is seen against the letters. */
  const pen = document.createElement('canvas').getContext('2d');
  const lettersOf = (el: Element, text: string, line: Box): Box => {
    if (pen === null) {
      return line;
    }
    const cs = getComputedStyle(el);
    pen.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const by = pen.measureText(cs.textTransform === 'uppercase' ? text.toUpperCase() : text);
    const em = by.fontBoundingBoxAscent + by.fontBoundingBoxDescent;
    const k = em > 0 ? line[3] / em : 0;
    return k === 0 ? line :
      [line[0], line[1] + (by.fontBoundingBoxAscent - by.actualBoundingBoxAscent) * k, line[2], (by.actualBoundingBoxAscent + by.actualBoundingBoxDescent) * k];
  };
  // (Every host the cursor stands on, whatever ring it draws — a colony's tile wears an inset one, and is lifted all the same.)
  const grownHosts: Array<Box> = [];
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    // THE HOST is where the token turns on: the token inherits, so everything inside a lit host reads it too.
    if (!lit(el) || lit(el.parentElement) || !visible(el)) {
      continue;
    }
    const host = el.getBoundingClientRect();
    grownHosts.push([r2(host.left), r2(host.top), r2(host.width), r2(host.height)]);
    const own = hardRing(getComputedStyle(el).boxShadow);
    let layer = 0;
    for (const pseudo of ['::after', '::before']) {
      const ps = getComputedStyle(el, pseudo);
      if (ps.content === 'none' || ps.content === 'normal' || ps.display === 'none' || parseFloat(ps.opacity) < 0.5) {
        continue;
      }
      layer = Math.max(layer, hardRing(ps.boxShadow));
    }
    const spread = Math.max(own, layer);
    const r = el.getBoundingClientRect();
    if (spread <= 0 || r.width <= 0 || r.height <= 0) {
      // (No outer hard ring — an inset one, a glass, a glow: nothing an ancestor can take a side of.)
      continue;
    }
    // ON THE SCREEN: a computed length is in the element's own pixels — its effective zoom carries it over (the start's
    // summary zooms its tiles and writes their ring de-zoomed).
    const zoom = (el as unknown as {currentCSSZoom?: number}).currentCSSZoom ?? 1;
    const ring = spread * zoom;
    const grown: Box = [r.left - ring, r.top - ring, r.width + 2 * ring, r.height + 2 * ring];
    let clip: Box | undefined;
    let clipBy: string | undefined;
    // A ring on a LAYER is inside the host: the host's own overflow clips it. A ring on the host's own box-shadow is
    // clipped by its ancestors alone.
    for (const c of clippers(el, layer >= own)) {
      // An axis the ancestor really scrolls on is left open: a row half out of its list is not a cut ring.
      const box: Box = [c.scrollsX ? -1e6 : c.box[0], c.scrollsY ? -1e6 : c.box[1], c.scrollsX ? 2e6 : c.box[2], c.scrollsY ? 2e6 : c.box[3]];
      const cutsHere = grown[0] < box[0] - 0.5 || grown[1] < box[1] - 0.5 || grown[0] + grown[2] > box[0] + box[2] + 0.5 || grown[1] + grown[3] > box[1] + box[3] + 0.5;
      if (cutsHere && clipBy === undefined) {
        clipBy = c.sig;
      }
      clip = clip === undefined ? box : meet(clip, box);
    }
    // THE CURSOR STANDS CLEAR OF THE WORDS BESIDE IT: the host grows, its ring with it, and lies over the caption under its
    // neighbour — or its own, where the caption is no part of the tile. Asked of a run that is partly under it and still on the
    // screen past it; a run wholly under is another question (`text/covered`, another layer), a card's print is its own sheet.
    for (const {el: worded, m, ink} of runs) {
      if (el.contains(worded) || worded.contains(el) || worded.closest(unitsSelector) !== null) {
        continue;
      }
      const seen: Box = m.clip === undefined ? ink : meet(ink, m.clip);
      const over = meet(seen, grown);
      const deep = over[2] > Math.max(2, 0.3 * seen[3]) && over[3] > 0.28 * seen[3];
      const whole = over[2] >= 0.95 * seen[2] && over[3] >= 0.95 * seen[3];
      // (…AND CLEAR OF THEIR LETTERS: over or under a caption the ring keeps a tenth of the letters' height. The start's summary on 4K — the ring
      //  shaved the feet of «КОРПОРАЦИЯ» and lay over less of its line than the share asked above, 2026-12-27.)
      const letters = lettersOf(worded, m.text, ink);
      const air = 0.1 * letters[3];
      const close = meet(m.clip === undefined ? letters : meet(letters, m.clip), [grown[0], grown[1] - air, grown[2], grown[3] + 2 * air]);
      const against = !deep && close[2] > Math.max(2, 0.3 * seen[3]) && close[3] > 0;
      if ((!deep && !against) || whole) {
        continue;
      }
      const at = deep ? over : close;
      // (The point past the cursor: below it, above it, or to its side — wherever the run goes on.)
      const y = at[3] < 0.95 * seen[3] ? (at[1] > seen[1] + 0.5 ? seen[1] + 0.15 * seen[3] : seen[1] + 0.85 * seen[3]) : seen[1] + seen[3] / 2;
      const x = at[3] < 0.95 * seen[3] ? at[0] + at[2] / 2 : (at[0] > seen[0] + 0.5 ? (seen[0] + at[0]) / 2 : (at[0] + at[2] + seen[0] + seen[2]) / 2);
      const there = document.elementFromPoint(x, y);
      if (there === null || !(there.contains(worded) || worded.contains(there))) {
        continue;
      }
      // (A CURSOR UNDER ANOTHER SURFACE LIES OVER NOTHING: the bot's turn read over the Parliament, the card viewer over the
      // tableau, a warning's plate on the very card — the host's edge nearest the words is hidden there, veiled or inert.)
      const edge = document.elementsFromPoint(Math.min(r.right - 1, Math.max(r.left + 1, at[0] + at[2] / 2)), Math.min(r.bottom - 1, Math.max(r.top + 1, at[1] + at[3] / 2)));
      const own = edge.findIndex((hit) => hit === el || el.contains(hit));
      const shown = own >= 0 && !edge.slice(0, own).some((hit) => visible(hit) && through(hit) >= 0.5 && !hit.contains(el) && hides(hit)) &&
        !veilBetween(edge, 0, worded, el);
      if (shown) {
        touched.push({sig: sigOf(worded), label: labelOf(worded), text: m.text, by: sigOf(el), px: deep ? r2(Math.min(over[2], over[3])) : r2(Math.max(0, meet(letters, grown)[3]))});
      }
    }
    rings.push({
      sig: sigOf(el), label: labelOf(el),
      box: [r2(r.left), r2(r.top), r2(r.width), r2(r.height)],
      ring: Math.round(ring * 10) / 10,
      ...(clip === undefined ? {} : {clip: [r2(clip[0]), r2(clip[1]), r2(clip[2]), r2(clip[3])] as Box}),
      ...(clipBy === undefined ? {} : {clipBy}),
      raw: [Math.round(spread * 100) / 100, Math.round(zoom * 1000) / 1000, r2(r.width), (el as HTMLElement).offsetWidth ?? 0],
    });
  }
  out.rings = rings;
  out.touched = touched;
  out.hosts = grownHosts;
  return out;
}

export type LayoutAudit = {read: LayoutRead, findings: Array<LayoutFinding>};

/**
 * AUDIT the screen as it stands at rest. `what` names the screen in the error of a read that never settled.
 * `settle: false` skips the console's own quiet (a caller at a test's end, where a hold may legitimately stand) — the
 * read is still two reads a frame apart that agree, within `timeoutMs`.
 */
export async function auditLayout(page: Page, what: string, opts: {max?: number, settle?: boolean, timeoutMs?: number, paged?: string} = {}): Promise<LayoutAudit> {
  const read = await readSettled(page, () => page.evaluate(layoutRead, {
    max: opts.max ?? 4000, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED, ...(opts.paged === undefined ? {} : {paged: opts.paged}),
  }),
  {message: `the layout audit of ${what}`, settle: opts.settle, timeoutMs: opts.timeoutMs});
  return {read, findings: judgeLayout(read)};
}
