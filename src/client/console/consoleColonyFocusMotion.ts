/*
 * COLONY FOCUS MOTION — the browse ⇄ focus choreography of the console
 * COLONY WORKSPACE (ConsoleColoniesSection ⇄ ConsoleColonyFocusStage),
 * spoken in the WORKSPACE DESCEND grammar (surfaceMotion/workspaceDescend.ts).
 *
 * Entering the COLONY FOCUS stage is NOT a modal popping over the grid. The
 * player pressed a physical colony tile, and THAT SURFACE opens into its own
 * deeper state:
 *
 *  · COMMIT — the pressed tile answers where it stands (CSS `--descend` ring);
 *  · RELEASE — the tile's own content (name, track, cells, status) dissolves
 *    IN PLACE — the stage's hero column restates all of it larger, so carrying
 *    it would be a duplicate flying into its own copy;
 *  · UNFOLD — the stage surface is clipped down to the tile's rect and opens
 *    from it, while the tile grid recedes into the same press point;
 *  · CARRY — the ONE genuinely semantic object travels: the tile's planet
 *    medallion FLIPs into the stage's hero planet (the colony itself — the
 *    subject of the decision, not a widget);
 *  · REVEAL — TWO WAVES, and the order is the whole point. Wave 1
 *    (`[data-unfold-item]`) is STRUCTURE: the return-base rail, the berths,
 *    the configuration and the result panel surface from INSIDE the opened
 *    surface while the carry is still settling. Wave 2 (`[data-unfold-late]`)
 *    is the FINE PRINT — labels, numbers, notes, the verdict — and it starts
 *    only once the geometry has stopped moving. Space, then objects, then
 *    words; a word that is legible while its panel is still opening is what
 *    made the old entrance read as "a page that was already there";
 *  · B reverses the same phrase: the fine print lets go first, then the
 *    structure, then the panel FOLDS back into the tile's rect, the planet
 *    FLIPs home and the grid breathes back.
 *
 * The CONFIRM path deliberately reuses the same fold (`focusConfirmLeave`
 * marker): the stage folds back into the traded tile — the very tile the
 * trade-fleet is about to fly at — so «подтвердил → вернулся на поверхность →
 * флот полетел» reads as one continuous sentence.
 *
 * surfaceMotionDirector idioms verbatim: transform/opacity/clip only
 * (perf-lite safe), guarded episodes, durations through `motionMs`, FLIP
 * deltas zoom-compensated, reduced motion = short functional fades.
 */

import {gsap} from 'gsap';
import {motionMs} from '@/client/components/motion/motionTokens';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {
  armDescendRect,
  takeDescendOrigin,
  takeDescendRect,
  guardedDescend,
  killDescendEpisode,
  descendFlipFrom,
  descendRecede,
  descendReturn,
  descendParkLayer,
  descendUnfold,
  descendFold,
  descendRelease,
  descendCascade,
  descendCascadeOut,
  descendPx,
  descendRectOf,
  descendRadiusOf,
} from '@/client/console/surfaceMotion/workspaceDescend';

// ── timings (1080-logical ms; motionMs folds the speed preset) ──────────────
//
// THE ORDER IS THE POINT: space first, objects second, words last. Every
// number below serves that sentence — the surface has to have finished
// opening before a single label is legible, or the scene reads as a page that
// was already there and merely appeared. (It used to: the stage published no
// `[data-unfold-item]` at all, so the REVEAL beat animated nothing and every
// word was at full opacity from the first frame while the panel was still
// clipped to a tile-sized window. That is the "резко / текст сразу" the
// rework had to remove.)

const RELEASE_MS = 120;
const BROWSE_OUT_MS = 190;
const BROWSE_IN_MS = 200;
const UNFOLD_MS = 360;
const FOLD_MS = 220;
/** Wave 1 — the structural groups surface from inside the opened panel. */
const REVEAL_MS = 230;
const REVEAL_STAGGER_S = 0.05;
/** Wave 2 — the FINE PRINT. Deliberately later, softer and slower: numbers
 *  and labels are the last thing to arrive, never the first. */
const LATE_MS = 280;
const LATE_STAGGER_S = 0.028;
/** The whole late wave never spreads wider than this (see `lateStagger`). */
const LATE_SPREAD_S = 0.26;
const CASCADE_OUT_MS = 100;
const PLANET_FLIP_MS = 380;
const PLANET_FLIP_BACK_MS = 250;
const UNFOLD_AT_MS = 70;
/** When each beat starts (base ms from the press). */
const CARRY_TRACK_AT_MS = 110;
const CARRY_SLOTS_AT_MS = 150;
const REVEAL_AT_MS = 250;
const LATE_AT_MS = 410;
/**
 * THE COMMIT RESPONSE — the pressed tile's own answer, before anything moves.
 * A short controlled depth response (it lifts a hair and its focus light pulls
 * IN), so the descent starts from an object that acknowledged the press rather
 * than from a grid that simply vanished. It overlaps the recede on purpose: a
 * beat that finishes before the next one starts reads as a queue.
 */
const COMMIT_MS = 130;
/** The neighbours yield to the chosen tile a frame before the layer recedes —
 *  local, not a full-screen dim (which would be a modal's backdrop). */
const NEIGHBOUR_DIM_MS = 150;
/** The stage's boundary is the LAST thing to exist. It starts while the
 *  opening is still finishing (overlap, never a queue) and settles after it. */
const EDGE_AT_MS = 300;
const EDGE_MS = 300;

// ── the armed origins ───────────────────────────────────────────────────────

const TILE_KEY = 'colony-tile';
const PLANET_KEY = 'colony-planet';
const TRACK_KEY = 'colony-track';
const SLOTS_KEY = 'colony-slots';
/** The CITY'S SEAT (TR22) — the colony's fourth carried identity: a city laid on the tile travels with its colony. */
const SEAT_KEY = 'colony-city-seat';
export const COLONY_PRESS_KEY = 'colony-browse';

type Rect = {left: number, top: number, width: number, height: number};

/** Called by the section right before mounting the focus stage: remember the
 *  pressed tile's rect + the carried identities' rects — the planet
 *  medallion, the compact track strip, the build-slot row and the CITY'S SEAT
 *  (TR22 — the fifth carried object of the phrase). Each FLIPs into its
 *  expanded counterpart: the colony physically continues, it is never
 *  replaced by a new detail page. */
export function armColonyFocusOrigin(
  tile: Rect | undefined,
  planet: Rect | undefined,
  track?: Rect | undefined,
  slots?: Rect | undefined,
  seat?: Rect | undefined,
): void {
  armDescendRect(TILE_KEY, tile);
  armDescendRect(PLANET_KEY, planet);
  armDescendRect(TRACK_KEY, track);
  armDescendRect(SLOTS_KEY, slots);
  armDescendRect(SEAT_KEY, seat);
}

/** The rect (and roundness) the stage unfolded FROM — kept for the fold. */
let unfoldedFrom: {rect: {left: number, top: number, width: number, height: number}, radius: number | undefined} | undefined;

/**
 * ONE-SHOT: the next focus LEAVE is a HAND-OFF to a deeper phase of the SAME
 * resolution (the full-stage discard) — the stage exits with a short quiet
 * fade instead of the full fold-to-tile. The fold re-materializes the
 * overview composition the player is not going to, and playing it between
 * the reveal and the discard was the reported «интерфейс колоний рендерится
 * секунду»: the discard's own premium hand-opening is the transition.
 */
let quickExitArmed = false;

export function armColonyFocusQuickExit(): void {
  quickExitArmed = true;
}

/**
 * ONE-SHOT: the next focus ENTER is a HAND-OFF from the DOSSIER to the ACTION
 * stage of the same colony (A on «Осмотреть»). Two things differ from a
 * fresh descent from the grid, and both are about ONE object on screen:
 *  · the LEAVING surface (the dossier) lets go with a short quiet recession —
 *    no fold into the tile, no grid breathing back, no planet flying home:
 *    the planet is about to be carried INTO the stage, so its browse twin
 *    stays dark and the browse layer stays parked;
 *  · the ENTERING surface (the stage) unfolds from the dossier's rect and
 *    FLIPs the planet / track / berths from the dossier's live rects (armed
 *    by the section), while the fold HOME stays the TILE's rect — B from the
 *    stage still folds into the tile the whole flow opened from.
 */
let handoffEnterArmed = false;
let handoffLeaveArmed = false;

export function armColonyFocusHandoff(): void {
  // Two latches, one per hook: the dossier's leave and the stage's enter fire
  // in the same tick in an order Vue does not promise, so each consumes its
  // own instead of racing for one flag.
  handoffEnterArmed = true;
  handoffLeaveArmed = true;
}

/**
 * THE FOLD'S HOME IS RE-AIMED (the roster's LANDING): the stage opened from one tile — a reserve tile in the
 * catalog — and folds into ANOTHER box: the slot the tile now holds on the table. The caller measures that slot
 * at rest (after the grid's one fit, under the parked layer) and hands it here; the corner radius is kept.
 * A destination is solved before it is aimed at.
 */
export function retargetColonyFocusHome(rect: Rect): void {
  unfoldedFrom = {rect, radius: unfoldedFrom?.radius};
}

/** Game-switch / unmount boundary. */
export function resetColonyFocusMotion(): void {
  unfoldedFrom = undefined;
  quickExitArmed = false;
  handoffEnterArmed = false;
  handoffLeaveArmed = false;
}

// ── element resolution ──────────────────────────────────────────────────────

function rootOf(el: Element): HTMLElement | null {
  return el.closest<HTMLElement>('.con-colonies');
}

function browseOf(el: Element): HTMLElement | null {
  return rootOf(el)?.querySelector<HTMLElement>('.con-colonies__browse') ?? null;
}

/** The pressed tile in the browse grid (the unfold's origin) — a colony's, or a DOCK's (a tile of the same family). */
function tileOf(el: Element): HTMLElement | null {
  return rootOf(el)?.querySelector<HTMLElement>(
    '.con-colonies__slot--focused .con-coltile, .con-colonies__dockslot--focused .con-coltile') ?? null;
}

/** The tile's carried subject's browse twin — the planet medallion, or the dock's art medallion (its card's twin). */
function tilePlanetOf(el: Element): HTMLElement | null {
  return tileOf(el)?.querySelector<HTMLElement>('.con-coltile__planet-berth, [data-fleet-dock-face]') ?? null;
}

/** The tile's OWN content — released in place, never carried. */
function tileContentOf(el: Element): Array<HTMLElement> {
  const tile = tileOf(el);
  return tile === null ?
    [] :
    Array.from(tile.querySelectorAll<HTMLElement>('.con-coltile__head, .con-coltile__mid, .con-coltile__rows, .con-coltile__status'));
}

function surfaceOf(el: Element): HTMLElement | null {
  return el.querySelector<HTMLElement>('[data-unfold-surface]');
}

/** The tiles the player did NOT press — they yield locally, in place. */
function neighbourTilesOf(el: Element): Array<HTMLElement> {
  const root = rootOf(el);
  return root === null ?
    [] :
    Array.from(root.querySelectorAll<HTMLElement>(
      '.con-colonies__slot:not(.con-colonies__slot--focused) .con-coltile, .con-colonies__dockslot:not(.con-colonies__dockslot--focused) .con-coltile'));
}

function surfaceEdgeOf(el: Element): HTMLElement | null {
  return el.querySelector<HTMLElement>('[data-unfold-edge]');
}

function heroPlanetOf(el: Element): HTMLElement | null {
  return el.querySelector<HTMLElement>('[data-colony-focus-planet]');
}

/** The planet's own atmosphere layers. They are what turn a growing circle
 *  into a SPHERE APPROACHING: the key light drifts a touch against the body
 *  (parallax) and the lit rim only exists once there is a sphere to rim. */
function planetLightOf(el: Element): HTMLElement | null {
  return heroPlanetOf(el)?.querySelector<HTMLElement>('.con-planet__light') ?? null;
}

function planetRimOf(el: Element): HTMLElement | null {
  return heroPlanetOf(el)?.querySelector<HTMLElement>('.con-planet__rim') ?? null;
}

/** The city's seat on the stage / the dossier (a child of the hero disc — its geometry is the disc's on every profile). */
function heroSeatOf(el: Element): HTMLElement | null {
  return heroPlanetOf(el)?.querySelector<HTMLElement>('[data-colony-city-seat]') ?? null;
}

/** …and its browse twin in the pressed tile's head. */
function tileSeatOf(el: Element): HTMLElement | null {
  return tileOf(el)?.querySelector<HTMLElement>('.con-coltile__head [data-colony-city-seat]') ?? null;
}

/**
 * THE SEAT'S OWN FLIP, as a child of the planet that is itself being carried.
 * Called right after the planet's `fromTo` was added (its start pose is
 * rendered at once), so the seat's rect is read UNDER that pose: the local
 * offset and scale that put it exactly on its browse twin's rect are tweened
 * to rest on the planet's own clock and easing — one object travelling from
 * the tile's head to the hero's shoulder, never a second copy fading in.
 */
function carrySeat(tl: gsap.core.Timeline, seat: HTMLElement | null, from: Rect | undefined, atS: number, durS: number, ease: string): void {
  if (seat === null || from === undefined || seat.offsetWidth <= 0) {
    return;
  }
  const now = seat.getBoundingClientRect();
  if (now.width < 1 || now.height < 1) {
    return;
  }
  // Screen px per local px at the planet's START pose (ancestor zoom × the planet's start scale).
  const k = now.width / seat.offsetWidth;
  tl.fromTo(seat,
    {x: (from.left - now.left) / k, y: (from.top - now.top) / k, scale: from.width / now.width, transformOrigin: 'top left'},
    {x: 0, y: 0, scale: 1, duration: durS, ease, clearProps: 'transform', overwrite: 'auto'}, atS);
}

function heroTrackOf(el: Element): HTMLElement | null {
  return el.querySelector<HTMLElement>('[data-colony-focus-track]');
}

function heroSlotsOf(el: Element): HTMLElement | null {
  return el.querySelector<HTMLElement>('[data-colony-focus-slots]');
}

/** WAVE 1 — the structural groups (panels, rails, rows of real objects). */
function cascadeItemsOf(el: Element): Array<HTMLElement> {
  return Array.from(el.querySelectorAll<HTMLElement>('[data-unfold-item]'));
}

/** WAVE 2 — the FINE PRINT (labels, numbers, notes, verdict). Nested inside
 *  a wave-1 group is fine and common: the group's own fade is already over
 *  by the time this starts, so the two never fight for the same pixels. */
function cascadeLateOf(el: Element): Array<HTMLElement> {
  return Array.from(el.querySelectorAll<HTMLElement>('[data-unfold-late]'));
}

/** Everything the entrance hides — restored together on any abort. The EDGE
 *  and the planet's rim belong here for exactly the reason the two waves do:
 *  a killed timeline never runs its `clearProps`, and an interrupted entrance
 *  must not cost the stage its boundary for the rest of its life. */
function revealablesOf(el: Element): Array<HTMLElement> {
  const extras = [surfaceEdgeOf(el), planetRimOf(el)].filter((n): n is HTMLElement => n !== null);
  return [...cascadeItemsOf(el), ...cascadeLateOf(el), ...extras];
}

/** A hidden section (embedded teardown / v-show'd host) has no live geometry. */
function hiddenHost(el: Element): boolean {
  return el instanceof HTMLElement && el.offsetParent === null &&
    getComputedStyle(el).position !== 'fixed';
}

function s(ms: number): number {
  return motionMs(ms) / 1000;
}

// ── the enter hook (browse → focus: the SURFACE UNFOLD) ─────────────────────

export function colonyFocusEnterHook(el: Element, done: () => void): void {
  if (typeof window === 'undefined' || hiddenHost(el)) {
    killDescendEpisode(el);
    done();
    return;
  }
  const browse = browseOf(el);
  const surface = surfaceOf(el);
  const heroPlanet = heroPlanetOf(el);
  const items = cascadeItemsOf(el);
  const late = cascadeLateOf(el);
  const content = tileContentOf(el);
  const tilePlanet = tilePlanetOf(el);
  const tileSeat = tileSeatOf(el);

  const tile = tileOf(el);
  // A HAND-OFF (dossier → stage) unfolds from the DOSSIER's rect (armed by the
  // section) but keeps the TILE as the fold home; a fresh descent takes both
  // from the tile.
  const handoff = handoffEnterArmed;
  handoffEnterArmed = false;
  const tileRect = takeDescendRect(TILE_KEY) ?? descendRectOf(tile);
  const tileRadius = handoff ? undefined : descendRadiusOf(tile);
  if (!handoff || unfoldedFrom === undefined) {
    unfoldedFrom = tileRect === undefined ? undefined : {rect: tileRect, radius: tileRadius};
  }

  if (consoleReducedMotionActive()) {
    guardedDescend(el, 160, done, (finish) => {
      if (browse !== null) {
        gsap.set(browse, {autoAlpha: 0});
      }
      return gsap.fromTo(el, {autoAlpha: 0}, {autoAlpha: 1, duration: 0.1, ease: 'power1.out', clearProps: 'opacity,visibility', onComplete: finish});
    });
    return;
  }

  // NOTHING SECONDARY IS PAINTED BEFORE ITS BEAT. The hooks run in the same
  // task as the insert (`:css="false"`), so hiding here happens BEFORE the
  // first paint — the player never sees a fully-drawn page get clipped open
  // around it.
  if (items.length > 0) {
    gsap.set(items, {autoAlpha: 0});
  }
  if (late.length > 0) {
    gsap.set(late, {autoAlpha: 0});
  }
  // …and neither is the stage's own boundary: the frame must be formed by the
  // opening, not revealed by it.
  const edge = surfaceEdgeOf(el);
  const rim = planetRimOf(el);
  if (edge !== null) {
    gsap.set(edge, {autoAlpha: 0});
  }
  if (rim !== null) {
    gsap.set(rim, {autoAlpha: 0});
  }

  const pressPoint = takeDescendOrigin(COLONY_PRESS_KEY);
  const planetRect = takeDescendRect(PLANET_KEY);
  const trackRect = takeDescendRect(TRACK_KEY);
  const slotsRect = takeDescendRect(SLOTS_KEY);
  const seatRect = takeDescendRect(SEAT_KEY);
  // The stagger is a RHYTHM, not a queue: a colony with many labels must not
  // make the entrance longer than one with few. Cap the whole late wave's
  // spread, so the last word always arrives within the same beat.
  const lateStagger = Math.min(LATE_STAGGER_S, LATE_SPREAD_S / Math.max(1, late.length));
  const totalMs = LATE_AT_MS + LATE_MS + Math.round(late.length * lateStagger * 1000) + 120;
  guardedDescend(el, totalMs, done, (finish) => {
    const tl = gsap.timeline({onComplete: finish});
    // 0. COMMIT RESPONSE — the pressed tile answers, and its neighbours yield
    //    to it. This is a LOCAL depth event on the object the player touched,
    //    not a screen-wide dim: a full-surface fade before a descent is a
    //    modal's backdrop, and it is what makes the next beat read as "another
    //    screen arriving" instead of "this object opening".
    if (tile !== null && !handoff) {
      tl.fromTo(tile,
        {scale: 1, transformOrigin: '50% 50%'},
        {scale: 1.022, duration: s(COMMIT_MS), ease: 'power2.out'}, 0);
    }
    const neighbours = handoff ? [] : neighbourTilesOf(el);
    if (neighbours.length > 0) {
      tl.to(neighbours, {opacity: 0.42, duration: s(NEIGHBOUR_DIM_MS), ease: 'power1.out'}, 0);
    }
    // 1. RELEASE — the pressed tile's own content dissolves where it stands,
    //    ON the lift, so the two are one gesture rather than two. (On a
    //    hand-off the tile was released by the dossier's own entrance and the
    //    grid is parked — nothing of it is on screen to release or recede.)
    if (!handoff) {
      descendRelease(tl, content, s(RELEASE_MS), s(50));
    }
    // 2. The grid RECEDES INTO the press point. The tile's planet goes dark
    //    INSTANTLY: the flying hero planet IS that planet now (one physical
    //    object, never a double image).
    if (tilePlanet !== null) {
      gsap.set(tilePlanet, {opacity: 0});
    }
    // …and so does the tile's CITY SEAT: the hero's seat is that seat now.
    if (tileSeat !== null) {
      gsap.set(tileSeat, {opacity: 0});
    }
    if (browse !== null && !handoff) {
      descendRecede(tl, browse, pressPoint, s(BROWSE_OUT_MS), s(COMMIT_MS - 40));
    }
    // 3. UNFOLD — the stage surface opens FROM the tile's rect; the carried
    //    identities share the window so it all reads as ONE phrase. The
    //    opening is deliberately the LONGEST beat in the phrase: it is the
    //    physical move the whole entrance is about.
    const unfolded = surface !== null &&
      descendUnfold(tl, surface, tileRect, s(UNFOLD_MS), s(UNFOLD_AT_MS), tileRadius);
    if (surface !== null && !unfolded) {
      tl.fromTo(surface,
        {autoAlpha: 0},
        {autoAlpha: 1, duration: s(REVEAL_MS), ease: 'expo.out', clearProps: 'opacity,visibility'}, s(UNFOLD_AT_MS));
    }
    // 4. CARRY — the colony's three physical identities FLIP from their
    //    compact overview forms into the expanded ones: the planet medallion
    //    → the hero planet, the 7-cell strip → the expanded track, the build
    //    row → the big berths (the player tokens ride inside them). Each is
    //    the SAME object growing, never a new frame over an old one.
    //    INERTIA: they do not share one easing. The planet is the heaviest
    //    thing on the stage and settles slowest; the track and the berths are
    //    lighter and catch up — three objects with mass, not one flat DOM
    //    block sliding as a unit.
    const carry = (target: HTMLElement | null, fromRect: Rect | undefined, atS: number, durMs: number, ease: string) => {
      if (target === null) {
        return;
      }
      const from = fromRect !== undefined ? descendFlipFrom(target, fromRect) : undefined;
      if (from !== undefined) {
        tl.fromTo(target,
          {x: from.x, y: from.y, scale: from.scale, transformOrigin: 'top left'},
          {x: 0, y: 0, scale: 1, duration: s(durMs), ease, clearProps: 'transform', overwrite: 'auto'}, atS);
      } else {
        tl.fromTo(target,
          {autoAlpha: 0, scale: 0.94, transformOrigin: '50% 50%'},
          {autoAlpha: 1, scale: 1, duration: s(REVEAL_MS), ease: 'expo.out', clearProps: 'transform,opacity,visibility', overwrite: 'auto'}, atS);
      }
    };
    carry(heroPlanet, planetRect, s(UNFOLD_AT_MS), PLANET_FLIP_MS, 'power3.inOut');
    // The CITY'S SEAT rides the planet's own clock — the fifth carried object, from the tile's head to the
    // hero's shoulder (read under the planet's start pose, which the line above has just rendered).
    carrySeat(tl, heroSeatOf(el), seatRect, s(UNFOLD_AT_MS), s(PLANET_FLIP_MS), 'power3.inOut');
    carry(heroTrackOf(el), trackRect, s(CARRY_TRACK_AT_MS), PLANET_FLIP_MS - 20, 'power2.inOut');
    carry(heroSlotsOf(el), slotsRect, s(CARRY_SLOTS_AT_MS), PLANET_FLIP_MS - 40, 'power2.inOut');
    // 4b. THE PLANET BECOMES A SPHERE APPROACHING, not a circle enlarging.
    //     Its key light drifts a few tenths of a rem AGAINST the body through
    //     the carry (parallax between the art, its light and the space behind
    //     it), and the lit atmosphere rim — which has nothing to rim while the
    //     medallion is still small — comes up as the size arrives.
    const light = planetLightOf(el);
    if (light !== null && planetRect !== undefined) {
      tl.fromTo(light,
        {xPercent: -4, yPercent: -3, opacity: 0.55},
        {xPercent: 0, yPercent: 0, opacity: 1, duration: s(PLANET_FLIP_MS + 60), ease: 'power2.out',
          clearProps: 'transform,opacity'}, s(UNFOLD_AT_MS));
    }
    if (rim !== null) {
      tl.to(rim, {autoAlpha: 1, duration: s(PLANET_FLIP_MS * 0.7), ease: 'power1.out',
        clearProps: 'opacity,visibility'}, s(UNFOLD_AT_MS + PLANET_FLIP_MS * 0.35));
    }
    // 5. REVEAL — the structural groups surface from INSIDE the opened panel,
    //    while the carry is still settling: space, then objects.
    descendCascade(tl, items, s(REVEAL_MS), s(REVEAL_AT_MS), REVEAL_STAGGER_S);
    // 5b. THE TRACK ANSWERS. One delicate sweep along the rail as it finishes
    //     unfolding — the instrument powering up, not a decoration: it runs
    //     once, in the direction the track is read, and leaves nothing behind.
    //     (The stage is mounted fresh for every descent, so the class can
    //     never already be there — no reflow dance is needed to replay it.)
    const track = heroTrackOf(el);
    if (track !== null) {
      tl.call(() => track.classList.add('con-colfocus__xtrack--sweep'), undefined, s(CARRY_TRACK_AT_MS + 140));
    }
    // 6. THE FINE PRINT LAST. By the time a label is legible the geometry it
    //    belongs to has already stopped moving — this is the whole difference
    //    between "the scene opened" and "a page appeared".
    descendCascade(tl, late, s(LATE_MS), s(LATE_AT_MS), lateStagger);
    // 7. THE EDGE FORMS LAST OF ALL — around content that has already taken
    //    its place. Overlapping the fine print (not queued after it) is what
    //    keeps this a settle rather than an eighth event.
    if (edge !== null) {
      tl.to(edge, {autoAlpha: 1, duration: s(EDGE_MS), ease: 'power1.out',
        clearProps: 'opacity,visibility'}, s(EDGE_AT_MS));
    }
    return tl;
  });
}

// ── the COLONY ENTRY CASCADE (one phrase, both doors) ───────────────────────
//
// The colonies GRID has two doors — the wheel's standalone workspace and a
// hosted step of another flow (the start's SelectColony, a played card's
// build) — and both arrivals speak THIS phrase, so the surface reads as the
// same place wherever the player came from. The colonies are ISLANDS over
// open space, not dashboard rows, so the entrance is theirs rather than the
// Standard-Projects cascade: each island SURFACES in reading order (a short
// rise — the workspace family's no-travel materialize, one level down), and
// its PLANET arrives into the berth a beat later — the medallion grows in
// while the island is still forming, a world coming up to meet the player
// instead of a finished page fading in. The status rail seats LAST (words
// after objects — the descend grammar's own order). Transform/opacity only
// (perf-lite safe); the planet beat is SCALE-only, because the tiles live
// inside a CSS `zoom:` context where translate-px would be rescaled.

/** One island surfacing. */
const ENTRY_TILE_MS = 240;
/** The reading-order step between islands… */
const ENTRY_TILE_STAGGER_S = 0.055;
/** …capped as a WHOLE: a 12-tile catalog must not take longer than 6 tiles. */
const ENTRY_SPREAD_S = 0.3;
/** The planet's own arrival (starts a beat after its island's cue). */
const ENTRY_PLANET_MS = 340;
const ENTRY_PLANET_LAG_S = 0.08;
/** The one-line status rail seats last. */
const ENTRY_RAIL_MS = 200;

/**
 * Compose the colonies' content entry onto `tl` starting at `atS` (seconds).
 * Returns the phrase's total length in seconds (for the caller's guard timer).
 * `fromTo` immediateRender hides everything at BUILD time — the caller runs in
 * the same task as the mount, so nothing secondary is painted before its beat.
 */
export function colonyEntryCascade(tl: gsap.core.Timeline, root: HTMLElement, atS: number): number {
  const slots = Array.from(root.querySelectorAll<HTMLElement>('.con-colonies__slot, .con-colonies__dockslot'));
  const rail = root.querySelector<HTMLElement>('.con-colonies__rail');
  if (slots.length === 0 && rail === null) {
    return 0;
  }
  const stagger = Math.min(ENTRY_TILE_STAGGER_S, ENTRY_SPREAD_S / Math.max(1, slots.length));
  const spreadS = stagger * Math.max(0, slots.length - 1);
  if (slots.length > 0) {
    tl.fromTo(slots,
      {autoAlpha: 0, y: descendPx(14), scale: 0.972, transformOrigin: '50% 62%'},
      {
        autoAlpha: 1, y: 0, scale: 1, duration: s(ENTRY_TILE_MS), ease: 'expo.out', stagger,
        clearProps: 'transform,opacity,visibility', overwrite: 'auto',
      }, atS);
    const planets = slots
      .map((slot) => slot.querySelector<HTMLElement>('.con-coltile__planet-berth'))
      .filter((el): el is HTMLElement => el !== null);
    if (planets.length > 0) {
      tl.fromTo(planets,
        {scale: 0.7, transformOrigin: '50% 50%'},
        {
          scale: 1, duration: s(ENTRY_PLANET_MS), ease: 'power3.out', stagger,
          clearProps: 'transform', overwrite: 'auto',
        }, atS + ENTRY_PLANET_LAG_S);
    }
  }
  const railAtS = atS + spreadS + s(120);
  if (rail !== null) {
    tl.fromTo(rail,
      {autoAlpha: 0, y: descendPx(8)},
      {
        autoAlpha: 1, y: 0, duration: s(ENTRY_RAIL_MS), ease: 'power2.out',
        clearProps: 'transform,opacity,visibility', overwrite: 'auto',
      }, railAtS);
  }
  const tilesEndS = atS + spreadS + Math.max(s(ENTRY_TILE_MS), ENTRY_PLANET_LAG_S + s(ENTRY_PLANET_MS));
  return Math.max(tilesEndS, railAtS + s(ENTRY_RAIL_MS)) - atS;
}

// ── the EMBEDDED ENTRY (the workspace arriving as a STEP of another flow) ───

/** The step's own room opens; nothing is scaled (clip only). */
const STEP_OPEN_MS = 320;
const STEP_ITEMS_AT_MS = 110;

/**
 * COLONIES ARRIVING AS A STEP — «Старт партии › <пролог> › КОЛОНИИ».
 *
 * A hosted step used to be handed the STANDALONE band-surface entrance (a
 * whole workspace switch, played inside somebody else's zone), which is why
 * entering the colonies from the start workspace read as a different screen
 * being thrown up rather than as this flow going one level deeper.
 *
 * The phrase is the workspace descend's, one level in and without a rect to
 * fly from (the player pressed a prompt, not a tile): the ROOM opens by clip
 * — the frame is never scaled, so the header, the fleet dock and the host's
 * own chrome cannot drift — and the colonies then surface from INSIDE it with
 * the shared entry cascade (islands → planets → rail). Everything is measured
 * and laid out before the first frame: the fit engine has already run, so no
 * tile ever resizes under the entrance.
 */
export function playColonyStepEntry(root: HTMLElement): void {
  if (typeof window === 'undefined' || hiddenHost(root)) {
    return;
  }
  const stage = root.querySelector<HTMLElement>('.con-colonies__stagewrap');
  const tiles = Array.from(root.querySelectorAll<HTMLElement>('.con-colonies__slot, .con-colonies__dockslot'));
  const rail = root.querySelector<HTMLElement>('.con-colonies__rail');
  const toolbar = root.querySelector<HTMLElement>('.con-colonies__toolbar');
  if (stage === null && tiles.length === 0 && rail === null) {
    return;
  }

  if (consoleReducedMotionActive()) {
    gsap.fromTo(root, {autoAlpha: 0}, {autoAlpha: 1, duration: 0.1, ease: 'power1.out', clearProps: 'opacity,visibility'});
    return;
  }

  // Hidden BEFORE the first paint, in the same task as the mount — the player
  // must never see a finished grid and then watch a window open around it.
  const risers = [...tiles, ...(rail === null ? [] : [rail])];
  if (risers.length > 0) {
    gsap.set(risers, {autoAlpha: 0});
  }
  guardedDescend(root, STEP_ITEMS_AT_MS + 1200, () => undefined, () => {
    const tl = gsap.timeline();
    // The TOOLBAR is the host's spatial anchor for this step (the fleet dock
    // lives there and must not move): it settles in place, it never travels.
    if (toolbar !== null) {
      tl.fromTo(toolbar,
        {autoAlpha: 0, y: descendPx(-6)},
        {autoAlpha: 1, y: 0, duration: s(160), ease: 'power1.out', clearProps: 'transform,opacity,visibility'}, 0);
    }
    if (stage !== null) {
      tl.fromTo(stage,
        {clipPath: 'inset(5% 0% 10% 0% round .55rem)', webkitClipPath: 'inset(5% 0% 10% 0% round .55rem)'},
        {clipPath: 'inset(0% 0% 0% 0% round .55rem)', webkitClipPath: 'inset(0% 0% 0% 0% round .55rem)',
          duration: s(STEP_OPEN_MS), ease: 'expo.out', clearProps: 'clipPath,webkitClipPath'}, 0);
    }
    colonyEntryCascade(tl, root, s(STEP_ITEMS_AT_MS));
    return tl;
  });
}

// ── the TARGET STEP (trade reward → «выбор карты-цели», one level deeper) ───

/** The step's room opens over the released working area (clip only — the
 *  stage frame, the hero planet and the crumb never move). */
const TARGET_STEP_OPEN_MS = 300;
const TARGET_STEP_ITEMS_AT_MS = 100;
const TARGET_STEP_CLOSE_MS = 200;

/**
 * THE TARGET STEP ARRIVING — the descend phrase one level in: the trade's
 * working area has already RELEASED in place (`--targeting`, a CSS pose on
 * the stage root), and the selector's zone UNFOLDS over it by clip while the
 * candidates surface from inside (`[data-unfold-item]` — the shared step
 * already marks its owner groups and status rail). Nothing is scaled: the
 * candidates are physical card faces and a fractional scale re-rasterizes
 * their text under the fade (the colony-entry lesson).
 */
export function playColonyTargetStepEnter(zone: HTMLElement): void {
  if (typeof window === 'undefined' || hiddenHost(zone)) {
    return;
  }
  if (consoleReducedMotionActive()) {
    gsap.fromTo(zone, {autoAlpha: 0}, {autoAlpha: 1, duration: 0.1, ease: 'power1.out', clearProps: 'opacity,visibility'});
    return;
  }
  const items = Array.from(zone.querySelectorAll<HTMLElement>('[data-unfold-item]'));
  if (items.length > 0) {
    // Hidden in the same task as the mount — the player must never see a
    // finished selector and then watch a window open around it.
    gsap.set(items, {autoAlpha: 0});
  }
  guardedDescend(zone, TARGET_STEP_ITEMS_AT_MS + 900, () => undefined, () => {
    const tl = gsap.timeline();
    tl.fromTo(zone,
      {
        autoAlpha: 0.72,
        clipPath: 'inset(7% 3% 9% 3% round .55rem)',
        webkitClipPath: 'inset(7% 3% 9% 3% round .55rem)',
      },
      {
        autoAlpha: 1,
        clipPath: 'inset(0% 0% 0% 0% round .55rem)',
        webkitClipPath: 'inset(0% 0% 0% 0% round .55rem)',
        duration: s(TARGET_STEP_OPEN_MS), ease: 'expo.out',
        clearProps: 'clipPath,webkitClipPath,opacity,visibility',
      }, 0);
    if (items.length > 0) {
      tl.fromTo(items,
        {autoAlpha: 0, y: descendPx(10)},
        {
          autoAlpha: 1, y: 0, duration: s(210), ease: 'power2.out', stagger: 0.03,
          clearProps: 'transform,opacity,visibility', overwrite: 'auto',
        }, s(TARGET_STEP_ITEMS_AT_MS));
    }
    return tl;
  });
}

/**
 * B — the same phrase back: the step folds INTO the working area it opened
 * over (short, quiet), and the caller drops the pose only in `done` so the
 * trade review is standing again before the step's DOM leaves.
 */
export function playColonyTargetStepLeave(zone: HTMLElement, done: () => void): void {
  if (typeof window === 'undefined' || hiddenHost(zone) || consoleReducedMotionActive()) {
    done();
    return;
  }
  // `finish` must be WIRED into the timeline — guardedDescend's own net is a
  // fallback (~+450 ms), and riding it alone holds B's fold for half a second.
  guardedDescend(zone, TARGET_STEP_CLOSE_MS + 260, done, (finish) => {
    return gsap.timeline({onComplete: finish}).to(zone, {
      autoAlpha: 0,
      clipPath: 'inset(6% 3% 8% 3% round .55rem)',
      webkitClipPath: 'inset(6% 3% 8% 3% round .55rem)',
      duration: s(TARGET_STEP_CLOSE_MS), ease: 'power2.in',
    });
  });
}

// ── the leave hook (focus → browse: cancel OR the confirm fold) ─────────────

export function colonyFocusLeaveHook(el: Element, done: () => void): void {
  if (typeof window === 'undefined' || hiddenHost(el)) {
    killDescendEpisode(el);
    unfoldedFrom = undefined;
    restoreBrowse(el);
    done();
    return;
  }
  const browse = browseOf(el);
  const surface = surfaceOf(el);
  const heroPlanet = heroPlanetOf(el);
  const items = cascadeItemsOf(el);
  const late = cascadeLateOf(el);
  const content = tileContentOf(el);
  const tilePlanet = tilePlanetOf(el);
  const tileSeat = tileSeatOf(el);
  const home = unfoldedFrom;
  unfoldedFrom = undefined;
  const quick = quickExitArmed;
  quickExitArmed = false;
  // The dossier leaving INTO the stage (A on «Осмотреть»): the enter of the
  // stage is armed as a hand-off, and this leave must neither restore the
  // browse layer nor fly the planet home — the stage is carrying it.
  const handingOff = handoffLeaveArmed;
  handoffLeaveArmed = false;

  // The tile's content comes back with the layer (it was released, not moved)
  // — restoring it now is invisible: the grid is still receded.
  if (content.length > 0) {
    gsap.set(content, {clearProps: 'transform,opacity,visibility'});
  }

  // THE HAND-OFF EXIT — the dossier steps back under the stage that takes its
  // place: a short recession, the browse layer stays parked, the tile's
  // planet stays dark (`unfoldedFrom` — the fold home — is kept for the
  // stage's own B). Restoring the browse here would flash the grid between
  // two surfaces that both stand over it.
  if (handingOff) {
    unfoldedFrom = home;
    guardedDescend(el, 240, done, (finish) => {
      return gsap.to(el, {
        autoAlpha: 0,
        scale: 0.992,
        transformOrigin: '50% 50%',
        duration: s(170),
        ease: 'power2.in',
        onComplete: finish,
      });
    });
    return;
  }
  if (consoleReducedMotionActive()) {
    guardedDescend(el, 140, done, (finish) => {
      restoreBrowse(el);
      return gsap.to(el, {autoAlpha: 0, duration: 0.1, ease: 'power1.in', onComplete: finish});
    });
    return;
  }

  // THE QUICK EXIT — a hand-off inside one resolution: the stage lets go with
  // a short quiet fade (a touch of recession, no fold, no re-materialized
  // overview) and the next phase's own opening carries the moment.
  if (quick) {
    guardedDescend(el, 260, done, (finish) => {
      restoreBrowse(el);
      return gsap.to(el, {
        autoAlpha: 0,
        scale: 0.988,
        transformOrigin: '50% 50%',
        duration: s(190),
        ease: 'power2.in',
        onComplete: finish,
      });
    });
    return;
  }

  const heroRect = heroPlanet?.getBoundingClientRect();
  // The hero's seat, read BEFORE the hero goes dark — the rect its browse twin flies home from.
  const heroSeatRect = heroSeatOf(el)?.getBoundingClientRect();
  const foldMs = FOLD_MS;
  guardedDescend(el, Math.max(PLANET_FLIP_BACK_MS, foldMs) + 160, done, (finish) => {
    const tl = gsap.timeline({onComplete: finish});
    // 0. The tiles behind come back to rest as the stage starts to let go, so
    //    the returning grid is already whole when it is revealed.
    resetTiles(el);
    // 1. The controls let go in place — the FINE PRINT first, exactly the
    //    reverse of the way it arrived, so the panel is already wordless by
    //    the time it starts folding (a fold with live text reads as a screen
    //    being yanked away). The BOUNDARY goes with them: a bordered rectangle
    //    shrinking into a tile is the very reading the entrance was rebuilt to
    //    remove, and it must not come back on the way out.
    descendCascadeOut(tl, late, s(CASCADE_OUT_MS), 0);
    descendCascadeOut(tl, items, s(CASCADE_OUT_MS), s(40));
    const edge = surfaceEdgeOf(el);
    if (edge !== null) {
      tl.to(edge, {autoAlpha: 0, duration: s(CASCADE_OUT_MS), ease: 'power1.in'}, 0);
    }
    // The single physical object: the stage's planet goes dark the moment its
    // browse twin starts flying home.
    if (heroPlanet !== null) {
      gsap.set(heroPlanet, {opacity: 0});
    }
    // 2. FOLD — the panel collapses back into the tile it opened from. On the
    //    CONFIRM path this is the tile the fleet is about to fly at: the fold
    //    literally hands the screen back to the traded colony.
    const folded = surface !== null &&
      descendFold(tl, surface, home?.rect, s(foldMs), s(40), home?.radius);
    tl.to(el, {autoAlpha: 0, duration: s(folded ? 90 : 110), ease: 'power2.in'}, s(folded ? foldMs - 20 : 0));
    // 3. The grid BREATHES BACK from the same press point, and the planet
    //    FLIPs home into the tile's medallion.
    if (browse !== null) {
      descendReturn(tl, browse, s(BROWSE_IN_MS), s(30));
    }
    if (tilePlanet !== null) {
      gsap.set(tilePlanet, {clearProps: 'opacity'});
      if (heroRect !== undefined && heroRect.width >= 10) {
        const from = descendFlipFrom(tilePlanet, heroRect);
        if (from !== undefined) {
          tl.fromTo(tilePlanet,
            {x: from.x, y: from.y, scale: from.scale, transformOrigin: 'top left'},
            {x: 0, y: 0, scale: 1, duration: s(PLANET_FLIP_BACK_MS), ease: 'power3.inOut', clearProps: 'transform', overwrite: 'auto'}, s(20));
        }
      }
    }
    // …and the CITY'S SEAT FLIPs home beside it, on the same clock: the hero's seat went dark with the hero, its
    // browse twin IS the seat now — in its own box in the tile's head.
    if (tileSeat !== null) {
      gsap.set(tileSeat, {clearProps: 'opacity'});
      if (heroSeatRect !== undefined && heroSeatRect.width >= 10) {
        const from = descendFlipFrom(tileSeat, heroSeatRect);
        if (from !== undefined) {
          tl.fromTo(tileSeat,
            {x: from.x, y: from.y, scale: from.scale, transformOrigin: 'top left'},
            {x: 0, y: 0, scale: 1, duration: s(PLANET_FLIP_BACK_MS), ease: 'power3.inOut', clearProps: 'transform', overwrite: 'auto'}, s(20));
        }
      }
    }
    return tl;
  });
}

/**
 * Undo the COMMIT RESPONSE. The lift and the neighbours' yield are inline
 * props on elements the recede does not own (the layer fades; its children
 * keep whatever was set on them), so they must be cleared explicitly on every
 * path back — otherwise the grid returns with one tile still enlarged and the
 * rest at 42 %, for the rest of the workspace's life.
 */
function resetTiles(el: Element): void {
  const tile = tileOf(el);
  if (tile !== null) {
    gsap.set(tile, {clearProps: 'transform'});
  }
  // (EVERY tile, never «the ones the cursor is not on»: the cursor may stand elsewhere than when they yielded.)
  const tiles = Array.from(rootOf(el)?.querySelectorAll<HTMLElement>('.con-colonies__slot .con-coltile, .con-colonies__dockslot .con-coltile') ?? []);
  if (tiles.length > 0) {
    gsap.set(tiles, {clearProps: 'opacity'});
  }
}

/** Restore the browse layer + released tile bits to their resting state. */
function restoreBrowse(el: Element): void {
  const browse = browseOf(el);
  if (browse !== null) {
    gsap.set(browse, {autoAlpha: 1, clearProps: 'transform,opacity,visibility'});
  }
  const content = tileContentOf(el);
  if (content.length > 0) {
    gsap.set(content, {clearProps: 'transform,opacity,visibility'});
  }
  const tilePlanet = tilePlanetOf(el);
  if (tilePlanet !== null) {
    gsap.set(tilePlanet, {clearProps: 'opacity'});
  }
  const tileSeat = tileSeatOf(el);
  if (tileSeat !== null) {
    gsap.set(tileSeat, {clearProps: 'transform,opacity'});
  }
  resetTiles(el);
}

/** Cancelled-pair hooks (the surface-motion idiom). */
export function colonyFocusEnterCancelledHook(el: Element): void {
  killDescendEpisode(el);
  // A killed timeline never runs its `clearProps`, so the two reveal waves
  // would stay at `autoAlpha: 0` for the stage's whole life — an entrance
  // that is interrupted must not cost the player the content.
  const hidden = revealablesOf(el);
  if (hidden.length > 0) {
    gsap.set(hidden, {clearProps: 'transform,opacity,visibility'});
  }
}

export function colonyFocusLeaveCancelledHook(el: Element): void {
  killDescendEpisode(el);
  // A cancelled leave means the stage STAYS — restore what the fold had
  // started to let go, then re-park the browse layer, the released tile
  // content and the planet (the enter hook's end state).
  const hidden = revealablesOf(el);
  if (hidden.length > 0) {
    gsap.set(hidden, {clearProps: 'transform,opacity,visibility'});
  }
  const browse = browseOf(el);
  if (browse !== null) {
    descendParkLayer(browse);
  }
  const content = tileContentOf(el);
  if (content.length > 0) {
    gsap.set(content, {autoAlpha: 0});
  }
  const tilePlanet = tilePlanetOf(el);
  if (tilePlanet !== null) {
    gsap.set(tilePlanet, {opacity: 0});
  }
  const heroPlanet = heroPlanetOf(el);
  if (heroPlanet !== null) {
    gsap.set(heroPlanet, {clearProps: 'opacity'});
  }
  const surface = surfaceOf(el);
  if (surface !== null) {
    gsap.set(surface, {clearProps: 'clipPath,webkitClipPath'});
  }
}
