/*
 * ANOTHER HUMAN SEAT, ANSWERED OVER THE WIRE — how the browser autopilot plays the seats nobody presses for
 * (`tests/e2e/console-autopilot.spec.ts`): what it answers, and what it says when nothing was taken.
 *
 * FREEZE ZERO, CI #238 (game 159005): the second seat stood on «Фора»'s bonus menu — cards to play, an award, the
 * standard projects, a sale of patents — and the harness had ONE answer for it: the first branch, paid in M€ alone.
 * The server refused it, the menu had no plain option to fall back on, and the table waited ten minutes. Every stuck
 * game before it had left a special case of its own behind (a payment, a card a prompt asks for, the Hydronetwork's
 * mix…). So the seat has ONE answerer for every question: the engine fuzz's generator (`tests/fuzz/randomAnswer.ts`,
 * total by its type) over the facts of the seat's own page (`tests/fuzz/wireSeatFacts.ts`). What stays the harness's
 * own is WHERE the seat goes — `rivalSteering`, a purpose of the coverage each — and that too is drawn by the
 * generator, over a question narrowed to what is wanted of it.
 *
 * A QUESTION IS GIVEN UP ONLY WHEN ITS ANSWERS ARE SPENT, and then the game ends red: `answerSeat` says what was
 * OBSERVED (the seat, the question, how many answers, whether the bound was hit, the last refusals) and no more — a
 * question with no answer is the product's defect, a rule the answerer does not know is the harness's, and the seat
 * cannot tell one from the other.
 *
 * No browser and no server code here: the spec of the server runner (`tests/fuzz/rivalSeat.spec.ts`) plays whole
 * games through it.
 */
import {AppErrorResponse, STALE_PROMPT} from '../../src/common/app/AppErrorId';
import {CardModel} from '../../src/common/models/CardModel';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {PlayerInputModel} from '../../src/common/models/PlayerInputModel';
import {Random} from '../../src/common/utils/Random';
import {AnswerContext, DEFAULT_KNOBS, FuzzKnobs, NoLegalAnswer, randomAnswer, shuffled} from '../fuzz/randomAnswer';
import {SeatView, wireSeatFacts} from '../fuzz/wireSeatFacts';

/** How many DISTINCT answers one question is given before the pass, its last resort. */
export const ATTEMPTS = 24;
/** So many draws in a row with nothing new: the generator has no other answer to this question. */
export const BARREN_DRAWS = 60;
/** How many times one call reads the seat again because its question moved under the answer (never a refusal). */
export const REREADS = 12;

/** The generator's bias here: the PASS is the last resort, and a placement that was begun is never cancelled. */
export const SEAT_KNOBS: FuzzKnobs = {...DEFAULT_KNOBS, pass: 0, cancel: 0};

/**
 * THE STANDARD PROJECTS THAT TERRAFORM — what the other seat plays when it can afford one: a duo table whose rival
 * only took the menu's first branch or passed did not terraform, and stood for 28 generations until the press budget
 * capped it (CI's autopilot, game 52). The table must reach its end for the walk to see the whole game.
 */
export const TERRAFORMING_SP: ReadonlyArray<string> = ['Asteroid:SP', 'Aquifer', 'Greenery', 'Air Scrapping'];
/** The card ACTIONS a rival seat takes now and then — a move another console must SEE (Mars Nomads: the camp moved by another seat). */
export const RIVAL_ACTIONS: ReadonlySet<string> = new Set(['Mars Nomads']);

/** What came back for an answer. */
export type SeatReply =
  {kind: 'taken'} |
  /** The question had CHANGED under the answer (`STALE_PROMPT`): it was applied to nothing. */
  {kind: 'stale'} |
  /** Nothing came back (the connection was reset) — whether it was applied is read off the seat, never asked blind. */
  {kind: 'lost'} |
  {kind: 'refused', word: string};

/** A seat's own door, as its page has it: its view (`/api/player`), and an answer stamped with its question's number. */
export type SeatDoor = {
  read(): Promise<SeatView>,
  send(answer: InputResponse, promptId: number | undefined): Promise<SeatReply>,
};

/** An answer to try; `word` — what the walk's ledger calls it (`sp:Aquifer`, `pass`, `or#3`). */
export type SeatAnswer = {answer: InputResponse, word: string};
export type SeatRefusal = SeatAnswer & {said: string};

export type SeatMove = {refused: ReadonlyArray<SeatRefusal>} & (
  /** The seat is asked nothing (any more). */
  {kind: 'idle'} |
  {kind: 'answered', word: string} |
  /** No answer was taken: what was observed. */
  {kind: 'unanswered', why: string});

/** The reply of `/player/input` — the server's own mark of a stale answer, never its words. */
export function replyOf(status: number, body: string): SeatReply {
  if (status >= 200 && status < 300) {
    return {kind: 'taken'};
  }
  let id: AppErrorResponse['id'];
  try {
    id = (JSON.parse(body) as AppErrorResponse).id;
  } catch {
    id = undefined;
  }
  return id === STALE_PROMPT ? {kind: 'stale'} : {kind: 'refused', word: `${status} ${body.replace(/\s+/g, ' ').slice(0, 220)}`};
}

/** The option the engine itself marks as the pass (never a title); -1 — the question has none. */
export function passOf(asked: PlayerInputModel): number {
  return asked.type === 'or' ? asked.options.findIndex((option) => option.type === 'option' && option.warnings?.includes('pass') === true) : -1;
}

function contextOf(view: SeatView, top: boolean): AnswerContext {
  return {facts: wireSeatFacts(view), top, knobs: SEAT_KNOBS, visited: []};
}

function wordOf(asked: PlayerInputModel, answer: InputResponse): string {
  return answer.type !== 'or' ? asked.type : answer.index === passOf(asked) ? 'pass' : `${asked.type}#${answer.index}`;
}

/** The generator's answer, or why it has none. */
function drawn(model: PlayerInputModel, ctx: AnswerContext, rng: Random): InputResponse | NoLegalAnswer {
  try {
    return randomAnswer(model, ctx, rng);
  } catch (err) {
    if (err instanceof NoLegalAnswer) {
      return err;
    }
    throw err;
  }
}

/** The menu's trade: the fee and the colony, answered together (`Colonies.coloniesTradeAction`). */
export const isTradeOffer = (option: PlayerInputModel): boolean => option.type === 'and' && option.options.some((part) => part.type === 'colony');
/** How often a rival with a free fleet trades. */
export const RIVAL_TRADES = 0.25;

/**
 * WHERE THE SEAT GOES on its action menu, in order — each entry a purpose of the walk's coverage, each drawn by the
 * generator over the menu's branch NARROWED to the one card it wants (so a project's payment is the generator's, too):
 *   · now and then A CARD's ACTION OF ITS OWN that another console must SEE (stage 6, `scene:nomad-move-remote`: the
 *     rival's camp moved, the viewer's board telling the hop), BEFORE a project. The move's cell is its next question;
 *   · one menu in four A TRADE, when a fleet is free: what a colony pays its owners is paid to the viewer on somebody
 *     else's turn — the foreign half of the colonies, which a seat that only terraforms never shows (2026-12-12: no pass
 *     of the window met a rival's trade with the viewer's own look at the colonies open);
 *   · mostly A PROJECT THAT TERRAFORMS — EVERY one it can afford, in an order of its own: a refused one is followed by
 *     the next, never by a pass (the night count's duo tables stood on the cap with the oceans at 1 – 4 for forty
 *     generations), and only one that still DOES: the box's game 2125 named the five capped duos' cause — the seat
 *     bought «Астероид» every turn at +8 °C, and its M€ never reached the oceans. A project whose whole result is a
 *     maxed step is `standardProjectPreview.futile`;
 *   · a PASS now and then.
 * `watched` — the viewer looks at the colonies while this seat moves: a seat that can trade does.
 * Anything else of the question — and every other question — is the generator's own draw (`answerSeat`).
 */
export function rivalSteering(view: SeatView, rng: Random, watched = false): Array<SeatAnswer> {
  const asked = view.waitingFor;
  if (asked?.type !== 'or') {
    return [];
  }
  const out: Array<SeatAnswer> = [];
  const through = (index: number, narrowed: PlayerInputModel, word: string): void => {
    const response = drawn(narrowed, contextOf(view, false), rng);
    if (!(response instanceof NoLegalAnswer)) {
      out.push({answer: {type: 'or', index, response}, word});
    }
  };
  const seen = (card: CardModel): boolean => RIVAL_ACTIONS.has(card.name) && card.isDisabled !== true;
  const terraforms = (card: CardModel): boolean =>
    TERRAFORMING_SP.includes(card.name) && card.isDisabled !== true && card.standardProjectPreview?.futile === undefined;

  const acting = asked.options.findIndex((option) => option.type === 'card' && option.cards.some(seen));
  const action = asked.options[acting];
  if (action?.type === 'card' && rng.next() < 0.5) {
    through(acting, {...action, cards: action.cards.filter(seen).slice(0, 1)}, `or#${acting}`);
  }
  const trading = asked.options.findIndex(isTradeOffer);
  if (trading >= 0 && (watched || rng.next() < RIVAL_TRADES)) {
    through(trading, asked.options[trading], 'trade');
  }
  const projects = asked.options.findIndex((option) => option.type === 'projectCard' && option.cards.some(terraforms));
  const grid = asked.options[projects];
  if (grid?.type === 'projectCard' && rng.next() < 0.8) {
    for (const project of shuffled(rng, grid.cards.filter(terraforms))) {
      through(projects, {...grid, cards: [project]}, `sp:${project.name}`);
    }
  }
  const pass = passOf(asked);
  if (pass >= 0 && rng.next() < 0.3) {
    out.push({answer: {type: 'or', index: pass, response: {type: 'option'}}, word: 'pass'});
  }
  return out;
}

/** One question of the seat, and what was tried on it. */
type Question = {
  promptId: number | undefined,
  steered: Array<SeatAnswer>,
  tried: Set<string>,
  refused: Array<SeatRefusal>,
  /** The branches of an OR a refused answer went through. */
  branches: Set<number>,
  /** Why the generator has nothing more to offer, once it has said so. */
  spent?: string,
};

/**
 * THE GENERATOR's NEXT DRAW. Its first answer to a question is its own; after a refusal an OR is drawn over the
 * branches NO refused answer went through yet, and over all of them once each was — so a bound on the attempts never
 * leaves a live branch untried behind one that is refused in a hundred ways. (The pass is not among them: `answerSeat`
 * takes it last.)
 */
function nextDraw(asked: PlayerInputModel, question: Question, view: SeatView, rng: Random): InputResponse | NoLegalAnswer {
  if (asked.type !== 'or' || question.branches.size === 0) {
    return drawn(asked, contextOf(view, true), rng);
  }
  const pass = passOf(asked);
  const every = asked.options.map((_, index) => index).filter((index) => index !== pass);
  let none = new NoLegalAnswer('nothing but the pass is left of the OR');
  for (const branches of [every.filter((index) => !question.branches.has(index)), every]) {
    if (branches.length === 0) {
      continue;
    }
    const draw = drawn({...asked, options: branches.map((index) => asked.options[index])}, contextOf(view, true), rng);
    if (!(draw instanceof NoLegalAnswer)) {
      return draw.type === 'or' ? {...draw, index: branches[draw.index]} : draw;
    }
    none = draw;
  }
  return none;
}

/** The next answer nobody refused yet: the steering's, then the generator's within the bound, then the pass. */
function nextAnswer(asked: PlayerInputModel, question: Question, view: SeatView, rng: Random): SeatAnswer | undefined {
  const untried = (answer: InputResponse): boolean => !question.tried.has(JSON.stringify(answer));
  for (let steered = question.steered.shift(); steered !== undefined; steered = question.steered.shift()) {
    if (untried(steered.answer)) {
      return steered;
    }
  }
  for (let barren = 0; question.spent === undefined && question.tried.size < ATTEMPTS; barren++) {
    const draw = barren < BARREN_DRAWS ? nextDraw(asked, question, view, rng) : undefined;
    if (draw === undefined) {
      question.spent = `${BARREN_DRAWS} draws in a row gave no other answer`;
    } else if (draw instanceof NoLegalAnswer) {
      question.spent = `the generator has no other — ${draw.message}`;
    } else if (untried(draw)) {
      return {answer: draw, word: wordOf(asked, draw)};
    }
  }
  const pass = passOf(asked);
  const passing: InputResponse = {type: 'or', index: pass, response: {type: 'option'}};
  return pass >= 0 && untried(passing) ? {answer: passing, word: 'pass'} : undefined;
}

/** Why the seat was read again with no answer counted. */
type Rereads = {stale: number, lost: number, replaced: number};

/** WHAT WAS OBSERVED of a question no answer was taken for (see the header). */
function unansweredWord(view: SeatView, asked: PlayerInputModel, question: Question, rereads: Rereads | undefined): string {
  const title = typeof asked.title === 'string' ? asked.title : asked.title.message;
  const options = asked.type === 'or' ? ` options ${asked.options.map((option) => option.type).join(',')} (refused through ${[...question.branches].sort((a, b) => a - b).join(',') || 'none'})` : '';
  const tried = question.refused.length;
  const bound = rereads !== undefined ?
    `the bound of ${REREADS} re-reads was hit (stale ${rereads.stale} · reply lost ${rereads.lost} · replaced after a refusal ${rereads.replaced})` :
    question.spent === undefined ? `the bound of ${ATTEMPTS} was hit` : `the bound of ${ATTEMPTS} was NOT hit: ${question.spent}`;
  const pass = passOf(asked) < 0 ? 'it has no pass' : question.branches.has(passOf(asked)) ? 'its pass was refused too' : 'its pass was not reached';
  // (The last refusals, each word once with its count: the server says the same of a dozen payments.)
  const said = new Map<string, number>();
  for (const refusal of question.refused) {
    said.set(refusal.said, (said.get(refusal.said) ?? 0) + 1);
  }
  const last = [...new Set(question.refused.map((refusal) => refusal.said).reverse())].slice(0, 3).map((word) => `${word} (${said.get(word)}×)`);
  return `the seat ${view.thisPlayer.name} (${view.thisPlayer.color}) stands on ${asked.type} «${title}»${options} in generation ${view.game.generation} — ` +
    `${tried} distinct answer(s) tried, none taken; ${bound}; ${pass}; last refusals: ${last.join(' | ') || 'none'}. ` +
    'Observed, not judged: the question may have no answer the server takes (a defect of the product), or the answerer does not know its rule';
}

/**
 * THE SEAT ANSWERS ITS QUESTION — the steering's answers first, then the generator's: up to `ATTEMPTS` DISTINCT ones,
 * then the pass. The view is read before every answer (what a question offers may move); an answer that met another
 * question than it was made for (`stale`), or whose reply was lost, is no refusal: the seat is read again, `REREADS`
 * times a call — and a question that is a NEW one starts its count anew.
 */
export async function answerSeat(door: SeatDoor, steering: (view: SeatView) => ReadonlyArray<SeatAnswer>, rng: Random): Promise<SeatMove> {
  let question: Question | undefined;
  let reply: SeatReply | undefined;
  const refused: Array<SeatRefusal> = [];
  const rereads: Rereads = {stale: 0, lost: 0, replaced: 0};
  for (;;) {
    const view = await door.read();
    const asked = view.waitingFor;
    if (asked === undefined) {
      return {kind: 'idle', refused};
    }
    if (question === undefined || question.promptId !== asked.promptId) {
      // (A question that came in place of a REFUSED one is a re-read too: a seat is never chased for ever.)
      rereads.replaced += reply?.kind === 'refused' ? 1 : 0;
      question = {promptId: asked.promptId, steered: [...steering(view)], tried: new Set(), refused: [], branches: new Set()};
    }
    if (rereads.stale + rereads.lost + rereads.replaced > REREADS) {
      return {kind: 'unanswered', why: unansweredWord(view, asked, question, rereads), refused};
    }
    const next = nextAnswer(asked, question, view, rng);
    if (next === undefined) {
      return {kind: 'unanswered', why: unansweredWord(view, asked, question, undefined), refused};
    }
    reply = await door.send(next.answer, asked.promptId);
    if (reply.kind === 'taken') {
      return {kind: 'answered', word: next.word, refused};
    }
    if (reply.kind === 'refused') {
      const refusal = {...next, said: reply.word};
      question.tried.add(JSON.stringify(next.answer));
      question.refused.push(refusal);
      refused.push(refusal);
      if (next.answer.type === 'or') {
        question.branches.add(next.answer.index);
      }
    } else {
      rereads[reply.kind]++;
    }
  }
}
