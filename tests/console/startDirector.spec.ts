import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {START_STRAND_DOOR_QUIET_FRAMES, START_STRAND_DOOR_QUIET_MS} from '../../src/client/console/startServing';
import {CONCLUSION_DOOR_QUIET_FRAMES, CONCLUSION_DOOR_QUIET_MS} from '../../src/client/console/supervisor/staleFreeTurnClock';
import {
  ActualStartSignals, StartTruth, actualStartOwner, expectedStartOwner, resetStartShadowLog,
  START_LEVEL_DOOR_QUIET_FRAMES, START_LEVEL_DOOR_QUIET_MS, startDirectorCure, startLevelDoorMay, startOwnersAgree, stepUnderTheGamesMenu, startShadowInScope, startShadowLog,
  startShadowVerdict,
} from '../../src/client/console/startDirector';

/**
 * «ПРАВДА СЕРВЕРА → ОДНО СОСТОЯНИЕ → ОДИН ВЛАДЕЛЕЦ ЭКРАНА» — phase 0, the SHADOW (the owner, 2026-10-29). Who must serve
 * the start's screen is a pure function of the server's one question; the latches' answer is read beside it and a
 * sustained disagreement is only logged.
 */
const ask = (p: Partial<NonNullable<StartTruth['prompt']>>, generation = 1): StartTruth => ({
  prompt: {type: 'or', bonusAction: false, actionMenu: false, ...p}, generation,
});

describe('startDirector — who MUST serve the start, by the server\'s one question', () => {
  it('nothing asked → waiting; the wizard\'s prompt → the wizard', () => {
    expect(expectedStartOwner({prompt: undefined, generation: 1})).eq('waiting');
    expect(expectedStartOwner(ask({type: 'initialCards', task: 'initialDraft'}))).eq('wizard');
  });

  it('every deployment item of the queue → the queue; the opening move → the first-action stage (generation 1 only)', () => {
    for (const startKind of ['corporationPlay', 'corporationPay', 'preludeSelection', 'corporationMerge', 'campaignBonus', 'campaignLegacy'] as const) {
      expect(expectedStartOwner(ask({startKind})), startKind).eq('queue');
    }
    expect(expectedStartOwner(ask({startKind: 'corporationInitialAction'}))).eq('firstAction');
    expect(expectedStartOwner(ask({startKind: 'corporationInitialAction'}, 3)), 'a mid-game acquisition keeps its modal').eq('step');
  });

  it('a bonus window → its stage; the ordinary menu → the game proper; a placement → the board; anything else → a step', () => {
    expect(expectedStartOwner(ask({bonusAction: true, actionMenu: true}))).eq('bonusAction');
    expect(expectedStartOwner(ask({actionMenu: true}))).eq('game');
    expect(expectedStartOwner(ask({type: 'space'}))).eq('board');
    expect(expectedStartOwner(ask({type: 'colony', task: 'colony'}))).eq('step');
    expect(expectedStartOwner(ask({type: 'card', task: 'deckSelect'}))).eq('step');
  });
});

describe('startDirector — what the latches put on screen', () => {
  const rest: ActualStartSignals = {
    mounted: true, visible: true, serves: 'none', firstActStage: false, placementLive: false, promptSurface: false,
    strandYield: false, parked: false,
  };

  it('reads the scene\'s own answer, the board, the shell and the player\'s park', () => {
    expect(actualStartOwner({...rest, serves: 'queue'})).eq('queue');
    expect(actualStartOwner({...rest, serves: 'risk'})).eq('queue');
    expect(actualStartOwner({...rest, serves: 'outcome'})).eq('step');
    expect(actualStartOwner({...rest, serves: 'stage', firstActStage: true})).eq('firstAction');
    expect(actualStartOwner({...rest, serves: 'stage'})).eq('bonusAction');
    expect(actualStartOwner({...rest, serves: 'wizard'})).eq('wizard');
    expect(actualStartOwner(rest)).eq('none');
    expect(actualStartOwner({...rest, visible: false, placementLive: true})).eq('board');
    expect(actualStartOwner({...rest, visible: false, promptSurface: true})).eq('shell');
    expect(actualStartOwner({...rest, visible: false})).eq('beat');
    expect(actualStartOwner({...rest, parked: true})).eq('parked');
    expect(actualStartOwner({...rest, mounted: false})).eq('game');
    expect(actualStartOwner({...rest, mounted: false, parked: true}), 'a minimized first action takes the frame off the stack — the player\'s own choice').eq('parked');
    expect(actualStartOwner({...rest, mounted: false, placementLive: true}), 'a placement outside the start is the game\'s — out of the shadow\'s scope').eq('game');
    expect(actualStartOwner({...rest, promptSurface: true, serves: 'queue'}), 'a surface over the scene serves the step').eq('step');
  });

  it('a hosted step ON ITS OWN ENTRY / LEAVE is a beat — never judged, whatever it will serve once it stands', () => {
    // The hand gathering back into the dock after the pick that ended the start: the server already asks the action menu.
    expect(actualStartOwner({...rest, serves: 'step', stepInTransit: true})).eq('beat');
    expect(actualStartOwner({...rest, serves: 'step', promptSurface: true, stepInTransit: true})).eq('beat');
    expect(startShadowVerdict('game', actualStartOwner({...rest, serves: 'step', stepInTransit: true}), undefined)).eq('agree');
    // …AT REST it is what it always was: a step standing where the game proper should be.
    expect(startShadowVerdict('game', actualStartOwner({...rest, serves: 'step'}), undefined)).eq('disagree');
    // …and a transit never hides the board, the park or a scene that is gone.
    expect(actualStartOwner({...rest, stepInTransit: true, placementLive: true})).eq('board');
    expect(actualStartOwner({...rest, stepInTransit: true, parked: true})).eq('parked');
    expect(actualStartOwner({...rest, stepInTransit: true, mounted: false})).eq('game');
  });

  it('ONE READING OF THE STEP\'s TRANSIT — both judges ask one function, and it knows the leave of ANY step', () => {
    // Two copies knew the hand's leave and nobody else's: the Standard Projects concluding over the opening were «the game
    // must serve, a step stands» for 160 ms of every such leave (the monkey's ×16 walk on 31706cf38a).
    const source = fs.readFileSync(path.resolve(__dirname, '../../src/client/console/shell/startController.ts'), 'utf8').replace(/\r\n/g, '\n');
    const body = (name: string): string => {
      const at = source.indexOf(name);
      expect(at, `${name} is in the controller`).to.be.greaterThan(-1);
      return source.slice(at, source.indexOf('\n  }', at));
    };
    expect(body('function startStepInTransit(): boolean'), 'the hand\'s episode and every step\'s leave').to.contain('hostedStepLeaving(\'start\')')
      .and.to.contain('handRevealState.phase');
    expect(source.match(/handRevealState\.phase === 'opening'/g), 'no second spelling of it').to.have.length(1);
    expect(source.match(/\b(?:inTransit|stepInTransit): startStepInTransit\(\)/g), 'the watchdog and the shadow').to.have.length(2);
  });

  it('THE PLAYER\'S OWN LOOK over the start is the player\'s choice — never judged, never «cured» from under them', () => {
    // The colony rail the player went to over a start with nothing left to ask; the server asks the action menu.
    const look = actualStartOwner({...rest, serves: 'step', playersLook: true});
    expect(look).eq('parked');
    expect(startShadowVerdict('game', look, undefined)).eq('agree');
    // …without the look the same pose is what it always was: a step standing where the game proper should be.
    expect(startShadowVerdict('game', actualStartOwner({...rest, serves: 'step'}), undefined)).eq('disagree');
    // …and a look never hides the board's own placement or a scene that is gone.
    expect(actualStartOwner({...rest, playersLook: true, placementLive: true})).eq('board');
    expect(actualStartOwner({...rest, playersLook: true, mounted: false})).eq('game');
  });

  it('THE BONUS ACTION\'S TRIP TO THE BOARD is the start\'s own hand-over — never judged, for as long as the player takes', () => {
    // «Фора»: the player confirmed the trip, the start let go whole (no frame); the server still asks the bonus menu.
    // Read as `game` it was «expected the bonus stage, on screen the game» three seconds into every trip a person makes.
    const trip = actualStartOwner({...rest, mounted: false, visible: false, bonusTrip: true});
    expect(trip).eq('trip');
    expect(startShadowInScope('bonusAction', trip), 'the start flow is still in scope — and agreed').is.true;
    expect(startShadowVerdict('bonusAction', trip, undefined)).eq('agree');
    // …whatever the action it takes asks meanwhile — a cell, a follow-up — is the game's own surfaces' to serve.
    expect(startShadowVerdict('board', actualStartOwner({...rest, mounted: false, placementLive: true, bonusTrip: true}), undefined)).eq('agree');
    expect(startShadowVerdict('step', trip, undefined)).eq('agree');
    // …and WITHOUT the trip the same screen is what it always was: the game standing where the bonus stage should be.
    const game = actualStartOwner({...rest, mounted: false, visible: false});
    expect(game).eq('game');
    expect(startShadowVerdict('bonusAction', game, undefined)).eq('disagree');
  });

  it('#324 — THE START TELLS ITS OWN STORY\'S TAIL: «Фора»\'s gain still in the air after the bonus turn is a beat, never «none» under the game\'s menu', () => {
    // The bottle's game ap0:205002 (Head Start played last): the two actions taken, the game proper asks its menu, the
    // start is back for the gain it owes out of its own shelf. Read as `none` it was a disagreement the director cured by
    // a release — a net doing the start's own ending; the start leaves by itself once the gain has landed.
    // (The scene says so itself, for every reader: `startServing.StartServingSignals.ownStory`.)
    const tail = actualStartOwner({...rest, serves: 'beat'});
    expect(tail).eq('beat');
    expect(startShadowVerdict('game', tail, undefined), 'a beat is never judged').eq('agree');
    // …and once the gain has landed, a start that still stands serving nothing is what it always was.
    expect(startShadowVerdict('game', actualStartOwner(rest), undefined)).eq('disagree');
  });
});

describe('startDirector — agreement and scope', () => {
  it('the corp mandatory move inside the bonus window is the bonus stage own sub-stage — agreed', () => {
    expect(startOwnersAgree('firstAction', 'bonusAction')).is.true;
    expect(startOwnersAgree('bonusAction', 'firstAction'), 'the other way round is a real disagreement').is.false;
    expect(startOwnersAgree('game', 'shell'), 'the start frame still standing (yielded) while the game proper asks — NOT agreement').is.false;
    expect(startOwnersAgree('game', 'none'), 'the start standing empty while the game asks is the finding the field showed').is.false;
  });

  it('a beat and a park are never judged; waiting accepts any calm pose; a step may be the start\'s or the shell\'s', () => {
    expect(startOwnersAgree('queue', 'beat')).is.true;
    expect(startOwnersAgree('board', 'parked')).is.true;
    expect(startOwnersAgree('waiting', 'none')).is.true;
    expect(startOwnersAgree('step', 'shell')).is.true;
    expect(startOwnersAgree('step', 'step')).is.true;
  });

  it('the field hang\'s shape is a disagreement: the city asked, the scene empty', () => {
    expect(startOwnersAgree('board', 'none')).is.false;
    expect(startOwnersAgree('step', 'firstAction'), 'a stage over a question (the sponsor\'s pick)').is.false;
    expect(startOwnersAgree('queue', 'none')).is.false;
  });

  it('judges the start flow only — a game-proper surface is not its business, a start-only question is', () => {
    expect(startShadowInScope('step', 'game')).is.false;
    expect(startShadowInScope('board', 'game')).is.false;
    expect(startShadowInScope('queue', 'game'), 'a deployment item with no scene is a finding').is.true;
    expect(startShadowInScope('board', 'none')).is.true;
  });

  it('a HELD prompt is judged only over a screen with nothing to do (a reveal to take is the player\'s own wait)', () => {
    expect(startShadowVerdict('board', 'step', 'reveal'), 'Valley Trust: the drawn preludes to take').eq('agree');
    expect(startShadowVerdict('firstAction', 'step', 'reveal')).eq('agree');
    expect(startShadowVerdict('board', 'none', 'remote-landing'), 'the field hang').eq('held');
    expect(startShadowVerdict('board', 'beat', 'board-story')).eq('held');
    expect(startShadowVerdict('board', 'none', undefined)).eq('disagree');
    expect(startShadowVerdict('queue', 'queue', undefined)).eq('agree');
  });

  it('the judge counts the states it read — the field export\'s one number of it; a new session starts from nothing', () => {
    resetStartShadowLog();
    startShadowLog.judged += 3;
    expect(startShadowLog).to.deep.eq({judged: 3});
    resetStartShadowLog();
    expect(startShadowLog).to.deep.eq({judged: 0});
  });
});

/**
 * PHASE 1 — THE DIRECTOR ACTS (the owner, 2026-10-31): a standing disagreement is cured through the doors that
 * already exist, by name. The cure is PURE here; the shell runs it (the scene's `healStrand`, the yield, the release)
 * from the LEVEL DOOR and from the liveness ladder's rung `start-director` (rank 15).
 */
describe('startDirector — phase 1, the cure of a confirmed finding', () => {
  const cure = (expected: Parameters<typeof startDirectorCure>[0]['expected'], actual: Parameters<typeof startDirectorCure>[0]['actual']) =>
    startDirectorCure({kind: 'disagree', expected, actual});

  it('the START must serve and nobody does → HEAL through the scene\'s doors', () => {
    expect(cure('queue', 'none')).to.eq('heal');
    expect(cure('firstAction', 'none')).to.eq('heal');
    expect(cure('bonusAction', 'none')).to.eq('heal');
    expect(cure('wizard', 'none')).to.eq('heal');
  });

  it('the SHELL\'s surface must serve (a step, the board) and the start stands in the way → YIELD', () => {
    expect(cure('step', 'none')).to.eq('yield');
    expect(cure('step', 'queue')).to.eq('yield');
    expect(cure('board', 'firstAction')).to.eq('yield');
  });

  it('the GAME PROPER has begun and the start still stands, in any pose → RELEASE (the field of 2026-10-31 22:15)', () => {
    expect(cure('game', 'none')).to.eq('release');
    expect(cure('game', 'queue')).to.eq('release');
    expect(cure('game', 'shell'), 'a yield already happened — the frame still covers the board').to.eq('release');
    expect(cure('game', 'game'), 'the start is gone').to.eq('none');
    expect(cure('game', 'board'), 'a live placement').to.eq('none');
  });

  it('a HELD prompt is no disagreement at all — its admission block\'s ledgered debt, never the director\'s to cure', () => {
    expect(startShadowVerdict('board', 'none', 'remote-landing')).eq('held');
    expect(startShadowVerdict('queue', 'beat', 'played-hero')).eq('held');
  });

  it('a disagreement the player can ACT on is logged only — the shell already serving a start question, the board under a placement', () => {
    expect(cure('queue', 'shell'), 'the strand\'s yield already happened — not undone').to.eq('none');
    expect(cure('firstAction', 'board')).to.eq('none');
    expect(cure('step', 'shell')).to.eq('none');
  });
});

describe('startDirector — the level door', () => {
  it('opens for every cure the director has — heal, yield, release — and for nothing it would not cure', () => {
    expect(stepUnderTheGamesMenu({expected: 'game', actual: 'step'}), 'a step\'s own end').is.true;
    expect(startLevelDoorMay({kind: 'disagree', expected: 'game', actual: 'step'}), '…is the step\'s door\'s').is.false;
    expect(stepUnderTheGamesMenu({expected: 'game', actual: 'firstAction'}), 'a stage is the start\'s').is.false;
    expect(startLevelDoorMay({kind: 'disagree', expected: 'queue', actual: 'none'}), 'heal: the start\'s own question, nobody serving it').is.true;
    expect(startLevelDoorMay({kind: 'disagree', expected: 'step', actual: 'queue'}), 'yield: the shell\'s step under a standing start').is.true;
    expect(startLevelDoorMay({kind: 'disagree', expected: 'board', actual: 'none'}), 'yield: a placement under a standing start').is.true;
    expect(startLevelDoorMay({kind: 'disagree', expected: 'game', actual: 'none'}), 'release: the game asks, the start stands empty').is.true;
    expect(startLevelDoorMay({kind: 'disagree', expected: 'game', actual: 'queue'}), 'release: the game asks, the start stands in a pose of its own').is.true;
    // (No cure — no door: the shell serving a start question is a deliberate fallback.)
    expect(startLevelDoorMay({kind: 'disagree', expected: 'queue', actual: 'shell'})).is.false;
  });

  it('stays shut in ONE state — a step standing under the menu of the game is another door\'s question; a yielded start is this one\'s', () => {
    expect(startDirectorCure({kind: 'disagree', expected: 'game', actual: 'step'})).eq('release');
    expect(startLevelDoorMay({kind: 'disagree', expected: 'game', actual: 'step'}), 'the conclusion\'s door, the player\'s hold, or the strand\'s — never a release under it').is.false;
    // A yield already happened and the frame still covers the board (the field of 2026-10-31 22:15): released by level.
    expect(startDirectorCure({kind: 'disagree', expected: 'game', actual: 'shell'})).eq('release');
    expect(startLevelDoorMay({kind: 'disagree', expected: 'game', actual: 'shell'})).is.true;
  });

  it('waits past every hand-off the scene plays — on the bar of its sisters, frames AND a floor, and not a second', () => {
    // (ONE bar for the three doors of one law. Frames alone move with the display — eight frames are 133 ms at 60 Hz
    // and 55 ms at 144 Hz — so the floor in milliseconds is part of the bar, never an option of one door.)
    expect(START_LEVEL_DOOR_QUIET_FRAMES).to.eq(CONCLUSION_DOOR_QUIET_FRAMES).and.eq(START_STRAND_DOOR_QUIET_FRAMES);
    expect(START_LEVEL_DOOR_QUIET_MS).to.eq(CONCLUSION_DOOR_QUIET_MS).and.eq(START_STRAND_DOOR_QUIET_MS);
    expect(START_LEVEL_DOOR_QUIET_MS, 'a floor that a fast display cannot shorten').to.be.at.least(200);
    expect(START_LEVEL_DOOR_QUIET_MS, 'never seconds').to.be.lessThan(500);
    // …and the door is the family's module — the floor is not this door's to forget.
    const controller = fs.readFileSync(path.resolve(__dirname, '../../src/client/console/shell/startController.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(controller).to.match(/observeLevelDoor\(level, \{key: standing, quiet: flight === '', now: pageNow\(\)\},\s+\{frames: START_LEVEL_DOOR_QUIET_FRAMES, ms: START_LEVEL_DOOR_QUIET_MS\}\);/);
  });
});
