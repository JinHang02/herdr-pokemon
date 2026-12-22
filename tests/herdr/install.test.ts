import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

import { addTo, layoutPage, removeFrom } from '../../src/herdr/install'
import type { Node } from '../../src/herdr/install'

const zed: Node = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../e2e/zed.json'), 'utf8'))
const chat = { id: 'main', type: 'block', content: { tab: 'active', pane: { gap: 1 } } }
const files = { id: 'files', type: 'block', hidden: true, size: { px: 368 }, content: { mod: 'files' } }
const side = { id: 'side', type: 'block', size: { px: 268 }, content: { mod: 'sheet-side' } }
// Herdr's own `main` in short: the tabs' block is in a row, and the last row is only a margin.
const main: Node = {
  id: 'root',
  type: 'row',
  options: { gaps: { kind: 'switch', set: { on: { main: { content: { pane: { gap: 4 } } } } } } },
  children: [
    side,
    {
      id: 'work',
      type: 'column',
      resizable: false,
      children: [
        { id: 'sheet', type: 'row', children: [chat, files] },
        { id: 'bottom', type: 'row', size: { px: 8 }, children: [] },
      ],
    },
  ],
}
const column = (...children: Node[]): Node => ({ id: 'root', type: 'column', 'their own': 1, children })
const strip = { id: 'pokemon', type: 'block', size: { px: 141 }, content: { mod: 'pokemon' } }
const ball = {
  id: 'pokemon-ball',
  type: 'block',
  size: { px: 34 },
  content: { mod: 'pokemon', props: { view: 'button' } },
}
const find = (node: Node, id: string): Node | undefined =>
  node.id === id ? node : node.children?.map(c => find(c, id)).find(Boolean)
const idsIn = (node: Node, id: string) => find(node, id)?.children?.map(c => c.id)

const LAYOUTS: Record<string, Node> = {
  zed,
  main,
  'terminals, a column alone': column(chat),
  'a size of its own, in a row': {
    id: 'root',
    type: 'row',
    children: [{ ...chat, size: { weight: 2 }, min: 300 }, files],
  },
  'a column whose lines stay': { ...column(chat, files), resizable: false },
  'in a stack': column({ id: 'pages', type: 'stack', active: 'main', children: [chat, files] }),
  'a footer row in the sidebar': {
    id: 'root',
    type: 'row',
    children: [
      {
        id: 'sidebar',
        type: 'column',
        children: [side, { id: 'foot', type: 'row', size: { px: 32 }, children: [files] }],
      },
      column(chat),
    ],
  },
}
for (const [name, layout] of Object.entries(LAYOUTS))
  test(`${name}: adding twice changes nothing more, and removing leaves the layout as it was`, () => {
    const before = JSON.stringify(layout)
    const added = addTo(layout)!
    assert.deepEqual(find(added, 'pokemon'), strip)
    assert.deepEqual(addTo(added), added)
    assert.deepEqual(removeFrom(added), layout)
    assert.deepEqual(removeFrom(layout), layout)
    assert.equal(JSON.stringify(layout), before, 'what is given stays')
  })

test('the strip goes right under the terminals, with a line to drag, and the ball at the right end of the status row', () => {
  const inZed = addTo(zed)!
  assert.deepEqual(idsIn(inZed, 'work'), ['tabs', 'main', 'pokemon'])
  assert.deepEqual(idsIn(inZed, 'status'), ['status-main', 'pokemon-ball'])
  assert.deepEqual(find(inZed, 'pokemon-ball'), ball)
  const inMain = addTo(main)!
  assert.deepEqual(idsIn(inMain, 'sheet'), ['pokemon-column', 'files'])
  assert.deepEqual(idsIn(inMain, 'pokemon-column'), ['main', 'pokemon'])
  assert.notEqual(find(inMain, 'pokemon-column')!.resizable, false)
  assert.equal(find(inMain, 'pokemon-ball'), undefined, 'a margin is no status row')
  const line = { id: 'line', type: 'row', size: { px: 8 }, children: [files] }
  assert.equal(find(addTo(column(chat, line))!, 'pokemon-ball'), undefined, 'nor is a line')
  const wide = find(addTo(LAYOUTS['a size of its own, in a row']!)!, 'pokemon-column')!
  assert.deepEqual(
    [wide.size, wide.min, wide.children![0]],
    [{ weight: 2 }, 300, chat],
    'its width stays the width of what is in the row',
  )
  assert.deepEqual(idsIn(addTo(LAYOUTS['a column whose lines stay']!)!, 'root'), ['pokemon-column', 'files'])
  assert.deepEqual(idsIn(addTo(LAYOUTS['in a stack']!)!, 'root'), ['pages', 'pokemon'])
  assert.deepEqual(idsIn(addTo(LAYOUTS['a footer row in the sidebar']!)!, 'foot'), ['files', 'pokemon-ball'])
})

test('without a block of the terminals there is no place for it', () => {
  assert.equal(addTo(column(files)), null)
  assert.equal(addTo(chat), null)
})

test("what the person changed since stays, and only the mod's own blocks go", () => {
  const added = addTo(main)!
  find(added, 'pokemon')!.size = { px: 91 }
  find(added, 'pokemon-column')!.children!.push(files)
  const left = removeFrom(added)
  assert.deepEqual(idsIn(left, 'pokemon-column'), ['main', 'files'], 'a column with something of theirs in it')
  const painted = addTo(main)!
  find(painted, 'pokemon-column')!.background = 'chrome'
  assert.deepEqual(find(removeFrom(painted), 'pokemon-column')?.background, 'chrome')
  // The strip was taken out by hand, the button not.
  const half = removeFrom(addTo(zed)!)
  find(half, 'status')!.children!.push(ball)
  assert.deepEqual(addTo(half), addTo(zed))
  assert.deepEqual(removeFrom(half), zed)
  const other = column(chat, { ...strip, content: { mod: 'pokemon-spike' } })
  assert.deepEqual(removeFrom(other), other)
})

// A Herdr whose window shows what its files say.
function desk(name: string, layout: unknown, { at = 'ok', isDeaf = false, isHidden = false } = {}) {
  const file = (n: string) => `/app/layouts/${n}.json`
  const text = typeof layout === 'string' ? layout : `${JSON.stringify(layout, null, 2)}\n`
  const files: Record<string, string> = { '/app/installed.json': '{"layout:main":{}}', [file(name)]: text }
  const ran: string[] = []
  const wrote: string[] = []
  let shown = name
  let seen = text
  const io = {
    read: async (p: string) => files[p] ?? null,
    async write(p: string, next: string, expected: string | null) {
      if ((files[p] ?? null) !== expected) throw new Error('changed')
      files[p] = next
      if (!isDeaf) seen = next
      wrote.push(p)
    },
    exec: async () => ({ code: 0, stdout: at }),
  }
  const herdr = {
    appHome: () => '/app',
    shared: () => shown,
    layout() {
      const tree = JSON.parse(seen)
      const at = find(tree, 'pokemon')
      if (at && isHidden) at.hidden = true
      return tree
    },
    run(command: string, args: any) {
      ran.push(`${command} ${args.name ?? args.id}`)
      if (command === 'layout.clone') files[file((shown = `${args.name}-copy`))] = seen = files[file(args.name)]!
      return null
    },
  }
  let cleared = 0
  const page = (how: 'add' | 'remove') => layoutPage(how, herdr as any, async () => void cleared++)
  const until = async (check: () => boolean) => check()
  return {
    files,
    file,
    ran,
    wrote,
    page,
    cleared: () => cleared,
    look: (how: 'add' | 'remove') => page(how).look(io as any),
    async yes(how: 'add' | 'remove', plan?: any) {
      const p = page(how)
      return p.apply(io as any, plan ?? (await p.look(io as any)), until)
    },
  }
}
const treeOf = (text: string | undefined) => JSON.parse(text!)

test('looking changes nothing; a yes adds; a second time there is nothing to do; removed, the file is the one it was', async () => {
  const d = desk('zed', zed)
  const was = d.files[d.file('zed')]
  const plan = await d.look('add')
  assert.deepEqual([plan.refusal, plan.file, d.wrote, d.ran], [undefined, '/app/layouts/zed.json', [], []])
  assert.deepEqual(JSON.parse(plan.entries), [strip, ball])
  assert.doesNotMatch(plan.notes.join(), /set by hand/)
  assert.match((await desk('zed', JSON.stringify(zed)).look('add')).notes.join(), /set by hand/)
  await d.yes('add')
  assert.deepEqual(treeOf(d.files[d.file('zed')]), addTo(zed))
  assert.match((await d.look('add')).refusal!, /already in this layout/)
  assert.deepEqual(d.cleared(), 0)
  assert.deepEqual(JSON.parse((await d.look('remove')).entries), [strip, ball])
  await d.yes('remove')
  assert.equal(d.files[d.file('zed')], was)
  assert.equal(d.cleared(), 1, 'the pictures go too')
  assert.match((await d.look('remove')).refusal!, /isn't in this layout/)
})

test("a layout of Herdr's own is copied first, which the page says, and stays as it is", async () => {
  const d = desk('main', main)
  const was = d.files[d.file('main')]
  const plan = await d.look('add')
  assert.match(plan.notes.join(' '), /Herdr's own.*copy/)
  assert.match(plan.notes.join(' '), /no status row/)
  assert.deepEqual([d.ran, JSON.parse(plan.entries)], [[], [strip]])
  assert.match(await d.yes('add'), /main-copy/)
  assert.deepEqual(d.ran, ['layout.clone main'])
  assert.equal(d.files[d.file('main')], was)
  assert.deepEqual(treeOf(d.files[d.file('main-copy')]), addTo(main))
})

test('hidden when it was last here, the strip is shown', async () => {
  const d = desk('zed', zed, { isHidden: true })
  await d.yes('add')
  assert.deepEqual(d.ran, ['layout.show pokemon'])
})

test('what it refuses, and writes nothing for', async () => {
  const cases: [string, unknown, { at?: string } | undefined, 'add' | 'remove', RegExp][] = [
    ['no terminals', column(files), undefined, 'add', /no block that shows the tabs' terminals/],
    ['read only', zed, { at: 'closed' }, 'add', /can't be changed/],
    ['a link', zed, { at: 'link' }, 'add', /link/],
    ['not JSON', '{ "id": "root", } // mine', undefined, 'add', /isn't valid JSON/],
    [
      'an id taken',
      column(chat, { ...strip, content: { mod: 'pokemon-spike' } }),
      undefined,
      'add',
      /“pokemon”.*“pokemon-spike”/,
    ],
    ['one placed by hand', column(chat, { ...strip, id: 'mine' }), undefined, 'add', /already in this layout/],
    ['one placed by hand', column(chat, { ...strip, id: 'mine' }), undefined, 'remove', /“mine”.*by hand/],
  ]
  for (const [name, layout, how, what, why] of cases) {
    const d = desk('mine', layout, how)
    assert.match((await d.look(what)).refusal ?? '', why, name)
    assert.deepEqual([d.wrote, d.ran], [[], []], name)
  }
})

test('a file changed since the page was made is left alone; one Herdr does not take is put back', async () => {
  const d = desk('zed', zed)
  const plan = await d.look('add')
  d.files[d.file('zed')] = JSON.stringify(column(chat))
  await assert.rejects(d.yes('add', plan), /changed meanwhile/)
  assert.deepEqual(d.wrote, [])
  const deaf = desk('zed', zed, { isDeaf: true })
  const was = deaf.files[deaf.file('zed')]
  await assert.rejects(deaf.yes('add'), /didn't take it/)
  assert.equal(deaf.files[deaf.file('zed')], was)
})

test('a strip Herdr does not take is noticed though its ball was there already', async () => {
  const half = addTo(zed)!
  find(half, 'work')!.children!.pop()
  const d = desk('zed', half, { isDeaf: true })
  await assert.rejects(d.yes('add'), /didn't take it/)
})
