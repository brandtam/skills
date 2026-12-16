---
name: write-changeset
description: Write or update the one changeset a PR carries, as patch notes describing what people will see, and validate it. Use when the user asks to write, add, update, check or run the changeset (change set) for a PR or branch, or before opening a PR that changes what people see. If the repo has no changeset workflow, install it with setup-release-kit first.
license: MIT
metadata:
  version: "2.0.0"
---

# Write Changeset

Every PR that changes what people see or do carries **one** `.changeset/<slug>.md`. It becomes the
`CHANGELOG.md` entry and the GitHub Release text **word for word**, so write it as published copy.
This is the release-kit v2 format, installed by `setup-release-kit`. The repo's own rules are in
`.changeset/README.md` and `docs/changesets.md`, and its areas in `release.config.ts`.

## First checks

1. Read `AGENTS.md` or `CLAUDE.md`, `.changeset/README.md` and `docs/changesets.md`.
2. No `.changeset/` workflow → stop and suggest `setup-release-kit`. Don't scaffold from here.
3. A repo still on release-kit v1 (`category:` frontmatter) or its own fork → follow that repo's
   format and command, and mention that `setup-release-kit` can migrate it to v2.

## Steps

1. Read the branch's change: `git diff origin/main...HEAD`, and the PR description if there is one.
2. Decide whether it needs one. Tests only, refactors with no visible change, docs, CI and tooling
   don't. Then say so and suggest the `skip-changeset` label (`gh pr edit --add-label
   skip-changeset`) instead of writing a note.
3. Look for this branch's own changeset: `npm run changeset:status -- --branch-only`. Update it if
   there is one. Otherwise create `.changeset/<kebab-case-result>.md`, one per area if the PR
   visibly changes two. Format: `references/changeset-format.md`, template:
   `assets/changeset-template.md`.
   - **type:** `major` removes or breaks something people rely on, `minor` adds a capability,
     `patch` fixes something (copy and visual fixes too). Pick the smallest that's true.
   - **area:** one of the areas in `release.config.ts`, for the part of the product people see the
     change in. `general` only for what fits nowhere else. If the change belongs to a part the
     list lacks, ask the user before adding an area.
   - **lines:** patch notes, one per visible change, each starting with Added, Fixed, Improved,
     Changed or Removed: "Fixed an issue that resulted in …", "Fixed multiple issues with …,
     including:" with `  - ` sub-points, "Added …". One sentence, no full stop, 200 characters at
     most, in the product's own words, about what people see, never the implementation.
   - **headline:** add `headline: true` only when the user says it's a headline change, or it's
     clearly the release's main news. Ask if unsure.
4. `npm run changeset:check-pr` must pass. It's the PR's Changeset check.
5. Commit the changeset with the change it describes.

## Boundaries

- Never edit `CHANGELOG.md`, bump a version, or touch `.changeset/released/`. Releases do that
  (the `prepare-release` skill).
- One changeset per PR, with a line per visible change. A PR that visibly changes two areas gets
  one changeset per area instead, since each file has one `area`.
- Don't create tags, pushes or GitHub Releases.

## References

- `references/changeset-format.md`: the format and what the check enforces.
- `references/examples.md`: good and bad notes.
