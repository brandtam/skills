/**
 * Release settings for this repo: the only release-kit file that differs from repo to repo.
 * See docs/changesets.md. Starter from brandtam/skills (skills/setup-release-kit).
 */

import type { ReleaseConfig } from './scripts/lib/config.ts'

export default {
  /** The product name used in the changelog's opening line. */
  product: 'brandtam/skills',

  /**
   * The groups of skills a release's notes are grouped by, in the order they print, each with its
   * heading. A new skill joins the group whose work it does. A new kind of skill gets a line here
   * and a row in docs/changesets.md. Keep `general` last, for what fits nowhere else.
   */
  areas: {
    releases: 'Releases',
    branches: 'Branches and PRs',
    planning: 'Planning',
    install: 'Install',
    general: 'General',
  },

  /** Other files whose version follows package.json (JSON, Cargo.toml, pyproject.toml, Cargo.lock). */
  versionFiles: [],
} as const satisfies ReleaseConfig
