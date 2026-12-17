/**
 * Release settings for this repo: the only release-kit file that differs from repo to repo.
 * See docs/changesets.md. Starter from brandtam/skills (skills/setup-release-kit): edit freely.
 */

import type { ReleaseConfig } from './scripts/lib/config.ts'

export default {
  /** The product name used in the changelog's opening line. */
  product: 'Example',

  /**
   * The parts of the product a release's notes are grouped by, in the order they print, each with
   * its heading. Use the product's own words, the ones people see in the UI. A new part gets a line
   * here and a row in docs/changesets.md. Keep `general` last, for what fits nowhere else.
   */
  areas: {
    app: 'App',
    settings: 'Settings',
    general: 'General',
  },

  /**
   * Other files whose version follows package.json, such as an app manifest people see: JSON
   * (`version`), Cargo.toml or pyproject.toml, and Cargo.lock for the repo's own crates.
   */
  versionFiles: [],

  /**
   * Without a `deploy` block: set to true when the repo's own workflow deploys production from the
   * tag, so the release scripts say so.
   */
  // tagDeploys: true,

  /**
   * Optional: deploy a static folder with the `cf` CLI, staging from `main` and production from a
   * `vX.Y.Z` tag. Delete this block if the repo deploys some other way.
   */
  deploy: {
    accountSubdomain: 'motobrandt',
    assets: 'dist',
    targets: {
      staging: { worker: 'example-staging', domains: ['staging.example.com'] },
      production: { worker: 'example', domains: ['example.com'] },
    },
  },
} as const satisfies ReleaseConfig
