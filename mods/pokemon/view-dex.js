// The Pokédex window: a region's species with silhouettes for those not seen, how far it is and what opens the next one,
// and on the right the page of the one chosen.
import { h_flex, v_flex } from 'gpui-base'
import { div, image } from 'gpui-kit'
                                       

                                                        
                                                                                          
import { NAMES, no, regionIn, soughtIn } from './game/desk-read.js'
import { typesOf } from './game/encounter.js'
import { stagesOf } from './game/evolutions.js'
import { itemName } from './game/items.js'
import { RARITIES, rarityOf } from './game/rarity.js'
import { formName, orList, titleCase } from './game/save.js'
                                                      
import { FORMS as PICTURED } from './art-forms.js'
import { scenePath } from './goods.js'
import {
  artwork,
  bar,
  barOf,
  button,
  cardFace,
  chips,
  empty,
  field,
  foot,
  header,
  icon,
  isTight,
  itemSide,
  markOf,
  message,
  nameFit,
  note,
  paintOf,
  pictureOf as shown,
  pressable,
  regionDot,
  side,
  top,
  typeIcon,
  widthOf,
} from './kit.js'
                                                                      
import { itemPicture } from './own-tiles.js'
import { ARROW, rarityBadge, tile } from './tiles.js'
import { speechOf } from './view-box.js'
import { evolveQuestion, formAt, intoName, longName, nameAmong, named } from './window.js'
                                                                

                                          
                                                                                            

const SHOWS                   = [
  ['all', 'All'],
  ['unseen', 'Not seen'],
  ['seen', 'Seen, not caught'],
  ['caught', 'Caught'],
]
const PLACES                            = {
  meadow: 'in the meadow',
  hills: 'in the hills',
  mountains: 'in the mountains',
  lake: 'by the lake',
  forest: 'in the forest',
}
const TIMES                                                  = {
  dawn: { icon: 'dawn', says: 'at dawn' },
  day: { icon: 'sun', says: 'by day' },
  dusk: { icon: 'dusk', says: 'at dusk' },
  night: { icon: 'type_dark', says: 'at night' },
}
const DAY_MS = 86_400_000

/** Whose page was open since they were seen: no longer new. */
export const looked = new Set        ()

const pageOf = (s          , desk      ) =>
  s.at ? desk.page(+s.at, s.form?.startsWith(`${s.at}-`) ? s.form.slice(s.at.length + 1) : undefined) : null
const isAs = (show      ) => (r        ) => show === 'all' || r.state === show
// Not one of days ahead either, met while the clock, or another computer's, was fast.
const isNew = (r        ) =>
  r.firstSeen !== null && Math.abs(Date.now() - r.firstSeen) < DAY_MS && !looked.has(r.number)
const rowOf = (key        , desk      )                     => (/^\d+$/.test(key) ? desk.dex()[+key - 1] : undefined)
const typed = (s          ) => soughtIn(s.q)

// ── What it lists ──

// Before the filter: a search looks through every region.
const base = (s          , desk      ) =>
  typed(s) ? desk.search(s.q).rows : desk.dex(s.region === 'all' ? undefined : s.region)

export function countsOf(s          , desk      )                       {
  const counts = { all: 0, unseen: 0, seen: 0, caught: 0 }
  for (const { state } of base(s, desk)) {
    counts.all++
    counts[state]++
  }
  return counts
}

function list(s          , desk      ) {
  const rows = base(s, desk).filter(isAs(s.show))
  if (!typed(s) && s.region !== 'all') return [{ keys: rows.map(r => `${r.number}`) }]
  return [...desk.regions]
    .sort((a, b) => Number(b.id === s.region) - Number(a.id === s.region))
    .map(r => ({
      title: r.ticket === 'owned' ? r.name : `${r.name}, not reached yet`,
      keys: rows.filter(it => it.region === r.id).map(it => `${it.number}`),
    }))
    .filter(g => g.keys.length)
}

const isListed = (s          , desk      ) => list(s, desk).some(g => g.keys.includes(s.at))
/** With somebody chosen whom the list shows: who was, or the first. */
const settled = (s          , desk      )           =>
  isListed(s, desk) ? s : { ...s, at: list(s, desk)[0]?.keys[0] ?? '' }
/** A region from its beginning, on the first one caught. */
function opened(s          , region                    , desk      )           {
  const { isPicking: _, ...rest } = s
  const to           = { ...rest, region, q: '', show: 'all' }
  const rows = desk.dex(region === 'all' ? undefined : region)
  return isListed(to, desk) ? to : { ...to, at: `${(rows.find(isAs('caught')) ?? rows[0] ).number}` }
}

// ── How far a region is ──

                 
              
                
               
                                            
               
               
                                                     
 
export function standingOf(region                    , desk      )           {
  const of = region === 'all' ? desk.regions : [regionIn(desk, region) ]
  const sum = (key                             ) => of.reduce((n, r) => n + r[key], 0)
  const [seen, caught, total] = [sum('seen'), sum('caught'), sum('total')]
  const known = {
    seen,
    caught,
    total,
    ...(caught === total ? { done: 'All caught' } : seen === total ? { done: 'All seen' } : {}),
  }
  const [r] = of
  if (region === 'all' || !r) return known
  if (r.ticket !== 'owned')
    return { ...known, link: { label: `How to open ${r.name}`, go: { to: 'region', at: r.id }, isLocked: true } }
  const next = desk.regions[desk.regions.indexOf(r) + 1]
  if (!next || next.id !== desk.next || desk.isUndecided || r.needed === null) return known
  const label = r.toSee ? `${r.toSee} more to see opens ${next.name}` : `The ${next.name} ticket is on sale`
  return { ...known, goal: r.needed, link: { label, go: { to: 'region', at: next.id } } }
}

// ── A species' page ──

             
                            
              
              
                                                       
                                                
                                    
 
/** Where to look, as far as the game's odds go. */
export function whereOf(page         , desk      )       {
  const { places, times } = page
  const r = regionIn(desk, page.region) 
  if (!page.isWild)
    return { text: 'This form never comes by in the wild.', sign: { text: 'Never in the wild', icon: 'x' } }
  const where = places.length ? `Most often ${orList(places.map(p => PLACES[p]))}` : 'Turns up anywhere'
  const dark = times.filter(t => t !== 'day')
  const when = [times.includes('day') && 'by day', dark.length > 0 && `at ${orList(dark)}`].filter(Boolean).join(' or ')
  const text = `Lives in ${r.name}. ${where}${when && `, ${when}`}.`
  const go       = { to: 'region', at: r.id }
  if (r.ticket !== 'owned')
    return { text, sign: { text: 'Not yet', icon: 'lock' }, link: { label: `How to open ${r.name}`, go } }
  const here = desk.regions.find(it => it.isHere) 
  if (!r.isHere)
    return {
      text,
      sign: { text: 'Not here', icon: 'region' },
      link: { label: `You are in ${here.name}. Sail to ${r.name}`, go },
    }
  const { landscape, phase } = desk.now
  const now = `Now: ${PLACES[landscape]}, ${TIMES[phase].says}.`
  // Nobody comes by then.
  if (!desk.party.length)
    return { text, now: 'Wild Pokémon come once you have a partner.', sign: { text: 'Not yet', icon: 'lock' } }
  if (desk.isResting)
    return { text, now: 'No wild one comes while your Pokémon are resting.', sign: { text: 'Not now', icon: 'clock' } }
  const isGood = (!places.length || places.includes(landscape)) && (!times.length || times.includes(phase))
  return {
    text,
    now,
    sign: isGood ? { text: 'Best time now', icon: 'ok', isGood } : { text: 'Can come now', icon: 'clock' },
  }
}

            
                                               
              
               
                                                     
               
               
                                                     
                 
 
// The game's sentence in as much as an arrow has room for: `Lv 25` and a moon.
function wayOf({ text, item }                         )      {
  let rest = text
  const take = (what        ) => {
    const [found, part = found] = rest.match(what) ?? []
    if (found) rest = rest.replace(found, '')
    return part
  }
  const words           = []
  const marks         = []
  const region = take(/ after Pokemon… › region (\w+)/)
  if (item) {
    if (take(/^holding an? /)) words.push('Held')
    else take(/^with an? /)
    rest = rest.replace(itemName(item), '')
  }
  const level = take(/^at (Lv \d+)/)
  if (level) words.push(level)
  if (take(/^with friendship/)) marks.push({ icon: 'type_fairy', says: 'Friendship' })
  if (take(/,? only under a full moon/)) words.push('Full moon')
  for (const { icon, says } of Object.values(TIMES))
    if (take(new RegExp(`(?<!not) ${says}`))) marks.push({ icon, says: says[0] .toUpperCase() + says.slice(1) })
  const only = take(/, (female|male) only/)                                 
  if (only) marks.push({ icon: only, says: `Only a ${only} one` })
  rest = rest.replace(/^[, ]+/, '')
  if (rest) words.push(words.length ? rest : rest[0] .toUpperCase() + rest.slice(1))
  return { text, words: words.join(', '), marks, ...(item ? { item } : {}), ...(region ? { region } : {}) }
}

             
                
              
            
              
                 
             
                                                                  
                                  
                     
             
 
// One for each way through a family that goes on after it parts: only one of the two Mr. Mime becomes Mr. Rime.
const linesOf = (it         , form = it.form)                                          =>
  it.next.some(to => to.next.length)
    ? it.next.flatMap(to =>
        linesOf(to, it.next.length > 1 ? to.form : form).map(line => ({ ...line, stages: [[it], ...line.stages] })),
      )
    : [{ form, stages: it.next.length ? [[it], it.next] : [[it]] }]
/** The lines it is in, each a list of stages; none for one that doesn't evolve. */
export function chainsOf(page         , families           , desk      )                                        {
  const all = families
    .flatMap(family => linesOf(family))
    .map(({ form, stages }, i) => ({
      form,
      stages: stages.map(stage =>
        stage.map((it)       => ({
          id: `${i}-${it.number}-${it.form}`,
          number: it.number,
          form: it.form,
          name: it.name ?? '???',
          isHere: it.number === page.number && it.form === page.form,
          row: it,
          ...(it.region === page.region ? {} : { region: regionIn(desk, it.region) }),
          ways: it.ways.map(wayOf),
        })),
      ),
    }))
  const its = all.filter(({ stages }) => stages.flat().some(it => it.number === page.number))
  const mine = its.filter(({ stages }) => stages.length > 1)
  return mine.map(({ form, stages }) => {
    // Obstagoon has one form, whatever its first stage was.
    const isPlain = form === 'regular' || its.length === 1
    // Of one not seen not even that is told.
    const which = page.state === 'unseen' ? 'another' : formName(form)
    return { title: isPlain ? 'Evolution' : `Evolution, ${which} form`, stages }
  })
}

                                                
/** Those of the form shown: one with no way of its own evolves as the plain one does. Else another's, with its title. */
export function ownChains(page         , families           , desk      )                                      {
  const all = chainsOf(page, families, desk)
  const its = [page.form, 'regular'].map(form =>
    all.filter(c => c.stages.flat().some(it => it.number === page.number && it.form === form)),
  )
  const own = its.find(chains => chains.length)
  // The game's table says of a form by its name that it never evolves (Eternal Floette), unlike the plain one.
  const [mine, plain] = [page.form, 'regular'].map(form => stagesOf(NAMES[page.number - 1] , form).length)
  if (!its[0] .length && !mine && plain) return { chains: [] }
  return own ? { chains: own } : { chains: all, ...(all[0] ? { title: all[0].title } : {}) }
}

// Into which, where it could become several by itself.
const evolves = (name        , { into, item }        , ways          ) =>
  `Evolve ${name}${!item && ways.filter(g => !g.item).length > 1 ? ` into ${intoName(into)}` : ''}`

// Those of yours that can evolve now by a press: ready, or by an item in the Bag. `short`: under its name.
function growthsOf(
  page         ,
  desk      ,
)                                                                                       {
  return page.yours
    .filter(m => m.place === 'party')
    .flatMap(mon => {
      const ways = (desk.detail(mon.id)?.growth ?? []).filter(g => !g.item || g.item.count > 0)
      const name = nameAmong(mon, desk)
      return ways.map(way => {
        const { into, item, off } = way
        const label = item ? `Use ${item.name} on ${name}` : evolves(name, way, ways)
        const short = item ? `Use ${item.name}` : label === `Evolve ${name}` ? 'Evolve' : `Into ${intoName(into)}`
        const set = { ask: JSON.stringify([mon.id, into.number, into.form, item?.id]) }
        return {
          mon,
          into: `${into.number}-${into.form}`,
          short,
          ...(item ? { item: item.id } : {}),
          choice: { label, ...(off ? { off } : {}), set },
        }
      })
    })
}
// What `ask` asks about, if that can still be done.
function askedOf(ask        , desk      )                                            {
  const [id, number, form, item] = JSON.parse(ask)                                           
  const mon = desk.detail(id)
  const growth = mon?.growth?.find(
    ({ into, item: by, off }) =>
      !off && into.number === number && into.form === form && by?.id === (item ?? undefined) && by?.count !== 0,
  )
  return mon && growth ? { mon, growth } : null
}

const inBox = (page         ) => page.yours.filter(m => m.place === 'box')
function seeInBox(page         )                     {
  const count = inBox(page).length
  return count && page.species ? [{ label: `See ${count} in the box`, go: { to: 'box', species: page.species } }] : []
}

// ── Drawing ──

                        

// On its card, of one that isn't common. Nothing of one not seen.
function badgeOf({ species }        ) {
  const rarity = species && rarityOf(species)
  return rarity && rarity !== 'common' ? rarity : null
}

// Larger than any on a card, one size for all windows: each size is a file of its own.
const bigSize = (ui    ) => (ui.size.isSmall ? 154 : 244)

function pictureOf(
  { ui, picture }   ,
  r        ,
  size = ui.size.picture,
  form = 'regular',
  ink = ui.p.silhouette,
)          {
  const isUnseen = r.state === 'unseen'
  return {
    path: picture(NAMES[r.number - 1] , { size, form, ...(isUnseen ? { ink } : {}) }),
    mark: isUnseen ? 'ask' : typeIcon(typesOf(NAMES[r.number - 1] , form)[0] ),
  }
}

// Of the size it has in the Mart: each size is a file of its own.
const itemIn = (hands   , id        ) => itemPicture(hands, id, itemSide(hands.ui.size))

const text = (ui    , words        ) => div().text_size(ui.size.text.body).line_height('20px').child(words)
const small = (ui    , words        ) => div().text_size(ui.size.text.label).text_color(ui.p.muted).child(words)
const bold = (words        ) => div().font_bold().child(words)

const dot = (ui    , desk      , region                    ) =>
  region === 'all' ? icon('region', 16, ui.p.ink) : regionDot(ui, regionIn(desk, region) .color)
const nameIn = (desk      , region                    ) =>
  region === 'all' ? 'All regions' : regionIn(desk, region) .name

// Opens the regions over the list, and shuts them.
function picker({ ui, s, desk, set, back }   )          {
  const { p, size } = ui
  const name = nameIn(desk, s.region)
  const onPress        = cx => {
    set({ isPicking: !s.isPicking })
    ui.go(s.isPicking ? 'region' : `region-${s.region}`, cx)
  }
  return pressable(
    ui,
    h_flex()
      .flex_none()
      .h(38)
      .px(size.isNarrow ? 8 : 11)
      .gap(size.isNarrow ? 5 : 7)
      .items_center()
      .rounded(14)
      .bg(p.card)
      .border(2)
      .border_color(s.isPicking ? p.ink : p.line)
      .when(!s.isPicking, el => el.hover(s => s.border_color(p.muted)))
      .text_size(size.text.body)
      .text_color(p.ink)
      .font_semibold()
      .whitespace_nowrap()
      .child(dot(ui, desk, s.region))
      // Beside the way back only its colour has room.
      .when(!(size.isNarrow && back), el => el.child(size.isNarrow && s.region === 'all' ? 'All' : name))
      .child(icon('down', 13, p.ink)),
    {
      id: 'region',
      label: `Region: ${name}. Change`,
      onPress,
      radius: 14,
      border: 2,
      role: 'combo_box',
      isQuick: true,
    },
  )
}

function regions({ ui, s, desk, set }   )          {
  const { p, size } = ui
  const ids = [...desk.regions.map(r => r.id), 'all'         ]
  // All nine in sight, unless the window is lower than Herdr lets it be.
  const height = Math.max(40, Math.min(60, Math.floor((size.height - (size.isSmall ? 74 : 86)) / ids.length) - 5))
  const at = ids.findIndex(id => ui.at === `region-${id}`)
  if (at >= 0) ui.menuScroll.scroll_to_item(at)
  const one = (id                    ) => {
    const { seen, caught, total, done } = standingOf(id, desk)
    const r = id === 'all' ? null : regionIn(desk, id)
    const [mark, words]                            = r?.isHere
      ? [size.isNarrow ? 'pin' : null, 'You are here']
      : r && r.ticket !== 'owned'
        ? ['lock', 'Closed']
        : done
          ? ['medal', done]
          : [null, '']
    const isOn = id === s.region
    const name = nameIn(desk, id)
    return pressable(
      ui,
      v_flex()
        .flex_none()
        .h(height)
        .px(size.isNarrow ? 8 : 12)
        .justify_center()
        .gap(height < 54 ? 1 : 4)
        .when(height < 54, el => el.line_height(1.2))
        .rounded(14)
        .bg(p.card)
        .border(3)
        .border_color(isOn ? p.ink : '#00000000')
        .hover(s => s.bg(p.off))
        .text_color(p.ink)
        .text_size(size.text.body)
        .font_semibold()
        .child(
          h_flex()
            .gap(8)
            .items_center()
            .child(dot(ui, desk, id))
            .child(name)
            .child(div().flex_1())
            .when(mark !== null, el => el.child(icon(mark , 14, p.ink)))
            .when(!(mark && size.isNarrow), el => el.child(div().text_size(size.text.label).child(words))),
        )
        .child(
          h_flex()
            .gap(10)
            .items_center()
            .child(
              div()
                .flex_1()
                .child(bar(ui, { total, seen, caught, isThin: true, speech: `${name}: ${seen} seen` })),
            )
            .child(small(ui, `${seen} of ${total} seen`).font_normal()),
        ),
      {
        id: `region-${id}`,
        label: [name, words, `${seen} of ${total} seen, ${caught} caught`].filter(Boolean).join(', '),
        onPress: cx => {
          set({ ...opened(s, id, desk), isPicking: false })
          ui.go('list', cx)
        },
        group: 'regions',
        isOn,
        radius: 14,
        border: 3,
        isQuick: true,
      },
    )
  }
  const list = v_flex()
    .id('regions')
    .role('group')
    .accessibility_label('Regions')
    .min_h(0)
    .overflow_y_scroll()
    .track_scroll(ui.menuScroll)
    .px(size.pad)
    // Room for the ring of the first and the last one.
    .py(3)
    .gap(5)
    .children(ids.map(one))
  // The rest of the room is not on what scrolls: Herdr counts it twice there.
  return v_flex().relative().flex_1().min_h(0).pt(3).pb(5).child(list).child(barOf('regions'))
}

function progress(hands   )          {
  const { ui, s, desk } = hands
  const { p, size } = ui
  const { seen, caught, total, goal, done, link } = standingOf(s.region, desk)
  return (
    v_flex()
      .flex_none()
      .gap(size.isSmall ? 3 : 6)
      .child(
        bar(ui, {
          total,
          seen,
          caught,
          ...(goal === undefined ? {} : { goal }),
          speech: `${seen} seen and ${caught} caught of ${total}`,
        }),
      )
      // The filters under it tell the numbers.
      .when(link !== undefined || (done !== undefined && goal === undefined), el =>
        el.child(
          h_flex()
            .gap(12)
            .items_center()
            .min_h(32)
            .text_size(size.text.label)
            .text_color(p.ink)
            .when(done !== undefined && goal === undefined, el =>
              el.child(
                h_flex()
                  .gap(5)
                  .items_center()
                  .text_color(p.good)
                  .child(icon('medal', 16, p.good))
                  .child(bold(done )),
              ),
            )
            .when(link !== undefined, el => {
              const { isLocked, ...choice } = link 
              return el.child(
                button(ui, {
                  id: 'goal',
                  kind: 'link',
                  isSmall: true,
                  ...(isLocked ? { icon: 'lock'          } : {}),
                  ...hands.deal(choice),
                }),
              )
            }),
        ),
      )
  )
}

// Whose nickname was typed: over the list, with the way to them.
function whose({ ui, s, desk, go }   )            {
  const yours = typed(s) ? desk.search(s.q).yours : []
  return yours.slice(0, ui.size.isSmall ? 1 : 3).map(m =>
    div()
      .id(`whose-of-${m.id}`)
      .child(
        message(ui, {
          text: `${named(m)} is in your ${m.place === 'party' ? 'party' : 'PC Box'}`,
          kind: 'hint',
          icon: 'ok',
          action: { id: `whose-${m.id}`, label: 'See it', onPress: () => go({ to: 'box', at: m.id }) },
        }),
      ),
  )
}

// What the first days need to be told.
function welcome({ ui, s, desk, go }   )            {
  const { p, size } = ui
  if (typed(s)) return []
  if (desk.partner) {
    const { region } = desk.partner
    const isFirst = !desk.party.length && !desk.box.length
    const onPress = () => go({ to: 'region', at: region })
    return [
      v_flex()
        .py(size.isSmall ? 2 : 10)
        .gap(8)
        .items_center()
        .text_center()
        .text_size(size.text.heading)
        .text_color(p.ink)
        .child(
          bold(
            isFirst
              ? 'Your Pokédex starts with your first partner.'
              : `A partner waits for you in ${regionIn(desk, region) .name}.`,
          ),
        )
        .child(
          button(ui, {
            id: 'partner',
            kind: 'main',
            label: size.isNarrow ? 'Choose' : 'Choose your first partner',
            speech: 'Choose your first partner',
            onPress,
          }),
        ),
    ]
  }
  if (s.show !== 'all' || standingOf('all', desk).seen > 1) return []
  return [
    v_flex()
      .text_color(p.ink)
      .child(bold('Your Pokédex starts here.'))
      .child(text(ui, 'Wild Pokémon turn up by themselves while you work.')),
  ]
}

function nothing({ ui, s, desk, set }   )          {
  const q = typed(s)
  const show = SHOWS.find(([it]) => it === s.show) [1]
  // The search finds somebody: only the filter is in the way.
  const isFiltered = q !== '' && countsOf(s, desk).all > 0
  const onPress = () => {
    const to = { show: 'all'         , ...(isFiltered ? {} : { q: '' }) }
    set({ ...to, at: settled({ ...s, ...to }, desk).at })
  }
  const action = { label: 'Show all', onPress }
  if (isFiltered) return empty(ui, { title: `Nothing for “${s.q.trim()}” under ${show}`, action })
  if (q) {
    const isNumber = /^\d+$/.test(q)
    return empty(ui, {
      title: isNumber ? `No Pokémon has number “${q}”` : `No Pokémon you've seen is called “${s.q.trim()}”`,
      ...(isNumber ? {} : { text: "One you haven't seen can be found by its number or its whole name." }),
      action,
    })
  }
  const where = s.region === 'all' ? '' : ` in ${nameIn(desk, s.region)}`
  return empty(ui, { title: s.show === 'unseen' ? `You've seen every one${where}` : 'Nothing here yet', action })
}

function left(hands   )            {
  const { ui, s, desk, set } = hands
  const { size } = ui
  const head = header(ui, { title: 'Pokédex', back: hands.back, end: picker(hands) })
  if (s.isPicking) return [top(ui, [head]), regions(hands)]
  const counts = countsOf(s, desk)
  const over = [...whose(hands), ...welcome(hands)]
  return [
    top(ui, [
      head,
      progress(hands),
      field(ui, { id: 'search', field: hands.field('q'), label: 'Search name or number', leadsTo: 'list' }),
      chips(ui, {
        id: 'show',
        label: 'Show',
        chips: SHOWS.map(([show, label]) => ({
          id: show,
          label,
          count: counts[show],
          isOn: s.show === show,
          onPress: () => {
            const { at } = settled({ ...s, show }, desk)
            set({ show, at })
          },
        })),
      }),
    ]),
    ...(over.length ? [v_flex().flex_none().px(size.pad).pb(8).gap(6).children(over)] : []),
    counts[s.show] ? hands.list({ label: 'Species' }) : nothing(hands),
  ]
}

// How a step's Pokémon is told where only its picture is.
const toldOf = ({ name, row, region, ways }      ) =>
  [
    row.state === 'unseen' ? `Not seen, number ${no(row.number)}` : name,
    region && `in ${region.name}`,
    ways.map(({ text }) => text).join(' or '),
  ]
    .filter(Boolean)
    .join(', ')

function stepOf(hands   , page         , it      , how                                                     )          {
  const { ui, s, desk } = hands
  const { p, size } = ui
  const { picture, width, isBare } = how
  const { field, ink } = paintOf(page.types, p.isDark)
  const name = nameFit(it.name, width - 4, size.text.label, 11)
  return pressable(
    ui,
    v_flex()
      .w(width)
      .flex_none()
      .py(size.isSmall ? 2 : 4)
      .items_center()
      .text_center()
      .rounded(size.isSmall ? 12 : 16)
      .tooltip(toldOf(it))
      .when(it.isHere, el => el.bg(field).text_color(ink))
      .when(!it.isHere, el => el.hover(s => s.bg(p.off)))
      .child(
        shown(
          ui,
          pictureOf(hands, it.row, size.picture, it.form, it.isHere ? p.shade : undefined),
          picture,
          it.isHere ? ink : undefined,
        ),
      )
      .when(!isBare, el =>
        el.children(
          name.lines.map(line =>
            div()
              .text_size(name.size)
              .line_height(`${name.size + 3}px`)
              .whitespace_nowrap()
              .child(line),
          ),
        ),
      )
      .when(!isBare && it.region !== undefined, el =>
        el.child(
          h_flex()
            .gap(4)
            .items_center()
            .text_size(size.text.note)
            .line_height('15px')
            .font_normal()
            .text_color(p.muted)
            .child(regionDot(ui, it.region .color, 10))
            .child(it.region .name),
        ),
      ),
    {
      id: `step-${it.id}`,
      label: toldOf(it),
      radius: size.isSmall ? 12 : 16,
      isQuick: true,
      onPress() {
        const to = formAt(it.number, it.form)
        if (it.isHere) return
        if (isListed({ ...s, ...to }, desk)) hands.set(to)
        else hands.go({ to: 'dex', ...to })
      },
    },
  )
}

// How it comes about: a level, an item that leads to the Mart, signs. In a `row`, or over the ›.
function howOf(hands   , { id, ways }      , isRow = false)          {
  const { ui, go } = hands
  const { p, size } = ui
  const [sign, picture] = size.isSmall ? [14, 22] : [16, 30]
  const words = ways.map(w => w.words).filter(Boolean)
  const marks = ways.flatMap(w => w.marks)
  const items = ways.flatMap(({ item }, i) =>
    item
      ? [
          pressable(
            ui,
            h_flex()
              .size(Math.max(28, picture + 4))
              .flex_none()
              .items_center()
              .justify_center()
              .rounded(9)
              .tooltip(`${itemName(item)}, in the Mart`)
              .hover(s => s.bg(p.off))
              .child(shown(ui, itemIn(hands, item), picture)),
            {
              id: `way-${id}-${i}`,
              label: `${itemName(item)}, in the Mart`,
              radius: 9,
              onPress: () => go({ to: 'mart', at: item }),
            },
          ),
        ]
      : [],
  )
  // Two of its line can have the same sign, and Herdr tells those apart by what they are in.
  return (isRow ? h_flex() : v_flex())
    .id(`how-${id}`)
    .flex_none()
    .max_w(ARROW[size.isSmall ? 0 : 1])
    .gap(1)
    .items_center()
    .justify_center()
    .text_center()
    .text_size(size.isSmall ? 12 : 14)
    .line_height(size.isSmall ? '15px' : '18px')
    .font_bold()
    .when(items.length > 0, el => el.child(h_flex().children(items)))
    .children(words.map(text => div().child(text)))
    .when(marks.length > 0, el => el.child(h_flex().children(marks.map(mark => markOf(mark, sign, p.ink)))))
    .when(!isRow, el => el.child(icon('right', size.isSmall ? 14 : 18, p.muted)))
}

// The room in a tile, from side to side.
export const roomIn = (ui    ) => ui.sideWidth - (ui.size.isSmall ? 40 : 64)

function chain(hands   , page         , { stages }       )          {
  const { ui } = hands
  const { size } = ui
  const last = stages.at(-1) 
  const line = (steps        , isLast         ) => {
    const isLong = stages.length > 2
    const width = size.isSmall ? (isLong ? (size.isNarrow ? 50 : 54) : 80) : isLong ? 82 : 104
    // What the steps and the gaps leave.
    const left = Math.floor((roomIn(ui) - stages.length * width) / (stages.length - 1)) - 4
    const arrow = Math.min(left, ARROW[size.isSmall ? 0 : 1])
    const how = {
      width,
      picture: isLast || last.length === 2 ? (size.isSmall ? 40 : 54) : size.isSmall ? 46 : size.picture,
      isBare: size.isSmall && isLong,
    }
    return steps.map(it =>
      h_flex()
        .flex_none()
        .gap(2)
        .items_center()
        // All as wide, or pictures under each other would not be in line.
        .when(it.ways.length > 0, el => el.child(howOf(hands, it).w(arrow)))
        .child(stepOf(hands, page, it, how)),
    )
  }
  if (last.length <= 2)
    return h_flex()
      .w_full()
      .gap(2)
      .items_center()
      .justify_center()
      .children(stages.slice(0, -1).flatMap(stage => line(stage, false)))
      .child(
        v_flex()
          .gap(4)
          .children(line(last, last.length > 1)),
      )
  // Two rows of four, and over them the one they come from, unless it is the one shown.
  const columns = Math.min(4, last.length)
  const gap = 4
  const width = Math.floor((roomIn(ui) - gap * (columns - 1)) / columns)
  const from = stages.slice(0, -1).flat()
  return v_flex()
    .w_full()
    .gap(gap)
    .items_center()
    .when(!from.some(it => it.isHere), el =>
      el.child(h_flex().children(line(from, true))).child(icon('down', size.isSmall ? 12 : 14, ui.p.muted)),
    )
    .child(
      h_flex()
        .w_full()
        .flex_wrap()
        .justify_center()
        .gap(gap)
        .children(
          last.map(it =>
            v_flex()
              .items_center()
              .child(stepOf(hands, page, it, { width, picture: size.isSmall ? 34 : 50, isBare: last.length > 4 }))
              .child(howOf(hands, it, true).min_h(28)),
          ),
        ),
    )
}

function evolution(hands   , page         , { chains, title }                              )          {
  const { ui } = hands
  const { p, size } = ui
  const quiet = (words        ) => div().text_size(size.text.label).font_semibold().text_color(p.muted).child(words)
  const steps = chains.flatMap(c => c.stages.flat())
  return tile(ui, {
    id: 'evolution',
    label: 'Evolution',
    children: [
      ...(title ? [quiet(title)] : []),
      ...(chains.length ? chains.map(it => chain(hands, page, it)) : [quiet("Doesn't evolve")]),
      ...steps.flatMap(({ name, ways }) =>
        ways.flatMap(({ region }) =>
          region ? [quiet(`For ${name} type “region ${region}” in “Pokemon…”. It takes no ticket.`)] : [],
        ),
      ),
    ],
  }).when(!size.isSmall && !size.isShort, el => el.min_h(130))
}

// A press that evolves one of them, or what has to be done first.
function growths(hands   , page         )                    {
  const { ui, desk, off, deal } = hands
  const all = growthsOf(page, desk)
  const whyOf = ({ choice }                      ) => choice.off ?? off ?? undefined
  const buttons = all.map((it, i) => () => {
    const { choice, mon, into, short, item } = it
    const why = whyOf(it)
    const next = all[i + 1]
    const { label, ...rest } = deal({ ...choice, ...(why ? { off: why } : {}) })
    // One in words and one short would look like two kinds.
    const isShort = all.some(g => g.mon === mon && isTight(ui, g.choice.label, true))
    return (
      v_flex()
        .gap(4)
        .when(isShort && all[i - 1]?.mon !== mon, el => el.child(note(ui, { text: longName(mon, desk) })))
        .child(
          h_flex().child(
            button(ui, {
              id: `evolve-${mon.id}-${into}${item ? `-${item}` : ''}`,
              label: isShort ? short : label,
              speech: label,
              isSmall: true,
              isWide: true,
              // One is what there is to do here; several are a choice.
              ...(all.length > 1 ? {} : { kind: 'main'         , family: 'party'          }),
              ...(item ? {} : { icon: 'up'          }),
              ...rest,
            }).when(item !== undefined, el => el.child(shown(ui, itemIn(hands, item ), 22))),
          ),
        )
        // Of several off for the same reason, under the last.
        .when(why !== undefined && !(next && whyOf(next) === why), el => el.child(note(ui, { text: why  })))
    )
  })
  if (all.length || page.yours[0]?.place !== 'box') return buttons
  // Not each of up to 960 of one kind: nothing else of one decides which stones work on it.
  const kinds = new Map(inBox(page).map(m => [`${m.form} ${m.gender}`, m]))
  const uses = [...kinds.values()].flatMap(mon =>
    (desk.detail(mon.id)?.growth ?? []).flatMap(({ item, into }) => (item?.count ? [{ mon, item, into }] : [])),
  )
  const use = uses.find(({ mon }) => mon.form === page.form) ?? uses[0]
  if (!use) return []
  const which = use.mon.form === page.form ? 'this one' : use.mon.kind
  const whom = use.into.only ? `${which} if it is ${use.into.only}` : which
  return [() => text(ui, `Your ${use.item.name} works on ${whom}. Put one in your party first.`)]
}

// The highest levels, each a way to it. The rest are in the Box.
function yours({ ui, go }   , page         )          {
  const { p, size } = ui
  const all = [...page.yours].sort((a, b) => b.level - a.level)
  const most = size.isSmall ? 2 : 3
  const rest = [...all.slice(most, 6).map(speechOf), ...(all.length > 6 ? [`${all.length - 6} more`] : [])].join('; ')
  const one = (m     ) =>
    pressable(
      ui,
      h_flex()
        .flex_none()
        .h(size.isSmall ? 28 : 32)
        .px(size.isSmall ? 8 : 10)
        .gap(5)
        .items_center()
        .rounded(12)
        .bg(p.off)
        .hover(s => s.bg(p.line))
        .tooltip(speechOf(m))
        .child(`Lv ${m.level}`)
        .when(m.isShiny, el => el.child(markOf({ icon: 'shiny', says: 'Shiny' }, 13, p.ink)))
        .when(Boolean(m.gender), el => el.child(markOf({ icon: m.gender , says: titleCase(m.gender ) }, 13, p.ink))),
      { id: `mine-${m.id}`, label: speechOf(m), radius: 12, isQuick: true, onPress: () => go({ to: 'box', at: m.id }) },
    )
  const uncaught = all.length > page.caught ? ` ${all.length > 1 ? 'Some' : 'It'} joined you without being caught.` : ''
  return tile(ui, {
    id: 'yours',
    label: `You have ${all.length}.${uncaught}`,
    children: [
      h_flex()
        .w_full()
        .gap(6)
        .items_center()
        .text_size(size.text.label)
        .child(div().id('yours-word').tooltip(`You have ${all.length}.${uncaught}`).child('Yours'))
        .children(all.slice(0, most).map(one))
        .when(all.length > most, el =>
          el.child(
            small(ui, `+${all.length - most}`)
              .id('yours-more')
              .role('label')
              .accessibility_label(rest)
              .tooltip(rest),
          ),
        ),
    ],
  }).px(size.isSmall ? 9 : 14)
}

function home(hands   , page         )          {
  const { ui, desk } = hands
  const { p, size } = ui
  const { text: words, now, sign, link } = whereOf(page, desk)
  const r = regionIn(desk, page.region) 
  const { landscape, phase } = desk.now
  const { places, times } = page
  const pad = size.isSmall ? 9 : 14
  const room = roomIn(ui) + 2 * (size.isSmall ? 6 : 10) - 2 * pad
  const isOff = r.isHere && times.length > 0 && !times.includes(phase)
  // Beside the times if they aren't too small then, else over them.
  const wideIn = (points        ) => Math.min(size.isSmall ? 48 : 104, Math.floor(points / places.length) - 6)
  const beside = wideIn(room - 8 - (times.length + Number(isOff)) * (size.isSmall ? 34 : 44) - (isOff ? 70 : 0))
  const wide = beside >= (size.isSmall ? 40 : 56) ? beside : wideIn(room)
  const pill = h_flex()
    .flex_none()
    .h(28)
    .pl(8)
    .pr(11)
    .gap(size.isSmall ? 4 : 6)
    .items_center()
    .rounded(14)
    .bg(sign.isGood ? p.good : p.off)
    .text_color(sign.isGood ? p.card : p.ink)
    .text_size(size.text.label)
    .whitespace_nowrap()
    .child(icon(sign.icon, 15, sign.isGood ? p.card : p.ink))
    .child(sign.text)
  const deal = link && hands.deal(link)
  const told = deal
    ? pressable(ui, pill.hover(s => s.bg(p.line)).tooltip(deal.label), {
        id: 'where',
        radius: 14,
        ...deal,
        label: `${sign.text}. ${deal.label}`,
      })
    : pill.when(now !== undefined, el => el.id('sign').tooltip(`${now} ${words}`))
  const scene = (it           ) =>
    div()
      .id(`scene-${it}`)
      .flex_none()
      .p(1)
      .border(2)
      .border_color(r.isHere && it === landscape ? p.ink : '#00000000')
      .rounded(size.isSmall ? 8 : 13)
      .tooltip(`Most often ${PLACES[it]}`)
      .child(
        image(scenePath(it))
          .w(wide)
          .h(Math.round(wide / 1.6)),
      )
  // Ringed: it is now. Dashed: it is now, and not the best.
  const time = (it       , isBest         ) =>
    h_flex()
      .id(`time-${it}`)
      .flex_none()
      .size(size.isSmall ? 30 : 38)
      .items_center()
      .justify_center()
      .rounded(size.isSmall ? 9 : 12)
      .border(2)
      .border_color(!isBest ? p.edge : r.isHere && it === phase ? p.ink : '#00000000')
      .when(isBest, el => el.bg(p.off))
      .when(!isBest, el => el.border_dashed())
      .tooltip(isBest ? `Best ${TIMES[it].says}` : `It is ${it} now`)
      .child(icon(TIMES[it].icon, size.isSmall ? 17 : 22, p.ink))
  return tile(ui, {
    id: 'home',
    label: [words, `${sign.text}.`, now].filter(Boolean).join(' '),
    children: [
      h_flex()
        .w_full()
        .gap(8)
        .items_center()
        .justify_between()
        .child(h_flex().gap(6).items_center().child(regionDot(ui, r.color)).child(r.name))
        .child(told),
      ...(page.isWild
        ? [
            h_flex()
              .w_full()
              .mt(size.isSmall ? 2 : 5)
              .flex_wrap()
              .gap_x(8)
              .gap_y(4)
              .items_center()
              .justify_between()
              .child(
                places.length
                  ? h_flex().children(places.map(scene))
                  : h_flex()
                      .gap(6)
                      .items_center()
                      .child(icon('pin', 18, p.ink))
                      .child('Anywhere'),
              )
              .when(times.length > 0, el =>
                el.child(
                  h_flex()
                    .gap(size.isSmall ? 4 : 6)
                    .items_center()
                    .when(isOff, el => el.child(small(ui, 'Best')))
                    .children(times.map(it => time(it, true)))
                    .when(isOff, el => el.child(small(ui, 'Now')).child(time(phase, false))),
                ),
              ),
          ]
        : []),
    ],
  })
    .px(pad)
    .when(!size.isSmall && !size.isShort, el => el.min_h(110))
}

// Only those there is a picture of, and one look once: the sprite list has some under two names.
// `isTall`: in more than two rows, which would push all else out of sight.
function forms({ ui, set }   , page         )                                                  {
  const pictures = PICTURED[page.species ] ?? {}
  const lookOf = (form        ) => pictures[form] ?? form
  const all = page.forms.filter(form => pictures[form] && page.forms.find(f => lookOf(f) === lookOf(form)) === form)
  const one = (form        ) => ({
    id: form,
    label: formName(form),
    isOn: lookOf(form) === lookOf(page.form),
    onPress: () => set(formAt(page.number, form)),
  })
  const its = ['regular', ...all].map(one)
  const width = its.reduce((sum, { label }) => sum + widthOf(label) * ui.size.text.label + 27, 0)
  return all.length
    ? { part: () => chips(ui, { id: 'form', label: 'Forms', chips: its }), isTall: width > 2 * roomIn(ui) }
    : null
}

function right(hands   )          {
  const { ui, s, desk } = hands
  const { isDark } = ui.p
  const page = pageOf(s, desk)
  if (!page) {
    const paint = paintOf([], isDark)
    return side(ui, {
      paint,
      art: artwork(ui, { paint, picture: { path: null, mark: 'dex' }, name: 'Pick a Pokémon' }),
      parts: [],
    })
  }
  const isSeen = page.state !== 'unseen'
  if (isSeen) looked.add(page.number)
  const paint = paintOf(page.types, isDark)
  const art = artwork(ui, {
    paint,
    isLow: true,
    picture: pictureOf(hands, page, bigSize(ui), page.form, ui.p.shade),
    over: `No. ${no(page.number)}`,
    name: page.name ?? '???',
    ...(isSeen
      ? {
          badge: rarityBadge(ui, rarityOf(page.species ) ),
          types: page.types,
          facts: [
            { value: `${page.seen}`, label: 'Seen' },
            { value: `${page.caught}`, label: 'Caught' },
            ...(page.shiny ? [{ value: `${page.shiny}`, label: 'Shiny' }] : []),
          ],
        }
      : { line: 'Not seen yet' }),
  })
  const its = isSeen ? forms(hands, page) : null
  const family = ownChains(page, hands.family(page.number), desk)
  const parts = [
    its && !its.isTall && its.part,
    // Of one not seen, what it doesn't do is a hint as well.
    (isSeen || family.chains.length > 0) && (() => evolution(hands, page, family)),
    isSeen && growths(hands, page),
    () => home(hands, page),
    page.yours.length > 0 && (() => yours(hands, page)),
    its?.isTall && its.part,
  ]
  const [see] = seeInBox(page)
  return side(ui, {
    paint,
    art,
    parts: parts.filter(part => !Array.isArray(part) || part.length > 0),
    foot: see
      ? () =>
          foot(ui, {
            children: [button(ui, { id: 'see-box', kind: 'main', icon: 'box', isWide: true, ...hands.deal(see) })],
          })
      : undefined,
  })
}

export const dex                        = {
  start(desk) {
    const { id } = desk.regions.find(r => r.isHere) 
    return opened({ at: '', q: '', region: id, show: 'all' }, id, desk)
  },
  arrive(s, { at = '', form = '', region, isUnseen }, desk) {
    const it = rowOf(at, desk)
    const to = opened(
      { ...s, at: it ? at : '', form },
      region ?? (s.region === 'all' || !it ? s.region : it.region),
      desk,
    )
    return isUnseen ? settled({ ...to, show: 'unseen' }, desk) : to
  },
  list,
  nameOf(key, desk) {
    const it = rowOf(key, desk)
    return it ? (it.name ?? `No. ${no(it.number)}`) : null
  },
  question({ ask }, desk) {
    const asked = ask ? askedOf(ask, desk) : null
    if (!asked) return null
    const { mon, growth } = asked
    const { into } = growth
    return evolveQuestion(mon, growth, {
      title: `${evolves(nameAmong(mon, desk), growth, mon.growth ?? [])}?`,
      ...(into.name ? {} : { becomes: `It becomes ${intoName(into)}, which you haven't seen yet.` }),
    })
  },
  // The shell puts it over the state as it is, so what closes has to be said.
  escape: s => (s.isPicking ? { ...s, isPicking: false } : null),
  leave: ({ isPicking: _, ...s }) => s,
  menu(s, desk) {
    const page = pageOf(s, desk)
    if (!page) return []
    const { link } = whereOf(page, desk)
    return [...growthsOf(page, desk).map(g => g.choice), ...seeInBox(page), ...(link ? [link] : [])]
  },
  fields: { q: 'Search name or number' },
  speech(key, desk) {
    const it = rowOf(key, desk)
    if (!it) return ''
    const how = { unseen: 'not seen yet', seen: 'seen, not caught', caught: 'caught' }[it.state]
    const rarity = badgeOf(it)
    const rare = rarity ? `, ${RARITIES[rarity].name.toLowerCase()}` : ''
    return `${no(it.number)} ${it.name ? `${it.name}, ` : ''}${how}${rare}${isNew(it) ? ', new' : ''}`
  },
  cell(key, hands, look) {
    const { desk, ui } = hands
    const it = rowOf(key, desk)
    if (!it) return div()
    const { state, number } = it
    const rarity = badgeOf(it)
    const marks         =
      state === 'unseen'
        ? []
        : [state === 'caught' ? { icon: 'ball', says: 'Caught' } : { icon: 'eye', says: 'Seen, not caught' }]
    return cardFace(
      ui,
      {
        corner: no(number),
        marks,
        ...(rarity ? { badge: rarityBadge(ui, rarity, { isSmall: true }) } : {}),
        picture: pictureOf(hands, it),
        name: it.name ?? '???',
        state,
        paint: paintOf(it.types, ui.p.isDark),
        isNew: isNew(it),
      },
      look,
    )
  },
  enter({ ui, set }) {
    // To what can be done with it: the foot's button, else the first thing on its page.
    const to = ui.stops.find(it => it.id === 'see-box') ?? ui.stops.find(it => it.child !== undefined)
    if (!to) return
    ui.at = to.id
    ui.isByKeys = true
    set({})
  },
  draw: hands => ({ children: left(hands), side: right(hands) }),
}
