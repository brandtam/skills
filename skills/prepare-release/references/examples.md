# Examples

## Prompts

```text
Prepare the next release from pending changesets.
Cut the release from main, but preview it first.
The release PR merged. Tag it.
Ship v0.5.0.
```

## Preview to show the user

```text
Pending changesets (3):
  - [minor/chart/headline] teleport-to-docks.md
  - [patch/settings] export-dates.md
  - [patch/general] faster-start.md

Version: 0.4.2 → 0.5.0 (minor)

## 0.5.0 - 2027-01-08

### Headline Changes

- Added Teleport to any dock on the chart

### Settings

- Fixed multiple issues with exports, including:
  - Dates in the wrong time zone
  - Empty rows at the end

### General

- Improved how quickly the app opens

Open the v0.5.0 release PR?
```

## Before the tag

```text
v0.5.0 → 1a2b3c4 Merge pull request #42 from owner/release/v0.5.0

Pushing v0.5.0 deploys production straight away, then publishes the GitHub Release with the notes
above. Push v0.5.0 and ship it?
```
