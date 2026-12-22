// The strip and its button in the person's own layout: put in and taken out as blocks of its tree.
                                   

                                          
import { stateOf } from './connect.js'
                                     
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
const nodesIn = (tree      ) => spotsIn(tree).map(spot => spot.node)
const isBall = ({ content }      ) => content?.mod === 'pokemon' && content.props?.view === 'button'
const isStrip = ({ content }      ) => content?.mod === 'pokemon' && !content.props?.view
const isOurs = (node      ) => (node.id === STRIP.id && isStrip(node)) || (node.id === BALL.id && isBall(node))
// As the status row of a window or the footer of a sidebar is; a lower one is a margin.
const isBar = (node       ) =>
  node?.type === 'row' && !node.hidden && node.size?.px  >= 20 && node.size .px  <= 44 && Boolean(node.children?.length)

/** The layout with the strip under the terminals, and its button where there is a row for it; null without a place. */
export function addTo(layout      )              {
  const tree = copyOf(layout)
  const spots = spotsIn(tree)
  if (spots.some(({ node }) => isStrip(node))) return tree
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
  if (!spots.some(({ node }) => isBall(node))) bar?.children .push(copyOf(BALL))
  return tree
}

// Our column, once the terminals are alone in it and the person has made nothing else of it.
function unwrapped(node      )       {
  const { size, min, max, children, ...rest } = node
  const isPlain = children?.length === 1 && JSON.stringify(rest) === JSON.stringify(COLUMN)
  return isPlain
    ? copyOf({
        ...children[0],
        size: size ?? children[0] .size,
        min: min ?? children[0] .min,
        max: max ?? children[0] .max,
      })
    : node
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
      "The file can't be changed: it isn't there, or it or its folder is closed to writing. Allow it, then try again.",
    )
  const text = (await io.read(file)) ?? ''
  let tree      
  try {
    tree = JSON.parse(text)
  } catch {
    return no("The file isn't valid JSON, and Herdr shows an earlier version of it. Correct it, then try again.")
  }
  const nodes = nodesIn(tree)
  const own = nodes.find(isStrip)
  if (how === 'remove') {
    const ours = nodes.filter(isOurs)
    const next = removeFrom(tree)
    if (JSON.stringify(next) === JSON.stringify(tree))
      return no(
        own
          ? `The strip is in a block you placed yourself (“${own.id ?? 'without an id'}”): take that out of the file by hand.`
          : "The strip isn't in this layout.",
      )
    const notes = [
      `These blocks go out of the file. ${stays(tree, text)}`,
      'The pictures the mod drew, in mods/pokemon-pictures, go too. Your party stays, in data/pokemon.',
    ]
    return { ...plan, entries: JSON.stringify(ours, null, 2), notes, text, next: write(next, text) }
  }
  if (own) return no('The strip is already in this layout. If you don’t see it, “Pokémon: hide / show” brings it back.')
  const taken = nodes.find(node => (node.id === STRIP.id || node.id === BALL.id) && !isOurs(node))
  if (taken)
    return no(
      `This layout has another block called “${taken.id}” (“${taken.content?.mod ?? taken.type}”). Give it another id or take it out, then try again.`,
    )
  const next = addTo(tree)
  if (!next)
    return no(
      "This layout has no block that shows the tabs' terminals beside others, so there is no place for the strip. Try another layout.",
    )
  const blocks = nodesIn(next).filter(node => isOurs(node) && !nodes.some(old => old.id === node.id))
  const notes = [
    blocks.length > 1 || nodes.some(isBall)
      ? 'Your Pokémon walk in a strip under the terminals. The Poké Ball at the right end of the status row hides and shows it.'
      : 'Your Pokémon walk in a strip under the terminals. This layout has no status row for the Poké Ball that hides it: “Pokémon: hide / show” in the palette does that.',
    isShipped
      ? `This layout is Herdr's own and stays as it is. Yes makes a copy of it, as “Duplicate layout” does, shows the copy, and adds these blocks there.`
      : `These blocks go into the file. ${stays(tree, text)}`,
    '“Pokémon: remove from my layout” takes them out again.',
  ]
  return { ...plan, entries: JSON.stringify(blocks, null, 2), notes, text, next: write(next, text), isShipped }
}

/** The page of the dialog that adds the strip to the layout shown, or takes it out. `clear` deletes its pictures. */
export function layoutPage(how           , herdr      , clear                     )       {
  const strip = () => nodesIn(herdr.layout()        ).find(node => isOurs(node) && !isBall(node))
  return {
    id: 'layout',
    name: 'the layout',
    title: `${how === 'add' ? 'Add Pokémon to' : 'Remove Pokémon from'} “${herdr.shared('layout') ?? 'main'}”`,
    verb: how,
    look: io => planFor(io, herdr, how),
    async apply(io, seen, until) {
      let plan = await planFor(io, herdr, how)
      if (plan.file !== seen.file || plan.text !== (seen               ).text)
        throw new Error('The layout has changed meanwhile. Nothing was written. Close this, then choose it again.')
      if (plan.isShipped) {
        herdr.run('layout.clone', { name: plan.name })
        if (!(await until(() => herdr.shared('layout') !== plan.name)))
          throw new Error('Herdr made no copy of its layout.')
        plan = await planFor(io, herdr, how)
      }
      if ('refusal' in plan) throw new Error(String(plan.refusal))
      await io.write(plan.file, plan.next, plan.text)
      if (!(await until(() => Boolean(strip()) === (how === 'add')))) {
        await io.write(plan.file, plan.text, plan.next)
        throw new Error(`Herdr didn't take it. The file is as it was: ${plan.file}`)
      }
      if (how === 'remove') return clear().then(() => `Removed from “${plan.name}”. Your party is kept.`)
      // Hidden by a click when it was last in this layout.
      if (strip() .hidden) herdr.run('layout.show', { id: STRIP.id })
      return `Added to “${plan.name}”. Your Pokémon are under the terminals.`
    },
  }
}
