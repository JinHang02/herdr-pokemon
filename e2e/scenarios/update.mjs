// The look for a newer version of the mod: a server of this scenario's own stands in for GitHub. Off, once a day, told
// once, the line for an agent by a click, on the about page, and gone and back with the strip or after a window.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { person } from '../person.mjs'
import { store, vars as noon } from './commands.mjs'

export { store }

const SITE = 'raw.githubusercontent.com'
const made = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon-'))
process.once('exit', () => fs.rmSync(made, { recursive: true, force: true }))
const openssl = (...args) => execFileSync('/usr/bin/openssl', args, { cwd: made, stdio: 'ignore', timeout: 20_000 })
const key = name => ['-newkey', 'rsa:2048', '-nodes', '-subj', `/CN=${name}`, '-keyout', `${name}.key`]
const by = ['-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-extfile', 'names']
fs.writeFileSync(`${made}/names`, `subjectAltName=DNS:${SITE}\n`)
openssl('req', '-x509', ...key('ca'), '-days', '2', '-out', 'ca.pem')
openssl('req', ...key('site'), '-out', 'site.csr')
openssl('x509', '-req', '-in', 'site.csr', ...by, '-days', '2', '-out', 'site.pem')

const asked = []
let newest = ''
const secret = { key: fs.readFileSync(`${made}/site.key`), cert: fs.readFileSync(`${made}/site.pem`) }
const site = https.createServer(secret, ({ method, url, headers }, response) => {
  // The Mart's pictures come from there too, when the first site has none.
  if (!url.endsWith('/version.txt')) return response.writeHead(404).end()
  asked.push({ method, url, headers })
  response.end(newest)
})
// All that Herdr itself loads comes through here, and nothing goes on to the net.
const proxy = http.createServer().on('connect', ({ url }, socket) => {
  socket.on('error', () => {})
  if (url !== `${SITE}:443`) return socket.end('HTTP/1.1 502 Not here\r\n\r\n')
  socket.write('HTTP/1.1 200 OK\r\n\r\n')
  site.emit('connection', socket)
})
await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve))
proxy.unref()
export const vars = {
  ...noon,
  HTTPS_PROXY: `http://127.0.0.1:${proxy.address().port}`,
  SSL_CERT_FILE: `${made}/ca.pem`,
}

const [MINUTE, DAY] = [60_000, 24 * 60 * 60_000]

export default async function (box) {
  const { app, run, shot, restart, status, until } = box
  const w = person(box)
  const { now, till, key, isBoxShut } = w
  const { palette } = JSON.parse(fs.readFileSync(`${app}/mods/pokemon/mod.json`, 'utf8'))
  const pick = title => {
    const { command, args } = palette.find(p => p.title === title)
    run(command, args)
  }
  const kept = () => JSON.parse(fs.readFileSync(`${app}/data/pokemon/update.json`, 'utf8'))
  const own = fs.readFileSync(`${app}/mods/pokemon/version.txt`, 'utf8').trim()
  const news = () => now().toasts.filter(text => text.includes('an update is available'))
  const messages = () => status().overlays.filter(name => name === 'toast').length
  const later = async ms => {
    run(`pokemon.later ${ms}`)
    await sleep(1500)
  }
  const about = async name => {
    pick('Pokemon: about')
    const { answer } = (await till(s => s.box?.answer.includes('PokeAPI'))).box
    await sleep(300)
    shot(name)
    key('escape')
    await isBoxShut()
    return answer
  }

  // Off, as every test's Herdr starts.
  await w.ready()
  // One that is there already: another that came by itself would lay its message over the one that is counted here.
  run('pokemon.run pokemon-play wild pikachu')
  await till(s => s.wild?.isOut)
  await later(DAY)
  assert.deepEqual(asked, [])

  // On, and the first look finds the same version.
  newest = `${own}\n`
  pick('Pokemon: update check on / off')
  await until(() => kept().isOff === false)
  await sleep(300)
  shot('update-on')
  await later(MINUTE)
  assert.equal(asked.length, 1)
  assert.deepEqual([asked[0].method, asked[0].url], ['GET', '/JinHang02/herdr-pokemon/main/mods/pokemon/version.txt'])
  console.log('sent with it:', JSON.stringify(asked[0].headers))
  assert.deepEqual(news(), [])
  assert.match(await about('update-about-same'), new RegExp(`^Version ${own}\\.$`, 'm'))

  // A newer one, a day later: told once, and a click on the message copies the line.
  newest = `${Number(own) + 1}\n`
  await later(DAY)
  // A wild Pokémon that comes by has a message too, so this one needn't be the last.
  await till(() => news().length === 1)
  await sleep(300)
  shot('update-told')
  assert.equal(now().action, 'pokemon.update')
  // As the message does it when it is clicked.
  run(now().action)
  const guide = fs.readFileSync(path.join(import.meta.dirname, '../../docs/UPDATE.md'), 'utf8')
  const [, line] = /^```text\n(.*)\n```$/m.exec(guide)
  await till(s => s.copied === line)
  await sleep(300)
  shot('update-copied')
  assert.match(
    await about('update-about-news'),
    /An update is available: close this, choose “Pokemon: copy the update line”/,
  )

  // The next day it is not told again.
  await later(DAY)
  assert.deepEqual([asked.length, news().length], [3, 1])

  // The message goes with the strip, and comes back with it.
  const noMessage = () => !messages()
  await until(noMessage, 20_000)
  newest = `${Number(own) + 2}\n`
  await later(DAY)
  await until(() => messages() && news().length === 2)
  pick('Pokemon: hide / show')
  // Sooner than its 15 s are over.
  await until(noMessage, 5000)
  shot('update-hidden')
  pick('Pokemon: hide / show')
  await until(function theMessageIsBack() {
    return messages() && news().length === 3
  })
  await sleep(300)
  shot('update-back')

  // Nor does a window of the mod lose it.
  run('pokemon.mart')
  // Behind a locked screen Herdr draws only for a capture.
  for (let n = 0; n < 2; n++) (await sleep(400), shot('update-mart'))
  await till(s => s.desk?.renders)
  assert.equal(messages(), 0)
  run('pokemon.desk press shut')
  await until(function theMessageIsBackAgain() {
    return messages() && news().length === 4
  })

  // With the strip hidden it asks all the same. About says it, and the message comes with the strip.
  await until(noMessage, 20_000)
  pick('Pokemon: hide / show')
  await till(s => !s.isDrawn)
  newest = `${Number(own) + 3}\n`
  await later(DAY)
  assert.deepEqual([asked.length, news().length], [5, 4])
  assert.match(await about('update-about-hidden'), /An update is available/)
  pick('Pokemon: hide / show')
  await till(s => s.isDrawn)
  await later(MINUTE)
  await until(function theMessageCame() {
    return messages() && news().length === 5
  })

  // Off again: nothing more is asked.
  pick('Pokemon: update check on / off')
  await until(() => kept().isOff)
  await sleep(300)
  shot('update-off')
  await later(3 * DAY)
  assert.equal(asked.length, 5)

  // On, and known after a restart, which asks nothing that day.
  pick('Pokemon: update check on / off')
  await until(() => !kept().isOff)
  await later(MINUTE)
  assert.equal(asked.length, 6)
  await w.again(restart)
  assert.match(await about('update-about-restarted'), /An update is available/)
  assert.deepEqual(news(), [])
}
