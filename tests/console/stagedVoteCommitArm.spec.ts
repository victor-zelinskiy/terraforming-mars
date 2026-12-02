import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE STAGED VOTE'S COMMIT IS ARMED IN ITS PRESS'S TASK (CI's T07, 2026-12-02 — `transport/pressUnwind.ts`).
 *
 * `commitStagedTail` (`shell/stagedController.ts`) marks the play committing and sends the batch in ONE task. The
 * composer under the step arms the card's ACTION COMMIT off that committing edge — and an arm for a press is made in
 * the task that makes its submit. A pre-flush `watch` is a scheduler job AFTER that task: the commit's arm met the
 * funnel busy with its own POST and refused it (no commit, no price off the rail — the bottle's
 * `replayStagedVoteCommitArmed`, red on that tree). So the watcher is SYNCHRONOUS, and this row fails the day it is
 * «tidied» back — the bottle's road is long, this is its one-line witness.
 *
 * Read off the source: ① the watcher on `stagedVoteCommitMine` carries `flush: 'sync'`; ② it plays the commit
 * (`playCommitBeat`) — the arm this flush is for; ③ the staged tail marks committing BEFORE it sends (the edge comes
 * first, the POST after it, in one function).
 */
const COMPOSER = path.resolve('src/client/components/console/ConsoleActionComposer.vue');
const STAGED = path.resolve('src/client/console/shell/stagedController.ts');

/** The text of the call that opens at `at` — from its `(` to the matching `)` (strings and comments are not special-cased: none hold a paren here). */
function callAt(src: string, at: number): string {
  const open = src.indexOf('(', at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') {
      depth++;
    } else if (src[i] === ')') {
      depth--;
      if (depth === 0) {
        return src.slice(at, i + 1);
      }
    }
  }
  return src.slice(at);
}

/** THE VERDICT (pure): the rules this file reads, broken. */
export function stagedVoteArmVerdict(composer: string, staged: string): Array<string> {
  const out: Array<string> = [];
  const at = composer.indexOf('watch(() => stagedVoteCommitMine.value');
  if (at < 0) {
    return ['① no watcher on `stagedVoteCommitMine` — the staged vote\'s commit must still be armed by its press'];
  }
  const call = callAt(composer, at);
  if (!/\}, \{flush: 'sync'\}\)$/.test(call)) {
    out.push('① the watcher on `stagedVoteCommitMine` is not `flush: \'sync\'` — its arm runs a task after the vote\'s POST and is refused');
  }
  if (!call.includes('playCommitBeat(')) {
    out.push('② the watcher no longer plays the commit (`playCommitBeat`) — read again what the sync flush is for');
  }
  const tail = staged.indexOf('function commitStagedTail(');
  const body = tail < 0 ? '' : staged.slice(tail, staged.indexOf('\n  }\n', tail));
  const marks = body.indexOf('markStagedPlayCommitting()');
  const sends = body.indexOf('shell.submitBatch(');
  if (marks < 0 || sends < 0 || marks > sends) {
    out.push('③ `commitStagedTail` marks the play committing before it sends — the edge the composer arms on comes first');
  }
  return out;
}

describe('the staged vote\'s commit is armed in its press\'s task (T07)', () => {
  const composer = fs.readFileSync(COMPOSER, 'utf8');
  const staged = fs.readFileSync(STAGED, 'utf8');

  it('the composer\'s watcher is synchronous, plays the commit, and the tail marks before it sends', () => {
    expect(stagedVoteArmVerdict(composer, staged)).to.deep.equal([]);
  });

  it('CONTROLS — a tidied flush, a watcher that stopped arming, a tail that sends first: each is red', () => {
    const tidied = composer.replace(/(watch\(\(\) => stagedVoteCommitMine\.value[^]*?)\}, \{flush: 'sync'\}\);/, '$1});');
    expect(tidied, 'the plant took').to.not.equal(composer);
    expect(stagedVoteArmVerdict(tidied, staged).join('\n')).to.contain('① the watcher on `stagedVoteCommitMine` is not `flush: \'sync\'`');
    const silent = composer.replace(/(watch\(\(\) => stagedVoteCommitMine\.value[^]*?)playCommitBeat\(/, '$1void (');
    expect(stagedVoteArmVerdict(silent, staged).join('\n')).to.contain('②');
    const sendsFirst = staged.replace(/(function commitStagedTail\([^]*?)markStagedPlayCommitting\(\);/, '$1').replace(/(function commitStagedTail\([^]*?shell\.submitBatch\([^;]*;)/, '$1\n    markStagedPlayCommitting();');
    expect(stagedVoteArmVerdict(composer, sendsFirst).join('\n')).to.contain('③');
  });
});
