import type {Page} from '@playwright/test';
import {readSettled} from './settledRead';
import {judgeLayout, LayoutFinding, LayoutRead} from './layoutAuditJudge';

/**
 * ⭐ THE LAYOUT-HONESTY AUDIT — the page half (the judge: `layoutAuditJudge.ts`).
 *
 * A screen AT REST is asked one question of every run of text it paints: is all of it there? The read knows no
 * selector of the product — it walks the painted text of the document and measures, for each run, the box the text
 * takes (the union of its line boxes — what the glyphs need) against the box its clipping ancestors leave it (every
 * ancestor on its containing-block chain whose overflow is not `visible`) and against the viewport.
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
    // ONLY THE CONTAINING-BLOCK CHAIN CLIPS. An ancestor with `overflow: hidden` clips what it CONTAINS: a fixed box
    // escapes every ancestor up to one that makes a containing block for it (a transform, a filter, `contain`), an
    // absolute one escapes a static ancestor between it and its containing block. (The console's whole shell is a
    // fixed layer under a zero-height `overflow: hidden` container — walked by parents, every word of it read «cut».)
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
      }
      if (cs.display === 'inline') {
        continue;
      }
      const cx = cs.overflowX !== 'visible';
      const cy = cs.overflowY !== 'visible';
      if (!cx && !cy) {
        continue;
      }
      if (((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 1) ||
          ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && a.scrollHeight > a.clientHeight + 1)) {
        scrollable = true;
      }
      const r = a.getBoundingClientRect();
      // The client box is in the element's OWN pixels; the screen sees it through its ancestors' scale (a card face is
      // laid out at its natural width and scaled) — the ratio of the painted box to the laid-out one carries it over.
      const own = a as HTMLElement;
      const sx = own.offsetWidth > 0 ? r.width / own.offsetWidth : 1;
      const sy = own.offsetHeight > 0 ? r.height / own.offsetHeight : 1;
      const box: [number, number, number, number] = [
        cx ? r.left + a.clientLeft * sx : -1e6, cy ? r.top + a.clientTop * sy : -1e6,
        cx ? a.clientWidth * sx : 2e6, cy ? a.clientHeight * sy : 2e6,
      ];
      const cutsHere = left < box[0] - 0.5 || top < box[1] - 0.5 || right > box[0] + box[2] + 0.5 || bottom > box[1] + box[3] + 0.5;
      if (cutsHere && clipBy === undefined) {
        clipBy = sigOf(a);
        ellipsis = cs.textOverflow === 'ellipsis' || (cs.getPropertyValue('-webkit-line-clamp') !== 'none' && cs.getPropertyValue('-webkit-line-clamp') !== '');
      }
      if (clip === undefined) {
        clip = box;
      } else {
        const l = Math.max(clip[0], box[0]);
        const t = Math.max(clip[1], box[1]);
        clip = [l, t, Math.min(clip[0] + clip[2], box[0] + box[2]) - l, Math.min(clip[1] + clip[3], box[1] + box[3]) - t];
      }
    }
    const label = Array.from(el.attributes)
      // (a scoped-style marker — `v-…` behind the prefix — names a stylesheet, not the object)
      .filter((a) => a.name.startsWith('data-') && a.name.slice(5, 7) !== 'v-' && a.value.length <= 40)
      .slice(0, 2).map((a) => (a.value === '' ? a.name.slice(5) : `${a.name.slice(5)}=${a.value}`)).join(' ');
    out.texts.push({
      sig: sigOf(el), label, text: raw.replace(/\s+/g, ' ').slice(0, 48),
      box: [r1(left), r1(top), r1(right - left), r1(bottom - top)],
      ...(clip === undefined ? {} : {clip: [r1(clip[0]), r1(clip[1]), r1(clip[2]), r1(clip[3])] as [number, number, number, number]}),
      ...(clipBy === undefined ? {} : {clipBy}),
      scrollable, ellipsis,
    });
  }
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
