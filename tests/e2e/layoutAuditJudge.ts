/**
 * THE PURE HALF OF THE LAYOUT-HONESTY AUDIT — no Playwright here (pinned by `tests/console/layoutAuditJudge.spec.ts`).
 * The page half (`layoutAudit.ts`) measures every painted run of text of a screen AT REST: the box the text itself
 * takes, the box its clipping ancestors leave it, the viewport — and, since 2026-12-05, every CURSOR of the screen:
 * the hard ring it draws round its host and the box its clipping ancestors leave THAT. What a measure MEANS is decided
 * here:
 *
 *   · `text/cut`       — text painted outside the box an ancestor clips it to, with no ellipsis to say so: a word the
 *                        player reads half of;
 *   · `text/ellipsis`  — the same cut SAID by an ellipsis or a line clamp: honest, and counted — a premium screen cuts
 *                        no primary text, so the count is a worklist, never a defect by itself;
 *   · `text/off-screen`— text beyond the viewport's edge;
 *   · `page/scrolls`   — the document is wider or taller than the viewport (project goal 1: a single screen, no scroll);
 *   · `cursor/cut`     — THE CURSOR IS WHOLE: the hard ring a cursor draws round its host (an outer box-shadow with no
 *                        blur — the line the player reads as «here») loses a side, or a part of one, to a clipping
 *                        ancestor or to the viewport. Found by eye on the start's summary (the first tile of a row
 *                        stood on the edge of its scroller: a ring with no left side); the halo and the lift's soft
 *                        shadow are not judged (a blur fades into whatever cuts it), an inset ring cannot be cut.
 *
 * A TEXT HIDDEN ON PURPOSE IS NOT A CUT TEXT: a run inside a box of one pixel by one pixel that clips on both axes
 * (the visually-hidden pattern — words for a reader of the DOCUMENT beside what the screen draws as glyphs) paints
 * nothing, and nothing of it is cut or off-screen (`hiddenOnPurpose`; 189 of one census's 215 cuts were the vote
 * panel's fact tiles, 2026-12-05). A run that loses everything on ONE axis — a column collapsed to nothing — is the
 * worst cut there is and stays named.
 *
 * A list that scrolls is not a cut: text inside a clipping ancestor that actually scrolls is left alone — and a ring is
 * not asked about the AXIS its clipping ancestor scrolls on (a row half out of its list), only about the other.
 * The tolerance grows with the raster (the same unit as the motion witness's).
 */

export type TextMeasure = {
  sig: string,
  label: string,
  /** The first characters of the text (for the report). */
  text: string,
  /** The box the text itself takes (the union of its line boxes). */
  box: [number, number, number, number],
  /** What its clipping ancestors leave it (absent — nothing clips it). */
  clip?: [number, number, number, number],
  /** The tightest clipping ancestor. */
  clipBy?: string,
  /** A clipping ancestor scrolls — the text is a row of a list. */
  scrollable: boolean,
  /** The cut is said: `text-overflow: ellipsis` or a line clamp on the clipping box. */
  ellipsis: boolean,
  /** The laid-out box, in its OWN pixels, of the tightest ancestor that clips the text on BOTH axes (absent — none
   *  does, or the read is older than the question). */
  tight?: [number, number],
};
/** A cursor of the screen: the host the cursor stands on and the hard ring it draws round it. */
export type RingMeasure = {
  sig: string,
  label: string,
  /** The host's painted box. */
  box: [number, number, number, number],
  /** The hard ring's thickness ON THE SCREEN, px (the computed spread × the host's effective CSS zoom). */
  ring: number,
  /** What the clipping ancestors leave the ring (absent — nothing clips it); an axis an ancestor really scrolls on is left open. */
  clip?: [number, number, number, number],
  /** The nearest clipping ancestor that takes a part of the ring. */
  clipBy?: string,
  /** What the thickness was made of — the instrument's own numbers, filed with every finding: the computed spread, the
   *  effective zoom, the host's painted and laid-out widths. */
  raw: [number, number, number, number],
};
export type LayoutRead = {
  viewport: [number, number],
  /** The document's scroll size. */
  page: [number, number],
  texts: Array<TextMeasure>,
  /** Text runs not measured because the cap was reached (said, never silent). */
  skipped: number,
  /** The cursors of the screen (absent in a read older than the ring's question). */
  rings?: Array<RingMeasure>,
};

export type LayoutFindingKind = 'cut' | 'ellipsis' | 'off-screen' | 'scrolls' | 'cursor-cut';
export type LayoutFinding = {
  /** `text/<kind>/<signature>` · `page/scrolls` · `cursor/cut/<signature>`. */
  cls: string,
  kind: LayoutFindingKind,
  sig: string,
  label: string,
  /** How much is lost (px, the worst side). */
  px: number,
  detail: string,
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/** How far `inner` sticks out of `outer`, per side `[left, top, right, bottom]` (0 — inside). */
export function overhang(inner: [number, number, number, number], outer: [number, number, number, number]): [number, number, number, number] {
  return [
    Math.max(0, outer[0] - inner[0]),
    Math.max(0, outer[1] - inner[1]),
    Math.max(0, inner[0] + inner[2] - outer[0] - outer[2]),
    Math.max(0, inner[1] + inner[3] - outer[1] - outer[3]),
  ];
}

/**
 * TEXT HIDDEN ON PURPOSE — its tightest both-axes clipper is a box of one pixel by one pixel, in the box's own pixels
 * (a scaled card face does not make a real box «one pixel»; a column collapsed on ONE axis is not this).
 */
export function hiddenOnPurpose(t: TextMeasure): boolean {
  return t.tight !== undefined && t.tight[0] <= 1 && t.tight[1] <= 1;
}

/** How many runs of a read are hidden on purpose (said beside the count of the runs read — never silent). */
export function hiddenCount(read: LayoutRead): number {
  return read.texts.filter(hiddenOnPurpose).length;
}

export function layoutTolerance(viewportW: number): number {
  return Math.max(1.5, viewportW / 1280);
}

/**
 * How much of a ring may be lost before it is «cut»: the audit's tolerance, or HALF the ring where the ring itself is
 * thinner than twice that (a 1.6 px ring at 1080p is gone long before 1.5 px of it are) — never under 0.75 px (the
 * read's own rounding).
 */
export function ringTolerance(viewportW: number, ring: number): number {
  return Math.min(layoutTolerance(viewportW), Math.max(0.75, ring / 2));
}

export function judgeLayout(read: LayoutRead): Array<LayoutFinding> {
  const tol = layoutTolerance(read.viewport[0]);
  const findings: Array<LayoutFinding> = [];
  const sides = ['left', 'top', 'right', 'bottom'];
  const worst = (o: [number, number, number, number]) => {
    const px = Math.max(...o);
    return {px, side: sides[o.indexOf(px)]};
  };
  if (read.page[0] > read.viewport[0] + tol || read.page[1] > read.viewport[1] + tol) {
    findings.push({
      cls: 'page/scrolls', kind: 'scrolls', sig: 'html', label: '',
      px: r1(Math.max(read.page[0] - read.viewport[0], read.page[1] - read.viewport[1])),
      detail: `the document is ${read.page[0]}×${read.page[1]} in a ${read.viewport[0]}×${read.viewport[1]} viewport`,
    });
  }
  for (const t of read.texts) {
    if (hiddenOnPurpose(t)) {
      continue;
    }
    if (t.clip !== undefined && !t.scrollable) {
      const {px, side} = worst(overhang(t.box, t.clip));
      if (px > tol) {
        const kind: LayoutFindingKind = t.ellipsis ? 'ellipsis' : 'cut';
        findings.push({
          cls: `text/${kind}/${t.sig}`, kind, sig: t.sig, label: t.label, px: r1(px),
          detail: `«${t.text}» loses ${r1(px)} px on the ${side} to ${t.clipBy ?? '?'}`,
        });
        continue;
      }
    }
    // What a clip already cut is one finding; the viewport is asked of what is left.
    const seen: [number, number, number, number] = t.clip === undefined ? t.box : [
      Math.max(t.box[0], t.clip[0]), Math.max(t.box[1], t.clip[1]),
      Math.min(t.box[0] + t.box[2], t.clip[0] + t.clip[2]) - Math.max(t.box[0], t.clip[0]),
      Math.min(t.box[1] + t.box[3], t.clip[1] + t.clip[3]) - Math.max(t.box[1], t.clip[1]),
    ];
    if (seen[2] <= 0 || seen[3] <= 0) {
      continue;
    }
    const {px, side} = worst(overhang(seen, [0, 0, read.viewport[0], read.viewport[1]]));
    if (px > tol) {
      findings.push({
        cls: `text/off-screen/${t.sig}`, kind: 'off-screen', sig: t.sig, label: t.label, px: r1(px),
        detail: `«${t.text}» stands ${r1(px)} px beyond the viewport's ${side}`,
      });
    }
  }
  for (const g of read.rings ?? []) {
    // A LIT HOST THAT IS NOT ON THE SCREEN shows no cursor at all — nothing of it is left by its clip and the viewport
    // (a lit specimen scrolled 4 600 px out of a stand's own scroller, the first wide census): no ring to be whole.
    const shown = [
      Math.max(g.box[0], g.clip?.[0] ?? -Infinity, 0), Math.max(g.box[1], g.clip?.[1] ?? -Infinity, 0),
      Math.min(g.box[0] + g.box[2], g.clip === undefined ? Infinity : g.clip[0] + g.clip[2], read.viewport[0]),
      Math.min(g.box[1] + g.box[3], g.clip === undefined ? Infinity : g.clip[1] + g.clip[3], read.viewport[1]),
    ];
    if (shown[2] - shown[0] <= 0 || shown[3] - shown[1] <= 0) {
      continue;
    }
    const grown: [number, number, number, number] = [g.box[0] - g.ring, g.box[1] - g.ring, g.box[2] + 2 * g.ring, g.box[3] + 2 * g.ring];
    const toClip = g.clip === undefined ? [0, 0, 0, 0] : overhang(grown, g.clip);
    const toView = overhang(grown, [0, 0, read.viewport[0], read.viewport[1]]);
    const lost = toClip.map((v, i) => Math.max(v, toView[i])) as [number, number, number, number];
    const {px, side} = worst(lost);
    if (px > ringTolerance(read.viewport[0], g.ring)) {
      const by = toView[lost.indexOf(px)] >= px ? 'the viewport' : (g.clipBy ?? '?');
      findings.push({
        cls: `cursor/cut/${g.sig}`, kind: 'cursor-cut', sig: g.sig, label: g.label, px: r1(Math.min(px, g.ring)),
        detail: `the cursor's ring (${r1(g.ring)} px round ${g.box[2]}×${g.box[3]} at ${g.box[0]},${g.box[1]}) loses ` +
          `${px >= g.ring ? `its whole ${side} side${px > g.ring + 0.5 ? ` (and ${r1(px - g.ring)} px of the lit host with it)` : ''}` : `${r1(px)} px on the ${side}`} to ${by}` +
          ` · spread ${r1(g.raw[0])} px × zoom ${Math.round(g.raw[1] * 1000) / 1000}, the host ${r1(g.raw[2])} px painted / ${r1(g.raw[3])} laid out`,
      });
    }
  }
  return findings;
}

/** The findings as lines, grouped by class (a class with many members is one line with its count and its worst). */
export function layoutLines(findings: ReadonlyArray<LayoutFinding>): Array<string> {
  const by = new Map<string, Array<LayoutFinding>>();
  for (const f of findings) {
    by.set(f.cls, [...(by.get(f.cls) ?? []), f]);
  }
  return [...by.entries()].sort((a, b) => Math.max(...b[1].map((f) => f.px)) - Math.max(...a[1].map((f) => f.px))).map(([cls, group]) => {
    const top = [...group].sort((a, b) => b.px - a.px)[0];
    return `${cls} ×${group.length} · worst ${top.px} px · ${top.detail}${top.label === '' ? '' : ` [${top.label}]`}`;
  });
}
