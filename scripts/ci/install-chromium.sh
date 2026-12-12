#!/usr/bin/env bash
# THE ONE WAY A JOB GETS ITS CHROMIUM: the browser of this checkout's Playwright and the system libraries it needs.
#
# The libraries come from Ubuntu's own archive. The runner's image also lists other vendors' repositories, and `apt-get
# update` fails WHOLE when any one of them does: on 2026-12-12 packages.microsoft.com answered 403, and three shards of
# two e2e runs fell before a test ran — each after three attempts, the retry asking the same broken list again. So every
# list that is not Ubuntu's is set aside first (the job installs nothing else by apt), and the retry is for the network.
#
# Guard: tests/ci/installChromium.spec.ts — no workflow installs a browser by itself.
set -u

shopt -s nullglob
for list in /etc/apt/sources.list.d/*.list /etc/apt/sources.list.d/*.sources; do
  # (Ubuntu's own list names its host, or the runner's file of mirrors.)
  if ! grep -qE 'ubuntu\.com|apt-mirrors' "$list"; then
    echo "apt: $(basename "$list") is set aside — not Ubuntu's archive"
    sudo mv "$list" "$list.disabled"
  fi
done

for attempt in 1 2 3; do
  npx playwright install --with-deps chromium && exit 0
  echo "::warning::playwright install failed (attempt $attempt) — retrying in 60 s"
  sleep 60
done
echo "::error::Chromium could not be installed in three attempts"
exit 1
