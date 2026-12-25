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
describe('a screen\'s offered A is answered — or said unanswered (#294; a book per verb, #360)', () => {
  /** One look: the question and the echo's running book per offered verb. */
  const look = (byVerb: IntentLook['byVerb'], over: Partial<IntentLook> = {}): IntentLook => ({asked: 'card#401', type: 'card', byVerb, ...over});
  const dead = (unmoved: number, moved = 0) => ({unmoved, moved});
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

  it('the field\'s road: «Пропустить» offered, pressed and taken three times on the research buy, nothing moved — said once', () => {
    const {said} = run([look({}), look({Skip: dead(1)}), look({Skip: dead(2)}), look({Skip: dead(3)}), look({Skip: dead(7)}), look({Skip: dead(19)})]);
    expect(said).to.have.length(1);
    expect(said[0].cls).to.equal('skip:card');
    expect(said[0].what).to.contain('A «Skip» was offered enabled, pressed and taken 3× on card#401');
    const line = `[invariant] unanswered-intent:${said[0].cls} — ${said[0].what}`;
    // (A defect since the walks held it at zero — `shapes.ts`, #360: the next window of the class reddens every gate.)
    expect(causeOf(line, 'warn'), 'a broken promise of the bar, one class per verb and prompt type').to.deep.include({
      cls: 'invariant/unanswered-intent/skip:card', tier: 'defect',
    });
  });

  it('the verb is the one PRESSED — never the A the bar shows when the judge looks (#360: one free turn, nine verbs filed)', () => {
    // Three dead presses of «Open» on the board; the player then walked to the awards, where the bar offers «Fund».
    const {said} = run([look({}, {asked: 'or#65', type: 'or'}), look({Open: dead(3)}, {asked: 'or#65', type: 'or'})]);
    expect(said).to.have.length(1);
    expect(said[0].cls, 'the dead verb is «Open» — whatever stands on the bar at the look').to.equal('open:or');
  });

  it('dead presses spread over verbs are no broken promise: each verb keeps its own book', () => {
    const turn = {asked: 'or#65', type: 'or'};
    expect(run([look({}, turn), look({Open: dead(1), Fund: dead(1), Inspect: dead(1)}, turn), look({Open: dead(2), Fund: dead(2), Inspect: dead(2)}, turn)]).said,
      'two dead presses of each of three verbs: no verb reached three').to.deep.equal([]);
  });

  it('an A that did something once keeps its promise for the question — a re-pick of what is picked is no dead press', () => {
    expect(run([look({}), look({Skip: dead(0, 1)}), look({Skip: dead(3, 1)}), look({Skip: dead(9, 1)})]).said).to.deep.equal([]);
  });

  it('a new question is a new book: what was pressed before it is another question\'s', () => {
    const {said} = run([look({}), look({Skip: dead(2)}), look({Skip: dead(2)}, {asked: 'card#402'}), look({Skip: dead(4)}, {asked: 'card#402'})]);
    expect(said, 'two dead presses on #402 are not three').to.deep.equal([]);
    expect(run([look({}), look({Skip: dead(0)}, {asked: 'card#402'}), look({Skip: dead(UNANSWERED_PRESSES)}, {asked: 'card#402'})]).said).to.have.length(1);
  });

  it('nothing asked: silent (a disabled A is never booked — the echo books only an A offered enabled)', () => {
    expect(run([look({}, {asked: ''}), look({Skip: dead(5)}, {asked: ''})]).said, 'nothing is asked').to.deep.equal([]);
  });

  it('the class is structural words only — never an amount', () => {
    expect(unansweredIntentClass('Buy ${0}', 'card')).to.equal('buy-n:card');
    expect(unansweredIntentClass('Place a greenery', 'or')).to.equal('place-a-greenery:or');
    expect(unansweredIntentClass('secondary|Inspect', 'card'), 'another button\'s verb names its button').to.equal('secondary-inspect:card');
  });
});
