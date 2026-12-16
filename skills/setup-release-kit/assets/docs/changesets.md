<!-- release-kit v2 — starter from brandtam/skills (skills/setup-release-kit). Repo-owned: fill in
the parts marked ADAPT, delete what doesn't apply (such as "Deploys" without a `deploy` section),
and keep the rest. -->

# Changesets, releases and deploys

<!-- ADAPT: the product name, and the staging/production sentence if the repo doesn't deploy. -->

This repo tracks the changes people see with **changesets**: one small markdown note per PR, used
up into `CHANGELOG.md` at release time. Every merge to `main` deploys **staging**. Only a `vX.Y.Z`
release tag deploys **production**.

The tooling is repo-local, with no `@changesets/cli` and no dependencies: Node 22.18 or newer runs
the TypeScript scripts directly. It is release-kit v2 from
[brandtam/skills](https://github.com/brandtam/skills) (`setup-release-kit`). Everything specific
to this repo is in [`release.config.ts`](../release.config.ts): the product name, the areas, extra
version files and the deploy targets. The scripts are copied verbatim, so don't edit them here.

| File                                                                    | What it does                                       |
| ----------------------------------------------------------------------- | -------------------------------------------------- |
| [`scripts/changesets.ts`](../scripts/changesets.ts)                     | `changeset:*` commands                             |
| [`scripts/release.ts`](../scripts/release.ts)                           | `npm run release`: the release PR                  |
| [`scripts/release-tag.ts`](../scripts/release-tag.ts)                   | `npm run release:tag`: the tag that ships          |
| [`scripts/release-notes.ts`](../scripts/release-notes.ts)               | CI's tag checks and the GitHub Release text        |
| [`scripts/deploy.ts`](../scripts/deploy.ts)                             | Builds, checks and uploads a Worker                |
| [`.github/workflows/changeset.yml`](../.github/workflows/changeset.yml) | The Changeset check on every PR                    |
| [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)               | Checks, then staging or production, then a Release |

## Why

The changelog is generated, never edited by hand. Each PR author writes the note while the change
is fresh and its point is clear. A release is then a mechanical use-up-and-bump, with no digging
through commit history.

## Contributor workflow (every PR)

1. Make your change on a feature branch.
2. Add **one** changeset with `npm run changeset:add`, or write `.changeset/<slug>.md` by hand. The
   format is in [`.changeset/README.md`](../.changeset/README.md).
3. Commit the changeset with your code.
4. Before opening the PR, run `npm run changeset:check-pr`. It's the check CI runs: the branch's
   changeset format **and** that there is one.

### Choosing type and area

| Type    | Use for                                        |
| ------- | ---------------------------------------------- |
| `major` | Removing or breaking something people rely on. |
| `minor` | A new capability or workflow.                  |
| `patch` | A bug fix, or a copy or visual fix.            |

Area is the part of the product the change touches, and the heading its lines print under, in this
order:

<!-- ADAPT: one row per area in release.config.ts, in the same order, in the product's own words. -->

| Area       | Heading  | Covers                                                    |
| ---------- | -------- | --------------------------------------------------------- |
| `app`      | App      | The main screens                                          |
| `settings` | Settings | The settings screens                                      |
| `general`  | General  | Anything else: the site itself, speed across the product |

A new part of the product gets a row here and a line in `areas` in
[`release.config.ts`](../release.config.ts). Set `headline: true` on the one or two changes that
matter most in a release. Their lines print first, under "Headline Changes", instead of under
their area.

### Write it as patch notes

The generated `CHANGELOG.md` and the GitHub Release are a **faithful copy** of the changesets'
lines, word for word. Nothing is dropped, summarized or reworded. **What you write is exactly what
ships.** A release reads like this:

```markdown
## 0.3.0 - 2027-01-08

### Headline Changes

- Added saved filters

### Settings

- Fixed an issue that resulted in the theme resetting after a reload
- Fixed multiple issues with exports, including:
  - Dates in the wrong time zone
  - Empty rows at the end
```

The check enforces the shape:

- **One line per change**, starting with `Added`, `Fixed`, `Improved`, `Changed` or `Removed`.
  Fixes say what people saw go wrong: "Fixed an issue that resulted in …", "Fixed multiple issues
  with …".
- One sentence, no full stop, 200 characters at most. Indent `  - ` sub-points under a line that
  lists rather than writing a longer line.
- About the **result**, never the implementation: "Improved how quickly the dashboard loads", not
  "Memoize the query hook". No jargon (`refactor`, `wire up`, `plumb`).

The `write-changeset` skill writes the note in this shape. If a line reads badly in review, fix it
_in the changeset_, since that's what the changelog will publish.

## When a PR does NOT need a changeset

Test-only changes, refactors with no change people can see, docs, CI, tooling and lockfile churn.
Give those PRs the **`skip-changeset`** label and the Changeset check passes. Use it sparingly:
when in doubt, write a `patch`.

## Release workflow (maintainers)

Releases are **two steps**, run from an up-to-date `main` after the feature PRs have merged and
staging looks right. `main` takes PRs only, so the version bump goes through a release PR, and the
**tag**, not the merge, ships the release.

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
  patch), bumps the version in `package.json`, `package-lock.json` and any `versionFiles`, adds
  the dated entry to the top of `CHANGELOG.md` (Headline Changes first, then each area in order)
  and moves the notes to `.changeset/released/<version>/`. It refuses a dirty tree.
- **`npm run release:tag`** finds the release commit: the newest merge on `main` that bumped the
  version and changed `CHANGELOG.md`. It checks the release used up every changeset it was cut
  with, that its notes match the released changesets word for word and that the tag is new, since
  tags never move. With `--yes` it pushes the annotated tag `vX.Y.Z` on that commit. A PR merged
  after the release, or while the release PR was open, doesn't block the tag. Its changeset stays
  pending and ships in the next release.
- **The GitHub Release is published automatically**, after production deploys, from that version's
  `CHANGELOG.md` section, word for word. There is no fallback to notes generated from commits.

Both commands are **dry runs by default** and only change or push anything with `--yes`. The
**`prepare-release`** skill runs both steps, showing the preview and asking before each `--yes`.

## Deploys

<!-- ADAPT: delete this section if release.config.ts has no `deploy`. Fill in the table. -->

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs the same checks on every PR, every
merge and every tag, including a `cf deploy --dry-run --no-provision` of **every** Worker without
credentials (`node scripts/deploy.ts check`). Then a push deploys:

| Trigger           | Environment  | Worker            | Address                                     |
| ----------------- | ------------ | ----------------- | ------------------------------------------- |
| pull request      | none         | none              | Checks only                                 |
| merge to `main`   | `staging`    | `example-staging` | [staging.example.com](https://staging.example.com/) |
| push tag `vX.Y.Z` | `production` | `example`         | [example.com](https://example.com/)         |

`cloudflare.config.ts` picks the Worker from `--mode staging` or `--mode production`. Any other
mode, including none, fails, so a deploy never guesses its target. `scripts/deploy.ts` builds the
Worker package with `cf deploy --dry-run`, then checks it before anything uploads: the Worker name
and domains match the target, the package holds static files only, `_headers` is intact, and
nothing like source maps or archives is in it. With `--yes` it confirms the Cloudflare account and
uploads that same package with `cf deploy --prebuilt --no-provision`.

### Stale deploys and cancelling

- **Staging** deploys only the newest `main`. A run whose commit is no longer the tip of `main`
  skips its deploy, and the newer run deploys. The check runs before the deploy job queues and
  again after the build, right before uploading.
- **Production** deploys a tag only if it is annotated, matches `package.json`, sits on a release
  commit whose notes match its released changesets, and is still the newest release on `main`,
  checked against a freshly fetched `main` right before uploading. An older tag pushed after a
  newer release fails without deploying.
- Deploys to one environment run one at a time, first in, first out (`queue: max`). A running
  deploy is **never cancelled**, and a waiting one is never replaced. Only superseded pull request
  checks are cancelled.
- If the production deploy fails, the tag stays. Fix the cause and re-run the failed job. For a
  code problem, ship a patch release. Never move or reuse a tag.
- The GitHub Release job runs only after production succeeds. It reads the notes from the tagged
  commit, so it still publishes if a newer release merged in the meantime.

### Manual fallback

Use this only when GitHub Actions can't deploy. Re-running the failed job is always the first
choice.

```sh
git switch --detach vX.Y.Z        # production: deploy exactly the tagged release
# or: git switch main && git pull --ff-only   # staging
npm ci && npm run build
node scripts/deploy.ts production         # dry run: builds the package and checks it
CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… node scripts/deploy.ts production --yes
```

Paste the token into the shell for this one command and don't save it in a file. Never deploy
production from an untagged commit.

### One-time setup

- The repo label `skip-changeset`. `release` labels its PR with it.
- The repository **variable** `CLOUDFLARE_ACCOUNT_ID`.
- GitHub Environments `staging` (deployment branch `main`) and `production` (deployment tags `v*`
  only), each with the **secret** `CLOUDFLARE_API_TOKEN`. Private repos need GitHub Pro (or a
  paid org plan) for environments. Without it, store the token as a repository secret. The
  workflow still deploys production only from a `v*` tag.
- A Cloudflare API token from the "Edit Cloudflare Workers" template, with each custom domain's
  zone included so deploys can keep or attach their domains. `cf` replaces conflicting DNS records
  without asking, so check a new hostname has no record you want to keep.
- Make **changeset present** and **checks** required checks on `main`.
- Don't connect Cloudflare Workers Builds, or a merge would ship without the tag.
