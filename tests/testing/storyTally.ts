/**
 * THE STORY TALLY AS A HARNESS FILES IT — shared by the two harnesses that read the page's story book (FREEZE ZERO,
 * stage 8 — docs/claude/console/freeze-zero/PLAN.md § 8, «THE STORY IS TOLD»; the book is
 * `src/client/console/story/storyBook.ts`, its words `src/common/diagnostics/stories.ts`):
 *
 *   · the e2e fixture `storyGuard` (`tests/e2e/consoleTest.ts`) — every page of a test's context, every DOCUMENT of a
 *     page (a reload, a navigation: the leaving document's read is kept through the page's own storage at its
 *     `pagehide`), read off `window.__conStories()`;
 *   · the bottle (`tests/client/bottle/consoleBottle.ts` `stories()`) — every page a reload replaced, read in-process.
 *
 * WHY A TALLY AT ALL: told, cut and by design print nothing — a healthy game says no `[story]` line — so what a test's
 * pages promised and how each promise ended travels as NUMBERS beside the records (`extra.stories` of the test's
 * cause file), and `scripts/monkey-report.mjs` sums them per class per world. An untold story is ALSO a line (its own,
 * or the tail of the net that cut it) — the two channels are checked against each other.
 *
 * WHY A TEST IS RED BY ITS STORIES (`storyGuardVerdict`) — each a way a promise to the player went unaccounted:
 *   ① an untold story on a painted page (a defect-tier line naming a story — its own `[story] untold …`, or a net's
 *     line with the story's tail) that the spec did not DECLARE (`EXPECTS_UNTOLD` — a spec that degrades on purpose);
 *   ② a breach of the book — a story that never ended, a cut whose end state never landed, a story ended twice;
 *   ③ a story still open when the test ended (after the settle: a story's life is its teller's — the harness waits
 *     for the book's `open` to empty, as long as the book itself gives a story before it names it «never ended»);
 *   ④ a document whose book does not balance (`opened ≠ told + cut + design + blind + untold + open`);
 *   ⑤ an untold the book COUNTED and no line SAID — a net that ended a story and swallowed its tail: the one untold
 *     a reader of the records would never see;
 *   ⑥ a measured story booked blind on a page whose harness declared layout — only the bottle is blind.
 *
 * Pure: no page, no file, no clock — the harnesses hand it what they read.
 */
import {DiagTier} from '../../src/common/diagnostics/DiagnosticModel';
import {causeOf} from '../../src/common/diagnostics/cause';
import {
  emptyStoryCount, isStoryId, readUntoldColumn, STORY_UNTOLD_SHAPE, storyClassOf, StoryCount, StoryTally, unbalanced, UNTOLD_REASONS,
} from '../../src/common/diagnostics/stories';

/**
 * THE WALL CAP OF THE WAIT FOR A STORY OPEN AT A TEST's END. The wait ends on the BOOK's OWN WORD (`storiesSettled`):
 * every standing story ended, or NAMED by its book — whose bound counts PAINTED time and scales up with a calmer motion
 * setting (`storyBook.ts` STORY_BOUND_MS through `motionCeilingMs`): a harness that waited its own minute of the wall
 * called «open» a story the book still gave its time. This cap bounds only a page that does not paint (its book's
 * painted clock then hardly moves) — twice the book's bound, above its calmest pace (`tests/scripts/storyTally.spec.ts`).
 * A healthy page ends its stories in seconds (a flight, the presentation ledger's due): a wait on STATE that returns at
 * the first look — never a duration a test pays.
 */
export const STORY_SETTLE_MS = 120_000;

/**
 * NOTHING MORE TO WAIT FOR — every story the page's book has standing is ENDED or NAMED by the book (its `named` — the
 * bound spoke, `[story] never ended`), or WAITS FOR THE PLAYER (its `aside` — their own screen has stood over its stage all
 * along: a plate nobody opened). A read that is no book (none on the page) has nothing to wait for. The page-side
 * settle reads the same word (`consoleTest.ts` `settlePageStories`).
 */
export function storiesSettled(read: unknown): boolean {
  if (typeof read !== 'object' || read === null) {
    return true;
  }
  const book = read as {open?: Record<string, number>, named?: Record<string, number>, aside?: Record<string, number>};
  for (const [id, n] of Object.entries(book.open ?? {})) {
    if (n > (book.named?.[id] ?? 0) + (book.aside?.[id] ?? 0)) {
      return false;
    }
  }
  return true;
}

/** The page's own storage key under which a leaving document's read waits for the harness (a reload, a navigation). */
export const STORY_DOCS_KEY = 'tm_story_docs';

/**
 * A spec whose SUBJECT is an untold story (it degrades one on purpose) says so before the act:
 * `test.info().annotations.push({type: EXPECTS_UNTOLD, description: '<story>/<reason> — <why>'})`. Never a way to quiet
 * a red: a declaration names ONE class of the closed vocabulary, with its reason; anything else is refused.
 */
export const EXPECTS_UNTOLD = 'expects-untold';

/** One document's read of its book — `storyBookSnapshot()` / `window.__conStories()`, as data. */
export type StoryRead = {tally: StoryTally, open: Record<string, number>, world: {layout: boolean}, aside?: Record<string, number>};

/** A read, and whether it is the TEST's end (the document still standing when the test was over). */
export type StoryDoc = {read: StoryRead, atEnd: boolean};

/** The block a test files beside its records (`extra.stories`) — what `scripts/monkey-report.mjs` sums. */
export type StoriesFiled = {
  /** Documents whose book was read. */
  read: number,
  /** Documents of the console whose book could NOT be read (the read threw or hung, the renderer crashed, a console page had no book). */
  unread: number,
  /** Why, the first few. */
  unreadWhy: Array<string>,
  /** The documents' tallies, summed per class. */
  tally: StoryTally,
  /** Every document's standing stories at its last read, summed — conservation's own term. */
  open: Record<string, number>,
  /** …of them, the ones that stood when the TEST ended (after the settle) — less those that wait for the player (`aside`). */
  openAtEnd: Record<string, number>,
  /** What the page IS, as the HARNESS declares it (the bottle: no layout) — never what a page says of itself. */
  world: {layout: boolean},
  /** CONSERVATION, per document: the classes of a document whose book did not balance. */
  unbalanced: Array<string>,
};

/** One console line that is a story's: an untold (its own line, or a net's that names it) or a breach of the book. */
export type StoryLine = {
  /** The line's first line, as said. */
  line: string,
  /** The tier the shape table reads it at (a net's line keeps the NET's tier). */
  tier: DiagTier,
  /** The record's own class. */
  cls: string,
  /** `story/untold/<story>/<reason>` — when it names a story untold. */
  story?: string,
  /** A breach of the book itself: `story/never-ended` · `story/cut-unlanded` · `invariant/broken/story-book:…`. */
  breach?: true,
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const numbers = (value: unknown): boolean => isRecord(value) && Object.values(value).every((n) => typeof n === 'number' && Number.isFinite(n));

function isCount(value: unknown): value is StoryCount {
  if (!isRecord(value)) {
    return false;
  }
  return ['opened', 'late', 'cut', 'design', 'blind'].every((key) => typeof value[key] === 'number') && numbers(value.told) && numbers(value.untold);
}

/** A READER NEVER TRUSTS THE PAGE: only the book's snapshot shape is a read. */
export function isStoryRead(value: unknown): value is StoryRead {
  return isRecord(value) && isRecord(value.tally) && Object.values(value.tally).every(isCount) && numbers(value.open) &&
    (value.aside === undefined || numbers(value.aside)) &&
    isRecord(value.world) && typeof value.world.layout === 'boolean';
}

function addCount(into: StoryCount, row: StoryCount): void {
  into.opened += row.opened;
  into.late += row.late;
  into.cut += row.cut;
  into.design += row.design;
  into.blind += row.blind;
  for (const [witness, n] of Object.entries(row.told)) {
    into.told[witness as keyof StoryCount['told']] = (into.told[witness as keyof StoryCount['told']] ?? 0) + (n ?? 0);
  }
  for (const [column, n] of Object.entries(row.untold)) {
    into.untold[column] = (into.untold[column] ?? 0) + n;
  }
}

/**
 * THE DOCUMENTS OF ONE TEST, SUMMED. Each document is a span of its own (a reload starts a book over): its tally is
 * added, its standing stories are counted (`open` — the identity's term; a story the document took with it never
 * ends anywhere), and only the documents that stood at the test's end say what was «left open at the end».
 * Conservation is judged PER DOCUMENT: two faults that cancel in a sum are two faults.
 */
export function fileStories(docs: ReadonlyArray<StoryDoc>, unread: ReadonlyArray<string>, world: {layout: boolean}): StoriesFiled {
  const tally: StoryTally = {};
  const open: Record<string, number> = {};
  const openAtEnd: Record<string, number> = {};
  const off = new Set<string>();
  for (const {read, atEnd} of docs) {
    for (const [id, row] of Object.entries(read.tally)) {
      addCount(tally[id] ??= emptyStoryCount(), row);
    }
    for (const [id, n] of Object.entries(read.open)) {
      open[id] = (open[id] ?? 0) + n;
      const left = n - (read.aside?.[id] ?? 0);
      if (atEnd && left > 0) {
        openAtEnd[id] = (openAtEnd[id] ?? 0) + left;
      }
    }
    for (const id of unbalanced(read.tally, read.open)) {
      off.add(id);
    }
  }
  return {read: docs.length, unread: unread.length, unreadWhy: unread.slice(0, 8), tally, open, openAtEnd, world: {layout: world.layout}, unbalanced: [...off].sort()};
}

/** What a line must carry to be worth the shape table's read — a story's own tag, a net's tail, the book's invariant. */
const MAYBE_STORY = /\[story\] | — story [a-z]+:|story-book:/;

/**
 * IS THIS LINE A STORY's — read by the SAME shape table the page's journal, the hub and the harvest read
 * (`common/diagnostics/cause.ts`), never by a pattern of the harness's own.
 */
export function storyLineOf(text: string, level: 'warn' | 'error'): StoryLine | undefined {
  if (!MAYBE_STORY.test(text)) {
    return undefined;
  }
  const cause = causeOf(text, level);
  if (cause === undefined) {
    return undefined;
  }
  const story = storyClassOf(cause);
  const breach = cause.shape === 'story/never-ended' || cause.shape === 'story/cut-unlanded' || cause.cls.startsWith('invariant/broken/story-book:');
  if (story === undefined && !breach) {
    return undefined;
  }
  return {line: text.split('\n')[0].slice(0, 600), tier: cause.tier, cls: cause.cls, ...(story !== undefined ? {story} : {}), ...(breach ? {breach: true as const} : {})};
}

/**
 * THE SPEC's OWN DECLARATIONS (`EXPECTS_UNTOLD`): `<story>/<reason> — <why>` — the story a word of the closed
 * vocabulary, the reason one of the closed list, and a why. What does not read so is REFUSED (said, and red).
 */
export function declaredUntold(annotations: ReadonlyArray<{type: string, description?: string}>): {declared: Set<string>, refused: Array<string>} {
  const declared = new Set<string>();
  const refused: Array<string> = [];
  for (const annotation of annotations) {
    if (annotation.type !== EXPECTS_UNTOLD) {
      continue;
    }
    const description = annotation.description ?? '';
    const m = /^(\S+)\/([a-z-]+) — (\S.*)$/.exec(description);
    if (m === null || !isStoryId(m[1]) || !(UNTOLD_REASONS as ReadonlyArray<string>).includes(m[2])) {
      refused.push(description);
      continue;
    }
    declared.add(`${STORY_UNTOLD_SHAPE}/${m[1]}/${m[2]}`);
  }
  return {declared, refused};
}

/** The untold ends of a tally, by story class (every page — what the book COUNTED). */
function untoldByClass(tally: StoryTally): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, row] of Object.entries(tally)) {
    for (const [column, n] of Object.entries(row.untold)) {
      const read = readUntoldColumn(column);
      if (read !== undefined && n > 0) {
        const cls = `${STORY_UNTOLD_SHAPE}/${id}/${read.reason}`;
        out.set(cls, (out.get(cls) ?? 0) + n);
      }
    }
  }
  return out;
}

/** WHY A TEST IS RED BY ITS STORIES — the six of this module's header (a refused declaration first); `[]` for a test that kept every promise. */
export function storyGuardVerdict(filed: StoriesFiled, lines: ReadonlyArray<StoryLine>, declared: ReadonlySet<string>, refused: ReadonlyArray<string> = []): Array<string> {
  const reasons: Array<string> = [];
  for (const description of refused) {
    reasons.push(`a declaration that names no story class — «${description}» (${EXPECTS_UNTOLD}: \`<story>/<reason> — <why>\`)`);
  }
  for (const line of lines) {
    if (line.story !== undefined && line.tier === 'defect' && line.breach !== true && !declared.has(line.story)) {
      reasons.push(`untold on a painted page, undeclared — ${line.line}`);
    }
  }
  for (const line of lines) {
    if (line.breach === true) {
      reasons.push(`the book broke — ${line.line}`);
    }
  }
  for (const [id, n] of Object.entries(filed.openAtEnd).sort((a, b) => a[0].localeCompare(b[0]))) {
    reasons.push(`left open at the end of the test — ${id} ×${n}`);
  }
  for (const id of filed.unbalanced) {
    reasons.push(`the book does not balance — ${id}: opened is not told + cut + design + blind + untold + open`);
  }
  const said = new Map<string, number>();
  for (const line of lines) {
    if (line.story !== undefined) {
      said.set(line.story, (said.get(line.story) ?? 0) + 1);
    }
  }
  for (const [cls, counted] of [...untoldByClass(filed.tally)].sort((a, b) => a[0].localeCompare(b[0]))) {
    const lineCount = said.get(cls) ?? 0;
    if (counted > lineCount) {
      reasons.push(`untold and said by no line — ${cls}: the book counted ${counted}, the lines said ${lineCount}`);
    }
  }
  // (A page with layout that books a measured story blind hides every untold of that class: the world was declared wrong.)
  if (filed.world.layout) {
    for (const [id, row] of Object.entries(filed.tally).sort((a, b) => a[0].localeCompare(b[0]))) {
      if (row.blind > 0) {
        reasons.push(`booked blind on a page that has layout — ${id} ×${row.blind} (only the bottle is blind: its harness says so)`);
      }
    }
  }
  return reasons;
}
