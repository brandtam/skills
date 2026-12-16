# Examples

## Prompts

```text
Write the changeset for this PR.
Add the changeset for this branch before I merge it.
Update the changeset now that the PR is ready.
```

## Good

```markdown
---
type: minor
area: chart
headline: true
---

- Added Teleport to any dock on the chart
- Fixed an issue that resulted in Autopilot stopping short of Friday Harbor
```

```markdown
---
type: patch
area: settings
---

- Fixed multiple issues with exports, including:
  - Dates in the wrong time zone
  - Empty rows at the end
```

## Bad, and why

| Line                                                       | Problem                                  |
| ---------------------------------------------------------- | ---------------------------------------- |
| `- Refactor the export pipeline`                           | Implementation, and no result people see |
| `- Fix export dates.`                                      | Starts with "Fix", ends with a full stop |
| `- Added memoized selectors to speed up the chart`         | Jargon. Say "Improved how quickly …"     |
| `- Fixed bugs`                                             | Says nothing about what went wrong       |
| `- Added exports, and also fixed dates and the empty rows` | Several changes on one line              |

## No changeset

A PR that only changes tests, CI, docs or tooling needs none:

```text
This PR changes only the test suite, so it doesn't need a changeset. Add the skip-changeset
label: gh pr edit --add-label skip-changeset
```
