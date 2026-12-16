---
name: setup-release-kit
description: Install, migrate to or upgrade release-kit v2 in a repo. It adds patch-note changesets per PR, a CI gate, a generated CHANGELOG.md, a release PR and an annotated vX.Y.Z tag, and optionally staged Cloudflare deploys (main to staging, tag to production) that publish the GitHub Release. Use when the user asks to set up, add, install, migrate to or update the release kit, changesets, the changelog, versioning, releases or staged deploys in a repository.
license: MIT
metadata:
  version: "2.0.0"
---

# Setup Release Kit

Install the canonical changeset-and-release workflow, release-kit v2, into the current repo, or
bring an existing copy up to date. Every personal repo releases the same way, so don't port
another repo's fork: copy from this skill's `assets/`.

**The flow:** every PR that people would notice carries one `.changeset/*.md` patch note. `npm
run release` opens a `release/vX.Y.Z` PR that uses the notes up into `CHANGELOG.md` and bumps the
version. After it merges, `npm run release:tag` pushes an annotated `vX.Y.Z` on the release merge.
With the optional deploy part, every merge to `main` deploys staging, the tag deploys production,
and CI then publishes the GitHub Release from that changelog section, word for word.

## What gets installed

Files marked **verbatim** are identical in every repo and carry a `release-kit v2` stamp. Never
customize them: a repo that needs different behavior is a kit change in this skill. Files marked
**starter** belong to the repo once copied.

| Asset                                 | Destination                        | Kind                                             |
| ------------------------------------- | ---------------------------------- | ------------------------------------------------ |
| `assets/scripts/*.ts`                 | `scripts/`                         | verbatim                                         |
| `assets/scripts/lib/*.ts`             | `scripts/lib/`                     | verbatim                                         |
| `assets/changeset-readme.md`          | `.changeset/README.md`             | verbatim                                         |
| `assets/workflows/changeset.yml`      | `.github/workflows/changeset.yml`  | verbatim                                         |
| `assets/release.config.ts`            | `release.config.ts`                | starter: product, areas, version files, deploys |
| `assets/docs/changesets.md`           | `docs/changesets.md`               | starter: fill in the `ADAPT` parts               |
| `assets/workflows/ci.yml`             | `.github/workflows/ci.yml`         | starter, with deploys: adapt the `ADAPT` lines   |
| `assets/cloudflare.config.ts`         | `cloudflare.config.ts`             | starter, with deploys                            |
| `assets/workflows/release-on-tag.yml` | `.github/workflows/release-on-tag.yml` | verbatim, only without the kit's deploys     |

Also create `CHANGELOG.md` if it is missing:
`# Changelog\n\nWhat changed in each release of <product>. Generated from .changeset/ by npm run release.\n`.

Add these `package.json` scripts. Merge them; if a name collides, show the conflict and ask.

```json
"changeset": "node scripts/changesets.ts",
"changeset:add": "node scripts/changesets.ts add",
"changeset:status": "node scripts/changesets.ts status",
"changeset:check": "node scripts/changesets.ts validate",
"changeset:check-pr": "node scripts/changesets.ts validate --branch-only --require-pending",
"changeset:version": "node scripts/changesets.ts version",
"release": "node scripts/release.ts",
"release:tag": "node scripts/release-tag.ts"
```

With deploys, also add `"cf:check": "node scripts/deploy.ts check"`,
`"deploy:staging": "node scripts/deploy.ts staging"` and
`"deploy:production": "node scripts/deploy.ts production"`. A repo that already runs scripts with
`tsx` or `bun` may use that instead of `node`. The scripts work under all three.

## Requirements: check these first

1. A `package.json` with a `version`, a GitHub remote, the `gh` CLI, and `main` as the default
   branch. PRs land as merge or squash commits. Flag any mismatch before changing anything.
2. **Node 22.18 or newer** (tested on 22, 24 and 26). The kit has no dependencies. Node runs its
   TypeScript directly, so there is nothing to install, whatever the package manager. Use the same
   range in CI.
3. **ES modules.** `package.json` needs `"type": "module"` or no `type` field. If it says
   `"type": "commonjs"`, stop and ask: switching it can break the repo's own CommonJS files.
4. A repo that typechecks must allow `.ts` import extensions: add
   `"allowImportingTsExtensions": true` (with `noEmit`) to `tsconfig.json`, and include
   `scripts/*.ts`, `scripts/lib` and `release.config.ts`. Otherwise exclude them from the
   typecheck.
5. Deploys: the kit deploys **static sites** to Cloudflare Workers, one Worker per environment,
   with the `cf` CLI pinned to the version the kit is tested with: `npm install -D cf@1.1.0`. Add
   `.cloudflare/` (the dry-run and deploy output) to `.gitignore`. A repo whose Worker has code, or that
   deploys elsewhere, keeps its own deploy job. It uses `release-on-tag.yml` or makes its deploy a
   job before the Release, still triggered only by the `v*` tag.

## Pick the mode, and say which one applies before changing anything

Look for `.changeset/`, `@changesets/cli`, `CHANGELOG.md`, release scripts, `release-kit v1` or
`release-kit v2` stamps, tag-triggered workflows and existing tags.

### Fresh install (no changeset tooling)

1. **Areas.** Read the UI (screens, tabs, menus, settings) and propose 4 to 8 areas in the
   product's own words, with `general` last. Ask the user to confirm them in one question. Put
   them in `release.config.ts` and in the areas table in `docs/changesets.md`.
2. Copy the assets, add the scripts, and fill in `release.config.ts`: `product`, `areas`, any
   `versionFiles` (a JSON file whose `version` people see, such as an app manifest), and
   `deploy` only if the repo is a static site on Cloudflare. Otherwise delete the `deploy` block,
   don't copy `ci.yml` or `cloudflare.config.ts`, and copy `release-on-tag.yml`.
3. With deploys: set the Worker names, domains, account subdomain and assets folder. Adapt the
   `ADAPT` lines in `ci.yml` (install, checks, build, environment URLs). Keep the
   `compatibilityDate`, previews off and any `_headers` caching rules the repo already has.
4. Fill in `docs/changesets.md`. Add a short "Changesets and releases" summary to `AGENTS.md` and
   `README.md` that links to it.
5. Create the `skip-changeset` label if it's missing:
   `gh label create skip-changeset --description "PR does not need a changeset" --color ededed`.
6. If the repo uses `.agents/skills/`, link this collection's `write-changeset` and
   `prepare-release` skills there, or copy them in with the repo's names, product and areas.
7. Verify: `npm run changeset:check`, `node scripts/changesets.ts status`, the repo's own checks,
   and with deploys `npm run cf:check` after a build.

### Migrate (release-kit v1, `@changesets/cli`, or a repo's own fork)

Cookmap, 3D Bench, 3D Portfolio, MyClips and Terminal each grew their own version of this flow.
Migrating replaces the fork with the kit:

1. Convert every **pending** note to v2 and show the user the converted notes before replacing
   anything:
   - `type` stays.
   - v1's `category` and `issue` go. Choose an `area` from the confirmed list.
   - The summary and bullets become patch-note lines starting with Added, Fixed, Improved,
     Changed or Removed, about what people see.
2. Map the fork's areas to `release.config.ts` (Cookmap's `AREAS`, 3D Portfolio's `world`,
   `character` and so on), keeping the headings the repo already prints.
3. Remove the old tooling: `@changesets/cli`, `.changeset/config.json`, and the old
   `scripts/changesets.*`, `release*.*` and `lib/changesets.*` files with their tests. Drop
   deploy scripts the kit replaces only when the repo is a static site on `cf`.
4. Reconcile the workflows. List every workflow triggered by a tag or a release, such as v1's
   `release-on-tag.yml` or `deploy-on-tag.yml` or a fork's own. Exactly one job may publish the
   GitHub Release: the kit's `ci.yml` `release` job with deploys, or `release-on-tag.yml`
   without. Remove or merge the others, and show the user what each one did before removing it.
   Two publishers would race, and an old deploy-on-tag next to `ci.yml` would deploy twice.
5. Continue as a fresh install. **Never rewrite `CHANGELOG.md` history or
   `.changeset/released/`.** The kit only prepends. Existing `vX.Y.Z` tags stay.

### Update (repo already has v2)

1. Diff each verbatim file against its asset. Local edits to a verbatim file are a bug by
   contract: show the drift, then overwrite with the canonical copy.
2. Compare the starters against their assets and offer the new parts, such as a new workflow
   step. Don't overwrite repo-owned content.
3. Leave pending notes, `.changeset/released/`, `CHANGELOG.md` and tags untouched.

## One-time setup to hand to the user

End by listing what only the user can do. Never do these yourself, apart from the label. Without
deploys, the list is only items 4 and 5, with **changeset present** as the one required check.

1. A Cloudflare API token from the "Edit Cloudflare Workers" template, scoped to the account and
   to each custom domain's zone.
2. The repository **variable** `CLOUDFLARE_ACCOUNT_ID`, and the **secret** `CLOUDFLARE_API_TOKEN`
   in each environment.
3. GitHub Environments `staging` (branch `main`) and `production` (tags `v*` only). A private repo
   needs GitHub Pro or a paid org plan for environments. Otherwise the token goes in a repository
   secret, and only the workflow keeps production to tags.
4. The `skip-changeset` label, if you couldn't create it.
5. Required checks on `main`: **changeset present**, and **checks** with deploys.
6. Custom domains: `cf` attaches each target's domains on its first deploy and replaces
   conflicting DNS records without asking. Have the user check new hostnames first.
7. Don't connect Cloudflare Workers Builds, or a merge would deploy production without a tag.

## Finishing

- Land the install as a normal PR with the `skip-changeset` label. If the repo has unreleased
  merged work people would notice, offer to backfill pending changesets for it, so the first
  `npm run release` shows real notes. Put those bullets in the PR description.
- Point the user at `write-changeset` for per-PR notes and `prepare-release` for releases.
- The reference install is [brandtam/salish-sea](https://github.com/brandtam/salish-sea) (static
  site, staging and production on `cf`).

## Boundaries

- Never deploy, push tags, publish GitHub Releases, or create Workers, DNS records, tokens or
  secrets while installing.
- Never connect Cloudflare Workers Builds.
- Never edit a verbatim file to fit one repo. Change this skill's assets, raise the stamp's
  version, and update every repo from here.
