/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE IDENTITY OF A RISE — «ПОДНИМАЕТСЯ ТОЛЬКО ТА КАРТА, ЧТО СРАБОТАЛА» (P82 Special Permit's polish, the owner's
 * field report of 2026-10-31: «иногда вместе с фактической картой сработавшего эффекта рядом поднимаются ещё ЛЕВЫЕ
 * карты, а иногда карта поднимается с левой картой ПОД ней»; contract `docs/claude/console/card-reaction.md`
 * § ИДЕНТИЧНОСТЬ ПОДЪЁМА). The director DECLARES every reactor it brings forward (`noteReactorRising` — before the
 * face moves, never after) and lets it go once it has settled (`noteReactorSettled`); this module reads the LIVE DOM
 * against that declaration and names every face the player can see moving that nobody declared:
 *
 *  - `foreign-face`         a painted layer face, or a face lifted in its place, whose group is not declared (a face
 *                           visibly SETTLING is its settle's declaration's — LAW C below);
 *  - `stacked-faces`        two painted layer faces overlapping more than a fifth of the smaller one;
 *  - `lift-carries-another` the element a lift in place moves holds ANOTHER card's face;
 *  - `two-instances`        one card both lifted in its place AND painted in the layer;
 *  - `warm-painted`         a WARM face (mounted ahead of its rise) painted.
 *
 * The verdicts are a READ — nothing here moves, waits or hides anything. The director asks after every step of a
 * chain (a rise, a settle) and the sentinel says it out loud in every build: `[reaction-identity] foreign face …` — red on
 * every e2e spec (`tests/e2e/consoleTest.ts` `reactionFaceGuard`). The e2e witness (`tests/e2e/reactionWitness.ts`)
 * runs the same five checks page-side every 16 ms against `__conReady().reaction` — the declaration published here.
 *
 * THE DECLARATION OF A LIFT ENDS WITH ITS SETTLE (LAW C — CI's game 599, #199: `foreign-face:Poseidon×2 … a face lifted in
 * its place that no rise of the chain declared`). A face lifted in its place comes down by a TWEEN (`settleInPlace`), and
 * its lift mark leaves only at that tween's end; the cut started that settle and dropped every declaration in the same
 * synchronous half — so for the settle's length the face wore its lift with nothing declared, and the witness read the
 * chain's own face as a lift nobody declared (the autopilot's B «Свернуть» presses during Poseidon's opening colony: a
 * hurry, then the cut). Every settle of a place therefore HANDS ITS DECLARATION OVER (`noteReactorSettling`): from then
 * the declaration is the SETTLE's, not the chain's — a cut drops the chain's standing reactors and leaves it — and it
 * ends with that settle, bound by its EVENTS, never by a guessed duration:
 *   · the settle's own end — the settle TWEEN's `onComplete` and `onInterrupt` alike (`settleInPlace` →
 *     `noteLiftSettled`, in that very call: a killed settle ends it too, and a later settle of the same face is never
 *     covered by an old declaration);
 *   · the face's own state — it is a declaration only while the face its settle marked still stands in the document
 *     wearing its SETTLE mark (`data-reaction-lifted="settling"`, written by `settleInPlace` for the length of its tween
 *     and taken off on every way out) and its key, and only while that tween still runs: the element leaving, a tween
 *     dropped without its callbacks, or a settle that never came (a place whose settle hangs — the receiving stage's
 *     timeline has no `onInterrupt` — or that settled another face), leaves nothing declared — never the place's
 *     promise, which may never settle;
 *   · the game screen's end (`sessionState`).
 * And it excuses ONE FACE, never a card: the face ITS OWN settle marked (the hand-over adopts what the settle it is
 * handed names — `PlaceSettle.settleMark` — and nothing else), stamped with its key (`data-reaction-settle-key`), while
 * that face visibly wears the settle AND its tween still runs (a settle dropped without its callbacks excuses nothing —
 * published, so the witness judges the same fact). Another face of the same card — a lift that is no settle (the mark
 * `1`), a settle nobody handed over, the mark with no key — is read against the standing reactors alone: the witness
 * still catches every lift no rise and no settle carries.
 */
import {CardName} from '@/common/cards/CardName';
import {sessionState} from '@/client/console/session/consoleSession';

export type RisenVia = 'place' | 'seat';

/**
 * One reactor the director has declared on screen: its group (the record's `seq`), its card, how it came forward —
 * and `settling` once its face is coming down in its place (the declaration is then its settle's — LAW C).
 */
export type DeclaredReactor = {key: string; seq: number; card: CardName; via: RisenVia; settling?: true};

/** The lift mark's value for the length of a settle (`settleInPlace`): the face is coming down, its lift still on. */
export const SETTLING_LIFT = 'settling';

/**
 * The key of the settling declaration that carries a face, written on that face at the hand-over and taken off with
 * its settle (an attribute — state written imperatively on an element): the readers excuse a settle per FACE by it.
 */
export const SETTLE_KEY_ATTR = 'data-reaction-settle-key';

/** What a settle that wears its mark tells the hand-over: the ONE face it marked, and whether its tween still runs. */
export type SettleMark = {readonly face: Element, readonly live: () => boolean};

/**
 * A place's settle as the hand-over receives it: `settleInPlace`'s promise carries its mark; any other settle (a host's
 * own motion that wears no lift mark, a place that lifted nothing, a settle wrapped on its way out) carries none.
 */
export type PlaceSettle = Promise<void> & {readonly settleMark?: SettleMark};

export type ReactionIdentityVerdictKind = 'foreign-face' | 'stacked-faces' | 'lift-carries-another' | 'two-instances' | 'warm-painted';

export type ReactionIdentityVerdict = {kind: ReactionIdentityVerdictKind; card: string; why: string};

/** The chain's STANDING reactors — declared before their faces move, let go after their settle (or by a cut). */
const declared = new Map<string, DeclaredReactor>();

/** A declaration handed to a settle: the one face that settle marked, and its tween's run. */
type Settling = {reactor: DeclaredReactor; face: Element; live: () => boolean};

/** The SETTLING declarations (LAW C) — each the settle's, until its own end; a cut leaves them. */
const settling = new Map<string, Settling>();

/** The groups let go without a rise (expired / summarized / cut), newest last — the probe's read. */
const letGo: Array<{card: CardName; seq: number; why: string}> = [];

/** Declare a reactor BEFORE its face moves (a lift in place, a seat at the stage). */
export function noteReactorRising(reactor: DeclaredReactor): void {
  declared.set(reactor.key, reactor);
}

/** A settling declaration lets its face go: its stamp comes off (only its own — a face a later settle carries keeps that one's). */
function unstamp(key: string, entry: Settling): void {
  if (entry.face.getAttribute(SETTLE_KEY_ATTR) === key) {
    entry.face.removeAttribute(SETTLE_KEY_ATTR);
  }
}

/** The reactor has settled / receded — its face no longer moves for the chain. */
export function noteReactorSettled(key: string): void {
  declared.delete(key);
  const entry = settling.get(key);
  if (entry !== undefined) {
    unstamp(key, entry);
    settling.delete(key);
  }
}

/**
 * A settling declaration still stands: its face is in the document, still wears its settle, still carries ITS key —
 * and the settle's tween still runs (a tween removed, cleared or paused without its callbacks carries nothing).
 */
function settlingStands(key: string, entry: Settling): boolean {
  const face = entry.face;
  return face.isConnected && face.getAttribute('data-reaction-lifted') === SETTLING_LIFT && face.getAttribute(SETTLE_KEY_ATTR) === key && entry.live();
}

/** The card the face a lift moves shows (its own hook, or the nearest one above it). */
function cardOfLifted(el: Element): string | undefined {
  const hook = hookOfLifted(el);
  return hook === null ? undefined : hookCardOf(hook);
}

/**
 * THE DECLARATION OF A LIFT ENDS WITH ITS SETTLE (LAW C). `settle` is a place's settle of the reactor `key`, already
 * STARTED — the caller hands the settle itself. A reactor lifted in its place leaves the chain's standing reactors here
 * and is declared SETTLING, handed THE FACE ITS OWN SETTLE MARKED (`settle.settleMark` — `settleInPlace`'s promise names
 * it) and stamped on it (`data-reaction-settle-key`): a cut (`clearDeclaredReactors`) leaves it, and it ends with THAT
 * settle — the very call that ends its tween, completed or killed (`noteLiftSettled`, from `settleInPlace`), or the face
 * no longer standing in the document wearing it, or its tween no longer running (read at every look). A reactor whose
 * settle marked no face of its card — a host whose emergence wears no lift mark (the receiving stage), a place that
 * lifted nothing, a settle that never came, a settle wrapped on its way out — is let go at once, whatever ANOTHER face of
 * the card wears: nothing is declared that its own settle does not carry. Returns `settle`, for the caller to wait on.
 */
export function noteReactorSettling(key: string, settle: PlaceSettle): Promise<void> {
  const reactor = declared.get(key);
  declared.delete(key);
  for (const [k, entry] of settling) {
    if (!settlingStands(k, entry)) {
      unstamp(k, entry);
      settling.delete(k);
    }
  }
  const mark = settle.settleMark;
  if (reactor !== undefined && reactor.via === 'place' && mark !== undefined && mark.face.isConnected && mark.live() &&
    mark.face.getAttribute('data-reaction-lifted') === SETTLING_LIFT && cardOfLifted(mark.face) === reactor.card) {
    mark.face.setAttribute(SETTLE_KEY_ATTR, key);
    settling.set(key, {reactor: {...reactor, settling: true}, face: mark.face, live: mark.live});
  }
  return settle;
}

/**
 * A SETTLE ENDED on `face` (`settleInPlace` — its `onComplete` or its `onInterrupt`, the mark already off — or a new lift
 * of the face): every declaration it carried ends in this very call, and its stamp comes off. Never a turn later — the
 * same face lifted and settled again right after is a NEW settle, and an old declaration must not come back to cover it.
 */
export function noteLiftSettled(face: Element): void {
  face.removeAttribute(SETTLE_KEY_ATTR);
  for (const [key, entry] of settling) {
    if (entry.face === face) {
      settling.delete(key);
    }
  }
}

/**
 * Every STANDING declaration dropped (a cut, an abort): the chain's reactors are gone. A face SETTLING keeps its
 * declaration — it is its settle's (LAW C), and it ends with it.
 */
export function clearDeclaredReactors(): void {
  declared.clear();
}

/** The game screen leaves: nothing stays declared — the faces leave with it. */
function endDeclaredReactors(): void {
  declared.clear();
  settling.forEach((entry, key) => unstamp(key, entry));
  settling.clear();
}
sessionState('reaction-identity', endDeclaredReactors, 394);

/** A group the chain let go without bringing it forward (named — never a silent drop). */
export function noteReactionLetGo(card: CardName, seq: number, why: string): void {
  letGo.push({card, seq, why});
  if (letGo.length > 16) {
    letGo.splice(0, letGo.length - 16);
  }
}

/**
 * The standing reactors, and the settling ones that still stand (a pure read — a void settling one is skipped). This is
 * what the witness reads: a settling declaration is published only while its face wears its settle and its tween runs.
 */
export function declaredReactors(): Array<DeclaredReactor> {
  return [...declared.values(), ...[...settling].filter(([key, entry]) => settlingStands(key, entry)).map(([, entry]) => entry.reactor)];
}

/** The readout `__conReady().reaction` publishes (the e2e witness's «declared»). */
export function reactionIdentitySnapshot(): {declared: Array<DeclaredReactor>, letGo: Array<{card: CardName, seq: number, why: string}>} {
  return {declared: declaredReactors(), letGo: [...letGo]};
}

/** Every product hook a card face stands on, with the attribute that names its card. */
const FACE_HOOK_ATTRS = ['data-reaction-home', 'data-composer-card', 'data-played-face', 'data-played-key'] as const;
export const CARD_FACE_HOOKS = '[data-reaction-home], [data-composer-card], [data-played-key]';

/** The card a hook element SHOWS (`data-played-face` beats the slot's key — the start shelf's loan). */
export function hookCardOf(el: Element): string | undefined {
  for (const attr of FACE_HOOK_ATTRS) {
    const v = el.getAttribute(attr);
    if (v !== null && v !== '') {
      return v;
    }
  }
  return undefined;
}

/** The hook element a lifted element belongs to (itself, or the nearest ancestor carrying a hook). */
function hookOfLifted(el: Element): Element | null {
  return el.matches(CARD_FACE_HOOKS) ? el : el.closest(CARD_FACE_HOOKS);
}

/**
 * The cards a LIFT TARGET carries besides `card`: every face hook inside the element that moves (its descendants) that
 * names another card. A lift moves its whole subtree — a wrapper holding two faces raises both.
 */
export function otherCardsInside(target: Element, card: string): Array<string> {
  const out: Array<string> = [];
  for (const el of Array.from(target.querySelectorAll(CARD_FACE_HOOKS))) {
    const name = hookCardOf(el);
    if (name !== undefined && name !== card && !out.includes(name)) {
      out.push(name);
    }
  }
  return out;
}

function painted(el: HTMLElement): boolean {
  if (typeof getComputedStyle !== 'function') {
    return false;
  }
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.display === 'none') {
    return false;
  }
  const opacity = Number.parseFloat(cs.opacity);
  if (Number.isFinite(opacity) && opacity <= 0.05) {
    return false;
  }
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2;
}

function overlapShare(a: DOMRect, b: DOMRect): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (w <= 0 || h <= 0) {
    return 0;
  }
  const smaller = Math.min(a.width * a.height, b.width * b.height);
  return smaller <= 0 ? 0 : (w * h) / smaller;
}

/** Two painted layer faces overlapping more than this share of the smaller one are STACKED. */
export const STACKED_FACE_SHARE = 0.2;

/**
 * THE FIVE CHECKS against the live DOM and the declaration — a pure read. `declaredNow` defaults to the director's
 * declaration; the e2e witness runs the same rules page-side.
 */
export function reactionIdentityVerdicts(root: Pick<Document, 'querySelectorAll'> = document, declaredNow: ReadonlyArray<DeclaredReactor> = declaredReactors()): Array<ReactionIdentityVerdict> {
  const out: Array<ReactionIdentityVerdict> = [];
  const byKey = new Map(declaredNow.map((d) => [d.key, d]));
  const liftedCards = new Set(declaredNow.filter((d) => d.via === 'place' && d.settling !== true).map((d) => d.card as string));
  // A SETTLING declaration excuses ONE face — the one stamped with its key, while it visibly wears the settle — never
  // another face of the same card (LAW C, per face).
  const settlingByKey = new Map(declaredNow.filter((d) => d.via === 'place' && d.settling === true).map((d) => [d.key, d.card as string]));
  const layerFaces: Array<{el: HTMLElement, card: string, rect: DOMRect}> = [];
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('.con-reaction__face'))) {
    if (!painted(el)) {
      continue;
    }
    const warm = el.getAttribute('data-reaction-warm');
    if (warm !== null) {
      out.push({kind: 'warm-painted', card: warm, why: 'a warm face (mounted ahead of its rise) is painted'});
      continue;
    }
    const card = el.getAttribute('data-reaction-card') ?? '?';
    const key = el.getAttribute('data-reaction-key') ?? '';
    const d = byKey.get(key);
    if (d === undefined || d.via !== 'seat') {
      out.push({kind: 'foreign-face', card, why: `a layer face (${key}) no rise of the chain declared`});
    }
    layerFaces.push({el, card, rect: el.getBoundingClientRect()});
  }
  for (let i = 0; i < layerFaces.length; i++) {
    for (let j = i + 1; j < layerFaces.length; j++) {
      const share = overlapShare(layerFaces[i].rect, layerFaces[j].rect);
      if (share > STACKED_FACE_SHARE) {
        out.push({kind: 'stacked-faces', card: `${layerFaces[i].card}+${layerFaces[j].card}`, why: `two layer faces overlap ${Math.round(share * 100)} %`});
      }
    }
  }
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-reaction-lifted]'))) {
    const hook = hookOfLifted(el);
    const card = hook === null ? undefined : hookCardOf(hook);
    if (card === undefined) {
      out.push({kind: 'foreign-face', card: '?', why: 'a lifted element on no card face'});
      continue;
    }
    const ownSettle = el.getAttribute('data-reaction-lifted') === SETTLING_LIFT && settlingByKey.get(el.getAttribute(SETTLE_KEY_ATTR) ?? '') === card;
    if (!liftedCards.has(card) && !ownSettle) {
      out.push({kind: 'foreign-face', card, why: 'a face lifted in its place that no rise of the chain declared'});
    }
    const others = otherCardsInside(el, card);
    if (others.length > 0) {
      out.push({kind: 'lift-carries-another', card, why: `the lift moves ${others.join(', ')} too`});
    }
    if (layerFaces.some((f) => f.card === card)) {
      out.push({kind: 'two-instances', card, why: 'lifted in its place AND painted in the layer'});
    }
  }
  return out;
}

const reported = new Set<string>();

/**
 * THE SENTINEL — after a step of the chain (`step`: a rise, a settle), every verdict said out loud once per
 * card × kind × step key. Every build (the e2e harness turns it red on every spec).
 */
export function checkReactionIdentity(step: string): Array<ReactionIdentityVerdict> {
  if (typeof document === 'undefined') {
    return [];
  }
  const verdicts = reactionIdentityVerdicts(document);
  for (const v of verdicts) {
    const id = `${step}|${v.kind}|${v.card}`;
    if (reported.has(id)) {
      continue;
    }
    reported.add(id);
    if (reported.size > 256) {
      reported.clear();
    }
    // A tag of its own (an INTEGRITY family — `classify.ts`): the wrong card on screen is a defect the developer receives.
    console.warn(`[reaction-identity] foreign face — ${v.kind}: ${v.card} at ${step} (${v.why})`);
  }
  return verdicts;
}

/** Test-only reset. */
export function resetReactionIdentity(): void {
  declared.clear();
  settling.forEach((entry, key) => unstamp(key, entry));
  settling.clear();
  letGo.splice(0);
  reported.clear();
}
