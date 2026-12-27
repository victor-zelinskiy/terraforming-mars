/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE INTERFACE HAS STEPPED ASIDE for a scene of the board — «Mars is terraformed»: the rails, the bar and every workspace are there at
 * zero ink, the board stands in view. A token paid to the rail in those five seconds has nowhere to land. The scales' own beats knew it
 * (`terraformedInterfaceAway`), each in its own words; a rival's greenery that came with the next view did not, and the point it brought
 * the viewer's city was a promise untold (the browser's game 306005, #514).
 *
 * So it is the ENGINE's rule, for every teller there is: a run that goes home to the interface sets out when the interface is back
 * (`runResourceTransfers`), and whoever measures a place on the board for it measures after that (the camera stands elsewhere meanwhile).
 * Who steps aside says so himself (`registerInterfaceAside`): this module imports no scene.
 */
import {shallowRef} from 'vue';
import {until} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';

/** Past every scene that takes the interface aside (the planet's is under six seconds): the tokens set out anyway, and the line says so. */
export const INTERFACE_ASIDE_MAX_MS = 12_000;

const asideRef = shallowRef<(() => boolean) | undefined>(undefined);

export function registerInterfaceAside(aside: (() => boolean) | undefined): void {
  asideRef.value = aside;
}

export function interfaceAside(): boolean {
  return asideRef.value?.() ?? false;
}

/** Resolves when the interface stands again. (Ask `interfaceAside()` first: a run that need not wait starts in the caller's own task.) */
export async function interfaceBack(what: string): Promise<void> {
  const node = beginCeilingWait({
    id: 'transfer:interface-aside', owner: 'resourceTransfer', what: 'the interface back from the scene it stepped aside for', maxMs: INTERFACE_ASIDE_MAX_MS,
    detail: what,
  });
  const result = await consoleSessionScope().wait(until('the interface back from the scene it stepped aside for', () => !interfaceAside()),
    {bound: {ms: INTERFACE_ASIDE_MAX_MS, quiet: 'said by the ceiling line'}});
  if (result.status === 'bound') {
    node.ceiling();
  } else {
    node.met();
  }
}
