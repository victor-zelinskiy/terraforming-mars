import {nodeProcess, nodeRequire} from './bottleNode';

/*
 * WHAT THE BOTTLE'S GAMES EVER DREW — opt-in, `TM_BOTTLE_STATES=<folder>`: every state of the console (a BEM element or modifier) a page
 * put into its document, with the first table that did.
 *
 * The states' map of the screen census (`scripts/ci/censusCoverage.mjs --states`) says which of them no 4K screen ever showed, and
 * not why. The bottle plays whole games through the real client: a state its games draw is one to walk to (and here is the table), a
 * state neither has ever drawn may have no road left at all — a row of the play sheet kept its tags, its penalty and its formula for a
 * year behind a filter that lets three other kinds through. The map reads these files: `--played <folder>`.
 *
 * In the document is not on the screen (a parked surface, no layout here): this is evidence of a road, never a look at a screen.
 */
const STATE = /^(?:con|cm|cleg|ccard)[a-z0-9-]*(?:__|--)/;
const drawn: Record<string, string> = {};

/** Watch the page that has just opened; the returned end reads what is still pending and writes the process's union. */
export function watchStatesDrawn(table: string): () => void {
  const folder = nodeProcess().env.TM_BOTTLE_STATES;
  if (folder === undefined || folder === '') {
    return () => undefined;
  }
  const note = (el: Element): void => {
    for (const name of Array.from(el.classList)) {
      if (STATE.test(name) && drawn[name] === undefined) {
        drawn[name] = table;
      }
    }
  };
  const take = (records: ReadonlyArray<MutationRecord>): void => {
    for (const record of records) {
      if (record.type === 'attributes') {
        note(record.target as Element);
      }
      for (const node of Array.from(record.addedNodes)) {
        if (node.nodeType === 1) {
          note(node as Element);
          (node as Element).querySelectorAll('[class]').forEach(note);
        }
      }
    }
  };
  const watch = new (window as unknown as {MutationObserver: typeof MutationObserver}).MutationObserver(take);
  document.body.querySelectorAll('[class]').forEach(note);
  watch.observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['class']});
  return () => {
    take(watch.takeRecords());
    watch.disconnect();
    const fs = nodeRequire()('fs') as typeof import('fs');
    const path = nodeRequire()('path') as typeof import('path');
    const pid = (nodeProcess() as unknown as {pid: number}).pid;
    fs.mkdirSync(folder, {recursive: true});
    fs.writeFileSync(path.join(folder, `states-${pid}.json`), JSON.stringify({states: drawn}));
  };
}
