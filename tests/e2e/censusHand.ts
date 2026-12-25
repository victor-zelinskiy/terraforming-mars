import type {Page} from '@playwright/test';

/*
 * WHOSE HAND PRESSES — the driver's own (`consoleStart.ts` · `dispatchKey`: it has let the screen be seen before its window opened), or a
 * spec's raw `page.keyboard.press`. A hundred specs press raw, the endgame overview's walk among them, and under the census their screens
 * were left as fast as they came (`screenCensus.ts` · `seenBeforeRawPress`). A module of its own: the driver knows nothing of the census.
 */
const driven = new WeakSet<Page>();

/** The driver's dispatch: `send` is called at once, and is no raw press. */
export function driverSends<T>(page: Page, send: () => Promise<T>): Promise<T> {
  driven.add(page);
  try {
    return send();
  } finally {
    driven.delete(page);
  }
}

export function sentByDriver(page: Page): boolean {
  return driven.has(page);
}
