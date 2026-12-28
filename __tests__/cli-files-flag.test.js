import { spawnSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const repoRoot = path.join(__dirname, '..')
const bin = path.join(repoRoot, 'bin', 'anti-trojan-source.js')

function run(args) {
  return spawnSync(process.execPath, [bin, ...args], {
    encoding: 'utf8',
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe']
  })
}

// An unrecognized flag falls through to reading STDIN, which is empty here, so
// a missing alias shows up as a clean exit 0 with no output at all.
describe('CLI --files / --file / -f (issue #13)', () => {
  test.each(['--files', '--file', '-f'])('%s scans files matching the pattern', (flag) => {
    const found = run([flag, '__tests__/__fixtures__/true-trojan-source*.js', '--json'])
    expect(found.status).toBe(1)
    expect(JSON.parse(found.stdout).map(({ file }) => file)).toContain(
      '__tests__/__fixtures__/true-trojan-source.js'
    )

    const clean = run([flag, '__tests__/__fixtures__/false-trojan-source.js', '--json'])
    expect(clean.status).toBe(0)
    expect(JSON.parse(clean.stdout).success).toBe(true)
  })

  test('--file=<pattern> is accepted', () => {
    const r = run(['--file=__tests__/__fixtures__/true-trojan-source.js'])
    expect(r.status).toBe(1)
  })
})
