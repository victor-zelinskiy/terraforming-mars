/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A CELL PICKED FOR A QUESTION'S BRANCH FOLLOWS THE QUESTION THAT STANDS (#569). «Place a tile» inside an `or` is the client's own pick: nothing is sent until
 * the cell is confirmed, and the board works from the branch as it was when the player opened it. The question may change under it and read the same — the
 * next final greenery after the one whose answer was lost — and a latch of the question does not end there, for its identity is what the player reads. So
 * at every applied view the pick takes the live branch WHOLE (its cells, why the others are refused, its title); a branch that places nothing any more
 * drops it. The locked cell stays while it is still offered: the board compares the cells. The plants' conversion has had this rule of its own
 * (`convertController.reconcileConvertPlants`).
 */
import {PlayerInputModel} from '@/common/models/PlayerInputModel';

/** `index` — the branch's place among the question's options; `spacePrompt` — the branch itself. */
export type TaskSpacePick = {index: number, spacePrompt: PlayerInputModel};

/** The pick of the branch at `index` of the question `asked`; `undefined` — there is no cell to pick there. PURE. */
export function pickOfTheQuestion(index: number, asked: PlayerInputModel | undefined): TaskSpacePick | undefined {
  const branch = asked?.type === 'or' ? asked.options[index] : undefined;
  return branch?.type === 'space' ? {index, spacePrompt: branch} : undefined;
}
