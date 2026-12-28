// What test runs really look like, and how they went: 'zero' ran nothing, 'unknown' can't be told from what is left.
// `exit`: what the agent saw the command end with, which a pipe, `;` or `||` hides.
export type Went = 'passed' | 'failed' | 'zero' | 'unknown'
export type Case = [name: string, went: Went, command: string, output: string, exit?: number]

const E = '\x1b['
const NODE = (pass: number, fail: number, mark = 'ℹ') =>
  ['tests', 'suites', 'pass', 'fail', 'cancelled', 'skipped', 'todo']
    .map((k, i) => `${mark} ${k} ${[pass + fail, 0, pass, fail, 0, 0, 0][i]}`)
    .join('\n') + `\n${mark} duration_ms 52.1`
const VITEST = ' Test Files  2 passed (2)\n      Tests  9 passed (9)\n   Start at  10:00:00\n   Duration  312ms'
const VITEST_BAD =
  ' FAIL  src/a.test.ts > adds\n\n Test Files  1 failed | 1 passed (2)\n      Tests  1 failed | 8 passed (9)\n   Start at  10:00:00\n   Duration  312ms'
const JEST =
  'PASS src/a.test.ts\n\nTest Suites: 1 passed, 1 total\nTests:       5 passed, 5 total\nSnapshots:   2 passed, 2 total\nTime:        0.6 s\nRan all test suites.'
const JEST_BAD =
  'FAIL src/a.test.ts\n  ● adds\n\nTest Suites: 1 failed, 1 total\nTests:       1 failed, 4 passed, 5 total\nSnapshots:   2 passed, 2 total\nTime:        0.6 s\nRan all test suites.'
const TITLE = '    [chromium] › a.spec.ts:3:1 › adds ─────────────'
// Its dots, the default where CI is set, and its list: as 1.66.1 printed them.
const PLAYWRIGHT = 'Running 5 tests using 1 worker\n·····\n  5 passed (237ms)'
const PLAYWRIGHT_LIST =
  'Running 3 tests using 1 worker\n\n  ✓  1 a.spec.js:1:49 › one (1ms)\n  ✓  2 a.spec.js:1:68 › two (0ms)\n  -  3 a.spec.js:1:92 › three\n\n  1 skipped\n  2 passed (214ms)'
const PLAYWRIGHT_BAD = `Running 5 tests using 1 worker\n··F··\n\n  1) a.spec.ts\n\n  1 failed\n${TITLE}\n  4 passed (3.2s)`
const PYTEST = 'tests/test_a.py ....    [100%]\n\n============== 4 passed in 0.12s =============='
const PYTEST_BAD =
  'tests/test_a.py .F..\n=========== FAILURES ===========\nE   assert 1 == 2\n=========== short test summary info ===========\nFAILED tests/test_a.py::test_b - assert 1 == 2\n========= 1 failed, 3 passed in 0.12s ========='
const MOCHA = '  sums\n    ✔ adds\n    ✔ handles 2 failed logins\n\n\n  2 passing (8ms)'
const MOCHA_BAD =
  '  sums\n    ✔ adds\n    1) subtracts\n\n\n  1 passing (8ms)\n  1 failing\n\n  1) sums subtracts:\n     AssertionError'
const GO = 'ok  \texample.com/a\t0.012s\nok  \texample.com/b\t(cached)'
const GO_BAD =
  '--- FAIL: TestX (0.00s)\n    a_test.go:9: no\nFAIL\nFAIL\texample.com/a\t0.012s\nok  \texample.com/b\t0.010s\nFAIL'
const GO_LONG = 'ok  \texample.com/a\t0.012s\n'.repeat(20).trimEnd()
const CARGO =
  'running 3 tests\ntest result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out\n\n   Doc-tests x\n\nrunning 0 tests\n\ntest result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out'
const CARGO_BAD =
  'test a ... FAILED\n\ntest result: FAILED. 2 passed; 1 failed; 0 ignored\n\nerror: test failed, to rerun pass `--lib`'
// Its line reporter goes up a line before each, and leaves none empty before the counts.
const LINE = (n: number, of: number) => `${E}1A${E}2K[${n}/${of}] [chromium] › a.spec.ts:${n}:1 › adds\n`
const PLAYWRIGHT_LINE = `Running 2 tests using 1 worker\n\n${LINE(1, 2)}${LINE(2, 2)}${E}1A${E}2K  2 passed (3.2s)`
const VITEST_CHANGED = VITEST.replace('\n', '\n   Affected  2 of 9 test files (related to 3 changed files)\n')
const noBlank = (text: string) => text.replace(/^\n/gm, '')
const last = (text: string, n: number) => text.split('\n').slice(-n).join('\n')
const first = (text: string, n: number) => text.split('\n').slice(0, n).join('\n')
// As Python 3.9, Django 4.2, bun 1.5, deno, ava, jasmine and rspec printed them, and Swift's own sources write them.
const UNITTEST = (ran: number, how: string) =>
  `${'.'.repeat(ran)}\n${'-'.repeat(70)}\nRan ${ran} tests in 0.000s\n\n${how}`
const BUN = (pass: number, skip: number, fail = 0) =>
  `bun test v1.5.0 (9749a871a)\n\na.test.js:\n\n ${pass} pass\n${skip ? ` ${skip} skip\n` : ''} ${fail} fail\nRan 3 tests across 1 file. [5.00ms]`
const SWIFT = (old: string, now: string) =>
  `Test Suite 'All tests' passed at 2026-12-28 10:00:00.000.\n\t Executed ${old} in 0.001 (0.002) seconds\n✔ Test run with ${now} after 0.001 seconds.`
// As Swift 6.3.3, turbo 2.11, nx 21 and 24, CTest 4.5, minitest, tox 4.30 and nox 2026.4 printed them; Gradle's and
// Bazel's by their sources.
const SWIFT_ALL =
  'Build complete! (2.35s)\n◇ Test run started.\n↳ Testing Library Version: 1902\n◇ Test a() started.\n✔ Test a() passed after 0.001 seconds.\n✔ Test run with 1 test in 0 suites passed after 0.001 seconds.'
const SWIFT_BAD =
  'Build complete! (0.49s)\n◇ Test run started.\n◇ Test b() started.\n✘ Test b() recorded an issue at t.swift:3:18: Expectation failed: 2 == 3\n✘ Test b() failed after 0.001 seconds with 1 issue.\n✘ Test run with 2 tests in 0 suites failed after 0.001 seconds with 1 issue.'
const GRADLE = (...tasks: string[]) =>
  `${tasks.map(t => `> Task :${t}\n`).join('')}\nBUILD SUCCESSFUL in 3s\n4 actionable tasks: 4 executed`
const TURBO = (ok: number, all: number, how = '') =>
  `a:test: cache miss, executing 6c3d65ebb4326812\na:test: \na:test: > a@1.0.0 test\n${how}\n Tasks:    ${ok} successful, ${all} total\nCached:    0 cached, ${all} total\n  Time:    187ms ${ok < all ? '\nFailed:    b#test\n\n ERROR  run failed: command  exited (1)' : ''}`
const NX = (how: string) => `\n NX   ${how}\n\n\n  Run duration:      244ms\n  Cache:             0/2 hit (0%)`
const CTEST = (how: string) =>
  `Test project /x/b\n    Start 1: a\n1/2 Test #1: a ................................   Passed    0.00 sec\n\n${how}\n\nTotal Test time (real) =   0.00 sec`
const MINITEST = (how: string) => `# Running:\n\n.S\n\nFinished in 0.000258s, 7751.9419 runs/s.\n\n${how}`
const TOX_BAD =
  'b: commands[0]> pytest\n5 passed in 0.12s\n  a: FAIL code 1 (0.60=setup[0.59]+cmd[0.01] seconds)\n  b: OK (0.56=setup[0.55]+cmd[0.00] seconds)\n  evaluation failed :( (1.17 seconds)'
const NOX_BAD =
  '5 passed in 0.12s\nnox > Session b was successful.\nnox > Ran 2 sessions:\nnox > * a: failed\nnox > * b: success'
// As nox 2026.12 printed them. One session alone gets no list, and one that took longer than a moment tells its time.
const NOX = (...ends: string[]) =>
  `nox > Running session a\nnox > pytest -q\n.    [100%]\n1 passed in 0.12s\n${ends.map(e => `nox > ${e}`).join('\n')}`
const MAVEN = '[INFO] Tests run: 5, Failures: 0, Errors: 0, Skipped: 1\n[INFO] \n[INFO] BUILD SUCCESS'
const COMMITTED = '[main 1a2b3c4] Fix 2 failing tests\n 1 file changed, 1 insertion(+)'

export const CASES: Case[] = [
  // Run plainly.
  ['vitest', 'passed', 'npx vitest run', VITEST],
  ['vitest', 'failed', 'npx vitest run', VITEST_BAD, 1],
  ['jest', 'passed', 'npx jest', JEST],
  ['jest', 'failed', 'npx jest', JEST_BAD, 1],
  ['playwright', 'passed', 'npx playwright test', PLAYWRIGHT],
  ['playwright', 'failed', 'npx playwright test', PLAYWRIGHT_BAD, 1],
  ['pytest', 'passed', 'pytest', PYTEST],
  ['pytest', 'failed', 'pytest', PYTEST_BAD, 1],
  ['mocha, a title with a failure', 'passed', 'npx mocha', MOCHA],
  ['mocha', 'failed', 'npx mocha', MOCHA_BAD, 1],
  ['go', 'passed', 'go test ./...', GO],
  ['go', 'failed', 'go test ./...', GO_BAD, 1],
  ['cargo', 'passed', 'cargo test', CARGO],
  ['cargo', 'failed', 'cargo test', CARGO_BAD, 1],
  ['node --test', 'passed', 'npm test', NODE(5, 0)],
  ['node --test', 'failed', 'npm test', `${NODE(4, 1)}\n\n✖ failing tests:\n  Error: 3 passed`, 1],
  ['nothing printed', 'passed', 'npm test > /dev/null', ''],
  // Through a pipe that hides how it ended.
  ['vitest | tail', 'passed', 'npx vitest run 2>&1 | tail -20', VITEST],
  ['vitest | tail', 'failed', 'npx vitest run 2>&1 | tail -20', VITEST_BAD],
  ['jest | tail', 'passed', 'npx jest | tail -20', JEST],
  ['jest | tail', 'failed', 'npx jest | tail -20', JEST_BAD],
  ['playwright | tail', 'passed', 'npx playwright test | tail', PLAYWRIGHT],
  ['playwright | tail', 'failed', 'npx playwright test | tail', PLAYWRIGHT_BAD],
  ['pytest | tail', 'passed', 'pytest -q | tail -3', '....    [100%]\n4 passed in 0.12s'],
  ['pytest | tail', 'failed', 'pytest | tail -3', last(PYTEST_BAD, 3)],
  ['mocha | tail', 'passed', 'npx mocha | tail', MOCHA],
  ['mocha | tail', 'failed', 'npx mocha | tail', MOCHA_BAD],
  ['go | tail', 'passed', 'go test ./... | tail', GO],
  ['go | tail', 'failed', 'go test ./... | tail', GO_BAD],
  ['cargo | tail', 'passed', 'cargo test 2>&1 | tail', CARGO],
  ['cargo | tail', 'failed', 'cargo test 2>&1 | tail', CARGO_BAD],
  ['node --test | tail', 'passed', 'node --test; npm test | tail', NODE(5, 0)],
  ['node --test | tail', 'failed', 'npm test | tail -12', `${NODE(4, 1)}\n\n✖ failing tests:\n  Error: 3 passed`],
  // Colours, and lines that end as on Windows.
  [
    'vitest, coloured',
    'passed',
    'npx vitest run | tail',
    `${E}2m Test Files ${E}22m ${E}1m${E}32m2 passed${E}39m${E}22m${E}90m (2)${E}39m\n${E}2m      Tests ${E}22m ${E}1m${E}32m9 passed${E}39m${E}22m${E}90m (9)${E}39m`,
  ],
  [
    'vitest, coloured',
    'failed',
    'npx vitest run | tail',
    `${E}2m Test Files ${E}22m ${E}1m${E}31m1 failed${E}39m${E}22m${E}2m | ${E}22m${E}1m${E}32m1 passed${E}39m${E}22m (2)\n${E}2m      Tests ${E}22m ${E}1m${E}32m8 passed${E}39m${E}22m (8)`,
  ],
  [
    'playwright, coloured',
    'failed',
    'npx playwright test | tail',
    `${E}31m  1 failed${E}39m\n${E}31m${TITLE}${E}39m\n${E}32m  4 passed${E}39m${E}2m (3.2s)${E}22m`,
  ],
  ['node --test, coloured', 'failed', 'npm test | tail', NODE(4, 1).replace(/^.*$/gm, l => `${E}34m${l}${E}39m`)],
  ['jest, CRLF', 'passed', 'npx jest | tail', JEST.replaceAll('\n', '\r\n')],
  ['playwright, CRLF', 'failed', 'npx playwright test | tail', PLAYWRIGHT_BAD.replaceAll('\n', '\r\n')],
  ['node --test, CRLF', 'passed', 'npm test | tail', NODE(5, 0).replaceAll('\n', '\r\n')],
  ['node --test, CRLF', 'failed', 'npm test | tail', NODE(4, 1).replaceAll('\n', '\r\n')],
  // Cut.
  ['playwright, its count cut off', 'failed', 'npx playwright test | tail -2', last(PLAYWRIGHT_BAD, 2)],
  ['playwright, its titles cut off', 'failed', 'npx playwright test | tail -1', last(PLAYWRIGHT_BAD, 1)],
  ['jest, only its snapshots left', 'failed', 'npx jest | tail -3', last(JEST_BAD, 3)],
  [
    'vitest, a file that did not load cut off',
    'failed',
    'npx vitest run | tail -3',
    '      Tests  8 passed (8)\n   Start at  10:00:00\n   Duration  312ms',
  ],
  ['mocha | head', 'failed', 'npx mocha | head -6', first(MOCHA_BAD, 6)],
  ['pytest | head', 'unknown', 'pytest | head -1', first(PYTEST, 1)],
  [
    'jest | grep passed or failed',
    'passed',
    'npx jest 2>&1 | grep -E "passed|failed"',
    'Test Suites: 1 passed, 1 total\nTests:       5 passed, 5 total\nSnapshots:   2 passed, 2 total',
  ],
  ['playwright | grep passed', 'failed', 'npx playwright test | grep passed', '  4 passed (3.2s)'],
  [
    'playwright | grep passed or failed',
    'passed',
    'npx playwright test 2>&1 | grep -E "passed|failed|flaky"',
    '  2 passed (406ms)',
  ],
  ['mocha | grep passing', 'failed', 'npx mocha | grep passing', '  1 passing (8ms)'],
  ['mocha | nice grep passing', 'failed', 'npx mocha | nice -n 5 grep passing', '  1 passing (8ms)'],
  ['mocha | grep -v fail', 'failed', 'npx mocha | grep -v failing', '  1 passing (8ms)'],
  ['mocha | grep -v, more than the empty lines', 'failed', "npx mocha | grep -v '^$\\|failing'", '  1 passing (8ms)'],
  // Cut from a file, not by a pipe.
  [
    'playwright > file; tail',
    'failed',
    'npx playwright test bad.spec.ts > out.txt 2>&1; tail -3 out.txt',
    '    bad.spec.ts:1:82 › two ──────────\n  3 passed (793ms)',
  ],
  [
    'playwright > file; grep passed',
    'failed',
    'npx playwright test bad.spec.ts > out.txt 2>&1; grep passed out.txt',
    '  3 passed (793ms)',
  ],
  [
    'vitest > file; tail',
    'failed',
    'npx vitest run > out.txt 2>&1; tail -4 out.txt',
    '      Tests  2 passed | 1 skipped (3)\n   Start at  10:00:00\n   Duration  312ms',
  ],
  ['vitest > file; tail', 'passed', 'npx vitest run > out.txt 2>&1; tail -20 out.txt', VITEST],
  ['vitest > file; tail', 'failed', 'npx vitest run > out.txt 2>&1; tail -20 out.txt', VITEST_BAD],
  // Through a filter that leaves the whole summary.
  ['vitest | head', 'passed', 'npx vitest run 2>&1 | head -40', VITEST],
  ['vitest | head', 'failed', 'npx vitest run 2>&1 | head -40', VITEST_BAD],
  ['vitest | grep its counts', 'passed', 'npx vitest run 2>&1 | grep -E "Tests|Test Files"', first(VITEST, 2)],
  [
    'vitest | grep its counts',
    'failed',
    'npx vitest run 2>&1 | grep -E "Tests|Test Files"',
    ' Test Files  1 failed | 1 passed (2)\n      Tests  8 passed (8)',
  ],
  ['vitest | sed | tail', 'passed', "npx vitest run 2>&1 | sed 's/x/x/' | tail -20", VITEST],
  ['vitest | sed | tail', 'failed', "npx vitest run 2>&1 | sed 's/x/x/' | tail -20", VITEST_BAD],
  ['vitest | tail | grep -v', 'passed', 'npx vitest run 2>&1 | tail -20 | grep -v "^$"', VITEST],
  ['vitest after another grep', 'passed', 'ls | grep ok; npx vitest run 2>&1 | tail -20', VITEST],
  [
    'cargo | grep its result',
    'passed',
    'cargo test 2>&1 | grep "test result"',
    'test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out',
  ],
  [
    'cargo | grep its result',
    'failed',
    'cargo test --no-fail-fast 2>&1 | grep "test result"',
    'test result: FAILED. 2 passed; 1 failed; 0 ignored\ntest result: ok. 3 passed; 0 failed; 0 ignored',
  ],
  ['go | grep -v', 'passed', 'go test ./... | grep -v "no test files"', GO],
  ['go | grep -v', 'failed', 'go test ./... | grep -v "no test files"', GO_BAD],
  ['a commit after, no pipe', 'passed', 'npm test; git commit -m x', `Tests:       5 passed, 5 total\n${COMMITTED}`],
  // Through one that takes the failures away.
  ['vitest | grep Tests', 'failed', 'npx vitest run | grep Tests', '      Tests  8 passed (8)'],
  ['go | head', 'failed', 'go test ./... | head -1', 'ok  \texample.com/a\t0.012s'],
  ['mocha | head, its first blank lines gone', 'failed', 'npx mocha | head -n 8', first(MOCHA_BAD, 6)],
  ['go | head, no number', 'failed', 'go test ./... | head', GO + '\nok  \texample.com/c\t0.010s'.repeat(8)],
  [
    'playwright | tail, no number',
    'failed',
    'npx playwright test | tail',
    `${TITLE}\n`.repeat(9) + '  4 passed (3.2s)',
  ],
  ["go | sed -n '1,20p'", 'failed', "go test ./... 2>&1 | sed -n '1,20p'", GO_LONG],
  ["go | sed -n '11,30p'", 'failed', "go test ./... 2>&1 | sed -n '11,30p'", GO_LONG],
  ['go | sed 20q', 'failed', 'go test ./... 2>&1 | sed 20q', GO_LONG],
  ["go | awk 'NR<=20'", 'failed', "go test ./... 2>&1 | awk 'NR<=20'", GO_LONG],
  ['go > file; sed', 'failed', "go test ./... > o.txt 2>&1; sed -n '1,20p' o.txt", GO_LONG],
  ['go | sed, with room for more', 'passed', "go test ./... 2>&1 | sed -n '1,200p'", GO],
  ['go | grep ok', 'failed', 'go test ./... | grep ^ok', 'ok  \texample.com/a\t0.012s'],
  ['playwright | sed passed', 'failed', "npx playwright test | sed -n '/passed/p'", '  4 passed (3.2s)'],
  // The failures first, or in part of the run.
  [
    'vitest, a file that did not load',
    'failed',
    'npx vitest run | tail',
    ' Test Files  1 failed | 3 passed (4)\n      Tests  10 passed (10)',
  ],
  [
    'vitest, an error of no test',
    'failed',
    'npx vitest run | tail',
    ' Test Files  2 passed (2)\n      Tests  9 passed (9)\n     Errors  1 error',
  ],
  [
    'two packages, the first failed',
    'failed',
    'npm test --workspaces | tail -30',
    `${JEST_BAD}\nnpm error code 1\n${JEST}`,
  ],
  ['cargo, the first crate failed', 'failed', 'cargo test --no-fail-fast | tail', `${CARGO_BAD}\n${CARGO}`],
  [
    'go, the first package failed',
    'failed',
    'go test ./... | tail -3',
    'FAIL\texample.com/a\t0.012s\nok  \texample.com/b\t0.010s',
  ],
  ['node --test twice, the first failed', 'failed', 'npm test --workspaces | tail -40', `${NODE(4, 1)}\n${NODE(5, 0)}`],
  [
    'playwright, interrupted',
    'failed',
    'npx playwright test | tail',
    `  1 interrupted\n${TITLE}\n  3 did not run\n  2 passed (4.0s)`,
  ],
  [
    'playwright, stopped at the most failures',
    'failed',
    'npx playwright test | tail -3',
    `\n  3 did not run\n  2 passed (4.0s)`,
  ],
  [
    'playwright, flaky',
    'passed',
    'npx playwright test | tail',
    `Running 4 tests using 1 worker\n\n  1 flaky\n${TITLE}\n  3 passed (3.2s)`,
  ],
  [
    'coverage under its limit',
    'failed',
    'npx jest --coverage',
    `${JEST}\nJest: "global" coverage threshold for lines (80%) not met: 71%`,
    1,
  ],
  ['a script that hides its failure', 'failed', 'npm test', JEST_BAD],
  ['cargo, one crate failed and one is empty', 'failed', 'cargo test --no-fail-fast', `${CARGO_BAD}\n${CARGO}`, 101],
  // TAP.
  [
    'TAP',
    'passed',
    'npm test | tail',
    `TAP version 13\nok 1 - adds\nok 2 - subtracts\n1..2\n# tests 2\n# pass  2\n\n# ok`,
  ],
  [
    'TAP',
    'failed',
    'npm test | tail',
    `TAP version 13\nnot ok 1 - adds\nok 2 - subtracts\n1..2\n# tests 2\n# pass  1\n# fail  1`,
  ],
  [
    'TAP, its count cut off',
    'failed',
    'npm test 2>&1 | head -4',
    'TAP version 13\nnot ok 1 - adds\nok 2 - subtracts\nok 3 - more',
  ],
  ['TAP of node --test', 'passed', 'npm test | tail', NODE(5, 0, '#')],
  ['TAP of node --test', 'failed', 'npm test | tail', NODE(4, 1, '#')],
  // None ran.
  ['node --test, none', 'zero', 'npm test', NODE(0, 0)],
  ['node --test, none | tail', 'zero', 'npm test | tail', NODE(0, 0)],
  ['vitest, none', 'zero', 'npx vitest run --passWithNoTests', 'No test files found, exiting with code 0'],
  [
    'vitest, every one filtered out',
    'zero',
    'npx vitest run -t nothing',
    ' Test Files  1 skipped (1)\n      Tests  5 skipped (5)',
  ],
  [
    'jest, every one filtered out',
    'zero',
    'npx jest -t nothing',
    'Test Suites: 1 skipped, 0 of 1 total\nTests:       5 skipped, 5 total',
  ],
  ['mocha, none', 'zero', 'npx mocha', '\n\n  0 passing (1ms)'],
  ['go, no test files', 'zero', 'go test ./...', '?   \texample.com/a\t[no test files]'],
  ['go, none that fits', 'zero', 'go test -run Nothing ./... | tail', 'ok  \texample.com/a\t0.012s [no tests to run]'],
  ['go, one package without', 'passed', 'go test ./...', `?   \texample.com/c\t[no test files]\n${GO}`],
  [
    'cargo, none',
    'zero',
    'cargo test nothing',
    'running 0 tests\n\ntest result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 3 filtered out',
  ],
  ['pytest, none that fits', 'zero', 'pytest -k nothing', '======= 5 deselected in 0.01s =======', 5],
  ['pytest, none', 'zero', 'pytest | tail', '======= no tests ran in 0.01s ======='],
  // With more in the same call.
  ['a commit after', 'passed', 'npx jest | tail; git commit -m x', `${JEST}\n${COMMITTED}`],
  [
    'a commit after',
    'failed',
    'npx jest | tail; git commit -m x',
    `${JEST_BAD}\n[main 1a2b3c4] Now 10 passed\n 1 file changed`,
  ],
  [
    'the log after',
    'passed',
    'npx jest | tail; git log --oneline -3',
    `${JEST}\n1a2b3c4 Fix 2 failing tests\n2b3c4d5 1 failed, now not`,
  ],
  [
    'the log after',
    'failed',
    'npx jest | tail; git log --oneline -3',
    `${JEST_BAD}\n1a2b3c4 All 10 passed\n1234567 10 passed`,
  ],
  // Whose filter takes nothing from the tests.
  [
    'the log after | head',
    'passed',
    'npx jest | tail -20; git log --oneline | head -3',
    `${JEST}\n1a2b3c4 one\n2b3c4d5 two\n3c4d5e6 three`,
  ],
  ['the files after | head', 'passed', 'npx jest | tail -20; ls | head -2', `${JEST}\na.txt\nb.txt`],
  [
    'the status between > file and tail',
    'failed',
    'npx jest > o.txt 2>&1; git status; tail -4 o.txt',
    `On branch main\n${last(JEST, 4)}`,
  ],
  [
    'the newest of the logs',
    'failed',
    'npx jest > logs/2.txt 2>&1; ls -t logs/* | head -1 | xargs tail -4',
    last(JEST, 4),
  ],
  ['a line of a log', 'passed', 'npx jest | tail', `validate: 2 errors expected\n${JEST}`],
  ['a commit refused after', 'passed', 'npx jest && git commit -m x', `${JEST}\nerror: pre-commit hook failed`, 1],
  // Lines that a runner sometimes puts before its counts.
  ['playwright, line by line', 'passed', 'npx playwright test --reporter=line | tail -5', PLAYWRIGHT_LINE],
  ['playwright, a flaky one', 'passed', 'npx playwright test | tail', `×±··\n\n  1 flaky\n${TITLE}\n  4 passed (3.2s)`],
  [
    'playwright, a slow file',
    'passed',
    'npx playwright test | tail',
    '··\n  Slow test file: a.spec.ts (16.2s)\n  Consider running tests from slow files in parallel.\n  4 passed (20.1s)',
  ],
  [
    'playwright, one skipped',
    'passed',
    'CI=1 npx playwright test 2>&1 | tail -5',
    '··°\n  1 skipped\n  2 passed (218ms)',
  ],
  ['playwright, its list', 'passed', 'npx playwright test 2>&1 | tail -4', last(PLAYWRIGHT_LIST, 4)],
  [
    'playwright, its count cut off below another line',
    'failed',
    'echo DRAFT; npx playwright test | tail -1',
    'DRAFT\n  4 passed (3.2s)',
  ],
  ['playwright, its list | grep -v', 'passed', 'npx playwright test | grep -v "^$"', noBlank(PLAYWRIGHT_LIST)],
  [
    "playwright, line by line and a test's own log | grep -v",
    'passed',
    "npx playwright test --reporter=line 2>&1 | grep -v '^$'",
    noBlank(PLAYWRIGHT_LINE.replace(`${E}1A${E}2K  2`, 'bye\n  2')),
  ],
  ['playwright | grep -v', 'failed', 'npx playwright test | grep -v "^$"', noBlank(PLAYWRIGHT_BAD)],
  ['playwright | grep -v | tail', 'failed', 'npx playwright test | grep -v "^$" | tail -1', last(PLAYWRIGHT_BAD, 1)],
  ['vitest, of what changed', 'passed', 'npx vitest run --changed | tail -20', VITEST_CHANGED],
  ['pest', 'passed', 'make test | tail -3', '\n  Tests:    5 passed (10 assertions)\n  Duration: 0.12s'],
  ['pest', 'failed', 'make test | tail -3', '\n  Tests:    1 failed, 4 passed (10 assertions)\n  Duration: 0.12s'],
  // PowerShell's filters.
  ['jest | Select-Object', 'passed', 'npx jest 2>&1 | Select-Object -Last 20', JEST],
  ['jest | Select-Object', 'failed', 'npx jest 2>&1 | Select-Object -Last 4', last(JEST, 4)],
  ['jest | select', 'failed', 'npx jest 2>&1 | select -last 4', last(JEST, 4)],
  ['jest > file; Get-Content', 'passed', 'npx jest > o.txt 2>&1; Get-Content o.txt -Tail 20', JEST],
  ['jest > file; Get-Content', 'failed', 'npx jest > o.txt 2>&1; Get-Content o.txt -Tail 4', last(JEST, 4)],
  [
    'mocha > file; Get-Content',
    'passed',
    'npx mocha > o.txt; Get-Content o.txt | sls "fail|pass"',
    '  2 passing (8ms)',
  ],
  ['go | Select-Object the first', 'failed', 'go test ./... | Select-Object -First 1', 'ok  \texample.com/a\t0.012s'],
  ['go | Select-Object the first', 'passed', 'go test ./... | Select-Object -First 40', GO],
  [
    'jest | Select-String its counts',
    'passed',
    "npx jest 2>&1 | Select-String '^Test'",
    `\n${JEST.split('\n').slice(2, 4).join('\n')}\n`,
  ],
  ['jest | Select-String', 'failed', 'npx jest 2>&1 | Select-String "Tests:"', '\nTests:       5 passed, 5 total\n'],
  ['jest | findstr', 'failed', 'npx jest 2>&1 | findstr Tests:', 'Tests:       5 passed, 5 total'],
  ['mocha | sls', 'failed', 'npx mocha | sls Passing', '\n  1 passing (8ms)\n'],
  ['mocha | Select-String -NotMatch', 'failed', 'npx mocha | Select-String failing -NotMatch', '  1 passing (8ms)'],
  ['mocha | findstr /v', 'failed', 'npx mocha | findstr /v failing', '  1 passing (8ms)'],
  ['mocha | Where-Object', 'failed', "npx mocha | Where-Object { $_ -match 'passing' }", '  1 passing (8ms)'],
  ['mocha | ?', 'failed', "npx mocha | ? { $_ -notmatch 'failing' }", '  1 passing (8ms)'],
  // Beside a run that passed, one whose failure other words tell.
  [
    'cargo, a crate that does not compile',
    'failed',
    'cargo test -p a; cargo test -p b; true',
    `${CARGO}\nerror[E0425]: cannot find value \`x\` in this scope\nerror: could not compile \`b\` (lib test) due to 1 previous error`,
  ],
  [
    'phpunit',
    'failed',
    'phpunit a; phpunit b',
    'FAILURES!                               \nTests: 5, Assertions: 5, Failures: 1.\n\nOK (3 tests, 3 assertions)',
  ],
  [
    'phpunit, its first line cut off',
    'failed',
    'phpunit a | tail -2; phpunit b',
    'Tests: 5, Assertions: 5, Failures: 1.\n\nOK (3 tests, 3 assertions)',
  ],
  [
    'phpunit, an error',
    'failed',
    'phpunit a; phpunit b',
    'ERRORS!\nTests: 5, Assertions: 4, Errors: 1.\n\nOK (3 tests, 3 assertions)',
  ],
  [
    'maven',
    'failed',
    'mvn test; npx jest',
    `[ERROR] Tests run: 5, Failures: 1, Errors: 0, Skipped: 0\n[INFO] BUILD FAILURE\n${JEST}`,
  ],
  [
    'maven -q, an error',
    'failed',
    'mvn -q test; npx jest',
    `[ERROR] Tests run: 5, Failures: 0, Errors: 1, Skipped: 0\n${JEST}`,
  ],
  [
    'maven, one that passed the second time',
    'passed',
    'mvn test; npx jest',
    `[ERROR] Tests run: 2, Failures: 1, Errors: 0, Skipped: 0, Time elapsed: 0.05 s <<< FAILURE! -- in a.B\n[WARNING] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Flakes: 1\n[INFO] BUILD SUCCESS\n${JEST}`,
  ],
  [
    'gradle, not compiled',
    'failed',
    './gradlew test; npx jest',
    `FAILURE: Build failed with an exception.\n\nBUILD FAILED in 3s\n${JEST}`,
  ],
  ['make', 'failed', 'npx jest; make test; true', `${JEST}\nmake: *** [test] Error 1`],
  ['make, deeper', 'failed', 'npx jest; make test; true', `${JEST}\nmake[1]: *** [Makefile:3: test] Error 2`],
  [
    'make, an error it was told to ignore',
    'passed',
    'npx jest; make clean',
    `${JEST}\nmake: [clean] Error 1 (ignored)`,
  ],
  [
    'pytest, no such file',
    'failed',
    'pytest a; pytest b',
    'ERROR: file or directory not found: a\n\n======= no tests ran in 0.00s =======\n======= 3 passed in 0.01s =======',
  ],
  // Node's own runner, with its options before it.
  ['node --test', 'passed', 'node --test tests/x.test.ts', NODE(5, 0)],
  ['node --test', 'failed', 'node --test tests/x.test.ts', NODE(4, 1), 1],
  [
    'node --test with options',
    'passed',
    'node --disable-warning=ExperimentalWarning --import ./loader.mjs --test tests/x.test.ts',
    NODE(5, 0),
  ],
  ['tsx --test', 'passed', 'npx tsx --test tests/*.ts', NODE(5, 0)],
  ['node --test | tail', 'passed', 'cd x && node --import ./loader.mjs --test x.test.ts 2>&1 | tail -8', NODE(5, 0)],
  ['node --test | tail', 'failed', 'cd x && node --import ./loader.mjs --test x.test.ts 2>&1 | tail -8', NODE(4, 1)],
  ['node --test | grep pass', 'failed', 'node --test | grep pass', 'ℹ pass 5'],
  ['node --test, none', 'zero', 'node --test', NODE(0, 0)],
  ['a script with a --test of its own', 'zero', 'node --enable-source-maps cli.js --test', 'ready'],
  // Behind more programs that start another.
  ['uvx', 'passed', 'uvx pytest -q | tail', PYTEST],
  ['uvx, with options', 'passed', 'uvx --from pytest --with pytest-cov -p 3.13 pytest', PYTEST],
  ['uvx', 'failed', 'uvx --with-requirements r.txt pytest | tail', PYTEST_BAD],
  ['uv tool run', 'passed', 'uv tool run nox -s a', NOX('Session a was successful.')],
  ['pipx run', 'passed', 'pipx run --spec tox==4.30 tox', PYTEST],
  ['uvx, no test', 'zero', 'uvx ruff check .', 'All checks passed!'],
  ['docker-compose', 'passed', 'docker-compose exec -T web pytest', PYTEST],
  ['docker-compose', 'failed', 'docker-compose run --rm web pytest | tail', PYTEST_BAD],
  // More runners, and one started by another program.
  // Swift's other kind of tests may have failed above.
  ['swift | tail', 'failed', 'swift test | tail -1', '✔ Test run with 2 tests in 1 suite passed after 0.001 seconds.'],
  ['swift | tail', 'passed', 'swift test 2>&1 | tail -20', SWIFT_ALL],
  [
    'swift | tail, after a build of its own',
    'failed',
    'swift build | tail -1 && swift test | tail -1',
    'Build complete! (0.12s)\n✔ Test run with 2 tests in 1 suite passed after 0.001 seconds.',
  ],
  ['swift | tee', 'passed', 'swift test 2>&1 | tee out.txt', SWIFT_ALL],
  ['swift | tail', 'failed', 'swift test 2>&1 | tail -20', SWIFT_BAD],
  [
    'swift, its other kind failed | tail',
    'failed',
    'swift test 2>&1 | tail -20',
    `Build complete! (0.49s)\n${SWIFT('2 tests, with 1 failure (0 unexpected)', '2 tests in 0 suites passed')}`,
  ],
  [
    'swift, only its other kind | tail',
    'passed',
    'swift test 2>&1 | tail -20',
    `Build complete! (0.49s)\n${SWIFT('3 tests, with 1 test skipped and 0 failures (0 unexpected)', '0 tests in 0 suites passed')}`,
  ],
  [
    'swift, none that fits',
    'zero',
    'swift test --filter nothing',
    'Build complete! (0.15s)\nwarning: No matching test cases were run\n◇ Test run started.\n✔ Test run with 0 tests in 0 suites passed after 0.001 seconds.',
  ],
  ['swift, none', 'zero', 'swift test', SWIFT('0 tests, with 0 failures (0 unexpected)', '0 tests in 0 suites passed')],
  ['just', 'passed', 'just test', JEST],
  ['bazel, none', 'zero', 'bazel test //...', 'ERROR: No test targets were found, yet testing was requested', 4],
  [
    'bazel | tail',
    'passed',
    'bazel test //... | tail',
    '//a:t  PASSED in 0.1s\n\nExecuted 1 out of 1 test: 1 test passes.',
  ],
  [
    'bazel, from its cache | tail',
    'passed',
    'bazel test //... | tail',
    '//a:t  (cached) PASSED in 0.1s\n\nExecuted 0 out of 3 tests: 3 tests pass.',
  ],
  [
    'bazel | tail',
    'failed',
    'bazel test //... | tail -2; npx jest',
    `\nExecuted 2 out of 2 tests: 1 test passes and 1 fails locally.\n${JEST}`,
  ],
  ['gradle | tail', 'passed', './gradlew test 2>&1 | tail -3', GRADLE()],
  ['gradle | tail', 'failed', './gradlew test 2>&1 | tail', '> Task :test FAILED\n\nBUILD FAILED in 3s'],
  ['gradle, none', 'zero', './gradlew test', GRADLE('compileTestJava NO-SOURCE', 'test NO-SOURCE')],
  ['gradle, none | tail', 'zero', './gradlew test | tail', GRADLE('compileTestJava NO-SOURCE', 'test NO-SOURCE')],
  [
    'gradle, two projects without',
    'passed',
    './gradlew test',
    GRADLE('a:test NO-SOURCE', 'test-kit:testClasses', 'b:test', 'c:test NO-SOURCE'),
  ],
  ['turbo', 'passed', 'npx turbo test', TURBO(2, 2)],
  ['turbo | tail', 'passed', 'turbo run lint test --filter=a | tail -5', last(TURBO(2, 2), 5)],
  ['turbo | tail', 'failed', 'npx turbo run test --continue | tail', TURBO(1, 2)],
  ['turbo, its last line cut off', 'failed', 'npx turbo test | grep Tasks', ' Tasks:    1 successful, 2 total'],
  [
    'turbo, what its packages say in between | tail',
    'passed',
    'npx turbo test | tail -9',
    last(
      TURBO(
        2,
        2,
        'b:test: Test Suites: 1 passed, 1 total\na:test: Tests:       5 passed, 5 total\nb:test: Tests:       2 passed, 2 total',
      ),
      9,
    ),
  ],
  [
    'turbo after another run | tail',
    'failed',
    'npx jest | tail -3; npx turbo test | tail -20',
    `${last(JEST_BAD, 3)}\nTests:       4 passed, 4 total\n${TURBO(2, 2)}`,
  ],
  [
    'turbo, a long output of which the agent left some out',
    'passed',
    'npx turbo test 2>&1 | tee o.txt',
    `a:test: x\n... [70000 characters truncated] ...\n${TURBO(2, 2)}`,
  ],
  [
    'nx, one project after another | grep',
    'failed',
    'for p in a b; do nx test $p | grep Success; done',
    ' NX   Successfully ran target test for project b',
  ],
  ['turbo, none', 'zero', 'npx turbo test', ' WARNING  No tasks were executed as part of this run.\n' + TURBO(0, 0)],
  ['turbo, every one left out', 'zero', 'npx turbo test', TURBO(1, 1, 'a:test: Tests:       5 skipped, 5 total\n')],
  ['turbo, another script', 'zero', 'npx turbo run build', TURBO(2, 2)],
  ['nx', 'passed', 'npx nx run-many -t test', NX('2 tasks: 2 succeeded, 1 cached')],
  ['nx | tail', 'passed', 'npx nx affected --targets=lint,test,build | tail', NX('1 task: 1 succeeded')],
  ['nx | tail', 'failed', 'npx nx test b | tail', NX('3 tasks: 1 succeeded, 1 failed, 1 skipped')],
  ['nx, none', 'zero', 'npx nx run-many -t lint type-check test', NX('0 tasks: 0 succeeded')],
  ['nx 21', 'passed', 'nx test a | tail', NX('Successfully ran target test for project a')],
  [
    'nx 21',
    'failed',
    'nx run b:test | tail',
    NX('Running target test for project b failed\n\nFailed tasks:\n\n- b:test'),
  ],
  ['nx 21, none', 'zero', 'nx affected:test', NX('No tasks were run')],
  ['nx, another script', 'zero', 'nx run-many -t build --projects test', NX('2 tasks: 2 succeeded')],
  ['ctest', 'passed', 'cd b && ctest --output-on-failure | tail -5', CTEST('100% tests passed out of 2')],
  ['ctest 3', 'passed', 'ctest | tail -5', CTEST('100% tests passed, 0 tests failed out of 2')],
  ['ctest', 'failed', 'ctest | tail', CTEST('50% tests passed, 1 tests failed out of 2')],
  ['ctest, none', 'zero', 'ctest -R nothing', 'Test project /x/b\nNo tests were found!!!'],
  ['ctest -N', 'zero', 'ctest -N', 'Test project /x/b\n  Test #1: a\n\nTotal Tests: 1'],
  ['rails', 'passed', 'bin/rails test | tail', MINITEST('2 runs, 1 assertions, 0 failures, 0 errors, 1 skips')],
  ['rails', 'failed', 'bin/rails test | tail', MINITEST('2 runs, 1 assertions, 1 failures, 0 errors, 1 skips')],
  ['rails, an error', 'failed', 'rails test:system | tail -1', '2 runs, 1 assertions, 0 failures, 1 errors, 0 skips'],
  ['rails, none', 'zero', 'rails test', MINITEST('0 runs, 0 assertions, 0 failures, 0 errors, 0 skips')],
  [
    'rake, all skipped',
    'zero',
    'bundle exec rake test',
    MINITEST('2 runs, 0 assertions, 0 failures, 0 errors, 2 skips'),
  ],
  [
    'tox',
    'passed',
    'tox | tail -2',
    '  py: OK (0.84=setup[0.83]+cmd[0.00] seconds)\n  congratulations :) (0.85 seconds)',
  ],
  ['tox, its first part failed', 'failed', 'tox | tail -5', TOX_BAD],
  ['nox, its first part failed', 'failed', 'nox | tail -5', NOX_BAD],
  ['npm exec', 'passed', 'npm exec vitest run | tail', VITEST],
  ['npm exec --', 'passed', 'npm exec -- vitest run', VITEST],
  ['node --run', 'passed', 'node --run test', VITEST],
  ['django', 'passed', 'python3 manage.py test', `Found 3 test(s).\n${UNITTEST(3, 'OK')}`],
  ['django, none', 'zero', 'python3 manage.py test', `Found 0 test(s).\n${UNITTEST(0, 'OK')}`],
  ['yarn jest', 'passed', 'yarn jest', JEST],
  ['pnpm vitest | tail', 'failed', 'pnpm vitest run | tail', VITEST_BAD],
  ['coverage', 'passed', 'coverage run -m pytest && coverage report', `${PYTEST}\nTOTAL  10  0  100%`],
  ['nyc', 'passed', 'npx nyc --reporter=text mocha', MOCHA],
  ['each of some', 'passed', 'for i in 1 2; do npx jest 2>&1 | tail -20; done', `${JEST}\n${JEST}`],
  ['each of some', 'failed', 'for i in 1 2; do npx jest 2>&1 | tail -20; done', `${JEST_BAD}\n${JEST}`],
  ['if they pass', 'failed', 'if npx jest; then echo yes; else echo no; fi', `${JEST_BAD}\nno`],
  ['maven | tail', 'passed', 'mvn test | tail -5', MAVEN],
  ['maven | tail', 'failed', 'mvn test | tail -5', MAVEN.replace('SUCCESS', 'FAILURE')],
  ['maven, a module that did not compile | grep', 'failed', 'mvn test | grep "Tests run"', first(MAVEN, 1)],
  // All of them left out, or none there.
  ['unittest', 'passed', 'python3 -m unittest', UNITTEST(3, 'OK')],
  ['unittest', 'passed', 'python3 -m unittest 2>&1 | tail -3', last(UNITTEST(3, 'OK (skipped=1)'), 3)],
  ['unittest, none', 'zero', 'python3 -m unittest', UNITTEST(0, 'OK')],
  ['unittest, none | tail', 'zero', 'python3 -m unittest 2>&1 | tail -1', 'OK'],
  ['unittest, all skipped', 'zero', 'python3 -m unittest', UNITTEST(3, 'OK (skipped=3)')],
  ['bun', 'passed', 'bun test', BUN(1, 2)],
  ['bun, all skipped', 'zero', 'bun test', BUN(0, 3)],
  ['deno, all skipped', 'zero', 'deno test', 'ok | 0 passed | 0 failed | 2 ignored (1ms)'],
  ['deno, none', 'zero', 'deno test', 'error: No test modules found', 1],
  ['ava, all skipped', 'zero', 'npm test', '  ─\n\n  2 tests skipped'],
  ['ava, a file that did not load', 'failed', 'npm test | tail', '  ─\n\n  1 test passed\n  1 uncaught exception'],
  ['ava, none', 'zero', 'npm test', '  ✘ Couldn’t find any files to test', 1],
  ['jasmine, all skipped', 'zero', 'npm test', '2 specs, 0 failures, 2 pending specs'],
  ['jasmine, none', 'zero', 'npm test', 'Incomplete: No specs found', 2],
  ['jasmine, one skipped', 'passed', 'npm test | tail', '2 specs, 0 failures, 1 pending spec'],
  ['uvu, none', 'zero', 'npm test', '  Total:     0\n  Passed:    0\n  Skipped:   0'],
  ['rspec, all skipped', 'zero', 'rspec', '2 examples, 0 failures, 2 pending'],
  ['rspec, some skipped', 'passed', 'rspec | tail', '12 examples, 0 failures, 2 pending'],
  ['phpunit, none', 'zero', 'phpunit --filter nothing', 'No tests executed!'],
  [
    'dotnet, none',
    'zero',
    'dotnet test',
    'No test is available in /x/a.dll. Make sure that test discoverer is registered',
  ],
  [
    'none, and a word of its own after',
    'zero',
    'npx jest -t nothing && echo OK',
    'Tests:       5 skipped, 5 total\nOK',
  ],
  ['vitest, all still to do', 'zero', 'npx vitest run', ' Test Files  1 skipped (1)\n      Tests  1 todo (1)'],
  [
    'vitest, one still to do',
    'passed',
    'npx vitest run | tail',
    first(VITEST, 1) + '\n      Tests  1 passed | 1 todo (2)',
  ],
  ['jest, all still to do', 'zero', 'npx jest', 'Test Suites: 1 passed, 1 total\nTests:       1 todo, 1 total'],
  ['phpunit, all skipped', 'zero', 'phpunit', 'OK, but some tests were skipped!\nTests: 2, Assertions: 0, Skipped: 2.'],
  [
    'phpunit, one skipped',
    'passed',
    'phpunit | tail -3',
    'OK, but some tests were skipped!\nTests: 12, Assertions: 9, Skipped: 1.',
  ],
  [
    'cargo, all ignored',
    'zero',
    'cargo test --test it',
    'running 2 tests\ntest a ... ignored\ntest b ... ignored\n\ntest result: ok. 0 passed; 0 failed; 2 ignored; 0 measured; 0 filtered out',
  ],
  [
    'dotnet, all skipped',
    'zero',
    'dotnet test',
    'Skipped! - Failed:     0, Passed:     0, Skipped:     3, Total:     3, Duration: 1 ms - a.dll (net8.0)',
  ],
  ['npm, no such script', 'zero', 'npm test --if-present', ''],
  [
    "npm, a new project's own",
    'zero',
    'npm test',
    '\n> x@1.0.0 test\n> echo "Error: no test specified"\n\nError: no test specified',
  ],
  ['make, nothing to do', 'zero', 'make test', "make: Nothing to be done for `test'."],
  ['make, a folder called test', 'zero', 'make test', "make: 'test' is up to date."],
  ['make, a part of it up to date', 'passed', 'make test', `make[1]: Nothing to be done for 'all'.\n${PYTEST}`],
  // These start other programs: one that passed doesn't tell of the next. As pnpm 12 and 8 to 10, Yarn 1.22, bun 1.5,
  // just 1.60 and rake 12.3 printed it.
  ['pnpm', 'failed', 'pnpm test | tee out.txt', `${PYTEST}\n[ELIFECYCLE] Test failed. See above for more details.`],
  [
    'pnpm, an older one',
    'failed',
    'pnpm test:unit | tail',
    `${PYTEST}\n\u2009ELIFECYCLE\u2009 Command failed with exit code 1.`,
  ],
  [
    'yarn',
    'failed',
    'yarn test | tail',
    `${PYTEST}\nerror Command failed with exit code 1.\ninfo Visit https://yarnpkg.com/en/docs/cli/run for documentation about this command.`,
  ],
  ['bun run', 'failed', 'bun run test; echo done', `${PYTEST}\nerror: script "test" exited with code 1\ndone`],
  ['just', 'failed', 'just test | tail', `${PYTEST}\nerror: recipe \`test\` failed on line 3 with exit code 1`],
  ['just, an older one', 'failed', 'just test | tail', `${PYTEST}\nerror: Recipe \`test\` failed with exit code 2`],
  [
    'rake',
    'failed',
    'rake test | tail -20',
    `${MINITEST('2 runs, 2 assertions, 0 failures, 0 errors, 0 skips')}\nrake aborted!\nCommand failed with status (1): [false...]\n\nTasks: TOP => test\n(See full trace by running task with --trace)`,
  ],
  [
    'nox, one session',
    'failed',
    'nox -s a | tail -20',
    NOX('Command mypy . failed with exit code 1', 'Session a failed.'),
  ],
  ['nox, with the time', 'failed', 'nox -ts -s a | tail', NOX('[2026-12-28 20:55:32,071] Session a failed.')],
  ['nox, given up', 'failed', 'nox -s a; echo done', NOX('Session a aborted: the types are wrong.') + '\ndone'],
  [
    'nox, one that took long',
    'failed',
    'nox | tee out.txt',
    NOX(
      'Session a failed.',
      'Session b was successful.',
      'Ran 2 sessions in 2 seconds:',
      '* a: failed, took 2 seconds',
      '* b: success',
    ),
  ],
  [
    'nox, one skipped for a failure',
    'passed',
    'nox | tail -20',
    NOX(
      'Session a was successful in 2 seconds.',
      'Session b skipped: the login failed before.',
      'Ran 2 sessions in 2 seconds:',
      '* a: success, took 2 seconds',
      '* b: skipped (the login failed before)',
    ),
  ],
  // Asked about its tests, or told to leave them out.
  ['swift test list', 'zero', 'swift test list', 'LibTests.a()\nLibTests.b()'],
  ['tox -l', 'zero', 'tox -l', 'py'],
  ['tox -av', 'zero', 'tox -av', 'default environments:\npy -> [no description]'],
  ['tox list', 'zero', 'tox list', 'default environments:\npy -> [no description]'],
  ['tox --notest', 'zero', 'tox --notest', '  py: OK (0.20 seconds)\n  congratulations :) (0.21 seconds)'],
  ['nox -l', 'zero', 'nox -l', '* tests\n\nsessions marked with * are selected, sessions marked with - are skipped.'],
  ['nox --install-only', 'zero', 'nox --install-only', 'nox > Skipping pytest run, as --install-only is set.'],
  // One session alone, skipped as its Python isn't there.
  [
    'nox, skipped',
    'zero',
    'nox -s a',
    'nox > Running session a\nnox > Session a skipped: Python interpreter 3.9 not found.',
  ],
  ['nox --usage', 'zero', 'nox --usage a', 'Runs the tests.'],
  ['vitest bench', 'zero', 'npx vitest bench --run', ' BENCH  Summary\n\n  a - a.bench.ts > sums'],
  ['vitest -v', 'zero', 'npx vitest -v', 'vitest/5.1.2 darwin-arm64 node-v26.0.0'],
  [
    'pytest --cache-show',
    'zero',
    'pytest --cache-show',
    '===== test session starts =====\ncachedir: /x/.pytest_cache\ncache is empty',
  ],
  ['gradle -m', 'zero', './gradlew test -m', ':compileJava SKIPPED\n:test SKIPPED\n\nBUILD SUCCESSFUL in 1s'],
  ['gradle -v', 'zero', './gradlew test -v', 'Gradle 9.2.1'],
  ['maven -v', 'zero', 'mvn test -v', 'Apache Maven 3.9.11'],
  ['make -nk', 'zero', 'make test -nk', 'echo 5 passed'],
  ['make -kn', 'zero', 'make test -kn', 'echo 5 passed'],
  ['make -v', 'zero', 'make test -v', 'GNU Make 3.81'],
  ['phpunit --generate-configuration', 'zero', 'phpunit --generate-configuration', 'Generated phpunit.xml in /x'],
  ['make -n', 'zero', 'make test -n', 'echo 5 passed'],
  ['make --just-print', 'zero', 'make test --just-print', 'echo 5 passed'],
  ['go test -c', 'zero', 'go test -c ./pkg', ''],
  ['dotnet test -t', 'zero', 'dotnet test -t', 'The following Tests are available:\n    A.B'],
  [
    'maven -Dmaven.test.skip',
    'zero',
    'mvn test -Dmaven.test.skip=true',
    '[INFO] Tests are skipped.\n[INFO] BUILD SUCCESS',
  ],
  ["a container's own --test", 'zero', 'docker run --rm myapp --test', 'ready'],
  [
    'turbo --dry',
    'zero',
    'npx turbo run test --dry',
    '   • turbo 2.11.17\n   • Running test in 2 packages\n\nTasks to Run\na#test\n  Task = test',
  ],
  [
    'turbo --dry=json',
    'zero',
    'turbo test --dry=json | head -5',
    '{\n  "id": "3O6S6OLlVmOaYDA1UkWbAIL1LYx",\n  "version": "1",\n  "turboVersion": "2.11.17",',
  ],
  ['turbo --graph', 'zero', 'turbo run test --graph=o.html', 'digraph {\n\tcompound = "true"\n}'],
  ['nx --graph', 'zero', 'npx nx test a --graph', ''],
  ['nx --graph=file', 'zero', 'nx run-many -t test --graph=o.json', NX('JSON output created in /x')],
  // Another task, of a package that is called after its tests.
  ['turbo, a build', 'zero', 'turbo build --filter test-utils', TURBO(1, 1).replaceAll('a:test', 'test-utils:build')],
  ['turbo, a lint', 'zero', 'turbo run lint -F test-utils | tail', TURBO(1, 1).replaceAll('a:test', 'test-utils:lint')],
  ['turbo ls', 'zero', 'turbo ls test-utils', 'test-utils packages/test-utils'],
  [
    'turbo prune',
    'zero',
    'turbo prune test-utils',
    'Generating pruned monorepo for test-utils in ./out\n - Added test-utils',
  ],
  ['turbo, more tasks and options behind', 'passed', 'turbo run build test:unit --filter=web', TURBO(2, 2)],
  // The same letters are something else to another runner.
  // `-V` shows the output of CTest's tests; Maven and Gradle tell their version with it and go on.
  ['vitest run -v', 'passed', 'npx vitest run -v', VITEST],
  ['make -j', 'passed', 'make test -kj4 -Otarget', PYTEST],
  // The version alone, as jest 27, RSpec 3.13, npm 11 and Node 26 tell it, and what tox 4.71 does beside its tests.
  ['jest -v', 'zero', 'npx jest -v', '27.5.1'],
  ['jest -v', 'failed', 'npx jest -v', '● Unrecognized CLI Parameter:\n\n  Unrecognized option "v".', 1],
  ['rspec -v', 'zero', 'bundle exec rspec -v', 'RSpec 3.13\n  - rspec-core 3.13.7'],
  ['npm test -v', 'zero', 'npm test -v', '11.12.1'],
  ['npm run -v', 'zero', 'npm run test:unit --silent -v', '11.12.1'],
  ['npm test -- -v', 'passed', 'npm test -- -v', PYTEST],
  ['pnpm test -v', 'passed', 'pnpm test -v', PYTEST],
  ['node --test -v', 'zero', 'node --test -v', 'v26.0.0'],
  ['node --test, -v for the file', 'passed', 'node --test a.test.js -v', NODE(5, 0)],
  ['tox config', 'zero', 'tox config -k env_name', '[testenv:a]\nenv_name = a'],
  ['tox c', 'zero', 'tox c', '[testenv:a]\nenv_name = a'],
  ['tox depends', 'zero', 'tox depends', 'Execution order: a\nALL\n   a'],
  ['tox devenv', 'zero', 'tox devenv -e a x', '  a: OK (0.45 seconds)\n  congratulations :) (0.46 seconds)'],
  ['tox run', 'passed', 'tox run -e py -- -k config', PYTEST],
  // What stands in quotes is one word of the shell's: a title, or what a variable hands on, and no option of the runner.
  ['make, options handed on', 'passed', 'make test ARGS="-x -v --tb=short"', PYTEST],
  ['make, options handed on', 'passed', `make test GOFLAGS='-race -tags a -timeout 30s ./...' | tail`, GO],
  ['make, options handed on', 'failed', 'make test ARGS="-x -v" | tail', PYTEST_BAD],
  ['make -n, options handed on', 'zero', 'make test -n ARGS="-x -v"', 'pytest -x -v # 5 passed'],
  ['pytest -k', 'passed', 'pytest -k "not --help" | tail', PYTEST],
  ['pytest -k, a word about it', 'passed', `pytest -k 'prints --version first'`, PYTEST],
  ['jest -t', 'passed', 'npx jest -t "says \\"use --help now\\" once" | tail', JEST],
  ['jest -t, handed on', 'passed', `make test ARGS="-t 'says --help twice' -v"`, JEST],
  ['tox, a word behind one', 'passed', 'tox -e "a b" -x "do list all"', PYTEST],
  // Quotes around one word change nothing, and a variable's own words ask as they would without it.
  ['npm test -- "--version"', 'zero', 'npm test -- "--version"', '30.5.2'],
  ['pytest "--co"', 'zero', `pytest '--co' -q`, 'a.py::test_a\n\n5 tests collected in 0.01s'],
  ['go test "-c"', 'zero', 'go test "-c" ./a', ''],
  ['make, handed on --co', 'zero', 'make test ARGS=--collect-only', '5 tests collected in 0.01s'],
  ['make, handed on --co', 'zero', 'make test ARGS="--collect-only -q"', '5 tests collected in 0.01s'],
  ['make, handed on --co', 'zero', `make test ARGS='-q --collect-only'`, '5 tests collected in 0.01s'],
  ['bash -c, --co', 'zero', 'bash -c "pytest --co"', '5 tests collected in 0.01s'],
  ['npm run "test"', 'passed', 'npm run "test:unit"', JEST],
  ['ctest -V', 'passed', 'ctest -V', CTEST('100% tests passed out of 2')],
  ['ctest -V | tail', 'passed', 'ctest --test-dir build -j8 -V | tail -20', CTEST('100% tests passed out of 2')],
  ['ctest -V', 'failed', 'ctest -V | tail -20', CTEST('50% tests passed, 1 tests failed out of 2')],
  ['maven -V', 'passed', './mvnw test -V -B', `Apache Maven 3.9.11\n${MAVEN}`],
  ['gradle -V', 'passed', './gradlew test -V', `Gradle 9.2.1\n${GRADLE('test')}`],
  ['pytest -V', 'zero', 'pytest -V', 'pytest 9.2.0'],
  ['mocha -V', 'zero', 'npx mocha -V', '12.0.3'],
  ['playwright -V', 'zero', 'npx playwright test -V', 'Version 1.66.1'],
  ['rake -V', 'zero', 'rake test -V', 'rake, version 12.3.3'],
  ['maven -DskipTests=false', 'passed', 'mvn test -DskipTests=false', MAVEN],
  ['pytest -n', 'passed', 'pytest -n 4 -l -c x.ini | tail', PYTEST],
  ["tox, pytest's -l", 'passed', 'tox -- -l', `${PYTEST}\n  congratulations :) (0.85 seconds)`],
  ['go test -count', 'passed', 'go test -count=1 -cover ./...', GO],
  ['vitest, a file called list', 'passed', 'npx vitest run list', VITEST],
  ['jest --clearCache', 'zero', 'npx jest --clearCache', 'Cleared /private/tmp/jest'],
  ['vitest list', 'zero', 'npx vitest list', 'a.test.ts > adds'],
  ['rspec --dry-run', 'zero', 'rspec --dry-run', '2 examples, 0 failures'],
  ['phpunit --list-tests', 'zero', 'phpunit --list-tests', 'Available tests:\n - A::testB'],
  ['maven -DskipTests', 'zero', 'mvn test -DskipTests', '[INFO] Tests are skipped.\n[INFO] BUILD SUCCESS'],
]
