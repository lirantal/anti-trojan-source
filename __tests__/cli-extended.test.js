import { spawnSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const repoRoot = path.join(__dirname, '..')
const bin = path.join(repoRoot, 'bin', 'anti-trojan-source.js')
const fixture = path.join(__dirname, '__fixtures__', 'true-extended-invisible.js')

describe('CLI --extended / --all', () => {
  test('exits 0 without flag when only extended characters', () => {
    const r = spawnSync(process.execPath, [bin, fixture], {
      encoding: 'utf8',
      cwd: repoRoot
    })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('No matching Unicode characters found')
    expect(r.stderr).toBe('')
  })

  test('exits 1 with --extended when file has extended-only finding', () => {
    const r = spawnSync(process.execPath, [bin, fixture, '--extended'], {
      encoding: 'utf8',
      cwd: repoRoot
    })
    expect(r.status).toBe(1)
    expect(r.stdout).toBe('')
    expect(r.stderr).toContain('Unicode findings for review')
    expect(r.stderr).toContain('(1 finding)')
    expect(r.stderr).toContain('[extended only]')
    expect(r.stderr).toContain('Rerun with --verbose for code points and locations')
    expect(r.stderr).not.toContain('Security Issues Found')
  })

  test('verbose output explains an extended-only match', () => {
    const r = spawnSync(process.execPath, [bin, fixture, '--extended', '--verbose'], {
      encoding: 'utf8',
      cwd: repoRoot
    })
    expect(r.status).toBe(1)
    expect(r.stdout).toBe('')
    expect(r.stderr).toContain('Extended blocklist matches only')
    expect(r.stderr).toContain('[LOW]')
    expect(r.stderr).toContain('U+2800')
    expect(r.stderr).toContain('Review each Unicode match in context.')
  })

  test('JSON on stdout preserves the file finding and skips human-readable output', () => {
    const r = spawnSync(process.execPath, [bin, fixture, '--extended', '--json', '--verbose'], {
      encoding: 'utf8',
      cwd: repoRoot
    })
    expect(r.status).toBe(1)
    expect(r.stderr).toBe('')
    expect(JSON.parse(r.stdout)).toEqual([
      {
        file: fixture,
        findings: [
          {
            line: 2,
            column: 21,
            codePoint: 'U+2800',
            name: 'BRAILLE PATTERN BLANK',
            category: 'Extended blocklist',
            severity: 'low',
            snippet: "export const msg = '\u2800'"
          }
        ]
      }
    ])
  })

  test('JSON on stdout preserves the response for a clean file scan', () => {
    const r = spawnSync(process.execPath, [bin, fixture, '--json'], {
      encoding: 'utf8',
      cwd: repoRoot
    })
    expect(r.status).toBe(0)
    expect(r.stderr).toBe('')
    expect(JSON.parse(r.stdout)).toEqual({
      success: true,
      message: 'No case of trojan source detected'
    })
  })

  test('--all is alias of --extended', () => {
    const r = spawnSync(process.execPath, [bin, fixture, '--all'], {
      encoding: 'utf8',
      cwd: repoRoot
    })
    expect(r.status).toBe(1)
  })
})

describe('CLI findings for piped input', () => {
  const input = 'Welcome ☀\uFE0F\n'

  test('minimal output points to verbose mode and exits 1 for a match', () => {
    const r = spawnSync(process.execPath, [bin], { encoding: 'utf8', cwd: repoRoot, input })
    expect(r.status).toBe(1)
    expect(r.stdout).toBe('')
    expect(r.stderr).toContain('Unicode findings for review in standard input')
    expect(r.stderr).toContain('Rerun with --verbose for code points and locations')
  })

  test('verbose output gives the location and prompts for review', () => {
    const r = spawnSync(process.execPath, [bin, '--verbose'], {
      encoding: 'utf8',
      cwd: repoRoot,
      input
    })
    expect(r.status).toBe(1)
    expect(r.stdout).toBe('')
    expect(r.stderr).toContain('Unicode findings for review in standard input')
    expect(r.stderr).toContain(
      'Line 1:10 - U+FE0F VARIATION SELECTOR-16 [high] [Variation Selector]'
    )
    expect(r.stderr).toContain('Review each Unicode match in context.')
  })

  test('JSON preserves the stdin findings envelope', () => {
    const r = spawnSync(process.execPath, [bin, '--json'], {
      encoding: 'utf8',
      cwd: repoRoot,
      input
    })
    expect(r.status).toBe(1)
    expect(r.stderr).toBe('')
    expect(JSON.parse(r.stdout)).toEqual({
      findings: [
        {
          line: 1,
          column: 10,
          codePoint: 'U+FE0F',
          name: 'VARIATION SELECTOR-16',
          category: 'Variation Selector',
          severity: 'high',
          snippet: input.trimEnd()
        }
      ]
    })
  })

  test('a clean stdin scan still exits 0 without output', () => {
    const r = spawnSync(process.execPath, [bin, '--json'], {
      encoding: 'utf8',
      cwd: repoRoot,
      input: 'Welcome\n'
    })
    expect(r.status).toBe(0)
    expect(r.stdout).toBe('')
    expect(r.stderr).toBe('')
  })
})
