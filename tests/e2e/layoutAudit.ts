import type {Page} from '@playwright/test';
import {readSettled} from './settledRead';
import {judgeLayout, LayoutFinding, LayoutRead, RingMeasure} from './layoutAuditJudge';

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
 * Read through `readSettled` (two reads a frame apart that agree): a box read once is wherever the machine had got to.
 */

/** The page's read — self-contained (it is serialized). */
function layoutRead(max: number): LayoutRead {
  const sigOf = (el: Element): string => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter((c) => c !== '').slice(0, 2) : [];
    return `${el.tagName.toLowerCase()}${cls.map((c) => `.${c}`).join('')}`;
  };
  // Whole pixels: two reads a frame apart must AGREE to be a read at rest, and a sub-pixel breath of an ambient loop
  // is not a move of the layout.
  const r1 = (n: number) => Math.round(n);
  const visible = (el: Element): boolean => {
    const check = (el as unknown as {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    return check === undefined ? true : check.call(el, {opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true});
  };
  type Box = [number, number, number, number];
  type Clipper = {sig: string, box: Box, scrollsX: boolean, scrollsY: boolean, ellipsis: boolean, own?: [number, number]};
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
      });
    }
    return list;
  };
  const labelOf = (el: Element): string => Array.from(el.attributes)
    // (a scoped-style marker — `v-…` behind the prefix — names a stylesheet, not the object)
    .filter((a) => a.name.startsWith('data-') && a.name.slice(5, 7) !== 'v-' && a.value.length <= 40)
    .slice(0, 2).map((a) => (a.value === '' ? a.name.slice(5) : `${a.name.slice(5)}=${a.value}`)).join(' ');
  const out: LayoutRead = {
    viewport: [window.innerWidth, window.innerHeight],
    page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    texts: [], skipped: 0,
  };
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
    if (out.texts.length >= max) {
      out.skipped++;
      continue;
    }
    // The text's own box: the union of the line boxes of every text node of this element.
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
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
    for (const c of clippers(el, true)) {
      if (c.scrollsX || c.scrollsY) {
        scrollable = true;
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
    out.texts.push({
      sig: sigOf(el), label: labelOf(el), text: raw.replace(/\s+/g, ' ').slice(0, 48),
      box: [r1(left), r1(top), r1(right - left), r1(bottom - top)],
      ...(clip === undefined ? {} : {clip: [r1(clip[0]), r1(clip[1]), r1(clip[2]), r1(clip[3])] as [number, number, number, number]}),
      ...(clipBy === undefined ? {} : {clipBy}),
      scrollable, ellipsis,
      ...(tight === undefined ? {} : {tight}),
    });
  }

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
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    // THE HOST is where the token turns on: the token inherits, so everything inside a lit host reads it too.
    if (!lit(el) || lit(el.parentElement) || !visible(el)) {
      continue;
    }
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
  return out;
}

export type LayoutAudit = {read: LayoutRead, findings: Array<LayoutFinding>};

/**
 * AUDIT the screen as it stands at rest. `what` names the screen in the error of a read that never settled.
 * `settle: false` skips the console's own quiet (a caller at a test's end, where a hold may legitimately stand) — the
 * read is still two reads a frame apart that agree, within `timeoutMs`.
 */
export async function auditLayout(page: Page, what: string, opts: {max?: number, settle?: boolean, timeoutMs?: number} = {}): Promise<LayoutAudit> {
  const read = await readSettled(page, () => page.evaluate(layoutRead, opts.max ?? 4000),
    {message: `the layout audit of ${what}`, settle: opts.settle, timeoutMs: opts.timeoutMs});
  return {read, findings: judgeLayout(read)};
}
