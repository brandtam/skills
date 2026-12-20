#!/usr/bin/env bash
#
# scan-diff.sh: list shortcut markers this branch adds, and test files it deletes.
#
# Usage: scan-diff.sh [base]     base defaults to origin's default branch
# Exit:  0 clean, 1 hits found, 2 usage or git error
#
set -euo pipefail

base="${1:-}"
if [ -z "$base" ]; then
  base="$(git symbolic-ref -q --short refs/remotes/origin/HEAD 2>/dev/null || echo origin/main)"
fi
if ! git rev-parse -q --verify "$base^{commit}" >/dev/null; then
  echo "scan-diff: unknown base '$base'" >&2
  exit 2
fi

# Suppressions, skipped or focused tests, shortcut notes, bypassed checks, fixed waits.
export SCAN_PATTERN='@ts-(ignore|expect-error|nocheck)|eslint-disable|biome-ignore|oxlint-disable|#[[:space:]]*noqa|#[[:space:]]*type:[[:space:]]*ignore|//[[:space:]]*nolint|#\[allow\(|[[:space:]]as[[:space:]]+any([^A-Za-z0-9_]|$)|:[[:space:]]*any([^A-Za-z0-9_]|$)|<any>|\.(skip|only)\(|(^|[^A-Za-z0-9_.])(xit|xdescribe|xtest|fit|fdescribe)\(|\.todo\(|pytest\.mark\.(skip|xfail)|t\.Skip\(|(^|[^A-Za-z])(TODO|FIXME|HACK|XXX|WORKAROUND)([^A-Za-z]|$)|--no-verify|\|\|[[:space:]]*true|continue-on-error:[[:space:]]*true|waitForTimeout\('

hits="$(git diff --no-color --no-ext-diff -U0 "$base"...HEAD | awk '
  BEGIN { pat = ENVIRON["SCAN_PATTERN"] }
  /^\+\+\+ / { file = ($2 == "/dev/null") ? "" : substr($2, 3); next }
  /^@@ / {
    match($0, /\+[0-9]+/)
    line = substr($0, RSTART + 1, RLENGTH - 1) - 1
    next
  }
  /^\+/ {
    line++
    text = substr($0, 2)
    if (file != "" && text ~ pat) print file ":" line ": " text
  }
')"

deleted="$(git diff --no-color --name-only --diff-filter=D "$base"...HEAD |
  grep -E '(^|/)(tests?|__tests__|spec|e2e)/|[._-](test|spec)\.' || true)"

if [ -z "$hits" ] && [ -z "$deleted" ]; then
  echo "No shortcut markers added since $base."
  exit 0
fi
if [ -n "$hits" ]; then
  echo "Shortcut markers added since $base:"
  echo "$hits" | sed 's/^/  /'
fi
if [ -n "$deleted" ]; then
  echo "Test files deleted since $base:"
  echo "$deleted" | sed 's/^/  /'
fi
exit 1
