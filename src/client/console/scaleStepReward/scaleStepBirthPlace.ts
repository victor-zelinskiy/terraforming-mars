/**
 * WHERE THE TOKEN OF A SCALE'S STEP IS BORN. On the marker that made the step — and, when a plate stands over that marker, on the reading of the
 * SAME scale in the top strip.
 *
 * The announce plate («Разместить озеленение» of a game's end, any «you have a decision») hangs under the strip, over the crown of the Venus arc,
 * and above the flight layer: a token born under it is a token from nowhere, so its flight was not begun and the counter ticked untold (issue #516).
 * The plate waits for nobody — a reaction never delays a decision the player owes — and nobody waits for the plate: the strip is the one other
 * place that says this scale, and no plate stands over it.
 */
import {ScaleMarkerAccent} from '@/client/components/board/scaleMarkerArrival';
import {firstVisibleEnd, transferEndVerdict} from '@/client/console/resourceTransfer/transferEndVisible';

export type ScaleBirthPlace = {el: Element, on: 'marker' | 'strip'};

export function scaleStepBirthPlace(accent: ScaleMarkerAccent, marker: Element): ScaleBirthPlace {
  const end = transferEndVerdict(marker);
  const strip = end.visible || end.why !== 'covered' ? undefined : firstVisibleEnd(`.con-status__param--${accent} .con-status__icon`);
  return strip === undefined ? {el: marker, on: 'marker'} : {el: strip, on: 'strip'};
}
