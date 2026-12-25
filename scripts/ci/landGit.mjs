/**
 * THE LANDING'S ONE MERGE (docs/claude/ci-findings.md § 3b) — `head` squashed into the index of the tree that stands.
 * Returns the files it CONFLICTS in (empty: it applied). Anything else that git refuses is thrown: it says nothing of the
 * branch. Guard: tests/ci/landGit.spec.ts, on two real histories that parted.
 *
 * `git` — the caller's own (`(argv) => stdout`): it carries the lane's name, without which git merges nothing.
 */
export function squashOnto(git, head) {
  try {
    git(['merge', '--squash', '--quiet', head]);
    return [];
  } catch (err) {
    const conflicts = git(['diff', '--name-only', '--diff-filter=U']).split('\n').filter((line) => line !== '');
    if (conflicts.length === 0) {
      throw err;
    }
    return conflicts;
  }
}
