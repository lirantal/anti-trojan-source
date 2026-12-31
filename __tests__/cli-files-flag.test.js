import { spawnSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const repoRoot = path.join(__dirname, '..')
const bin = path.join(repoRoot, 'bin', 'anti-trojan-source.js')

function run(args, input) {
  return spawnSync(process.execPath, [bin, ...args], {
    encoding: 'utf8',
    cwd: repoRoot,
    input,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe']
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

describe('CLI with multiple file patterns', () => {
  const bidiFile = '__tests__/__fixtures__/true-trojan-source.js'
  const nbspFile = '__tests__/__fixtures__/true-nbsp.js'
  const cleanFile = '__tests__/__fixtures__/false-trojan-source.js'

  test('scans files from every --files pattern', () => {
    const result = run([`--files=${bidiFile}`, `--files=${nbspFile}`, '--json'])

    expect(result.status).toBe(1)
    expect(
      JSON.parse(result.stdout)
        .map(({ file }) => file)
        .sort()
    ).toEqual([nbspFile, bidiFile])
  })

  test('applies negative patterns in order across flag aliases', () => {
    const result = run(['-f', bidiFile, `--files=${nbspFile}`, `--file=!${bidiFile}`, '--json'])

    expect(result.status).toBe(1)
    expect(JSON.parse(result.stdout).map(({ file }) => file)).toEqual([nbspFile])
  })

  test('returns a successful file scan when exclusions remove all matches', () => {
    const result = run([`--files=${bidiFile}`, `--files=!${bidiFile}`, '--json'])

    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout).success).toBe(true)
  })

  test('preserves positional path precedence over file patterns', () => {
    const result = run([cleanFile, `--files=${bidiFile}`, `--files=${nbspFile}`, '--json'])

    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout).success).toBe(true)
  })

  test.each([
    ['no file flag', []],
    ['an empty file flag', ['--files=']]
  ])('scans piped text with %s', (_, flags) => {
    const result = run([...flags, '--json'], 'Sample\u200B text\n')

    expect(result.status).toBe(1)
    expect(JSON.parse(result.stdout).findings).toEqual([
      expect.objectContaining({ codePoint: 'U+200B' })
    ])
  })
})
