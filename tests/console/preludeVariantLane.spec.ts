import {expect} from 'chai';
import {preludeVariantLane, VARIANT_LANE_MIN_REM} from '../../src/client/console/deckPick/variantLane';
import {QUEUE_FX_EDGE_REM, QUEUE_FX_GAP_REM, startQueueFxLane} from '../../src/client/console/startQueueLayout';

/*
 * THE «ВАРИАНТ» STEP HAS THE ROOM ITS ROWS NEED — the lane beside the chosen prelude (`preludeVariantLane`), on the couch's
 * numbers (CSS px of 1920 × 1080 at 20 px to the rem). The class: Board of Directors draws ONE prelude into a stage that shares
 * the screen with the source card, and its rows were drawn in 14.6 rem — chips over the edge, the verdict's rows under them.
 */
describe('preludeVariantLane — the step beside the prelude it is about', () => {
  const REM = 20;
  const box = (left: number, width: number) => ({left, top: 200, width, height: 560});
  const width = (zone: {width: number}, lane: {left: number, right: number}) => zone.width - lane.left - lane.right;

  it('one card in the middle of a shared stage gives way, and the rows get their 28 rem', () => {
    const [zone, hero] = [box(800, 1090), box(1146, 398)];
    expect(width(zone, startQueueFxLane(zone, hero, REM)!), 'the control: beside the card where it stands').to.be.lessThan(15 * REM);
    const lane = preludeVariantLane(zone, hero, REM)!;
    expect([lane.side, width(zone, lane)]).to.deep.equal(['right', VARIANT_LANE_MIN_REM * REM]);
    expect(lane.stepAside, 'away from the step').to.be.lessThan(0);
    expect(hero.left + lane.stepAside, 'and never off the stage').to.be.at.least(zone.left + QUEUE_FX_EDGE_REM * REM);
    expect(lane.left - (hero.left + hero.width + lane.stepAside - zone.left), 'the gap between the two is kept').to.be.closeTo(QUEUE_FX_GAP_REM * REM, 1);
  });

  it('a card with a wide lane beside it stands where it stood', () => {
    const [zone, hero] = [box(260, 1640), box(280, 398)];
    expect(preludeVariantLane(zone, hero, REM)).to.deep.equal({...startQueueFxLane(zone, hero, REM)!, stepAside: 0});
  });

  it('a hero at the row\'s right end gives way to the right, as far as the stage lets it', () => {
    const [zone, hero] = [box(0, 900), box(480, 398)];
    const lane = preludeVariantLane(zone, hero, REM)!;
    expect([lane.side, lane.stepAside]).to.deep.equal(['left', 2]);
  });
});
