---
name: clean-repo
description: Review leftover worktrees and local branches, then remote branches, then Neon branch databases when the repo uses them; prove each one merged and safe or say why not, and remove only what the user picks, ending on an up-to-date default branch. Use when the user says "clean up the repo", "clean up the remnants", "get back to main", "prune worktrees/branches", or invokes /clean-repo.
license: MIT
compatibility: Needs git 2.38+, bash, awk and sed. Remote phases use a remote named origin; PR data needs an authenticated gh; the Neon phase needs neonctl and jq.
metadata:
  version: "0.1.0"
---

# Clean Repo

Squash and rebase merges leave no trace in history, so `git branch --merged` can't be trusted,
and a branch name proves nothing. The script gives each branch a `verdict` from commit-level
evidence. Every deletion waits for a numbered choice.

## Inventory

From anywhere inside the repo:

```sh
bash <skill folder>/scripts/inventory.sh
```

It fetches with prune, then prints a header, the main folder, every worktree, every local
branch, every remote branch on origin, and the stashes. Each branch line carries:

- `pr`: the newest same-repo PR with that head name (fork PRs are ignored).
- `tip-in-base`: the tip is an ancestor of the base.
- `carried-by-merged-pr`: a PR merged into the default branch whose head commit is the tip or
  contains it; `cannot-check` when that commit couldn't be fetched.
- `adds-nothing-to-base`: merging the tip into the base changes nothing, so its content is
  already there (squash merges, amended copies of PR commits).
- `tip-on-remote`: an origin branch containing the tip, the same-named one first.
- `verdict`: `merged` when any of the three proofs holds; `pushed-unmerged` when the tip is
  only on a remote branch; `unmerged` otherwise; `unknown` with no base.
- `long-lived`: `protected` on GitHub, `base-of-prs` (some PR targeted it), `head-of-several-prs`,
  or `name` (such as `develop`, `staging` or `production`). A long-lived branch is always kept.
- Local branches also show `stashes`, the `worktree` that has them checked out, and up to ten
  commits that are on no remote and not in the base.

Worktree lines show `dirty` (`unknown` when git couldn't read it), `in-progress` (a rebase,
merge, cherry-pick, revert or bisect), `state=missing` when the folder is gone,
`state=locked`, and one `keep-file` line per ignored file or symlink that isn't build output or
a copy of the main folder's file (plans, notes, an `.env` that differs). A detached worktree,
or a detached main folder, gets its own verdict and lists its commits that are on no branch.

## Header checks

- `fetch=failed`: remote data is stale. Report it and stop before any deletion.
- `default=unknown` (no remote, or a remote without a HEAD; exit 3): every verdict is
  `unknown`. Ask once, offering each `candidates` branch and "none, keep every branch", then
  rerun with `CLEAN_REPO_BASE=<branch>`. With no base, offer only removing worktrees that are
  clean, with no `keep-file`, no `in-progress`, and a branch with `tip-on-remote`; delete no
  branch.
- `remote=none`: skip phase 2, and use `<base>` wherever a command says `origin/<base>`.
- `github=no`: no PR data, so `carried-by-merged-pr` is always `no` and only the other two
  proofs count. In phase 2, list remote branches without deleting any.
- `protected-list=unavailable`: GitHub branch protection is unknown. Say so in phase 2.
- Main folder: leave it where it is and report why if `dirty` isn't 0, `in-progress` isn't
  `none`, `local-<base>-ahead-of-origin` isn't 0, or it is detached without `verdict=merged`.
  Otherwise phase 1 ends with it on the base. `bare clone` means there is no main folder.

## Phase 1: local worktrees and branches

Group every worktree and local branch:

- **Clean and merged.** Branch: `verdict=merged`, no open PR, `long-lived=no`, `stashes=0`,
  and not checked out in a worktree that is kept or in a main folder that stays put. Worktree:
  `dirty=0`, `in-progress=none`, and its branch (or its detached verdict) qualifies; its
  `keep-file` paths get copied out first. A clean worktree on the base branch qualifies too, but
  only the worktree goes: never delete the base branch. `state=missing` worktrees belong here
  and are cleared by `git worktree prune`; `state=locked` ones are kept.
- **Pushed, not merged.** `verdict=pushed-unmerged` with no open PR: the local copy can go and
  the remote still has every commit. Name the remote branch.
- **Keep.** An open PR, `long-lived`, a stash, `dirty` other than 0, an operation in progress,
  `verdict=unmerged`, `carried-by-merged-pr=cannot-check` with no other proof, a branch held by
  a kept worktree. Give the reason
  for each, and for `unmerged` name its commits.

Show the counts, name every item outside the first group with its reason, and name every file
that would be copied. Ask once, numbered, recommendation first, a pro and con each. Typically:
1. remove the clean and merged items (recommended); 2. also remove the pushed, not merged
copies; 3. remove nothing. Removing a keep item takes the user naming it, and you say what is
lost. On a removal choice, for each worktree:

```sh
bash <skill folder>/scripts/keep-files.sh <worktree> <main folder> <keep-file paths...>
git worktree remove <worktree>        # never --force
```

`keep-files.sh` copies every file under the paths without overwriting, saves a clash as
`<path>.from-<worktree name>`, checks each copy, and exits non-zero if any failed: then stop
and don't remove that worktree. After the worktrees:

```sh
git worktree prune
git switch <base> && git merge --ff-only origin/<base>   # only when the main folder may move
git branch -D <branch>...
```

Remove a worktree holding the base branch first. Then check that `git worktree list` shows only
what was kept and `git status -sb` shows the main folder clean and level with origin. If the
repo needs dependencies installed after a branch switch (a lockfile changed), run its install
command.

## Phase 2: remote branches

Deleting here changes a shared repo. Group them the same way: **merged** (`verdict=merged`,
`long-lived=no`, no open PR: restorable from its PR or the base); **keep** (open PR,
`long-lived`); **unclear** (`pushed-unmerged`: it holds commits found nowhere else, so give its
PR state and `git log --oneline origin/<base>..origin/<branch>`). Show the counts, name the
unclear ones, and ask once, numbered: 1. delete the merged branches (recommended); 2. delete
nothing. An unclear branch is deleted only when the user names it. Then:

```sh
git push origin --delete <branch> <branch>...   # skip when the choice is empty
git fetch --prune origin
```

## Phase 3: Neon databases, only if the repo uses them

After phase 2, run `bash <skill folder>/scripts/inventory.sh neon`. Its first lines decide:

- `status=not-used`: no Neon signs in the repo's code or config. Skip and don't mention Neon.
- `status=cannot-check`: report the reason (a failed fetch, no `neonctl` or `jq`, no
  `NEON_API_KEY`, no single project id; setting `NEON_PROJECT_ID` chooses one) and skip.
- `status=checked`: each row names a Neon branch with its `id`. Names follow the repo's own
  convention, such as `dev/<git branch>` or `preview/pr-<n>`. Group them: **keep** (`default`,
  `protected`, `parent-of-others` or `long-lived=name`, `git-branch-exists=yes`, an open PR
  including a fork's, `used-by-local-env` naming a file); **leftover**
  (`git-branch-exists=no`, the PR merged or closed, `used-by-local-env=no`); **unclear**
  (everything else, including `matched-by=none`; give each one's age).
  `github=no` means no PR data, so nothing is a leftover.

`matched-by=pr-number` assumes the Neon project serves only this repo: say so in the cons. Ask
once, numbered: 1. delete the leftovers (recommended); 2. also the unclear ones older than a
week, named one by one; 3. delete nothing. A deleted Neon branch can't be restored: say so
too. Delete by id; the command exits non-zero naming any that failed:

```sh
bash <skill folder>/scripts/inventory.sh neon-delete <project> <id>...
```

## Report

The numbers removed per kind, where each copied file went, every item left with its reason, and
anything the remote printed that needs attention, such as security alert counts.

Limits: a repo kept as a bare clone plus worktrees has no main folder, so phase 1 can only
remove worktrees; past 5,000 PRs, older branches have no PR evidence and fall back to the other
two proofs; branch rules set by GitHub rulesets rather than branch protection don't show as
`protected`.
