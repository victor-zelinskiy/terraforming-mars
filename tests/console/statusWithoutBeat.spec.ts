import {expect} from 'chai';
import {barIsStatusOnly, barWords, BarVerb, StatusBarFacts, statusFlight, statusWithoutBeat, initialStatusStanding, observeStatusStanding} from '@/client/console/supervisor/statusWithoutBeat';
import {stallHolder, StallHolderFacts} from '@/client/console/supervisor/stallEvidence';
import {initialLivenessState, LIVENESS_GRACE_MS, LivenessSample, LivenessState, observeLiveness} from '@/client/console/consoleLiveness';

/**
 * A SCREEN THAT OFFERS ONLY A STATUS IS A BEAT — whoever's flag says so (`supervisor/statusWithoutBeat.ts`; FREEZE
 * ZERO, issue #212 — CI's browser game 632).
 *
 * The arbiter's `accepting` read the FRAME; the bar and the pad are driven by the SURFACE. `parliament:browse` over a
 * section's stale `rally` stage was «accepting» at every look for four generations: «Ⓐ Выполняется» the only verb,
 * 2 854 presses each «taken», not one line. The whole bar is the pad's own word: the server asks this seat, nothing is
 * in flight, no enabled verb is offered ⇒ a beat nobody declared.
 */
const STATUS: ReadonlyArray<BarVerb> = [{control: 'confirm', enabled: false}];
const VERBS: ReadonlyArray<BarVerb> = [{control: 'confirm', enabled: true}, {control: 'secondary', enabled: true}, {control: 'back', enabled: true}];

/** The state of game 632, as the supervisor's tick samples it. */
const GAME_632: StatusBarFacts = {
  asked: true, bar: STATUS, beat: false, inFlight: [], holds: false, submitInFlight: false, flights: '', leaving: false,
  stackOffStage: false, padOwnedElsewhere: false,
};

describe('status without a beat · the whole bar is the pad\'s own word', () => {
  it('GAME 632 — the server asks, nothing is in flight, the bar is one disabled «Performing…»: a status with no beat', () => {
    expect(statusWithoutBeat(GAME_632)).to.equal(true);
  });

  it('a bar is a STATUS only when it stands and offers nothing: one enabled verb is a verb; an absent bar promised nothing', () => {
    expect(barIsStatusOnly(STATUS)).to.equal(true);
    expect(barIsStatusOnly([{control: 'confirm', enabled: false}, {control: 'secondary', enabled: false}]), 'two statuses').to.equal(true);
    expect(barIsStatusOnly([{control: 'confirm', enabled: false}, {control: 'back', enabled: true}]), '«A … · B Свернуть»: B is offered').to.equal(false);
    expect(barIsStatusOnly(VERBS)).to.equal(false);
    expect(barIsStatusOnly([]), 'no bar at all').to.equal(false);
    expect(statusWithoutBeat({...GAME_632, bar: []})).to.equal(false);
    expect(statusWithoutBeat({...GAME_632, bar: [], barStands: true}), 'a bar that STANDS with nothing on it, over a workspace: game 300012 (#498)').to.equal(true);
    expect(statusWithoutBeat({...GAME_632, bar: VERBS, barStands: true})).to.equal(false);
    expect(statusWithoutBeat({...GAME_632, bar: VERBS})).to.equal(false);
  });

  it('NOT JUDGED — another seat\'s turn: the server asks nobody here, and a status is then the truth', () => {
    expect(statusWithoutBeat({...GAME_632, asked: false})).to.equal(false);
  });

  it('NOT JUDGED — a status inside a DECLARED beat, under a hold, during a submit, while anything the books know is in flight', () => {
    const entitled: ReadonlyArray<[string, Partial<StatusBarFacts>]> = [
      ['a declared beat (the frame\'s transient phase, a surface\'s report)', {beat: true}],
      ['an animation hold', {holds: true}],
      ['an answer on the wire', {submitInFlight: true}],
      ['what the arbiter counts this look', {inFlight: ['resource-transfer']}],
      ['what the wait graph says ends by itself', {flights: 'flow:flow:rally#N'}],
      ['a surface playing its leave', {leaving: true}],
    ];
    for (const [what, over] of entitled) {
      expect(statusWithoutBeat({...GAME_632, ...over}), what).to.equal(false);
      expect(statusFlight({...GAME_632, ...over}), what).to.not.equal('');
    }
    expect(statusFlight(GAME_632), 'game 632: nothing, by any book').to.equal('');
  });

  it('NOT JUDGED — a screen that is not the stack\'s to answer for: collapsed / aside for the board / a placement, a surface of its own over the frame', () => {
    expect(statusWithoutBeat({...GAME_632, stackOffStage: true})).to.equal(false);
    expect(statusWithoutBeat({...GAME_632, padOwnedElsewhere: true}), 'a reveal, the plate, the viewer, the journal — their own verbs').to.equal(false);
  });

  it('the bar in words, for the line', () => {
    expect(barWords(STATUS)).to.equal('confirm(off)');
    expect(barWords([{control: 'confirm', enabled: false}, {control: 'back', enabled: true}])).to.equal('confirm(off) · back');
    expect(barWords([])).to.equal('no bar');
  });

  it('the holder\'s word: a beat only the bar speaks of is named `status` — after a declared beat, before the circumstantial suspects', () => {
    const nobody: StallHolderFacts = {view: '', stranded: false, claim: '', deadFrame: '', beat: false, awaiting: '', block: '', hold: '', deaf: false};
    expect(stallHolder({...nobody, status: true})).to.equal('status');
    expect(stallHolder({...nobody, status: true, beat: true}), 'a declared beat is the arbiter\'s own word first').to.equal('beat');
    expect(stallHolder({...nobody, status: true, claim: 'hand:presenting', hold: 'x'}), 'a claim and a hold are circumstantial').to.equal('status');
    expect(stallHolder(nobody), 'a caller that does not judge the bar names nobody by it').to.equal('none');
  });
});

/*
 * HOW IT IS COUNTED — on the STATUS's own standing (`observeStatusStanding`: unbroken, and still by the arbiter's own
 * signature of the picture), for the arbiter's grace. The supervisor calls the screen «not accepting» only once the
 * statement itself has stood `LIVENESS_GRACE_MS`; from that look the arbiter's verdict is the ordinary one for an
 * unserved question, with the ladder behind it. This is the supervisor's lines, replayed.
 *
 * (The first form counted the arbiter's «time since the picture last moved» — and the arbiter credits nothing while a
 * player THINKS on an accepting screen: after a minute of thought the first second of a status was judged. The two
 * cases «a minute on an enabled bar, then a status» and «a screen born at a real clock» below are red on that form.)
 */
describe('status without a beat · standing for the arbiter\'s own grace, the screen is not accepting and the stall is named', () => {
  /** One look of the supervisor: the facts → the arbiter's sample, exactly as `checkLiveness` composes them. */
  let standing = initialStatusStanding();
  beforeEach(() => {
    standing = initialStatusStanding();
  });
  function look(state: LivenessState, now: number, facts: StatusBarFacts, signature: string): ReturnType<typeof observeLiveness> & {judged: boolean} {
    const stood = observeStatusStanding(standing, now, statusWithoutBeat(facts), signature);
    standing = stood.state;
    const judged = statusWithoutBeat(facts) && stood.stoodMs >= LIVENESS_GRACE_MS;
    const sample: LivenessSample = {
      now, promptLive: facts.asked, accepting: !facts.beat && !judged, inFlight: facts.inFlight, presses: 0, beatOwed: facts.beat || judged, signature,
    };
    return {...observeLiveness(state, sample), judged};
  }

  it('GAME 632 — an accepting frame under a status bar: named `unserved` at the grace, where the arbiter said nothing for ever', () => {
    let state = initialLivenessState(0);
    let stalledAt = -1;
    for (let now = 0; now <= LIVENESS_GRACE_MS + 2_000; now += 1_000) {
      const seen = look(state, now, GAME_632, 'parliament:browse|Parliament A Performing…');
      state = seen.state;
      if (seen.verdict.stalled && stalledAt === -1) {
        stalledAt = now;
        expect(seen.verdict.reason).to.equal('unserved');
        expect(seen.verdict.unserved, 'the fact: the player cannot act').to.equal(true);
        expect(seen.verdict.first).to.equal(true);
        expect(seen.verdict.rung, 'the ladder acts in the same tick').to.equal(0);
      }
    }
    // (The first look is what sets the picture: the clock runs from it.)
    expect(stalledAt, 'at the arbiter\'s own grace — not before, not for ever').to.equal(LIVENESS_GRACE_MS);
  });

  it('before the grace the screen is still accepting: a status between two beats is a pause, and the heartbeat does not call it a stall', () => {
    let state = initialLivenessState(0);
    for (let now = 0; now < LIVENESS_GRACE_MS; now += 1_000) {
      const seen = look(state, now, GAME_632, 'same');
      state = seen.state;
      expect(seen.judged, `at ${now} ms`).to.equal(false);
      expect(seen.verdict.stalled, `at ${now} ms`).to.equal(false);
    }
  });

  it('A PLAYER WHO THOUGHT FOR A MINUTE, THEN A STATUS: its first looks are a pause — the grace is the status\'s own, never the stillness before it', () => {
    let state = initialLivenessState(0);
    // A minute on an enabled bar: the player's own time — the arbiter credits nothing, its progress clock stands.
    for (let now = 0; now <= 60_000; now += 1_000) {
      const seen = look(state, now, {...GAME_632, bar: VERBS}, 'same');
      state = seen.state;
      expect(seen.verdict.stalled, `thinking at ${now} ms`).to.equal(false);
    }
    // The status comes (the same picture to the arbiter's signature): NOT judged on its first look, nor before its own grace…
    let judgedAt = -1;
    for (let now = 61_000; now <= 61_000 + LIVENESS_GRACE_MS + 2_000; now += 1_000) {
      const seen = look(state, now, GAME_632, 'same');
      state = seen.state;
      if (seen.judged && judgedAt === -1) {
        judgedAt = now;
      }
      if (now < 61_000 + LIVENESS_GRACE_MS) {
        expect(seen.judged, `the status has stood ${now - 61_000} ms`).to.equal(false);
        expect(seen.verdict.stalled, `at ${now} ms`).to.equal(false);
      }
    }
    // …and judged once it has itself stood the grace.
    expect(judgedAt).to.equal(61_000 + LIVENESS_GRACE_MS);
  });

  it('A SCREEN BORN AT A REAL CLOCK (the arbiter\'s progress starts at zero): the first look of a game screen has its grace too', () => {
    const born = 1_700_000_000_000;
    let state = initialLivenessState(0);
    for (let now = born; now < born + LIVENESS_GRACE_MS; now += 1_000) {
      const seen = look(state, now, GAME_632, 'same');
      state = seen.state;
      expect(seen.judged, `the status has stood ${now - born} ms`).to.equal(false);
    }
    expect(look(state, born + LIVENESS_GRACE_MS, GAME_632, 'same').judged).to.equal(true);
  });

  it('a status that MOVES is never judged: the picture changing (a beat\'s own progress) restarts the arbiter\'s clock', () => {
    let state = initialLivenessState(0);
    for (let now = 0; now <= 3 * LIVENESS_GRACE_MS; now += 1_000) {
      const seen = look(state, now, GAME_632, `counted ${Math.floor(now / 4_000)}`);
      state = seen.state;
      expect(seen.verdict.stalled, `at ${now} ms`).to.equal(false);
    }
  });

  it('…and so does anything in flight: a status under a flight is the flight\'s, however long it stands', () => {
    let state = initialLivenessState(0);
    for (let now = 0; now <= 3 * LIVENESS_GRACE_MS; now += 1_000) {
      const seen = look(state, now, {...GAME_632, inFlight: ['story:board-beat']}, 'same');
      state = seen.state;
      expect(seen.verdict.stalled, `at ${now} ms`).to.equal(false);
    }
  });

  it('the same frame with a VERB on the bar is the player\'s own time: thinking for a minute is nobody\'s stall', () => {
    let state = initialLivenessState(0);
    for (let now = 0; now <= 60_000; now += 1_000) {
      const seen = look(state, now, {...GAME_632, bar: VERBS}, 'same');
      state = seen.state;
      expect(seen.verdict.stalled, `at ${now} ms`).to.equal(false);
    }
  });
});
