import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {PresentationTimeFacts, presentationHeldByThePlayerFrom} from '../../src/client/console/announceWhoseTime';

/**
 * WHOSE TIME A FIRST PRESENTATION's BOUND WAS — the pure decision (`announceWhoseTime.ts`). The bottle's road is
 * `replayRevealTakeIsThePlayers.bottle.ts` (the freeze gate's Reds discard on `reprocessing-plant-locked`).
 */
const NOTHING: PresentationTimeFacts = {
  reviewHeld: false, revealMode: undefined, drawnRevealOffersTake: false, playingHolds: 0, blockingHolds: 0, playersLook: '', feedRead: true,
  rawDrawnRevealPending: false, playedHeroHolds: false, tilePlacementHolds: false, nomadMoveHolds: false, globalGates: 0,
};
/** A drawn reveal on screen, waiting for its take: its mode is `drawn` only while its batch's pending flag is up. */
const DRAWN_TAKEABLE: PresentationTimeFacts = {...NOTHING, revealMode: 'drawn', rawDrawnRevealPending: true, drawnRevealOffersTake: true};
const PLAYERS_REVEAL = 'a reveal waits for the player to take it';

describe('announceWhoseTime — the bound of a first presentation is the game\'s, never the player\'s', () => {
  it('THE CLASS: a drawn reveal that takes a press, nothing else standing, is the player\'s time (its pending flag is its own)', () => {
    expect(presentationHeldByThePlayerFrom(DRAWN_TAKEABLE)).to.equal(PLAYERS_REVEAL);
  });

  it('a drawn reveal that takes NO press (covered, busy, parked, emptied) is the game\'s time: the bound is said', () => {
    expect(presentationHeldByThePlayerFrom({...DRAWN_TAKEABLE, drawnRevealOffersTake: false})).to.equal('');
    // …and the turn review the player keeps open beside it does not make it theirs.
    expect(presentationHeldByThePlayerFrom({...DRAWN_TAKEABLE, drawnRevealOffersTake: false, reviewHeld: true})).to.equal('');
  });

  it('a drawn batch that has NOT presented yet is the game\'s, whatever else the player keeps open', () => {
    expect(presentationHeldByThePlayerFrom({...NOTHING, rawDrawnRevealPending: true, reviewHeld: true})).to.equal('');
    expect(presentationHeldByThePlayerFrom({...NOTHING, rawDrawnRevealPending: true, revealMode: 'result'})).to.equal('');
  });

  it('the turn review the player keeps open, nothing of the game\'s beside it, is theirs', () => {
    expect(presentationHeldByThePlayerFrom({...NOTHING, reviewHeld: true})).to.equal('the player keeps the turn review open');
    expect(presentationHeldByThePlayerFrom({...DRAWN_TAKEABLE, reviewHeld: true})).to.equal(`the player keeps the turn review open + ${PLAYERS_REVEAL}`);
  });

  it('anything of the game\'s own beside the player\'s makes the time the game\'s', () => {
    const games: Array<[string, Partial<PresentationTimeFacts>]> = [
      ['a hold that plays', {playingHolds: 1, blockingHolds: 1}],
      ['the feed\'s card being read', {feedRead: false}],
      ['the played hero', {playedHeroHolds: true}],
      ['a tile landing', {tilePlacementHolds: true}],
      ['a nomad move', {nomadMoveHolds: true}],
      ['a gate in front of every surface', {globalGates: 1}],
    ];
    for (const [what, fact] of games) {
      expect(presentationHeldByThePlayerFrom({...DRAWN_TAKEABLE, ...fact}), `${what} over a takeable reveal`).to.equal('');
      expect(presentationHeldByThePlayerFrom({...NOTHING, reviewHeld: true, ...fact}), `${what} over the turn review`).to.equal('');
    }
  });

  it('A HOLD THAT HANDS THE SCREEN OVER plays nothing: a reveal read under the generation\'s rise is still the player\'s', () => {
    const rise = {playingHolds: 0, blockingHolds: 1, reviewHeld: true};
    expect(presentationHeldByThePlayerFrom({...DRAWN_TAKEABLE, ...rise})).to.equal(PLAYERS_REVEAL);
    // …and alone it is the game's: it waits for nothing the player could give (nor is it the turn review).
    expect(presentationHeldByThePlayerFrom({...NOTHING, ...rise})).to.equal('');
  });

  it('A LOOK THE PLAYER OPENED is theirs, and so is what it keeps from the screen — a scene that plays under it is the game\'s', () => {
    const look = {playersLook: 'the information screen'};
    const LOOKS = 'the player looks at the information screen';
    expect(presentationHeldByThePlayerFrom({...NOTHING, ...look})).to.equal(LOOKS);
    // (The browser game 251045: a drawn batch not presented yet, the generation's rise behind it.)
    expect(presentationHeldByThePlayerFrom({...NOTHING, ...look, rawDrawnRevealPending: true, blockingHolds: 1, reviewHeld: true})).to.equal(LOOKS);
    expect(presentationHeldByThePlayerFrom({...DRAWN_TAKEABLE, ...look, drawnRevealOffersTake: false})).to.equal(LOOKS);
    expect(presentationHeldByThePlayerFrom({...NOTHING, ...look, playingHolds: 1, blockingHolds: 1})).to.equal('');
    expect(presentationHeldByThePlayerFrom({...NOTHING, ...look, tilePlacementHolds: true})).to.equal('');
  });

  it('nothing standing at all is no excuse: the time is the game\'s', () => {
    expect(presentationHeldByThePlayerFrom(NOTHING)).to.equal('');
  });

  it('THE SHELL PASSES THE REVEAL\'S OWN WORD and the live gates — never a literal (the source, read)', () => {
    const source = fs.readFileSync(path.resolve(__dirname, '../../src/client/console/shell/mandatoryController.ts'), 'utf8');
    expect(source, 'the take term is the reveal\'s registry').to.include('drawnRevealOffersTake: drawnRevealOffersTake(),');
    expect(source, 'a hold is asked whether it plays').to.include('playingHolds: blockingHoldsPlaying().filter((label) => holdHeldForPlayerNow(label) === undefined).length,');
    expect(source, 'the gates are the live registry').to.include('globalGates: activeInputAbsorbers(undefined, true).length,');
    expect(source, 'the decision is the pure one').to.include('return presentationHeldByThePlayerFrom({');
  });
});
