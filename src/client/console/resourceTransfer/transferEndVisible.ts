/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE ENDS OF A FLIGHT ARE VISIBLE (the polish remediation iteration № 1,
 * 2026-10-11 — `.claude/rules/console-ui.md` § THE ENDS OF A FLIGHT ARE VISIBLE;
 * the owner's law `polish-quality-no-regressions`).
 *
 * «Измерим» ≠ «видим». The transfer framework used to take the FIRST
 * MEASURABLE element of an anchor ladder as a token's source or destination —
 * and a measurable rect is not a painted one: the ДОП. РЕСУРСЫ satellite keeps
 * its box UNDER a band surface's opaque glass (PL-137; it is `pointer-events:
 * none`, so even a hit test never names it), a leaving surface still measures
 * while it fades, a `v-show`-hidden section measures zero. A token born on or
 * flown into such an end is a token the player sees come from — or go to —
 * NOTHING (the owner's TV, 2026-10-10: «ресурс летит из пустоты», «карта
 * исчезает до того, как ресурс начинает лететь»).
 *
 * ONE verdict for both ends: a non-zero box, no `visibility: hidden` /
 * `display: none` up the chain, an effective opacity of at least a half, the
 * centre inside the viewport, and NOT COVERED BY PAINT — the topmost
 * hit-testable element at the centre either belongs to the element (or the
 * element to it), or is not a band surface (`.con-ws`) foreign to it. The one
 * caveat is the hit test's own: an element that is `pointer-events: none`
 * never comes back from it, so for such an element the question is «what IS
 * painted there» — a foreign `.con-ws` means covered, anything else (the
 * board, the shell) means the element paints on top of it.
 *
 * An end that fails the verdict is NOT a flight end: the ladder goes on to the
 * next candidate, and with none left the transfer DEGRADES HONESTLY (its
 * counter ticks with its delta chip — `noteCardResourceLanding` / `onArrive`)
 * and names the reason in the trail. Pure DOM, no Vue — unit-tested under jsdom
 * (`tests/client/console/transferEndVisible.spec.ts`).
 */

export type TransferEndVerdict =
  | {visible: true}
  | {visible: false, why: 'unmounted' | 'empty' | 'hidden' | 'faded' | 'leaving' | 'off-screen' | 'covered', by?: string};

/** The opacity below which an end is a ghost, not a place (a leaving surface mid-fade). */
export const TRANSFER_END_MIN_OPACITY = 0.5;

/** What a degrade says of an end no selector of its ladder found: the place itself was not in the document (#512 — silence read as «hidden by nothing»). */
export const PLACE_NOT_MOUNTED = 'no element of the place is mounted';

/**
 * Do a degrade's words say the place is NOT IN THE DOCUMENT — nothing of it mounted, or the very element handed taken out? A fact a page with no layout knows
 * as well as a browser (#515), where a box that is empty, hidden or covered is the layout's.
 */
export function saysNotInDocument(detail: string | undefined): boolean {
  return detail === PLACE_NOT_MOUNTED || (detail !== undefined && detail !== '' && detail.split('; ').every((end) => end.endsWith('(unmounted)')));
}

/**
 * THE FULL-SCREEN OVERLAYS — scenes the player calls up OVER the whole frame, standing above the flight layer by
 * contract: the card viewer's veil, the system menu, the legacy card zoom, and the MarsBot TURN REVIEW («Разбор хода»,
 * a body-level full cover — FLAKE ZERO, `console-notification-bonus-attack`: the review raised from the live card by
 * an X-hold, and an M€ token of the bot's attack was born under `.mbr__chains`, painted under the review's panel).
 * ONE list for every question asked of them: an end under one is covered, an end inside one is no flight end, a bare
 * point under one is covered, and a token under one is under a scene that took the screen — not a paint defect.
 * …and the SYSTEM ALERT (`.con-alert` — «Ошибка сети», the server's refusal, z 12 900 over the flight layer, its
 * backdrop the whole frame): not called up by the player but by the wire, and it takes the screen all the same. The
 * box's autopilot on `fa37325692`, game 2805 (a storm game): the alert rose over tokens in flight and they were named
 * «painted under div.con-alert__backdrop» — a scene that took the screen, not a hull surface the token should cross.
 */
// …and the ON-SCREEN KEYBOARD over the system menu's own report (the player's comment, raised inside a game), the pad's
// LEGEND and the stranded question's last resort: the autopilot's looks of 2026-12-12 (games 251032 · 251038) wrote a
// comment while the others moved — «token painted under div.cm-vk-overlay». The list is held to the z map by
// construction: every surface that takes the whole frame above the flight layer stands here or says why it need not
// (`flightLayerZOrder.spec`).
export const FULLSCREEN_OVERLAYS = '.con-zoom-veil, .con-sys, .card-zoom-container, .con-bot-review, .con-alert, .cm-vk-overlay, .gp-legend, .con-stranded';

/**
 * What COVERS an end: a band surface — and a FULL-SCREEN overlay standing over the whole frame (ledger HC, the monkey's
 * day2 finding on `parliament-aquifer-enact`: X opened the card viewer mid-payout and an animal token for Fish was born
 * UNDER its veil). The viewer and the system menu stand above the flight layer by contract; an end under them is not
 * painted for the eye, so the flight degrades to its counter's tick instead of a token nobody can see.
 */
/**
 * …AND THE ANNOUNCE PLATE (`.con-mandatory` — «у вас есть решение»): a small plate, not a scene, but it stands ABOVE the
 * flight layer by the z map (11962 over 11715 — «a nose above the banner chips») for as long as the question waits. An
 * end under it is not painted for the eye either, and a token born there pops under the plate and flies out from
 * behind it: the real-browser monkey's seed of the day, 2026-11-23 (`d20261123:venus-bonus-final-crowd`, issues
 * #103 / #104) — «[transfer] token painted under span.con-mandatory__open at the birth — stock:rating». The end's
 * verdict did not know the plate (a band surface or a full-screen scene were its only covers), so the flight was born
 * and the paint's own sentinel named it. Covered by the plate, a flight degrades as under any cover: to its counter's
 * tick, or to the next place of its ladder.
 */
const PLATES_OVER_THE_FLIGHT = '.con-mandatory';
const COVERING_SURFACES = `.con-ws, ${PLATES_OVER_THE_FLIGHT}, ${FULLSCREEN_OVERLAYS}`;

/**
 * COVERED BY PAINT means by PAINT — ONE law for every judge of a cover: an end's verdict (`transferEndVerdict`), a bare
 * point's (`fullscreenCoverAt` — the birth frame's question), the paint sentinel's (`tokenPaintedUnder`). A surface that
 * still answers the hit test but is faded below the half covers nothing the eye can see.
 */
export function paintsOver(surface: Element): boolean {
  return effectiveOpacity(surface) >= TRANSFER_END_MIN_OPACITY;
}

/**
 * A BARE POINT under a full-screen overlay (the card viewer's veil, the system menu) — the one cover a point can be
 * judged by without knowing its object: such an overlay stands over the WHOLE frame (ledger HC, the monkey's day2
 * table). The name of the overlay, or undefined. The question the birth frame asks of every token's birth point
 * (`resourceTransferDirector`), and the one a teller that judges its ends before it flies them asks of a bare point.
 * JUDGED BY PAINT, as an end is (`paintsOver`) — issue #368, CI's Autopilot, game 221002: the card viewer's veil LIFTS
 * under its close flight and leaves by its own transition, hit-testable all the while (`pointer-events: auto`) and faded
 * toward nothing; the rail rows under it were painted by their verdict, and a claim's pressed point under it was
 * «covered» here — the token, its ends judged seen, was never born («its source was gone at the birth»).
 */
export function fullscreenCoverAt(p: {x: number, y: number}): string | undefined {
  if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') {
    return undefined;
  }
  const top = document.elementsFromPoint(p.x, p.y).find((e) => e.closest('.con-transfer') === null);
  // (…and the announce plate over the point: a bare point cannot say whose it is, but what stands above the flight
  // layer over it covers it whatever it is — `PLATES_OVER_THE_FLIGHT`.)
  const overlay = top?.closest(`${FULLSCREEN_OVERLAYS}, ${PLATES_OVER_THE_FLIGHT}`);
  return overlay === null || overlay === undefined || !paintsOver(overlay) ? undefined : surfaceName(overlay);
}

/**
 * NOTHING IS PAINTED UNDER A POINT — the page or the console's bare root (their name), or `off-screen`; `undefined` when
 * anything real is. A bare point has no object to ask, so this is its verdict: at a birth it says the place the point was
 * measured on has left the screen (`resourceTransferDirector` — such a token is not born), at either end it is the
 * sentinel's question (`consoleResourceTransfer.reportEnds`).
 */
export function unpaintedUnder(point: {x: number, y: number}): string | undefined {
  if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') {
    return undefined;
  }
  if (point.x < 0 || point.y < 0 || point.x > window.innerWidth || point.y > window.innerHeight) {
    return 'off-screen';
  }
  const top = document.elementsFromPoint(point.x, point.y).find((el) => el.closest('.con-transfer') === null);
  if (top === undefined) {
    return 'nothing';
  }
  return top === document.documentElement || top === document.body || top.classList.contains('con-root') ?
    `${top.tagName.toLowerCase()}${Array.from(top.classList).slice(0, 2).map((c) => `.${c}`).join('')}` : undefined;
}

/** The full-screen overlay an element stands in (or under, when it is the hit test's top) — its name, or undefined. */
export function fullscreenOverlayOf(el: Element): string | undefined {
  const overlay = el.closest(FULLSCREEN_OVERLAYS);
  return overlay === null ? undefined : surfaceName(overlay);
}

function surfaceName(surface: Element): string {
  return Array.from(surface.classList).filter((c) => c !== 'con-ws').slice(0, 2).join('.') || 'con-ws';
}

/** The effective opacity of an element down its ancestor chain (1 when nothing fades it). */
export function effectiveOpacity(el: Element): number {
  let opacity = 1;
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    const op = Number(getComputedStyle(n).opacity);
    if (!Number.isNaN(op)) {
      opacity *= op;
    }
  }
  return opacity;
}

/** An element by its tag and first classes, for a line of the record. */
function wordOf(el: Element, classes = 2): string {
  return `${el.tagName.toLowerCase()}${Array.from(el.classList).slice(0, classes).map((c) => `.${c}`).join('')}`;
}

/** WHAT hides `el` — itself, or the ancestor that does (`visibility` is inherited: the highest one that still reads hidden). */
function hiddenBy(from: Element, el: Element): string {
  let hider = from;
  if (getComputedStyle(from).display !== 'none') {
    for (let n = from.parentElement; n !== null && getComputedStyle(n).visibility !== 'visible'; n = n.parentElement) {
      hider = n;
    }
  }
  return hider === el ? 'itself' : wordOf(hider);
}

/** Is this element, as painted right now, a place a token may be born on or land on? */
/**
 * `strict` — a foreign band surface covers at ANY opacity, a LEAVING one included. The detached wait (PL-165) asks
 * strictly: a surface mid-dissolve still holds the layout it imposed (`con-root--ws-open` drops only when it is
 * REMOVED), so a destination measured through its fade is measured in the pose it is about to leave.
 */
export type TransferEndOptions = {
  strict?: boolean;
  /**
   * LENIENT — «is the OBJECT still there» rather than «is it painted right now» (T06, the final approach of a flight
   * already in the air): a mounted, displayed element with a box is an end even while a transient state fades or
   * covers it (a flip's crossfade, a leaving surface's last frames, the rail's lift dropping) — the token keeps its
   * object instead of being absorbed in the air. Only an element that is GONE (unmounted, hidden, boxless) fails.
   */
  lenient?: boolean;
  /**
   * OCCUPANCY, NOT AN END — «does it still PAINT there», asked by whoever must stand clear of it (the reaction stage
   * past a workspace's hero column — `cardReactionDirector.stageAnchor`). A surface whose leave is decided is no place
   * for a NEW flight's end, and it still paints through its whole dissolve: read as «gone» at the decision, the
   * Greens' charter rose OVER the Hydronetwork's context column while the column was still on screen at 0.9
   * (`console-card-reaction` HYDRO, the whole suite on `1dd900fbde`, 3 / 3). The opacity's half judges it, as it
   * always did.
   */
  painted?: boolean;
};

export function transferEndVerdict(el: Element | null | undefined, opts: TransferEndOptions = {}): TransferEndVerdict {
  if (el === null || el === undefined || !el.isConnected) {
    return {visible: false, why: 'unmounted'};
  }
  const r = el.getBoundingClientRect();
  if (r.width <= 4 || r.height <= 4) {
    return {visible: false, why: 'empty'};
  }
  let opacity = 1;
  // (WHO took the ink, in what state (its modifiers), and how much is left: a fade is over by the time anybody looks — Extremophiles' slot, game 306023, #512.)
  let faintest = {el, ink: 1};
  for (let n: Element | null = el; n !== null; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse' || cs.display === 'none') {
      return {visible: false, why: 'hidden', by: hiddenBy(n, el)};
    }
    const op = Number(cs.opacity);
    if (!Number.isNaN(op)) {
      opacity *= op;
      if (op < faintest.ink) {
        faintest = {el: n, ink: op};
      }
    }
  }
  // AN END INSIDE A FULL-SCREEN OVERLAY is never a flight end (ledger HC, the monkey's day2 table: X lifted Fish into
  // the card viewer mid-payout, and its capsule — visible, INSIDE the viewer — was the token's birth). The flight
  // layer stands under every scene that takes the screen by contract, so a token there is painted under the veil.
  const screenTaker = el.closest(`.con-zoom, .con-zoom-flight-layer, ${FULLSCREEN_OVERLAYS}`);
  if (screenTaker !== null) {
    return {visible: false, why: 'covered', by: surfaceName(screenTaker)};
  }
  if (opts.lenient === true) {
    return {visible: true};
  }
  // AN END ON A SURFACE WHOSE LEAVE IS DECIDED is not a flight end — whatever its fade still paints. The opacity's half
  // judges a ghost by what the eye has left of it; a band surface the player has just closed is GONE by decision, and
  // for the first half of its dissolve it still measures and still reads «visible»: a token that takes it then is born
  // off a place that is no longer there by its own pop. The monkey's seed of the day, 2026-11-22
  // (`d20261122:colony-trade-hub-bot`, issues #90 / #93): B closed «Разыграно», and 336 ms later a card's M€ took its
  // printed icon on the leaving table as its source — «surface folded under its token — the birth of
  // stock:megacredits off span.pcard-mi.pcard-mi--mc (div.con-played.con-ws gone)». The fold's law (`surfaceClear`)
  // could not have helped: the frame left BEFORE the token existed. The leave's own mark says it for as long as the
  // leave lasts (`surfaceMotionDirector.surfaceLeaveHook` — `data-motion-leaving`); the ladder goes on to the next
  // place. (LENIENT — a flight already in the air keeps its object through a leave's last frames — returned above;
  // PAINTED — an occupancy question, not an end — is asked what still paints: see `TransferEndOptions.painted`.)
  const leaver = opts.painted === true ? null : el.closest('[data-motion-leaving]');
  if (leaver !== null) {
    return {visible: false, why: 'leaving', by: surfaceName(leaver)};
  }
  if (opacity < TRANSFER_END_MIN_OPACITY) {
    return {visible: false, why: 'faded', by: `${wordOf(faintest.el, 5)} at ${faintest.ink.toFixed(2)}`};
  }
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) {
    return {visible: false, why: 'off-screen'};
  }
  // THE CARD-REACTION LAYER stands above every band surface by its z (11650 — over the workspaces, under the chips), and
  // it is `pointer-events: none`, so the hit test under a reactor's face names the BAND the face paints over: a
  // reactor risen at the stage over a standing composer (the owner, 2026-10-27 — one place in every state) is never
  // covered by that band. A `.con-ws` cannot cover it; nothing else is asked of it here.
  // …and the CITY-PAYOUT stage stands on the same step of the ladder (11650 — `.con-citypay`, the field's receiving card):
  // the «on which card» plate the card was carried out of keeps the hit test until its paint is gone, and is never cover
  // for the card standing over it (Arabia Terra's data, 2026-11-06).
  const overlay = el.closest('.con-reaction, .con-citypay') !== null;
  if (typeof document.elementsFromPoint === 'function' && !overlay) {
    // The transfer layer itself (a chip already in the air over the point) is never «cover».
    const top = document.elementsFromPoint(cx, cy).find((e) => e.closest('.con-transfer') === null);
    if (top !== undefined && top !== el && !el.contains(top) && !top.contains(el)) {
      const surface = top.closest(COVERING_SURFACES);
      // COVERED BY PAINT means by PAINT: a foreign surface that is LEAVING (its fade below the same half — the hand
      // dissolving over the board while a tile's payout measures its satellite) still answers the hit test and
      // covers nothing the eye can see; it is the standing, opaque glass that makes an end «пустота».
      if (surface !== null && !surface.contains(el) && (opts.strict === true || paintsOver(surface))) {
        return {visible: false, why: 'covered', by: surfaceName(surface)};
      }
    }
  }
  if (opts.strict === true && !overlay) {
    // STRICT asks GEOMETRY too: a surface on its way out may already refuse the hit test (`pointer-events: none` on
    // the leave) while it still stands over the point and still imposes the layout it brought.
    for (const surface of Array.from(document.querySelectorAll('.con-ws'))) {
      if (surface.contains(el) || el.contains(surface)) {
        continue;
      }
      const s = surface.getBoundingClientRect();
      if (s.width > 0 && s.height > 0 && cx >= s.left && cx <= s.right && cy >= s.top && cy <= s.bottom) {
        return {visible: false, why: 'covered', by: surfaceName(surface)};
      }
    }
  }
  return {visible: true};
}

/** The first VISIBLE element matching the selector (document order), or undefined — with the verdicts of those skipped. */
export function firstVisibleEnd(selector: string, skipped?: Array<{selector: string, verdict: TransferEndVerdict}>, opts: TransferEndOptions = {}): Element | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  for (const el of Array.from(document.querySelectorAll(selector))) {
    const verdict = transferEndVerdict(el, opts);
    if (verdict.visible) {
      return el;
    }
    skipped?.push({selector, verdict});
  }
  return undefined;
}
