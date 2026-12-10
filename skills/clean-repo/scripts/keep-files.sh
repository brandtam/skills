#!/usr/bin/env bash
set -euo pipefail

[ $# -ge 3 ] || { echo "usage: keep-files.sh <worktree> <main folder> <path>..." >&2; exit 2; }
worktree=${1%/} main=${2%/}
shift 2
label=$(basename "$worktree")
failed=0

same() {
	if [ -L "$1" ] || [ -L "$2" ]; then [ -L "$1" ] && [ -L "$2" ] && [ "$(readlink "$1")" = "$(readlink "$2")" ]
	else [ -f "$2" ] && cmp -s "$1" "$2"
	fi
}

for path in "$@"; do
	[ -e "$worktree/${path%/}" ] || [ -L "$worktree/${path%/}" ] || { echo "FAILED: $path is not in $worktree" >&2; failed=1; }
done

while IFS= read -r -d '' src; do
	rel=${src#"$worktree"/}
	if [ ! -f "$src" ] && [ ! -L "$src" ]; then echo "FAILED: $rel is not a file or symlink" >&2; failed=1; continue; fi
	dest=$main/$rel n=1
	while { [ -e "$dest" ] || [ -L "$dest" ]; } && ! same "$src" "$dest"; do
		dest=$main/$rel.from-$label; [ $n -gt 1 ] && dest=$dest-$n
		n=$((n + 1))
	done
	if [ -e "$dest" ] || [ -L "$dest" ]; then echo "already there: $rel -> ${dest#"$main"/}"; continue; fi
	mkdir -p "$(dirname "$dest")"
	cp -pRP "$src" "$dest"
	if same "$src" "$dest"; then echo "copied: $rel -> ${dest#"$main"/}"; else echo "FAILED: $rel" >&2; failed=1; fi
done < <(for path in "$@"; do [ -e "$worktree/${path%/}" ] || [ -L "$worktree/${path%/}" ] && find "$worktree/${path%/}" ! -type d -print0; done)

exit $failed
