// The strip and its button in the person's own layout: put in and taken out as blocks of its tree.
                                   

                                          
import { stateOf } from './connect.js'
import { isMac } from './host.js'
                                     
import { SIZES } from './strip.js'

                    
             
               
                                         
              
              
                  
                     
                                                                      
                   
                   
                         
 

const STRIP       = { id: 'pokemon', type: 'block', size: { px: SIZES.normal }, content: { mod: 'pokemon' } }
const BALL       = {
  id: 'pokemon-ball',
  type: 'block',
  size: { px: 34 },
  content: { mod: 'pokemon', props: { view: 'button' } },
}
// Around the terminals where they are in no column of their own, or in one whose lines can't be dragged.
const COLUMN       = { id: 'pokemon-column', type: 'column', divider: { width: 1, color: 'border', hover: 'accent' } }

const copyOf = (node      )       => JSON.parse(JSON.stringify(node))
                                           
// Every node, with what it is in, the nearest first.
const spotsIn = (node      , parents         = [])         => [
  { node, parents },
  ...(node.children ?? []).flatMap(child => spotsIn(child, [node, ...parents])),
]
// With the blocks that float over them.
const nodesIn = (tree      )         =>
  spotsIn(tree).flatMap(({ node }) => [node, ...(node.floating ?? []).flatMap(nodesIn)])
const isBall = ({ content }      ) => content?.mod === 'pokemon' && content.props?.view === 'button'
const isStrip = ({ content }      ) => content?.mod === 'pokemon' && !content.props?.view
const isOurs = (node      ) => (node.id === STRIP.id && isStrip(node)) || (node.id === BALL.id && isBall(node))
// As the status row of a window or the footer of a sidebar is; a lower one is a margin.
const isBar = (node       ) =>
  node?.type === 'row' && !node.hidden && node.size?.px  >= 20 && node.size .px  <= 44 && Boolean(node.children?.length)

/** The layout with the strip under the terminals, and its button where there is a row for it; null without a place. */
export function addTo(layout      )              {
  const tree = copyOf(layout)
  if (nodesIn(tree).some(isStrip)) return tree
  const spots = spotsIn(tree).filter(({ node, parents }) => ![node, ...parents].some(n => n.hidden))
  const chat = spots.find(({ node }) => node.content?.tab === 'active')
  if (!chat) return null
  let [place, parents] = [chat.node, chat.parents]
  // A stack shows one child at a time, and names it.
  while (parents[0]?.type === 'stack') [place, ...parents] = parents                     
  const parent = parents[0]
  if (!parent) return null
  const at = parent.children .indexOf(place)
  if (parent.type === 'column' && parent.resizable !== false) parent.children .splice(at + 1, 0, copyOf(STRIP))
  else {
    const { size, min, max, ...rest } = place
    parent.children [at] = copyOf({ ...COLUMN, size, min, max, children: [rest, STRIP] })
  }
  const bar = spots.find(({ node }) => node.type === 'column' && isBar(node.children?.at(-1)))?.node.children .at(-1)
  if (!nodesIn(tree).some(isBall)) bar?.children .push(copyOf(BALL))
  return tree
}

// Our column, once the terminals are alone in it and the person has made nothing else of it.
function unwrapped(node      )       {
  const { size, min, max, children, ...rest } = node
  const isPlain = children?.length === 1 && JSON.stringify(rest) === JSON.stringify(COLUMN)
  return isPlain ? copyOf({ ...children[0], size, min, max }) : node
}

/** The layout without them. */
export const removeFrom = (node      )       =>
  node.children
    ? { ...node, children: node.children.filter(child => !isOurs(child)).map(child => unwrapped(removeFrom(child))) }
    : node

                                                                       
                                                   
                                        

// As Herdr itself writes a layout.
const write = (tree      , text        ) => JSON.stringify(tree, null, 2) + (text.endsWith('\n') ? '\n' : '')
const stays = (tree      , text        ) =>
  `Everything else in it stays${write(tree, text) === text ? '' : ', but for line breaks and spaces set by hand'}.`

const layoutKeys = () => (isMac() ? 'Cmd+Shift+L' : 'Ctrl+Shift+L')

async function planFor(io     , herdr      , how           ) {
  const name = String(herdr.shared('layout') ?? 'main')
  const file = `${herdr.appHome()}/layouts/${name}.json`
  const plan = { name, file, entries: '', notes: []            , text: '', next: '', isShipped: false }
  const no = (refusal        ) => ({ ...plan, refusal })
  // Herdr keeps a list of what it installed, and puts its own layouts back at every start.
  const installed = JSON.parse((await io.read(`${herdr.appHome()}/installed.json`)) ?? '{}')
  const isShipped = `layout:${name}` in installed
  const at = await stateOf(io, file)
  if (at === 'link')
    return no(
      `The file is a link to another one, and is left alone. Put the file itself in its place, ${how}, then link it again.`,
    )
  if (at !== 'ok' && !isShipped)
    return no(
      `The file can't be changed: it isn't there, or it or its folder is closed to writing. ${isMac() ? 'In Finder choose Get Info on it and set “Read & Write”' : 'Allow it'}, then try again.`,
    )
  const text = (await io.read(file)) ?? ''
  let tree      
  try {
    tree = JSON.parse(text)
  } catch {
    return no("The file isn't valid JSON, and Herdr shows an earlier version of it. Correct it, then try again.")
  }
  const nodes = nodesIn(tree)
  if (how === 'remove') {
    const ours = nodes.filter(isOurs)
    const next = removeFrom(tree)
    const left = nodesIn(next).find(node => isStrip(node) || isBall(node))
    if (left)
      return no(
        `The block “${left.id ?? 'without an id'}” shows Pokémon too, and you placed or renamed it yourself: take it out of the file by hand first.`,
      )
    if (!ours.length)
      return no(
        `The strip isn't in this layout. Switch to the layout that has it with ${layoutKeys()}, then try again.`,
      )
    const notes = [
      `What goes out of the file is shown below. ${stays(tree, text)}`,
      'The pictures the mod drew, in data/pokemon-pictures, go too. Your party stays, in data/pokemon.',
    ]
    return { ...plan, entries: JSON.stringify(ours, null, 2), notes, text, next: write(next, text) }
  }
  if (nodes.some(isStrip))
    return no(
      'The strip is already in this layout. If you don’t see it, “Pokemon: hide / show” brings it back. To take it out, show it, then choose “Pokemon: remove from my layout”.',
    )
  const next = addTo(tree)
  if (!next)
    return no(
      `This layout doesn't show terminals in a place the strip can go under. Switch to another with ${layoutKeys()}, then try again.`,
    )
  // An id is there once: of the blocks that go in, one of the person's own may have it.
  const ids = nodesIn(next).map(node => node.id)
  const taken = nodes.find(
    ({ id }) => [STRIP.id, BALL.id, COLUMN.id].includes(id) && ids.indexOf(id) !== ids.lastIndexOf(id),
  )
  if (taken)
    return no(
      `This layout has another block called “${taken.id}” (“${taken.content?.mod ?? taken.type}”). Give it another id or take it out, then try again.`,
    )
  const blocks = nodesIn(next).filter(node => isOurs(node) && !nodes.some(old => old.id === node.id))
  const notes = [
    isShipped
      ? "This is Herdr's own layout, and this file stays as it is. Yes makes a copy, shows the copy, and adds to it what is shown below."
      : `What goes into the file is shown below. ${stays(tree, text)}`,
    blocks.length > 1 || nodes.some(isBall)
      ? 'Your Pokémon walk in a strip under the terminals. The Poké Ball at the right end of the status row hides and shows it.'
      : 'Your Pokémon walk in a strip under the terminals. This layout has no status row for the Poké Ball that hides it: “Pokemon: hide / show” in the palette does that.',
    `“Pokemon: remove from my layout” takes it out again${isShipped ? `, and ${layoutKeys()} steps back to this layout` : ''}.`,
  ]
  return { ...plan, entries: JSON.stringify(blocks, null, 2), notes, text, next: write(next, text), isShipped }
}

/** The page of the dialog that adds the strip to the layout shown, or takes it out. `clear` deletes its pictures. */
export function layoutPage(how           , herdr      , clear                     )       {
  const strip = () => nodesIn(herdr.layout()        ).find(node => isOurs(node) && !isBall(node))
  const first = String(herdr.shared('layout') ?? 'main')
  return {
    id: 'layout',
    name: 'the layout',
    title: `${how === 'add' ? 'Add Pokémon to' : 'Remove Pokémon from'} “${herdr.shared('layout') ?? 'main'}”`,
    verb: how,
    async look(io) {
      const plan = await planFor(io, herdr, how)
      if (plan.name === first || !plan.text || JSON.parse(plan.text).cloned_from?.name !== first) return plan
      // A yes that Herdr cut off had come this far.
      const copy = `“${plan.name}”, a copy of “${first}”, is shown now. “${first}” is unchanged: ${layoutKeys()} steps back to it.`
      return { ...plan, notes: [copy, ...plan.notes] }
    },
    async apply(io, seen, until) {
      let plan = await planFor(io, herdr, how)
      if (plan.file !== seen.file || plan.text !== (seen               ).text)
        throw new Error(
          'The layout file changed while this was open. Nothing was written. Close this and choose it again.',
        )
      const { name } = plan
      if (plan.isShipped) {
        herdr.run('layout.clone', { name: plan.name })
        if (!(await until(() => herdr.shared('layout') !== plan.name)))
          throw new Error('Herdr made no copy of its layout.')
        plan = await planFor(io, herdr, how)
      }
      if ('refusal' in plan) throw new Error(String(plan.refusal))
      if (plan.name !== name && JSON.parse(plan.text).cloned_from?.name !== name)
        throw new Error('Another layout was shown meanwhile. Nothing was written. Close this and choose it again.')
      await io.write(plan.file, plan.next, plan.text)
      if (!(await until(() => Boolean(strip()) === (how === 'add')))) {
        await io.write(plan.file, plan.text, plan.next)
        throw new Error(`Herdr didn't take it. The file is as it was: ${plan.file}`)
      }
      if (how === 'remove') return clear().then(() => `Removed from “${plan.name}”. Your party is kept.`)
      // Hidden by a click when it was last in this layout.
      if (strip() .hidden) herdr.run('layout.show', { id: STRIP.id })
      return plan.name === name
        ? `Added to “${name}”. Look under the terminals.`
        : `Added to “${plan.name}” (layouts/${plan.name}.json), which is shown now. “${name}” is unchanged: ${layoutKeys()} steps back to it.`
    },
  }
}
