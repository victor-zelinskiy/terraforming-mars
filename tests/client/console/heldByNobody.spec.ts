import {expect} from 'chai';
import {advanceHeldByNobody, HELD_BY_NOBODY_LOOKS, HeldLook, HeldStreak, holdHasAMover, NO_HELD_STREAK} from '@/client/console/heldByNobody';

/*
 * A QUESTION HELD BY NOBODY (#419): three stands of thirty seconds in two whole games, and no record — the Parliament
 * painted, so every witness agreed. The rule is pure: looks in a row with nobody answering for the hold.
 */
describe('heldByNobody — a held question has a mover', () => {
  const stand: HeldLook = {prompt: 'cardSelect#58', held: true, claimed: false, moving: false, aside: false, starved: false};
  const walk = (looks: ReadonlyArray<Partial<HeldLook>>): {said: Array<number>, streak: HeldStreak} => {
    let streak: HeldStreak = NO_HELD_STREAK;
    const said: Array<number> = [];
    looks.forEach((look, i) => {
      const next = advanceHeldByNobody(streak, {...stand, ...look});
      streak = {prompt: next.prompt, looks: next.looks};
      if (next.broken) {
        said.push(i + 1);
      }
    });
    return {said, streak};
  };
  const times = (n: number, look: Partial<HeldLook> = {}): Array<Partial<HeldLook>> => Array.from({length: n}, () => look);

  it('said once a stand, on the look it is long enough', () => {
    expect(walk(times(HELD_BY_NOBODY_LOOKS - 1)).said).to.deep.equal([]);
    expect(walk(times(HELD_BY_NOBODY_LOOKS * 3)).said).to.deep.equal([HELD_BY_NOBODY_LOOKS]);
  });

  it('a claim answers for its own hold, a beat is a mover, a question put aside is the player\'s', () => {
    for (const look of [{claimed: true}, {moving: true}, {aside: true}, {held: false}]) {
      expect(walk(times(40, look)).said, JSON.stringify(look)).to.deep.equal([]);
      expect(walk([...times(HELD_BY_NOBODY_LOOKS - 1), look, ...times(HELD_BY_NOBODY_LOOKS - 1)]).said, `${JSON.stringify(look)} starts the count again`).to.deep.equal([]);
    }
  });

  it('a hold that names its mover is nobody\'s fault — «the sitting opens it» is the one word that names none', () => {
    for (const hold of ['announce-gate', 'lateral', 'parked', 'deferred', 'yielded', 'hand-pick', 'handoff', 'board-story']) {
      expect(holdHasAMover(hold), hold).to.equal(true);
    }
    expect([holdHasAMover('sitting'), holdHasAMover('')]).to.deep.equal([false, false]);
  });

  it('another question is another stand', () => {
    expect(walk([...times(HELD_BY_NOBODY_LOOKS - 1), ...times(HELD_BY_NOBODY_LOOKS - 1, {prompt: 'cardSelect#59'})]).said).to.deep.equal([]);
  });

  it('a page that does not paint proves nothing: its looks are not counted, nor do they end the stand', () => {
    expect(walk(times(40, {starved: true})).said).to.deep.equal([]);
    expect(walk([...times(HELD_BY_NOBODY_LOOKS - 1), ...times(5, {starved: true}), ...times(1)]).said).to.deep.equal([HELD_BY_NOBODY_LOOKS + 5]);
  });
});
