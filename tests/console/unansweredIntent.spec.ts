import {expect} from 'chai';
import {
  initialIntentSpell, IntentLook, IntentSpell, observeUnansweredIntent, UNANSWERED_PRESSES, unansweredIntentClass,
} from '@/client/console/supervisor/unansweredIntent';
import {causeOf} from '@/common/diagnostics/cause';

/*
 * THE UNANSWERED INTENT (#294 — the second contract of the field evening). The draft's «A Пропустить» stood over the
 * research buy for up to eighteen seconds while A was pressed and TAKEN up to nineteen times, and nothing moved; the
 * liveness arbiter counts only the presses no handler took, so every book read a healthy screen. An offered A pressed
 * and taken `UNANSWERED_PRESSES` times on one question, with no press of it moving the picture, is said once.
 */
describe('a screen\'s offered A is answered — or said unanswered (#294)', () => {
  const look = (over: Partial<IntentLook>): IntentLook => ({
    asked: 'card#401', type: 'card', confirm: {label: 'Skip', enabled: true}, unmoved: 0, moved: 0, ...over,
  });
  /** Feed the judge a run of looks; collect what it said. */
  const run = (looks: ReadonlyArray<IntentLook>): {said: Array<{cls: string, what: string}>, spell: IntentSpell} => {
    let spell = initialIntentSpell();
    const said: Array<{cls: string, what: string}> = [];
    for (const l of looks) {
      const next = observeUnansweredIntent(spell, l);
      spell = next.state;
      if (next.say !== undefined) {
        said.push(next.say);
      }
    }
    return {said, spell};
  };

  it('the field\'s road: «Пропустить» pressed and taken three times on the research buy, nothing moved — said once', () => {
    const {said} = run([look({}), look({unmoved: 1}), look({unmoved: 2}), look({unmoved: 3}), look({unmoved: 7}), look({unmoved: 19})]);
    expect(said).to.have.length(1);
    expect(said[0].cls).to.equal('skip:card');
    expect(said[0].what).to.contain('«Skip» (A) on card#401').and.to.contain('taken 3×');
    const line = `[invariant] unanswered-intent:${said[0].cls} — ${said[0].what}`;
    // (A WAITING ROOM while its windows are cured one by one — `shapes.ts`: info until the gate's walks hold it at zero.)
    expect(causeOf(line, 'warn'), 'the waiting room of the invariant family, one class per verb and prompt type').to.deep.include({
      cls: 'invariant/unanswered-intent/skip:card', tier: 'info',
    });
  });

  it('an A that did something once keeps its promise for the question — a re-pick of what is picked is no dead press', () => {
    expect(run([look({}), look({moved: 1}), look({moved: 1, unmoved: 3}), look({moved: 1, unmoved: 9})]).said).to.deep.equal([]);
  });

  it('a new question is a new book: what was pressed before it is another question\'s', () => {
    const {said} = run([look({}), look({unmoved: 2}), look({asked: 'card#402', unmoved: 2}), look({asked: 'card#402', unmoved: 4})]);
    expect(said, 'two dead presses on #402 are not three').to.deep.equal([]);
    expect(run([look({}), look({asked: 'card#402', unmoved: 0}), look({asked: 'card#402', unmoved: UNANSWERED_PRESSES})]).said).to.have.length(1);
  });

  it('no offered A, a disabled A or nothing asked: silent', () => {
    expect(run([look({confirm: undefined}), look({confirm: undefined, unmoved: 5})]).said, 'no A on the bar').to.deep.equal([]);
    expect(run([look({confirm: {label: 'Buy ${0}', enabled: false}}), look({confirm: {label: 'Buy ${0}', enabled: false}, unmoved: 5})]).said,
      'a disabled A carries its reason; it promises nothing').to.deep.equal([]);
    expect(run([look({asked: ''}), look({asked: '', unmoved: 5})]).said, 'nothing is asked').to.deep.equal([]);
  });

  it('the class is structural words only — never an amount', () => {
    expect(unansweredIntentClass('Buy ${0}', 'card')).to.equal('buy-n:card');
    expect(unansweredIntentClass('Place a greenery', 'or')).to.equal('place-a-greenery:or');
  });
});
