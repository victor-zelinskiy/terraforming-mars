/*
 * WHAT TO PRESS NEXT on a screen one has not learnt — the pure half of `noveltyWalk.ts` (no page, no driver: `tests/console/noveltyWalkPlan.spec.ts`).
 */
export const KEY_OF: Readonly<Record<string, string>> = {
  confirm: 'Enter', back: 'Escape', secondary: 'KeyX', inspect: 'KeyY', bumperL: 'KeyQ', bumperR: 'KeyE', triggerL: 'Comma', triggerR: 'Period',
  stickL: 'KeyC', stickR: 'KeyV', view: 'KeyR', // (`menu` leaves the game: it is not a look at a screen of it)
};
const ARROWS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];

export type Scene = {kind: string, offers: Array<{control: string, label: string}>, states: Array<string>};

/** What is worth pressing here: the least pressed first; at equal use a look round before a step in, a step in before the way back. */
export function nextPress(scene: Pick<Scene, 'kind' | 'offers'>, pressed: ReadonlyMap<string, number>): {id: string, key: string} {
  const known = scene.offers.filter((offer) => KEY_OF[offer.control] !== undefined);
  const all = [
    ...known.map((offer) => ({id: `${scene.kind}|${offer.label}`, key: KEY_OF[offer.control], bias: offer.control === 'back' ? 9 : offer.control === 'confirm' ? 2 : 0})),
    ...ARROWS.map((key) => ({id: `${scene.kind}|${key}`, key, bias: 1})),
    // (A surface with verbs of its own — the card viewer — offers little or nothing: its pages are the bumpers', and B leaves it whether it says so or not.)
    ...(scene.offers.length > 1 ? [] : ['KeyQ', 'KeyE'].map((key) => ({id: `${scene.kind}|${key}`, key, bias: 1}))),
    ...(known.some((offer) => offer.control === 'back') ? [] : [{id: `${scene.kind}|Escape`, key: 'Escape', bias: 9}]),
    ...(known.some((offer) => offer.control === 'confirm') ? [] : [{id: `${scene.kind}|Enter`, key: 'Enter', bias: 8}]),
  ].map((each) => ({...each, cost: (pressed.get(each.id) ?? 0) * 10 + each.bias}));
  return all.reduce((best, each) => (each.cost < best.cost ? each : best));
}
