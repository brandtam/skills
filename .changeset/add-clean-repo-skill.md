---
type: minor
area: branches
---

- Added the clean-repo skill, which clears out leftover worktrees, branches and Neon branch databases after proving each one merged, including:
  - Squash-merged work counts as merged, and a reused branch name does not
  - Long-lived, protected, stashed, dirty and mid-rebase work stays, and commits found on no other ref are listed
  - Worktrees and local branches, then remote branches, then Neon branches, each end in one numbered choice before anything is deleted
  - Leftover plan, note and changed env files are copied out of a worktree, and checked, before it is removed
  - Repos with no base branch, remote, GitHub or Neon work too
