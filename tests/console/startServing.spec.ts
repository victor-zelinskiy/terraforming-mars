import {expect} from 'chai';
import {hostedStepServes, START_YIELDS_FOR_PLACEMENT_BLOCKS, StartServes, StartServingSignals, startPresents, startServesOf, startServesSomething, startStranded, startYieldsForHeldPlacement} from '../../src/client/console/startServing';

/**
 * «ЧТО СЕЙЧАС ОБСЛУЖИВАЕТ СТАРТ» — the game-start scene's honest answer about itself (the reliability iteration of
 * 2026-10-28). The field report it closes: Strategic Base Planning → a colony on Triton → the scene stood EMPTY (crumb
 * «КОРПОРАЦИЯ › ПЕРВОЕ ДЕЙСТВИЕ») while the server waited for the prelude's city behind an admission block — «served»
 * for every guard, because the scene was MOUNTED.
 */
const rest: StartServingSignals = {
  mode: 'ceremony', yielded: false, nestedStep: false, flowBeat: false, motion: false, outcomePresenting: false,
  stagePanel: false, stageTransit: false, risk: false, focusables: 0, ownStory: false,
};

describe('startServing — what the start serves right now', () => {
  it('an EMPTY ceremony at rest serves NOTHING (the field report\'s frame) — and that is the one answer that is not a surface', () => {
    expect(startServesOf(rest)).eq('none');
    expect(startServesSomething('none')).is.false;
  });

  it('every surface the scene can show is named, in the order the screen shows it', () => {
    expect(startServesOf({...rest, focusables: 2})).eq('queue');
    expect(startServesOf({...rest, risk: true})).eq('risk');
    expect(startServesOf({...rest, stagePanel: true})).eq('stage');
    expect(startServesOf({...rest, outcomePresenting: true})).eq('outcome');
    expect(startServesOf({...rest, nestedStep: true})).eq('step');
    expect(startServesOf({...rest, mode: 'wizard'})).eq('wizard');
    for (const s of ['queue', 'risk', 'stage', 'outcome', 'step', 'wizard', 'beat'] as const) {
      expect(startServesSomething(s), s).is.true;
    }
  });

  it('a moving beat is a bounded serve — a flight, a flow transition, a stage submit', () => {
    expect(startServesOf({...rest, motion: true})).eq('beat');
    expect(startServesOf({...rest, flowBeat: true})).eq('beat');
    expect(startServesOf({...rest, stageTransit: true})).eq('beat');
  });

  /*
   * #119 — the bottle's game 268002: Head Start, then a second prelude played last. The game's menu was asked, the start stood for the
   * gain it owes out of its own shelf and answered `none`: the shell claimed the foreground for it, the witness read the
   * same answer as «nothing rendered», and on the third pass every claim and animation hold was expired.
   */
  it('THE TAIL OF ITS OWN STORY is a beat the scene says ITSELF, one answer for the claim, the witness, the strand and the director', () => {
    const tail = startServesOf({...rest, ownStory: true});
    expect(tail).eq('beat');
    expect(startServesSomething(tail), 'the witness of the foreground\'s claim').is.true;
    expect(startPresents(tail, true), 'the claim').is.true;
    expect(startStranded({serves: tail, promptLive: true, servedElsewhere: false}), 'the strand').is.false;
    // …and it never masks what the scene serves: a press on offer is the queue's, a panel is the stage's.
    expect(startServesOf({...rest, ownStory: true, focusables: 1})).eq('queue');
    expect(startServesOf({...rest, ownStory: true, stagePanel: true})).eq('stage');
    expect(startServesOf({...rest, ownStory: true, yielded: true}), 'the scene does not paint').eq('yielded');
    expect(startServesOf(rest), 'the gain landed: a start that still stands serves nothing').eq('none');
  });

  it('a YIELDED scene serves nothing ITSELF — whoever it yielded to must (the detector does not count it)', () => {
    expect(startServesOf({...rest, yielded: true, focusables: 3, stagePanel: true})).eq('yielded');
    expect(startServesSomething('yielded')).is.false;
    expect(startServesSomething(undefined)).is.false;
  });

  it('the strand: a live question, an empty scene, nobody else standing for it — and only that', () => {
    expect(startStranded({serves: 'none', promptLive: true, servedElsewhere: false})).is.true;
    expect(startStranded({serves: 'none', promptLive: false, servedElsewhere: false}), 'nothing asked').is.false;
    expect(startStranded({serves: 'none', promptLive: true, servedElsewhere: true}), 'another surface stands').is.false;
    expect(startStranded({serves: 'queue', promptLive: true, servedElsewhere: false}), 'the queue serves').is.false;
    expect(startStranded({serves: 'beat', promptLive: true, servedElsewhere: false}), 'a beat is bounded').is.false;
  });
});

describe('startPresents — the start claims the foreground by the answer its witness reads', () => {
  const ANSWERS: ReadonlyArray<StartServes> = ['yielded', 'wizard', 'step', 'beat', 'outcome', 'stage', 'risk', 'queue', 'none'];

  it('with no question asked of this seat: it presents exactly what the witness counts as served', () => {
    for (const serves of ANSWERS) {
      expect(startPresents(serves, false), serves).to.equal(startServesSomething(serves));
    }
    expect(startPresents('none', false), 'another seat is moving, the start shows nothing').to.be.false;
    expect(startPresents('yielded', false), 'it handed the screen to the board').to.be.false;
  });

  it('with a live question it always claims — a start that serves nothing over one is a strand, and is to be seen', () => {
    for (const serves of ANSWERS) {
      expect(startPresents(serves, true), serves).to.be.true;
    }
  });

  it('…but one that has HANDED THE SCREEN OVER, with another frame on it, claims nothing: what is asked is asked behind that frame', () => {
    expect(startPresents('yielded', true, true)).to.be.false;
    expect(startPresents('yielded', true, false), 'nobody took the screen: the strand is its own').to.be.true;
    expect(startPresents('none', true, true), 'it did not yield: it stands empty over a question').to.be.true;
  });

  it('a scene not mounted yet has given no answer, and claims as before', () => {
    expect(startPresents(undefined, false)).to.be.true;
    expect(startPresents(undefined, true)).to.be.true;
  });
});

describe('startServing — a hosted step that outlived its question', () => {
  it('a step that answers the live question is a step', () => {
    expect(hostedStepServes({serves: 'step', stepAnswers: true, inTransit: false})).eq('step');
  });

  it('a step left standing past its own prompt, AT REST, serves nothing — a strand dressed as a step', () => {
    expect(hostedStepServes({serves: 'step', stepAnswers: false, inTransit: false})).eq('none');
    expect(startStranded({serves: hostedStepServes({serves: 'step', stepAnswers: false, inTransit: false}), promptLive: true, servedElsewhere: false})).is.true;
  });

  it('THE PLAYER\'S OWN LOOK over the start is no step of the start\'s: it serves the player, who closes it (duo, 8 walks of 8)', () => {
    // The colony rail the player walked into answers no question by design — and is not a strand for that.
    expect(hostedStepServes({serves: 'step', stepAnswers: false, inTransit: false, playersLook: true})).eq('step');
    expect(startStranded({serves: hostedStepServes({serves: 'step', stepAnswers: false, inTransit: false, playersLook: true}), promptLive: true, servedElsewhere: false})).is.false;
    // A scene that serves NOTHING is a strand whatever stands on the stack: the look does not excuse an empty start.
    expect(hostedStepServes({serves: 'none', stepAnswers: false, inTransit: false, playersLook: true})).eq('none');
  });

  it('…but ON ITS OWN LEAVE it is a beat: the hand gathering back into the dock is never a strand (CPU x4, 6 runs of 8)', () => {
    expect(hostedStepServes({serves: 'step', stepAnswers: false, inTransit: true})).eq('beat');
    expect(startStranded({serves: hostedStepServes({serves: 'step', stepAnswers: false, inTransit: true}), promptLive: true, servedElsewhere: false})).is.false;
  });

  it('nothing else is touched: every other answer of the scene passes through', () => {
    for (const serves of ['none', 'queue', 'stage', 'beat', 'outcome', 'wizard', 'yielded', undefined] as const) {
      expect(hostedStepServes({serves, stepAnswers: false, inTransit: true}), String(serves)).eq(serves);
    }
  });
});

describe('startServing — a held server placement the start cannot host', () => {
  const held = {placementAsked: true, placementLive: false, nestedStep: false};

  it('steps aside for the BOARD\'s waits: a foreign tile owed, the scale story, the announcement', () => {
    expect([...START_YIELDS_FOR_PLACEMENT_BLOCKS].sort()).deep.eq(['announce-gate', 'board-story', 'remote-landing']);
    for (const block of START_YIELDS_FOR_PLACEMENT_BLOCKS) {
      expect(startYieldsForHeldPlacement({...held, block}), block).is.true;
    }
  });

  it('stands for its OWN scenes — a hero on its shelf, a reveal in it, a card into the dock, a blocking cinematic', () => {
    for (const block of ['played-hero', 'reveal', 'card-arrival', 'tile-hero', 'card-discard', 'presentation'] as const) {
      expect(startYieldsForHeldPlacement({...held, block}), block).is.false;
    }
  });

  it('never for a live placement (its own edge already yields), a step it hosts, or no placement at all', () => {
    expect(startYieldsForHeldPlacement({...held, placementLive: true, block: 'remote-landing'})).is.false;
    expect(startYieldsForHeldPlacement({...held, nestedStep: true, block: 'remote-landing'})).is.false;
    expect(startYieldsForHeldPlacement({...held, placementAsked: false, block: 'remote-landing'})).is.false;
    expect(startYieldsForHeldPlacement({...held, block: undefined})).is.false;
  });
});
