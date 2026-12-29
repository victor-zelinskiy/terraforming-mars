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
 *   · `cursor/over`   — THE CURSOR STANDS CLEAR OF THE WORDS BESIDE IT: a tile grows under the cursor and its ring lies over the
 *                        caption that stands against it («Открытый конкурс» without its top, 2026-12-13): most of the run is seen,
 *                        so no class of the covered said a word.
 *   · `unit/cut`      — A CARD IS WHOLE (2026-12-06, from the field: a reward card cut by its stage, two stacks cut in
 *                        half by their band, the outer cards of a row cut by its edges — none of it was TEXT cut by
 *                        its own box, so none of it had a name). A UNIT is a picture whose box is its content — a card
 *                        face; it loses a part of its box to a clipping ancestor or to the viewport, at rest, on a
 *                        side nobody can scroll towards. A row half out of a list that still scrolls THAT way is not a
 *                        cut; a unit of which nothing is shown is not on the screen at all;
 *   · `text/beneath`   — A PLATE OF ANOTHER SURFACE HANGS OVER A TEXT: the two share no tile, and what covers the run is
 *                        no layer of the screen (it stands in no box as large as a part of it) —
 *                        something its own stage left on the screen while another one stands;
 *   · `text/covered`   — NOTHING IS PAINTED OVER A TEXT: at most of the points asked along the run, the engine's own
 *                        paint order puts an UNRELATED picture on top of it (a glyph, an image, another text, an
 *                        opaque ground) — and the two live in ONE tile (their nearest common ancestor is a part of the
 *                        screen, not the screen). A dialog over a stage is two layers, not this; a veil one reads
 *                        through is not a cover; and a thing that STICKS to the edge of the run's own scroller — the
 *                        pill that names the scroll, a head that stays — covers no row the list can still carry out
 *                        from under it (`passing`: a row at the edge of a list that scrolls, as with a cut);
 *   · `text/outside`   — NOTHING STANDS OUTSIDE ITS TILE: a run painted beyond the edge of the nearest FRAMED ancestor
 *                        (a box that draws its own border or ground) that does not clip it — a number hanging over
 *                        the border of the next tile.
 *   · `text/tiny`      — A WORD OF THE COUCH IS READ FROM THE COUCH: on the television's profile a run is painted well
 *                        under the type floor the profile itself states (`--con-t-floor`). A shared object sized by a
 *                        list of the screens it may stand on falls to its desktop size on the next one — the chips that
 *                        told a prelude's variants apart were 13 px of a 4K screen (2026-12-12), and every class asked
 *                        whether the words were whole, none whether they were words. A miniature is not asked;
 *   · `text/faint`     — A WORD OF THE COUCH STANDS OUT OF ITS GROUND: the ink of a run, through every opacity it stands in, is under three
 *                        times as light as what is painted under it — the least that is asked of LARGE print. A tile that holds nothing steps
 *                        back whole, and the sentence that says so stepped back with it: «Пока без очков» stood at 1.8 (found by an eye,
 *                        2026-12-28), and every class asked how large the words are, none whether they can be told from the dark;
 *   · `text/column`    — A SENTENCE HAS A LINE TO STAND ON: a run of four lines or more in a column narrower than five of its own
 *                        letters' height is read by the syllable («До-бавьте 1 аэро-стат на л…» — a tile enlarged at the cost of
 *                        the rule beside its formula, 4K, 2026-12-25). The cut at its end was named and accepted as a class;
 *                        no class told the end of a sentence from the whole of it;
 *   · `text/echo`      — ONE THING IS SAID ONCE: two runs that stand against each other — one under the other, or side by
 *                        side — say the same words («РАЗЫГРАТЬ КАРТУ» over «Разыграть карту»), or the second opens with
 *                        the whole of the first («УСЛОВИЕ» · «УСЛОВИЕ ВЫПОЛНЕНО»). Found by eye, four on one evening of
 *                        pictures (2026-12-12). Two rows of a list are not asked (the same element twice), nor a word
 *                        too short to be a phrase, nor a run the read gives only the beginning of;
 *   · `frame/empty`    — A FRAMED BAND HOLDS SOMETHING: a box that draws its own border and ground, as wide as a
 *                        third of the screen, with nothing painted in it (the legacy overview's band under its
 *                        caption). A worklist class: an empty slot is a design, an empty BAND is a leftover;
 *   · `copy/warning-sign` — the copy carries a warning sign (⚠): the family states a fact and its number, and a
 *                        surface that still warns is listed to be read once (the start summary's tender notice).
 *                        Counted, never a defect by itself;
 *   · `copy/template`  — WORDS, NEVER THEIR BLANK: a run that shows the translation's own notation — a slot `${0}` nobody
 *                        filled, a group of forms `{поколение|поколения|поколений}` nobody chose from. The overview of the
 *                        game printed one on the couch (2026-12-13): a sentence built of tokens went past the pipeline that
 *                        resolves whole strings, and every class asked how the words stand, none whether they are words.
 *   · `surfaces/over-wheel` — ONE SCREEN AT A TIME: a reveal, a draft, any workspace standing together with the board's quick
 *                        wheel — the board's own layer, which ends when another screen takes the glass;
 *   · `text/hang`      — A MARK PARTS TWO THINGS OF ONE LINE: a dot left at the end of a line whose second half went to the next
 *                        («КЛЕТКА ПОЛЯ ·» over «Бонус размещения»), or a line that opens with the colon of the one before it
 *                        («: 2 делегата» under a chip). Five were found by an eye in a week (2026-12-13).
 *   · `text/step`      — ONE WORD, ONE HEIGHT: neighbouring columns carry the same caption, and it stands a part of a line lower in
 *                        one than in the other. Three seats of a sitting's payouts read «ВЛИЯНИЕ» at three heights: each block
 *                        spread its own lines over the height the tallest of them gave the row (found by an eye, 2026-12-13).
 *   · `art/cropped`    — A PICTURE IS SHOWN WHOLE: a sprite whose rule says no size is painted at its file's own, and a box of
 *                        twenty pixels shows its upper left corner. The Parliament's answer stage drew a grey triangle after
 *                        «ШАГ КАРЬЕРЫ +1» for three weeks (found by an eye, 2026-12-13): every class read the words, none the art.
 *   · `art/squeezed`   — A FACE IS MADE SMALL BY ZOOM: a card's face is a fixed sheet, and a host that gives it a width
 *                        squeezes the sheet's box alone — the art and the plates keep their size and run over the words
 *                        beside them. The layout row of a reaction («Arwind Inc.» read «wind Inc.») stood so for two months
 *                        on every profile; the ellipsis inside the squeezed plate was the only thing a pass said of it.
 *   · `art/missing`    — AN ICON DRAWS ITS PICTURE: a box whose class names a sprite no stylesheet has paints nothing, and the
 *                        figure beside it stands after a hole (Applied Science's candidates: « ␣ 1 → 2», found by an eye).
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
  /** The height of ONE line of it — the tallest of its line boxes (absent in a read older than the question). */
  line?: number,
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
  /** The size its letters are painted at, px on the screen (absent — a profile with no floor, a miniature, or a read
   *  older than the question). */
  em?: number,
  /** How many times lighter than its ground the ink is, WCAG's ratio (absent — 4.5 and more, or nobody can tell: a picture under it, an ink darker
   *  than its ground, a miniature, a profile with no floor). */
  contrast?: number,
  /** The translation's own notation standing in the run — an unfilled slot, an unresolved group of word forms (absent — none). */
  template?: string,
  /** A mark of the run stands alone at the edge of a line: a separator with nothing after it, or a sign of punctuation with
   *  nothing before it (absent — none does, or the read is older than the question). */
  hang?: {edge: 'start' | 'end', mark: string},
  /** An unrelated picture the engine paints OVER the run (absent — nothing does, or the read is older than the
   *  question): its signature, at how many of the points asked, and the share of the viewport their nearest common
   *  ancestor takes (a part of the screen, or the screen) — and the share of THAT ancestor the cover itself takes
   *  (`whole`: a cover as large as the tile is the tile's other face — a card turned face down — not a thing in it).
   *  `passing`: the cover sticks to an edge of the run's own scroller, and that scroller can still carry the run out
   *  from under it — the run is a row passing the list's edge.
   *  `plate`: the cover belongs to no layer of the screen — it stands in no box as large as a part of it: the small thing
   *  it is (its outermost box), hung over whatever stands below. */
  cover?: {sig: string, at: number, of: number, shared: number, whole?: number, passing?: boolean, plate?: string},
  /** What hides the run at one of its two ENDS (absent — nothing does, or the read is older than the question): its signature
   *  and the two shares of `cover`. */
  end?: {sig: string, shared: number, whole: number},
  /** Something hides the run at EVERY point asked along it (absent — at one of them nothing does): per point, the
   *  share of the viewport the nearest common ancestor of the run and of what hides it there takes. */
  under?: Array<number>,
  /** The nearest FRAMED ancestor that does not clip the run, when the run reaches beyond it: its signature and box. */
  frame?: {sig: string, box: [number, number, number, number]},
  /** ANOTHER RUN whose ink stands over this one's (absent — none does, or the read is older than the question): where
   *  it is in `texts` (`at`), its signature and words, the box the two inks share (`w` × `h`, px) and the height of the
   *  lower of the two lines (`line`). Written once a pair, on the run that comes first in the document. */
  over?: {at: number, sig: string, text: string, w: number, h: number, line: number},
};
/** A UNIT of the screen — a picture whose box is its content (a card face). */
export type UnitMeasure = {
  sig: string,
  label: string,
  /** The unit's painted box. */
  box: [number, number, number, number],
  /** What its clipping ancestors take of it, px per side `[left, top, right, bottom]` — a side an ancestor can still
   *  be SCROLLED towards is left at 0 (the unit comes whole when the list is moved). */
  lost: [number, number, number, number],
  /** The nearest clipping ancestor that takes a part of it. */
  clipBy?: string,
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
  /** The application's root on the page, by its form (absent in a read older than the question; `''` — none). */
  root?: string,
  /** The screen that stands together with the board's quick wheel (absent — none does, or the read is older than the question). */
  wheelWith?: string,
  texts: Array<TextMeasure>,
  /** The profile's type floor, px on the screen (absent — the profile states none a word is held to). */
  floor?: number,
  /** The size a run INHERITS from the page when no rule gives it one, px — said where it stands under the floor (a real 4K page). */
  unscaled?: number,
  /** Text runs not measured because the cap was reached (said, never silent). */
  skipped: number,
  /** The cursors of the screen (absent in a read older than the ring's question). */
  rings?: Array<RingMeasure>,
  /** The words a cursor's ring lies over, partly — none of them its own tile's (absent in a read older than the question). */
  touched?: Array<{sig: string, label: string, text: string, by: string, px: number}>,
  /** The boxes the cursor stands on, whatever it draws there (absent in a read older than the question). */
  hosts?: Array<[number, number, number, number]>,
  /** The units of the screen (absent in a read older than the question). */
  units?: Array<UnitMeasure>,
  /** The framed bands of the screen with nothing painted in them (absent in a read older than the question). */
  empties?: Array<{sig: string, label: string, box: [number, number, number, number]}>,
  /** A plate in the flow that runs out of its column sideways: the first ancestor it is wider than, and by how much. */
  jutting?: Array<{sig: string, column: string, label: string, box: [number, number, number, number], px: number}>,
  /** The cards that lie across the edge of a plate that is not theirs (absent in a read older than the question): what holds the card, the plate, how deep. */
  across?: Array<{sig: string, plate: string, label: string, box: [number, number, number, number], px: number}>,
  /** The pictures painted at their FILE's size in a smaller box — a corner of them shows (absent in a read older than the question):
   *  the file's size and the box's, both in the box's own pixels. */
  crops?: Array<{sig: string, label: string, box: [number, number, number, number], art: [number, number], own: [number, number], file: string}>,
  /** The cards' faces a host squeezed narrower than their sheet (absent in a read older than the question) — both widths in the face's own pixels. */
  squeezed?: Array<{sig: string, label: string, box: [number, number, number, number], own: number, sheet: number}>,
  /** The icons whose class names a sprite no stylesheet paints (absent in a read older than the question). */
  holes?: Array<{sig: string, label: string, box: [number, number, number, number], key: string}>,
};

export type LayoutFindingKind = 'cut' | 'ellipsis' | 'column' | 'off-screen' | 'scrolls' | 'cursor-cut' | 'cursor-over' | 'unit-cut' | 'unit-across' | 'covered' | 'beneath' | 'overlap' | 'outside' | 'tiny' | 'faint' | 'unscaled' | 'echo' | 'empty-frame' | 'frame-out' | 'warning-sign' | 'template' | 'hang' | 'step' | 'cropped' | 'squeezed' | 'missing' | 'over-wheel';
export type LayoutFinding = {
  /** `text/<kind>/<signature>` · `text/covered/<signature>/<what covers it>` · `page/scrolls[/<the page's root>]` · `cursor/cut/<signature>` · `unit/cut/<signature>/<what cuts it>`. */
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

/**
 * UNDER ANOTHER LAYER OF THE SCREEN — a workspace over the board, the start over the table: at every point asked along
 * the run something of another layer hides it. The run is not on the screen; nothing is asked of it. (Two things of ONE
 * tile are the cover's question — `text/covered` — never this.)
 */
export function underAnotherLayer(t: TextMeasure): boolean {
  return t.under !== undefined && t.under.length > 0 && t.under.every((shared) => shared >= LOCAL_MAX_SHARE);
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

/** A unit is CUT from this share of its length on the cut axis (under it: a hair of a frame under a rounded edge). */
export const UNIT_CUT_MIN_SHARE = 0.02;
/** A cover is asked at this many points of a run, and stands when most of them agree. */
export const COVER_MIN_SHARE = 0.6;
/** The share of a run's height that is its line's leading, not ink — asked of the top and bottom sides of «outside». */
export const OUTSIDE_LEADING_SHARE = 0.2;
/** A cover that takes this share of the tile it shares with the run is the tile's other FACE, not a thing in it. */
export const COVER_WHOLE_SHARE = 0.8;
/** A thing that takes less of the viewport than this is a PLATE; a box from it on is a layer, and what stands in it its part. */
export const PLATE_MAX_SHARE = 0.08;
/** Two things live in ONE tile while their nearest common ancestor takes less than this share of the viewport. */
export const LOCAL_MAX_SHARE = 0.35;
/** Two runs stand OVER each other from this share of the lower line's height (under it: two lines set close — the
 *  leading of one over the leading of the other, no glyph on a glyph). */
export const OVERLAP_MIN_LINE_SHARE = 0.4;

/** Two captions meant to stand level miss each other by a PART of a line; from here on they are two things that happen to be near
 *  (the family chip of an effect's tile and the same chip in the pane beside the list, nine tenths of a line apart). */
export const STEP_MAX_LINE_SHARE = 0.75;

/** A run is TINY under this share of the couch's type floor: a notch under it is a design's quiet voice. (It was two thirds: captions of
 *  .575rem — 23 px of a 4K screen, a size made for another one — stood a hair over it.) */
export const TINY_MAX_SHARE = 0.8;
/** `text/faint`: the least a word's ink stands out of its ground — WCAG's 3 : 1 of large print (every word of the couch is one). */
export const FAINT_UNDER = 3;
/** …and under so little there is no word on the screen at all: a pose before its entry — whether it ever comes is another class's question. */
export const FAINT_IS_INK = 1.25;
/** `text/column`: from so many lines on, a run's column is asked to hold at least so many of its own letters' heights. */
export const COLUMN_MIN_LINES = 4;
export const COLUMN_MIN_EMS = 5;

/** A phrase: shorter words repeat for a reason (a unit, a state, a name's first word). */
export const ECHO_MIN_LETTERS = 7;
/** The read keeps the first characters of a run — one this long may be only a beginning. */
export const ECHO_MAX_LETTERS = 36;
/** Do two runs stand against each other — one line apart down the screen, or three letters apart along it? */
function standTogether(a: TextMeasure, b: TextMeasure): boolean {
  const [ax, ay, aw, ah] = a.box;
  const [bx, by, bw, bh] = b.box;
  const line = Math.min(a.line ?? ah, b.line ?? bh);
  const across = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
  const down = Math.min(ay + ah, by + bh) - Math.max(ay, by);
  const under = across >= Math.min(aw, bw) * 0.5 && -down <= line && down < line * 0.5;
  const beside = down >= line * 0.5 && across < 0 && -across <= line * 2;
  return under || beside;
}
/** The words of a run as the eye compares them: no case, no closing colon, one space. */
function spoken(t: TextMeasure): string {
  return t.text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[:：·.]+$/, '').trim();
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
      // (The class names WHAT stands on the page: a console screen that scrolls and a desktop page the console does
      // not own are two things.)
      cls: read.root !== undefined && read.root !== '' ? `page/scrolls/${read.root}` : 'page/scrolls', kind: 'scrolls', sig: 'html', label: '',
      px: r1(Math.max(read.page[0] - read.viewport[0], read.page[1] - read.viewport[1])),
      detail: `the document is ${read.page[0]}×${read.page[1]} in a ${read.viewport[0]}×${read.viewport[1]} viewport`,
    });
  }
  if (read.wheelWith !== undefined) {
    findings.push({
      cls: `surfaces/over-wheel/${read.wheelWith}`, kind: 'over-wheel', sig: read.wheelWith, label: '', px: 0,
      detail: `«${read.wheelWith}» and the board's quick wheel stand on the screen together`,
    });
  }
  for (const t of read.texts) {
    // BENEATH A PLATE OF ANOTHER SURFACE — asked before «under another layer», which lets every such run go: two layers of
    // the screen are no defect, a small plate left hanging over somebody else's words is one («СБРОШЕННЫЕ 44» of a reveal
    // stood on the seat's corporations in the head of «Информация» — seen by an eye on a picture, 2026-12-12: the run's
    // cover shared the whole screen with it, so no class asked).
    if (!hiddenOnPurpose(t) && t.cover?.plate !== undefined && t.cover.of > 0 && t.cover.at / t.cover.of >= COVER_MIN_SHARE &&
      t.cover.shared >= LOCAL_MAX_SHARE && t.cover.passing !== true) {
      findings.push({
        cls: `text/beneath/${t.sig}/${t.cover.plate}`, kind: 'beneath', sig: t.sig, label: t.label, px: r1(Math.min(t.box[2], t.box[3])),
        detail: `«${t.text}» stands beneath ${t.cover.plate} at ${t.cover.at} of the ${t.cover.of} points asked along it — a plate of another surface`,
      });
      continue;
    }
    if (hiddenOnPurpose(t) || underAnotherLayer(t)) {
      continue;
    }
    if (t.contrast !== undefined && t.contrast < FAINT_UNDER && t.contrast >= FAINT_IS_INK) {
      findings.push({
        cls: `text/faint/${t.sig}`, kind: 'faint', sig: t.sig, label: t.label, px: 0,
        detail: `«${t.text}» is only ${t.contrast} times as light as its ground — large print asks for ${FAINT_UNDER}`,
      });
    }
    if (read.floor !== undefined && t.em !== undefined && t.em > 0 && t.em < TINY_MAX_SHARE * read.floor - 0.1) {
      findings.push({
        cls: `text/tiny/${t.sig}`, kind: 'tiny', sig: t.sig, label: t.label, px: r1(read.floor - t.em),
        detail: `«${t.text}» is painted at ${r1(t.em)} px — the couch's floor is ${r1(read.floor)}`,
      });
    } else if (read.floor !== undefined && read.unscaled !== undefined && t.em !== undefined && Math.abs(t.em - read.unscaled) < 0.1) {
      findings.push({
        cls: `text/unscaled/${t.sig}`, kind: 'unscaled', sig: t.sig, label: t.label, px: r1(read.floor - t.em),
        detail: `«${t.text}» has no size of its own: the page's ${r1(read.unscaled)} px, which did not grow with the couch's (its floor is ${r1(read.floor)})`,
      });
    }
    if (t.em !== undefined && t.em > 0 && t.line !== undefined && t.line > 0 &&
        t.box[3] >= (COLUMN_MIN_LINES - 0.5) * t.line && t.box[2] < COLUMN_MIN_EMS * t.em) {
      findings.push({
        cls: `text/column/${t.sig}`, kind: 'column', sig: t.sig, label: t.label, px: r1(COLUMN_MIN_EMS * t.em - t.box[2]),
        detail: `«${t.text}» stands ${Math.round(t.box[3] / t.line)} lines high in a column of ${r1(t.box[2])} px — ${r1(t.box[2] / t.em)} of its letters' height`,
      });
    }
    if (t.clip !== undefined && !t.scrollable) {
      // THE TOP OF A LINE IS NO INK — the first fifth of a line's box stands over the capitals and the digits (the same
      // share «outside» is asked by): a clip that takes less than that from the TOP takes no glyph. (A layout's «+2» band
      // read «cut by 6 px» on its row's edge with its pill whole — the screen census, 2026-12-08; the hand dock's pager
      // digit was accepted by hand for the same three pixels.) The bottom keeps no such share: descenders are ink. A
      // read that carries no line's height is asked as it always was.
      const o = overhang(t.box, t.clip);
      const lead = t.line === undefined ? 0 : OUTSIDE_LEADING_SHARE * t.line;
      const {px, side} = worst([o[0], o[1] > lead ? o[1] : 0, o[2], o[3]]);
      if (px > tol) {
        const kind: LayoutFindingKind = t.ellipsis ? 'ellipsis' : 'cut';
        findings.push({
          cls: `text/${kind}/${t.sig}`, kind, sig: t.sig, label: t.label, px: r1(px),
          detail: `«${t.text}» loses ${r1(px)} px on the ${side} to ${t.clipBy ?? '?'}`,
        });
        continue;
      }
    }
    // NOTHING IS PAINTED OVER A TEXT — in one tile (two layers of the screen are not this).
    if (t.cover !== undefined && t.cover.of > 0 && t.cover.at / t.cover.of >= COVER_MIN_SHARE && t.cover.shared < LOCAL_MAX_SHARE &&
      (t.cover.whole ?? 0) < COVER_WHOLE_SHARE && t.cover.passing !== true) {
      findings.push({
        // (A cover's class says WHAT covers: «the rail's digits are covered» is one name for a reason ticket that
        // stands over them for a beat by design and for a plate laid over them by a defect — as a unit's class says
        // what cuts it.)
        cls: `text/covered/${t.sig}/${t.cover.sig}`, kind: 'covered', sig: t.sig, label: t.label, px: r1(Math.min(t.box[2], t.box[3])),
        detail: `«${t.text}» stands under ${t.cover.sig} at ${t.cover.at} of the ${t.cover.of} points asked along it — two things of one tile ` +
          `(their common ancestor takes ${Math.round(t.cover.shared * 100)} % of the screen)`,
      });
    }
    // A WORD IS NEVER LAID OVER A WORD — the ink of two runs meets. (The cover above is asked at three points ALONG a run:
    // a neighbour that lies over most of it. Two neighbours that only meet at their ENDS — a line a little wider than
    // its column over the head of the next — stand over each other between those points: «Можно разыграМожно
    // разыграть» under two cards of a low queue, 2026-12-08, seen by no detector. A run the cover already named is not
    // named twice; a pair one of which is hidden on purpose, or under another layer, is not on the screen together.)
    const covered = findings.length > 0 && findings[findings.length - 1].kind === 'covered' && findings[findings.length - 1].sig === t.sig;
    if (t.over !== undefined && !covered && t.over.w > tol && t.over.h > tol && t.over.h >= OVERLAP_MIN_LINE_SHARE * t.over.line) {
      const other = read.texts[t.over.at];
      if (other === undefined || !(hiddenOnPurpose(other) || underAnotherLayer(other))) {
        findings.push({
          cls: `text/overlap/${t.sig}/${t.over.sig}`, kind: 'overlap', sig: t.sig, label: t.label, px: r1(t.over.w),
          detail: `«${t.text}» and «${t.over.text}» (${t.over.sig}) stand over each other: their inks share ${r1(t.over.w)}×${r1(t.over.h)} px`,
        });
      }
    }
    // …NOR A PLATE OVER ITS LAST LETTERS: the thing at an end of the run, in its own tile. (A run another class has named
    // for what stands over it is not named twice.)
    const last = findings.length > 0 ? findings[findings.length - 1] : undefined;
    const named = last !== undefined && last.sig === t.sig && last.label === t.label && (last.kind === 'covered' || last.kind === 'overlap');
    if (t.end !== undefined && !named && t.end.shared < LOCAL_MAX_SHARE && t.end.whole < COVER_WHOLE_SHARE) {
      findings.push({
        cls: `text/covered-end/${t.sig}/${t.end.sig}`, kind: 'covered', sig: t.sig, label: t.label, px: r1(t.box[3]),
        detail: `an end of «${t.text}» stands under ${t.end.sig} — two things of one tile (their common ancestor takes ${Math.round(t.end.shared * 100)} % of the screen)`,
      });
    }
    // NOTHING STANDS OUTSIDE ITS TILE. (Above and below, a run's box is its LINE's: the leading over and under the
    // glyphs is no ink — a digit whose line is a hair taller than its pill stands inside it. A fifth of the run's
    // height is asked of those two sides before they count.)
    // WHAT IS SEEN OF THE RUN — what its clipping ancestors leave of it. Its tile and the viewport are asked of THAT:
    // the lines a clamp holds back (a caption of a list's row, clamped to two lines) are not «outside» the tile under
    // them, they are not drawn.
    const seen: [number, number, number, number] = t.clip === undefined ? t.box : [
      Math.max(t.box[0], t.clip[0]), Math.max(t.box[1], t.clip[1]),
      Math.min(t.box[0] + t.box[2], t.clip[0] + t.clip[2]) - Math.max(t.box[0], t.clip[0]),
      Math.min(t.box[1] + t.box[3], t.clip[1] + t.clip[3]) - Math.max(t.box[1], t.clip[1]),
    ];
    if (seen[2] <= 0 || seen[3] <= 0) {
      continue;
    }
    if (t.frame !== undefined) {
      const o = overhang(seen, t.frame.box);
      // (The leading is the LINE's — asked only where the side is the run's own, not a clip's.)
      const lead = OUTSIDE_LEADING_SHARE * t.box[3];
      const {px, side} = worst([o[0], o[1] > lead ? o[1] : 0, o[2], o[3] > lead ? o[3] : 0]);
      if (px > tol) {
        findings.push({
          cls: `text/outside/${t.sig}`, kind: 'outside', sig: t.sig, label: t.label, px: r1(px),
          detail: `«${t.text}» stands ${r1(px)} px beyond the ${side} edge of the tile it is in (${t.frame.sig}), and nothing clips it`,
        });
      }
    }
    const {px, side} = worst(overhang(seen, [0, 0, read.viewport[0], read.viewport[1]]));
    if (px > tol) {
      findings.push({
        cls: `text/off-screen/${t.sig}`, kind: 'off-screen', sig: t.sig, label: t.label, px: r1(px),
        detail: `«${t.text}» stands ${r1(px)} px beyond the viewport's ${side}`,
      });
    }
  }
  for (const t of read.texts) {
    if (!hiddenOnPurpose(t) && !underAnotherLayer(t) && t.text.includes('⚠')) {
      findings.push({
        cls: `copy/warning-sign/${t.sig}`, kind: 'warning-sign', sig: t.sig, label: t.label, px: 0,
        detail: `the copy carries a warning sign: «${t.text}»`,
      });
    }
  }
  for (const t of read.texts) {
    if (t.template !== undefined && !hiddenOnPurpose(t) && !underAnotherLayer(t)) {
      findings.push({
        cls: `copy/template/${t.sig}`, kind: 'template', sig: t.sig, label: t.label, px: 0,
        detail: `the screen shows a notation of the code's: «${t.template}» in «${t.text}»`,
      });
    }
  }
  for (const t of read.texts) {
    if (t.hang !== undefined && !hiddenOnPurpose(t) && !underAnotherLayer(t)) {
      findings.push({
        cls: `text/hang/${t.sig}`, kind: 'hang', sig: t.sig, label: t.label, px: r1(t.line ?? t.box[3]),
        detail: t.hang.edge === 'end' ? `«${t.text}» leaves its «${t.hang.mark}» alone at the end of a line` : `a line opens with the «${t.hang.mark}» of the one before it: «${t.text}»`,
      });
    }
  }
  // (The same class and the same words beside each other, painted at one size — a tile the cursor has grown is read at another
  //  — and less than a line apart: two rows of a list stand a line apart at least, and a figure is no caption. A plate hung on
  //  a CARD goes by its own card: two refused corporations wear «Недостаточно M€» at the foot of their pictures, and the
  //  pictures are of two heights; a tender's certificate prints its lines under a name of its own length. And a tile under the CURSOR is lifted off its row.)
  const lifted = (t: TextMeasure): boolean => [...(read.hosts ?? []), ...(read.rings ?? []).map((r) => r.box)].some((box) => overhang(t.box, box).every((px) => px <= tol));
  const onCard = (t: TextMeasure): boolean => (read.units ?? []).some((u) => overhang(t.box, u.box).every((px) => px <= tol));
  const captions = read.texts.filter((t) => t.em !== undefined && !hiddenOnPurpose(t) && !underAnotherLayer(t) && /\p{L}{4}/u.test(t.text) && !onCard(t) && !lifted(t) && !/\bcon-tender__/.test(t.sig));
  captions.forEach((t, i) => {
    const line = t.line ?? t.box[3];
    const off = captions.slice(i + 1).find((o) => o.sig === t.sig && o.text === t.text && Math.abs(o.em! - t.em!) <= 0.02 * t.em! &&
      (o.box[0] >= t.box[0] + t.box[2] || t.box[0] >= o.box[0] + o.box[2]) &&
      Math.abs(o.box[1] - t.box[1]) > 2 * tol && Math.abs(o.box[1] - t.box[1]) < STEP_MAX_LINE_SHARE * line);
    if (off !== undefined) {
      const px = r1(Math.abs(off.box[1] - t.box[1]));
      findings.push({
        cls: `text/step/${t.sig}`, kind: 'step', sig: t.sig, label: t.label, px,
        detail: `«${t.text}» stands ${px} px off the same word beside it (${Math.round(t.box[0])},${Math.round(t.box[1])} and ${Math.round(off.box[0])},${Math.round(off.box[1])})`,
      });
    }
  });
  const phrases = read.texts.filter((t) => !hiddenOnPurpose(t) && !underAnotherLayer(t))
    .map((t) => ({t, said: spoken(t)}))
    .filter(({said}) => said.length >= ECHO_MIN_LETTERS && said.length <= ECHO_MAX_LETTERS && /\p{L}{4}/u.test(said));
  phrases.forEach(({t, said}, i) => {
    const echo = phrases.slice(i + 1).find((o) => o.t.sig !== t.sig && (o.said === said || o.said.startsWith(`${said} `)) && standTogether(t, o.t));
    if (echo !== undefined) {
      findings.push({
        cls: `text/echo/${t.sig}/${echo.t.sig}`, kind: 'echo', sig: echo.t.sig, label: echo.t.label, px: r1(echo.t.box[2]),
        detail: `«${echo.t.text}» stands against «${t.text}» and says it again`,
      });
    }
  });
  for (const t of read.touched ?? []) {
    findings.push({
      cls: `cursor/over/${t.sig}`, kind: 'cursor-over', sig: t.sig, label: t.label, px: t.px,
      detail: t.px > 0 ? `the cursor of ${t.by} lies over ${t.px} px of «${t.text}»` : `the cursor of ${t.by} stands against the letters of «${t.text}»`,
    });
  }
  for (const e of read.empties ?? []) {
    findings.push({
      cls: `frame/empty/${e.sig}`, kind: 'empty-frame', sig: e.sig, label: e.label, px: r1(e.box[3]),
      detail: `a framed band of ${e.box[2]}×${e.box[3]} at ${e.box[0]},${e.box[1]} with nothing painted in it`,
    });
  }
  for (const j of read.jutting ?? []) {
    findings.push({
      cls: `frame/out/${j.sig}/${j.column}`, kind: 'frame-out', sig: j.sig, label: j.label, px: j.px,
      detail: `a plate of ${j.box[2]}×${j.box[3]} at ${j.box[0]},${j.box[1]} stands ${j.px} px past the edge of ${j.column}`,
    });
  }
  for (const a of read.across ?? []) {
    findings.push({
      cls: `unit/across/${a.sig}/${a.plate}`, kind: 'unit-across', sig: a.sig, label: a.label, px: a.px,
      detail: `a card of ${a.box[2]}×${a.box[3]} at ${a.box[0]},${a.box[1]} lies ${a.px} px over the edge of ${a.plate}, which is not its own`,
    });
  }
  for (const c of read.crops ?? []) {
    findings.push({
      cls: `art/cropped/${c.sig}`, kind: 'cropped', sig: c.sig, label: c.label, px: r1(Math.max(c.art[0] - c.own[0], c.art[1] - c.own[1])),
      detail: `«${c.file}» of ${c.art[0]}×${c.art[1]} is painted at its own size in a box of ${c.own[0]}×${c.own[1]} at ${c.box[0]},${c.box[1]} — a corner of it shows`,
    });
  }
  for (const h of read.holes ?? []) {
    findings.push({
      cls: `art/missing/${h.sig}/${h.key}`, kind: 'missing', sig: h.sig, label: h.label, px: r1(h.box[2]),
      detail: `an icon of ${h.box[2]}×${h.box[3]} at ${h.box[0]},${h.box[1]} names «${h.key}» and paints nothing`,
    });
  }
  for (const q of read.squeezed ?? []) {
    findings.push({
      cls: `art/squeezed/${q.sig}`, kind: 'squeezed', sig: q.sig, label: q.label, px: r1(q.sheet - q.own),
      detail: `a card's face of ${q.sheet} px stands in a box of ${q.own} px at ${q.box[0]},${q.box[1]} — its print runs out of it`,
    });
  }
  for (const u of read.units ?? []) {
    const toView = overhang(u.box, [0, 0, read.viewport[0], read.viewport[1]]);
    const lost = u.lost.map((v, i) => Math.max(v, toView[i])) as [number, number, number, number];
    const {px, side} = worst(lost);
    const along = side === 'left' || side === 'right' ? u.box[2] : u.box[3];
    // (Nothing of it shown on an axis: the unit is not on the screen — parked, scrolled away — and is no cut one.)
    if (px <= Math.max(tol, UNIT_CUT_MIN_SHARE * along) || Math.max(lost[0] + lost[2] - u.box[2], lost[1] + lost[3] - u.box[3]) >= -tol) {
      continue;
    }
    const byView = toView[lost.indexOf(px)] >= px;
    const by = byView ? 'the viewport' : (u.clipBy ?? '?');
    findings.push({
      // (A unit's class says WHERE it is cut: «a corporation card is cut» is one name for a pile under its band and for
      // a plate of the bot's screen — two defects, and a ticket that holds one would hold both.)
      cls: `unit/cut/${u.sig}/${byView ? 'viewport' : (u.clipBy ?? 'unknown')}`, kind: 'unit-cut', sig: u.sig, label: u.label, px: r1(px),
      detail: `a unit of ${u.box[2]}×${u.box[3]} at ${u.box[0]},${u.box[1]} loses ${r1(px)} px (${Math.round(100 * px / along)} % of it) on the ${side} to ${by}, and nothing scrolls it back`,
    });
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
