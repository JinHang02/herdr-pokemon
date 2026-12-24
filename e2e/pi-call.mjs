// Stands in for Pi: node pi-call.mjs <the extension> <a file with events>. It loads the extension and hands it the
// events, as Pi does. One of the type `wait` holds the rest back until its file is there.
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const [extension, file] = process.argv.slice(2)
const { mode, events } = JSON.parse(fs.readFileSync(file, 'utf8'))
const handlers = []
const { default: extend } = await import(pathToFileURL(extension).href)
await extend({ on: (name, handler) => handlers.push([name, handler]) })
for (const e of events) {
  if (e.type === 'wait')
    for (const end = Date.now() + 60_000; !fs.existsSync(e.file) && Date.now() < end;) await sleep(50)
  for (const [name, handler] of handlers) if (name === e.type) await handler(e, { mode })
}
// Pi stays open: the hook it started is not waited for.
await sleep(500)
