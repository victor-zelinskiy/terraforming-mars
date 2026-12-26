/*
 * AN ANSWER THAT DID NOT LAND IS GIVEN AGAIN (the census of the faults, 2026-12-26 — its first sixty-eight questions).
 *
 * The attack's target, the Venus bonus, Ares' thresholds, a revealed card to buy: one lost answer, and the screen stood over the question the
 * server still asked, its button lit, and took no press for good. Each surface wrote «sent» on itself and lowered it on the NEXT VIEW — which
 * a move that was not made never brings. The lock is the press's now (`session/pressState.ts`), and `tests/console/pressDoors.spec.ts` holds
 * every such lock to it.
 *
 * THE PROPERTY: the pilot's own hands answer the question, the wire loses that answer, and the same hands answer it again on the screen —
 * and no judge of the page has a word to say. The questions are found by their KIND, wherever the engine's games ask them.
 */
import {expect} from 'chai';
import {bottleServer} from './bottleNode';
import {WireFault} from './bottleNet';
import {faultWalk} from './faultWalk';

const QUESTIONS: ReadonlyArray<{what: string, kind: RegExp, fault: WireFault}> = [
  {what: 'the attack\'s target', kind: /^or\{choiceContext\{mode=attack/, fault: 'network'},
  {what: 'Ares\' thresholds', kind: /^aresGlobalParameters/, fault: 'refused'},
  {what: 'the Venus bonus', kind: /venusBonusPrompt/, fault: 'error500'},
  {what: 'a revealed card to buy', kind: /deckPickPrompt\{companions/, fault: 'refused'},
  {what: 'the production to lose', kind: /^productionToLose/, fault: 'network'},
  {what: 'the card a resource goes to', kind: /resourceGainPrompt\{cardResource/, fault: 'stale'},
  // (The hand folds with its answer: it was the leak detector that stood it up again, with every chosen card forgotten.)
  {what: 'the cards of the hand to reveal', kind: /^card\{cards\[(?:few|many):\{\}\],showSelectAll,type=card\}/, fault: 'network'},
  // (A prelude that would burn: its answer refused, nothing is burnt — it stood four seconds over a word already said.)
  {what: 'a prelude to play that burns', kind: /^card\{cards\[1:\{\}\],deckPickPrompt\{mode=play,origin,payment/, fault: 'stale'},
  // (The advance that pays a draw: a server of a minute had its move rolled back under it, an unreadable answer left the draw with no screen.)
  {what: 'the hydronetwork\'s offer, never answered', kind: /deltaBonusPrompt/, fault: 'lost'},
  {what: 'the hydronetwork\'s offer, answered in no words', kind: /deltaBonusPrompt/, fault: 'malformed'},
  {what: 'a choice while the server is slow', kind: /mode=optional-effect.*discardPrompt/, fault: 'late'},
];
/** The games of the atlas that ask them. */
const SEEDS = [0, 1, 2, 3, 4, 5, 6, 12, 13, 16].map((n) => 5_000_000 + n);

describe('AN ANSWER THAT DID NOT LAND IS GIVEN AGAIN', function() {
  // A bottle boots a whole application, and the atlas plays ten games of the engine; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let pages: ReturnType<ReturnType<typeof bottleServer>['questionPages']> = [];
  before(() => {
    pages = bottleServer().questionPages(SEEDS);
  });

  for (const {what, kind, fault} of QUESTIONS) {
    it(`${what} — ${fault}`, async () => {
      const n = pages.findIndex((page) => kind.test(page.kind));
      expect(n, 'the games of the atlas ask it').to.be.at.least(0);
      const row = await faultWalk(n, pages[n], fault);
      expect(row.taken, `the answer went out and broke — ${row.log.slice(-300)}`).to.equal(true);
      expect(row.findings).to.deep.equal([]);
      expect(row.end).to.equal('done');
    });
  }
});
