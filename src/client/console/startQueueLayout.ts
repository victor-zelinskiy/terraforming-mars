/*
 * @console-shared LIVE — console native stands on this file.
 *
 * «СТАРТ ПАРТИИ › ПРОЛОГИ › РОЗЫГРЫШ» — THE DEPLOYMENT AT ONE GLANCE (TRP0 · DE, 2026-10-31). Two pure readings of the
 * first screen of every game:
 *
 *  1. THE SIZE OF A QUEUE CARD IS SOLVED FROM THE BOX (S1). The queue cards stood at a fixed `0.62 × uiScale` zoom —
 *     two small cards in a column of empty glass on a 4K TV. The size is the album's law (`consoleHandAlbum`): the
 *     column's box and a ROW CAPACITY, never the hand of the moment — one to four cards share one geometry (a card that
 *     leaves never makes the rest grow), five and more stand in ONE line or in TWO — whichever holds them larger
 *     (`startQueueRowChoices`). The ceiling is the natural frame × uiScale,
 *     the floor the old short-viewport notch; the room under every card (the A pill, the reading line) is reserved, so
 *     nothing the row carries is ever clipped.
 *     ⚠ THE FLOOR IS A SIZE THE CARD HOLDS WHILE IT FITS, never a size it holds INSTEAD of fitting. On a low screen
 *     (1280 × 800, 1280 × 720) the box could not hold a floor card with its pill and its line: the card stood at the
 *     floor anyway, the line lay over the shelf «РАЗЫГРАНО» and the head cut the card's top (2026-12-03). Two things
 *     now share the deployment's height by ONE rule: the SHELF yields first (`startShelfLayout` — down to its own
 *     floor), and only then the queue card goes under its notch, exactly as far as its box asks (`QUEUE_HARD_MIN_ZOOM`
 *     is where it stops: under that a card is no longer read at all).
 *  2. THE READING UNDER EACH CARD (S2). Under every corporation / prelude of the queue ONE quiet line: the VERDICT word
 *     (`Можно разыграть` · what a waiting prelude lacks · «Сначала: <пролог>») — never a fact of the face (cost, tags,
 *     effect: the card above prints those) and never the table's answer: that stands ONCE, on the status rail, for the
 *     focused card (P79 · DI — the line under the card was a second place of one fact, with a second R3 key).
 *  3. THE LANE OF THE «ЭФФЕКТЫ» LAYER (P79 · DI). R3 on the queue's door opens the layer IN THE QUEUE'S SPACE beside
 *     the focused card — the hero stands, the panel takes the wider side of the zone (`startQueueFxLane`).
 *
 * Pure: no Vue, no DOM — `tests/console/startQueueLayout.spec.ts` (server runner).
 */
import {CardName} from '@/common/cards/CardName';
import {CARD_NATURAL_H, CARD_NATURAL_W} from '@/client/components/console/consoleHandGrid';
import type {PreludeRisk} from '@/client/console/startPreludeRisk';

/** Cards one row of the queue holds before a second row opens (the size never depends on fewer). */
export const QUEUE_ROW_CAPACITY = 4;
/** The room under a card, in root rem: the A pill hanging off the card's foot + the reading line under it. */
export const QUEUE_CARD_FOOT_REM = 4.2;
/** The room over a row, in root rem: the focus kant and the pickband riding the card's top edge. */
export const QUEUE_CARD_HEAD_REM = 0.8;
/** The gap between two rows / two cards, in root rem (`.con-start__queue-row` — `gap: .9rem`). */
export const QUEUE_GAP_REM = 0.9;
/** The share of the solved height the cards take — the rest is air, so the row never reads as wall-to-wall. */
export const QUEUE_AIR = 0.88;
/** The old fixed zoom (the pre-solver look) — the fallback before the box is measured. */
export const QUEUE_LEGACY_ZOOM = 0.62;
/** The floor (the old short-viewport notch) and the ceiling (the natural frame), both × uiScale. */
export const QUEUE_MIN_ZOOM = 0.52;
export const QUEUE_MAX_ZOOM = 1;
/** The size under which a queue card is not shrunk even by a box too low for it (× uiScale). */
export const QUEUE_HARD_MIN_ZOOM = 0.34;
/** The share of a line's exact fit a row's cards take when the floor yields to the WIDTH — the focused card stands a step larger. */
export const QUEUE_LINE_SLACK = 0.985;
/** What a second line must bring to be opened: cards larger by a fifth. */
export const QUEUE_SECOND_LINE_WORTH = 1.2;
/** THE SHELF «РАЗЫГРАНО»: its face zoom by design, and the floor it may yield to on a low screen (both × uiScale). */
export const SHELF_ZOOM = 0.42;
export const SHELF_MIN_ZOOM = 0.26;
/**
 * DEPTH STRIPS THE SHELF KEEPS ROOM FOR, from its first frame (a second Prelude under the first). The shelf arms its
 * landing place AT THE PRESS; a family that already held a card then grew by a strip, the shelf grew with it, the
 * queue's box shrank — and the card under the player's thumb was re-solved 13 % smaller in ONE frame (808 → 701 px at
 * 4K), its flying copy born over the shrunk card (the motion-continuity witness, 2026-12-03). The room is kept inside
 * the stack the shelf was drawn with: its box does not change, its card is what leaves the strip its room.
 */
export const SHELF_STRIPS_KEPT = 1;

export type StartQueueBox = {
  /** The queue's own box (`.con-start__queue` — the column minus the risk stage, which is absolute). */
  width: number;
  height: number;
  /** The width the row's OTHER blocks take (the bought projects, the campaign bonus / legacy rows) — measured. */
  othersWidth: number;
  /** How many of them stand in the row (each costs one gap). */
  others: number;
};

export type StartQueueLayout = {
  zoom: number;
  rows: number;
  cols: number;
  /** The card's rendered box at that zoom (px). */
  cardW: number;
  cardH: number;
  /** The card stands at its hard minimum: the row has no size left to give — its groups stand smaller too (the sheet's `data-queue-tight`). */
  tight: boolean;
  /** ONE LINE, AND IT HOLDS WHAT STANDS IN IT: the sheet may not break it (`data-queue-line`). A row of two, or a line past its hard minimum, wraps. */
  line: boolean;
};

/** The rows `count` cards may stand in, the first being the one a tie goes to. */
export function startQueueRowChoices(count: number): ReadonlyArray<1 | 2> {
  return Math.floor(count) <= QUEUE_ROW_CAPACITY ? [1] : [1, 2];
}

/**
 * ONE LINE OR TWO — the plan that holds the cards larger. Five cards and more always took two rows, solved for half the height each: on the couch
 * a finale's six (two corporations to merge, three preludes) stood at the hard minimum, 125 px wide in a line of their own in the middle of 1600
 * empty ones — the sheet wraps by width, and cards that small never wrapped.
 *
 * A SECOND LINE IS PAID FOR. It breaks the order the start is read in, and beside groups the row breaks where the width ends, never in halves: at 4K
 * two lines were 3.03 % larger than one, the bar stood at 3, and a campaign's second mission opened with one prelude alone under the row (2026-12-29).
 */
export function largerQueuePlan<T extends StartQueueLayout>(plans: ReadonlyArray<T>): T {
  return plans.reduce((best, plan) => plan.zoom > best.zoom * QUEUE_SECOND_LINE_WORTH ? plan : best);
}

/** Solve the queue card's zoom for `count` cards in `box`, at `remPx` px per root rem and the profile's `uiScale`, standing in `asked` rows. */
export function startQueueLayout(box: StartQueueBox, count: number, remPx: number, uiScale: number, asked?: 1 | 2): StartQueueLayout {
  const s = uiScale > 0 ? uiScale : 1;
  const n = Math.max(1, Math.floor(count));
  const rows = n <= QUEUE_ROW_CAPACITY ? 1 : asked ?? 2;
  // The width a row is solved for is its CAPACITY, never the cards of the moment (the album's law).
  const cols = rows === 1 ? Math.max(QUEUE_ROW_CAPACITY, n) : Math.ceil(n / 2);
  const gap = QUEUE_GAP_REM * remPx;
  const availW = Math.max(1, box.width - box.othersWidth - (cols - 1 + box.others) * gap);
  const availH = Math.max(1, box.height - rows * (QUEUE_CARD_FOOT_REM + QUEUE_CARD_HEAD_REM) * remPx - (rows - 1) * gap);
  // (A line of more than the capacity is solved to the last pixel of its width: the focused card's step up needs its hair of it.)
  const widthZoom = availW / (cols * CARD_NATURAL_W) * (rows === 1 && n > QUEUE_ROW_CAPACITY ? QUEUE_LINE_SLACK : 1);
  const heightZoom = (availH * QUEUE_AIR) / (rows * CARD_NATURAL_H);
  let zoom = Math.max(QUEUE_MIN_ZOOM * s, Math.min(QUEUE_MAX_ZOOM * s, widthZoom, heightZoom));
  // A BOX TOO LOW FOR THE FLOOR CARD: the card takes what the box holds (no air — the reserves are its room), down to
  // the hard minimum. A box that holds the floor card keeps every number it had.
  const fits = availH / (rows * CARD_NATURAL_H);
  if (fits < QUEUE_MIN_ZOOM * s) {
    zoom = Math.max(QUEUE_HARD_MIN_ZOOM * s, Math.min(zoom, fits));
  }
  // …AND A BOX TOO NARROW FOR IT (#373 — the Deck, a campaign's second mission with a merger: three cards beside
  // «Куплено карт» and «Наследие», 668 px of a 1075 px row before a single card). The row is a WRAPPING line: cards
  // at the floor that do not fit it fall into a second row nobody solved for — two cards' height in a box solved for
  // one, centred, its top under the journey rail (a card of 176×254 stood at y = 16). The floor yields to the width
  // as it yields to the height, by the cards OF THE MOMENT (a row's capacity is what the size is solved for while
  // the floor holds; past it the question is whether THESE cards stand in one line), with a hair of room for the
  // focused card's step up. A row that holds its cards at the floor keeps every number it had.
  // (Asked only where the FLOOR overrode the width — a row whose width binds above the floor is solved by it already.)
  if (rows === 1 && widthZoom < QUEUE_MIN_ZOOM * s) {
    const lineZoom = (box.width - box.othersWidth - (n - 1 + box.others) * gap) / (n * CARD_NATURAL_W) * QUEUE_LINE_SLACK;
    if (lineZoom < zoom) {
      zoom = Math.max(QUEUE_HARD_MIN_ZOOM * s, Math.min(zoom, lineZoom));
    }
  }
  const cardW = CARD_NATURAL_W * zoom;
  const line = rows === 1 && n * cardW + box.othersWidth + (n - 1 + box.others) * gap <= box.width + 1;
  return {zoom, rows, cols, cardW, cardH: CARD_NATURAL_H * zoom, tight: zoom <= QUEUE_HARD_MIN_ZOOM * s + 1e-9, line};
}

/**
 * THE ROW IS DECIDED ON ITS COMFORTABLE GEOMETRY AND FITTED ON THE GEOMETRY IT DECIDED.
 *
 * A tight row makes its groups smaller (the sheet's `data-queue-tight`), and a group's width is an INPUT of the very
 * solve that says «tight». Asked of whatever width the groups have at the moment, the answer undoes itself: tight →
 * the groups shrink → the same row measures roomy → not tight → the groups grow → tight. With twelve bought projects
 * on a 1080p screen the queue stood flickering between two layouts on every frame, and the hero's wait for «a still
 * slot» ran to its ceiling (the E2E gate's record, 2026-12-08).
 *
 * So «tight» is asked ONCE, of the row with its groups COMFORTABLE (`othersComfortable`) — it never reads its own
 * effect — and a row that is tight has its card fitted against the groups' TIGHT width (`othersTight`). One answer
 * from either state: a fixed point. The tight row's card may stand above its hard minimum — the room the smaller
 * groups gave is the cards'.
 */
export function startQueuePlan(
  box: {width: number, height: number, others: number, othersComfortable: number, othersTight: number},
  count: number, remPx: number, uiScale: number, rows?: 1 | 2,
): StartQueueLayout {
  const decided = startQueueLayout({width: box.width, height: box.height, others: box.others, othersWidth: box.othersComfortable}, count, remPx, uiScale, rows);
  if (!decided.tight) {
    return decided;
  }
  const fitted = startQueueLayout({width: box.width, height: box.height, others: box.others, othersWidth: box.othersTight}, count, remPx, uiScale, rows);
  return {...fitted, tight: true};
}

/** A group's mini card beside the queue's own, and the largest it stands at on a stage of its own (both × uiScale). */
export const GROUP_ZOOM = 0.34;
export const GROUP_ALONE_MAX_ZOOM = 0.62;
/** What a group's plate adds to its cards, in root rem: its two sides · its head, its foot and its line of words · the gap between two cards. */
export const GROUP_PLATE_W_REM = 2.6;
export const GROUP_PLATE_H_REM = 4.6;
export const GROUP_CARD_GAP_REM = 0.45;
/** The room kept for a plate with no cards of its own (a campaign's bonus, the tenders' compensation), in root rem. */
export const GROUP_BARE_PLATE_REM = 26;

/**
 * THE GROUPS STAND ALONE. With no corporation and no prelude left in the row, the purchase (a game without preludes), the legacy, the compensation ARE
 * the step — and stood as they stand beside the queue's cards: a plate a fifth of its stage wide, in the middle of nothing. Their cards take the
 * largest size at which every group stands in ONE line of the row; `undefined` — no larger than beside the cards, and nothing changes.
 *
 * `groups` — the cards of each group; `bare` — the plates with none.
 */
export function startGroupsAloneZoom(
  box: {width: number, height: number}, groups: ReadonlyArray<number>, bare: number, remPx: number, uiScale: number,
): number | undefined {
  const s = uiScale > 0 ? uiScale : 1;
  const plates = groups.length + bare;
  const cards = groups.reduce((sum, n) => sum + n, 0);
  const width = box.width - (Math.max(0, plates - 1) * QUEUE_GAP_REM + groups.length * GROUP_PLATE_W_REM + bare * GROUP_BARE_PLATE_REM +
    (cards - groups.length) * GROUP_CARD_GAP_REM) * remPx;
  const height = box.height * QUEUE_AIR - GROUP_PLATE_H_REM * remPx;
  const zoom = Math.min(GROUP_ALONE_MAX_ZOOM * s, height / CARD_NATURAL_H, cards > 0 ? width / (cards * CARD_NATURAL_W) : Number.POSITIVE_INFINITY);
  return zoom > GROUP_ZOOM * s ? Math.floor(zoom * 1000) / 1000 : undefined;
}

/** The height a queue of `rows` rows needs to stand at its FLOOR card with its reserves (px). */
export function startQueueFloorHeight(rows: number, remPx: number, uiScale: number): number {
  const s = uiScale > 0 ? uiScale : 1;
  const r = Math.max(1, Math.floor(rows));
  return r * (CARD_NATURAL_H * QUEUE_MIN_ZOOM * s + (QUEUE_CARD_FOOT_REM + QUEUE_CARD_HEAD_REM) * remPx) + (r - 1) * QUEUE_GAP_REM * remPx;
}

export type StartShelfBox = {
  /** The deployment's box (`.con-start__deploy` — the queue column over the shelf), px. */
  deployHeight: number;
  /** The gap between the queue column and the shelf, px. */
  gap: number;
  /** The shelf's own height that is not its card stack (its padding, its captions), px. */
  chrome: number;
  /** The natural (zoom 1) height of the shelf's card, and of one depth strip under it. */
  cardNaturalH: number;
  stripNaturalH: number;
};

export type StartShelfLayout = {
  zoom: number;
  /** The shelf YIELDED to a low screen (its zoom is under the design's). */
  tight: boolean;
};

/** The shelf's face zoom BY DESIGN: the stack it was drawn with (a card at `SHELF_ZOOM × uiScale`) holds a card and
 *  the room of `SHELF_STRIPS_KEPT` strips. */
export function shelfDesignZoom(uiScale: number, cardNaturalH: number, stripNaturalH: number): number {
  const s = uiScale > 0 ? uiScale : 1;
  return SHELF_ZOOM * s * cardNaturalH / (cardNaturalH + SHELF_STRIPS_KEPT * stripNaturalH);
}

/**
 * THE HERO SEAT OF A STAGE PANEL (the first action's, a bonus action's) — the seated card as the stage's SUBJECT:
 * `STAGE_SEAT_ZOOM × uiScale` wherever its zone holds it, never under the context size of an embedded step's seat.
 */
export const STAGE_SEAT_ZOOM = 0.92;
export const STAGE_SEAT_MIN_ZOOM = 0.42;
/** What stands in the seat's column beside its card, in rem: the gap under the caption, and the air the place's ring
 *  and shadow keep to the zone's two edges (a seat that touches its zone reads as a card cut by it). */
export const STAGE_SEAT_CHROME_REM = 1.5;

/**
 * THE STAGE'S HERO SEAT IS FITTED TO ITS ZONE. The seat was ONE size on every screen (`0.92 × uiScale` — 423 px of card
 * on the handheld layout) in a zone the deployment gives what «РАЗЫГРАНО» leaves it: where the zone was lower than the
 * card, the card stood past both of its edges and the stage's body cut it (the screen census on the handheld layout:
 * a corporation's card 22 px into the head, 2026-12-06). The design's size wherever the zone holds it — every screen
 * it was drawn for keeps it to the pixel; in a lower zone, what the zone holds.
 *
 * `zoneHeight` — the stage's zone (px); `chrome` — the seat's caption and its column's air (px).
 */
export function stageSeatZoom(zoneHeight: number, chrome: number, cardNaturalH: number, uiScale: number): number {
  const s = uiScale > 0 ? uiScale : 1;
  const design = STAGE_SEAT_ZOOM * s;
  if (!(zoneHeight > 0) || !(cardNaturalH > 0)) {
    return design;
  }
  return Math.max(STAGE_SEAT_MIN_ZOOM * s, Math.min(design, (zoneHeight - Math.max(0, chrome)) / cardNaturalH));
}

/**
 * WHICH CARDS UNDER THE TOP ONE SHOW A STRIP — `cap` of them, oldest first, as they lie. A card the start will still call from the shelf (`called`, the
 * most pressing first) comes before a newer one with nothing left to do: a card with no strip has no face to rise from (a campaign's lineage of four, 2026-12-28).
 */
export function shelfStripsShown<T>(under: ReadonlyArray<T>, cap: number, called: ReadonlyArray<T>): ReadonlyArray<T> {
  const kept = [...called.filter((card) => under.includes(card)), ...[...under].reverse()];
  const shown = new Set([...new Set(kept)].slice(0, cap));
  return under.filter((card) => shown.has(card));
}

/** The height of the shelf's stack at `zoom`, as the shelf rounds it (a card and its kept strips, each to the pixel). */
export function shelfStackHeight(zoom: number, cardNaturalH: number, stripNaturalH: number): number {
  return Math.round(cardNaturalH * zoom) + SHELF_STRIPS_KEPT * Math.round(stripNaturalH * zoom);
}

/**
 * THE SHELF «РАЗЫГРАНО» YIELDS FIRST. Its face zoom is the design's (`shelfDesignZoom`) wherever the deployment holds
 * the queue at its floor card beside it — every screen it was drawn for keeps its shelf's BOX to the pixel. On a lower
 * screen the shelf takes what is left after the queue's floor (never under `SHELF_MIN_ZOOM × uiScale`): the queue is
 * the decision the player reads, the shelf is where a card lands.
 *
 * It depends on the DEPLOYMENT's height only — never on the queue's box (which follows the shelf): one pass, no loop.
 */
export function startShelfLayout(box: StartShelfBox, queueRows: number, remPx: number, uiScale: number): StartShelfLayout {
  const s = uiScale > 0 ? uiScale : 1;
  const design = shelfDesignZoom(uiScale, box.cardNaturalH, box.stripNaturalH);
  const stack = box.cardNaturalH + SHELF_STRIPS_KEPT * box.stripNaturalH;
  const room = box.deployHeight - box.gap - startQueueFloorHeight(queueRows, remPx, uiScale) - box.chrome;
  if (room >= stack * design) {
    return {zoom: design, tight: false};
  }
  return {zoom: Math.max(SHELF_MIN_ZOOM * s, Math.min(design, room / stack)), tight: true};
}

/**
 * THE READING LINE of one queue card. `verdict` is the e2e hook's word (`data-qcard-verdict`); `text` the i18n key,
 * `params` its `${n}` values (`readingText`); `tone` the line's material. An entry with nothing to say reads `none`
 * and renders an empty line (its height stays — the row never moves).
 */
export type StartQueueReading = {
  verdict: 'playable' | 'waiting' | 'lost' | 'none';
  text: string | undefined;
  params: ReadonlyArray<string>;
  tone: 'ok' | 'wait' | 'loss' | 'quiet';
};

export type StartQueueReadingInput = {
  kind: 'corp' | 'candidate' | 'prelude';
  /** The card can be pressed right now (its prompt is live). */
  playable: boolean;
  /** A prelude's order-aware risk (`preludeRisk`), `undefined` when it can simply be played. */
  risk: PreludeRisk | undefined;
};

const NONE: StartQueueReading = {verdict: 'none', text: undefined, params: [], tone: 'quiet'};

/**
 * What one queue card's line says. A candidate (a draw / copy / merger pick) carries its own reason line already and
 * gets none; a card that cannot be pressed yet (the preludes before the corporation) says nothing. A waiting prelude
 * names WHAT it lacks — the badge on the card names the consequence — and, with exactly one prelude that would open
 * it, that prelude.
 */
export function startQueueReading(input: StartQueueReadingInput, translateCard: (name: CardName) => string): StartQueueReading {
  if (input.kind === 'candidate' || !input.playable) {
    return NONE;
  }
  const risk = input.risk;
  if (risk === undefined) {
    return {verdict: 'playable', text: 'Playable now', params: [], tone: 'ok'};
  }
  if (risk.tone === 'final') {
    return {verdict: 'lost', text: risk.title, params: [], tone: 'loss'};
  }
  if (risk.enablers.length === 1) {
    return {verdict: 'waiting', text: 'First: ${0}', params: [translateCard(risk.enablers[0])], tone: 'wait'};
  }
  return {verdict: 'waiting', text: risk.title, params: [], tone: 'wait'};
}

/** A viewport rect (`getBoundingClientRect`). */
export type QueueFxRect = {left: number, top: number, width: number, height: number};

/** The air between the hero and the panel, and between the panel and the zone's edge, in root rem. */
export const QUEUE_FX_GAP_REM = 1.6;
export const QUEUE_FX_EDGE_REM = 1;
/** Below this width (root rem) the explorer takes its narrow composition (the dossier a plate over the list — the
 *  Deck's forecast form): a dossier column of 21.5 rem beside the list left the list a few words wide. */
export const QUEUE_FX_NARROW_REM = 50;
/** Two rooms beside the hero that differ by no more than this (viewport px) are ONE room — the panel takes the door's side. */
export const QUEUE_FX_SIDE_TIE_PX = 1;

export type StartQueueFxLane = {
  /** The panel's insets inside the zone, in the zone's LOCAL px (CSS `left` / `right`). */
  left: number;
  right: number;
  side: 'left' | 'right';
  narrow: boolean;
};

/**
 * THE LANE beside the HERO (P79 · DI). The layer is a level of the same scene: the focused card — the cause the table
 * answers — stands where it stands, and the panel opens in the queue's space on the WIDER side of it (a hero at the
 * row's end leaves the room on the other side). `localScale` converts viewport px into the zone's own px (a `zoom`
 * ancestor: `offsetWidth / rect.width`). `undefined` when the zone has no width.
 */
export function startQueueFxLane(zone: QueueFxRect, hero: QueueFxRect, remPx: number, localScale = 1): StartQueueFxLane | undefined {
  if (zone.width <= 0) {
    return undefined;
  }
  const k = localScale > 0 ? localScale : 1;
  const gap = QUEUE_FX_GAP_REM * remPx;
  const edge = QUEUE_FX_EDGE_REM * remPx;
  const roomRight = zone.left + zone.width - (hero.left + hero.width);
  const roomLeft = hero.left - zone.left;
  // THE WIDER SIDE — and two rooms within a pixel of each other are the SAME room. A hero centred in its row (a queue
  // of one card) left the choice to the sub-pixel noise of its own box: 449.65247 px against 449.65253 on the Deck,
  // and the panel changed sides when the card's zoom moved by 0.7 px. A tie is the DOOR's side: the «Сработает» row
  // stands at the right end of the rail, and the panel grows out of it.
  const side = roomLeft - roomRight > QUEUE_FX_SIDE_TIE_PX ? 'left' : 'right';
  const left = side === 'right' ? (hero.left + hero.width - zone.left) * k + gap : edge;
  const right = side === 'right' ? edge : (zone.left + zone.width - hero.left) * k + gap;
  const width = zone.width * k - left - right;
  return {left: Math.round(left), right: Math.round(right), side, narrow: width < QUEUE_FX_NARROW_REM * remPx};
}
