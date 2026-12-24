// The real Pi in a terminal of its own, talking to a stand-in for a model on this Mac: no account, no key, nothing
// outside. Used by `pi-real.mjs` and by the scenario `pi`.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { stripVTControlCharacters } from 'node:util'

/** A model that does what it is told: each request takes the next of `plan`, the calls of one answer, or gets a word. */
export async function standIn() {
  const model = { plan: [], asked: 0, thinks: 0, close: () => server.close() }
  const server = http.createServer(async (req, res) => {
    for await (const _ of req);
    if (req.method !== 'POST') return res.writeHead(404).end()
    model.asked++
    await sleep(model.thinks)
    const calls = model.plan.shift()
    const delta = calls
      ? {
          tool_calls: calls.map(([name, args], index) => ({
            index,
            id: `call_${model.asked}_${index}`,
            type: 'function',
            function: { name, arguments: JSON.stringify(args) },
          })),
        }
      : { content: 'Done.' }
    const chunk = more =>
      `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'x', ...more })}\n\n`
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    res.write(chunk({ choices: [{ index: 0, delta: { role: 'assistant', ...delta }, finish_reason: null }] }))
    res.write(chunk({ choices: [{ index: 0, delta: {}, finish_reason: calls ? 'tool_calls' : 'stop' }] }))
    const usage = { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 }
    res.end(`${chunk({ choices: [], usage })}data: [DONE]\n\n`)
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  server.unref()
  model.port = server.address().port
  return model
}

/** Pi's own folder, with the stand-in as its only model. */
export function settle(folder, port) {
  fs.mkdirSync(folder, { recursive: true })
  const put = (name, value) => fs.writeFileSync(`${folder}/${name}`, JSON.stringify(value))
  const provider = {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    api: 'openai-completions',
    apiKey: 'none',
    models: [{ id: 'stand-in', contextWindow: 100_000, maxTokens: 1000 }],
  }
  put('models.json', { providers: { here: provider } })
  put('settings.json', {
    defaultProvider: 'here',
    defaultModel: 'stand-in',
    compaction: { enabled: false, keepRecentTokens: 1 },
  })
}

const PTY = `
import os, pty, select, struct, fcntl, termios, sys
pid, fd = pty.fork()
if pid == 0: os.execvp(sys.argv[1], sys.argv[1:])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 50, 160, 0, 0))
inputs = [0, fd]
while True:
    ready, _, _ = select.select(inputs, [], [])
    if 0 in ready:
        data = os.read(0, 65536)
        if data: os.write(fd, data)
        else: os.kill(pid, 1); inputs.remove(0)
    if fd in ready:
        try: data = os.read(fd, 65536)
        except OSError: break
        if not data: break
        os.write(1, data)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]) & 255)
`

/** Pi in a terminal: what it prints, and keys for it. It is ended after `most` ms, whatever it does. */
export function inTerminal(argv, { cwd, env, most = 30_000 }) {
  const child = spawn('/usr/bin/python3', ['-c', PTY, ...argv], { cwd, env, stdio: ['pipe', 'pipe', 'inherit'] })
  let text = ''
  child.stdout.on('data', data => (text += data))
  child.stdin.on('error', () => {})
  const cap = setTimeout(() => child.stdin.end(), most)
  const ended = new Promise(done => child.on('exit', code => (clearTimeout(cap), done(code))))
  const screen = () => stripVTControlCharacters(text)
  return {
    screen,
    ended,
    type: keys => child.stdin.write(keys),
    async says(words, ms = 15_000) {
      for (const end = Date.now() + ms; !screen().includes(words); await sleep(50))
        if (Date.now() > end) throw new Error(`Pi never said “${words}”:\n${screen().slice(-3000)}`)
    },
    /** The screen from here on. */
    fresh: () => (text = ''),
    end: () => (child.stdin.end(), ended),
  }
}
