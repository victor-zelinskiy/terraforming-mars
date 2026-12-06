/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A SCREEN'S PROMISE IS THE SERVER'S QUESTION (the owner, 2026-12-06; #279).
 *
 * THE FIELD. The final greenery's plate promised «Ⓐ Разместить озеленение» while the server's question offered NO cell:
 * a law (RX35 Diverted Research) had replaced the greenery by data, so the placing branch was a plain option. The board
 * took no focus, the player read a freeze and skipped — and the game's own diagnostics said «no problem» and sent
 * nothing. Every judge it has reads the FLOW (a beat, a hold, a frame, a bar with no verb); none read what a verb SAYS.
 * The bar offered an enabled A, the press was taken, the question stood answerable: by every book, a healthy screen.
 *
 * THE CONTRACT. A verb that names an ACT tied to the question — «place a greenery», «choose the recipient card», «exchange
 * plants for data» — is a PROMISE of an input of that shape in the server's live question. The verb's producer says so
 * structurally, from its own branch (never from the title — invariant 1): `ConsoleTaskSummary.promise` beside its
 * `openKey`, a `ConsoleCommand.promise` beside its label. The command bar paints the promise beside the verb it belongs
 * to (`data-promise` / `data-promise-verb` on the command), so what is judged is what the pad offers, word for word.
 *
 *     an enabled verb promises an input of shape S  ∧  the server's question holds no input of shape S
 *
 * is a broken contract: said ONCE per spell through the one door for it (`[invariant] screen-promise:<verb>:<prompt>`),
 * with what stood. It ends nothing and cures nothing (the plate is no net) — it makes sure somebody HEARS: Sentry, the
 * e2e gate, the bottle and the autopilot harvest `[invariant]` lines by construction.
 *
 * WHAT A NEUTRAL VERB PROMISES — nothing. «Открыть», «Вернуться к решению», «Открыть Парламент» open a surface; what
 * the surface then asks is that surface's contract. A DISABLED verb promises nothing either: it says the act is
 * blocked, with its reason (invariant 2).
 *
 * PURE: the judge over a prompt, and the spell over the looks; the supervisor samples the bar and the applied view
 * (`supervisorController`).
 */

import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {unanswerableReason} from '@/common/inputs/promptAnswerable';

/**
 * The SHAPE of input a verb commits to:
 *  · `space`  — a cell of the board: a `SelectSpace` that lists at least one cell;
 *  · `card`   — a card pick: a `SelectCard` that lists at least one card, or a card-resource DISTRIBUTION over at least
 *               one card (its amounts ARE cards — the server's `cardResourceDistributionPrompt` says so; its answer
 *               picks the recipients);
 *  · `option` — a plain press the question answers: a `SelectOption`.
 */
export type PromiseNeeds = 'space' | 'card' | 'option';

const NEEDS: ReadonlyArray<string> = ['space', 'card', 'option'];

/** A painted `data-promise` read back: a shape this contract knows, or nothing. */
export function isPromiseNeeds(value: string | null): value is PromiseNeeds {
  return value !== null && NEEDS.includes(value);
}

/** A verb's promise: the verb (an English i18n key — the label it rides) and the input shape it commits to. */
export type TaskPromise = {verb: string, needs: PromiseNeeds};

/** The promise of a verb — the one constructor every producer uses, so the verb and its label are one string. */
export function promiseOf(verb: string, needs: PromiseNeeds): TaskPromise {
  return {verb, needs};
}

/** What one shape is, in a reader's words (the line). */
const NEEDS_WORDS: Readonly<Record<PromiseNeeds, string>> = {
  space: 'a cell of the board',
  card: 'a card pick',
  option: 'an option to press',
};

/** Does this ONE input (no descent) answer the promised shape? */
function answers(needs: PromiseNeeds, input: PlayerInputModel): boolean {
  switch (needs) {
  case 'space':
    return input.type === 'space' && (input.spaces ?? []).length > 0;
  case 'card':
    if (input.type === 'card') {
      return (input.cards ?? []).length > 0;
    }
    return input.type === 'and' && (input.cardResourceDistributionPrompt?.cards ?? []).length > 0;
  case 'option':
    return input.type === 'option';
  }
}

/** The question's nested inputs — an `or`'s branches, an `and`'s parts (nothing else nests an input the pad answers). */
function childrenOf(input: PlayerInputModel): ReadonlyArray<PlayerInputModel> {
  return input.type === 'or' || input.type === 'and' ? input.options ?? [] : [];
}

/** Is an input of the promised shape anywhere in the question's tree? */
export function questionOffers(needs: PromiseNeeds, wf: PlayerInputModel): boolean {
  if (answers(needs, wf)) {
    return true;
  }
  return childrenOf(wf).some((child) => questionOffers(needs, child));
}

/**
 * The question's SHAPE, for the line: `or[option · option]`, `or[space(12) · option]`, `card(3)` — the input types the
 * pad could answer, each with its count where it lists one. Two levels deep is what any promise has ever needed.
 */
export function questionShape(wf: PlayerInputModel | undefined, depth = 0): string {
  if (wf === undefined) {
    return 'nothing';
  }
  const count = wf.type === 'space' ? `(${(wf.spaces ?? []).length})` :
    wf.type === 'card' ? `(${(wf.cards ?? []).length})` : '';
  const children = childrenOf(wf);
  if (children.length === 0) {
    return `${wf.type}${count}`;
  }
  return depth >= 2 ? `${wf.type}[…${children.length}]` : `${wf.type}[${children.map((child) => questionShape(child, depth + 1)).join(' · ')}]`;
}

/**
 * THE JUDGE, for one look: is the promise broken by the server's live question? `undefined` = kept (or nothing was
 * promised); else the reason, naming the verb and what the question holds.
 */
export function screenPromiseBroken(promise: TaskPromise | undefined, waitingFor: PlayerInputModel | undefined): string | undefined {
  if (promise === undefined) {
    return undefined;
  }
  if (waitingFor === undefined) {
    return `«${promise.verb}» promises ${NEEDS_WORDS[promise.needs]} (${promise.needs}) — the server asks nothing`;
  }
  if (questionOffers(promise.needs, waitingFor)) {
    return undefined;
  }
  return `«${promise.verb}» promises ${NEEDS_WORDS[promise.needs]} (${promise.needs}) — the server's question offers none: ${questionShape(waitingFor)}`;
}

/** The verb as a word of the CLASS (`place-a-greenery`) — fixed words, never prose with spaces (diagnostics law 24). */
export function verbKey(verb: string): string {
  return verb.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'verb';
}

/**
 * The invariant's CLASS words after its module word: `<verb>:<prompt type>` — one class per verb and question type
 * (`invariant/broken/screen-promise:place-a-greenery:or`). The module word is written at the door's call itself
 * (`invariantBroken('screen-promise:…', …)` on one line — where `npm run diag -- where` finds it).
 */
export function screenPromiseClass(promise: TaskPromise, waitingFor: PlayerInputModel | undefined): string {
  return `${verbKey(promise.verb)}:${waitingFor?.type ?? 'none'}`;
}

/** A promise as the bar paints it: the control that carries it, and the promise (an enabled command only — see the header). */
export type PaintedPromise = {control: string, promise: TaskPromise};

/**
 * THE SPELL — what the supervisor keeps between looks: the broken promise standing (its key and since when), and the
 * one already said. A broken promise is judged once it has stood ONE look after the first (`PROMISE_STANDING_MS`): the
 * statement is structural — a branch of a summary against the question it was made from — and needs no grace of the
 * arbiter's; the one look only makes sure the bar and the view the tick read were one picture.
 */
export type PromiseSpell = {standing: string, since: number, told: string};

export const PROMISE_STANDING_MS = 1_000;

export function initialPromiseSpell(): PromiseSpell {
  return {standing: '', since: 0, told: ''};
}

/** What one look says (at most one line: the first broken promise of the bar). */
export type PromiseLook = {state: PromiseSpell, say?: {cls: string, what: string}, broken?: string};

/**
 * One look of the supervisor: the promises the bar paints, judged against the applied view's question (`asked` — its
 * `<type>#<promptId>`, the spell's word for «the same question»). Says a broken promise ONCE per spell; the spell ends
 * when no painted promise is broken any more (the verb went, the question changed, the promise is kept).
 *
 * A QUESTION THAT IS DEAD AS A WHOLE (`promptAnswerable.unanswerableReason` — a cell asked with no legal cell, an OR
 * whose every branch is dead) is not judged here: the supervisor names it already (`[question] unanswerable`), and a
 * verb over it is a line of that one incident, never a second record.
 */
export function observeScreenPromise(state: PromiseSpell, now: number, painted: ReadonlyArray<PaintedPromise>,
  waitingFor: PlayerInputModel | undefined, asked: string): PromiseLook {
  if (unanswerableReason(waitingFor) !== undefined) {
    return {state: initialPromiseSpell()};
  }
  for (const {control, promise} of painted) {
    const broken = screenPromiseBroken(promise, waitingFor);
    if (broken === undefined) {
      continue;
    }
    const key = `${asked}|${control}|${promise.verb}|${promise.needs}`;
    const since = state.standing === key ? state.since : now;
    const stood = now - since;
    if (stood < PROMISE_STANDING_MS || state.told === key) {
      return {state: {...state, standing: key, since}, broken};
    }
    return {
      state: {standing: key, since, told: key},
      broken,
      say: {cls: screenPromiseClass(promise, waitingFor), what: `the ${control} verb ${broken} (asked ${asked})`},
    };
  }
  return {state: initialPromiseSpell()};
}
