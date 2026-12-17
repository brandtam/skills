---
type: minor
area: releases
headline: true
---

- Changed setup-release-kit to install release-kit v2, the one release flow every personal repo now shares, including:
  - Changesets written as patch notes, each line starting with Added, Fixed, Improved, Changed or Removed, under the product's own areas with Headline Changes first
  - One release.config.ts for each repo's settings, with zero-dependency TypeScript scripts copied verbatim
  - A release:tag that tags the release merge, and a CI check that the notes match the released changesets word for word
  - Optional staged deploys with the cf CLI: main deploys staging, a vX.Y.Z tag deploys production, then the GitHub Release is published
- Added migration from release-kit v1 and per-repo forks to setup-release-kit
- Changed write-changeset and prepare-release to follow the v2 format and release flow
- Added SETUP.md, with exact Cloudflare dashboard steps for the API token, after which the agent sets up the GitHub environments, variable, secret, label and required checks
