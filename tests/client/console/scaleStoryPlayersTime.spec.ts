/*
 * THE SCALES' STORY BEHIND THE PLAYER's OWN SURFACE IS THE PLAYER's TIME (CI's autopilot, browser games 157005 /
 * 157014 — `[liveness] still hold — board-beat-scale-story[blocking] stand 6s with nothing moving on the page`).
 *
 * A refused submit raises the transport's alert over the board; a scale step's rating, a member of the park's drain,
 * waits for a marker the alert covers — honestly: a token never flies under a veil. The blocking story window stood
 * with it until the player dismissed the alert, and said nothing of whose wait it was: the still-hold judge named a
 * story nobody was stuck in. The hold says it now (`heldForPlayer` — `scaleStoryHeldByPlayer`), by its member's word.
 */
import {expect} from 'chai';
import {
  boardBeatParkState, registerBoardBeatStoryMember, resetBoardBeatPark, scaleStoryHeldByPlayer,
} from '@/client/console/boardBeatPark';
import {activeAnimationHoldLabels, holdWaitsForPlayer, refreshAnimationHolds} from '@/client/components/presentation/animationHold';
import {holdsJudgedStill} from '@/client/console/waitGraph/motionWitness';

describe('the scales\' story behind the player\'s own surface waits on the player', () => {
  let unregister: () => void = () => {};
  let coveredBy: string | undefined;

  beforeEach(() => {
    resetBoardBeatPark();
    coveredBy = undefined;
    unregister = registerBoardBeatStoryMember('spec-rating', {
      busy: () => true,
      quiet: () => new Promise<void>(() => {}),
      endCovered: () => coveredBy !== undefined,
      endCoveredBy: () => coveredBy,
    });
  });

  afterEach(() => {
    unregister();
    boardBeatParkState.scaleStory = false;
    resetBoardBeatPark();
    refreshAnimationHolds();
  });

  it('a busy member whose marker the player\'s own alert covers: the blocking story says it waits on the player', () => {
    boardBeatParkState.scaleStory = true;
    refreshAnimationHolds();
    expect(holdWaitsForPlayer('board-beat-scale-story'), 'the marker in view: the story is the game\'s own motion').to.eq(undefined);
    coveredBy = 'con-alert';
    const why = holdWaitsForPlayer('board-beat-scale-story');
    expect(why, 'the alert is the player\'s — their time').to.contain('con-alert');
    expect(scaleStoryHeldByPlayer()).to.eq(why);
    expect(holdsJudgedStill(activeAnimationHoldLabels(), holdWaitsForPlayer), 'the still judge leaves the player\'s wait alone')
      .to.not.include('board-beat-scale-story[blocking]');
    // THE CONTROL: the alert dismissed (or never painted) — no cover of the player's stands, and the very same story is a
    // motion again, judged as one: «held for the player» is the cover's word, never a blanket excuse.
    coveredBy = undefined;
    expect(holdWaitsForPlayer('board-beat-scale-story'), 'no player cover: the game\'s own motion').to.eq(undefined);
    expect(holdsJudgedStill(activeAnimationHoldLabels(), holdWaitsForPlayer), 'judged again the moment the cover is gone')
      .to.include('board-beat-scale-story[blocking]');
  });

  it('no story window standing: nothing is said', () => {
    coveredBy = 'con-alert';
    expect(scaleStoryHeldByPlayer()).to.eq(undefined);
  });
});
