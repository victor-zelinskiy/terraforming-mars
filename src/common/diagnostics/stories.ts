/*
 * THE STORY BOOK's WORDS — one closed vocabulary and one line grammar, for every reader of a story's end.
 *
 * A STORY is a presentation the product PROMISED the player: a token that flies from the card that paid it to the
 * rail, a card dealt out of the deck, a tile landing, a surface unfolding out of the one before it. Until FREEZE ZERO's
 * stage 8 (`docs/claude/console/freeze-zero/PLAN.md` § 8, «THE STORY IS TOLD») a story that was not told reached
 * nobody: its line was a NOTE of its module (`classify.ts` — never a class, never a tier, never an event), or stood
 * behind a build flag and was compiled out of every measured build. The opening's bonus gain is the field's own case
 * (issue #161; CI's browser games 317 · 602 · 682): the rail's rows jumped with their `+N` chips, no token left the
 * card, and the one line said named a wait — never the story, never why, never what the player was shown instead.
 *
 * A story ends EXACTLY ONCE, as one of five (`client/console/story/storyBook.ts` is the book; this file is its words):
 *
 *   told      — it was shown as promised, and a WITNESS says so (`WitnessKind`)             no line     counted
 *   cut       — the PLAYER ended it early (`PlayerCut`), and its end state landed           no line     counted
 *   design    — no story is owed in this mode (`DesignMode` — a setting of the player's)    no line     counted
 *   UNTOLD    — it was promised and not told: WHY (`UntoldReason`) and what the player was  THE LINE    counted per
 *               shown INSTEAD (`StoryInstead`)                                                          `<reason>@<page>`
 *   blind     — a measured story on a page that has no layout (the bottle): not judged      no line     counted
 *
 * THE LINE — `[story] untold <story> — <reason>, shown <instead> — <what>`: family `story`, kind `integrity`, class
 * `story/untold/<story>/<reason>`, a DEFECT IN EVERY BUILD (`shapes.ts`). It is `planned` only by a proof the BOOK wrote
 * into it — `(planned: …)`: the page did not paint the story's window, the player kept its stage covered — never by a
 * word of the teller's (diagnostics law 23).
 *
 * THE TAIL — a NET that ends what a story was waiting on (a ceiling wait, a hold's ceiling, the ledger's due) prints
 * ITS OWN line, as it always did, with ` — story <story> untold <reason>, shown <instead>` appended before that line's
 * own `(planned: …)`. One incident is ONE record: the net keeps its family, its class and its issue (a hold's ceiling
 * is a freeze signal first, and the journal has already filed it by the time a story could speak — `journal.ts`
 * `echoTarget` folds an echo only into a record that stands). The story is that record's SECOND KEY: `storyClassOf`.
 *
 * What breaks the book is named, a defect in both worlds: a story whose teller never said how it ended
 * (`[story] never ended <story> — …`), a cut whose end state had not landed a painted frame later
 * (`[story] cut unlanded <story> — …`), and a story ended a second time (`[invariant] story-book:ended-twice:<story>`).
 *
 * Pure: the page, the hub, the e2e harvest, the report and the guards read it. It imports nothing — `shapes.ts` reads
 * the tail through it, and `cause.ts` reads `shapes.ts`.
 */

/** The family is the id's own prefix — a reader needs no registry to group by it. */
export const STORY_FAMILIES = ['token', 'card', 'tile', 'scale', 'figure', 'surface', 'scene'] as const;
export type StoryFamily = (typeof STORY_FAMILIES)[number];

/**
 * `<family>:<kebab-name>` — FIXED words, the literal of ONE `declareStory(…)` beside its teller (diagnostics law 24: a
 * class's words are names of the code). No digit, no capital, no run number: the id is a word of the cause class as it
 * stands (`cause.ts` `causePart` would print a digit as `N`), so a finding greps the very literal.
 */
export type StoryId = `${StoryFamily}:${string}`;

const STORY_ID = new RegExp(`^(?:${STORY_FAMILIES.join('|')}):[a-z]+(?:-[a-z]+)*$`);
/**
 * The longest id: a class key keeps 60 characters of one word (`cause.ts` `causePart`), and the invariant of a story
 * ended twice carries the id behind its own words (`story-book:ended-twice:<story>`).
 */
export const STORY_ID_MAX = 36;

export function isStoryId(id: string): id is StoryId {
  return id.length <= STORY_ID_MAX && STORY_ID.test(id);
}

export function storyFamilyOf(id: string): StoryFamily | undefined {
  return isStoryId(id) ? id.slice(0, id.indexOf(':')) as StoryFamily : undefined;
}

/** WHY a story was not told. Closed: a twelfth is a diff of this list, of the shape row's reader and of the report's legend. */
export const UNTOLD_REASONS = [
  /** The object it leaves from is not on screen (not mounted, gone at the birth, an origin too old to believe). */
  'no-source',
  /** The object it lands on is not on screen. */
  'no-destination',
  /** The end exists and has no usable measure (0×0, no stage layer, a pose that never settled). */
  'not-measured',
  /** The end exists and is not VISIBLE (covered · faded · leaving — the law of visible ends): it was not flown. */
  'covered',
  /** The promise is not the applied view («not shown as promised»). */
  'mismatch',
  /** Another motion of the PRODUCT killed it mid-way (never the player's press — that is a cut). */
  'interrupted',
  /** It flew and did not end on its painted end: absorbed in the air, painted under a cover — its end sentinel spoke. */
  'unlanded',
  /** A wait for its condition ended on its ceiling / its due. */
  'ceiling',
  /** A `guarantee` came due by its TIMER and finished it. */
  'safety',
  /** The surface / scope that hosts it was ended by the PRODUCT before its teller said how it ended. */
  'host-gone',
  /** A newer story of the same subject, or an automatic screen transition, took its stage while it was owed or telling. */
  'superseded',
] as const;
export type UntoldReason = (typeof UNTOLD_REASONS)[number];

/**
 * THE REASONS A PAGE WITH NO LAYOUT PRODUCES BY ITSELF (jsdom: every rect 0×0, no animation clock — the bottle). For
 * a class that needs layout to be told (`measured`) they are not judged there: the story is booked `blind`, a number
 * the report prints, never a zero. What such a page still judges is everything that is data: `mismatch`,
 * `interrupted`, `host-gone`, `superseded`, every cut, every design, and that every story opened is ended.
 * `ceiling` and `safety` are of this list only as the end of a wait for a MEASURED end (a rect, a painted pose): a net
 * whose wait stood on the game's own state says so (`storyBook.ts` `StoryWaitedOn` — `logical`), and that end is judged
 * in every world.
 */
export const LAYOUT_REASONS: ReadonlySet<UntoldReason> = new Set<UntoldReason>([
  'no-source', 'no-destination', 'not-measured', 'covered', 'unlanded', 'ceiling', 'safety',
]);

/** WHAT THE PLAYER WAS SHOWN INSTEAD. Closed — the typed «instead» of every teller and every net. */
export const STORY_INSTEADS = [
  /** The number changed with nothing arriving on it. */
  'ticked',
  /** The object stood at its end with no travel (a teleport, «in place»). */
  'appeared',
  /** It jumped to its end state mid-motion. */
  'snapped',
  /** A plain fade where a designed motion was promised. */
  'faded',
  /** A `v-if` swap: no motion at all. */
  'blinked',
  /** Told from a substitute end (a made-up point, the satellite, the plate). */
  'synthetic',
  /** Handed to the ordinary presentation (the standalone reveal, the feed's card). */
  'plain-road',
  /** Nothing was shown of it at all. */
  'nothing',
] as const;
export type StoryInstead = (typeof STORY_INSTEADS)[number];

/**
 * The PLAYER ended it early. Closed. `left` — the game screen itself left under it. `look` — they opened a look over it (a card
 * read full-screen, a seat's dossier, a workspace of their own), and it stood there for the whole of the story's time: the number is true
 * when they come back, and nothing is replayed (the owner, 2026-12-26). `alert` — a system message stood over the whole interface (the network
 * lost, an answer refused): they read it and dismiss it, and the number is true when it goes.
 */
export const PLAYER_CUTS = ['hurry', 'back', 'collapse', 'look', 'alert', 'left'] as const;
export type PlayerCut = (typeof PLAYER_CUTS)[number];

/** No story is owed in this mode. Closed — two members, both a setting of the player's. */
export const DESIGN_MODES = ['reduced-motion', 'fx-lite'] as const;
export type DesignMode = (typeof DESIGN_MODES)[number];

/**
 * WHAT MAKES A STORY «TOLD». `touchdown` — every unit ended on its painted, measured end; `frames` — its motion
 * completed by itself over painted frames; `sequence` — its declared beats ran, in order; `edge` — its owner's word
 * alone: no witness, counted apart, never part of a flight's exit number.
 */
export const WITNESS_KINDS = ['touchdown', 'frames', 'sequence', 'edge'] as const;
export type WitnessKind = (typeof WITNESS_KINDS)[number];

/**
 * THE PAGE A STORY ENDED ON — read once, at its end, over the story's own window. `painted` and `blocked` (starved by
 * our OWN script) are a DEFECT; `starved` · `hidden` (the world took the frames) and `cover` (the player kept its
 * stage covered for its whole owed life) are `planned`, each in its own column; `blind` is not judged.
 */
export const STORY_PAGES = ['painted', 'blocked', 'starved', 'hidden', 'cover', 'blind'] as const;
export type StoryPage = (typeof STORY_PAGES)[number];

// ── the tally ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * ONE CLASS's COUNT. Told, cut and by design print nothing — a healthy game says no `[story]` line — so they travel as
 * numbers beside the lines: the page's tally, read by the harness at a test's end and by the bottle in-process.
 */
export type StoryCount = {
  /** Stories opened (a re-promise under one key while the story is owed is the SAME story). */
  opened: number,
  /** Told, by the witness that said so. */
  told: Partial<Record<WitnessKind, number>>,
  /** …of which the telling was finished by a catch-up (a told that is ALSO late — never a second end). */
  late: number,
  cut: number,
  design: number,
  /** A measured story on a page with no layout: not judged — said, never read as zero. */
  blind: number,
  /** `<reason>@<page>` → n (`untoldColumn`). */
  untold: Record<string, number>,
};
/** Story id → its count. */
export type StoryTally = Record<string, StoryCount>;

export function emptyStoryCount(): StoryCount {
  return {opened: 0, told: {}, late: 0, cut: 0, design: 0, blind: 0, untold: {}};
}

/** The column of an untold end: `ceiling@painted`. */
export function untoldColumn(reason: UntoldReason, page: StoryPage): string {
  return `${reason}@${page}`;
}

export function readUntoldColumn(column: string): {reason: UntoldReason, page: StoryPage} | undefined {
  const [reason, page, ...rest] = column.split('@');
  if (rest.length > 0 || !(UNTOLD_REASONS as ReadonlyArray<string>).includes(reason) || !(STORY_PAGES as ReadonlyArray<string>).includes(page)) {
    return undefined;
  }
  return {reason: reason as UntoldReason, page: page as StoryPage};
}

function sum(row: Readonly<Record<string, number | undefined>>): number {
  let total = 0;
  for (const n of Object.values(row)) {
    total += n ?? 0;
  }
  return total;
}

/** How many stories of a class have ENDED: told + cut + design + blind + untold. */
export function storyEnds(count: StoryCount): number {
  return sum(count.told) + count.cut + count.design + count.blind + sum(count.untold);
}

/**
 * THE FIELD COUNTS (stage 8, slice 2): a page's stories reach the session's ledger as DELTAS on its minute's pulse
 * (`protocol.ts` `pulse.stories` → `sessionLedger.ts` `ledgerStories` → `diag trend`), so told stories — which print
 * nothing — give the field its denominator. `delta` is added into `into`; a class past `maxClasses` folds into `…other`.
 */
export function addStoryTally(into: StoryTally, delta: Readonly<StoryTally>, maxClasses: number = Infinity): void {
  for (const [id, d] of Object.entries(delta)) {
    const key = into[id] === undefined && Object.keys(into).length >= maxClasses ? '…other' : id;
    const row = (into[key] ??= emptyStoryCount());
    row.opened += d.opened;
    row.late += d.late;
    row.cut += d.cut;
    row.design += d.design;
    row.blind += d.blind;
    for (const [by, n] of Object.entries(d.told) as Array<[WitnessKind, number | undefined]>) {
      row.told[by] = (row.told[by] ?? 0) + (n ?? 0);
    }
    for (const [column, n] of Object.entries(d.untold)) {
      row.untold[column] = (row.untold[column] ?? 0) + n;
    }
  }
}

/**
 * A TALLY READ FROM A MESSAGE — the page's pulse is untrusted input to the hub: every id a story id, every number a
 * whole count ≥ 0, every column a known one; anything else is dropped. `undefined` when nothing readable remains.
 */
export function readStoryTally(value: unknown): StoryTally | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const count = (n: unknown): number => (typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : 0);
  const out: StoryTally = {};
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isStoryId(id) || typeof raw !== 'object' || raw === null) {
      continue;
    }
    const r = raw as Record<string, unknown>;
    const row = emptyStoryCount();
    row.opened = count(r.opened);
    row.late = count(r.late);
    row.cut = count(r.cut);
    row.design = count(r.design);
    row.blind = count(r.blind);
    for (const by of WITNESS_KINDS) {
      const n = count((r.told as Record<string, unknown> | undefined)?.[by]);
      if (n > 0) {
        row.told[by] = n;
      }
    }
    for (const [column, n] of Object.entries((r.untold as Record<string, unknown> | undefined) ?? {})) {
      if (readUntoldColumn(column) !== undefined && count(n) > 0) {
        row.untold[column] = count(n);
      }
    }
    if (row.opened + storyEnds(row) > 0) {
      out[id] = row;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * CONSERVATION — every story opened is ended, or stands open: the ids whose `opened` is not
 * `told + cut + design + blind + Σ untold + open[id]`. Empty on a healthy page at every instant.
 */
export function unbalanced(tally: Readonly<StoryTally>, open: Readonly<Record<string, number>>): Array<string> {
  const out: Array<string> = [];
  for (const id of new Set([...Object.keys(tally), ...Object.keys(open)])) {
    const count = tally[id];
    if ((count?.opened ?? 0) !== (count === undefined ? 0 : storyEnds(count)) + (open[id] ?? 0)) {
      out.push(id);
    }
  }
  return out.sort();
}

// ── the lines ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** The shape a story's own untold line reads as (`shapes.ts`) — the head of the story class. */
export const STORY_UNTOLD_SHAPE = 'story/untold';

/** One line, and nothing in it that a reader of the line's end would take for the book's verdict. */
function words(text: string): string {
  // (A teller's sentence cannot say «planned»: that is the book's proof alone — diagnostics law 23.)
  return text.replace(/\s*[\r\n]+\s*/g, ' ').replace(/\(planned:/g, '(planned —').trim();
}

/**
 * THE BOOK'S OWN LINE — its body, without the tag: `untold <story> — <reason>, shown <instead> — <what>`, and
 * ` (planned: <said>)` when the book proved the page did not paint the story's window or the player kept its stage
 * covered. (No parenthesis may stand inside `planned`: its reader takes the first closing one for the end.)
 */
export function storyLine(id: StoryId, reason: UntoldReason, shown: StoryInstead, what: string, planned?: string): string {
  const said = words(what);
  return `untold ${id} — ${reason}, shown ${shown}${said === '' ? '' : ` — ${said}`}` +
    (planned === undefined ? '' : ` (planned: ${words(planned).replace(/[()]/g, '')})`);
}

/** THE BOOK'S BOUND SPOKE: a story stood `paintedMs` of painted time and its teller never said how it ended. */
export function storyNeverEndedLine(id: StoryId, paintedMs: number, telling: boolean): string {
  return `never ended ${id} — opened ${Math.round(paintedMs / 1000)} s of painted time ago, telling: ${telling ? 'yes' : 'no'} — ` +
    'its teller never said how it ended; nothing was released';
}

/** A CUT WHOSE END STATE HAD NOT LANDED a painted frame later: the player ended the story and still saw its lie. */
export function storyCutUnlandedLine(id: StoryId, by: PlayerCut, shown: StoryInstead, what: string): string {
  const said = words(what);
  return `cut unlanded ${id} — ${by}, shown ${shown}${said === '' ? '' : ` — ${said}`}`;
}

/** THE TAIL a NET appends to its own line — before that line's `(planned: …)`. */
export function storyTail(id: StoryId, reason: UntoldReason, shown: StoryInstead): string {
  return ` — story ${id} untold ${reason}, shown ${shown}`;
}

const STORY_TAIL = / — story ([a-z]+:[a-z]+(?:-[a-z]+)*) untold ([a-z]+(?:-[a-z]+)*), shown ([a-z]+(?:-[a-z]+)*)(?![a-z-])/;

/**
 * …and its reader, applied by `shapeOf` to a line of ANY family. A sentence that only speaks of a story names none —
 * and neither does a tail whose words are not the closed vocabulary's: a reader would key a story class by them.
 */
export function storyTailOf(body: string): {story: StoryId, reason: UntoldReason, shown: StoryInstead} | undefined {
  const m = STORY_TAIL.exec(body);
  if (m === null || !isStoryId(m[1]) || !(UNTOLD_REASONS as ReadonlyArray<string>).includes(m[2]) || !(STORY_INSTEADS as ReadonlyArray<string>).includes(m[3])) {
    return undefined;
  }
  return {story: m[1], reason: m[2] as UntoldReason, shown: m[3] as StoryInstead};
}

/**
 * THE STORY CLASS OF A RECORD — `story/untold/<story>/<reason>`: a `[story] untold …` line's own class, or the story a
 * net's line names in its tail (that record keeps its own class; this is its second key). `undefined` for a record
 * that names no story untold. The gate, `diag class` and the trend key on it.
 */
export function storyClassOf(cause: {cls: string, shape: string, dims: Readonly<Record<string, string>>}): string | undefined {
  if (cause.shape === STORY_UNTOLD_SHAPE) {
    return cause.cls;
  }
  const story = cause.dims.story ?? '';
  const reason = cause.dims.untold ?? '';
  return story === '' || reason === '' ? undefined : `${STORY_UNTOLD_SHAPE}/${story}/${reason}`;
}
