// The hook of Claude Code, Codex and Pi: one JSON payload in, at most one line appended to the events file. Whatever comes
// in, it prints nothing and exits 0: the agent must never notice it.
import fs from 'node:fs'
import { homedir } from 'node:os'

import { STREAK } from '../game/reactions'
import { outcomeOf } from './outcome'

const LONGEST = 8 << 20
const FULL = 256 << 10
// Of the end of the file: some 50 lines, among which the terminal's last count of failures is looked for.
const TAIL = 4096
const { O_APPEND, O_CREAT, O_NOFOLLOW, O_RDWR } = fs.constants

async function input() {
  let text = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) if ((text += chunk).length > LONGEST) throw new Error('too long')
  return JSON.parse(text)
}

// Windows has no user ids: there the person's own folder is closed to others.
const isMine = (s: fs.Stats) => s.uid === (process.getuid?.() ?? 0)

// The file open to append to, or an error where anything but a plain file and folder of this user is in its place.
function open(dir: string, file: string) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const folder = fs.lstatSync(dir)
  if (!folder.isDirectory() || !isMine(folder)) throw new Error('not ours')
  if (folder.mode & 0o77) fs.chmodSync(dir, 0o700)
  const fd = fs.openSync(file, O_RDWR | O_APPEND | O_CREAT | O_NOFOLLOW, 0o600)
  const at = fs.fstatSync(fd)
  if (!at.isFile() || !isMine(at) || at.nlink !== 1) throw new Error('not ours')
  if (at.mode & 0o77) fs.fchmodSync(fd, 0o600)
  return { fd, at }
}

function streakIn(tail: string, terminal?: string) {
  for (const line of tail.split('\n').reverse()) {
    if (!line.includes('"streak"')) continue
    try {
      const { streak, ...o } = JSON.parse(line)
      if (o.terminal === terminal && Number.isInteger(streak)) return Math.max(0, Math.min(STREAK - 1, streak))
    } catch {}
  }
  return 0
}

async function main() {
  const { HOME, HC_TERMINAL_ID } = process.env
  if (!HOME || !HC_TERMINAL_ID) return
  const payload = await input()
  // Nothing to tell, whatever failed before: the file isn't touched.
  if (!outcomeOf(payload, { HC_TERMINAL_ID }, 1)) return
  // Not HOME itself: on Windows Git's sh can set it to another drive, where the game doesn't look.
  const dir = `${homedir()}/.local/state/pokemon-herdr`
  const file = `${dir}/events.jsonl`
  let { fd, at } = open(dir, file)
  if (at.size > FULL && fs.lstatSync(file).ino === at.ino) {
    fs.renameSync(file, `${dir}/events.old.jsonl`)
    ;({ fd, at } = open(dir, file))
  }
  const tail = Buffer.alloc(Math.min(TAIL, at.size))
  fs.readSync(fd, tail, 0, tail.length, at.size - tail.length)
  const text = tail.toString('latin1')
  const outcome = outcomeOf(payload, { HC_TERMINAL_ID }, streakIn(text, HC_TERMINAL_ID))
  // After a line cut short, on a line of its own.
  if (outcome) fs.writeSync(fd, `${text && !text.endsWith('\n') ? '\n' : ''}${JSON.stringify(outcome)}\n`)
}

setTimeout(() => process.exit(), 5000)
main()
  .catch(() => {})
  .finally(() => process.exit())
