// Runs e2e scenarios in a second Herdr of their own, beside the owner's: see README.md.
import { execFile, execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify, stripVTControlCharacters } from 'node:util'

import { build } from '../build.mjs'
import { CLAUDE_FILE } from './party.mjs'

const HERDR = path.join(os.homedir(), 'Applications/Herdr.app')
const HERDR_BIN = `${HERDR}/Contents/MacOS/Herdr`
// The core's own program, run where it is installed: nothing is installed or updated.
const CORE = path.join(os.homedir(), '.local/share/herdr-core/current/Contents/MacOS')
const CAPTURES = path.join(import.meta.dirname, 'captures')
// What the game downloaded in earlier runs: their hosts refuse a Mac that asks for the same files again and again.
const CACHE = path.join(import.meta.dirname, '.cache')
const CAP = 30_000
const AGENT_DIRS = ['CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'PI_CODING_AGENT_DIR']
// Unless a scenario has a `cap` of its own.
const SCENARIO_CAP = 180_000

const exec = (cmd, args, env = { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }, timeout = CAP) =>
  execFileSync(cmd, args, {
    env,
    timeout,
    killSignal: 'SIGKILL',
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
const quietly = work => {
  try {
    return work()
  } catch {}
}

export async function until(check, ms = 10_000) {
  for (const end = Date.now() + Math.min(ms, CAP); ; await sleep(100)) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) throw new Error(`still not so after ${Math.min(ms, CAP) / 1000} s: ${check}`)
  }
}

// A throwaway Herdr: its folder, and what a scenario may do with it.
function sandbox({ mod, store, claude, vars, isCold, isEmpty, isForPerson }) {
  // Under /private/tmp, as a core's socket path must stay under 104 bytes.
  const root = fs.mkdtempSync('/private/tmp/herdr-e2e-')
  const home = `${root}/home`
  const app = `${root}/app`
  const env = {
    HOME: home,
    USER: os.userInfo().username,
    LOGNAME: os.userInfo().username,
    SHELL: '/bin/sh',
    LANG: 'en_US.UTF-8',
    // The first is for a scenario to put a `node` in: this Herdr finds none of the Mac's own.
    PATH: `${root}/bin:/usr/bin:/bin:/usr/sbin:/sbin`,
    TMPDIR: `${root}/tmp`,
    CLAUDE_CONFIG_DIR: `${home}/.claude`,
    CODEX_HOME: `${home}/.codex`,
    PI_CODING_AGENT_DIR: `${home}/.pi/agent`,
    HERDR_APP_HOME: app,
    HC_SESSION: path.basename(root),
    XDG_STATE_HOME: `${root}/state`,
    HERDR_CORE_DIRS: CORE,
    HERDR_APP_NO_SOUND: '1',
    HERDR_APP_NO_UPDATE: '1',
    HERDR_TELEMETRY: '0',
    POKEMON_E2E: '1',
    ...vars,
  }

  for (const dir of [home, env.TMPDIR, `${app}/data/pokemon`, ...(isEmpty ? [] : [`${app}/layouts`])])
    fs.mkdirSync(dir, { recursive: true })
  const name = mod ? path.basename(mod) : 'pokemon'
  if (!isEmpty)
    fs.cpSync(mod ?? path.join(import.meta.dirname, '../mods/pokemon'), `${app}/mods/${name}`, { recursive: true })
  if (!mod && !isEmpty) build(`${app}/mods/${name}`)
  // A copy, so that no program of this Herdr asks macOS for the Documents folder.
  fs.copyFileSync(path.join(import.meta.dirname, 'agent.sh'), `${root}/agent.sh`)
  const put = (file, value) => fs.writeFileSync(`${app}/${file}`, JSON.stringify(value))
  const layout = fs.readFileSync(path.join(import.meta.dirname, 'layout.json'), 'utf8')
  const tree = JSON.parse(layout.replaceAll('"$MOD"', JSON.stringify(name)))
  // The button is the game's.
  if (mod) tree.children.at(-1).children.pop()
  if (!isEmpty) {
    put('layouts/e2e.json', tree)
    put('settings.json', { zoom: 1 })
  }
  put('shared.json', { ...(isEmpty ? {} : { layout: 'e2e' }), 'frame.welcomed': 'skipped' })
  if (store) put('data/pokemon/store.json', store)
  // Or each run would ask GitHub for the newest version, and be told of it in the middle.
  put('data/pokemon/update.json', { isOff: true })
  const downloads = `${app}/data/pokemon/claude-code-pokemon`
  if (!isCold && fs.existsSync(CACHE)) fs.cpSync(CACHE, downloads, { recursive: true })
  if (claude) {
    fs.mkdirSync(`${home}/.claude/plugins/store`, { recursive: true })
    fs.writeFileSync(`${home}/.claude/plugins/store/${CLAUDE_FILE}`, JSON.stringify(claude))
  }

  // The only way a herdr-app or hc command leaves this file. `of`: the machine it is for.
  function herdr(bin, args, timeout, of = env, how = exec) {
    // Its `vars` come after the folders above.
    const isOurs = ['HERDR_APP_HOME', 'HOME', ...AGENT_DIRS, 'XDG_STATE_HOME'].every(name =>
      of[name]?.startsWith(`${root}/`),
    )
    if (!isOurs || !of.HC_SESSION?.startsWith('herdr-e2e-')) throw new Error('refused: this would reach the real Herdr')
    return how(bin, args, of, timeout)
  }
  // Or it covers a corner of the window with "Updated to …".
  put('update-notes.json', { last_run: herdr(HERDR_BIN, ['--version']).trim().split(' ')[1], presented: [] })

  // Whatever runs with the throwaway home in its environment, the core, which doesn't show its own, by its socket, and
  // what these started: macOS hides the environment of its own programs, such as sh. A child outlives its parent here.
  const started = new Map()
  const machines = [env]
  function ours() {
    const cores = machines.flatMap(({ XDG_STATE_HOME, HC_SESSION }) =>
      (quietly(() => exec('lsof', ['-t', `${XDG_STATE_HOME}/herdr-core/${HC_SESSION}/${HC_SESSION}.sock`])) ?? '')
        .split('\n')
        .filter(Boolean)
        .map(Number),
    )
    // Ctrl+C in the terminal reaches this `ps` too, and a second one must not stop the cleaning up: once more.
    const ps = () => exec('ps', ['-axEww', '-o', 'pid=,ppid=,lstart=,command='])
    const all = (quietly(ps) ?? ps())
      .trimEnd()
      .split('\n')
      .map(line => {
        const [, pid, ppid, born, command] = line.match(/^ *(\d+) +(\d+) +(.{24}) +(.*)/)
        return { pid: Number(pid), ppid: Number(ppid), born, command }
      })
    const alive = all.filter(
      p =>
        started.get(p.pid) === p.born ||
        cores.includes(p.pid) ||
        machines.some(({ HOME }) => p.command.includes(` HOME=${HOME} `)),
    )
    for (const { pid } of alive) alive.push(...all.filter(p => p.ppid === pid && !alive.includes(p)))
    for (const p of alive) started.set(p.pid, p.born)
    // The app of one machine.
    const windows = HOME =>
      alive.filter(p => p.command.startsWith(`${HERDR_BIN} `) && p.command.includes(` HOME=${HOME} `))
    return { windows, all: alive.map(p => p.pid) }
  }

  let removing = false
  /** The Herdr app of the machine `of`: what a scenario does with it. */
  function windowOf(of) {
    const [app, out] = [of.HERDR_APP_HOME, `${of.HOME}.log`]
    const ask = (...args) => JSON.parse(herdr(HERDR_BIN, args, CAP, of))
    async function start() {
      if (removing) throw new Error('refused: this Herdr is being removed')
      const vars = Object.entries(of).flatMap(([key, value]) => ['--env', `${key}=${value}`])
      // -n: a second app; -g: behind the one in use, unless a person asked to play in it.
      const behind = isForPerson && !process.env.TRY_BEHIND ? [] : ['-g']
      exec('open', ['-n', ...behind, ...vars, '--stdout', out, '--stderr', out, HERDR])
      await until(function windowAnswers() {
        return quietly(() => herdr(HERDR_BIN, ['status'], 5000, of))
      }, CAP)
    }
    const log = () => stripVTControlCharacters(quietly(() => fs.readFileSync(out, 'utf8')) ?? '')
    async function quit() {
      const { errors } = ask('status')
      ask('do', 'app.quit')
      await until(function windowIsGone() {
        return !ours().windows(of.HOME).length
      })
      // What a mod's timers and cx.spawn throw shows up only here. A plain promise nobody awaits: nowhere.
      errors.push(
        ...log()
          .split('\n')
          .filter(line => /^\S+ +ERROR /.test(line)),
      )
      if (errors.length) throw new Error(`Herdr reports: ${errors.join('; ')}`)
    }
    return {
      doc: docOf(of),
      root,
      home: of.HOME,
      app,
      env: of,
      until,
      run: (command, args = {}) => ask('do', command, JSON.stringify(args)),
      /** The same, without waiting for its end: for two at one moment. */
      runSoon: (command, args = {}) =>
        herdr(HERDR_BIN, ['do', command, JSON.stringify(args)], CAP, of, (bin, args, env, timeout) =>
          promisify(execFile)(bin, args, { env, timeout, killSignal: 'SIGKILL' }),
        ),
      status: () => ask('status'),
      state: () => quietly(() => JSON.parse(fs.readFileSync(`${app}/shared.json`, 'utf8'))) ?? {},
      shot(name) {
        herdr(HERDR_BIN, ['shot', `${of.HOME}.png`], CAP, of)
        fs.mkdirSync(CAPTURES, { recursive: true })
        fs.copyFileSync(`${of.HOME}.png`, path.join(CAPTURES, `${name}.png`))
      },
      start,
      // Its terminals live on, as when a person quits Herdr and opens it again.
      async restart() {
        await quit()
        await start()
      },
      quit,
      isOpen: () => ours().windows(of.HOME).length > 0,
      /** As when it crashes: its core and terminals live on. */
      async kill() {
        for (const { pid } of ours().windows(of.HOME)) process.kill(pid, 'SIGKILL')
        await until(() => !ours().windows(of.HOME).length)
      },
      log,
    }
  }

  // The party's document in the core of a machine.
  function docOf(of) {
    const file = `${root}/ask.json`
    const ask = (method, params) => {
      fs.writeFileSync(
        file,
        `${JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { name: 'pokemon', ...params } })}\n`,
      )
      const args = ['-c', 'exec "$1" connect < "$2"', 'sh', `${CORE}/herdr-core`, file]
      const { result, error } = JSON.parse(herdr('/bin/sh', args, 10_000, of))
      if (error) throw new Error(`${method}: ${JSON.stringify(error)}`)
      return result
    }
    const get = () => ask('doc.get', {}).value
    return {
      get,
      /** Writes the whole document, whatever is there. */
      put(value) {
        ask('doc.set', { version: ask('doc.get', {}).version, value })
      },
      store: () => JSON.parse(get().store),
    }
  }
  /** Another machine: a core of its own, connected to this one's by a script in the place of ssh. */
  function second(name = 'den') {
    const den = {
      ...env,
      HOME: `${root}/${name}`,
      TMPDIR: `${root}/${name}/tmp`,
      // No deeper: see the length of a socket's path above.
      XDG_STATE_HOME: `${root}/${name}`,
      CLAUDE_CONFIG_DIR: `${root}/${name}/.claude`,
      CODEX_HOME: `${root}/${name}/.codex`,
      PI_CODING_AGENT_DIR: `${root}/${name}/.pi/agent`,
      HERDR_APP_HOME: `${root}/${name}/app`,
      HC_SESSION: `${env.HC_SESSION}${machines.length}`,
      PATH: `${CORE}:${env.PATH}`,
    }
    const hc = (...args) => herdr(`${CORE}/herdr-core`, args, 15_000, den)
    const [via, cut] = [`${root}/${name}.sh`, `${root}/${name}.cut`]
    fs.mkdirSync(den.TMPDIR, { recursive: true })
    const vars = ['HOME', 'TMPDIR', 'XDG_STATE_HOME', ...AGENT_DIRS, 'HC_SESSION', 'PATH']
    fs.writeFileSync(
      via,
      `#!/bin/sh
[ ! -e '${cut}' ] || exit 255
export ${vars.map(key => `${key}='${den[key]}'`).join(' ')}
for last; do :; done
exec sh -c "$last"
`,
      { mode: 0o755 },
    )
    machines.push(den)
    hc('server', 'start')
    const mine = (...args) => herdr(`${CORE}/herdr-core`, args, 15_000, { ...env, PATH: den.PATH })
    mine('machine', 'add', '--via', via, '--name', name)
    return {
      ...docOf(den),
      id: JSON.parse(hc('server', 'status', '--json')).core.id,
      // The link starts a core that has stopped again, so it is refused too.
      cut() {
        fs.writeFileSync(cut, '')
        hc('server', 'stop')
      },
      mend() {
        fs.rmSync(cut)
        hc('server', 'start')
      },
      rename(next) {
        mine('machine', 'rename', name, next)
        name = next
      },
      /** Its own Herdr app, for a second person: as this one was before its first start, but for the `store`. */
      window(store) {
        // The first Herdr is running: a file it takes away meanwhile stops the copy.
        for (let tries = 1; ; tries++)
          try {
            fs.cpSync(app, den.HERDR_APP_HOME, { recursive: true })
            break
          } catch (err) {
            if (tries === 3) throw err
          }
        fs.writeFileSync(`${den.HERDR_APP_HOME}/data/pokemon/store.json`, JSON.stringify(store))
        return windowOf(den)
      },
    }
  }

  return {
    ...windowOf(env),
    second,
    // The windows' and their cores'.
    pids: () => ours().all,
    async remove() {
      removing = true
      for (const of of machines)
        if (ours().windows(of.HOME).length) quietly(() => herdr(HERDR_BIN, ['do', 'app.quit'], 5000, of))
      for (const of of machines) quietly(() => herdr(`${CORE}/herdr-core`, ['server', 'stop'], 10_000, of))
      // Empty twice, a second apart: an app `open` was still starting shows up late.
      for (let empty = 0, tries = 0; empty < 2; tries++) {
        const { all } = ours()
        empty = all.length ? 0 : empty + 1
        if (tries > 15) throw new Error(`still running, folder kept: ${all} in ${root}`)
        if (tries > 1) for (const pid of all) quietly(() => process.kill(pid, tries > 6 ? 'SIGKILL' : 'SIGTERM'))
        await sleep(1000)
      }
      // Not the windows' large pictures, which a scenario makes itself.
      const isSmall = file => file !== `${downloads}/art`
      if (fs.existsSync(downloads)) fs.cpSync(downloads, CACHE, { recursive: true, filter: isSmall })
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

// The owner's Herdr, by process and by file time: nothing of it is opened.
function owner() {
  // The app, the core (named either way) and the holders, which keep their terminals alive.
  const program = /^ *\d+ .{24} +(\/\S*\/Herdr$|\/\S*( Core\.app\/\S*)?\/herdr-core (serve|hold|--hc-launchd)\b)/
  const running = exec('ps', ['-axo', 'pid=,lstart=,command='])
    .split('\n')
    .filter(line => program.test(line))
  // Another run's have their log in its folder. lsof fails too when one of them has ended meanwhile, after telling of the rest.
  const { stdout } = spawnSync('lsof', ['-p', running.map(line => parseInt(line)).join(), '-Fpn'], {
    encoding: 'utf8',
    timeout: 10_000,
  })
  const others = new Set(
    (stdout ?? '')
      .split(/^p/m)
      .filter(files => files.includes('\nn/private/tmp/herdr-e2e-'))
      .map(files => parseInt(files)),
  )
  // One that has only just started has no log yet, and is another run's.
  const isNew = line => Date.parse(line.trim().split(/\s+/).slice(1, 6).join(' ')) > Date.now() - 10_000
  const herdrs = running.filter(line => !others.has(parseInt(line)) && !isNew(line))
  const files = {}
  const list = file => (files[file] = quietly(() => fs.statSync(file).mtimeMs))
  const config = path.join(os.homedir(), '.config/herdr-app')
  for (const file of fs.readdirSync(config, { recursive: true })) list(path.join(config, file))
  // Their spaces, tabs and splits.
  list(path.join(os.homedir(), '.local/state/herdr-core/default/docs.json'))
  return { herdrs, files }
}

async function main(names) {
  fs.rmSync(CAPTURES, { recursive: true, force: true })
  let stop
  const stopped = new Promise((_, reject) => (stop = reject))
  stopped.catch(() => {})
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(signal, () => stop(new Error(`stopped by ${signal}`)))
  // Such as an `until` nobody awaits: Node would end here and leave the second Herdr running.
  process.on('uncaughtException', err => {
    // Printing can fail too, once whoever read the output is gone: that error ends here, or it would come back for ever.
    if (process.exitCode) return stop(err)
    process.exitCode = 1
    console.error('stray error:', err)
    stop(err)
  })
  for (const name of names) {
    const scenario = await import(`./scenarios/${name}.mjs`)
    const before = owner()
    const box = sandbox(scenario)
    const { cap: ms = SCENARIO_CAP } = scenario
    const cap = setTimeout(() => stop(new Error(`${name} took over ${ms / 1000} s`)), ms)
    try {
      await Promise.race([
        stopped,
        box
          .start()
          .then(() => scenario.default(box))
          // A person has quit it already.
          .then(() => scenario.isForPerson || box.quit()),
      ])
      console.log(`ok ${name}`)
    } catch (err) {
      // Ctrl+C or a closed terminal is how a person ends it.
      if (scenario.isForPerson && err.message.startsWith('stopped by')) {
        console.log('Closing the test Herdr and deleting its folder, a few seconds…')
        continue
      }
      console.error(`FAILED ${name}: ${err.stack}\n${err.stderr ?? ''}\n--- Herdr's log\n${box.log().slice(-3000)}`)
      process.exitCode = 1
    } finally {
      clearTimeout(cap)
      await box.remove()
    }
    // A person goes on using their own Herdr meanwhile, and may change or quit it.
    if (scenario.isForPerson && !process.env.TRY_BEHIND) continue
    const after = owner()
    const gone = before.herdrs.filter(line => !after.herdrs.includes(line))
    if (gone.length) throw new Error(`the owner's Herdr is no longer running as it was: ${gone.join('\n')}`)
    const changed = [...new Set([...Object.keys(before.files), ...Object.keys(after.files)])].filter(
      f => before.files[f] !== after.files[f],
    )
    console.log('Owner’s files changed meanwhile:', changed.join(' ') || 'none')
    // Herdr keeps clicks in layouts/.state, and the game that runs there draws its pictures; the rest of these only a person or their agents write.
    const theirs = changed.filter(f =>
      /\/herdr-app\/((layouts|mods)(\/(?!\.state|pokemon-pictures)|$)|(keys|settings)\.json$)/.test(f),
    )
    if (theirs.length) throw new Error(`the owner's own files changed during the run: ${theirs.join(' ')}`)
    if (process.exitCode) break
  }
}

const names = process.argv.slice(2)
if (!names.length) throw new Error('which scenario? npm run e2e -- smoke')
// Exits by itself: a scenario that was stopped may still be waiting for something.
await main(names).then(
  () => process.exit(),
  err => (console.error(err.message), process.exit(1)),
)
