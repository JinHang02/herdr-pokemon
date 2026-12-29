import type { Happening } from './scene'
import { XP } from './save'

const raw = String.raw
// A script's name, `test` or `test:unit`.
const SCRIPT = raw`test(?:[:.-][\w:.-]*)?`
// The start of a summary's line, up to the count that says how it went: `Tests  1 skipped | `, `=== 1 failed, `.
const count = (labels: string, how: string) =>
  new RegExp(raw`^[ \t=]*(?:(?:${labels}):?[ \t]+|ok \| )?(?:\d+ [a-z ]+[,|][ \t]*)*${how}\b`, 'm')
// A row for each test runner. `run`: how its command starts, after any prefixes `commandAt` strips. `asks`: what behind
// that only asks it something, or leaves its tests out. Then the lines it prints when some failed, when some passed,
// when none ran, and when all went `well`, which doesn't say that there were any. `npm test` can run any of them, so
// these count after each command. Only a summary's own line: a test's title, a log or a commit's message can say anything.
type Runner = { run?: string; asks?: RegExp; failed?: RegExp; passed?: RegExp; none?: RegExp; well?: RegExp }
export const RUNNERS: Runner[] = [
  // What several have in common: vitest, jest, Playwright, pytest, mocha, bun and deno count in the same words.
  {
    failed: count(
      'Test (?:Files|Suites)|Tests|Snapshots|Errors',
      raw`[1-9]\d* (?:fail(?:ed|ing|ures?)?|errors?|interrupted|did not run)`,
    ),
    passed: count('Test Files|Tests', raw`[1-9]\d* pass(?:ed|ing)?`),
    none: count('Tests', raw`(?:\d+ (?:skipped|deselected|todo)|0 pass(?:ed|ing)?)`),
  },
  {
    none: /\b[Nn]o tests? (?:ran|(?:were )?found|files?|to run|executed|modules|targets|is available|matches|specified)\b/,
  },
  { run: `npm t|npm( run)? ${SCRIPT}`, asks: /^(?:(?! -- ).)* -v(?: |$)/, failed: /^npm (?:ERR!|error)/m },
  {
    run: `(pnpm|yarn|bun) t|(pnpm|yarn|bun)( run)? ${SCRIPT}`,
    failed: /^(?:.?ELIFECYCLE\b.* failed\b|error Command failed\b|error: script ".*" (?:exited|was terminated)\b)/m,
  },
  { run: 'jest', asks: / -v(?: |$)/, failed: /^Jest: .*\bnot (?:met|meet)\b/m },
  { run: 'vitest', asks: /^ (?:list|init|bench|-v)(?: |$)/, failed: /^ERROR: .*\bnot (?:met|meet)\b/m },
  { run: 'mocha|playwright test|claude plugin test', asks: / -V(?: |$)/ },
  { run: 'just test', failed: /^error: [Rr]ecipe `.*` failed\b/m },
  { run: 'deno test', failed: /^FAILED [(|]/m },
  {
    run: `node --test|node --run ${SCRIPT}`,
    asks: /^ -v(?: |$)/,
    failed: /^[ℹ#] (?:fail|cancelled) +[1-9]/m,
    passed: /^[ℹ#] pass +[1-9]/m,
    none: /^[ℹ#] pass +0$/m,
  },
  // TAP, ava, jasmine and uvu.
  { failed: /^[ \t]*not ok (?!.*# (?:TODO|SKIP))\d/m },
  { none: /\bfind any files to test\b|\n\n +\d+ tests? skipped$/m },
  { none: /\bNo specs found\b/ },
  { none: /^ +Total: +0$/m },
  // Its tasks come first: behind an option, and behind these commands of its own, `test-utils` is a package.
  {
    run: raw`turbo (?!(?:g|gen|generate|ls|prune) )(\w[\w:-]* )*${SCRIPT}`,
    asks: / --(?:dry|graph)\b/,
    failed: /^ *Failed: +\S+#/m,
    none: /^ Tasks: +0 successful, 0 /m,
    well: /^ Tasks: +([1-9]\d*) successful, \1 total/m,
  },
  {
    run: raw`nx (test|affected:test|run \S+:test|(run-many|affected) .*(-t|--targets?)[ =](?:(?! -).)*test)\S*`,
    asks: / --graph\b/,
    failed: /^ *NX +(?:Running .* failed$|\d+ tasks?: .* [1-9]\d* failed)/m,
    none: /^ *NX +(?:No tasks were run|0 tasks)/m,
    well: /^ *NX +(?:Successfully ran target|[1-9]\d* tasks?: )/m,
  },
  {
    run: 'pytest',
    asks: / (?:-V|--cache-show\S*)(?: |$)/,
    failed: /^FAILED \S+::|^ERROR: file or directory not found: /m,
    none: /\bcollected 0 items\b/,
  },
  {
    run: raw`unittest|manage\.py test`,
    passed: /^Ran ([1-9]\d*) tests? in .*\n+OK\b(?! \(skipped=\1\))/m,
    none: /^Ran 0 tests\b|^Ran (\d+) tests? in .*\n+OK \(skipped=\1\)/m,
  },
  // What comes after a `--` is for the runner that these two start.
  {
    run: 'tox',
    asks: /^(?:(?! -- ).)* (?:-l|-av*|--notest|c|config|de?|depends|devenv|l|list|man|q|quickstart|schema)(?: |$)/,
    failed: /^ +evaluation failed :\(/m,
    well: /^ +congratulations :\)/m,
  },
  // Why nox skipped a session is in the words of its author.
  {
    run: 'nox',
    asks: /^(?:(?! -- ).)* (?:-l|--install-only|--usage)(?: |$)/,
    failed: /^nox > (?:\[.*?\] )?(?:\*|Session) (?:(?!:? skipped\b).)* (?:failed|aborted)\b/m,
    none: /(?<![^])(?![^]*^nox > (?:\[.*?\] )?Session .* was successful\b)[^]*^nox > (?:\[.*?\] )?Session .* skipped\b/m,
  },
  {
    run: 'go test',
    asks: / -[cn](?: |$)/,
    failed: /^[ \t]*(?:--- )?FAIL(?:[ \t:]|$)/m,
    passed: /^ok[ \t]+\S+[ \t]+(?:[\d.]+s|\(cached\))(?!.*no tests to run)/m,
  },
  {
    run: 'cargo test',
    failed: /^test result: FAILED|^error: (?:\d+ targets? failed|test failed|could not compile )/m,
    passed: /^test result: ok\. [1-9]/m,
    none: /^test result: ok\. 0 passed/m,
  },
  {
    run: 'dotnet test',
    asks: / -t(?: |$)/,
    failed: /^Failed! /m,
    passed: /^Passed! .*Passed: +[1-9]/m,
    none: /^(?:Passed|Skipped)! .*Passed: +0,/m,
  },
  {
    run: 'rspec',
    asks: / -v(?: |$)/,
    passed: /^([1-9]\d*) (?:examples?|specs?|tests?), 0 failures(?!, \1 pending)/m,
    none: /^0 examples\b|^(\d+) (?:examples?|specs?), 0 failures, \1 pending/m,
  },
  {
    run: `(rails|rake) ${SCRIPT}`,
    asks: / -V(?: |$)/,
    failed: /^\S*(?:rails|rake) aborted!/m,
    passed: /^([1-9]\d*) runs, \d+ assertions, 0 failures, 0 errors, (?!\1 skips)/m,
    none: /^(\d+) runs, \d+ assertions, 0 failures, 0 errors, \1 skips/m,
  },
  {
    run: 'phpunit',
    asks: / --(?:generate|migrate|validate|show-effective)-configuration\b/,
    failed: /^(?:FAILURES|ERRORS)!/m,
    passed: /^OK \([1-9]|^OK, but .*\nTests: ([1-9]\d*), (?!.*Skipped: \1\b)/m,
    none: /^OK, but .*\nTests: (\d+), .*Skipped: \1\b/m,
  },
  // Maven's line with a time is of a try that may have a second one. Its count is of one module, and another may not
  // have compiled.
  {
    run: raw`(mvn|\./mvnw) test`,
    asks: / (?:-v(?: |$)|-D(?:skipTests|maven\.test\.skip)(?!=false))/,
    failed: /^(?:\[\w+\] )?(?:BUILD FAILURE\b|Tests(?: run)?: (?!.*elapsed)\d+,.* (?:Failures|Errors): [1-9])/m,
    passed: /^\[\w+\] Tests run: (?!.*elapsed)([1-9]\d*), .*Skipped: (?!\1\b)[^]*^\[INFO\] BUILD SUCCESS/m,
  },
  // Of its projects some may have no tests.
  {
    run: raw`(gradle|\./gradlew) test`,
    asks: / -[mv](?: |$)/,
    failed: /^BUILD FAILED\b/m,
    none: /(?<![^])(?![^]*^> Task \S*[tT]est(?: (?!NO-SOURCE|SKIPPED)|$))[^]*^> Task \S*[tT]est (?:NO-SOURCE|SKIPPED)$/m,
    well: /^BUILD SUCCESSFUL\b/m,
  },
  {
    run: 'bazel test',
    failed: /^Executed \d+ out of .* fails? (?:to build|locally|remotely)\b/m,
    passed: /^Executed \d+ out of (\d+) tests?: \1 tests? pass/m,
  },
  // Swift has two kinds of tests, each with its count, and tells the second last: of what a pipe left, only what goes
  // back to the build has them both.
  {
    run: 'swift test',
    asks: /^ list(?: |$)/,
    failed: /^[^\w\n]*(?:Executed \d+ tests?, with .*\b[1-9]\d* failures?|Test run with .* failed) /m,
    passed: /^Build complete!.*\n[^\w\n]*Test (?:Suite|run started)[^]*^[^\w\n]*(?:Executed|Test run with) [1-9]/m,
    none: /(?<![^])(?![^]*^[^\w\n]*(?:Executed|Test run with) [1-9])[^]*^[^\w\n]*(?:Executed|Test run with) 0 tests/m,
  },
  {
    run: 'ctest',
    asks: / (?:-N|--show-only|--print-labels)\b/,
    failed: /^\d+% tests passed, [1-9]\d* tests? failed out of /m,
    passed: /^100% tests passed.* out of [1-9]/m,
  },
  {
    run: 'make test',
    asks: / (?:-[BdeikRrSsw]*[nqtv]\w*|--(?:just-print|recon|question|touch))(?: |$)/,
    failed: /^\S*make(?:\[\d+\])?: \*\*\* /m,
    none: /^make: (?:[`']test' is up to date|Nothing to be done for [`']test')/m,
  },
  // A build's.
  { failed: /^(?:Found |✖ .*\(|.*compiled with )[1-9]\d* errors?\b/m },
]
// Asks any of them about itself (version, help, the tests it would run) or tells it to leave them out. Only words that
// say so to all of them: a letter like `-V` is something else to each, and stands in its row.
const NO_RUN =
  /^(-h|--help|--version|--co|--collect-only|--fixtures|--markers|--showConfig|--no-run|--dry-run|--init|--clearCache|-list|--list[\w-]*)(=|$)/
const BUILD =
  /^(tsc|ruff|eslint|mypy|pyright|make|gradle|\.\/gradlew|mvn|cargo (build|check|clippy)|go (build|vet)|docker( compose)? build|(npm|pnpm|yarn|bun)( run)? (build|lint|typecheck))(\s|$)/
// Global options may come first, some with a value: git -C repo commit.
const COMMIT = /^git\s+(-\S+\s+([^-\s]\S*\s+)?)*commit(\s|$)/
const PUSH = /^git\s+(-\S+\s+([^-\s]\S*\s+)?)*push(\s|$)/
// A push git turned down, or one that had nothing to send.
const NOT_PUSHED = /\[(remote )?rejected\]|error: failed to push|^fatal: |Everything up-to-date/m
// What git prints for each branch it sent: `   1a2b3c4..5d6e7f8  main -> main`, `* [new branch]`, a forced `+`.
const PUSHED = /^[ \t]*(?:[+*][ \t]*)?(\[new [a-z]+\]|[0-9a-f]{7,40}\.{2,3}[0-9a-f]{7,40})\s+\S+ -> \S+/m
// Adds a package, or installs what the project lists (`npm install`, `pip install -r requirements.txt`).
const INSTALL =
  /^((npm|pnpm|yarn|bun) (install|i|add|ci)|pip3? install|uv (add|sync|pip install)|poetry (add|install)|cargo add|bundle install|go get|gem install|composer (install|require))(\s|$)/
// A stash that sets work aside (`git stash`, `git stash push -m x`, `git stash -u`), not one that brings it back.
const STASH = /^git\s+(-\S+\s+([^-\s]\S*\s+)?)*stash(\s+(push|save)(\s|$)|\s+-|\s*$)/
const NOTHING_STASHED = /No local changes to save/
// A rebase, but not one being given up on or only asked about.
const REBASE = /^git\s+(-\S+\s+([^-\s]\S*\s+)?)*rebase(\s|$)/
const NOT_REBASING = new Set(['--abort', '--quit', '--edit-todo', '--show-current-patch', '--help'])
const NOTHING_REBASED = /is up to date\b|^(fatal|error): /m
// A linter or type checker (a build's `tsc` included): passing earns a sparkle.
const LINT =
  /^(tsc|ruff(?! format)|eslint|biome (check|lint)|mypy|pyright|flake8|pylint|golangci-lint run|cargo (check|clippy)|go vet|(npm|pnpm|yarn|bun)( run)? (lint|typecheck|type-check|check-types)(?:[:.-][\w:.-]*)?)(\s(?!-V\b)|$)/
// A merge, rebase, cherry-pick or pull that stopped at conflicting changes.
const CONFLICT = /^CONFLICT \([^)]+\): |\bAutomatic merge failed\b/m
// Words that run the command after them: `FOO=1 jest`, `if npm test`, a subshell's `(`, and a path to the runner
// (`.venv/bin/pytest`).
const PREFIX =
  /^(?:(?:if|then|elif|else|do|\{|(?:c8|nyc|coverage run)(?: -\S+)*|(?:pnpm|yarn)(?= (?:jest|vitest|mocha|playwright)(?: |$))|\w+=(?:"[^"]*"|'[^']*'|[^\s"'])*|command|exec)\s+|\(\s*|(?:\S*\/)?(?:\.?bin|Scripts)\/(?=\S)|\S*\/(?=manage\.py ))/
// Node's own runner, up to its `--test`. Behind the first file that word is the script's own.
const NODE =
  /^(?:node|tsx)(?: (?:(?:-[rC]|--(?:require|import|\S*loader|env-file|conditions|test-\S+)) [^-\s]\S*|-\S+))*? (?=--(?:test|run)(?: |$))/
// A script handed to a shell (`bash -lc "pytest"`) is classified as its own command.
const SHELL = /^(?:\S*\/)?(?:ba|z|da)?sh\s+(?:[-+](?:[a-z]*o\s+\w+|\S+)\s+)*-[a-z]*c[a-z]*\s+(['"])([\s\S]*)\1\s*$/
// Runs a command somewhere else or in another way: after the wrapper come its options (`value` ones take the next word),
// its target (host, container, image, service, a time) when it has one, then the command. Nix runs what follows `-c`.
const WRAPPERS: { at: RegExp; value: RegExp; target: boolean }[] = [
  {
    at: /^(docker|podman)([ -]compose)? (run|exec)( |$)/,
    value:
      /^(-[acehlmpuvw]|--(attach|add-host|cap-add|cap-drop|cpus|device|dns|entrypoint|env|env-file|gpus|group-add|hostname|index|label|link|log-driver|log-opt|memory|mount|name|network|platform|publish|pull|restart|runtime|security-opt|shm-size|tmpfs|ulimit|user|volume|volumes-from|workdir))$/,
    target: true,
  },
  { at: /^kubectl exec( |$)/, value: /^(-[cfn]|--(container|context|filename|kubeconfig|namespace))$/, target: true },
  { at: /^ssh( |$)/, value: /^-[BbcDEeFIiJLlmOoPpQRSWw]$/, target: true },
  { at: /^nix (develop|shell) (.* )?(-c|--command)( |$)/, value: /^$/, target: false },
  { at: /^devbox run( |$)/, value: /^(-[ce]|--(config|env|env-file))$/, target: false },
  {
    at: /^(npx|bunx|uvx|(npm|pnpm) exec|(pnpm|yarn) dlx|bundle exec|(uv|uv tool|pipx|poetry|pipenv|hatch) run|python[\d.]*|py)( |$)/,
    value:
      /^(-[pWwX]|--(directory|env-file|extra|from|group|package|project|python|spec|with|with-editable|with-requirements|workspace))$/,
    target: false,
  },
  { at: /^timeout( |$)/, value: /^(-[ks]|--(kill-after|signal))$/, target: true },
  { at: /^(nice|ionice)( |$)/, value: /^(-[cn]|--(adjustment|class|classdata))$/, target: false },
  { at: /^sudo( |$)/, value: /^(-[CDghpRrTtUu]|--(chdir|group|host|prompt|user))$/, target: false },
  { at: /^env( |$)/, value: /^(-[CPu]|--(chdir|unset))$/, target: false },
  { at: /^time( |$)/, value: /^(-[fo]|--(format|output))$/, target: false },
  { at: /^stdbuf( |$)/, value: /^(-[eio]|--(error|input|output))$/, target: false },
  { at: /^caffeinate( |$)/, value: /^-[tw]$/, target: false },
]
// What a filter after the tests took away may be the failures: one that asks for the passes alone, or that cut off the
// start of a summary. PowerShell's have names of their own. One that takes the empty lines alone hides nothing.
const FILTER =
  /^(?!grep -v (['"])\^\$\1(?!\S))(?:head|tail|sed|awk|rg|[ef]?grep|findstr|sls|(?:gc|cat|get-content) .*-tail|(?:select|where)(?:-(?:object|string))?|\?)(?!\w)/i
const PASSES =
  /^(?:sed|awk|rg|[ef]?grep|findstr|sls|select-string|where(?:-object)?|\?)(?!\w)(?:(?!.*fail).*(?:pass|success|\bok\b)|(?=.*fail).* (?:-\w*v|-c?not|\/v))/i
const FIRST =
  /^(?:head (?:-n ?|-|--lines=)|select(?:-object)? (?:.* )?-first |sed -n \W?(?:(\d+),)?|sed \W?(?=\d+q)|awk \W?NR ?<=? ?)(\d+)/i
// Failures stand first in a summary: jest and vitest tell the files' right before the tests', and Playwright's titles
// are under their count, with an empty line or the last test above: one of its line reporter, or a dot that is no failure.
function isCutSummary(lines: string[]) {
  return lines.some((line, i) => {
    if (/^[ \t]*Tests:?[ \t]+\d.*(?: total|\(\d+\))$/.test(line)) {
      while (/^ +(?:Affected|Last Failed) /.test(lines[i - 1] ?? '')) i--
      return !/^[ \t]*Test (?:Suites|Files):?[ \t]/.test(lines[i - 1] ?? '')
    }
    if (!/^ {2}\d+ passed \(/.test(line)) return false
    while (/^ {2,}\S/.test(lines[i - 1] ?? '')) i--
    return /^ {4}/.test(lines[i]!) || !/^(?:$|\[\d+\/\d+\] )|[·°±]$/.test(lines[i - 1] ?? 'cut')
  })
}
// What an agent left out of a long output, in its own words.
export const OMITTED =
  /^(?:\[?\.\.\. (?:\d+ bytes omitted|command output truncated for persistence|\[\d+ characters truncated\]) \.\.\.|\[Showing (?:lines|last) .* of )/m
function isCut(command: string, output: string) {
  const ran = split(command).flatMap(p =>
    expand(commandAt(p.text), everyRun).map(text => ({ ...p, text: text.replace(/\s+/g, ' ') })),
  )
  const filters = ran.slice(ran.findIndex(p => isTestRun(p.text))).filter(({ text, op }, i, all) => {
    // The end of what git or `ls` prints is none of the tests'.
    const from = op !== '|' && all[i - 1]?.op === '|' ? all[i - 1]!.text : ''
    return FILTER.test(text) && !/^(?:git|ls)\b/.test(from)
  })
  if (filters.some(p => PASSES.test(p.text))) return true
  // What the only run says of itself as a whole, at its end, holds whatever was cut off above.
  if (says('well', output) && ran.filter(p => isTestRun(p.text)).length === 1) return false
  if (OMITTED.test(output)) return true
  // One for the first lines cut nothing off when it had room for more, the blank lines that an agent drops at both ends too.
  const most = (text: string) => {
    const [, from = 1, to = text.startsWith('head') ? 10 : 1e9] = FIRST.exec(text) ?? []
    return Number(to) - Number(from) + 1
  }
  const lines = output.split('\n')
  const isShort = isCutSummary(lines)
  return filters.some(({ text }) => (isShort && !/fail/i.test(text)) || lines.length + 3 >= most(text))
}

export const says = (how: 'failed' | 'passed' | 'none' | 'well', output: string) =>
  RUNNERS.some(r => r[how]?.test(output))
// How a test run went by what it printed: any failure counts, wherever it stands and whatever passed after it. Null
// when no line says.
export function testVerdict(output: string): 'passed' | 'failed' | 'none' | null {
  if (says('failed', output)) return 'failed'
  if (says('passed', output)) return 'passed'
  if (says('none', output)) return 'none'
  return says('well', output) ? 'passed' : null
}

const EDITS = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit'])
// Plain commands failing this many times in a row count as a real failure.
export const STREAK = 3

export type Outcome = { happenings: Happening[]; xp: number; streak: number }

type Piece = { text: string; op: string }

// Splits a shell command at its operators (`&&`, `||`, `|`, `;`, `&`, newlines), keeping quoted text and
// `$(...)` whole, so a commit message never splits. A heredoc's body and comments are left out.
function split(command: string): Piece[] {
  const pieces: Piece[] = []
  let text = ''
  let quote = ''
  // The quote each open `$(` sits in, restored at its `)`.
  const outer: string[] = []
  const heredocs: { delim: string; tabs: boolean }[] = []
  for (let i = 0; i < command.length; i++) {
    const c = command[i] ?? ''
    if (c === '\\' && quote !== "'") {
      const next = command[++i] ?? ''
      // A line that goes on in the next.
      if (next !== '\n') text += c + next
      continue
    }
    if (c === '$' && command[i + 1] === '(' && quote !== "'") {
      outer.push(quote)
      quote = ''
      text += '$('
      i++
      continue
    }
    if (quote) {
      if (c === quote) quote = ''
      text += c
      continue
    }
    // A comment, up to the end of its line: `# Let's test`.
    if (c === '#' && /^[\s;&|()]?$/.test(text.at(-1) ?? '')) {
      const end = command.indexOf('\n', i)
      if (end === -1) break
      i = end - 1
      continue
    }
    // A here-string (`<<<`) has no body.
    const heredoc =
      c === '<' ? /^<<(?:<|(-?) ?(?:'([^']*)'|"([^"]*)"|\\?([^\s;&|<>()'"]+)))/.exec(command.slice(i)) : null
    if (heredoc?.[0] === '<<<') {
      text += '<<<'
      i += 2
      continue
    }
    if (heredoc) {
      heredocs.push({ delim: heredoc[2] ?? heredoc[3] ?? heredoc[4] ?? '', tabs: heredoc[1] === '-' })
      text += heredoc[0]
      i += heredoc[0].length - 1
      continue
    }
    if (c === '\n' && heredocs.length) {
      // Skip the bodies, each up to its delimiter line, then go on from the newline ending the last one.
      let end = i
      for (const { delim, tabs } of heredocs.splice(0)) {
        do {
          const start = end + 1
          end = command.indexOf('\n', start)
          if (end === -1) end = command.length
          const line = command.slice(start, end)
          if ((tabs ? line.replace(/^\t+/, '') : line) === delim) break
        } while (end < command.length)
      }
      if (outer.length) text += '\n'
      else {
        pieces.push({ text: text.trim(), op: '\n' })
        text = ''
      }
      i = end - 1
      continue
    }
    if (c === "'" || c === '"') quote = c
    else if (c === ')' && outer.length) quote = outer.pop() ?? ''
    if (!outer.length && !quote) {
      const two = command.slice(i, i + 2)
      // `2>&1` and `&>` redirect; `|&` pipes stderr too.
      const isRedirect = c === '&' && (/[<>]$/.test(text) || command[i + 1] === '>')
      const op = two === '&&' || two === '||' || two === '|&' ? two : !isRedirect && ';|&\n'.includes(c) ? c : ''
      if (op) {
        pieces.push({ text: text.trim(), op })
        text = ''
        i += op.length - 1
        continue
      }
    }
    text += c
  }
  pieces.push({ text: text.trim(), op: '' })
  return pieces.filter(p => p.text)
}

// Splits a command into words at unquoted whitespace, each keeping its quotes.
function words(command: string): string[] {
  const out: string[] = []
  let word = ''
  let quote = ''
  for (let i = 0; i < command.length; i++) {
    const c = command[i] ?? ''
    if (c === '\\' && quote !== "'") {
      word += c + (command[++i] ?? '')
      continue
    }
    if (quote) {
      if (c === quote) quote = ''
    } else if (c === "'" || c === '"') quote = c
    else if (/\s/.test(c)) {
      if (word) out.push(word)
      word = ''
      continue
    } else if (/^(?:[<>]|&>)/.test(command.slice(i, i + 2)) && /[^\d&*<>]/.test(word)) {
      // `test>log`, `test&>log`
      out.push(word)
      word = ''
    }
    word += c
  }
  if (word) out.push(word)
  return out
}

const unquote = (word: string) => /^'([^']*)'$/.exec(word)?.[1] ?? /^"((?:\\.|[^"\\])*)"$/.exec(word)?.[1]
const bare = (word: string) => unquote(word) ?? word

// A program as Windows names it (`.\gradlew.bat`, `.venv\Scripts\python.exe`), named as elsewhere.
const asElsewhere = (text: string) =>
  text.replace(/^[^\s\\]\S*/, program => program.replaceAll('\\', '/').replace(/\.(?:exe|cmd|bat)$/i, ''))

const REDIRECT = /^[\d&*]*[<>](?!\()/
const commandAt = (text: string) => {
  // Where its output goes, `2>&1` or `> out.txt`, says nothing of what runs. A quoted script keeps its lines.
  const run = words(text).filter((w, i, all) => !REDIRECT.test(w) && !/^[\d&*]*[<>]+[&|]?$/.test(all[i - 1] ?? ''))
  let rest = asElsewhere(run.join(' '))
  for (let next = rest.replace(PREFIX, ''); next !== rest; next = rest.replace(PREFIX, '')) rest = asElsewhere(next)
  rest = rest.replace(NODE, 'node ')
  // The `)` closing a subshell: `(cd x && npm test)`.
  const count = (c: string) => rest.split(c).length - 1
  return rest.endsWith(')') && count(')') > count('(') ? rest.slice(0, -1).trimEnd() : rest
}

// The commands whose success or failure is the whole command's: the ends of the pipelines in the last list
// (after the last `;`, `&` or newline, a trailing `;` or newline aside), joined by `&&`. A list with `||`
// decides nothing.
function deciders(command: string): string[] {
  const pieces = split(command)
  let start = 0
  pieces.forEach((p, i) => {
    if (p.op === '&' || ((p.op === ';' || p.op === '\n') && i < pieces.length - 1)) start = i + 1
  })
  const last = pieces.slice(start)
  if (last.some(p => p.op === '||')) return []
  return last.filter(p => p.op !== '|' && p.op !== '|&').flatMap(p => expand(commandAt(p.text)))
}

// A command, or what it runs: a shell's script, or the command a wrapper runs (a quoted one read as a script).
// `of`: which of a script's commands: those that decide, or every one. `most`: of wrappers in wrappers, or a word such as
// `env` a thousand times over would take the square of its length.
function expand(command: string, of = deciders, most = 20): string[] {
  const shell = SHELL.exec(command)
  if (shell) return of(shell[2] ?? '')
  const wrapper = WRAPPERS.find(w => w.at.test(command))
  if (!wrapper) return [command]
  const ws = words(command.replace(wrapper.at, ''))
  let i = 0
  let entry = ''
  for (; i < ws.length && ws[i]?.startsWith('-'); i++) {
    const w = ws[i] ?? ''
    if (w === '--') {
      i++
      break
    }
    if (w.startsWith('--entrypoint=')) entry = w.slice('--entrypoint='.length)
    else if (wrapper.value.test(w)) {
      if (w === '--entrypoint') entry = ws[i + 1] ?? ''
      i++
    }
  }
  if (wrapper.target) i++
  if (ws[i] === '--') i++
  const script = !entry && ws.length === i + 1 ? unquote(ws[i] ?? '') : undefined
  if (script !== undefined) return of(script)
  const run = [entry, ...ws.slice(i)].filter(Boolean).join(' ')
  return run && most ? expand(commandAt(run), of, most - 1) : []
}

const STARTS = RUNNERS.flatMap(({ run, asks }) => (run ? [{ at: new RegExp(`^(${run})(?=\\s|$)`), asks }] : []))
// A variable hands its words on to the runner: `make test ARGS="-x --co"`.
const isAsking = (command: string) =>
  words(command)
    .flatMap(w => [w, ...words(bare(/^\w+=(.*)/.exec(w)?.[1] ?? ''))])
    .some(w => NO_RUN.test(bare(w)))
function isTestRun(command: string) {
  // One word in quotes stays one, whatever it holds: `make test ARGS="-x -v"` tells make no `-v`.
  const given = words(command)
    .map(w => bare(w).replaceAll(' ', '_'))
    .join(' ')
  return !isAsking(command) && STARTS.some(({ at, asks }) => at.test(given) && !asks?.test(given.replace(at, '')))
}
// What a command's pieces run, wherever they sit in it.
const everyRun = (command: string): string[] => split(command).flatMap(p => expand(commandAt(p.text), everyRun))
// A test or build anywhere in the command: worth a boulder once it has run long.
export const isTestOrBuild = (command: string) => everyRun(command).some(c => isTestRun(c) || BUILD.test(c))
// A dry run commits nothing; a message only mentioning one is no dry run.
// An amend or an empty commit adds no work: no XP for running it again and again.
const isCommit = (command: string) =>
  COMMIT.test(command) && !words(command).some(w => w === '--dry-run' || w === '--amend' || w === '--allow-empty')
// Of each `git commit` in a command, in turn, whether it makes a new commit.
export const newCommits = (command: string) =>
  everyRun(command)
    .filter(c => COMMIT.test(c))
    .map(isCommit)
// What git prints for a commit that went through: `[main 1a2b3c4] message`.
const COMMITTED = /^\[[^\]\n]+ [0-9a-f]{7,40}\] /m

// Deletes a folder and all in it without asking: `rm -rf`, `rm -fr dir`, `rm -r -f`, `rm --recursive --force`.
function isRmRf(command: string): boolean {
  const ws = words(command)
  if (ws[0] !== 'rm') return false
  const flags = ws.slice(1).filter(w => w.startsWith('-'))
  const short = flags.filter(w => !w.startsWith('--')).join('')
  return (/[rR]/.test(short) || flags.includes('--recursive')) && (short.includes('f') || flags.includes('--force'))
}

// The smaller moments of a finished command, which pay no XP: a push that went through flies off with a Pidgey (one
// a pipe hides counts when git printed a branch it sent), an install carries boxes, a stash is buried, a rebase that
// went through shimmers, a passed lint sparkles, an `rm -rf` makes the lead cover its eyes, a merge conflict confuses.
function moments(command: string, isError: boolean, output = ''): Happening[] {
  const ran = deciders(command)
  const isDryRun = (c: string) => words(c).some(w => w === '--dry-run' || w === '-n' || w === '--help')
  const pushes = (c: string) => PUSH.test(c) && !isDryRun(c)
  const isPushed = ran.some(pushes)
    ? !isError && !NOT_PUSHED.test(output)
    : everyRun(command).some(pushes) && PUSHED.test(output) && !NOT_PUSHED.test(output)
  const isInstalled = !isError && ran.some(c => INSTALL.test(c) && !isDryRun(c))
  const isStashed = !isError && ran.some(c => STASH.test(c)) && !NOTHING_STASHED.test(output)
  const isRebased =
    !isError &&
    ran.some(c => REBASE.test(c) && !words(c).some(w => NOT_REBASING.has(w))) &&
    !NOTHING_REBASED.test(output) &&
    !CONFLICT.test(output)
  const isLinted = !isError && ran.some(c => LINT.test(c) && !isAsking(c))
  return [
    ...(isPushed ? (['push'] as const) : []),
    ...(isInstalled ? (['boxes'] as const) : []),
    ...(isStashed ? (['stash'] as const) : []),
    ...(isRebased ? (['rebase'] as const) : []),
    ...(isLinted ? (['sparkle'] as const) : []),
    ...(everyRun(command).some(isRmRf) ? (['eyes'] as const) : []),
    ...(CONFLICT.test(output) ? (['confused'] as const) : []),
  ]
}

// What a finished tool call means to the Pokémon, its smaller moments after (a conflict's confusion goes last, over
// a faint the failed merge may bring).
export function classify(
  tool: string,
  command: string | undefined,
  isError: boolean,
  streak: number,
  output?: string,
): Outcome {
  const outcome = judge(tool, command, isError, streak, output)
  if (tool !== 'Bash' || command === undefined) return outcome
  return { ...outcome, happenings: [...outcome.happenings, ...moments(command, isError, output)] }
}

// What a finished tool call means to the Pokémon. A failing test, build or edit faints it; a plain
// command failing (grep finding nothing) only counts toward a streak. Passing tests and commits cheer.
// A test whose result a pipe, `;` or `||` hides (`pytest | tail`) is judged by the summary in `output`,
// and so is one that passed before a later command failed (`npm test && git commit`).
function judge(tool: string, command: string | undefined, isError: boolean, streak: number, output = ''): Outcome {
  if (EDITS.has(tool)) return { happenings: isError ? ['tool-error'] : [], xp: 0, streak }
  if (tool !== 'Bash' || command === undefined) return { happenings: [], xp: 0, streak }
  const ran = deciders(command)
  const failed: Outcome = { happenings: ['tool-error'], xp: 0, streak: 0 }
  const isCommitted = !isError && ran.some(isCommit)
  const committed: Outcome = { happenings: ['cheer'], xp: XP.commit, streak: 0 }
  // A passing test; when the same call also committed (`npm test && git commit`), both events count.
  const passed: Outcome = { ...committed, xp: XP.tests + (isCommitted ? XP.commit : 0) }
  const isTest = ran.some(isTestRun)
  if (isTest || everyRun(command).some(isTestRun)) {
    const read = testVerdict(output)
    // An exit tells of the last command: of a test that is the last one, for sure.
    const isKnown = isTest && (!isError || isTestRun(ran.at(-1)!))
    // npm says nothing of a script that needn't be there.
    if (isTest && (read === 'none' || (!output.trim() && ran.some(c => c.includes(' --if-present')))))
      return isCommitted ? committed : { happenings: [], xp: 0, streak: isError ? streak : 0 }
    // A script can hide a failure too (`jest || true`): with an exit that says otherwise, neither.
    if (isKnown ? !isError && read !== 'failed' : !isTest && read === 'passed' && !isCut(command, output)) return passed
    // A failed test pays nothing; a commit that went through after it (`npm test; git commit`) is still its own event.
    if (isKnown ? isError : read === 'failed' || (isTest && read === null)) return isCommitted ? committed : failed
  }
  if (isError && ran.some(c => BUILD.test(c))) return { happenings: ['tool-error'], xp: 0, streak: 0 }
  if (isCommitted) return committed
  // A commit whose status a pipe hides (`git commit -m x | tail -3`) went through when git printed its summary.
  if (!isError && everyRun(command).some(isCommit) && COMMITTED.test(output)) return committed
  if (!isError) return { happenings: [], xp: 0, streak: 0 }
  return streak + 1 >= STREAK
    ? { happenings: ['tool-error'], xp: 0, streak: 0 }
    : { happenings: [], xp: 0, streak: streak + 1 }
}
