/*
 * THE PAGE HAS ONE TIME, AND A SLEEP IS NOT ON IT (FREEZE ZERO, 2026-12-27 — the pilot whose lid is closed every so many presses).
 *
 * The kernel's bounds knew of the sleep, and everything beside them read the wall: the arbiter («10800 s without progress»), the watchdog
 * (a live start's holds expired), the leak detector, the debts of the view and of the opening. A healthy table filed them all on waking.
 * So whoever measures how long a thing has STOOD asks `pageNow()` (`kernel/flowClock.ts`), and the wall's own clock is read only by what
 * names a moment of the world. The list is closed: a new reader of `Date.now()` in the console says here what moment it names.
 */
import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

const ROOTS = ['src/client/console', 'src/client/components/console', 'src/client/components/presentation', 'src/client/components/notifications'];
/** …and beside the console: what holds a view back, and the ceremony of a milestone. */
const BESIDE = ['src/client/components/deferredViewRefresh.ts', 'src/client/components/ma/maCeremonyState.ts'];

const NAMES_A_MOMENT: Readonly<Record<string, string>> = {
  'src/client/console/kernel/flowClock.ts': 'the page\'s time is made of it',
  'src/client/console/campaign/campaignChannel.ts': 'the lobby\'s channel: a look at the server, before any game',
  'src/client/console/loadingScreenState.ts': 'the orbit both curtains draw from one wall, and the departure the NEXT page reads',
  'src/client/components/console/ConsoleLoadingScreen.vue': 'the pulse both curtains draw from one wall',
  'src/client/console/fieldRecorder.ts': 'the date of a record another session reads',
  'src/client/console/session/sessionRebuild.ts': 'a memory that outlives the page',
  'src/client/console/e2eReadiness.ts': 'the date of a snapshot',
  'src/client/console/cardReaction/cardReactionDirector.ts': 'the hour a card of the news is dated by',
  'src/client/components/notifications/NotificationLayer.vue': 'the hour a card of the news is dated by',
  'src/client/components/notifications/notificationState.ts': 'the hour a card of the news is dated by',
};

function sources(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const full = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? sources(full) : /\.(?:ts|vue)$/.test(entry.name) ? [full] : [];
  });
}

/** A file's readings of the wall, comments aside. A clock with a fallback (`performance.now() : Date.now()`) is that clock's. */
function readsTheWall(file: string): boolean {
  return fs.readFileSync(file, 'utf8').split('\n')
    .some((line) => line.includes('Date.now()') && !/^\s*(?:\*|\/\/|\/\*)/.test(line) && !line.includes('performance'));
}

describe('the page\'s own time — a sleep of the machine is nobody\'s wait', () => {
  it('nothing in the console measures an age by the wall', () => {
    const reading = [...ROOTS.flatMap(sources), ...BESIDE].filter(readsTheWall).sort();
    expect(reading).to.deep.equal(Object.keys(NAMES_A_MOMENT).sort());
  });
});
