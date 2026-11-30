/*
 * THE BOTTLE'S BLIND BORDER (FREEZE ZERO, stage M ③) — the defect classes whose only cause is that jsdom lays nothing
 * out. In a module of its own, with no page and no jsdom behind it: the table and its judgement are plain functions, held
 * by a plain spec (`tests/console/layoutBlindEvidence.spec.ts`). The harness applies them (`consoleBottle.ts` ·
 * `liveness()`).
 */
import {causeOf} from '@/common/diagnostics/cause';
import type {DiagLevel} from '@/common/diagnostics/DiagnosticModel';

/**
 * THE CLASSES THE BOTTLE IS BLIND TO — a defect line whose ONLY cause is that jsdom lays nothing out. Each row is a
 * wait for something MEASURABLE (a rect, a painted pose) that cannot come here and therefore ends on its bound; the
 * decision behind it goes on, a beat later than in a browser. They are reported apart (`BottleLiveness.blind`) and do
 * not fail the judgement. A row is added only with the line that asked for it — and the list IS the bottle's border:
 * what stands on it is the browser monkey's to judge.
 *
 * AN EXCUSE CARRIES ITS EVIDENCE AND DIES BY EVIDENCE (FREEZE ZERO, stage M ③): every row names the browser runs that
 * said «not there» (`evidence` — required, `tests/console/layoutBlindEvidence.spec.ts`), and the record it excuses carries
 * that evidence into the report (`dims.blind`); a row FALLS the day a browser of the same pass names its class, and its
 * share of a pass is ratcheted — both judged by `scripts/ci/blind-ledger.mjs` in the Autopilot's report job
 * (`tests/client/bottle/autopilotBlindBaseline.json`, which only falls).
 */
export type LayoutBlindRow = {
  cls: RegExp, why: string, evidence: string, unstoried?: true,
  /**
   * THE BORDER'S OWN WORDS, where the product's line says why — AN EXCUSE IS OF A REASON, NEVER OF A NAME. One class has
   * several causes: «no rect» is the border's, «the scene is gone», «not in the DOM», «under another card» are the
   * game's (issue #199 came under the very class whose «no rect» is excused). EVERY line of the class has to say these
   * words; another reason, or none, is the game's. A row without it excuses its class whole — the next to be narrowed:
   * its line has to learn to say why first.
   */
  says?: RegExp,
};

export const LAYOUT_BLIND: ReadonlyArray<LayoutBlindRow> = [
  {cls: /^wait-graph\/ceiling\/played-hero:target$/, why: '«a measurable landing slot for the card» — a 0×0 rect is no slot (`transferEndVerdict`: width ≤ 4 → empty)',
    // (A place that IS there and has no rect — never «no landing place registered», nor a seat that is not in the DOM.)
    says: / · (?:a registered place(?: with a peek)?|the arm's own seat «[^»]*» [1-9]\d* in the DOM)\) — /,
    evidence: '⚠ REAL browsers named the class with another reason, «no landing place registered» (console-sponsor-colony; CI\'s Monkey 45405220980, `d20261124:frontier-town-locked`, issue #118): the game\'s, cured (the repeat 45446791943 is clean) and not excused since · the box monkey\'s baseline, 456 walks (2026-11-14) named nothing · CI Autopilot, the browser half of 7 passes 46199406607 – 46285440233 (2026-11-28/29, ≈ 312 whole games): not once · CI E2E 46279736924 (c0db7c9fb9, 1 564 tests): not once'},
  {cls: /^animation-hold\/ceiling\/parliament-vote-landing$/, why: 'the delegates\' flight between two measured figures (`ConsoleParliamentVoteMode` `flyOwnDelegate`)',
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14) named nothing · CI Autopilot, the browser half of 7 passes 46199406607 – 46285440233 (≈ 312 whole games): not once · CI E2E 46279736924 (1 564 tests): not once'},
  // THE FIRST FULL PASS OF THE MONKEY IN THE BOTTLE (2026-11-14, 606 walks, seed `fz0`) — every row below ended a wait
  // for a MEASURED end on its ceiling, on tables where the box monkey's baseline (456 walks) named nothing.
  // ⚠ A ROW IS ADDED ONLY AFTER A REAL BROWSER SAID «not there»: two classes of that pass looked exactly as blind as
  // these (`wait-graph/ceiling/scale-step-rating:stage`, `…/card-reaction:rating-story-quiet`) and a real browser
  // named them too — they are the GAME's (the plan's worklist), and they are not rows here.
  {cls: /^wait-graph\/ceiling\/ma-price:price-end$/, why: '«the price\'s end» — the token of a milestone / award price lands on a measured cell (116 tables in the bottle, none on the box)',
    says: / · [1-9]\d* in the DOM, none painted\)/,
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14): none of the 116 tables · CI Autopilot 46199406607 – 46285440233: the bottle named it in every pass, the browser twins of those games never · CI E2E 46279736924 (1 564 tests): not once'},
  {cls: /^wait-graph\/ceiling\/played-hero:reward-place$/, why: '«a place for the reward» of a played card — a measured slot, the sibling of `played-hero:target`',
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14) named nothing · CI Autopilot 46199406607 – 46285440233: the bottle named it in every pass (5 – 14 games), the browser twins never · CI E2E 46279736924 (1 564 tests): not once'},
  // (2026-11-17 — the wait is new on main since the e2e rework's phase 4: `ConsoleStartScene.startReactorFace`. The same
  // table, the same seed, in a real browser on the box: not there.)
  {cls: /^wait-graph\/ceiling\/start:reactor-face$/, why: '«the corporation\'s face standing in the start» is a face whose rect is VISIBLE (`transferEndVerdict`) — a 0×0 rect is no face',
    // (A face of the seat or the shelf that is MOUNTED and has no rect — never one that is not there, held, buried or
    // hidden, nor one still on its way; and never in a scene that has left or yielded the screen.)
    says: /\(ConsoleStartScene: (?:seat empty; shelf (?:none|empty)|seat none; shelf empty); scene (?!unmounted;|yielded;)[\w-]+; seat shows .+?, receives nothing; arriving false\)/,
    evidence: '⚠ a REAL browser named it on 2026-11-17 (CI\'s monkey under CPU ×4, `field-start-sbp-triton`, 8 runs of 8 — closed by 27d46f1e77, 8 of 8 → 0 of 8): by the law of stage M this row falls — it leaves with the program\'s B2 (the reactor wait is its ground). Since: CI Autopilot 46199406607 – 46285440233, the browser twins of the bottle\'s games: not once'},
  // (2026-11-24 — jsdom runs NO CSS animation: the take-in-place turn's `animationend` cannot come here, and the turn
  // ends on its declared ceiling. Before that wait existed the bottle stood on such a reveal for good and said
  // nothing — the autopilot's sixth game. The whole e2e suite takes cards in place in a real browser.)
  {cls: /^wait-graph\/ceiling\/reveal:take-turn$/, why: '«the end of a card\'s take turn» is the `animationend` of a CSS animation (`con-take-turn`) — jsdom has no animation clock, the turn commits at its ceiling',
    evidence: 'the whole e2e suite takes cards in place in a real browser · CI Autopilot 46199406607 – 46285440233: the bottle named it in every pass (10 – 27 games), the browser twins never · CI E2E 46279736924 (1 564 tests): not once'},
  // (2026-11-23 — the autopilot's first whole games: the monkey's fixtures never stand on a fresh table's start, the
  // autopilot always does. The whole e2e suite walks that start in a real browser and has never named it.)
  {cls: /^invariant\/broken\/start-flight:no-source$/, why: '«the corporation is carried from its source» — the source is a measured face of the start (`transferEndVerdict`); a 0×0 rect is no source, the card is revealed in place',
    evidence: 'CI Autopilot 46199406607 – 46285440233: the bottle named it in 15 of every 24 games of every pass, the browser twins never · CI E2E 46279736924 (1 564 tests — the start in every console spec): not once'},
  // (2026-11-29 — new with the merge's one flight into its seat, fe7e1b64a8: the bottle's seed ap0:155047 on
  // fc58f5d2cf. In a real browser on the box, the build of that cure: games 3021 · 594 · 653 · 629 and the start /
  // campaign / first-action specs — 118 tests — said no `start-emerge` line at all.)
  {cls: /^invariant\/broken\/start-emerge:no-geometry$/, why: '«the card is carried into its seat» — a flight between the MEASURED face and the measured seat (`reseatCards`); a 0×0 face and a 0×0 seat are no pair, the card is seated with no flight',
    says: /\(its face 0×0, the seat 0×0: /,
    evidence: 'the box on the build of fe7e1b64a8\'s cure: games 3021 · 594 · 653 · 629 and the start / campaign / first-action specs, 118 tests — not one line · CI Autopilot 46248849748 – 46285440233: the bottle named it in every pass, the browser twins never · CI E2E 46279736924: not once'},
  {cls: /^wait-graph\/overdue\/admission:host:card-arrival$/, why: 'the arrival of a drawn card into the dock is a flight to a measured slot; the admission block that waits for it runs to its bound',
    evidence: 'the box monkey\'s baseline, 456 walks (2026-11-14) named nothing · CI Autopilot 46199406607 – 46285440233 (≈ 312 browser games): not once · CI E2E 46279736924 (1 564 tests): not once'},
  // (The bonus gain's `wait-graph/ceiling/start-bonus:visible-source` stood here until FREEZE ZERO's stage 8 — and three
  // real browsers named it, games 317 · 602 · 682: issue #161. The wait is gone; the gain is the story
  // `token:start-bonus` of the book, a MEASURED class, and this page's harness declares «no layout» (`bottlePage.ts` →
  // `setStoryWorld`). Its due's ceiling over the ends it could not see is booked BLIND in the book — and THE NET KEEPS
  // ITS LINE (a book never makes a net go quiet): that line, carrying no story, is this border's. The same due over the
  // game's OWN state — the start scene never back — carries the story the book judged, and is the bottle's to judge.)
  {cls: /^presentation-ledger\/story-due\/bonus-gain$/, unstoried: true, why: '«the ends of «Фора»\'s wave seen» — the shelf card and the rail rows are ends whose rects are VISIBLE (`transferEndVerdict`); a 0×0 rect is no end, and the gain\'s due runs out over them (its story booked blind: the record names none)',
    evidence: 'three real browsers named the old wait (games 317 · 602 · 682, issue #161) — the WAIT is gone, the story is the book\'s; this row excuses only its unstoried line · CI Autopilot 46199406607 – 46285440233 (≈ 312 browser games): not once · CI E2E 46279736924: not once'},
  // (2026-11-26 — CI's autopilot run 45761070587, games 249 – 296: the bottle named it five times, the real browser on the
  // same seeds never.)
  {cls: /^invariant\/broken\/console-start:summary-tiles-unmeasured$/, why: '«the start\'s summary tiles are measured» — a 0×0 rect is no measure',
    evidence: 'CI Autopilot 45761070587 (games 249 – 296) and 46199406607 – 46285440233: the bottle named it in 15 of every 24 games of every pass, the browser on the same seeds never · CI E2E 46279736924 (1 564 tests): not once'},
  {cls: /^wait-graph\/ceiling\/board-card-bonus:hover$/, why: '«the end of the lift rise» of the board card bonus — a GSAP rise the wait counts in painted frames (61, `ConsoleBoardCardBonusLayer.waitForHover`); the bottle\'s frames and the motion\'s clock part (one game in 48)',
    evidence: 'CI Autopilot 45313803575 (24 games) and 46199406607 – 46285440233: the bottle named it in most passes (4 – 11 games), the browser twins never · CI E2E 46279736924 (1 564 tests): not once'},
  // (2026-11-28 — the freeze gate's seed of the day, `d20261128:habitat-science-pluto2` (issues #194 / #195): the same
  // take — Habitat Science's ledger, Luna and Pluto twice, the sealed places and their turns — walked in a real browser
  // on the box (`console-draw-one-batch-sealed-ledger`, twice): not one line.)
  {cls: /^wait-graph\/ceiling\/reveal:place-standing$/, why: '«the place standing painted and still» needs the place\'s rect WIDER than 2 px across two probes (`ConsoleRevealOverlay.waitPlaceStanding`) — a 0×0 rect never stands',
    evidence: 'the box, `console-draw-one-batch-sealed-ledger` twice on the seed of the day `d20261128:habitat-science-pluto2` (issues #194 / #195): not one line · CI Autopilot 46199406607 – 46285440233 (≈ 312 browser games): not once · CI E2E 46279736924: not once'},
  {cls: /^wait-graph\/ceiling\/reveal:seal-gone$/, why: '«the break of the settlement seal» is started by the discard\'s TOUCHDOWN on the sealed place — a flight to a measured place, which a 0×0 rect never receives',
    evidence: 'the box, `console-draw-one-batch-sealed-ledger` twice on `d20261128:habitat-science-pluto2`: not one line · CI Autopilot 46199406607 – 46285440233 (≈ 312 browser games): not once · CI E2E 46279736924: not once'},
];

/**
 * IS THIS RECORD THE BORDER'S? (`lines`: the page's raw warn / error lines, as the harness keeps them — `level: text`.)
 * Its class is a row of `LAYOUT_BLIND` — and, for a row that is `unstoried`, the record
 * names no story (`dims.story`): a net's line that carries a story's tail was JUDGED by the book (its wait stood on the
 * game's own state, never on a rect) and is the bottle's to judge, whatever its class.
 */
export function layoutBlind(cls: string, dims: Readonly<Record<string, string>>, lines: ReadonlyArray<string> = []): boolean {
  return layoutBlindRow(cls, dims, lines) !== undefined;
}

/** …and the row that excuses it (its evidence travels with the record), or `undefined`. */
export function layoutBlindRow(cls: string, dims: Readonly<Record<string, string>>, lines: ReadonlyArray<string> = []): LayoutBlindRow | undefined {
  return LAYOUT_BLIND.find((row) => row.cls.test(cls) && (row.unstoried !== true || dims.story === undefined) && saysItsReason(row, cls, lines));
}

/**
 * Does EVERY line of the class say the border's own words? Judged by the raw lines and never by a record's text: the
 * journal folds a class's repeats into the first one's (`DiagJournal.ingest`), so a second cause would hide behind it.
 * No line at all is no reason, and no excuse.
 */
function saysItsReason(row: LayoutBlindRow, cls: string, lines: ReadonlyArray<string>): boolean {
  const says = row.says;
  if (says === undefined) {
    return true;
  }
  const own = lines.filter((line) => {
    const [, level, text] = /^(warn|error): ([\s\S]*)$/.exec(line) ?? [];
    return text !== undefined && causeOf(text, level as DiagLevel)?.cls === cls;
  });
  return own.length > 0 && own.every((line) => says.test(line));
}
