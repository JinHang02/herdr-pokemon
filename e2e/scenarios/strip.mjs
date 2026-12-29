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
  if (!isOnline) return (refused++, client.end('HTTP/1.1 503 Offline\r\n\r\n'))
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
  assert.deepEqual(toasts.slice(1), ["Pokémon: gitlab.com doesn't answer. Missing pictures come by themselves."])
  isOnline = true
  // A download that stalls is given up after 20 s and made again 10 s later: time for one more.
  const isThere = s => s.party.every(m => Number.isFinite(m.x))
  await till(isThere, 30_000).catch(() => till(isThere, 30_000))
  await sleep(6000)
  // The site itself may refuse some for a moment, after many runs.
  assert.deepEqual(
    now().toasts.filter(t => !t.includes('is busy just now')),
    toasts,
  )
  shot('strip-party')

  // The person drags the divider and lets go.
  for (const [px, size, height] of [
    [100, 'small', 127],
    [80, 'small', 127],
    [175, 'normal', 197],
    [0, 'small', 127],
    [400, 'normal', 197],
  ]) {
    run('layout.resize', { id: 'pokemon', px })
    await till(s => s.size === size && s.height === height)
    // The state of before the drag can still say so.
    await sleep(1200)
    assert.equal(now().height, height, 'it stays there')
    if (px === 100 || px === 400) shot(`strip-${size}`)
  }

  const FULL = 4
  for (const [play, i, value = play] of [
    ['day', 0],
    ['dusk', 0],
    ['night', 0],
    ['dawn', 0],
    ['rain', 2],
    ['mountains', 1],
    ['lake', 1],
    ['meadow', 1],
    ['full moon', 3, FULL],
  ]) {
    await say(`pokemon-play ${play}`, 'Showing')
    await till(s => s.sky[i] === value)
    await sleep(900)
    console.log(play, JSON.stringify(now().sky))
    shot(`strip-${play.replace(' ', '-')}`)
  }

  run('layout.hide', { id: 'pokemon' })
  await till(s => !s.isDrawn)
  shot('strip-hidden')
  const still = now()
  await sleep(1500)
  // Not their names, which a download can still change.
  const placed = s => [s.party.map(m => m.x), s.ticks, s.frames]
  assert.deepEqual(placed(now()), placed(still), 'no one moves out of sight')
  run('layout.show', { id: 'pokemon' })
  await till(s => s.isDrawn)
  shot('strip-shown')

  await say('pokemon off', '')
  await till(s => s.isOff && !s.isDrawn)
  await sleep(400)
  shot('strip-off')
  await say('pokemon on', '')
  await till(s => !s.isOff && s.isDrawn)

  // A click on the lead, drawn in front of the others: it walks on meanwhile, so a click can miss.
  let clicked
  for (let tries = 0; tries < 8 && !now().menu; tries++) {
    clicked = now().party[0]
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
  // Its picture is a download too, and what a person asked for isn't made again by itself.
  const visit = () => (run('pokemon.run pokemon-play wild pidgey'), till(s => s.wild, 30_000))
  await visit().catch(visit)
  // While it still rustles in the grass, a click throws nothing. Over all heads: on one of the party it opens its moves.
  for (let tries = 0; tries < 20 && !now().ball; tries++) {
    run('pokemon.click 100 1')
    await sleep(400)
  }
  await till(s => s.ball)
  shot('strip-throw')
  assert.equal(now().menu, null)
  proxy.close()
}
