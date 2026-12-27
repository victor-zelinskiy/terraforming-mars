export function generateRandomId(prefix: string): string {
  // 281474976710656 possible values.
  return prefix + Math.floor(Math.random() * Math.pow(16, 12)).toString(16);
}

export const serverId = process.env.SERVER_ID || generateRandomId('');
export const statsId = process.env.STATS_ID || generateRandomId('');
/** Which start of the server this is: a page says the one it was drawn from, and a restarted server is another table's. */
export let runId = generateRandomId('r');

let restarts = 0;
/** A test's restart of the server inside one process: from here on it is another run, for every route that names it. (Counted, never drawn: a test
 *  seeds the process's random, and the second draw of a seed is the first one's.) */
export function beginAnotherRunForTests(): void {
  runId = `r${(++restarts).toString(16)}-${runId.replace(/^r(?:[0-9a-f]+-)?/, '')}`;
}
