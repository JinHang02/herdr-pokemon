// The strip as a person sees it: its start with no network, its sizes, its skies, hiding it, and clicks on it.
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

import { claudeStore, follow } from '../party.mjs'

// Herdr's way to the network, closed until the scenario opens it.
let isOnline = false
let refused = 0
const proxy = http.createServer().on('connect', (req, client) => {
  client.on('error', () => {})
  if (!isOnline) return refused++, client.end('HTTP/1.1 503 Offline\r\n\r\n')
  const [host, port] = req.url.split(':')
  const server = net.connect(port, host, () => {
    client.write('HTTP/1.1 200 OK\r\n\r\n')
    server.pipe(client).pipe(server)
  })
  server.on('error', () => client.destroy()).setTimeout(20_000, () => server.destroy())
})
await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve))
const url = `http://127.0.0.1:${proxy.address().port}`
export const vars = { HTTPS_PROXY: url, https_proxy: url }
export const claude = claudeStore
export const isCold = true

export default async function (box) {
  const { run, shot } = box
  const { now, till } = follow(box)
  const say = async (command, answer) => {
    run(`pokemon.run ${command}`)
    return till(s => s.answer.includes(answer))
  }
  await till(s => s.startedAt)
  run('pokemon.watched yes')
  await till(s => s.party?.length === 3 && s.isDrawn)

  // It tries again every 10 s, and says so once.
  await till(() => refused > 0)
  const first = refused
  await till(() => refused > first + 1, 30_000)
  const { toasts } = now()
  shot('strip-offline')
  assert.deepEqual(toasts.slice(1), ['Pokémon: no answer from gitlab.com'])
  isOnline = true
  await till(s => s.party.every(m => m.x !== null), 30_000)
  await sleep(6000)
  assert.deepEqual(now().toasts, toasts)
  shot('strip-party')

  // The person drags the divider and lets go.
  for (const [px, size, height] of [[100, 'small', 91], [80, 'small', 91], [133, 'normal', 141], [400, 'normal', 141]]) {
    run('layout.resize', { id: 'pokemon', px })
    await till(s => s.size === size && s.height === height)
    await sleep(700)
    assert.equal(now().height, height, 'it stays there')
    if (px === 100 || px === 400) shot(`strip-${size}`)
  }

  for (const [play, i, value] of [
    ['day', 0], ['dusk', 0], ['night', 0], ['dawn', 0], ['rain', 2], ['mountains', 1], ['lake', 1], ['meadow', 1], ['full moon', 3, 4],
  ]) {
    await say(`pokemon-play ${play}`, 'Showing')
    if (value === undefined) await till(s => s.sky[i] === play)
    await sleep(900)
    console.log(play, JSON.stringify(now().sky))
    shot(`strip-${play.replace(' ', '-')}`)
  }

  run('layout.hide', { id: 'pokemon' })
  await till(s => !s.isDrawn)
  shot('strip-hidden')
  const still = now()
  await sleep(1500)
  assert.deepEqual([now().party, now().frames], [still.party, still.frames], 'no one moves out of sight')
  run('layout.show', { id: 'pokemon' })
  await till(s => s.isDrawn)
  shot('strip-shown')

  await say('pokemon off', '')
  await till(s => s.isOff && !s.isDrawn)
  await sleep(400)
  shot('strip-off')
  await say('pokemon on', '')
  await till(s => !s.isOff && s.isDrawn)

  // A click on one with no one in front of it: it walks on meanwhile, so a click can miss.
  const alone = s => s.party.find(m => s.party.every(o => o === m || Math.abs(o.x - m.x) > 24))
  let clicked
  for (let tries = 0; tries < 8 && !now().menu; tries++) {
    clicked = alone(await till(alone, 30_000))
    run(`pokemon.click ${Math.round(clicked.x) + 11} 18`)
    await sleep(500)
  }
  const open = await till(s => s.menu === clicked.id && s.screen === 'menu')
  shot('strip-menu')
  await till(s => s.party.some((m, i) => Math.abs(m.x - open.party[i].x) > 3), 30_000)
  run('pokemon.click 199 1')
  await till(s => !s.menu && !s.screen)

  run('pokemon.press shop')
  await till(s => s.screen === 'mart')
  shot('strip-mart')
  await say('pokemon mart', '')
  await say('pokemon-play wild pidgey', 'Pidgey')
  // While it still rustles in the grass, a click throws nothing.
  for (let tries = 0; tries < 20 && !now().isThrown; tries++) {
    run('pokemon.click 100 10')
    await sleep(400)
  }
  await till(s => s.isThrown)
  shot('strip-throw')
  assert.equal(now().menu, null)
  proxy.close()
}
