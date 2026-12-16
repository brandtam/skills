# Changeset format (release-kit v2)

A changeset is `.changeset/<kebab-case-name>.md`: frontmatter, then a list.

```markdown
---
type: patch # major | minor | patch
area: settings # one of the areas in release.config.ts
headline: true # optional
---

- Fixed an issue that resulted in a saved filter disappearing after a reload
- Fixed multiple issues with exports, including:
  - Dates in the wrong time zone
  - Empty rows at the end
```

## Frontmatter

- `type`: the SemVer bump. A release takes the highest pending type.
- `area`: the heading the lines print under. Areas print in `release.config.ts` order, after
  "Headline Changes".
- `headline: true`: the lines print under "Headline Changes" instead of their area. Keep it for
  the one or two changes that matter most.

## Lines

`npm run changeset:check` enforces:

- Every line at the left margin starts with `Added`, `Fixed`, `Improved`, `Changed` or `Removed`,
  followed by a space.
- No line or sub-point ends with `.` or `!`.
- No line or sub-point is over 200 characters. Split it, or list the specifics as sub-points.
- Sub-points are indented `  - ` under a line. Other indented text, or a sub-point with no line
  above it, is an error.
- At least one line. The filename is kebab-case markdown.

The check can't enforce tone. Write about the **result** people see, in the product's own words,
never the implementation.
