// Starter from brandtam/skills (skills/setup-release-kit): repo-owned, edit freely.
// `--mode staging` or `--mode production` picks the Worker from release.config.ts. Any other
// mode, including none, fails, so a deploy never guesses its target.

import { defineConfig } from 'cf/config'
import release from './release.config.ts'
import type { DeployTarget } from './scripts/lib/config.ts'

export default defineConfig(({ mode }) => {
  const targets: Readonly<Record<string, DeployTarget>> = release.deploy.targets
  const target = mode ? targets[mode] : undefined
  if (!target) {
    throw new Error(
      `Pass --mode ${Object.keys(targets).join(' or --mode ')} (got ${mode ?? 'no mode'}).`,
    )
  }
  return {
    worker: {
      name: target.worker,
      compatibilityDate: '2026-12-15',
      domains: [...target.domains],
      workersDev: target.workersDev ?? true,
      previewUrls: false,
    },
  }
})
