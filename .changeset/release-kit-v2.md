---
type: minor
category: Changed
---

Upgrade setup-release-kit to release-kit v2, the release flow every personal repo now shares

- Changesets are patch notes: each line starts with Added, Fixed, Improved, Changed or Removed and is grouped under the product's own areas, with Headline Changes first
- Repo settings live in one release.config.ts; the zero-dependency TypeScript scripts are copied verbatim
- release:tag tags the release merge, and CI checks that the notes match the released changesets word for word
- Optional staged deploys with the cf CLI: main deploys staging, a vX.Y.Z tag deploys production, then the GitHub Release is published
- write-changeset and prepare-release follow the v2 format and flow, and setup-release-kit migrates v1 and per-repo forks
- One-time setup lives in SETUP.md: exact Cloudflare dashboard steps for the API token, then the agent configures the GitHub environments, variable, secret, label and required checks
