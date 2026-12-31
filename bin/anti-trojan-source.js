#!/usr/bin/env node
import readline from 'readline'
import meow from 'meow'
import { globby } from 'globby'
import { hasConfusables, hasConfusablesInFiles } from '../src/main.js'
import { formatMinimal, formatVerbose, formatSuccess, calculateStats } from '../src/formatter.js'

// Release our reference to stdin so the process can exit once work is done.
// `unref` only exists on socket-backed stdin (a TTY or a pipe). In non-TTY
// environments such as some CI runners (e.g. GitLab) or Docker without `-t`,
// stdin can be a plain stream with no `unref`, so calling it unconditionally
// crashes with "TypeError: process.stdin.unref is not a function" before any
// scanning happens. Guard the call. See issue #36.
function releaseStdin() {
  if (typeof process.stdin.unref === 'function') {
    process.stdin.unref()
  }
}

const cli = meow(
  `
	Usage
	  $ anti-trojan-source <paths> <arguments>

	Options
	  --help                  Show help
	  --files, --file, -f     File glob to scan. Repeat for more patterns. Prefix a glob with ! to exclude matches.
	  --verbose, -v           Show detailed information about detected characters
	  --json, -j              Output results in JSON format
	  --extended              Also flag homoglyphs and extra invisible letters (low severity)
	  --all                   Same as --extended

	Examples
	  $ anti-trojan-source --files='**/*.js'
	  $ anti-trojan-source --files='**/*' --files='!docs/unicode-examples.md'
	  $ anti-trojan-source --files='**/*.js' --verbose
	  $ anti-trojan-source --files='**/*.js' --json
	  $ anti-trojan-source --files='**/*.js' --extended
	  $ anti-trojan-source /home/user/project/src/index.js /home/user/project/src/helper.js
`,
  {
    importMeta: import.meta,
    flags: {
      files: {
        type: 'string',
        isMultiple: true,
        alias: ['f', 'file']
      },
      verbose: {
        type: 'boolean',
        alias: 'v',
        default: false
      },
      json: {
        type: 'boolean',
        alias: 'j',
        default: false
      },
      extended: {
        type: 'boolean',
        default: false
      },
      all: {
        type: 'boolean',
        default: false
      }
    }
  }
)

const extendedScan = Boolean(cli.flags.extended || cli.flags.all)
const filePatterns = cli.flags.files.filter(Boolean)

const rl = readline.createInterface({
  input: process.stdin
})

if (cli.input?.length > 0 || filePatterns.length > 0) {
  handleCliFlags({ filesList: cli.input, filePatterns, flags: cli.flags })
  releaseStdin()
} else {
  // this should be a debug() use case: console.log('[waiting to process input from STDIN...]')
  handleStdin()
}

async function handleCliFlags({ filesList, filePatterns, flags }) {
  let filePaths = []

  if (filesList && filesList.length > 0) {
    // handle files path passed as input
    // this is the way that lint-staged works
    filePaths = filesList
  } else {
    // otherwise, fall back to processing any file matching patterns
    filePaths = await globby(filePatterns)
  }

  // Always get detailed results for proper formatting (even in minimal mode)
  const results = await hasConfusablesInFiles({
    filePaths,
    detailed: true,
    extended: extendedScan
  })

  if (results && results.length > 0) {
    if (flags.json) {
      // JSON output mode (unchanged)
      console.log(JSON.stringify(results, null, 2))
    } else if (flags.verbose) {
      // Verbose output mode with new formatter
      const stats = calculateStats(results, filePaths.length)
      console.error(formatVerbose(results, stats))
    } else {
      // Minimal output mode with new formatter
      const stats = calculateStats(results, filePaths.length)
      console.error(formatMinimal(results, stats))
    }
    process.exit(1)
  } else {
    if (flags.json) {
      console.log(JSON.stringify({ success: true, message: 'No case of trojan source detected' }))
    } else {
      // Success output with new formatter
      const stats = { totalFiles: filePaths.length }
      console.log(formatSuccess(stats, flags.verbose))
    }
    process.exit(0)
  }
}

function handleStdin() {
  let stdinBuffer = ''

  rl.on('line', (line) => {
    stdinBuffer += line + '\n'
  })

  rl.on('close', () => {
    if (stdinBuffer) {
      const isDetailed = cli.flags.verbose || cli.flags.json

      if (isDetailed) {
        const findings = hasConfusables({
          sourceText: stdinBuffer,
          detailed: true,
          extended: extendedScan
        })
        if (findings.length > 0) {
          if (cli.flags.json) {
            console.log(JSON.stringify({ findings }, null, 2))
          } else {
            console.error('Unicode findings for review in standard input')
            findings.forEach((finding) => {
              console.error(
                `Line ${finding.line}:${finding.column} - ${finding.codePoint} ${finding.name} [${finding.severity}] [${finding.category}]`
              )
              console.error(`Snippet: ${finding.snippet}`)
            })
            console.error('Review each Unicode match in context.')
          }
          process.exit(1)
        }
      } else {
        if (hasConfusables({ sourceText: stdinBuffer, extended: extendedScan })) {
          console.error('Unicode findings for review in standard input')
          console.error('Rerun with --verbose for code points and locations.')
          process.exit(1)
        }
      }
    }
    releaseStdin()
  })
}
