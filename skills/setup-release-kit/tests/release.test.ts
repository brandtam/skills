import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { consumeChangesetsAndBumpVersion } from '../assets/scripts/lib/changesets.ts'
import { mainProblem } from '../assets/scripts/lib/git.ts'
import {
  latestReleaseCommit,
  pendingChangesetsAt,
  planReleaseTag,
  readReleaseCommit,
  verifyTag,
  verifyTagForDeploy,
} from '../assets/scripts/lib/release.ts'

const SCRIPTS = join(import.meta.dirname, '../assets/scripts')
const RELEASE = join(SCRIPTS, 'release.ts')
const RELEASE_TAG = join(SCRIPTS, 'release-tag.ts')
const RELEASE_NOTES = join(SCRIPTS, 'release-notes.ts')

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
  delete process.env.GITHUB_REF_NAME
  process.env.GIT_CONFIG_GLOBAL = '/dev/null'
  process.env.GIT_CONFIG_NOSYSTEM = '1'
})
after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

function git(cwd: string, ...args: string[]) {
  const result = spawnSync('git', args, { cwd, stdio: 'pipe', encoding: 'utf-8' })
  if (result.status !== 0) throw new Error(result.stderr || `git ${args.join(' ')} failed`)
  return result.stdout.trim()
}

function runScript(script: string, cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [script, ...args], { cwd, stdio: 'pipe', encoding: 'utf-8' })
}

function configure(repo: string) {
  git(repo, 'config', 'user.email', 'release-tests@example.com')
  git(repo, 'config', 'user.name', 'Release Tests')
}

/** A bare origin with two clones, holding version 0.1.0 and no release yet. */
function createRepo() {
  const base = mkdtempSync(join(tmpdir(), 'kit-release-'))
  tempDirs.push(base)
  const origin = join(base, 'origin.git')
  const local = join(base, 'local')
  const peer = join(base, 'peer')

  git(base, 'init', '--quiet', '--bare', '--initial-branch=main', origin)
  git(base, 'clone', '--quiet', origin, local)
  configure(local)
  const pkg = { name: 'kit-test', version: '0.1.0' }
  writeFileSync(join(local, 'package.json'), json({ ...pkg, private: true }))
  writeFileSync(
    join(local, 'package-lock.json'),
    json({ ...pkg, lockfileVersion: 3, packages: { '': pkg } }),
  )
  git(local, 'add', '.')
  git(local, 'commit', '--quiet', '-m', 'initial')
  git(local, 'push', '--quiet', '-u', 'origin', 'main')
  git(base, 'clone', '--quiet', origin, peer)
  configure(peer)
  return { origin, local, peer }
}

const changeset = (body: string, type = 'patch', area = 'app') =>
  `---\ntype: ${type}\narea: ${area}\n---\n\n${body}\n`

function writeChangeset(repo: string, name: string, content: string) {
  mkdirSync(join(repo, '.changeset'), { recursive: true })
  writeFileSync(join(repo, '.changeset', `${name}.md`), content)
}

function commitAll(repo: string, message: string) {
  git(repo, 'add', '--all')
  git(repo, 'commit', '--quiet', '-m', message)
}

/** Merges a branch into main with a merge commit, as a PR does, and pushes. Returns the merge. */
function mergeToMain(repo: string, branch: string) {
  git(repo, 'switch', '--quiet', 'main')
  git(repo, 'merge', '--quiet', '--no-ff', '-m', `Merge ${branch}`, branch)
  git(repo, 'push', '--quiet', 'origin', 'main')
  return git(repo, 'rev-parse', 'HEAD')
}

function startBranch(repo: string, branch: string) {
  git(repo, 'switch', '--quiet', 'main')
  git(repo, 'pull', '--quiet', '--ff-only')
  git(repo, 'switch', '--quiet', '-c', branch)
}

function mergeFeature(repo: string, name: string, content = changeset(`- Added ${name}`)) {
  startBranch(repo, `feature/${name}`)
  writeFileSync(join(repo, `${name}.txt`), 'code\n')
  writeChangeset(repo, name, content)
  commitAll(repo, `feat: ${name}`)
  return mergeToMain(repo, `feature/${name}`)
}

/** What `npm run release -- --yes` and merging its PR do. `edit` hand-edits before committing. */
function mergeRelease(repo: string, edit?: () => void) {
  startBranch(repo, 'release/next')
  const result = consumeChangesetsAndBumpVersion({ root: repo, date: '2026-12-16' })
  assert.ok(result)
  edit?.()
  commitAll(repo, `chore(release): v${result.newVersion}`)
  const merge = mergeToMain(repo, 'release/next')
  git(repo, 'branch', '--quiet', '-d', 'release/next')
  return merge
}

const NOTES_020 = [
  '## 0.2.0 - 2026-12-16',
  '',
  '### App',
  '',
  '- Added a tug, including:',
  '  - A towing bitt',
  '  - A deeper horn',
].join('\n')

/** A repo whose main carries the v0.2.0 release merge, untagged. */
function releasedRepo() {
  const repo = createRepo()
  mergeFeature(
    repo.local,
    'add-tug',
    changeset('- Added a tug, including:\n  - A towing bitt\n  - A deeper horn', 'minor', 'app'),
  )
  const release = mergeRelease(repo.local)
  return { ...repo, release }
}

const tag = (repo: string, name: string, commit = 'HEAD') =>
  git(repo, 'tag', '-a', name, '-m', name, commit)
const localTags = (repo: string) => git(repo, 'tag', '--list')
const originTags = (repo: string) => git(repo, 'ls-remote', '--tags', 'origin')

describe('release commit', () => {
  test('is the first-parent merge of the release PR', () => {
    const { local, release } = releasedRepo()
    const plan = planReleaseTag(local)
    assert.equal(plan.commit, release)
    assert.equal(git(local, 'rev-list', '--parents', '-n', '1', plan.commit).split(' ').length, 3)
    assert.equal(plan.version, '0.2.0')
    assert.equal(plan.tag, 'v0.2.0')
    assert.equal(plan.notes, NOTES_020)
    assert.equal(plan.laterCommits, 0)
    assert.equal(latestReleaseCommit(local), release)
    assert.deepEqual(readReleaseCommit(local, release), {
      commit: release,
      version: '0.2.0',
      tag: 'v0.2.0',
      notes: NOTES_020,
    })
  })

  test('is not blocked by a feature merged afterwards with a pending changeset', () => {
    const { local, release } = releasedRepo()
    mergeFeature(local, 'add-buoy')

    assert.deepEqual(pendingChangesetsAt(local, 'origin/main'), ['add-buoy.md'])
    assert.deepEqual(pendingChangesetsAt(local, release), [])
    const plan = planReleaseTag(local)
    assert.equal(plan.commit, release)
    assert.equal(plan.tag, 'v0.2.0')
    assert.equal(plan.laterCommits, 1)
  })

  test('leaves a changeset merged while the release PR was open for the next release', () => {
    const { local, peer } = createRepo()
    mergeFeature(local, 'add-tug')
    startBranch(local, 'release/v0.1.1')
    consumeChangesetsAndBumpVersion({ root: local })
    commitAll(local, 'chore(release): v0.1.1')
    mergeFeature(peer, 'add-buoy')
    git(local, 'switch', '--quiet', 'main')
    git(local, 'pull', '--quiet', '--ff-only')
    const release = mergeToMain(local, 'release/v0.1.1')

    assert.deepEqual(pendingChangesetsAt(local, release), ['add-buoy.md'])
    const plan = planReleaseTag(local)
    assert.equal(plan.commit, release)
    assert.equal(plan.tag, 'v0.1.1')
  })

  test('is refused when the release branch still has a pending changeset', () => {
    const { local } = createRepo()
    mergeFeature(local, 'add-tug')
    const release = mergeRelease(local, () =>
      writeChangeset(local, 'stray', changeset('- Fixed a stray')),
    )
    assert.throws(() => readReleaseCommit(local, release), /leaves changesets pending \(stray\.md\)/)
  })

  test('works with a squash-merged release PR', () => {
    const { local } = createRepo()
    mergeFeature(local, 'add-tug')
    startBranch(local, 'release/squash')
    consumeChangesetsAndBumpVersion({ root: local, date: '2026-12-16' })
    commitAll(local, 'chore(release): v0.1.1')
    git(local, 'switch', '--quiet', 'main')
    git(local, 'merge', '--quiet', '--squash', 'release/squash')
    git(local, 'commit', '--quiet', '-m', 'chore(release): v0.1.1 (#2)')
    git(local, 'push', '--quiet', 'origin', 'main')

    const plan = planReleaseTag(local)
    assert.equal(plan.commit, git(local, 'rev-parse', 'HEAD'))
    assert.equal(plan.tag, 'v0.1.1')
  })

  test('does not exist before the first release', () => {
    const { local } = createRepo()
    mergeFeature(local, 'add-tug')
    assert.equal(latestReleaseCommit(local), null)
    assert.throws(() => planReleaseTag(local), /main has no release yet/)
  })

  test('is refused once its tag exists on origin, even if not fetched here', () => {
    const { local, peer } = releasedRepo()
    git(peer, 'pull', '--quiet', '--ff-only')
    tag(peer, 'v0.2.0')
    git(peer, 'push', '--quiet', 'origin', 'v0.2.0')

    assert.equal(localTags(local), '')
    assert.throws(() => planReleaseTag(local), /v0\.2\.0 already exists, and tags never move/)
  })

  test('stays on the release merge when a later commit only edits CHANGELOG.md', () => {
    const { local, release } = releasedRepo()
    startBranch(local, 'docs/changelog-intro')
    const path = join(local, 'CHANGELOG.md')
    writeFileSync(path, readFileSync(path, 'utf-8').replace('What changed', 'What is new'))
    commitAll(local, 'docs: reword the changelog intro')
    mergeToMain(local, 'docs/changelog-intro')

    assert.equal(planReleaseTag(local).commit, release)
  })
})

describe('mainProblem', () => {
  test('is null on a clean main that matches origin, and explains each other state', () => {
    const { local, peer } = createRepo()
    assert.equal(mainProblem(local), null)

    git(local, 'switch', '--quiet', '-c', 'feature/x')
    assert.match(mainProblem(local) ?? '', /run this from 'main', not 'feature\/x'/)
    git(local, 'switch', '--quiet', 'main')

    writeFileSync(join(local, 'dirty.txt'), 'x\n')
    assert.match(mainProblem(local) ?? '', /working tree is not clean/)

    commitAll(local, 'unpushed')
    assert.match(mainProblem(local) ?? '', /1 commit\(s\) not on origin\/main/)

    writeFileSync(join(peer, 'remote.txt'), 'x\n')
    commitAll(peer, 'remote')
    git(peer, 'push', '--quiet', 'origin', 'main')
    git(local, 'fetch', '--quiet', 'origin')
    assert.match(mainProblem(local) ?? '', /1 commit\(s\) behind origin\/main/)
  })
})

describe('release-tag CLI', () => {
  test('dry run shows the tag and notes and creates nothing', () => {
    const { local, release } = releasedRepo()
    mergeFeature(local, 'add-buoy')

    const result = runScript(RELEASE_TAG, local)
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, new RegExp(`v0\\.2\\.0 → ${release.slice(0, 7)} Merge release/next`))
    assert.match(result.stdout, /1 later merge\(s\) on main are not part of v0\.2\.0/)
    assert.ok(result.stdout.includes(NOTES_020))
    assert.match(result.stdout, /Dry run\./)
    assert.equal(localTags(local), '')
    assert.equal(originTags(local), '')
  })

  test('--yes pushes an annotated tag on the release merge commit', () => {
    const { local, origin, release } = releasedRepo()
    mergeFeature(local, 'add-buoy')

    const result = runScript(RELEASE_TAG, local, '--yes')
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /Pushed v0\.2\.0/)
    assert.equal(git(origin, 'cat-file', '-t', 'refs/tags/v0.2.0'), 'tag')
    assert.equal(git(origin, 'rev-parse', 'v0.2.0^{commit}'), release)

    const again = runScript(RELEASE_TAG, local, '--yes')
    assert.equal(again.status, 1)
    assert.match(again.stderr, /v0\.2\.0 already exists/)
  })

  test('can be run again after the tag push fails', () => {
    const { local, origin } = releasedRepo()
    const hook = join(origin, 'hooks', 'pre-receive')
    writeFileSync(
      hook,
      '#!/bin/sh\nwhile read old new ref; do case "$ref" in refs/tags/*) exit 1;; esac; done\n',
    )
    chmodSync(hook, 0o755)
    assert.equal(runScript(RELEASE_TAG, local, '--yes').status, 1)
    assert.equal(originTags(local), '')

    rmSync(hook)
    const retry = runScript(RELEASE_TAG, local, '--yes')
    assert.equal(retry.status, 0, retry.stderr)
  })

  test('refuses off main, with a dirty tree, and ahead of or behind origin', () => {
    const { local, peer } = releasedRepo()
    const refuses = (pattern: RegExp) => {
      const result = runScript(RELEASE_TAG, local, '--yes')
      assert.equal(result.status, 1, result.stdout)
      assert.match(result.stderr, pattern)
      assert.equal(localTags(local), '')
      assert.equal(originTags(local), '')
    }

    git(local, 'switch', '--quiet', '-c', 'feature/x')
    refuses(/run this from 'main', not 'feature\/x'/)
    git(local, 'switch', '--quiet', 'main')

    writeFileSync(join(local, 'dirty.txt'), 'x\n')
    refuses(/working tree is not clean/)

    commitAll(local, 'unpushed')
    refuses(/1 commit\(s\) not on origin\/main/)
    git(local, 'reset', '--quiet', '--hard', 'HEAD^')

    // The script fetches first, so a push from elsewhere is noticed.
    git(peer, 'pull', '--quiet', '--ff-only')
    writeFileSync(join(peer, 'remote.txt'), 'x\n')
    commitAll(peer, 'remote')
    git(peer, 'push', '--quiet', 'origin', 'main')
    refuses(/1 commit\(s\) behind origin\/main/)
  })

  test('refuses when there is no release', () => {
    const { local } = createRepo()
    const result = runScript(RELEASE_TAG, local)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /release:tag: main has no release yet/)
  })
})

describe('release CLI', () => {
  const state = (repo: string) => ({
    head: git(repo, 'rev-parse', 'HEAD'),
    branch: git(repo, 'rev-parse', '--abbrev-ref', 'HEAD'),
    branches: git(repo, 'branch', '--list', '--format=%(refname)'),
    remote: git(repo, 'ls-remote', 'origin'),
    status: git(repo, 'status', '--porcelain', '--untracked-files=all'),
    pkg: readFileSync(join(repo, 'package.json'), 'utf-8'),
    lock: readFileSync(join(repo, 'package-lock.json'), 'utf-8'),
    changelog: existsSync(join(repo, 'CHANGELOG.md')),
  })

  test('dry run previews the version and changes nothing', () => {
    const { local } = createRepo()
    mergeFeature(local, 'add-ferries', changeset('- Added ferries', 'minor', 'settings'))
    const before = state(local)

    const result = runScript(RELEASE, local)
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /\[minor\/settings\] add-ferries\.md/)
    assert.match(result.stdout, /Version: 0\.1\.0 → 0\.2\.0 \(minor\)/)
    assert.match(result.stdout, /Version files: package\.json, package-lock\.json\n/)
    assert.match(result.stdout, /## 0\.2\.0 - \d{4}-\d\d-\d\d\n\n### Settings\n\n- Added ferries/)
    assert.match(result.stdout, /Dry run\..*release\/v0\.2\.0 PR/)
    assert.deepEqual(state(local), before)
    assert.equal(existsSync(join(local, '.changeset', 'add-ferries.md')), true)
  })

  test('says there is nothing to release with no changesets', () => {
    const { local } = createRepo()
    const before = state(local)
    const result = runScript(RELEASE, local)
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /nothing to release/)
    assert.deepEqual(state(local), before)
  })

  test('refuses off main', () => {
    const { local } = createRepo()
    git(local, 'switch', '--quiet', '-c', 'feature/x')
    const result = runScript(RELEASE, local)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /release: run this from 'main', not 'feature\/x'/)
  })
})

describe('tag verification', () => {
  test('passes for an annotated tag at HEAD on the newest release', () => {
    const { local, release } = releasedRepo()
    tag(local, 'v0.2.0')
    assert.deepEqual(verifyTagForDeploy(local, 'v0.2.0'), {
      commit: release,
      version: '0.2.0',
      tag: 'v0.2.0',
      notes: NOTES_020,
    })
  })

  test('still passes when only features have merged since', () => {
    const { local } = releasedRepo()
    tag(local, 'v0.2.0')
    mergeFeature(local, 'add-buoy')
    git(local, 'switch', '--quiet', '--detach', 'v0.2.0')
    assert.equal(verifyTagForDeploy(local, 'v0.2.0').version, '0.2.0')
  })

  test('rejects a lightweight tag for deploy', () => {
    const { local } = releasedRepo()
    git(local, 'tag', 'v0.2.0')
    assert.throws(() => verifyTagForDeploy(local, 'v0.2.0'), /v0\.2\.0 must be an annotated tag/)
  })

  test('rejects a stale tag for deploy but still gives its notes', () => {
    const { local, peer, release } = releasedRepo()
    tag(local, 'v0.2.0')
    git(peer, 'pull', '--quiet', '--ff-only')
    mergeFeature(peer, 'add-buoy')
    mergeRelease(peer)
    git(local, 'fetch', '--quiet', 'origin')
    git(local, 'switch', '--quiet', '--detach', 'v0.2.0')

    assert.throws(() => verifyTagForDeploy(local, 'v0.2.0'), /this deploy is stale/)
    const notes = verifyTag(local, 'v0.2.0')
    assert.equal(notes.commit, release)
    assert.equal(notes.notes, NOTES_020)

    const verify = runScript(RELEASE_NOTES, local, 'verify', 'v0.2.0')
    assert.equal(verify.status, 1)
    assert.match(verify.stderr, /release-notes: v0\.2\.0 is not the newest release.*stale/)
    const printed = runScript(RELEASE_NOTES, local, 'notes', 'v0.2.0')
    assert.equal(printed.status, 0, printed.stderr)
    assert.equal(printed.stdout, `${NOTES_020}\n`)
  })

  test('rejects a CHANGELOG.md section edited by hand', () => {
    const { local } = createRepo()
    mergeFeature(local, 'add-tug', changeset('- Added a tug'))
    mergeRelease(local, () => {
      const path = join(local, 'CHANGELOG.md')
      writeFileSync(path, readFileSync(path, 'utf-8').replace('Added a tug', 'Added a mighty tug'))
    })
    const expected = /differs from the notes in \.changeset\/released\/0\.1\.1/
    assert.throws(() => planReleaseTag(local), expected)
    tag(local, 'v0.1.1')
    assert.throws(() => verifyTagForDeploy(local, 'v0.1.1'), expected)
  })

  test('still passes when an area was renamed or retired after its notes were written', () => {
    const { local } = createRepo()
    mergeFeature(local, 'add-tug', changeset('- Added a tug'))
    mergeRelease(local, () => {
      const note = join(local, '.changeset/released/0.1.1/add-tug.md')
      writeFileSync(note, readFileSync(note, 'utf-8').replace('area: app', 'area: retired'))
      const log = join(local, 'CHANGELOG.md')
      writeFileSync(log, readFileSync(log, 'utf-8').replace('### App', '### Retired'))
    })
    assert.equal(planReleaseTag(local).version, '0.1.1')
    tag(local, 'v0.1.1')
    assert.equal(
      verifyTagForDeploy(local, 'v0.1.1').notes,
      '## 0.1.1 - 2026-12-16\n\n### Retired\n\n- Added a tug',
    )
  })

  test('rejects a tag that does not match the version, the checkout or the format', () => {
    const { local } = releasedRepo()
    tag(local, 'v9.9.9')
    assert.throws(
      () => verifyTagForDeploy(local, 'v9.9.9'),
      /v9\.9\.9 does not match package\.json's 0\.2\.0/,
    )
    tag(local, 'v0.2.0', 'HEAD^')
    assert.throws(() => verifyTag(local, 'v0.2.0'), /does not point at the checked-out commit/)
    assert.throws(() => verifyTag(local, 'v0.3.0'), /v0\.3\.0 is not in this checkout/)
    assert.throws(() => verifyTag(local, '0.2.0'), /is not a vX\.Y\.Z release tag/)
  })

  test('release-notes CLI verifies the newest tag, reading GITHUB_REF_NAME without a tag', () => {
    const { local } = releasedRepo()
    tag(local, 'v0.2.0')
    const result = runScript(RELEASE_NOTES, local, 'verify', 'v0.2.0')
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stderr, /v0\.2\.0 is the newest release on main/)

    const fromEnv = spawnSync(process.execPath, [RELEASE_NOTES, 'notes'], {
      cwd: local,
      encoding: 'utf-8',
      env: { ...process.env, GITHUB_REF_NAME: 'v0.2.0' },
    })
    assert.equal(fromEnv.status, 0, fromEnv.stderr)
    assert.equal(fromEnv.stdout, `${NOTES_020}\n`)

    const unknown = runScript(RELEASE_NOTES, local, 'publish', 'v0.2.0')
    assert.equal(unknown.status, 1)
    assert.match(unknown.stderr, /Expected `verify <tag>` or `notes <tag>`/)
  })
})
