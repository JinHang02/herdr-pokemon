// The windows' large pictures in a real Herdr: a list of 60, from a server of this scenario's own in the place of both
// sites. The pictures are made here.
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { crc32, deflateSync } from 'node:zlib'

import { build } from '../../build.mjs'

const made = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon-'))
process.once('exit', () => fs.rmSync(made, { recursive: true, force: true }))
export const mod = `${made}/pictures-mod`
fs.mkdirSync(mod)
build(mod)
fs.cpSync(path.join(import.meta.dirname, 'pictures-mod'), mod, { recursive: true })
export const cap = 240_000
const SITES = { 'cdn.jsdelivr.net': 'jsdelivr', 'raw.githubusercontent.com': 'github' }

// A disc of 512 px, its colour the picture's own, rough enough to weigh twice what a real one does: 250 KB.
function disc(n) {
  const rows = Buffer.alloc(512 * (1 + 512 * 4))
  for (let y = 0, at = 0; y < 512; y++) {
    at++
    for (let x = 0; x < 512; x++, at += 4) {
      if (Math.hypot(x - 256, y - 256) > 240) continue
      const colour = ((n * 2654435761) & 0xf8f8f8) + (Math.floor(Math.random() * 0x1000000) & 0x030303)
      rows.writeUInt32BE(colour * 256 + 255, at)
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    size.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([size, body, sum])
  }
  const head = Buffer.from('00000200000002000806000000', 'hex')
  const start = Buffer.from('89504e470d0a1a0a', 'hex')
  return Buffer.concat([
    start,
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(rows, { level: 1 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export default async function ({ root, home, app, run, state, until, shot, pids }) {
  const asked = []
  let [now, most, refuses, stuckFor] = [0, 0, false, 0]
  const [key, cert] = [`${root}/key.pem`, `${root}/cert.pem`]
  const self = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=localhost', '-days', '2']
  execFileSync('/usr/bin/openssl', [...self, '-keyout', key, '-out', cert], { stdio: 'ignore', timeout: 20_000 })
  const secret = { key: fs.readFileSync(key), cert: fs.readFileSync(cert) }
  const server = https.createServer(secret, async (request, response) => {
    if (request.url === '/') return response.end('ours')
    const site = SITES[request.headers.host]
    asked.push(`${site} ${request.url.split('/other/')[1]}`)
    most = Math.max(most, ++now)
    if (site === 'jsdelivr' && request.url.endsWith('/home/3.png')) {
      // Never answered: whoever asks has to give it up.
      const since = Date.now()
      return response.on('close', () => {
        now--
        stuckFor = Date.now() - since
      })
    }
    await sleep(60)
    now--
    if (refuses && site === 'jsdelivr') return response.writeHead(429).end('too many')
    response.end(disc(Number(/(\d+)\.png$/.exec(request.url)[1])))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  server.unref()
  // Whatever curl asks for in this home, it asks this server: nothing may reach the sites themselves.
  fs.writeFileSync(`${home}/.curlrc`, `connect-to = "::127.0.0.1:${server.address().port}"\ninsecure\n`)
  const trial = Object.keys(SITES).map(
    site =>
      new Promise((resolve, reject) =>
        execFile('/usr/bin/curl', ['-sS', '-m', '10', `https://${site}/`], { env: { HOME: home } }, (err, out) =>
          err ? reject(err) : resolve(out),
        ),
      ),
  )
  assert.deepEqual(await Promise.all(trial), ['ours', 'ours'])
  const kept = `${app}/data/pokemon/claude-code-pokemon/art`
  const list = folder => (fs.existsSync(folder) ? fs.readdirSync(folder) : [])
  const wraps = () => {
    const folder = `${app}/mods/pokemon-pictures`
    return fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true }).filter(it => it.endsWith('.svg')) : []
  }
  // Kept from long ago, and says that it is nearly all there may be.
  fs.mkdirSync(kept, { recursive: true })
  fs.writeFileSync(`${kept}/900.png`, '')
  fs.truncateSync(`${kept}/900.png`, 100e6)
  fs.utimesSync(`${kept}/900.png`, 1, 1)

  const tell = async command => {
    run(`pictures-mod.${command}`)
    await until(() => state()['pictures.done'] === command)
  }
  const herdr = () => {
    const all = execFileSync('ps', ['-o', 'pid=,command=', '-p', pids().join()], { encoding: 'utf8' })
    return /^ *(\d+) \S*\/MacOS\/Herdr\b/m.exec(all)[1]
  }
  const memory = () => {
    const said = execFileSync('footprint', ['-p', herdr()], { encoding: 'utf8', timeout: 20_000 })
    const [, size, unit] = /Footprint: ([\d.]+) (\w+)/.exec(said)
    return Math.round(size * { KB: 1 / 1024, MB: 1, GB: 1024 }[unit])
  }
  // Covered or on a locked screen, it renders for a capture alone; a new picture shows from the second one.
  const seen = async (name, row) => {
    await until(() => {
      shot(name)
      const { start, end, isLarge, missing } = state()['pictures.shown'] ?? {}
      return isLarge && !missing && start <= row && row < end
    }, 20_000).catch(err => {
      throw new Error(`${err.message}\n${JSON.stringify(state()['pictures.shown'])}, ${asked.length} asked`)
    })
    for (let i = 0; i < 3; i++) {
      await sleep(150)
      shot(name)
    }
  }
  const tour = async name => {
    for (const row of [0, 4, 9]) {
      await tell(`scroll ${row}`)
      await seen(`${name}-${row}`, row)
    }
  }

  await until(() => state()['pictures.done'] === '')
  shot('pictures-before')
  await sleep(1000)
  assert.deepEqual([asked, wraps()], [[], []], 'nothing before the window is open')
  const before = memory()
  await tell('open')
  await seen('pictures-0', 0)
  const first = new Set(asked.map(url => Number(/(\d+)\.png$/.exec(url)[1])))
  assert.ok(!first.has(60), 'the end of the list is not asked for while out of sight')
  await tour('pictures')
  const after = memory()
  console.log(`memory ${before} MB, ${after} MB with 60 pictures seen; ${asked.length} downloads, ${most} at once`)
  assert.equal(asked.length, 62)
  assert.equal(new Set(asked).size, 62, 'none twice')
  const others = asked.filter(url => !url.startsWith('jsdelivr '))
  assert.deepEqual(others, ['github home/3.png'], 'the stuck one alone comes from the other site')
  assert.ok(stuckFor > 3000 && stuckFor < 8000, `given up after ${stuckFor} ms`)
  assert.ok(most <= 8)
  assert.ok(after - before < 80, `${after - before} MB for 60 pictures`)
  assert.ok(!list(kept).includes('900.png'), 'over 100 MB, the oldest went')
  assert.equal(list(kept).length, 61)

  // Closed with downloads wished for and under way.
  await tell('shiny')
  await tell('scroll 0')
  await until(() => {
    shot('pictures-shiny')
    return asked.length > 62
  })
  await tell('close')
  await until(() => !state()['pictures.shown'])
  await sleep(2000)
  const { length } = asked
  await sleep(2000)
  assert.equal(asked.length, length, 'nothing is asked for once it is closed')
  // Herdr never tells the mod that those under way at the close are there: the next window deletes them.
  const left = wraps()
  assert.ok(left.length <= 8, `${left}`)
  const running = execFileSync('ps', ['-o', 'command=', '-p', pids().join()], { encoding: 'utf8' })
  assert.doesNotMatch(running, /curl|base64|pokemon-pictures/)
  console.log(`memory ${memory()} MB closed; ${left.length} files left for the next window to delete`)

  refuses = true
  await tell('open')
  await seen('pictures-refused-0', 0)
  await tour('pictures-refused')
  const since = asked.slice(length)
  assert.ok(since.filter(url => url.startsWith('jsdelivr ')).length <= 8, `${since}`)
  assert.equal(list(kept).length, 122)
  assert.ok(!wraps().some(file => left.includes(file)))

  await tell('close')
  await tell('clear')
  assert.deepEqual([fs.existsSync(kept), wraps()], [false, []])
  shot('pictures-cleared')
}
