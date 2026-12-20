# Examples

## Prompts

```text
Open a PR for this branch.
Write the PR description.
Update the PR body now that review changes are in.
```

## Good

Title: `Keep saved filters after a reload`

```markdown
## What changes

- Fixed an issue that resulted in saved filters disappearing after a reload
- Added a Reset filters button to the filter bar

## Why and how

- Filters lived only in memory, so a reload dropped them
- Filters persist to local storage per user; filters from before this change are left as they are
- Closes #212

## Evidence

- Filters survive a reload: `filters.test.ts` "restores after reload" passes, fails on main
- Older filters load: `filters.test.ts` "reads filters without a version" passes
- Build, lint, typecheck: `npm run build`, `lint`, `typecheck` pass
- Unit tests: 271 passed
- Browser: save, reload and reset checked in Chrome and Safari, recording attached
- Diff scan: no shortcut markers added
- Changeset: `.changeset/saved-filters-reload.md` passes the changeset check
```

Only when the user permitted a deferral, the body ends with:

```markdown
## Deferred work

- Firefox check of the Reset filters button: #219
```

## Bad, and why

| Text                                                                   | Problem                                        |
| ---------------------------------------------------------------------- | ---------------------------------------------- |
| A paragraph explaining the change                                      | Paragraphs aren't allowed. Use bullets         |
| `- Initially tried storing filters in the URL, but that broke sharing` | The journey. State what the code does now      |
| `- This PR fixes the filter bug.`                                      | Filler, a vague claim, and a full stop         |
| `- Should work in Firefox`                                             | A claim with no proof. Prove it or drop it     |
| `- Tests pass`                                                         | Which tests, and what result                   |
| `## Shortcuts` with `- Added @ts-ignore for the old type`              | Shortcuts block the PR. Fix it instead         |
| `## Follow-ups` with `- Migrate old filters later`                     | Finish it here, or get permission and a ticket |
| An empty `## Deferred work` section                                    | Add the section only when work was deferred    |
| `- Fixed filters (after review feedback)`                              | Review history is part of the journey          |
