# skills

Brandt's authored and customized agent skills.

These skills follow the [Agent Skills specification](https://agentskills.io/specification), so any skills-compatible agent — Claude Code, Codex CLI, and others — can use them. Everything installs straight from GitHub: no npm, no third-party installer. Validated in CI with [`skills-ref`](https://github.com/agentskills/agentskills/tree/main/skills-ref).

An illustrated walkthrough is published at **[brandtam.github.io/skills](https://brandtam.github.io/skills/INSTALL.html)** (source: [`INSTALL.html`](./INSTALL.html)).

## Install

### Claude Code marketplace

```
/plugin marketplace add brandtam/skills
/plugin install brandtam-skills@brandtam
```

### Git + install.sh

```
git clone https://github.com/brandtam/skills.git
cd skills
./install.sh                 # all skills -> ~/.agents/skills
./install.sh write-commit    # or just the ones you want
```

Target a specific agent's skills directory instead:

```
DEST=~/.codex/skills  ./install.sh    # Codex CLI
DEST=~/.claude/skills ./install.sh    # Claude Code
```

### Manually

Each skill is a self-contained folder under `skills/`. Copy any one into your agent's skills directory:

- **Codex CLI** — `~/.codex/skills/`
- **Claude Code** — `~/.claude/skills/`
- **Shared store** (read by both when linked via the `~/.agents/skills` convention) — `~/.agents/skills/`

```
cp -R skills/write-commit ~/.codex/skills/
```

## Skills

| Skill | Description |
|-------|-------------|
| [setup-release-kit](skills/setup-release-kit) | Install, migrate to or update release-kit v2 in a repo: patch-note changesets, a generated changelog, a release PR and tag, and optional staging and production deploys with `cf`. |
| [prepare-release](skills/prepare-release) | Cut a release from pending changesets: preview the version and notes, open the release PR, then push the tag that ships it. |
| [write-changeset](skills/write-changeset) | Write or update a PR's changeset as patch notes about what people see (workflow installed by setup-release-kit). |
| [write-commit](skills/write-commit) | Generate structured commit messages and optionally commit, honoring templates and requiring approval. |
| [write-pr](skills/write-pr) | Generate a PR title and body, honoring the repo's PR template with a built-in fallback, requiring approval before push/create. |
| [clean-repo](skills/clean-repo) | Clear out leftover worktrees, local and remote branches and Neon branch databases, proving each merged and asking before any deletion. |
| [uat](skills/uat) | Run a user-acceptance-testing session — collect observations, grill for decisions, generate a PRD. |
| [resurrect-project](skills/resurrect-project) | Revive a dormant project — survey the code, interview on today's intent, scaffold a rewrite plan. |
| [sculpt-likeness](skills/sculpt-likeness) | Sculpt a recognizable 3D face from reference photos in Blender and check the smile in motion. |

## Validate

Check every skill against the spec before committing or releasing:

```
./validate.sh
```

It installs [`skills-ref`](https://github.com/agentskills/agentskills/tree/main/skills-ref) into a local `.venv` (Python, no npm) and validates each folder under `skills/`. The same check runs in CI on every push and PR.

## Releases

`setup-release-kit` holds **release-kit v2**, the one changeset-and-release workflow every personal
repo uses. It has no dependencies: Node 22.18 or newer runs its TypeScript directly. Run its tests
with `npm test`. CI runs them too. [brandtam/salish-sea](https://github.com/brandtam/salish-sea) is
the reference install.

This repo releases with release-kit v2 as well, copied from the kit's own assets. Every PR that
changes what people using the skills would notice carries a patch-note changeset in `.changeset/`
(or the `skip-changeset` label). `npm run changeset:add` writes one and `npm run changeset:check-pr`
runs the same check as CI. `npm run release` opens the release PR, and after it merges
`npm run release:tag` pushes the `vX.Y.Z` tag, which publishes the GitHub Release.
[docs/changesets.md](docs/changesets.md) covers the format, the areas and the release steps.

## Layout

```
.claude-plugin/
  marketplace.json   # marketplace catalog (lists this repo as one plugin)
  plugin.json        # this repo IS the plugin; skills auto-discovered
skills/
  <name>/SKILL.md    # one self-contained, spec-compliant folder per skill
.changeset/          # pending release notes (one per PR)
scripts/             # release-kit v2, copied verbatim from skills/setup-release-kit/assets
release.config.ts    # this repo's release settings: product name and areas
docs/changesets.md   # how changesets and releases work here
install.sh           # copy skills into a skills directory (bash, no npm)
validate.sh          # validate skills against the Agent Skills spec
.github/workflows/   # CI: validation and kit tests, the Changeset check, the Release on a tag
INSTALL.html         # illustrated walkthrough
```

## License

[MIT](./LICENSE)
