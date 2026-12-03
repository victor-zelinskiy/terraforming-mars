import {expect} from 'chai';
import {consoleStartState, deploymentJourneyItems, projectsChapterExists} from '@/client/console/consoleStartState';

/*
 * THE «ПРОЕКТЫ» CHAPTER IS A PURCHASE — NEVER A HAND (`projectsChapterExists`).
 *
 * The deployment's rail read «cards were bought» off the hand whenever the wizard's picks were empty. A prelude that
 * DRAWS fills the hand: the rail gained «ПРОЕКТЫ ✓» for a purchase that never happened — a chapter joining as work
 * already done, its neighbours displaced 239 px in one frame, and the same step back when the scene completed (the
 * motion-continuity witness on the box, 2026-12-03, three drawing scenes of three).
 */
describe('the «ПРОЕКТЫ» chapter of the start\'s rail is a purchase, never a hand', () => {
  /** The rule AS IT WAS (the planted control): the picks, else «the hand is not empty». */
  const asItWas = (s: {picked: number, hand: number}): boolean => s.picked > 0 || s.hand > 0;

  it('CONTROL — as it was, a hand a prelude drew reads as a purchase', () => {
    expect(asItWas({picked: 0, hand: 3}), 'the defect: three drawn cards, «ПРОЕКТЫ ✓» on the rail').to.equal(true);
  });

  it('a hand drawn AFTER the purchase window says nothing: no chapter', () => {
    expect(projectsChapterExists({picked: 0, purchaseAhead: false, hand: 3, seen: false})).to.equal(false);
    expect(projectsChapterExists({picked: 0, purchaseAhead: false, hand: 0, seen: false})).to.equal(false);
  });

  it('the wizard\'s picks are the chapter — from the first frame, whatever the hand holds', () => {
    expect(projectsChapterExists({picked: 2, purchaseAhead: true, hand: 0, seen: false})).to.equal(true);
    expect(projectsChapterExists({picked: 2, purchaseAhead: false, hand: 0, seen: false})).to.equal(true);
  });

  it('a reload with no picks: cards in hand INSIDE the purchase window are the bought projects', () => {
    expect(projectsChapterExists({picked: 0, purchaseAhead: true, hand: 4, seen: false})).to.equal(true);
    expect(projectsChapterExists({picked: 0, purchaseAhead: true, hand: 0, seen: false}), 'an empty buy has no chapter').to.equal(false);
  });

  it('a chapter that has stood never leaves — after the bill, and with an empty hand', () => {
    expect(projectsChapterExists({picked: 0, purchaseAhead: false, hand: 4, seen: true})).to.equal(true);
    expect(projectsChapterExists({picked: 0, purchaseAhead: false, hand: 0, seen: true})).to.equal(true);
  });

  it('the latch is the game\'s own: it starts lowered', () => {
    expect(consoleStartState.projectsChapterSeen).to.equal(false);
  });

  it('the rail the rule feeds: a drawing prelude with nothing bought keeps corp → preludes → ready', () => {
    const drawn = {picked: 0, purchaseAhead: false, hand: 3, seen: false};
    const rail = (boughtCards: boolean) => deploymentJourneyItems({
      corpPending: false, payPending: false, boughtCards, preludesLeft: 1, hasPreludes: true,
    }).map((i) => `${i.id}:${i.state}`);
    expect(rail(projectsChapterExists(drawn))).to.deep.equal(['corp:completed', 'preludes:current', 'ready:locked']);
    // …and what the player was shown: a chapter that joined ALREADY DONE, in the middle of the prelude chapter.
    expect(rail(asItWas(drawn))).to.deep.equal(['corp:completed', 'pay:completed', 'preludes:current', 'ready:locked']);
  });
});
