# Changesets and releases

This repo tracks the changes people who use these skills would notice with **changesets**: one
small markdown note per PR, used up into `CHANGELOG.md` at release time. A `vX.Y.Z` release tag
publishes the GitHub Release. Nothing deploys: people install the skills straight from GitHub.

The tooling is repo-local, with no `@changesets/cli` and no dependencies: Node 22.18 or newer runs
the TypeScript scripts directly. It is release-kit v2, whose canonical copy is the
`setup-release-kit` skill in this same repo, in
[`skills/setup-release-kit/assets`](../skills/setup-release-kit/assets). Everything specific to
this repo is in [`release.config.ts`](../release.config.ts): the product name, the areas and extra
version files. The scripts, `.changeset/README.md`, the Changeset workflow and the Release workflow
are byte-for-byte copies of the kit's assets. Don't edit the copies: change the asset, then copy it
here again in the same PR.

| File                                                                                | What it does                                      |
| ----------------------------------------------------------------------------------- | ------------------------------------------------- |
| [`scripts/changesets.ts`](../scripts/changesets.ts)                                 | `changeset:*` commands                            |
| [`scripts/release.ts`](../scripts/release.ts)                                       | `npm run release`: the release PR                 |
| [`scripts/release-tag.ts`](../scripts/release-tag.ts)                               | `npm run release:tag`: the tag that ships         |
| [`scripts/release-notes.ts`](../scripts/release-notes.ts)                           | CI's tag checks and the GitHub Release text       |
| [`scripts/deploy.ts`](../scripts/deploy.ts)                                         | Part of the kit, unused here: nothing deploys     |
| [`.github/workflows/changeset.yml`](../.github/workflows/changeset.yml)             | The Changeset check on every PR                   |
| [`.github/workflows/release-on-tag.yml`](../.github/workflows/release-on-tag.yml)   | Publishes the GitHub Release when a tag is pushed |
| [`.github/workflows/validate.yml`](../.github/workflows/validate.yml)               | Validates the skills and runs the kit's tests     |

## Why

The changelog is generated, never edited by hand. Each PR author writes the note while the change
is fresh and its point is clear. A release is then a mechanical use-up-and-bump, with no digging
through commit history.

## Contributor workflow (every PR)

1. Make your change on a feature branch.
2. Add **one** changeset with `npm run changeset:add`, or write `.changeset/<slug>.md` by hand. The
   format is in [`.changeset/README.md`](../.changeset/README.md).
3. Commit the changeset with your change.
4. Before opening the PR, run `npm run changeset:check-pr`. It's the check CI runs: the branch's
   changeset format **and** that there is one.

### Choosing type and area

| Type    | Use for                                                     |
| ------- | ----------------------------------------------------------- |
| `major` | Removing a skill, or breaking how people rely on one.       |
| `minor` | A new skill, or a new capability or workflow in one.        |
| `patch` | A fix, or a clearer instruction, wording or example.        |

Area is the group of skills the change touches, and the heading its lines print under, in this
order:

| Area       | Heading          | Covers                                                                                  |
| ---------- | ---------------- | --------------------------------------------------------------------------------------- |
| `releases` | Releases         | setup-release-kit and release-kit itself, write-changeset and prepare-release           |
| `branches` | Branches and PRs | Work on a branch, from commit to cleanup: write-commit, docs-check, write-pr, clean-repo |
| `planning` | Planning         | Deciding what to build: uat and resurrect-project                                       |
| `install`  | Install          | Getting the skills: the Claude Code marketplace plugin, install.sh and the walkthrough  |
| `general`  | General          | Anything else, such as a change across every skill                                      |

A new skill goes in the group whose work it does. A new kind of skill gets a row here and a line
in `areas` in [`release.config.ts`](../release.config.ts). Set `headline: true` on the one or two
changes that matter most in a release. Their lines print first, under "Headline Changes", instead
of under their area.

### Write it as patch notes

The generated `CHANGELOG.md` and the GitHub Release are a **faithful copy** of the changesets'
lines, word for word. Nothing is dropped, summarized or reworded. **What you write is exactly what
ships.** A release reads like this:

```markdown
## 0.4.0 - 2027-01-08

### Headline Changes

- Added the docs-check skill, which flags the docs pages a branch makes stale

### Branches and PRs

- Fixed an issue that resulted in clean-repo offering to delete a branch with unpushed commits
- Improved how write-pr fills in a repo's own PR template
```

The check enforces the shape:

- **One line per change**, starting with `Added`, `Fixed`, `Improved`, `Changed` or `Removed`.
  Fixes say what people saw go wrong: "Fixed an issue that resulted in …", "Fixed multiple issues
  with …".
- One sentence, no full stop, 200 characters at most. Indent `  - ` sub-points under a line that
  lists rather than writing a longer line.
- About the **result** for someone using the skill, never how the skill is written: "Improved how
  clean-repo explains why it keeps a branch", not "Reword step 4 of SKILL.md".

The `write-changeset` skill ([`skills/write-changeset`](../skills/write-changeset/SKILL.md))
writes the note in this shape. If a line reads badly in review, fix it _in the changeset_, since
that's what the changelog will publish.

## When a PR does NOT need a changeset

Test-only changes, refactors with no change people can notice, docs about this repo, CI, tooling
and lockfile churn. Give those PRs the **`skip-changeset`** label and the Changeset check passes.
Use it sparingly: when in doubt, write a `patch`.

## Release workflow (maintainers)

Releases are **two steps**, run from an up-to-date `main` after the feature PRs have merged.
`main` takes PRs only, so the version bump goes through a release PR, and the **tag**, not the
merge, ships the release.

```sh
# Step 1: open the release PR (from main, clean tree, in step with origin)
npm run release              # dry run: preview the next version and changelog, change nothing
npm run release -- --yes     # make release/vX.Y.Z, use up the changesets, push, open the PR

# …merge that PR once CI is green, then `git pull --ff-only` on main…

# Step 2: push the tag, which ships the release (the tag is the release)
npm run release:tag              # dry run: show the tag, its commit and the notes it publishes
npm run release:tag -- --yes     # create and push the annotated tag vX.Y.Z
```

- **`npm run release`** checks you're on a clean `main` that matches origin and previews the bump
  from **all** pending changesets. With `--yes` it makes `release/vX.Y.Z`, runs the use-up step,
  commits `chore(release): vX.Y.Z`, pushes and opens a PR labelled **`skip-changeset`**.
- **The use-up step** (`changeset:version --yes`) takes the highest type (major over minor over
  patch), bumps the version in `package.json`, adds the dated entry to the top of `CHANGELOG.md`
  (Headline Changes first, then each area in order) and moves the notes to
  `.changeset/released/<version>/`. It refuses a dirty tree.
- **`npm run release:tag`** finds the release commit: the newest merge on `main` that bumped the
  version and changed `CHANGELOG.md`. It checks the release used up every changeset it was cut
  with, that its notes match the released changesets word for word and that the tag is new, since
  tags never move. With `--yes` it pushes the annotated tag `vX.Y.Z` on that commit. A PR merged
  after the release, or while the release PR was open, doesn't block the tag. Its changeset stays
  pending and ships in the next release.
- **The GitHub Release is published automatically** by
  [`release-on-tag.yml`](../.github/workflows/release-on-tag.yml) when the tag lands, from that
  version's `CHANGELOG.md` section, word for word. There is no fallback to notes generated from
  commits.

Both commands are **dry runs by default** and only change or push anything with `--yes`. The
**`prepare-release`** skill ([`skills/prepare-release`](../skills/prepare-release/SKILL.md)) runs
both steps, showing the preview and asking before each `--yes`.

The version in `package.json` is the collection's release. Each skill keeps its own
`metadata.version`, and the plugin manifests in `.claude-plugin/` keep theirs. A release changes
neither.

## One-time setup

Without deploys, only two steps of
[SETUP.md](https://github.com/brandtam/skills/blob/main/skills/setup-release-kit/SETUP.md) apply
(Part B, steps 5 and 6): the `skip-changeset` label, which this repo already has, and requiring the
**changeset present** check on `main`.
