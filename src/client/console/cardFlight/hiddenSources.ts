/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A CARD HIDDEN FOR A PRESS THAT DID NOT LAND IS GIVEN BACK (FREEZE ZERO, stage 9 — the first word a shadow proved true: «a cursor on a
 * card that is not painted», Autopilot 51904951597, three times in two games).
 *
 * The moment a flying copy stands over a card, the card itself is hidden — a class written on the element, outside every binding. It was
 * never taken off: «the source is leaving, the answer's render removes it». A press the server refused, or whose answer was lost, has
 * no such render: the question stands, the grid is the same grid, and the picked card stayed invisible in it for as long as the question
 * did — a gap under the cursor in the draft and in the purchase alike, on any network that stumbled once.
 *
 * So whoever hides a source for a press takes that press's TICKET in the turn it is made (`sourcesOfThePress`) and hides through it. The
 * transport's one pass for a press that did not land (`pressUnwind.ts`) brings the cards back — and a ticket whose press is already gone
 * hides nothing: a commit may leave three frames before the copies stand over the cards, and a dead network answers sooner. Many exits send
 * nothing at all (a card taken off a reveal): their arm is let go in silence.
 *
 * THE REJECTED CARDS OF THE SAME ANSWER ARE NO DIFFERENT: they tumble to the discard by a mark on the element, before the press is made
 * (`leavesWithThePress`), and are hidden by it for good. What left before a press is that press's, whoever sends it.
 *
 * …AND ONES THAT LEAVE AFTER IT (2026-12-29, the monkey on a broken wire): a pick off the deck sends first and clears the row once the kept card has lifted.
 * The refusal came sooner; the card then left for a press that was gone, and the question stood again with one of its two cards missing. Every press is
 * therefore booked as it is sent, and who clears later takes its ticket at the press: `leave` says no when that press did not land.
 */
import {sessionState} from '@/client/console/session/consoleSession';
import {onPressUnlanded, pressCanBeTaken} from '@/client/console/transport/pressUnwind';
import {onSubmitTicket} from '@/client/console/transport/submitTicket';

/** The shared «this slot is empty» rule of the cascade: opacity 0 at once, with no transition. */
export const HIDDEN_SOURCE_CLASS = 'con-deal-hold';

export type SourcesTicket = {
  /** Hide these cards: their copies stand over them. */
  hide(cards: ReadonlyArray<HTMLElement>): void,
  /** A card is about to leave by a mark of its own, `giveBack` its way home. `false` — the press did not land, and nothing leaves. */
  leave(giveBack: () => void): boolean,
};

/** One press's cards: how each is given back. `gone` — it did not land, and they were; `over` — its submit has ended. */
type OfAPress = {undo: Array<() => void>, gone: boolean, over: boolean};
const nobodys = (): OfAPress => ({undo: [], gone: false, over: true});

/** The newest press's cards — a press before it is answered, and what it hid has left with the answer. */
let ofThePress: OfAPress = nobodys();
/** What left BEFORE its press was made (the rejected cards of a pick tumble first): the next press's. */
let leaving: Array<() => void> = [];

function giveSourcesBack(): void {
  ofThePress.gone = true;
  ofThePress.undo.splice(0).forEach((giveBack) => giveBack());
}

// (After the scenes of the press have gone: their flying copies stand over these very cards.)
const pressArm = onPressUnlanded('hidden-sources', giveSourcesBack, 154, {withoutPress: true});

// EVERY press takes what left just before it, a ticket of its own or none; and a submit that has ended has no more cards to hide: what
// leaves after it is the next press's.
onSubmitTicket((ticket) => {
  if (!ticket.accepted) {
    return;
  }
  if (ofThePress.gone || ofThePress.over) {
    ofThePress = {undo: leaving.splice(0), gone: false, over: false};
    pressArm.raiseForAnswer();
  }
  const own = ofThePress;
  void ticket.settled.then(() => {
    own.over = true;
  });
});

function resetHiddenSources(): void {
  ofThePress = nobodys();
  leaving = [];
}
// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('hidden-sources', resetHiddenSources, 635);

/** Taken in the turn the press is made, before it: the cards hidden through it, and those that left just before, are that press's. */
export function sourcesOfThePress(): SourcesTicket {
  // (An exit takes it as it lifts, and its host as it sends: one press, one ticket.)
  let own = ofThePress;
  if (!pressArm.unsent() || own.gone || own.over) {
    own = {undo: [], gone: false, over: false};
    if (pressCanBeTaken()) {
      own.undo.push(...leaving.splice(0));
      ofThePress = own;
      pressArm.raise();
    }
    // (…else a press is on its way already, and this exit makes none: the cards of THAT press stay the ones to give back.)
  }
  return {
    hide: (cards) => {
      if (own.gone) {
        return;
      }
      cards.forEach((card) => card.classList.add(HIDDEN_SOURCE_CLASS));
      own.undo.push(() => cards.forEach((card) => card.classList.remove(HIDDEN_SOURCE_CLASS)));
    },
    leave: (giveBack) => {
      if (!own.gone) {
        own.undo.push(giveBack);
      }
      return !own.gone;
    },
  };
}

/** A card leaves its place with the player's answer, by a mark on its element: how it is given back if the answer does not land. */
export function leavesWithThePress(giveBack: () => void): void {
  (ofThePress.gone || ofThePress.over ? leaving : ofThePress.undo).push(giveBack);
}
