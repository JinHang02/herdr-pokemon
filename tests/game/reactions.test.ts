import { expect, test } from 'claude-code/testing'

import { classify, newCommits, STREAK, testVerdict } from '../../src/game/reactions'

test('failing tests faint, passing tests cheer and earn xp', () => {
  expect(classify('Bash', 'pytest -q', true, 0)).toEqual({ happenings: ['tool-error'], xp: 0, streak: 0 })
  expect(classify('Bash', 'pytest -q', false, 2)).toEqual({ happenings: ['cheer'], xp: 5, streak: 0 })
  for (const cmd of [
    'docker compose run --rm app bash -lc "pytest tests/x.py"',
    'claude plugin test ./mod',
    'npm test',
    'pnpm run test -- --watch=false',
    'go test ./...',
    'cargo test',
  ])
    expect(classify('Bash', cmd, false, 0).happenings).toEqual(['cheer'])
})

test('a failing build or lint faints; a passing lint only sparkles', () => {
  for (const cmd of ['npx tsc -p .', 'ruff check .', 'npm run build', 'make all', 'docker compose build engine'])
    expect(classify('Bash', cmd, true, 0).happenings).toEqual(['tool-error'])
  expect(classify('Bash', 'ruff check .', false, 0)).toEqual({ happenings: ['sparkle'], xp: 0, streak: 0 })
  expect(classify('Bash', 'make all', false, 0)).toEqual({ happenings: [], xp: 0, streak: 0 })
})

test('a commit cheers and earns the most xp', () => {
  expect(classify('Bash', 'git commit -m "fix"', false, 0)).toEqual({ happenings: ['cheer'], xp: 10, streak: 0 })
  expect(classify('Bash', 'git -C repo commit -am x', false, 0).xp).toBe(10)
  expect(classify('Bash', 'git status', false, 0).xp).toBe(0)
})

test('a plain command failing (grep finding nothing) only faints on a streak', () => {
  let streak = 0
  const seen: string[][] = []
  for (let i = 0; i < STREAK; i++) {
    const out = classify('Bash', 'grep -rn nothing .', true, streak)
    streak = out.streak
    seen.push(out.happenings)
  }
  expect(seen).toEqual([[], [], ['tool-error']])
  expect(streak).toBe(0)
  expect(classify('Bash', 'grep x', true, 1).streak).toBe(2)
  expect(classify('Bash', 'ls', false, 2).streak).toBe(0)
})

test('a failed edit faints; other tools are ignored', () => {
  expect(classify('Edit', undefined, true, 1)).toEqual({ happenings: ['tool-error'], xp: 0, streak: 1 })
  expect(classify('Write', undefined, false, 0).happenings).toEqual([])
  expect(classify('Read', undefined, true, 0).happenings).toEqual([])
  expect(classify('WebFetch', undefined, true, 2).streak).toBe(2)
})

const xpFor = (cmd: string, isError = false) => classify('Bash', cmd, isError, 0)

test('only a command that runs a test counts, wherever it sits in a chain or behind a wrapper', () => {
  for (const cmd of [
    'cd api && pytest',
    'python -m pytest tests/',
    'uv run pytest',
    'FOO=1 npx jest',
    'npm t',
    'make test',
    'deno test',
    './gradlew test',
    './mvnw test',
    'bundle exec rspec',
    'npx playwright test',
    'docker compose run --rm app pytest -q',
    'docker exec web sh -c "cd /app && npm test"',
    'node --import ./loader.mjs --test x.test.ts',
    'swift test',
    'bazel test //...',
    './manage.py test',
    'yarn jest',
    'coverage run --source=. -m pytest',
    // Its options are the wrapper's, some with a value.
    'nice -n 15 npm test',
    'nice -15 npm test',
    'timeout -k 5 60 npm test',
    'timeout --signal=KILL 5m pytest',
    'time -p npm test',
    'env -u CI A=b npx jest',
    'stdbuf -oL -e L pytest',
    'caffeinate -i npm test',
    'caffeinate -t 60 npm test',
    'ionice -c 3 nice -n 15 pytest',
    'sudo -u me -E pytest',
    'cd x && (time nice -n 15 bash -c "npm test")',
    'npx -y jest',
    'npx --package jest -- jest --ci',
    'npm exec -c "jest --ci"',
    'uv run --extra dev pytest',
    'uv run -m pytest',
    'python3.12 -W error -m pytest',
    'poetry run python -m unittest',
    'bin/rspec',
    // As they are typed on Windows.
    '.\\gradlew.bat test',
    '.\\mvnw.cmd test',
    'npm.cmd test',
    'py -m pytest',
    'py -3.12 -m pytest tests',
    '.venv/Scripts/python.exe -m pytest',
    '.venv\\Scripts\\python -m pytest',
    '& C:\\dev\\app\\.venv\\Scripts\\pytest.exe',
  ])
    expect(xpFor(cmd)).toEqual({ happenings: ['cheer'], xp: 5, streak: 0 })
  for (const cmd of [
    'cat jest.config.js',
    'grep -rn "pytest" docs/',
    'which tsc',
    'node cli.js --test',
    'nice -n 15 ls',
    'time',
    'sudo -u jest ls',
    'timeout 60 grep pytest x',
    'nyc report',
    'npx -y',
    'python3 -m venv pytest',
    'python3 run.py -m pytest',
    'uv run --extra pytest ls',
    'npm exec ls jest',
    // Not known: the guide says so.
    'flutter test',
    'mix test',
    'xcodebuild test',
    'composer test',
    'cargo nextest run',
    './scripts/test.sh',
    'mvn -q test',
    './gradlew :app:test',
    'pnpm --filter web test',
    'npm --prefix web test',
    'echo "remember to git commit"',
    'git log --grep="git commit"',
    'git commit --dry-run',
    'git commit-tree abc',
  ])
    expect(xpFor(cmd)).toEqual({ happenings: [], xp: 0, streak: 0 })
  // Installing a test runner runs no tests: only an install's boxes.
  for (const cmd of ['pip install pytest', 'npm install -D vitest'])
    expect(xpFor(cmd)).toEqual({ happenings: ['boxes'], xp: 0, streak: 0 })
})

test('a pipe, a `;` or a `||` hides how a test went: the summary in its output decides, or nothing does', () => {
  for (const cmd of ['pytest 2>&1 | tail -20', 'pytest; echo done', 'pytest || true']) {
    expect(xpFor(cmd)).toEqual({ happenings: [], xp: 0, streak: 0 })
    expect(xpFor(cmd, true)).toEqual({ happenings: [], xp: 0, streak: 1 })
    expect(classify('Bash', cmd, false, 0, '===== 12 passed in 0.34s =====')).toEqual({
      happenings: ['cheer'],
      xp: 5,
      streak: 0,
    })
    expect(classify('Bash', cmd, false, 2, '===== 1 failed, 11 passed in 0.4s =====')).toEqual({
      happenings: ['tool-error'],
      xp: 0,
      streak: 0,
    })
    // Cut off before the summary (`| head`): no way to tell.
    expect(classify('Bash', cmd, false, 0, 'collected 12 items\ntests/test_x.py ....')).toEqual({
      happenings: [],
      xp: 0,
      streak: 0,
    })
  }
  // Seen to have passed, it needs no summary: one that names what was left out only is no proof that none ran.
  for (const [cmd, said] of [
    ['npm test', '  1 test passed\n  1 test skipped'],
    ['swift test', 'Executed 0 tests, with 0 failures\n✔ Test run with 2 tests in 1 suite passed after 0.001 seconds.'],
    [
      'swift test',
      'Executed 3 tests, with 0 failures\n✔ Test run with 0 tests in 0 suites passed after 0.001 seconds.',
    ],
  ] as const)
    expect(classify('Bash', cmd, false, 0, said).xp).toBe(5)
  // Output only matters for a test whose result is hidden: a plain command's output is never read.
  expect(classify('Bash', 'cat report.txt', false, 0, '3 passed').happenings).toEqual([])
  // A plain command failing never faints at once, even when it names a tool.
  for (const cmd of ['grep -rn "pytest" x', 'ls | grep jest', 'grep make Makefile'])
    expect(xpFor(cmd, true).happenings).toEqual([])
})

test('a commit message or heredoc never splits the command', () => {
  expect(xpFor('git commit -m "fix; tests | ok"').xp).toBe(10)
  expect(xpFor(`git add . && git commit -m "$(cat <<'EOF'\nfix: it's done | ok; really\nEOF\n)"`).xp).toBe(10)
})

const dotnet = (how: string, project: string) =>
  `${how}!  - Failed:     ${how === 'Failed' ? 1 : 0}, Passed:     3, Skipped:     0, Total:     4, Duration: 12 ms - ${project}.Tests.dll (net8.0)`

test("each test runner's summary reads as passed or failed", () => {
  const passed = [
    '======================== 12 passed in 0.34s =========================',
    'Tests:       5 passed, 5 total',
    ' Test Files  2 passed (2)\n      Tests  9 passed (9)',
    'ok  \texample.com/pkg\t0.012s',
    'test result: ok. 3 passed; 0 failed; 0 ignored',
    '  4 passing (12ms)',
    '5 examples, 0 failures',
    'Ran 4 tests in 0.001s\n\nOK',
    'Passed!  - Failed:     0, Passed:     5, Skipped:     0',
    // Known to fail, or passed at the second try.
    ' Test Files  1 passed (1)\n      Tests  3 passed | 1 expected fail (4)',
    '======= 3 passed, 1 xfailed in 0.1s =======',
    '  1 flaky\n    a.spec.ts:3:1 › slow\n  3 passed (2.1s)',
    // A log's line is no summary.
    'validate: 2 errors expected\nTests:       5 passed, 5 total',
  ]
  const failed = [
    '=================== 1 failed, 11 passed in 0.40s ===================',
    '========== 1 error in 0.12s ==========',
    'Tests:       1 failed, 4 passed, 5 total',
    ' Tests  1 failed | 3 passed (4)',
    '--- FAIL: TestX (0.00s)\nFAIL\nFAIL\texample.com/pkg\t0.01s',
    'test result: FAILED. 2 passed; 1 failed; 0 ignored',
    '  4 passing (12ms)\n  1 failing',
    '5 examples, 2 failures',
    'FAILED (failures=1)',
    // Failed, then run again: which of two runs is the later try, and which another package, can't be told.
    'Tests:       1 failed, 4 passed, 5 total\nTime: 1 s\n\nTests:       5 passed, 5 total',
    ' Test Files  1 failed (1)\n      Tests  1 failed (1)\n   Duration  1s\n\n Test Files  1 passed (1)\n      Tests  1 passed (1)',
    '  1 failed\n    a.spec.ts:3:1 › one\n\nRunning 1 test using 1 worker\n\n  1 passed (1s)',
    `${dotnet('Failed', 'A')}\n${dotnet('Passed', 'B')}\n${dotnet('Passed', 'A')}\n${dotnet('Passed', 'B')}`,
    'Failed!  - Failed:     2, Passed:     3',
    'npm ERR! Test failed.  See above for more details.',
    // The failure first, what passed after it.
    ' Test Files  1 failed | 3 passed (4)\n      Tests  10 passed (10)\n   Start at  10:00:00',
    'Test Suites: 1 failed, 2 passed, 3 total\nTests:       5 passed, 5 total\nSnapshots:   0 total',
    'Test Suites: 1 failed, 1 total\nTests:       1 failed, 5 passed, 6 total\nSnapshots:   2 passed, 2 total',
    '  1 failed\n    [chromium] › a.spec.ts:3:1 › one ─────\n  1 flaky\n    a.spec.ts:9:1 › two\n  4 passed (5.2s)',
    `${dotnet('Failed', 'A')}\nStarting test execution, please wait...\n${dotnet('Passed', 'B')}`,
    'test result: FAILED. 1 passed; 1 failed\ntest result: ok. 3 passed; 0 failed\nerror: 1 target failed:\n    `--lib`',
  ]
  for (const out of passed) expect(testVerdict(out)).toBe('passed')
  for (const out of failed) expect(testVerdict(out)).toBe('failed')
  expect(testVerdict('collected 12 items')).toBeNull()
})

const quiet = { happenings: [], xp: 0, streak: 0 }
const cheer = { happenings: ['cheer'], xp: 5, streak: 0 }

test('a `$(...)` inside double quotes never hides what follows it', () => {
  expect(xpFor('cd "$(git rev-parse --show-toplevel)" && pytest -q')).toEqual(cheer)
  expect(xpFor('echo "now: $(date)"; git commit -m x').xp).toBe(10)
  expect(xpFor('git commit -m "bump to $(cat VERSION); ok"').xp).toBe(10)
})

test('a wrapper runs the command after its options and target, quoted as one string or not', () => {
  for (const cmd of [
    'ssh host "pytest -q"',
    "ssh host 'cd app && pytest'",
    'ssh -p 2222 -i ~/.ssh/key host pytest -q',
    'docker compose run --rm --no-deps -v "$PWD":/opt -w /opt --entrypoint bash ai-agents-canvas -lc "pytest -q"',
    'docker run --rm -v "$PWD":/w -w /w node:22 npm test',
    'kubectl exec -it -n prod web -- pytest',
    'ssh host docker exec app pytest',
    'nix develop -c pytest',
    'devbox run pytest',
  ])
    expect(xpFor(cmd)).toEqual(cheer)
  expect(xpFor('ssh host "cd app && git commit -m x"').xp).toBe(10)
})

test("a wrapper's command that only mentions a test or commit is a plain command", () => {
  for (const cmd of [
    'docker exec app grep -rn pytest .',
    'ssh host echo git commit done',
    'ssh host cat pytest.ini',
    'docker compose run --rm app echo npm test',
    'echo bash -c "pytest"',
  ]) {
    expect(xpFor(cmd)).toEqual(quiet)
    expect(xpFor(cmd, true)).toEqual({ happenings: [], xp: 0, streak: 1 })
  }
})

test('a heredoc body is never read as commands, and a quoted message never makes a dry run', () => {
  expect(xpFor("git commit -F - <<'EOF'\nFix\nEOF").xp).toBe(10)
  expect(xpFor('git commit -F- <<EOF\nfix; tests | ok\nEOF\n').xp).toBe(10)
  expect(xpFor("cat > notes.md <<-'EOF'\n\tgit commit -m x\n\tEOF\ngit commit -m y").xp).toBe(10)
  expect(classify('Bash', "cat > t.sh <<'EOF'\npytest -q\nEOF", false, 0, '3 passed')).toEqual(quiet)
  expect(xpFor('grep -q x <<< "$out"\npytest')).toEqual(cheer)
  expect(xpFor('git commit -m "handle the --dry-run flag"').xp).toBe(10)
  expect(xpFor('git commit --dry-run -m "x"').xp).toBe(0)
})

test('a comment is no command, and its apostrophe opens no quote', () => {
  for (const cmd of [
    "# Let's run the tests\nnpm test",
    "cd web # it's here\nnpm test",
    "npm test # don't watch; ls",
    "(cd web;# the app's\nnpm test)",
    'curl http://x/#a; npm test',
    `bash -c "# it's\nnpm test"`,
    'echo ${a#b} $# "# no" \'# no\'; npm test',
    `echo "$(date # it's now\n)"; npm test`,
  ])
    expect(xpFor(cmd)).toEqual(cheer)
  for (const cmd of ['ls # then; npm test', 'ls\n# npm run build && npm test', '# later: rm -rf x; rm -rf y\nls'])
    expect(xpFor(cmd)).toEqual(quiet)
  expect(newCommits("# Commit what's done\ngit commit -m x # git commit --amend; git commit --amend")).toEqual([true])
})

test('a command over several lines, and a script of several handed to a shell, are read as the shell reads them', () => {
  for (const cmd of [
    'cd web && \\\n  npm test',
    'FOO=1 \\\n  npm test',
    'docker run --rm \\\n  -v x:/y \\\n  node:22 npm test',
    'npm \\\n  test',
    "bash -c 'cd web\nnpm test'",
    "docker compose exec -T web sh -c '\n  set -e\n  npm test\n'",
    'ssh host "cd app\npytest -q"',
  ])
    expect(xpFor(cmd)).toEqual(cheer)
  expect(xpFor('git add -A && \\\n  git commit -m x').xp).toBe(10)
  expect(xpFor("bash -c 'npm test\nls'")).toEqual(quiet)
  // What asks for the passes alone hides the failures, on whichever line it does.
  for (const filter of ["awk '\n/passed/ {print}\n'", 'grep \\\n  passed'])
    expect(classify('Bash', `npm test | ${filter}`, false, 0, 'Tests: 5 passed, 5 total').xp).toBe(0)
})

test('a test whose result is hidden inside a script handed to a shell is judged by its summary too', () => {
  for (const cmd of [
    `docker compose exec -T web sh -c 'npm test 2>&1 | tail -20'`,
    `ssh host 'cd app; pytest; echo done'`,
    `bash -c '(pytest) || true' 2>&1 | cat`,
  ]) {
    expect(classify('Bash', cmd, false, 0, '5 passed in 0.1s')).toEqual(cheer)
    expect(classify('Bash', cmd, false, 0, '1 failed, 4 passed in 0.1s').happenings).toEqual(['tool-error'])
    expect(classify('Bash', cmd, false, 0, 'collected 5 items')).toEqual(quiet)
  }
  // A filter in there hides the failures as one outside does.
  expect(classify('Bash', `bash -c 'pytest | grep passed'`, false, 0, '5 passed in 0.1s')).toEqual(quiet)
  expect(classify('Bash', `bash -c 'pytest | head -1'`, false, 0, '5 passed in 0.1s')).toEqual(quiet)
})

test('a subshell or a quoted script whose output goes elsewhere still runs its test', () => {
  for (const cmd of [
    '(cd web && npm test) 2>&1',
    '(cd web; npm test) > out.txt 2>&1',
    '(npm test) &> "$LOG"',
    '(npm test 2>&1)',
    'npm test>log 2>&1',
    'npm test&>log',
    `bash -euo pipefail -c 'npm test'`,
    `bash -x --norc -o errexit -lc "npm test">log`,
  ])
    expect(xpFor(cmd)).toEqual(cheer)
  for (const cmd of [
    '(cd web && npm test) 2>&1 | tail -20',
    '(cd web; pytest -q) 2>&1 | tee out.txt; ls',
    `bash -c 'cd web && npm test' 2>&1 | tail -20`,
    'docker compose exec -T web sh -c "npm test" 2>&1 | tail -20',
    `ssh host 'cd app && pytest' < /dev/null 2> err.txt | cat`,
  ]) {
    expect(classify('Bash', cmd, false, 0, '5 passed in 0.1s')).toEqual(cheer)
    expect(classify('Bash', cmd, false, 0, '1 failed, 4 passed in 0.1s').happenings).toEqual(['tool-error'])
  }
  expect(newCommits('(cd web && git commit --amend) 2>&1 | tail -3')).toEqual([false])
})

test('a subshell, `timeout`, a path to the runner, a quoted env value and `test:*` scripts still run a test', () => {
  for (const cmd of [
    '(cd plugin && npm test)',
    '(pytest)',
    'timeout 300 pytest',
    'timeout -k 5 10m npm test',
    '.venv/bin/pytest -q',
    './node_modules/.bin/vitest run',
    'FOO="a b" pytest',
    'npm run test:unit',
    'pnpm test:e2e',
  ])
    expect(xpFor(cmd)).toEqual(cheer)
})

test('a failed run that prints what passed last faints, by its exit or behind a pipe', () => {
  const out = ' Test Files  1 failed | 3 passed (4)\n      Tests  10 passed (10)'
  const faint = { happenings: ['tool-error'], xp: 0, streak: 0 }
  expect(classify('Bash', 'npx vitest run', true, 0, out)).toEqual(faint)
  expect(classify('Bash', 'npx vitest run | tail', false, 0, out)).toEqual(faint)
})

test("a commit's message, which git prints again, says nothing about the tests before it", () => {
  const told = (tests: string, message: string) => `${tests}\n[main 1a2b3c4] ${message}\n 1 file changed`
  expect(testVerdict(told('5 passed', 'Fix 2 failing tests'))).toBe('passed')
  expect(testVerdict(told('1 failed, 4 passed', 'Now 10 passed'))).toBe('failed')
  expect(testVerdict(told('', '10 passed'))).toBeNull()
  const run = (tests: string, message: string) =>
    classify('Bash', 'npm test | tail; git commit -m x', false, 0, told(tests, message)).xp
  expect([run('5 passed', 'Fix 2 failing tests'), run('1 failed', '10 passed')]).toEqual([15, 10])
})

test('tests that passed before a later command failed are not a failed test run', () => {
  const out = 'Tests:       5 passed, 5 total\nerror: pre-commit hook failed'
  expect(classify('Bash', 'npm test && git commit -m x', true, 0, out)).toEqual({ happenings: [], xp: 0, streak: 1 })
  expect(classify('Bash', 'npm test && npm run build', true, 0, out)).toEqual({
    happenings: ['tool-error'],
    xp: 0,
    streak: 0,
  })
  expect(classify('Bash', 'npm test && git commit -m x', true, 0, 'Tests: 1 failed, 4 passed').happenings).toEqual([
    'tool-error',
  ])
  expect(xpFor('npm test && git commit -m x', true).happenings).toEqual(['tool-error'])
})

test('one call that passes a test and commits is both events: both XP, so ₽50 and ₽100', () => {
  const both = { happenings: ['cheer'], xp: 15, streak: 0 }
  expect(xpFor('npm test && git commit -m x')).toEqual(both)
  expect(xpFor('git commit -m x && npm test')).toEqual(both)
  expect(xpFor('cd api && pytest && git add . && git commit -m x')).toEqual(both)
  // Two commits, or a lone test or commit, are one event each.
  expect(xpFor('git commit -m a && git commit -m b').xp).toBe(10)
  expect(xpFor('npm test').xp).toBe(5)
  // A test that hides its result behind a pipe, passing, then a commit.
  expect(classify('Bash', 'pytest | tail -3 && git commit -m x', false, 0, '5 passed in 0.1s').xp).toBe(15)
  // A test pays only when it passed.
  const [P, F] = ['Tests: 5 passed, 5 total', 'Tests: 1 failed, 4 passed']
  expect(classify('Bash', 'npm test; git commit -m x', false, 0, F)).toEqual({
    happenings: ['cheer'],
    xp: 10,
    streak: 0,
  })
  expect(classify('Bash', 'npm test; git commit -m x', false, 0, P).xp).toBe(15)
  expect(classify('Bash', 'npm test && git commit -m x', false, 0, P).xp).toBe(15)
  expect(classify('Bash', 'git commit -m x && npm test', false, 0, P).xp).toBe(15)
  // A passing test then a failing commit: with `;` the test is paid, with `&&` nothing is (as before).
  expect(classify('Bash', 'npm test; git commit -m x', true, 0, P).xp).toBe(5)
  expect(classify('Bash', 'npm test && git commit -m x', true, 0, P).xp).toBe(0)
  // A failed test and a failed commit earn nothing.
  expect(classify('Bash', 'npm test; git commit -m x', true, 0, F).xp).toBe(0)
  // A failed test earns nothing.
  expect(classify('Bash', 'npm test && git commit -m x', true, 0, 'Tests: 5 passed, 5 total').xp).toBe(0)
  expect(xpFor('npm test && git commit -m x', true).happenings).toEqual(['tool-error'])
})

test('a runner asked for its version, help or test list runs no tests', () => {
  for (const cmd of [
    'pytest --version',
    'pytest -h',
    'pytest --collect-only -q',
    'pytest --co',
    'jest --listTests',
    'vitest --help',
    'cargo test --no-run',
  ]) {
    expect(xpFor(cmd)).toEqual(quiet)
    expect(xpFor(cmd, true)).toEqual({ happenings: [], xp: 0, streak: 1 })
  }
})

test('odd commands and long blank output are read at once', () => {
  const start = performance.now()
  classify('Bash', `timeout ${'-s -9 '.repeat(24)}x`, false, 0, '')
  classify('Bash', 'git push 2>&1 | tail', false, 0, `${'\n'.repeat(3000)}x`)
  classify('Bash', 'npm test', false, 0, `${'\n'.repeat(60_000)}x`)
  for (const word of ['env ', 'npx ', 'ssh a ']) classify('Bash', word.repeat(1200), false, 0, '')
  expect(performance.now() - start < 1000).toBe(true)
})
