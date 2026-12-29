import {computed, onScopeDispose, shallowReactive} from 'vue';
import {ConsoleCommand} from '@/client/console/consoleCommandModel';

/*
 * THE VERBS OF THE MENU'S OPEN WINDOW — said by the window, printed by the one command bar.
 *
 * The bar under a window was written by its host, which does not know what the window is doing: over «Выберите друга» it named the presses of the seat
 * behind it («Готово · Изменить» — the pad cancels and picks), over a rollback that A «selects». So every window printed its own line of hints above the
 * bar, and the two said different things. A window speaks its verbs here while it stands; the host prints them and keeps no table of its own.
 */
const speakers = shallowReactive<Array<() => ReadonlyArray<ConsoleCommand>>>([]);

/** Called from a window's set-up: its verbs, read live, for as long as it stands. A window opened over it speaks first; when that one goes, this one again. */
export function speakMenuVerbs(verbs: () => ReadonlyArray<ConsoleCommand>): void {
  const own = () => verbs();
  speakers.push(own);
  onScopeDispose(() => {
    const at = speakers.indexOf(own);
    if (at >= 0) {
      speakers.splice(at, 1);
    }
  });
}

/** What the bar prints: the verbs of the window on top, `undefined` while no window speaks (the host's own screen, a window still loading). */
export const menuVerbs = computed((): ReadonlyArray<ConsoleCommand> | undefined => {
  return speakers.length > 0 ? speakers[speakers.length - 1]() : undefined;
});
