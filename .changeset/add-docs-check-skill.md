---
type: minor
area: branches
---

- Added the docs-check skill, which reads a branch's changes against the default branch and keeps the docs in step, including:
  - Each change sorted by who can see it: end users, developers or nobody
  - Existing doc pages the change makes stale, and new pages proposed in the repo's own docs conventions
  - An explicit "no docs needed", with the reason, instead of silence or invented pages
