/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHO KEEPS THE LANDING'S WAIT FOR THE BOARD — a surface that will yield the board for an owed landing says so here (one keeper: the
 * sitting's world beat; PL-764). A file of its own because the keeper registers as its module loads, and that module and the landing's
 * import each other: whichever loaded second found the other's `let` not yet there («Cannot access 'boardWaitKeeper' before
 * initialization» — a spec that loaded the landing first died on it, and a page whose bundle did would not have risen).
 */
let keeper: (() => boolean) | undefined;

export function registerRemoteBoardWaitKeeper(next: (() => boolean) | undefined): void {
  keeper = next;
}

/** Is the wait kept right now — the board covered by a surface that has promised to step aside for this very landing? */
export function remoteBoardWaitKept(): boolean {
  return keeper?.() === true;
}
