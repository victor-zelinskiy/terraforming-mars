#!/usr/bin/env bash
# THE ONE WAY A JOB GETS ITS CHROMIUM: the browser of this checkout's Playwright and the system libraries it needs.
#
# The libraries come from Ubuntu's own archive. The runner's image also lists other vendors' repositories, and `apt-get
# update` fails WHOLE when any one of them does: on 2026-12-12 packages.microsoft.com answered 403, and three shards of
# two e2e runs fell before a test ran — each after three attempts, the retry asking the same broken list again. So every
# list that is not Ubuntu's is set aside first (the job installs nothing else by apt), and the retry is for the network.
#
# AND THE ARCHIVE IS THERE, OR IT IS WRITTEN: on 2026-12-10 one runner came with no list of Ubuntu's at all — `apt-get update` was
# green off the one vendor left, «Unable to locate package fonts-unifont» three times, and the nightly suite went one shard short
# (#274). A machine whose lists name no Ubuntu gets the archive's own, by the release it says it is.
#
# Guard: tests/ci/installChromium.spec.ts — no workflow installs a browser by itself. `APT_ROOT`, `SUDO` and `OS_RELEASE` are the
# guard's own hands (a made-up machine); a job sets none of them.
set -u

APT_ROOT="${APT_ROOT:-/etc/apt}"
SUDO="${SUDO-sudo}"
OS_RELEASE="${OS_RELEASE:-/etc/os-release}"
OURS='ubuntu\.com|apt-mirrors'

shopt -s nullglob
for list in "$APT_ROOT"/sources.list.d/*.list "$APT_ROOT"/sources.list.d/*.sources; do
  # (Ubuntu's own list names its host, or the runner's file of mirrors.)
  if ! grep -qE "$OURS" "$list"; then
    echo "apt: $(basename "$list") is set aside — not Ubuntu's archive"
    $SUDO mv "$list" "$list.disabled"
  fi
done

# (A commented line is no source: the list of a fresh image is one comment that points at the directory.)
if ! cat /dev/null "$APT_ROOT"/sources.list "$APT_ROOT"/sources.list.d/*.list "$APT_ROOT"/sources.list.d/*.sources 2>/dev/null | grep -v '^[[:space:]]*#' | grep -qE "$OURS"; then
  codename=$(sed -n 's/^VERSION_CODENAME=//p' "$OS_RELEASE" | tr -d '"')
  echo "::warning::apt: this machine names no archive of Ubuntu — writing it (${codename})"
  printf '%s\n' 'Types: deb' 'URIs: http://archive.ubuntu.com/ubuntu' \
    "Suites: ${codename} ${codename}-updates ${codename}-security" 'Components: main universe' \
    'Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg' | $SUDO tee "$APT_ROOT"/sources.list.d/ubuntu.sources > /dev/null
fi
[ "${1:-}" = --lists-only ] && exit 0

for attempt in 1 2 3; do
  npx playwright install --with-deps chromium && exit 0
  echo "::warning::playwright install failed (attempt $attempt) — retrying in 60 s"
  sleep 60
done
echo "::error::Chromium could not be installed in three attempts"
exit 1
