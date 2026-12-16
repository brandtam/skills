# GitHub Releases (release-kit v2)

- CI publishes the Release, never a person. With the kit's `ci.yml`, the `publish GitHub Release`
  job runs only after the production deploy succeeds. Without deploys, `release-on-tag.yml` runs
  it on the tag push.
- Title: the tag, `vX.Y.Z`. Body: `node scripts/release-notes.ts notes vX.Y.Z`, the version's
  `CHANGELOG.md` section, heading included, word for word.
- There is no fallback to notes generated from commits. If the section is missing or doesn't
  match the released changesets, the job fails.
- A Release that already exists is left alone. A matching draft is published with the notes.
- Never edit a published Release's text by hand. Fix wording in the next release's changesets.
