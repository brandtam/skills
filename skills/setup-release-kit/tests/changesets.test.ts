import { after, before, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import {
  AREAS,
  AREA_NAMES,
  CHANGELOG_HEAD,
  assertCanArchiveChangesets,
  bumpVersion,
  consumeChangesetsAndBumpVersion,
  createChangesetFile,
  extractChangelogSection,
  generateChangelogEntry,
  getHighestBumpType,
  latestChangelogVersion,
  parseChangeset,
  prependToChangelog,
  previewVersionBump,
  readPendingChangesets,
  validatePendingChangesets,
  type Changeset,
} from '../assets/scripts/lib/changesets.ts'

// Inside a git hook, git exports these pointing at the real repo, and they override `cwd`. Strip
// them, and the machine's own git config, so every git call stays in its temp folder.
const GIT_VARS = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_NAMESPACE',
  'GIT_PREFIX',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
]
const tempDirs: string[] = []
before(() => {
  for (const key of GIT_VARS) delete process.env[key]
  process.env.GIT_CONFIG_GLOBAL = '/dev/null'
  process.env.GIT_CONFIG_NOSYSTEM = '1'
})
after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf-8'))

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'kit-changesets-'))
  tempDirs.push(root)
  writeFileSync(join(root, 'package.json'), json({ name: 'example', version: '1.0.0', private: true }))
  return root
}

function git(root: string, args: string[]) {
  const result = spawnSync('git', args, { cwd: root, stdio: 'pipe', encoding: 'utf-8' })
  if (result.status !== 0) throw new Error(result.stderr || `git ${args.join(' ')} failed`)
}

function writeChangeset(root: string, filename: string, content: string) {
  mkdirSync(join(root, '.changeset'), { recursive: true })
  writeFileSync(join(root, '.changeset', filename), content)
}

const note = (type: string, body: string, area = 'general') =>
  `---\ntype: ${type}\narea: ${area}\n---\n\n${body}\n`

const line = (text: string, details: string[] = []) => ({ text, details })
const cs = (
  filename: string,
  area: Changeset['area'],
  lines: (string | ReturnType<typeof line>)[],
  headline = false,
): Changeset => ({
  filename,
  type: 'patch',
  area,
  headline,
  lines: lines.map((l) => (typeof l === 'string' ? line(l) : l)),
  stray: [],
})

describe('parseChangeset', () => {
  test('parses type, area, headline and the lines, with sub-points', () => {
    const { changeset, errors } = parseChangeset(
      'settings-fixes.md',
      [
        '---',
        'type: patch',
        'area: Settings',
        'headline: true',
        '---',
        '',
        '- Added the Bellingham waterfront, including:',
        '  - The grain terminal',
        '  * The marine trades yard',
        '',
        'Fixed an issue that resulted in boats sinking into the dock',
        '',
      ].join('\n'),
    )
    assert.deepEqual(errors, [])
    assert.equal(changeset?.type, 'patch')
    assert.equal(changeset?.area, 'settings')
    assert.equal(changeset?.headline, true)
    assert.deepEqual(changeset?.lines, [
      line('Added the Bellingham waterfront, including:', [
        'The grain terminal',
        'The marine trades yard',
      ]),
      line('Fixed an issue that resulted in boats sinking into the dock'),
    ])
    assert.deepEqual(changeset?.stray, [])
  })

  test('reads CRLF files and defaults headline to false', () => {
    const { changeset, errors } = parseChangeset(
      'x.md',
      note('patch', '- Fixed it').replace(/\n/g, '\r\n'),
    )
    assert.deepEqual(errors, [])
    assert.equal(changeset?.headline, false)
    assert.deepEqual(changeset?.lines, [line('Fixed it')])
  })

  test('ignores a # comment after a frontmatter value', () => {
    const { changeset, errors } = parseChangeset(
      'x.md',
      '---\n# a whole-line comment\ntype: minor # major | minor | patch\narea: settings   # see README\nheadline: true # lift it\n---\n\n- Added ferries\n',
    )
    assert.deepEqual(errors, [])
    assert.equal(changeset?.type, 'minor')
    assert.equal(changeset?.area, 'settings')
    assert.equal(changeset?.headline, true)
  })

  test('keeps a # that is part of a line in the body', () => {
    const { changeset } = parseChangeset('x.md', note('patch', '- Fixed buoy # 3 drifting'))
    assert.deepEqual(changeset?.lines, [line('Fixed buoy # 3 drifting')])
  })

  test('refuses a file with no frontmatter', () => {
    assert.deepEqual(parseChangeset('x.md', '- Fixed it\n'), {
      changeset: null,
      errors: ['x.md: missing frontmatter block'],
    })
  })

  test('reports a bad filename, type and area, and a note with no lines', () => {
    const { errors } = parseChangeset('Bad_Name.md', '---\ntype: feature\narea: kitchen\n---\n\n')
    assert.deepEqual(errors, [
      'Bad_Name.md: filename must be kebab-case markdown',
      'Bad_Name.md: type must be major, minor, or patch',
      'Bad_Name.md: area must be one of app, settings, general',
      'Bad_Name.md: needs at least one line, such as "- Fixed an issue that resulted in …"',
    ])
  })

  test('each line starts with a verb, has no full stop and stays short', () => {
    const long = `Fixed ${'a'.repeat(195)}`
    const { errors } = parseChangeset(
      'x.md',
      note('patch', `- Fix the wake\n- Added a wake.\n- ${long}`),
    )
    assert.equal(errors.length, 3)
    assert.match(errors[0], /"Fix the wake" must start with Added, Fixed, Improved, Changed, Removed/)
    assert.match(errors[1], /"Added a wake\." must not end with a full stop/)
    assert.match(errors[2], /is over 200 characters/)
  })

  test('allows a line of exactly 200 characters', () => {
    const exact = `Fixed ${'a'.repeat(194)}`
    assert.equal(exact.length, 200)
    assert.deepEqual(parseChangeset('x.md', note('patch', `- ${exact}`)).errors, [])
  })

  test('checks sub-points for a full stop and length, but not for a verb', () => {
    const { errors } = parseChangeset(
      'x.md',
      note('patch', `- Added boats, including:\n  - A tug.\n  - ${'b'.repeat(201)}\n  - A skiff`),
    )
    assert.equal(errors.length, 2)
    assert.match(errors[0], /"A tug\." must not end with a full stop/)
    assert.match(errors[1], /is over 200 characters/)
  })

  test('refuses prose that is neither a line nor a sub-point', () => {
    const { errors } = parseChangeset(
      'x.md',
      note('patch', '  - Orphan point\n- Fixed it\n    continued here'),
    )
    assert.deepEqual(errors, [
      'x.md: "Orphan point" is neither a line nor a "  - " sub-point under one',
      'x.md: "continued here" is neither a line nor a "  - " sub-point under one',
    ])
  })
})

describe('pending changesets', () => {
  test('reads direct markdown files, not README.md or released archives', () => {
    const root = tempRoot()
    writeChangeset(root, 'fix-wake.md', note('patch', '- Fixed the wake'))
    writeChangeset(root, 'README.md', '# docs')
    mkdirSync(join(root, '.changeset', 'released', '1.0.0'), { recursive: true })
    writeFileSync(join(root, '.changeset', 'released', '1.0.0', 'old.md'), 'old')

    assert.deepEqual(
      readPendingChangesets({ root }).map((r) => r.changeset?.filename),
      ['fix-wake.md'],
    )
    assert.deepEqual(validatePendingChangesets({ root }), [])
  })

  test('branch-only reads committed, staged, unstaged and untracked changesets', () => {
    const root = tempRoot()
    git(root, ['init', '--quiet', '--initial-branch=main'])
    git(root, ['config', 'user.email', 'tests@example.com'])
    git(root, ['config', 'user.name', 'Tests'])
    writeChangeset(root, 'already-on-main.md', note('patch', '- Fixed something on main'))
    writeChangeset(root, 'edited-on-branch.md', note('patch', '- Fixed something old'))
    git(root, ['add', '.'])
    git(root, ['commit', '--quiet', '-m', 'initial'])
    git(root, ['switch', '--quiet', '-c', 'feature'])

    writeChangeset(root, 'committed-change.md', note('minor', '- Added a committed change'))
    git(root, ['add', '.'])
    git(root, ['commit', '--quiet', '-m', 'add committed changeset'])
    writeChangeset(root, 'staged-change.md', note('patch', '- Fixed a staged change'))
    git(root, ['add', '.changeset/staged-change.md'])
    writeChangeset(root, 'edited-on-branch.md', note('patch', '- Fixed something new'))
    writeChangeset(root, 'untracked-change.md', note('patch', '- Fixed an untracked change'))
    writeChangeset(root, 'README.md', '# docs')
    mkdirSync(join(root, '.changeset', 'released', '1.0.0'), { recursive: true })
    writeFileSync(join(root, '.changeset', 'released', '1.0.0', 'archived.md'), 'old')

    assert.deepEqual(
      readPendingChangesets({ root, branchOnly: true, since: 'main' }).map((r) => r.changeset?.filename),
      ['committed-change.md', 'edited-on-branch.md', 'staged-change.md', 'untracked-change.md'],
    )
  })

  test('branch-only fails when the base ref does not exist', () => {
    const root = tempRoot()
    git(root, ['init', '--quiet', '--initial-branch=main'])
    mkdirSync(join(root, '.changeset'))
    assert.throws(
      () => readPendingChangesets({ root, branchOnly: true, since: 'missing-ref' }),
      /Could not determine branch changesets/,
    )
  })

  test('can require at least one pending changeset', () => {
    const errors = validatePendingChangesets({ root: tempRoot(), requirePending: true })
    assert.equal(errors.length, 1)
    assert.match(errors[0], /^No pending changesets found\./)
  })
})

describe('version bumping', () => {
  test('picks the highest bump type and bumps SemVer', () => {
    assert.equal(getHighestBumpType([{ type: 'patch' }, { type: 'minor' }]), 'minor')
    assert.equal(getHighestBumpType([{ type: 'minor' }, { type: 'major' }, { type: 'patch' }]), 'major')
    assert.equal(getHighestBumpType([{ type: 'patch' }]), 'patch')
    assert.equal(getHighestBumpType([]), null)
    assert.equal(bumpVersion('1.2.3', 'patch'), '1.2.4')
    assert.equal(bumpVersion('1.2.3', 'minor'), '1.3.0')
    assert.equal(bumpVersion('1.2.3', 'major'), '2.0.0')
    assert.throws(() => bumpVersion('one', 'patch'), /non-SemVer/)
  })

  test('previews a release without writing files', () => {
    const root = tempRoot()
    writeChangeset(root, 'add-ferries.md', note('minor', '- Added ferries', 'settings'))
    writeChangeset(root, 'fix-wake.md', note('patch', '- Fixed the wake', 'app'))
    const preview = previewVersionBump({ root, date: '2026-06-03' })
    assert.equal(preview.currentVersion, '1.0.0')
    assert.equal(preview.newVersion, '1.1.0')
    assert.equal(preview.bumpType, 'minor')
    assert.match(preview.changelogEntry ?? '', /^## 1\.1\.0 - 2026-06-03\n/)
    assert.equal(readJson(join(root, 'package.json')).version, '1.0.0')
    assert.equal(existsSync(join(root, 'CHANGELOG.md')), false)
  })

  test('refuses to preview when a pending changeset is invalid', () => {
    const root = tempRoot()
    writeChangeset(root, 'bad.md', note('patch', '- Broke it'))
    assert.throws(() => previewVersionBump({ root }), /Invalid changesets:\nbad\.md/)
  })
})

describe('changelog', () => {
  test('prints headline lines first, then each area in config order, word for word', () => {
    // Given in an order unlike AREAS, to show the config decides.
    const entry = generateChangelogEntry(
      '1.1.0',
      [
        cs('a-general.md', 'general', ['Improved loading speed']),
        cs('b-settings.md', 'settings', [
          line('Fixed multiple issues with settings, including:', ['Lost choices', 'Stuck toggles']),
        ]),
        cs('c-app.md', 'app', ['Added a horn', 'Removed the old wheel']),
        cs('d-app.md', 'app', ['Changed the depth shading']),
        cs('e-headline.md', 'settings', ['Added live ship traffic'], true),
      ],
      { date: '2026-06-03' },
    )
    assert.equal(
      entry,
      [
        '## 1.1.0 - 2026-06-03',
        '',
        '### Headline Changes',
        '',
        '- Added live ship traffic',
        '',
        '### App',
        '',
        '- Added a horn',
        '- Removed the old wheel',
        '- Changed the depth shading',
        '',
        '### Settings',
        '',
        '- Fixed multiple issues with settings, including:',
        '  - Lost choices',
        '  - Stuck toggles',
        '',
        '### General',
        '',
        '- Improved loading speed',
        '',
      ].join('\n'),
    )
  })

  test('has the configured areas and headings', () => {
    assert.deepEqual(AREA_NAMES, ['app', 'settings', 'general'])
    assert.deepEqual(Object.values(AREAS), ['App', 'Settings', 'General'])
  })

  test('dates the entry by the local calendar day, not the UTC one', () => {
    // 23:30 on June 3 in Los Angeles is already June 4 in UTC.
    const savedTz = process.env.TZ
    process.env.TZ = 'America/Los_Angeles'
    mock.timers.enable({ apis: ['Date'], now: new Date(2026, 5, 3, 23, 30) })
    try {
      assert.match(generateChangelogEntry('1.1.0', []), /^## 1\.1\.0 - 2026-06-03\n/)
    } finally {
      mock.timers.reset()
      if (savedTz === undefined) delete process.env.TZ
      else process.env.TZ = savedTz
    }
  })

  const changelog = `${CHANGELOG_HEAD}\n## 1.10.0 - 2026-06-05\n\n### App\n\n- Added a horn, including:\n  - A long blast\n\n## 1.1.0 - 2026-06-04\n\n### General\n\n- Fixed menus\n`

  test('extracts one version section, heading included', () => {
    assert.equal(
      extractChangelogSection(changelog, '1.10.0'),
      '## 1.10.0 - 2026-06-05\n\n### App\n\n- Added a horn, including:\n  - A long blast',
    )
    // 1.1.0 must not match 1.10.0, and the last section runs to the end of the file.
    assert.equal(
      extractChangelogSection(changelog.replace(/\n/g, '\r\n'), '1.1.0'),
      '## 1.1.0 - 2026-06-04\n\n### General\n\n- Fixed menus',
    )
    assert.equal(extractChangelogSection(changelog, '2.0.0'), null)
  })

  test('finds the newest version in a changelog', () => {
    assert.equal(latestChangelogVersion(changelog), '1.10.0')
    assert.equal(latestChangelogVersion(CHANGELOG_HEAD), null)
  })

  test('puts a new entry above the existing versions', () => {
    const root = tempRoot()
    writeFileSync(
      join(root, 'CHANGELOG.md'),
      `${CHANGELOG_HEAD}\n## 1.0.0 - 2026-06-03\n\n- Added it all\n`,
    )
    prependToChangelog('## 1.1.0 - 2026-06-04\n\n### General\n\n- Fixed menus\n', { root })
    assert.equal(
      readFileSync(join(root, 'CHANGELOG.md'), 'utf-8'),
      `${CHANGELOG_HEAD}\n## 1.1.0 - 2026-06-04\n\n### General\n\n- Fixed menus\n\n## 1.0.0 - 2026-06-03\n\n- Added it all\n`,
    )
  })

  test('starts a changelog with the product opening line', () => {
    const root = tempRoot()
    prependToChangelog('## 1.1.0 - 2026-06-04\n', { root })
    assert.match(CHANGELOG_HEAD, /What changed in each release of Example\./)
    assert.equal(
      readFileSync(join(root, 'CHANGELOG.md'), 'utf-8'),
      `${CHANGELOG_HEAD}\n## 1.1.0 - 2026-06-04\n`,
    )
  })
})

describe('consumeChangesetsAndBumpVersion', () => {
  const lockfile = {
    name: 'example',
    version: '1.0.0',
    lockfileVersion: 3,
    packages: { '': { name: 'example', version: '1.0.0' }, 'node_modules/dep': { version: '1.0.0' } },
  }

  test('bumps package.json and package-lock.json, writes the changelog and archives the notes', () => {
    const root = tempRoot()
    writeFileSync(join(root, 'package-lock.json'), json(lockfile))
    writeChangeset(root, 'add-ferries.md', note('minor', '- Added ferries', 'settings'))
    writeChangeset(root, 'fix-wake.md', note('patch', '- Fixed the wake', 'app'))
    writeChangeset(root, 'README.md', '# docs')

    const result = consumeChangesetsAndBumpVersion({ root, date: '2026-06-04' })
    assert.ok(result)
    assert.equal(result.newVersion, '1.1.0')
    assert.equal(readJson(join(root, 'package.json')).version, '1.1.0')

    const lock = readJson(join(root, 'package-lock.json'))
    assert.equal(lock.version, '1.1.0')
    assert.equal(lock.packages[''].version, '1.1.0')
    assert.equal(lock.packages['node_modules/dep'].version, '1.0.0')

    assert.equal(
      readFileSync(join(root, 'CHANGELOG.md'), 'utf-8'),
      `${CHANGELOG_HEAD}\n## 1.1.0 - 2026-06-04\n\n### App\n\n- Fixed the wake\n\n### Settings\n\n- Added ferries\n`,
    )
    assert.deepEqual(readdirSync(join(root, '.changeset', 'released', '1.1.0')).sort(), [
      'add-ferries.md',
      'fix-wake.md',
    ])
    assert.deepEqual(readdirSync(join(root, '.changeset')).sort(), ['README.md', 'released'])
    assert.equal(consumeChangesetsAndBumpVersion({ root }), null)
  })

  test('does nothing with no pending changesets', () => {
    const root = tempRoot()
    assert.equal(consumeChangesetsAndBumpVersion({ root }), null)
    assert.equal(existsSync(join(root, 'CHANGELOG.md')), false)
  })

  test('checks for archive clashes before changing anything', () => {
    const root = tempRoot()
    const pkg = readFileSync(join(root, 'package.json'), 'utf-8')
    writeFileSync(join(root, 'package-lock.json'), json(lockfile))
    writeFileSync(join(root, 'CHANGELOG.md'), CHANGELOG_HEAD)
    writeChangeset(root, 'add-horn.md', note('patch', '- Added a horn'))
    writeChangeset(root, 'fix-release.md', note('patch', '- Fixed the release'))
    mkdirSync(join(root, '.changeset', 'released', '1.0.1'), { recursive: true })
    writeFileSync(join(root, '.changeset', 'released', '1.0.1', 'fix-release.md'), 'old')

    const { changesets } = previewVersionBump({ root })
    assert.throws(
      () => assertCanArchiveChangesets('1.0.1', changesets, { root }),
      /Cannot archive changesets/,
    )
    assert.throws(() => consumeChangesetsAndBumpVersion({ root }), /Cannot archive changesets/)
    assert.equal(readFileSync(join(root, 'package.json'), 'utf-8'), pkg)
    assert.equal(readFileSync(join(root, 'package-lock.json'), 'utf-8'), json(lockfile))
    assert.equal(readFileSync(join(root, 'CHANGELOG.md'), 'utf-8'), CHANGELOG_HEAD)
    assert.equal(existsSync(join(root, '.changeset', 'add-horn.md')), true)
    assert.equal(existsSync(join(root, '.changeset', 'fix-release.md')), true)
    assert.deepEqual(readdirSync(join(root, '.changeset', 'released', '1.0.1')), ['fix-release.md'])
  })
})

/** A copy of the kit with its own release.config.ts, since the template lists no versionFiles. */
async function kitWith(settings: string) {
  const kit = mkdtempSync(join(tmpdir(), 'kit-config-'))
  tempDirs.push(kit)
  cpSync(join(import.meta.dirname, '../assets/scripts'), join(kit, 'scripts'), { recursive: true })
  writeFileSync(join(kit, 'package.json'), json({ type: 'module' }))
  writeFileSync(
    join(kit, 'release.config.ts'),
    `export default { product: 'Manifested', areas: { general: 'General' }, ${settings} }\n`,
  )
  const lib = (await import(
    pathToFileURL(join(kit, 'scripts/lib/changesets.ts')).href
  )) as typeof import('../assets/scripts/lib/changesets.ts')
  const deploy = (await import(
    pathToFileURL(join(kit, 'scripts/lib/deploy.ts')).href
  )) as typeof import('../assets/scripts/lib/deploy.ts')
  return { ...lib, TAG_DEPLOYS: deploy.TAG_DEPLOYS }
}

describe('versionFiles', () => {
  test('follow package.json, keep their other keys and are left alone when missing', async () => {
    const custom = await kitWith("versionFiles: ['app/manifest.json', 'missing.json']")
    const root = tempRoot()
    mkdirSync(join(root, 'app'))
    writeFileSync(join(root, 'app', 'manifest.json'), json({ name: 'App', version: '1.0.0' }))
    writeChangeset(root, 'fix-wake.md', note('patch', '- Fixed the wake'))

    assert.ok(custom.RELEASE_FILES.includes('app/manifest.json'))
    assert.match(custom.CHANGELOG_HEAD, /What changed in each release of Manifested\./)
    assert.equal(custom.consumeChangesetsAndBumpVersion({ root })?.newVersion, '1.0.1')
    assert.deepEqual(readJson(join(root, 'app', 'manifest.json')), { name: 'App', version: '1.0.1' })
    assert.equal(existsSync(join(root, 'missing.json')), false)
    assert.equal(custom.TAG_DEPLOYS, false)
  })

  test('change only the version, keeping tabs, spacing and short arrays as they were', async () => {
    const custom = await kitWith("versionFiles: ['manifest.json']")
    const root = tempRoot()
    const pkg =
      '{\n\t"name": "example",\n\t"version": "1.0.0",\n\t"files": ["dist"],\n\t"engines": { "node": ">=22" }\n}'
    const lock =
      '{\n    "name": "example",\n    "version": "1.0.0",\n    "lockfileVersion": 3,\n    "packages": {\n        "": { "name": "example", "version": "1.0.0" },\n        "node_modules/dep": { "version": "1.0.0" }\n    }\n}\n'
    const manifest =
      '{ "dependencies": { "x": { "version": "9.9.9" } }, "version": "1.0.0", "note": "a \\"version\\": \\"1.0.0\\"" }\n'
    writeFileSync(join(root, 'package.json'), pkg)
    writeFileSync(join(root, 'package-lock.json'), lock)
    writeFileSync(join(root, 'manifest.json'), manifest)
    writeChangeset(root, 'add-horn.md', note('minor', '- Added a horn'))

    assert.equal(custom.consumeChangesetsAndBumpVersion({ root })?.newVersion, '1.1.0')
    assert.equal(readFileSync(join(root, 'package.json'), 'utf-8'), pkg.replace('"1.0.0"', '"1.1.0"'))
    assert.equal(
      readFileSync(join(root, 'package-lock.json'), 'utf-8'),
      lock
        .replace('"version": "1.0.0"', '"version": "1.1.0"')
        .replace('"example", "version": "1.0.0"', '"example", "version": "1.1.0"'),
    )
    assert.equal(
      readFileSync(join(root, 'manifest.json'), 'utf-8'),
      manifest.replace('"version": "1.0.0", "note"', '"version": "1.1.0", "note"'),
    )
  })

  test('bump a Cargo workspace and only its own crates in Cargo.lock', async () => {
    const custom = await kitWith("versionFiles: ['Cargo.toml', 'crates/tool/Cargo.toml', 'Cargo.lock']")
    const root = tempRoot()
    const cargo =
      '[workspace]\nmembers = ["crates/engine"]\n\n[workspace.package]\nversion = "1.0.0"\nedition = "2021"\n\n[workspace.dependencies]\nserde = { version = "1.0.0" }\n'
    const tool =
      '[package]\nname = "tool"\nversion = "1.0.0" # kept in step\n\n[dependencies]\nlog = "1.0.0"\n'
    const lock = [
      '# This file is automatically @generated by Cargo.',
      'version = 4',
      '',
      '[[package]]',
      'name = "engine"',
      'version = "1.0.0"',
      'dependencies = [',
      ' "serde",',
      ']',
      '',
      '[[package]]',
      'name = "serde"',
      'version = "1.0.0"',
      'source = "registry+https://github.com/rust-lang/crates.io-index"',
      '',
      '[[package]]',
      'name = "tool"',
      'version = "1.0.0"',
      '',
    ].join('\n')
    writeFileSync(join(root, 'Cargo.toml'), cargo)
    mkdirSync(join(root, 'crates', 'tool'), { recursive: true })
    writeFileSync(join(root, 'crates', 'tool', 'Cargo.toml'), tool)
    writeFileSync(join(root, 'Cargo.lock'), lock)
    writeChangeset(root, 'fix-wake.md', note('patch', '- Fixed the wake'))

    assert.equal(custom.consumeChangesetsAndBumpVersion({ root })?.newVersion, '1.0.1')
    assert.equal(
      readFileSync(join(root, 'Cargo.toml'), 'utf-8'),
      cargo.replace('[workspace.package]\nversion = "1.0.0"', '[workspace.package]\nversion = "1.0.1"'),
    )
    assert.equal(
      readFileSync(join(root, 'crates', 'tool', 'Cargo.toml'), 'utf-8'),
      tool.replace('version = "1.0.0" #', 'version = "1.0.1" #'),
    )
    assert.equal(
      readFileSync(join(root, 'Cargo.lock'), 'utf-8'),
      lock
        .replace('name = "engine"\nversion = "1.0.0"', 'name = "engine"\nversion = "1.0.1"')
        .replace('name = "tool"\nversion = "1.0.0"', 'name = "tool"\nversion = "1.0.1"'),
    )
  })

  test('refuse a version file that is behind, before changing anything', async () => {
    const custom = await kitWith("versionFiles: ['app.json', 'Cargo.toml']")
    const root = tempRoot()
    const pkg = readFileSync(join(root, 'package.json'), 'utf-8')
    writeFileSync(join(root, 'app.json'), json({ version: '1.0.0' }))
    writeFileSync(join(root, 'Cargo.toml'), '[package]\nname = "app"\nversion = "0.9.0"\n')
    writeChangeset(root, 'fix-wake.md', note('patch', '- Fixed the wake'))

    assert.throws(
      () => custom.consumeChangesetsAndBumpVersion({ root }),
      /versionFiles: Cargo\.toml: version is 0\.9\.0, expected 1\.0\.0/,
    )
    assert.equal(readFileSync(join(root, 'package.json'), 'utf-8'), pkg)
    assert.deepEqual(readJson(join(root, 'app.json')), { version: '1.0.0' })
    assert.equal(existsSync(join(root, 'CHANGELOG.md')), false)
    assert.equal(existsSync(join(root, '.changeset', 'fix-wake.md')), true)
  })

  test('refuse a file type the kit cannot bump', async () => {
    const custom = await kitWith("versionFiles: ['VERSION']")
    const root = tempRoot()
    writeFileSync(join(root, 'VERSION'), '1.0.0\n')
    writeChangeset(root, 'fix-wake.md', note('patch', '- Fixed the wake'))
    assert.throws(
      () => custom.consumeChangesetsAndBumpVersion({ root }),
      /versionFiles: VERSION: is not a JSON file/,
    )
  })
})

describe('tagDeploys', () => {
  test('marks a repo whose own workflow deploys from the tag', async () => {
    assert.equal((await kitWith('tagDeploys: true')).TAG_DEPLOYS, true)
  })
})

describe('changesets CLI', () => {
  const run = (root: string, ...args: string[]) =>
    spawnSync(
      process.execPath,
      [join(import.meta.dirname, '../assets/scripts/changesets.ts'), ...args],
      {
        cwd: root,
        stdio: 'pipe',
        encoding: 'utf-8',
      },
    )

  test('validates and previews under plain Node', () => {
    const root = tempRoot()
    writeChangeset(root, 'fix-wake.md', note('patch', '- Fixed the wake'))
    const valid = run(root, 'validate')
    assert.equal(valid.status, 0, valid.stderr)
    assert.match(valid.stdout, /Changesets are valid\./)
    const status = run(root, 'status')
    assert.equal(status.status, 0, status.stderr)
    assert.match(status.stdout, /Version bump: 1\.0\.0 -> 1\.0\.1 \(patch\)/)

    writeChangeset(root, 'bad.md', note('patch', '- Broke it'))
    const invalid = run(root, 'validate')
    assert.equal(invalid.status, 1)
    assert.match(invalid.stderr, /bad\.md: "Broke it" must start with/)
  })
})

describe('createChangesetFile', () => {
  test('writes a changeset that reads back, sub-points and headline included', () => {
    const root = tempRoot()
    const lines = [line('Fixed multiple issues with the app, including:', ['Losing the wheel'])]
    const path = createChangesetFile(
      {
        filename: 'fix-app.md',
        type: 'patch',
        area: 'app',
        headline: true,
        lines: ['  Fixed the horn  ', ...lines],
      },
      { root },
    )
    assert.equal(path, join(root, '.changeset', 'fix-app.md'))
    assert.equal(
      readFileSync(path, 'utf-8'),
      '---\ntype: patch\narea: app\nheadline: true\n---\n\n- Fixed the horn\n- Fixed multiple issues with the app, including:\n  - Losing the wheel\n',
    )
    assert.deepEqual(validatePendingChangesets({ root }), [])
    const [{ changeset }] = readPendingChangesets({ root })
    assert.deepEqual(changeset?.lines, [line('Fixed the horn'), ...lines])
    assert.equal(changeset?.headline, true)
  })

  test('refuses a bad changeset or one that already exists', () => {
    const root = tempRoot()
    const input = { filename: 'x.md', type: 'patch', area: 'general', lines: ['Fixed it once'] }
    assert.throws(
      () => createChangesetFile({ ...input, type: 'feature' }, { root }),
      /Invalid changeset/,
    )
    assert.throws(
      () => createChangesetFile({ ...input, area: 'kitchen' }, { root }),
      /area must be one of/,
    )
    assert.throws(
      () => createChangesetFile({ ...input, filename: '../x.md' }, { root }),
      /kebab-case markdown/,
    )
    createChangesetFile(input, { root })
    assert.throws(() => createChangesetFile(input, { root }), /already exists/)
  })
})
