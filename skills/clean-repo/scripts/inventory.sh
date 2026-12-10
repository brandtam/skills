#!/usr/bin/env bash
set -euo pipefail

worktrees=$(git worktree list --porcelain)
root=$(sed -n '1s/^worktree //p' <<<"$worktrees")
bare=no
[ "$(sed -n 2p <<<"$worktrees")" = bare ] && bare=yes
cd "$root"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
prs=$tmp/prs protected=$tmp/protected
: >"$prs"; : >"$protected"
long_lived_names='master|main|trunk|develop|development|dev|staging|stage|production|prod|qa|uat|preview|gh-pages'
excluded=(':!*.md' ':!.claude/' ':!.agents/' ':!.codex/' ':!**/clean-repo/**' ':!pnpm-lock.yaml' ':!package-lock.json' ':!yarn.lock' ':!bun.lock*')
grep_rev=; [ "$bare" = yes ] && grep_rev=HEAD

env_value() {
	[ -n "${!1:-}" ] && { echo "${!1}"; return; }
	for f in .env.local .env .dev.vars; do
		[ -f "$f" ] && sed -nE "s/^(export[[:space:]]+)?$1[[:space:]]*=[[:space:]]*[\"']?([^\"'#[:space:]]*)[\"']?[[:space:]]*(#.*)?$/\2/p" "$f" | tr -d '\r' | head -1 | grep . && return
	done
	true
}

remote=none github=no fetch=ok default= base= protected_list=unavailable
load_remote() {
	if git remote get-url origin >/dev/null 2>&1; then
		remote=origin
		git fetch --prune origin -q 2>/dev/null || fetch=failed
		local d slug
		d=$(git symbolic-ref --short -q refs/remotes/origin/HEAD | sed 's|^origin/||' || true)
		[ -n "$d" ] && git rev-parse -q --verify "refs/remotes/origin/$d" >/dev/null && default=$d
		[ -n "$default" ] || default=$(git ls-remote --symref origin HEAD 2>/dev/null | awk '$1 == "ref:" && $3 == "HEAD" {sub("^refs/heads/", "", $2); print $2}' || true)
		slug=$(git remote get-url origin | sed -E 's#^[a-z+]+://##; s#^[^@/]*@##; s#:([0-9]+/)?#/#; s#\.git$##; s#/$##')
		[[ $slug =~ ^[^/]+/[^/]+/[^/]+$ ]] && export GH_REPO=$slug
		if gh pr list --state all --limit 5000 --json headRefName,state,number,headRefOid,baseRefName,isCrossRepository \
			--jq '.[] | "\(.headRefName)\t\(.state)\t\(.number)\t\(.headRefOid)\t\(.baseRefName)\t\(.isCrossRepository)"' >"$prs" 2>/dev/null; then
			github=yes
			gh api 'repos/{owner}/{repo}/branches?protected=true' --paginate --jq '.[].name' >"$protected" 2>/dev/null && protected_list=ok
		else
			: >"$prs"
		fi
	fi
	if [ -n "${CLEAN_REPO_BASE:-}" ]; then
		local b=${CLEAN_REPO_BASE#origin/}
		git rev-parse -q --verify "refs/heads/$b" >/dev/null || git rev-parse -q --verify "refs/remotes/origin/$b" >/dev/null ||
			{ echo "CLEAN_REPO_BASE=$CLEAN_REPO_BASE is not a local or origin branch" >&2; exit 2; }
		default=$b
	fi
	if [ -n "$default" ]; then
		base=$default
		git rev-parse -q --verify "refs/remotes/origin/$default" >/dev/null && base=origin/$default
		git rev-parse -q --verify "$base^{commit}" >/dev/null || base=
	fi
	[ -n "$base" ] || default=
}

newest_pr() { awk -F'\t' -v b="$1" '$1==b && $6=="false" {print $2" #"$3; exit}' "$prs"; }
is_long_lived() {
	grep -qxF -- "$1" "$protected" && { echo protected; return; }
	awk -F'\t' -v b="$1" '$5==b {f=1} END {exit !f}' "$prs" && { echo base-of-prs; return; }
	awk -F'\t' -v b="$1" '$1==b && $6=="false" {n++} END {exit n < 2}' "$prs" && { echo head-of-several-prs; return; }
	grep -qxE "$long_lived_names" <<<"$1" && echo name
	true
}
has_commit() { git cat-file -e "$1^{commit}" 2>/dev/null; }

carried_by() {
	local name=$1 tip=$2 state n oid prbase result=no
	[ -n "$default" ] || { echo unknown; return; }
	while IFS=$'\t' read -r _ state n oid prbase _; do
		[ "$state" = MERGED ] && [ "$prbase" = "$default" ] || continue
		[ "$oid" = "$tip" ] && { echo "#$n"; return; }
		has_commit "$oid" || git fetch -q origin "refs/pull/$n/head" 2>/dev/null || { result=cannot-check; continue; }
		git merge-base --is-ancestor "$tip" "$oid" 2>/dev/null && { echo "#$n"; return; }
	done < <(awk -F'\t' -v b="$name" '$1==b && $6=="false"' "$prs")
	echo "$result"
}

adds_nothing() {
	local tip=$1 tree
	[ -n "$base" ] || { echo unknown; return; }
	tree=$(git merge-tree --write-tree "$base" "$tip" 2>/dev/null | head -1) || { echo no; return; }
	[ "$tree" = "$(git rev-parse "$base^{tree}")" ] && echo yes || echo no
}

describe() {
	local ref=$1 name=$2 tip in_base carried adds on_remote verdict
	tip=$(git rev-parse "$ref^{commit}")
	in_base=unknown; [ -n "$base" ] && { git merge-base --is-ancestor "$tip" "$base" && in_base=yes || in_base=no; }
	carried=$(carried_by "$name" "$tip")
	adds=n/a; [ "$in_base" = yes ] || adds=$(adds_nothing "$tip")
	on_remote=$(git for-each-ref --contains "$tip" --format='%(refname)' refs/remotes/origin | grep -vx 'refs/remotes/origin/HEAD' |
		awk -v same="refs/remotes/origin/$name" -v base="refs/remotes/$base" '$0 == same {s = $0} $0 == base {b = $0} NR == 1 {f = $0} END {print (s ? s : b ? b : f)}' | grep . | sed 's|^refs/remotes/||' || true)
	if [ -z "$base" ]; then verdict=unknown
	elif [ "$in_base" = yes ] || [ "$adds" = yes ] || [ "${carried#\#}" != "$carried" ]; then verdict=merged
	elif [ -n "$on_remote" ]; then verdict=pushed-unmerged
	else verdict=unmerged
	fi
	echo "pr=$(newest_pr "$name" | grep . || echo none) | tip-in-base=$in_base | carried-by-merged-pr=$carried | adds-nothing-to-base=$adds | tip-on-remote=${on_remote:-no} | verdict=$verdict"
}

unique_commits() {
	local count
	count=$(git rev-list --count "$1" --not "${@:2}" 2>/dev/null || echo 0)
	[ "$count" -gt 0 ] || return 0
	echo "    on-no-remote-or-base: $count commit(s)"
	git log --format='      %h %s' -10 "$1" --not "${@:2}"
}

dirty_count() {
	local out
	out=$(git -C "$1" status --porcelain 2>/dev/null) || { echo unknown; return; }
	grep -c . <<<"$out" || true
}

in_progress() {
	local g found=none
	for g in rebase-merge rebase-apply MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD BISECT_LOG; do
		[ -e "$(git -C "$1" rev-parse --path-format=absolute --git-path "$g")" ] && found=$g
	done
	echo "$found"
}

detached_report() {
	echo "    detached: $(describe "$(git -C "$1" rev-parse HEAD)" '')"
	unique_commits "$(git -C "$1" rev-parse HEAD)" --branches --remotes
}

kept_files() {
	local w=$1 entry path
	git -C "$w" status --ignored --porcelain -z 2>/dev/null | while IFS= read -r -d '' entry; do
		[ "${entry:0:3}" = '!! ' ] || continue
		path=${entry:3}
		grep -qE '(^|/)(node_modules|\.svelte-kit|\.next|\.nuxt|\.turbo|\.wrangler|dist|build|out|coverage|test-results|playwright-report|target|\.venv|venv|__pycache__|\.pytest_cache|\.mypy_cache|vendor|\.gradle|\.terraform|\.cache|\.parcel-cache)(/|$)|(^|/)\.husky/_/|(^|/)\.DS_Store$' <<<"$path" && continue
		[ -f "$w/$path" ] && [ ! -L "$w/$path" ] && cmp -s "$w/$path" "$root/$path" && continue
		echo "    keep-file $path"
	done
}

stash_subjects() { git rev-parse -q --verify refs/stash >/dev/null && git log -g --format='%gd: %gs' refs/stash || true; }
stash_count() { stash_subjects | awk -v a="WIP on $1:" -v b="On $1:" '{sub(/^[^ ]+ /, "")} index($0, a) == 1 || index($0, b) == 1 {n++} END {print n + 0}'; }
checked_out_in() { awk -v b="branch refs/heads/$1" '/^worktree / {w = substr($0, 10)} $0 == b {print w; exit}' <<<"$worktrees"; }

git_sections() {
	load_remote
	echo "default=${default:-unknown} base=${base:-none} remote=$remote fetch=$fetch github=$github protected-list=$protected_list"
	[ -n "$default" ] || echo "candidates=$(git for-each-ref --format='%(refname)' refs/heads refs/remotes/origin | sed -E 's#^refs/(heads|remotes/origin)/##' | grep -vx HEAD | sort -u | paste -sd' ' - || true)"

	echo
	echo "## Main folder"
	if [ "$bare" = yes ]; then
		echo "$root | bare clone: no main folder"
	else
		local ahead= mb
		mb=$(git symbolic-ref --short -q HEAD || echo '(detached)')
		[ -n "$default" ] && [ "$base" = "origin/$default" ] && git rev-parse -q --verify "refs/heads/$default" >/dev/null &&
			ahead=" | local-$default-ahead-of-origin=$(git rev-list --count "origin/$default..refs/heads/$default")"
		echo "$root | branch=$mb | dirty=$(dirty_count .) | in-progress=$(in_progress .)$ahead"
		[ "$mb" = '(detached)' ] && detached_report .
	fi

	echo
	echo "## Worktrees"
	awk -v root="$root" '
		function emit() { if (w != "" && w != root) print w "\t" (b == "" ? (d ? "(detached)" : "(bare)") : b) "\t" p "\t" l; w = ""; b = ""; d = 0; p = 0; l = 0 }
		/^worktree / { emit(); w = substr($0, 10) }
		/^branch / { b = substr($0, 8); sub("^refs/heads/", "", b) }
		/^detached/ { d = 1 }
		/^prunable/ { p = 1 }
		/^locked/ { l = 1 }
		END { emit() }' <<<"$worktrees" |
		while IFS=$'\t' read -r w b prunable locked; do
			if [ "$locked" = 1 ]; then echo "$w | $b | state=locked (keep)"; continue; fi
			if [ "$prunable" = 1 ] || [ ! -d "$w" ]; then echo "$w | $b | state=missing (git worktree prune clears it)"; continue; fi
			echo "$w | $b | dirty=$(dirty_count "$w") | in-progress=$(in_progress "$w")"
			[ "$b" = "(detached)" ] && detached_report "$w"
			kept_files "$w"
		done

	echo
	echo "## Local branches"
	git for-each-ref --format='%(refname:lstrip=2)' refs/heads | while read -r b; do
		[ "$b" = "$default" ] && continue
		echo "$b | $(describe "refs/heads/$b" "$b") | long-lived=$(is_long_lived "$b" | grep . || echo no) | stashes=$(stash_count "$b") | worktree=$(checked_out_in "$b" | grep . || echo none)"
		unique_commits "refs/heads/$b" --remotes ${base:+"$base"}
	done

	echo
	echo "## Remote branches"
	if [ "$remote" = origin ]; then
		git for-each-ref --format='%(refname)' refs/remotes/origin | sed 's|^refs/remotes/origin/||' | while read -r b; do
			[ "$b" = HEAD ] || [ "$b" = "$default" ] && continue
			echo "$b | $(describe "refs/remotes/origin/$b" "$b") | long-lived=$(is_long_lived "$b" | grep . || echo no)"
		done
	fi

	echo
	echo "## Stashes"
	stash_subjects
	[ -n "$default" ] || { echo; echo "Rerun with CLEAN_REPO_BASE=<branch> once the base branch is chosen."; exit 3; }
}

neon_setup() {
	local signs
	signs=$(git grep -lIi -e neonctl -e '@neondatabase' -e 'NEON_API_KEY' -e 'NEON_PROJECT_ID' $grep_rev -- "${excluded[@]}" 2>/dev/null | head -3 | paste -sd' ' - || true)
	[ -n "$signs" ] || { echo "status=not-used"; return 1; }
	neonctl=$( [ -x node_modules/.bin/neonctl ] && echo node_modules/.bin/neonctl || command -v neonctl || true)
	[ -n "$neonctl" ] || { echo "status=cannot-check reason=neonctl not installed signs=$signs"; return 1; }
	command -v jq >/dev/null || { echo "status=cannot-check reason=jq not installed signs=$signs"; return 1; }
	NEON_API_KEY=$(env_value NEON_API_KEY)
	[ -n "$NEON_API_KEY" ] || { echo "status=cannot-check reason=NEON_API_KEY not in the environment, .env.local, .env or .dev.vars signs=$signs"; return 1; }
	export NEON_API_KEY
	project=$(env_value NEON_PROJECT_ID)
	if [ -z "$project" ]; then
		local ids count
		ids=$(git grep -hIi neon $grep_rev -- "${excluded[@]}" 2>/dev/null | grep -oE "(^|[^a-z-])[a-z]+-[a-z]+-[0-9]{8}([^0-9]|$)" | grep -oE '[a-z]+-[a-z]+-[0-9]{8}' | sort -u || true)
		count=$(grep -c . <<<"$ids" || true)
		if [ "$count" = 1 ]; then project=$ids
		elif [ "$count" = 0 ]; then echo "status=cannot-check reason=NEON_PROJECT_ID unset and the repo names no project"; return 1
		else echo "status=cannot-check reason=NEON_PROJECT_ID unset and the repo names several projects: $(paste -sd' ' - <<<"$ids")"; return 1
		fi
	fi
}

env_files() {
	{ [ "$bare" = yes ] || echo "$root"; awk '/^worktree / {print substr($0, 10)}' <<<"$worktrees"; } | sort -u | while IFS= read -r dir; do
		for f in .env .env.local .env.development .env.development.local .dev.vars; do [ ! -f "$dir/$f" ] || echo "$dir/$f"; done
	done
}

neon_section() {
	echo "## Neon branches"
	load_remote
	[ "$fetch" = ok ] || { echo "status=cannot-check reason=git fetch failed, so branch data is stale"; return 0; }
	neon_setup || return 0
	local branches endpoints candidates=$tmp/candidates envs=$tmp/envs
	branches=$("$neonctl" branches list --project-id "$project" --no-analytics --output json 2>/dev/null) ||
		{ echo "status=cannot-check reason=neonctl branches list failed for project $project"; return 0; }
	endpoints=$("$neonctl" api "/projects/$project/endpoints" --no-analytics 2>/dev/null | jq -ce .endpoints 2>/dev/null || echo unavailable)
	env_files >"$envs"
	echo "status=checked project=$project github=$github"
	{
		git for-each-ref --format='%(refname)' refs/heads refs/remotes/origin | sed -E 's#^refs/(heads|remotes/origin)/##' | grep -vx HEAD | awk '{print $0 "\t1"}'
		awk -F'\t' '$6=="false" {print $1 "\t0"}' "$prs"
	} | sort -u >"$candidates"
	jq -r '(if type == "array" then . else .branches end) as $b | [$b[].parent_id] as $parents | $b[] |
		[.id, .name, (.default // .primary // false), (.protected // false), (.id as $id | $parents | index($id) != null), (.created_at // "")] | @tsv' <<<"$branches" |
		while IFS=$'\t' read -r id name is_default is_protected is_parent created; do
			match=$(awk -F'\t' -v n="$name" '
				n == $1 || substr(n, length(n) - length($1)) == "/" $1 {
					if ($2 > bestlive || ($2 == bestlive && length($1) > length(best))) { best = $1; bestlive = $2 }
				}
				END { print best }' bestlive=-1 "$candidates")
			matched_by=none pr=
			if [ -n "$match" ]; then
				matched_by=name pr=$(newest_pr "$match")
			else
				number=$(grep -oE '(^|[/_-])pr-?[0-9]+$' <<<"$name" | grep -oE '[0-9]+' || true)
				if [ -n "$number" ] && row=$(awk -F'\t' -v n="$number" '$3==n {print; exit}' "$prs") && [ -n "$row" ]; then
					matched_by=pr-number
					IFS=$'\t' read -r head state _ _ _ cross <<<"$row"
					pr="$state #$number"
					if [ "$cross" = true ]; then pr="$pr(fork)"; else match=$head; fi
				fi
			fi
			alive=no
			[ -n "$match" ] && awk -F'\t' -v m="$match" '$1==m && $2==1 {f=1} END {exit !f}' "$candidates" && alive=yes
			long=no
			{ grep -qxE "$long_lived_names" <<<"${name##*/}" || [ "$name" = "$default" ]; } && long=name
			local_env=unknown
			if [ "$endpoints" != unavailable ]; then
				local_env=no
				for host in $(jq -r --arg b "$id" '.[] | select(.branch_id == $b and (.host // "") != "") | .host' <<<"$endpoints"); do
					while IFS= read -r f; do grep -qF -- "${host%%.*}" "$f" && local_env=$f; done <"$envs"
				done
			fi
			echo "$name | id=$id | default=$is_default protected=$is_protected parent-of-others=$is_parent long-lived=$long | git-branch=${match:-none} git-branch-exists=$alive matched-by=$matched_by pr=${pr:-none} | used-by-local-env=$local_env | created=$created"
		done
}

neon_delete() {
	neon_setup >/dev/null || { echo "Neon is not available here: run inventory.sh neon for the reason" >&2; exit 1; }
	[ "$1" = "$project" ] || { echo "project $1 is not this repo's project ($project)" >&2; exit 1; }
	shift
	local failed=0
	for id in "$@"; do
		if "$neonctl" branches delete "$id" --project-id "$project" --no-analytics >/dev/null; then echo "deleted $id"; else echo "FAILED: $id" >&2; failed=1; fi
	done
	return $failed
}

case "${1:-git}" in
	git) git_sections ;;
	neon) neon_section ;;
	neon-delete) shift; [ $# -ge 2 ] || { echo "usage: inventory.sh neon-delete <project> <branch id>..." >&2; exit 2; }; neon_delete "$@" ;;
	*) echo "usage: inventory.sh [git|neon|neon-delete <project> <branch id>...]" >&2; exit 2 ;;
esac
