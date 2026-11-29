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
 *   · the face's own state — it is a declaration only while a face it was handed still stands in the document wearing
 *     its SETTLE mark (`data-reaction-lifted="settling"`, written by `settleInPlace` for the length of its tween and taken
 *     off on every way out): the element leaving, or a settle that never came (a place whose settle hangs — the
 *     receiving stage's timeline has no `onInterrupt` — or that settled another face), leaves nothing declared — never
 *     the place's promise, which may never settle;
 *   · the game screen's end (`sessionState`).
 * And it excuses only a face that is visibly SETTLING: a lift of the same card that is no settle (the mark `1`) is read
 * against the standing reactors alone — the witness still catches every lift no rise and no settle carries.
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

export type ReactionIdentityVerdictKind = 'foreign-face' | 'stacked-faces' | 'lift-carries-another' | 'two-instances' | 'warm-painted';

export type ReactionIdentityVerdict = {kind: ReactionIdentityVerdictKind; card: string; why: string};

/** The chain's STANDING reactors — declared before their faces move, let go after their settle (or by a cut). */
const declared = new Map<string, DeclaredReactor>();

/** A declaration handed to a settle: the faces of its card that were wearing that settle when it was handed over. */
type Settling = {reactor: DeclaredReactor; faces: ReadonlyArray<Element>};

/** The SETTLING declarations (LAW C) — each the settle's, until its own end; a cut leaves them. */
const settling = new Map<string, Settling>();

/** The groups let go without a rise (expired / summarized / cut), newest last — the probe's read. */
const letGo: Array<{card: CardName; seq: number; why: string}> = [];

/** Declare a reactor BEFORE its face moves (a lift in place, a seat at the stage). */
export function noteReactorRising(reactor: DeclaredReactor): void {
  declared.set(reactor.key, reactor);
}

/** The reactor has settled / receded — its face no longer moves for the chain. */
export function noteReactorSettled(key: string): void {
  declared.delete(key);
  settling.delete(key);
}

/** The faces of `card` wearing a settle right now (`data-reaction-lifted="settling"` on a lift target of its hook). */
function settlingFacesOf(card: string): Array<Element> {
  if (typeof document === 'undefined') {
    return [];
  }
  return Array.from(document.querySelectorAll(`[data-reaction-lifted="${SETTLING_LIFT}"]`)).filter((el) => {
    const hook = hookOfLifted(el);
    return hook !== null && hookCardOf(hook) === card;
  });
}

/** A settling declaration still stands: a face it was handed is in the document and still wears its settle. */
function settlingStands(entry: Settling): boolean {
  return entry.faces.some((el) => el.isConnected && el.getAttribute('data-reaction-lifted') === SETTLING_LIFT);
}

/**
 * THE DECLARATION OF A LIFT ENDS WITH ITS SETTLE (LAW C). `settle` is a place's settle of the reactor `key`, already
 * STARTED — the caller hands the settle itself, so its face wears the settle mark by now. A reactor lifted in its place
 * leaves the chain's standing reactors here and is declared SETTLING, handed the faces of its card that wear a settle:
 * a cut (`clearDeclaredReactors`) leaves it, and it ends with THOSE settles — the very call that ends a settle tween,
 * completed or killed (`noteLiftSettled`, from `settleInPlace`), or the faces no longer standing in the document wearing
 * it (read at every look). A reactor whose place shows no settling face — a host whose emergence wears no lift mark (the
 * receiving stage), a place that lifted nothing, a settle that never came — is let go at once: nothing is declared that
 * a settle does not carry. Returns `settle`, for the caller to wait on.
 */
export function noteReactorSettling(key: string, settle: Promise<void>): Promise<void> {
  const reactor = declared.get(key);
  declared.delete(key);
  for (const [k, entry] of settling) {
    if (!settlingStands(entry)) {
      settling.delete(k);
    }
  }
  if (reactor !== undefined && reactor.via === 'place') {
    const faces = settlingFacesOf(reactor.card);
    if (faces.length > 0) {
      settling.set(key, {reactor: {...reactor, settling: true}, faces});
    }
  }
  return settle;
}

/**
 * A SETTLE ENDED on `face` (`settleInPlace` — its `onComplete` or its `onInterrupt`, the mark already off): every
 * declaration it carried ends in this very call. Never a turn later — the same face lifted and settled again right
 * after is a NEW settle, and an old declaration must not come back to cover it.
 */
export function noteLiftSettled(face: Element): void {
  for (const [key, entry] of settling) {
    if (entry.faces.includes(face)) {
      const left = entry.faces.filter((el) => el !== face);
      if (left.length === 0) {
        settling.delete(key);
      } else {
        settling.set(key, {...entry, faces: left});
      }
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

/** The standing reactors, and the settling ones that still stand (a pure read — a void settling one is skipped). */
export function declaredReactors(): Array<DeclaredReactor> {
  return [...declared.values(), ...[...settling.values()].filter(settlingStands).map((entry) => entry.reactor)];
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
  // A SETTLING declaration excuses a face that is visibly settling — never another lift of the same card (LAW C).
  const settlingCards = new Set(declaredNow.filter((d) => d.via === 'place' && d.settling === true).map((d) => d.card as string));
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
    if (!liftedCards.has(card) && !(settlingCards.has(card) && el.getAttribute('data-reaction-lifted') === SETTLING_LIFT)) {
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
  settling.clear();
  letGo.splice(0);
  reported.clear();
}
