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
 */
import {sessionState} from '@/client/console/session/consoleSession';
import {onPressUnlanded, pressCanBeTaken} from '@/client/console/transport/pressUnwind';

/** The shared «this slot is empty» rule of the cascade: opacity 0 at once, with no transition. */
export const HIDDEN_SOURCE_CLASS = 'con-deal-hold';

export type SourcesTicket = {
  /** Hide these cards: their copies stand over them. */
  hide(cards: ReadonlyArray<HTMLElement>): void,
};

/** The newest press's cards — a press before it is answered, and what it hid has left with the answer. */
let ofThePress: {hidden: Array<HTMLElement>, gone: boolean} = {hidden: [], gone: true};

function giveSourcesBack(): void {
  ofThePress.gone = true;
  ofThePress.hidden.forEach((card) => card.classList.remove(HIDDEN_SOURCE_CLASS));
  ofThePress.hidden = [];
}

// (After the scenes of the press have gone: their flying copies stand over these very cards.)
const pressArm = onPressUnlanded('hidden-sources', giveSourcesBack, 154, {withoutPress: true});

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
sessionState('hidden-sources', giveSourcesBack, 635);

/** Taken in the turn the press is made, before it: the cards hidden through it are that press's. */
export function sourcesOfThePress(): SourcesTicket {
  const own = {hidden: [] as Array<HTMLElement>, gone: false};
  if (pressCanBeTaken()) {
    ofThePress = own;
    pressArm.raise();
  }
  // (…else a press is on its way already, and this exit makes none: the cards of THAT press stay the ones to give back.)
  return {
    hide: (cards) => {
      if (own.gone) {
        return;
      }
      cards.forEach((card) => card.classList.add(HIDDEN_SOURCE_CLASS));
      own.hidden.push(...cards);
    },
  };
}
