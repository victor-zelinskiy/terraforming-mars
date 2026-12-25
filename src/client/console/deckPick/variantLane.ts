import {QUEUE_FX_EDGE_REM, startQueueFxLane, StartQueueFxLane} from '@/client/console/startQueueLayout';

/** The room the «ВАРИАНТ» step asks for (root rem): a printed row with its `current → resulting` chips on one line. */
export const VARIANT_LANE_MIN_REM = 28;

type Box = {left: number, top: number, width: number, height: number};

/**
 * THE LANE OF THE PRELUDE PICK'S «ВАРИАНТ» STEP — beside the chosen prelude, on its wider side (`startQueueFxLane`), and never
 * narrower than the rows need while the stage has the room: `stepAside` is how far the card gives way (viewport px, signed).
 *
 * A pick of one card (Board of Directors) stands in the middle of a stage that shares the couch with the source card: the lane
 * was 14.6 rem, the rows' chips ran out of their plates and off the frame (the gallery of the fixtures, 4K, 2026-12-25).
 */
export function preludeVariantLane(zone: Box, hero: Box, remPx: number, localScale = 1): (StartQueueFxLane & {stepAside: number}) | undefined {
  const lane = startQueueFxLane(zone, hero, remPx, localScale);
  if (lane === undefined) {
    return undefined;
  }
  const k = localScale > 0 ? localScale : 1;
  const short = VARIANT_LANE_MIN_REM * remPx - (zone.width * k - lane.left - lane.right);
  const behind = lane.side === 'right' ? hero.left - zone.left : zone.left + zone.width - (hero.left + hero.width);
  const step = Math.max(0, Math.min(short, behind * k - QUEUE_FX_EDGE_REM * remPx));
  return lane.side === 'right' ?
    {...lane, left: Math.round(lane.left - step), stepAside: 0 - step / k} :
    {...lane, right: Math.round(lane.right - step), stepAside: step / k};
}
