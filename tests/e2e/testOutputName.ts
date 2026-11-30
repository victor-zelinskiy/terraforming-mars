import * as path from 'path';

/** What of a test its output file is named by — a Playwright `TestInfo` has every one of these. */
export type TestOfOutput = {file: string, title: string, testId: string, retry: number, repeatEachIndex: number};

/**
 * THE NAME OF A TEST'S OWN OUTPUT FILE — one file per test, per attempt, per repeat; nobody builds it another way
 * (`tests/scripts/testOutputName.spec.ts`).
 *
 *   <spec>--<title>-<the test's own id>-r<retry>[-x<repeat>].json
 *
 * The title alone is NOT a name: the profiles of one test are one title in two describe blocks, a long title is cut, and
 * every Russian letter becomes «-». Named by it, 307 of 1,902 tests (f752c8ecd1) could write their cause classes over
 * another test's — `console-parliament-gallery`'s 117 tests left 13 files — and a defect of the test that was written
 * over was nowhere in the records (its annotation stayed). Playwright's `testId` is of the WHOLE path — the project, the
 * describe blocks, the title, the repeat — and the same on every attempt, so a retry stands beside its own first try.
 * (The title stays in front only to be read; what the files SAY is inside them, with the id.)
 */
export function testOutputName(test: TestOfOutput): string {
  const readable = `${path.basename(test.file, '.spec.ts')}--${test.title}`.replace(/[^\w.-]+/g, '-').slice(0, 130);
  const own = (test.testId.split('-').pop() ?? test.testId).slice(0, 12);
  // (The run of a repeated test is in the name too — `scripts/monkey-report.mjs` § `repeatOfFileName`.)
  const repeat = test.repeatEachIndex > 0 ? `-x${test.repeatEachIndex}` : '';
  return `${readable}-${own}-r${test.retry}${repeat}.json`;
}
