/**
 * THE PILOT's HANDS — rules of a LAYOUT the two pilots share (the real browser's `tests/e2e/console-autopilot.spec.ts`,
 * the bottle's `tests/client/bottle/autopilot.ts`).
 *
 * FREEZE ZERO, stage M — «A DOOR IS FILED ONLY WHEN THE PILOT's HANDS ARE SPENT» (the box's count on 74910b95e2,
 * `tm-fz-p-audit/reports/B8-door-answers.md`): of the six places the door answered in a hundred games, four were
 * screens a player answers at once and the pilot had no hands for. A door the pilot answers for want of a hand is a
 * row the report reads as the PRODUCT's — the instrument lying. Each hand is a rule of the layout, never of a case.
 *
 * Pure — no import: both worlds bundle it.
 */

/** A card of a start step's row, as the page shows it (`.con-cards__slot[data-step-slot]`). */
export type PilotStepSlot = {name: string, picked: boolean, dim: boolean};

/**
 * THE TARGET WALK OF A START STEP, BY INDEX, IN BOTH DIRECTIONS (box games 3030 · 3036: the walk knew only →, the
 * corporation the game is for stood to the LEFT, and twenty presses at the row's end moved nothing before the door
 * answered). The press that brings the cursor to the NEAREST card the game is for that is not taken yet — and A on it.
 * `undefined`: nothing of the step is owed.
 */
export function startTargetPress(slots: ReadonlyArray<PilotStepSlot>, focused: number, isTarget: (name: string) => boolean): 'Enter' | 'ArrowLeft' | 'ArrowRight' | undefined {
  const owed = slots.map((slot, i) => ({slot, i})).filter((x) => isTarget(x.slot.name) && !x.slot.picked);
  if (owed.length === 0) {
    return undefined;
  }
  if (owed.some((x) => x.i === focused)) {
    return 'Enter';
  }
  const nearest = owed.reduce((a, b) => (Math.abs(b.i - focused) < Math.abs(a.i - focused) ? b : a));
  return nearest.i < focused ? 'ArrowLeft' : 'ArrowRight';
}

/**
 * A PICK THAT WOULD DISPLACE A CARD THE GAME IS FOR (box game 3030: the corporation step takes ONE card, and A on the
 * other corporation REPLACED the dealt one — the target walk began again, and the two rules undid each other until the
 * door). A step at its max dims its unpicked cards (`con-cards__slot--dim`), and A on a dimmed card replaces a pick:
 * while a card the game is for stands taken there, the pilot never presses it.
 */
export function startPickDisplacesTarget(slots: ReadonlyArray<PilotStepSlot>, focused: number, isTarget: (name: string) => boolean): boolean {
  const here = slots[focused];
  return here !== undefined && !here.picked && here.dim && slots.some((slot) => slot.picked && isTarget(slot.name));
}

/**
 * A BOARD MODE IS LEFT BY ITS OWN EXIT (box game 3094: a random R3 at home entered the scale inspection; the walk home
 * pressed B eight times — in the mode, with a question set aside, B brings the question back and the next B folds it
 * again — and the wait at home nudged the stick round the scale's ring until the door answered; R3 «Выйти» was a look
 * key, never pressed). With no frame standing, a bar that offers a stick's «Exit» is a MODE of the board: that key is
 * the way home. The offers as `{key, label}` — the bottle's own; the browser's are read off its bar's text.
 */
export function boardModeExitKey(frames: ReadonlyArray<string>, offers: ReadonlyArray<{key: string, label: string}>): 'KeyV' | 'KeyC' | undefined {
  if (frames.length > 0) {
    return undefined;
  }
  const exit = offers.find((o) => (o.key === 'KeyV' || o.key === 'KeyC') && /^(Exit|Выйти)$/.test(o.label.trim()));
  return exit === undefined ? undefined : exit.key as 'KeyV' | 'KeyC';
}

/** The stick exits a browser bar's TEXT offers (its glyph and its word run together: «…R3Выйти»). */
export function stickExitsOfBar(bar: string): Array<{key: string, label: string}> {
  const out: Array<{key: string, label: string}> = [];
  for (const [glyph, key] of [['R3', 'KeyV'], ['L3', 'KeyC']] as const) {
    const m = new RegExp(`${glyph}(Выйти|Exit)`).exec(bar);
    if (m !== null) {
      out.push({key, label: m[1]});
    }
  }
  return out;
}
