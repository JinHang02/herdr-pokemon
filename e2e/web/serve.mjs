// node e2e/web/serve.mjs: the built game on a page, for real clicks and keys. Only this Mac can reach it.
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

import { build } from '../../build.mjs'

const mod = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon-web-'))
process.on('exit', () => fs.rmSync(mod, { recursive: true, force: true }))
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit())
build(mod)

const HOSTS = ['gitlab.com', 'pokeapi.co', 'raw.githubusercontent.com']
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' }
const fileOf = url =>
  url === '/'
    ? path.join(import.meta.dirname, 'index.html')
    : url === '/gpui.mjs'
      ? path.join(import.meta.dirname, 'gpui.mjs')
      : url === '/party.mjs'
        ? path.join(import.meta.dirname, '../party.mjs')
        : url.startsWith('/cache/')
          ? path.join(import.meta.dirname, '..', '.cache', url.slice(7))
          : url.startsWith('/mod/')
            ? path.join(mod, url.slice(5))
            : null

const server = http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost')
  try {
    // The sprites' own hosts allow no page to read them.
    if (pathname === '/fetch') {
      const url = new URL(searchParams.get('url'))
      if (url.protocol !== 'https:' || !HOSTS.includes(url.host)) return res.writeHead(403).end()
      const from = await fetch(url, { signal: AbortSignal.timeout(20_000) })
      return res.writeHead(from.status).end(await from.text())
    }
    const file = fileOf(pathname)
    // Read first: a missing one must still be able to answer 404.
    const body = fs.readFileSync(file)
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'text/plain' }).end(body)
  } catch (err) {
    res.writeHead(404).end(String(err))
  }
})
server.listen(Number(process.argv[2] ?? 8123), '127.0.0.1', () =>
  console.log(`http://127.0.0.1:${server.address().port}/`),
)
