import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import {
  OUTPUT_DIR,
  TARGETS,
  deployTarget,
  expectedWorkerConfig,
  isTarget,
  verifyAccount,
  verifyBuildOutput,
} from '../assets/scripts/lib/deploy.ts'

const SCRIPTS = join(import.meta.dirname, '../assets/scripts')

const tempDirs: string[] = []
after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'kit-deploy-'))
  tempDirs.push(dir)
  return dir
}

const staging = {
  name: 'example-staging',
  domains: ['staging.example.com'],
  workersDev: true,
  previewUrls: false,
}
const production = {
  name: 'example',
  domains: ['example.com'],
  workersDev: true,
  previewUrls: false,
}

describe('deploy targets', () => {
  test('come from release.config.ts', () => {
    assert.deepEqual(TARGETS, ['staging', 'production'])
    assert.equal(isTarget('production'), true)
    assert.equal(isTarget('development'), false)
    assert.deepEqual(expectedWorkerConfig('staging'), staging)
    assert.deepEqual(expectedWorkerConfig('production'), production)
  })

  test('expect workers.dev on and the shared assets folder unless a target says otherwise', () => {
    assert.equal(expectedWorkerConfig('staging').workersDev, true)
    assert.equal(deployTarget('staging').assets, 'dist')
  })

  test('are never guessed', () => {
    assert.throws(() => expectedWorkerConfig('development'), /has no deploy target "development"/)
    assert.throws(() => verifyBuildOutput('development', built()), /has no deploy target "development"/)
  })

  test('can turn workers.dev off and publish their own assets folder', async () => {
    // The template sets neither, so run a copy of the kit with its own config.
    const kit = tempDir()
    cpSync(SCRIPTS, join(kit, 'scripts'), { recursive: true })
    write(kit, 'package.json', JSON.stringify({ type: 'module' }))
    write(
      kit,
      'release.config.ts',
      "export default { product: 'P', areas: { general: 'General' }, deploy: { accountSubdomain: 'a', assets: 'dist', targets: { docs: { worker: 'docs', domains: ['docs.example.com'], assets: 'site', workersDev: false } } } }\n",
    )
    const custom = (await import(
      pathToFileURL(join(kit, 'scripts/lib/deploy.ts')).href
    )) as typeof import('../assets/scripts/lib/deploy.ts')

    assert.deepEqual(custom.TARGETS, ['docs'])
    assert.equal(custom.deployTarget('docs').assets, 'site')
    assert.equal(custom.expectedWorkerConfig('docs').workersDev, false)

    const config = { ...custom.expectedWorkerConfig('docs') }
    const root = built(config)
    assert.deepEqual(custom.verifyBuildOutput('docs', root), [])
    // The caching rules to compare against are the target's own, not the shared folder's.
    write(root, 'site/_headers', '/*\n  Cache-Control: no-store\n')
    assert.deepEqual(custom.verifyBuildOutput('docs', root), [
      'docs: the caching rules in _headers did not make it into the package',
    ])
  })
})

describe('deploy CLI', () => {
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [join(SCRIPTS, 'deploy.ts'), ...args], {
      cwd: tempDir(),
      stdio: 'pipe',
      encoding: 'utf-8',
    })

  test('asks for a site build when the assets folder is missing', () => {
    for (const args of [['check'], ['production', '--yes']]) {
      const result = run(...args)
      assert.equal(result.status, 1)
      assert.match(result.stderr, /deploy: dist\/ is missing\. Build the site first\./)
    }
  })

  test('refuses an unknown action', () => {
    const result = run('development')
    assert.equal(result.status, 1)
    assert.match(result.stderr, /deploy: expected check, staging or production/)
  })
})

const HEADERS = '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n'

function write(root: string, path: string, content: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), content)
}

/** A project root holding a correct staging dry-run output. */
function built(config: object = staging) {
  const root = tempDir()
  write(
    root,
    `${OUTPUT_DIR}/worker.config.json`,
    JSON.stringify({ compatibilityDate: '2026-12-15', ...config }),
  )
  write(root, `${OUTPUT_DIR}/assets/index.html`, '<!doctype html>')
  write(root, `${OUTPUT_DIR}/assets/_headers`, HEADERS)
  write(root, 'dist/_headers', HEADERS)
  return root
}

describe('verifyBuildOutput', () => {
  test('passes a correct output for each target', () => {
    assert.deepEqual(verifyBuildOutput('staging', built()), [])
    assert.deepEqual(verifyBuildOutput('production', built(production)), [])
  })

  test('asks for the dry run when there is no output', () => {
    const root = built()
    rmSync(join(root, OUTPUT_DIR), { recursive: true })
    const errors = verifyBuildOutput('staging', root)
    assert.equal(errors.length, 1)
    assert.match(errors[0], /worker\.config\.json is missing/)
  })

  test('rejects output built for the other target', () => {
    const errors = verifyBuildOutput('staging', built(production))
    assert.equal(errors.length, 2)
    assert.match(errors[0], /staging: name is "example", expected "example-staging"/)
    assert.match(errors[1], /staging: domains is \["example\.com"\]/)
    assert.equal(verifyBuildOutput('production', built(staging)).length, 2)
  })

  test('rejects preview URLs or a missing setting', () => {
    const { workersDev: _, ...rest } = staging
    const errors = verifyBuildOutput('staging', built({ ...rest, previewUrls: true }))
    assert.equal(errors.length, 2)
    assert.match(errors[0], /workersDev is undefined, expected true/)
    assert.match(errors[1], /previewUrls is true, expected false/)
  })

  test('rejects Worker code next to the assets', () => {
    const root = built()
    write(root, `${OUTPUT_DIR}/index.js`, 'export default {}')
    assert.deepEqual(verifyBuildOutput('staging', root), [
      'staging: Worker code is not allowed in a static package: index.js',
    ])
  })

  test('allows settings it does not check, such as assets', () => {
    const config = { ...staging, assets: { notFoundHandling: 'single-page-application' } }
    assert.deepEqual(verifyBuildOutput('staging', built(config)), [])
  })

  test('rejects source maps and working files anywhere in the assets', () => {
    const root = built()
    write(root, `${OUTPUT_DIR}/assets/assets/index-abc.js.map`, '{}')
    write(root, `${OUTPUT_DIR}/assets/boat.BLEND`, '')
    assert.deepEqual(verifyBuildOutput('staging', root).sort(), [
      'staging: assets/index-abc.js.map must not be published',
      'staging: boat.BLEND must not be published',
    ])
  })

  test('rejects a missing index.html', () => {
    const root = built()
    rmSync(join(root, OUTPUT_DIR, 'assets/index.html'))
    assert.deepEqual(verifyBuildOutput('staging', root), ['staging: assets/index.html is missing'])
  })

  test('rejects missing or different caching rules', () => {
    const expected = ['staging: the caching rules in _headers did not make it into the package']
    const missing = built()
    rmSync(join(missing, OUTPUT_DIR, 'assets/_headers'))
    assert.deepEqual(verifyBuildOutput('staging', missing), expected)

    const different = built()
    write(different, `${OUTPUT_DIR}/assets/_headers`, '/*\n  Cache-Control: no-store\n')
    assert.deepEqual(verifyBuildOutput('staging', different), expected)
  })
})

describe('verifyAccount', () => {
  const fake = (body: unknown, status = 200) => {
    const calls: { url: string; init?: RequestInit }[] = []
    const fetcher: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), init })
      return new Response(JSON.stringify(body), { status })
    }
    return { fetcher, calls }
  }

  test('accepts the configured account', async () => {
    const { fetcher, calls } = fake({ result: { subdomain: 'motobrandt' } })
    await verifyAccount('abc/123', 'test-token', fetcher)
    assert.equal(calls.length, 1)
    assert.equal(
      calls[0].url,
      'https://api.cloudflare.com/client/v4/accounts/abc%2F123/workers/subdomain',
    )
    assert.deepEqual(calls[0].init?.headers, { Authorization: 'Bearer test-token' })
  })

  test('refuses another account', async () => {
    await assert.rejects(
      verifyAccount('abc', 't', fake({ result: { subdomain: 'someone-else' } }).fetcher),
      /The token's account is someone-else, not motobrandt/,
    )
    await assert.rejects(verifyAccount('abc', 't', fake({ result: null }).fetcher), /account is unknown/)
  })

  test('refuses when the account cannot be read', async () => {
    await assert.rejects(
      verifyAccount('abc', 't', fake({ success: false }, 403).fetcher),
      /Could not read the account's workers\.dev subdomain \(HTTP 403\)/,
    )
  })
})
