/**
 * @console-shared LIVE — A TILE'S REFUSAL IS ONE SHORT LINE; the whole sentence stands on the rail under the grid.
 *
 * A colony tile has one line for its reason, and three of the server's own are sentences («Ни одна ваша карта не примет
 * мехи, астероиды или истребители с этой торговли») — on the couch's 4K the tile showed «Ни одна ваша карта не примет
 * мехи, …», the one word that tells them apart cut. The tile says the KIND of the refusal, whole; the rail says which.
 * A reason that is not here is printed as it is. Spec: `tests/console/colonyTileReason.spec.ts` (held to the server's own
 * constants).
 */
const NO_HOLDER = 'No card for the reward';
const SHORT: Readonly<Record<string, string>> = {
  'No card of yours can hold the data this trade pays': NO_HOLDER,
  'No card of yours can hold the floaters this trade pays': NO_HOLDER,
  'No card of yours can hold the mechs, asteroids or fighters this trade pays': NO_HOLDER,
};

/** The short key of a server's reason, or undefined when the reason is short enough to stand as it is. */
export function colonyTileShortReason(reasonKey: string): string | undefined {
  return SHORT[reasonKey];
}
