import {expect} from 'chai';
import {readFileSync} from 'fs';

/*
 * A STEP OF THE START THAT IS TAKEN ON AN EDGE IS ASKED AT THE MOUNT TOO.
 *
 * The start's stages live in module state (`consoleStartState`) and outlive the scene: set aside, it is unmounted, and what fell due meanwhile
 * is `true` already when the scene is back. A watcher hears no `true → true`. Three steps were lost this way, one at a time: the stage's leave
 * (CI, game 491), the release of a settled deployment (the box, game 2821), and the turn of the next corporation (the bottle, game 400120 — a
 * start that could not be played on until the page was replaced).
 *
 * So every watcher of a stage's step here is either asked by `onMounted` by its own name, or named below with who asks for it.
 */
const SCENE = readFileSync('src/client/components/console/ConsoleStartScene.vue', 'utf8').replace(/\r\n/g, '\n');
const MOUNT = SCENE.slice(SCENE.lastIndexOf('\nonMounted(() => {'), SCENE.lastIndexOf('\nonBeforeUnmount('));

/** Watched on an edge and not asked at the mount by its own name: what asks in its place, or why nothing has to. */
const ASKED_OTHERWISE: Readonly<Record<string, {by?: string, why?: string}>> = {
  firstActionOwedNow: {by: 'firstActionRestandDue'},
  firstActionChainQuiet: {by: 'firstActionRestandDue'},
  firstActionCorpNow: {why: 'it swaps the seat of a STANDING stage, whose question cannot change while the start is set aside'},
  firstActionSeatMissing: {why: 'the mount seats the corporation of a standing (or performing) stage itself'},
  bonusActionsOwedNow: {why: 'it writes down whose window it is; the window itself is entered by `bonusActionEntryDue`'},
};

/** `watch(() => name.value, …)` over a fact of a stage, with no `immediate`. */
function edges(source: string): Array<string> {
  const out: Array<string> = [];
  for (const match of source.matchAll(/\nwatch\(\(\) => ((?:firstAction|bonusAction|deployment)\w*)\.value,[\s\S]*?\n\}(?:, (\{[^\n]*\}))?\);/g)) {
    if (!/immediate: true/.test(match[2] ?? '')) {
      out.push(match[1]);
    }
  }
  return [...new Set(out)].sort();
}

describe('the start — what a stage owes is asked when the scene comes back', () => {
  it('every edge of a stage\'s step has its asker at the mount', () => {
    const watched = edges(SCENE);
    expect(watched, 'the guard reads the scene (a positive control)').to.include.members(['firstActionLeaveDue', 'firstActionChainQuiet']);
    const unasked = watched.filter((name) => {
      const other = ASKED_OTHERWISE[name];
      return !MOUNT.includes(`(${name}.value)`) && !(other?.by !== undefined && MOUNT.includes(`(${other.by}.value)`)) && other?.why === undefined;
    });
    expect(unasked, 'ask it in `onMounted` (…or name here who does)').to.deep.equal([]);
  });

  it('…and the list above names nothing that is gone', () => {
    const watched = edges(SCENE);
    expect(Object.keys(ASKED_OTHERWISE).filter((name) => !watched.includes(name))).to.deep.equal([]);
  });

  it('the guard sees a step nobody asks for', () => {
    expect(edges('\nwatch(() => firstActionNewDue.value, (due: boolean) => {\n  go(due);\n});\nwatch(() => bonusActionSeen.value, (): void => {\n  go();\n}, {immediate: true});'))
      .to.deep.equal(['firstActionNewDue']);
  });
});
