/*
 * «СБРОШЕННЫЕ» — THE DISCARD PILE, ONE OBJECT OF THE TABLE (TR52, the owner's concept (a) of 2026-10-13).
 *
 * Before this object the console had THREE piles for one idea: the conditional draw's tray parked at 66 % / 38vh of
 * the VIEWPORT (wherever the workspace stood), the reveal's berth in the far corner of the zone it was teleported
 * into, and the hand discard's own tray (Pluto, Mars University) in the same viewport spot or a colony section's
 * corner. None of them knew its host, so the discard was «not in its place» in every host — the owner's words.
 *
 * Now there is ONE pile, and its home is the TABLE's: it hangs from the status strip right beside the HUD project
 * deck — the deck's twin. The deck is where every card of a search comes from, so a card the rules throw away
 * travels the shortest honest path (off the top of the deck, aside onto the discard), while a found card travels
 * DOWN into the host's zone. The place is the same in every host (the hand, the start, «Действия карт», the
 * colonies, over the board): the HUD never moves.
 *
 * The pile is OUT while somebody holds a LEASE on it, and every holder names itself:
 *   · `scene:<id>`   — the deck-draw scene, from the first card off the deck to the scene's end;
 *   · `reveal:<id>`  — the reveal presenting a batch that threw cards away (R3 «Сброшенные» opens its viewer OUT of
 *                      this pile — the physical origin);
 *   · `stream:<id>`  — a workspace's own arrival beat dealing the thrown-away cards («Действия карт»);
 *   · `hand-discard` — a card leaving the HAND (the shared card-discard cinematic);
 *   · `colony`       — a colony resolution that has discarded (its receipt between the cycles).
 * The last lease released closes the pile with its own phrase (it slides back under the strip); an episode's count
 * is reset only once the pile is fully closed. No lease is ever held by a timer — each is released by its owner's
 * own end, and a game switch resets the whole object.
 *
 * Module-level reactive (the shell mounts ONE `ConsoleDiscardPile`; every director reads this module).
 */
import {infoModeState} from '@/client/console/infoModeState';
import {reactive} from 'vue';
import {sessionState} from '@/client/console/session/consoleSession';

/** A plain rect (screen px) — DOMRect-compatible, test-friendly. */
export type PileRect = {left: number, top: number, width: number, height: number};

/** Where the pile's clip hangs from: its top-left corner (screen px) — the plate rests a chip lane lower. */
export type DiscardPileAnchor = {left: number, top: number};

/**
 * THE PILE IS ON THE SCREEN — out, and not set aside by «Информация» (the one screen that stands between a stage and its
 * pile). What a head line keeps at its right end — the fleets of a colony, the discard's own head — stands clear of the
 * plate then (`.con-dpile-clear`): the plate hung over «player1» and over «Плутон · Бонус колонии 2 из 2».
 */
export function discardPileStands(): boolean {
  return discardPileState.visible && !infoModeState.open && !infoModeState.closing;
}

export const discardPileState = reactive({
  /** The pile is out (some lease stands). Its leave plays when this falls. */
  visible: false,
  /** Where the plate hangs — measured when the pile opens (the HUD never moves while it is out). */
  anchor: undefined as DiscardPileAnchor | undefined,
  /** Cards that have PHYSICALLY landed on the pile in this episode — ticks on contact. */
  count: 0,
  /** Bumped on every landing — the component replays its one-shot pulse on it. */
  pulseNonce: 0,
  /** The leases standing right now, by name (read by the e2e probe and the diagnostics). */
  holders: [] as Array<string>,
  /**
   * THE SERVER'S TRUTH this episode owes the pile (P86, the owner's «СБРОШЕНО: 0»): the highest count an owner has
   * declared will lie here (`expectDiscardPileCount`). Diagnostic only (`data-discard-pile-expected`) — the count
   * itself ticks on contact and is SETTLED to it at the episode's exit.
   */
  expected: 0,
});

const leases = new Set<string>();
/** Per owner: the count the pile must read once THAT owner's cards are down (the base it saw + what it lays). */
const expectations = new Map<string, number>();
/** Dev positive control (`?dpileTruth=0`): the settle is switched off, so a lost touchdown MUST reach the sentinel. */
let truthDisabled: boolean | undefined;
function settleDisabled(): boolean {
  if (truthDisabled === undefined) {
    truthDisabled = typeof window !== 'undefined' && new URLSearchParams(window.location?.search ?? '').get('dpileTruth') === '0';
  }
  return truthDisabled;
}
let slotEl: HTMLElement | undefined;
let stackEl: HTMLElement | undefined;
let closedWaiters: Array<() => void> = [];

function syncHolders(): void {
  discardPileState.holders = [...leases].sort();
}

/**
 * THE PLATE'S HOME — UNDER the HUD deck, below the strip's chip lane: the plate's left edge is the deck pile's (the
 * two stacks stand one under the other — the deck's twin, literally), shifted left only as far as the safe right edge
 * demands; its box starts at the strip's bottom edge (the clip the plate slides out from under) and the plate itself
 * rests one CHIP LANE lower (`.con-dpile { padding-top }`): every delta chip of the strip — the deck's own «−N», which
 * pops centred under its count — lives in that lane, and the plate may never cover it. It used to stand RIGHT of
 * the deck's count, flush with the strip, and narrow when the room ran short (PL-271); once the status strip lost its
 * events counter (2026-10-13) the room right of the count was the generation cell's width alone, on every profile,
 * and the plate clamped over the very chip the scene ticks. …AND THE BOARD'S RIGHT RAIL is an edge like the viewport's:
 * a reveal over the board leaves «ДОСТИЖЕНИЯ» lit, and the plate lay on its heading and on its first milestone. Pure.
 */
export function discardPileAnchorOf(o: {
  /** The deck's own pile (`.con-deckstack__pile`) — the plate's left edge, the stack under the stack. */
  deck: PileRect | undefined,
  /** The deck's count readout (`.con-deckstack__count`) — the fallback when the pile is not measurable. */
  count: PileRect | undefined,
  /** The status strip's bottom edge. */
  stripBottom: number,
  viewportW: number,
  /** The plate's width (px) and the safe right inset (px). */
  plateW: number,
  safeRight: number,
  /** The left edge of the board's right rail while it stands on the screen. */
  railLeft?: number,
}): DiscardPileAnchor {
  const top = Math.max(0, Math.round(o.stripBottom));
  const edge = Math.min(o.viewportW, o.railLeft ?? o.viewportW) - o.safeRight;
  const from = o.deck ?? o.count;
  const left = from === undefined ? edge - o.plateW : Math.min(from.left, edge - o.plateW);
  return {left: Math.max(0, Math.round(left)), top};
}

/** The plate's natural width in rem — the LESS block authors the same number (`.con-dpile__plate`). */
export const DISCARD_PILE_PLATE_W_REM = 10.6;

/** The DOM read of the anchor (the deck, the strip, the root rem) — measured once, as the pile opens. */
export function measureDiscardPileAnchor(): DiscardPileAnchor {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return {left: 0, top: 0};
  }
  const rect = (sel: string): PileRect | undefined => {
    const el = document.querySelector<HTMLElement>(sel);
    if (el === null) {
      return undefined;
    }
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 ? {left: r.left, top: r.top, width: r.width, height: r.height} : undefined;
  };
  const rem = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 20;
  const strip = rect('.con-status');
  // (A workspace takes the rail's zone and the rail is not drawn — `.con-root--rail-replaced`: no edge there.)
  const rail = rect('.con-root:not(.con-root--rail-replaced) .con-strat');
  return discardPileAnchorOf({
    deck: rect('.con-deckstack__pile'),
    count: rect('.con-deckstack__count'),
    stripBottom: strip !== undefined ? strip.top + strip.height : 2.7 * rem,
    viewportW: window.innerWidth,
    plateW: DISCARD_PILE_PLATE_W_REM * rem,
    safeRight: 0.9 * rem,
    ...(rail !== undefined && rail.left < window.innerWidth ? {railLeft: rail.left} : {}),
  });
}

/**
 * THE BOARD'S RAIL CAME BACK UNDER A STANDING PILE (or a workspace took its zone): the home is measured again. A trade draws its cards
 * from inside the colonies, the pile comes out at the screen's edge, and then the reveal stands over the board — with the pile on the
 * rail that had just been lit again. Answers how far the plate stands from its new home (px, what the component travels).
 */
export function reseatDiscardPile(): number {
  const was = discardPileState.anchor;
  if (!discardPileState.visible || was === undefined) {
    return 0;
  }
  const at = measureDiscardPileAnchor();
  discardPileState.anchor = at;
  return was.left - at.left;
}

/**
 * OPEN — a holder takes a lease (idempotent per name). The first lease measures the home and brings the pile out;
 * a later one simply joins the standing pile (the count carries on: one episode, one pile).
 */
export function openDiscardPile(owner: string): void {
  if (leases.has(owner)) {
    return;
  }
  leases.add(owner);
  syncHolders();
  if (!discardPileState.visible) {
    discardPileState.anchor = measureDiscardPileAnchor();
    discardPileState.visible = true;
  }
}

/**
 * THE PILE SAYS THE TRUTH — half one: an owner DECLARES what its episode lays on the pile, from the server's own answer
 * (a hand discard: the names the server removed; a search: its thrown-away cards). Read at the declaration: the pile's
 * count then (what lay there before these) + `n`. The count still ticks on CONTACT (with the pulse); the declaration
 * only says what it must read once this owner is done.
 */
export function expectDiscardPileCount(owner: string, n: number): void {
  if (n <= 0) {
    return;
  }
  const target = discardPileState.count + n;
  expectations.set(owner, Math.max(expectations.get(owner) ?? 0, target));
  discardPileState.expected = Math.max(discardPileState.expected, target);
}

/**
 * THE PILE SAYS THE TRUTH — half two: the owner's episode is ending (the READ before its release, an abort of any
 * kind): the count is brought up to what the owner declared. A touchdown only makes the truth arrive WITH its
 * pulse — it never replaces it: a carry whose timeline never reached its contact (a rAF stall, the guard's timer
 * firing first, the liveness arbiter's abort) used to leave the pile reading «0» over a card the server discarded.
 */
export function settleDiscardPile(owner: string): void {
  const target = expectations.get(owner);
  if (target === undefined || settleDisabled()) {
    return;
  }
  ensureDiscardPileCount(target);
}

/** RELEASE — the holder is done. The last release closes the pile (its leave is the component's phrase). */
export function releaseDiscardPile(owner: string): void {
  if (!leases.delete(owner)) {
    return;
  }
  // THE SENTINEL (every build; red on every e2e — `consoleTest.ts`): an owner letting go of a pile that reads less
  // than it declared skipped its settle. Named, then healed in the same line — truth before story.
  const target = expectations.get(owner);
  expectations.delete(owner);
  if (target !== undefined && target > discardPileState.count) {
    // A tag of its own (an INTEGRITY family — `classify.ts`): a lost touchdown is a defect the developer receives.
    console.warn(`[discard-count] released under its count owner=${owner} expected=${target} count=${discardPileState.count}`);
    discardPileState.count = target;
  }
  syncHolders();
  if (leases.size === 0) {
    discardPileState.visible = false;
  }
}

/** Release every lease whose name starts with `prefix` and is not in `keep` (a family's sweep). */
export function releaseDiscardPileExcept(prefix: string, keep: ReadonlyArray<string>): void {
  for (const owner of [...leases]) {
    if (owner.startsWith(prefix) && !keep.includes(owner)) {
      releaseDiscardPile(owner);
    }
  }
}

export function discardPileHeldBy(owner: string): boolean {
  return leases.has(owner);
}

/** One card has PHYSICALLY landed on the pile: the count ticks and the pile answers with its pulse. */
export function landOnDiscardPile(): void {
  discardPileState.count++;
  discardPileState.pulseNonce++;
}

/**
 * The pile must say at least `n` (a reveal that presents a batch whose flights it never saw — a reload, an aborted
 * scene: the server's discards are the truth, never a smaller number). Never lowers the count.
 */
export function ensureDiscardPileCount(n: number): void {
  if (n > discardPileState.count) {
    discardPileState.count = n;
  }
}

/** The component registers the landing box and the stack (the R3 viewer's physical origin). */
export function registerDiscardPileEls(slot: HTMLElement | undefined, stack: HTMLElement | undefined): void {
  slotEl = slot;
  stackEl = stack;
}

/** The box a flying card aims at — present only while the pile is out. */
export function discardPileSlotEl(): HTMLElement | undefined {
  return discardPileState.visible ? slotEl : undefined;
}

/**
 * THE PLATE AT REST — where it STANDS once it is out, in screen px (`undefined` while the pile is in). Read off the
 * anchor and the plate's LAYOUT box, never off its painted rect: the plate slides out from under the strip, and a
 * rect read during the slide is a place it is only passing through.
 */
export function discardPilePlateBox(): PileRect | undefined {
  const anchor = discardPileState.anchor;
  if (!discardPileState.visible || anchor === undefined || typeof document === 'undefined' || typeof window === 'undefined') {
    return undefined;
  }
  // The pile's own element, read off the page — never the registered ones: who is told first that the pile came out
  // (the pile's component, or a line that asks about it) is not a contract of the reactivity.
  const plate = document.querySelector<HTMLElement>('[data-discard-pile] .con-dpile__plate') ?? undefined;
  const clip = plate?.parentElement ?? undefined;
  if (plate === undefined || clip === undefined) {
    return undefined;
  }
  const cs = window.getComputedStyle(clip);
  // The clip hangs from the anchor (its own left margin taken back by its padding); the plate rests a chip lane lower.
  const left = anchor.left + (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.paddingLeft) || 0);
  const top = anchor.top + (parseFloat(cs.paddingTop) || 0);
  return plate.offsetWidth > 0 && plate.offsetHeight > 0 ? {left, top, width: plate.offsetWidth, height: plate.offsetHeight} : undefined;
}

/**
 * HOW MUCH A CENTRED LINE DRAWS IN TO STAND CLEAR OF THE PLATE — the right padding (px) of a line whose box is `line`
 * and whose content, centred in that box, ends at `contentRight`. The plate is a fixed object of the HUD: a line of a
 * workspace that runs under it loses its tail to it (the Deck, a drawn reveal of Red Tech Convention: «ВСКРЫТО 6 ·
 * ПОЛУЧЕНО 3 · СБРОШЕНО 3 — БЕЗ МЕТОК» with the very tags it names under the plate).
 *
 * Nothing when the plate is in, stands above or below the line, or the content already ends before it. Otherwise the
 * LEAST that clears it: a centred content moves left by half of what its box loses, so the box gives up TWICE the
 * overlap — and never more than the whole of what the plate covers of the line (past that the content cannot be
 * centred clear: its own members yield in the room that is left). Pure.
 */
export function discardPileClearance(o: {line: PileRect, contentRight: number, plate: PileRect | undefined, gapPx: number}): number {
  const {line, plate} = o;
  if (plate === undefined || plate.top >= line.top + line.height || plate.top + plate.height <= line.top) {
    return 0;
  }
  const limit = plate.left - o.gapPx;
  const covered = line.left + line.width - limit;
  const overlap = o.contentRight - limit;
  if (covered <= 0 || overlap <= 0) {
    return 0;
  }
  return Math.round(Math.min(2 * overlap, covered));
}

/** The stack as painted — the fullscreen viewer of the thrown-away cards lifts out of it. */
export function discardPileStackEl(): HTMLElement | null {
  return discardPileState.visible ? stackEl ?? null : null;
}

/** The component reports: the leave has played to its end. The episode is over — the count starts afresh. */
export function noteDiscardPileClosed(): void {
  if (discardPileState.visible) {
    return; // re-opened during the leave — the same pile carries on
  }
  discardPileState.count = 0;
  discardPileState.expected = 0;
  expectations.clear();
  discardPileState.anchor = undefined;
  const waiters = closedWaiters;
  closedWaiters = [];
  waiters.forEach((w) => w());
}

/** Resolves once the pile is fully closed (immediately when it already is). Bounded by the caller. */
export function whenDiscardPileClosed(): Promise<void> {
  if (!discardPileState.visible && discardPileState.anchor === undefined) {
    return Promise.resolve();
  }
  return new Promise((resolve) => closedWaiters.push(resolve));
}

/** Full reset (tests / the game-switch boundary). */
export function resetDiscardPile(): void {
  leases.clear();
  syncHolders();
  discardPileState.visible = false;
  discardPileState.anchor = undefined;
  discardPileState.count = 0;
  discardPileState.expected = 0;
  expectations.clear();
  truthDisabled = undefined;
  discardPileState.pulseNonce = 0;
  const waiters = closedWaiters;
  closedWaiters = [];
  waiters.forEach((w) => w());
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// The ONE discard pile (its leases, its count): a game switch starts with the pile under the strip.
sessionState('discard-pile', resetDiscardPile, 330);
