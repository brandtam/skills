---
type: minor
category: Added
---

Add the clean-repo skill for clearing out leftover worktrees, branches and Neon branch databases

- Proves each branch merged from its commits: in the base, carried by a merged PR's head commit, or adding nothing to the base, so squash-merged work is recognised and a reused branch name is not
- Keeps long-lived, protected, stashed, dirty and mid-rebase work, and lists commits found on no other ref
- Reviews local worktrees and branches, then remote branches, then Neon branches, each ending in one numbered choice before anything is deleted
- Copies leftover plan, note and changed env files out of a worktree, checking each copy, before removing it
- Asks for the base branch when the repo has none, works without a remote or GitHub, and skips Neon in repos whose code doesn't use it
