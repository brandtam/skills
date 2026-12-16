# Release workflow (release-kit v2)

## What the scripts do

| Step                         | Command                         | Changes                                                                                     |
| ---------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------- |
| Preview                      | `npm run release`               | Nothing                                                                                     |
| Release PR                   | `npm run release -- --yes`      | `release/vX.Y.Z` branch, version bump, `CHANGELOG.md`, notes moved, push, PR                |
| Tag preview                  | `npm run release:tag`           | Nothing                                                                                     |
| Tag                          | `npm run release:tag -- --yes`  | Annotated `vX.Y.Z` on the release merge, pushed to origin                                   |
| Production and Release (CI)  | the tag push                    | Deploy production (with the kit's `ci.yml`), then the GitHub Release from `CHANGELOG.md`    |

## The use-up step

`changeset:version --yes`, which `release` runs:

1. Takes the highest pending `type`: major over minor over patch.
2. Bumps `package.json`, both versions in `package-lock.json`, and every `versionFiles` entry in
   `release.config.ts`.
3. Prepends `## X.Y.Z - YYYY-MM-DD` to `CHANGELOG.md` (the releaser's local date): "Headline
   Changes" first, then one section per area in `release.config.ts` order, each line copied word
   for word.
4. Moves the notes to `.changeset/released/X.Y.Z/`. A clash there stops it before anything
   changes.

## The release commit

`release:tag` and CI agree on which commit is the release: the newest first-parent commit on
`main` that bumped the version and changed `CHANGELOG.md`, which is the merge (or squash) of the
release PR. The tag goes there, not on the tip of `main`, so:

- a PR merged after the release ships in the next release, not this one
- a note merged while the release PR was open stays pending for the next release
- a later edit to the changelog's wording is not mistaken for a release

Before deploying, CI regenerates the tagged version's changelog section from
`.changeset/released/X.Y.Z/` and requires an exact match, so the published text is the authors'
text.

## Recovery

- **Release PR is stale or failed CI:** close it, delete `release/vX.Y.Z` on origin and locally,
  fix main through a normal PR, run `npm run release` again.
- **`release:tag` push failed:** the script deletes its local tag, so fix the cause (auth, branch
  protection on tags) and run it again.
- **Production deploy failed:** the tag stays. Re-run the failed job after fixing setup, or ship a
  patch release for a code problem. Tags are immutable.
- **Two releases close together:** only the newest release deploys. Pushing an older tag after a
  newer release has merged fails the stale check without deploying.
