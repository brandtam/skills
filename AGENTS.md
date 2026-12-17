# brandtam/skills

A collection of agent skills, one self-contained folder per skill under `skills/`. Check every
skill against the Agent Skills spec with `./validate.sh`, and run release-kit's tests with
`npm test`. See [README.md](README.md).

## Changesets and releases

Every PR that changes what people using the skills would notice carries one `.changeset/*.md`
note. It is a patch-note line starting with Added, Fixed, Improved, Changed or Removed, about the
result and never how the skill is written. Use the `write-changeset` skill and check it with
`npm run changeset:check-pr`. Tests, tooling and docs about this repo take the `skip-changeset`
label instead. Never edit `CHANGELOG.md` or versions by hand. `npm run release` and
`npm run release:tag` do that, through the `prepare-release` skill. A `vX.Y.Z` tag publishes the
GitHub Release. Nothing deploys.

The root `scripts/`, `.changeset/README.md`, `.github/workflows/changeset.yml` and
`.github/workflows/release-on-tag.yml` are verbatim copies of
`skills/setup-release-kit/assets`. Never edit them on their own: change the asset, then copy it
here in the same PR. See [docs/changesets.md](docs/changesets.md).
