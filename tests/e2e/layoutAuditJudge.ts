/**
 * THE PURE HALF OF THE LAYOUT-HONESTY AUDIT — no Playwright here (pinned by `tests/console/layoutAuditJudge.spec.ts`).
 * The page half (`layoutAudit.ts`) measures every painted run of text of a screen AT REST: the box the text itself
 * takes, the box its clipping ancestors leave it, the viewport. What a measure MEANS is decided here:
 *
 *   · `text/cut`       — text painted outside the box an ancestor clips it to, with no ellipsis to say so: a word the
 *                        player reads half of;
 *   · `text/ellipsis`  — the same cut SAID by an ellipsis or a line clamp: honest, and counted — a premium screen cuts
 *                        no primary text, so the count is a worklist, never a defect by itself;
 *   · `text/off-screen`— text beyond the viewport's edge;
 *   · `page/scrolls`   — the document is wider or taller than the viewport (project goal 1: a single screen, no scroll).
 *
 * A list that scrolls is not a cut: text inside a clipping ancestor that actually scrolls is left alone.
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
};
export type LayoutRead = {
  viewport: [number, number],
  /** The document's scroll size. */
  page: [number, number],
  texts: Array<TextMeasure>,
  /** Text runs not measured because the cap was reached (said, never silent). */
  skipped: number,
};

export type LayoutFindingKind = 'cut' | 'ellipsis' | 'off-screen' | 'scrolls';
export type LayoutFinding = {
  /** `text/<kind>/<signature>` · `page/scrolls`. */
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

export function layoutTolerance(viewportW: number): number {
  return Math.max(1.5, viewportW / 1280);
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
