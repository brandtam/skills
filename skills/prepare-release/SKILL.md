---
name: prepare-release
description: Cut a release from the pending changesets in a release-kit v2 repo. Preview the version and changelog, open the release PR, then after it merges push the vX.Y.Z tag that ships it (deploying production and publishing the GitHub Release when the repo has the kit's CI). Use when the user asks to prepare, cut, ship, tag or publish a release, or to turn pending changesets into the changelog.
license: MIT
metadata:
  version: "2.0.0"
---

# Prepare Release

A release-kit v2 repo releases in two steps, each a script that is a **dry run unless given
`--yes`**: `npm run release` (`scripts/release.ts`) and `npm run release:tag`
(`scripts/release-tag.ts`). The scripts do the work and guard the preconditions. This skill runs
them in order, shows the user what each will do, and gets a yes before every `--yes`. The repo's
own flow is in `docs/changesets.md`. The deploy targets are in `release.config.ts`.

Never edit `CHANGELOG.md`, the version or `.changeset/released/` by hand, and never run the
underlying git steps yourself: the scripts are the release.

## Which step

A release PR that has merged but isn't tagged yet means Step 2: when the user asks to tag, ship or
publish it, or `npm run release:tag` finds an untagged release, run the first checks and go
straight to Step 2. Otherwise start at Step 1.

## First checks

1. No release tooling → stop: say the repo has no changeset release tooling and suggest
   `setup-release-kit`. A repo on release-kit v1 or its own fork → follow that repo's documented
   commands, and mention `setup-release-kit` can migrate it.
2. `git switch main && git pull --ff-only`, and check the tree is clean. The scripts refuse any
   other branch, a dirty tree, or a main out of step with origin.
3. CI on main is green: `gh run list --branch main --limit 5`. If the latest run failed, say so and
   stop until it's fixed.
4. With deploys, every merge to main already updated staging. Suggest the user checks it there
   first. Their call.

## Step 1: the release PR

1. `ls .changeset/*.md` (README.md doesn't count). None pending → stop: "There are no pending
   changesets, so there is nothing to release." Step 2 doesn't need pending notes.
2. `npm run release` (dry run). Show the user the pending changesets, the version change
   (`0.4.2 → 0.5.0 (minor)`, highest type wins) and the changelog preview **word for word**, since
   that is exactly what will publish.
3. If a note reads badly, fix it in its `.changeset/*.md` through a normal PR first. Don't edit the
   generated changelog.
4. Ask: "Open the vX.Y.Z release PR?" Only on a yes: `npm run release -- --yes`. It makes
   `release/vX.Y.Z`, uses up the changesets, commits `chore(release): vX.Y.Z`, pushes and opens a
   PR labelled `skip-changeset`.
5. Check that PR's diff holds only `package.json`, the lockfile, any `versionFiles`,
   `CHANGELOG.md` and `.changeset/`. Give the user its link. They merge it once CI is green. Don't
   merge it yourself unless they ask.

## Step 2: the tag

After the release PR has merged:

1. `git switch main && git pull --ff-only`.
2. `npm run release:tag` (dry run). It shows the tag, the release commit it goes on and the notes.
   It refuses when there is no untagged release or the tag exists (tags never move). Merges after
   the release are left for the next one, and the dry run says so.
3. Tell the user plainly what pushing the tag does in this repo. With the kit's `ci.yml`, it
   deploys production straight away, with no further approval, then publishes the GitHub Release.
   Ask: "Push vX.Y.Z and ship it?"
4. Only on a yes: `npm run release:tag -- --yes`.
5. Follow the run: `gh run watch "$(gh run list --event push --limit 1 --json databaseId --jq '.[0].databaseId')"`.
   Confirm with `gh release view vX.Y.Z`, and that the production addresses load.

## When something goes wrong

See `references/release-workflow.md`. In short:

- **The release PR failed CI:** fix it on main through a normal PR, close the release PR, delete
  its branch, and start Step 1 again.
- **The production deploy failed:** the tag stays. Setup problem (secret, token zone) → fix it and
  re-run the failed job. Code problem → ship a patch release. Never move or reuse a tag.
- **The deploy said the tag is stale:** a newer release merged first. Tag that one instead.
- **`release` stopped after pushing the branch:** open the PR by hand with the `skip-changeset`
  label, or delete the branch and re-run.

## Boundaries

- Never pass `--yes` without the user's yes for that step, in this conversation.
- Never create, move or delete tags, or publish GitHub Releases, by hand. CI publishes the Release.
- Never deploy by hand unless the user asks for the manual fallback in `docs/changesets.md`.
- No pending changesets means no new release PR. Don't invent notes to make one.
