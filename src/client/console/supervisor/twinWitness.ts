/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A STAGE HAS ONE INSTANCE (FREEZE ZERO, stage 9 — CLAUDE.md § A WORKSPACE IS ONE FLOW, law 1: «a claim and a teleport of the SAME instance —
 * never a second copy»). Two copies of one surface are two cursors, two selections and one pad: whichever answers, the other lies.
 *
 * Judged at rest, for looks in a row: a kind that stands ONCE in the stack is painted twice. (A nested instrument is a second frame of
 * its kind by design, and a surface playing its leave is not rest.) Said ONCE per screen.
 *
 * A DEFECT where it is met (`stage-twice:…`): measured first as a shadow, and silent over 23 284 looks of four freeze gates, a whole E2E and eleven
 * whole games (2026-12-26). The rule is pure; the supervisor counts what is painted, once a second.
 */
export const TWIN_LOOKS = 3;

export type TwinLook = {
  /** The standing stack: another one is another book. */
  screen: string,
  /** Painted surfaces, by the kind of their frame — the frames of that kind beside them. */
  painted: ReadonlyArray<{kind: string, surfaces: number, frames: number}>,
  rest: boolean,
};

export type TwinSpell = {readonly screen: string, readonly kind: string, readonly looks: number, readonly said: boolean};

export function initialTwinSpell(): TwinSpell {
  return {screen: '', kind: '', looks: 0, said: false};
}

export function observeTwin(spell: TwinSpell, look: TwinLook): {state: TwinSpell, say?: {kind: string, what: string}} {
  const on: TwinSpell = look.screen === spell.screen ? spell : {...initialTwinSpell(), screen: look.screen};
  const twin = look.painted.find((row) => row.surfaces > row.frames);
  if (!look.rest || twin === undefined) {
    return {state: {...on, kind: '', looks: 0}};
  }
  const looks = on.kind === twin.kind ? on.looks + 1 : 1;
  if (looks < TWIN_LOOKS || on.said) {
    return {state: {...on, kind: twin.kind, looks}};
  }
  return {state: {...on, kind: twin.kind, looks, said: true}, say: {kind: twin.kind, what: `${twin.surfaces} painted surfaces of «${twin.kind}» for ${twin.frames} frame(s) of it — ${look.screen}`}};
}
