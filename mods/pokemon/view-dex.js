// The Pokédex window: a region's species with silhouettes for those not seen, how far it is and what opens the next one,
// and on the right the page of the one chosen.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                       

                                                                                          
import { no, regionIn, soughtIn } from './game/desk-read.js'
import { typesOf } from './game/encounter.js'
import { itemName } from './game/items.js'
import { formName, orList, titleCase } from './game/save.js'
import { SPECIES } from './game/species-data.js'
                                                      
import { FORMS as PICTURED } from './art-forms.js'
import {
  artwork,
  bar,
  button,
  cardFace,
  chips,
  empty,
  evolutionParts,
  field,
  foot,
  header,
  icon,
  message,
  note,
  paintOf,
  pressable,
  regionDot,
  row,
  section,
  side,
  top,
  typeIcon,
  widthOf,
} from './kit.js'
                                                                
import { evolveQuestion, formAt, intoName } from './window.js'
                                                                

                                          
// `form`: which one its page shows, as `formAt` puts it.
                                                                                                           

const SHOWS                   = [
  ['all', 'All'],
  ['unseen', 'Not seen'],
  ['seen', 'Seen, not caught'],
  ['caught', 'Caught'],
]
const PLACES = {
  meadow: 'in the meadow',
  hills: 'in the hills',
  mountains: 'in the mountains',
  lake: 'by the lake',
  forest: 'in the forest',
}
const FORMS                         = { Alola: 'Alolan', Galar: 'Galarian', Hisui: 'Hisuian', Gmax: 'Gigantamax' }
const DAY_MS = 86_400_000
const MOST_YOURS = 6
const NAMES = Object.keys(SPECIES)

/** Whose page was open since they were seen: no longer new. */
export const looked = new Set        ()

const labelOf = (form        ) => FORMS[titleCase(form)] ?? formName(form)
const pageOf = (s          , desk      ) =>
  s.at ? desk.page(+s.at, s.form?.startsWith(`${s.at}-`) ? s.form.slice(s.at.length + 1) : undefined) : null
const isAs = (show      ) => (r        ) => show === 'all' || r.state === show
const isNew = (r        ) => r.firstSeen !== null && Date.now() - r.firstSeen < DAY_MS && !looked.has(r.number)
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
  const label = r.toSee ? `${r.toSee} more to see opens ${next.name}` : `You can get the ${next.name} ticket`
  return { ...known, goal: r.needed, link: { label, go: { to: 'region', at: next.id } } }
}

// ── A species' page ──

/** Where to look, as far as the game's odds go. */
export function whereOf(page         , desk      )                                                                     {
  const { places, times, isRare } = page
  const r = regionIn(desk, page.region) 
  const where = places.length ? `Most often ${orList(places.map(p => PLACES[p]))}` : 'Turns up anywhere'
  const dark = times.filter(t => t !== 'day')
  const when = [times.includes('day') && 'by day', dark.length > 0 && `at ${orList(dark)}`].filter(Boolean).join(' or ')
  const text = `Lives in ${r.name}. ${where}${when && `, ${when}`}.${isRare ? ' Very rare.' : ''}`
  const go       = { to: 'region', at: r.id }
  if (!page.isWild) return { text: 'This form never comes by in the wild.' }
  if (r.ticket !== 'owned') return { text, link: { label: `How to open ${r.name}`, go } }
  const here = desk.regions.find(it => it.isHere) 
  if (!r.isHere) return { text, link: { label: `You are in ${here.name}. Sail to ${r.name}`, go } }
  const { landscape, phase } = desk.now
  const isGood = (!places.length || places.includes(landscape)) && (!times.length || times.includes(phase))
  const now = `Now: ${PLACES[landscape]}, ${phase === 'day' ? 'by day' : `at ${phase}`}.`
  return { text, now: now + (isGood ? ' A good time.' : '') }
}

                                          
// The game's sentences ("at Lv 35 at night") in the few words there is room for.
function waysOf({ ways }         )        {
  const items = [...new Set(ways.flatMap(w => w.item ?? []))]
  const byItem = items.map((item)        => {
    const texts = ways.flatMap(w => (w.item === item ? [w.text] : []))
    const when = orList(
      texts.map(text => text.slice(text.indexOf(itemName(item)) + itemName(item).length).replace(/^,? /, '')),
    )
    const how = [texts[0] .startsWith('holding') && 'held', when].filter(Boolean).join(', ')
    return [{ text: itemName(item), item }, ...(how ? [{ text: how }] : [])]
  })
  const others = ways.flatMap(({ text, item })          => {
    if (item) return []
    const short = text
      .replace(/^at Lv (\d+),? ?/, 'level $1, ')
      .replace(/^with friendship,? ?/, 'friendship, ')
      .replace(/, $/, '')
    return [[{ text: short[0] .toUpperCase() + short.slice(1) }]]
  })
  return [...byItem, ...others].flatMap((way, i) => (i ? [{ text: 'or' }, ...way] : way))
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
          ways: waysOf(it),
        })),
      ),
    }))
  const its = all.filter(({ stages }) => stages.flat().some(it => it.number === page.number))
  const mine = its.filter(({ stages }) => stages.length > 1)
  return mine.map(({ form, stages }) => {
    // Obstagoon has one form, whatever its first stage was.
    const isPlain = form === 'regular' || its.length === 1
    // Of one not seen not even that is told.
    const which = page.state === 'unseen' ? 'another' : labelOf(form)
    return { title: isPlain ? 'Evolution' : `Evolution, ${which} form`, stages }
  })
}

// Into which, where it could become several by itself.
const evolves = (name        , { into, item }        , ways          ) =>
  `Evolve ${name}${!item && ways.filter(g => !g.item).length > 1 ? ` into ${intoName(into)}` : ''}`
const placeOf = (m     ) => `${m.place === 'party' ? 'Party' : 'Box'}, no. ${m.at + 1}`
// With its level, and with its place if that is the same as well.
function longName(mon     , desk      ) {
  const hasTwin = desk.party.some(m => m.id !== mon.id && m.name === mon.name && m.level === mon.level)
  return `${mon.name}, Lv ${mon.level}${hasTwin ? ` (${placeOf(mon)})` : ''}`
}
const nameOf = (mon     , desk      ) =>
  desk.party.some(m => m.id !== mon.id && m.name === mon.name) ? longName(mon, desk) : mon.name

// Those of yours that can evolve now by a press: ready, or by an item in the Bag. `short`: under its name.
function growthsOf(page         , desk      )                                                          {
  return page.yours
    .filter(m => m.place === 'party')
    .flatMap(mon => {
      const ways = (desk.detail(mon.id)?.growth ?? []).filter(g => !g.item || g.item.count > 0)
      const name = nameOf(mon, desk)
      return ways.map(way => {
        const { into, item, off } = way
        const label = item ? `Use ${item.name} on ${name}` : evolves(name, way, ways)
        const short = item ? `Use ${item.name}` : label === `Evolve ${name}` ? 'Evolve' : `Into ${intoName(into)}`
        const set = { ask: JSON.stringify([mon.id, into.number, into.form, item?.id]) }
        return { mon, short, choice: { label, ...(off ? { off } : {}), set } }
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
  return count && page.species ? [{ label: `See in PC Box (${count})`, go: { to: 'box', species: page.species } }] : []
}

// ── Drawing ──

                        

// Larger than any on a card, one size for all windows: each size is a file of its own.
const bigSize = (ui    ) => (ui.size.isSmall ? 154 : 244)

function pictureOf({ ui, picture }   , r        , size = ui.size.picture, form = 'regular')          {
  const isUnseen = r.state === 'unseen'
  return {
    path: picture(NAMES[r.number - 1] , { size, form, ...(isUnseen ? { ink: ui.p.silhouette } : {}) }),
    mark: isUnseen ? 'ask' : typeIcon(typesOf(NAMES[r.number - 1] , form)[0] ),
  }
}

const text = (ui    , words        ) => div().text_size(ui.size.text.body).line_height('20px').child(words)
const small = (ui    , words        ) => div().text_size(ui.size.text.label).text_color(ui.p.muted).child(words)
const bold = (words        ) => div().font_bold().child(words)

const dot = (ui    , desk      , region                    ) =>
  region === 'all' ? icon('region', 16, ui.p.ink) : regionDot(ui, regionIn(desk, region) .color)
const nameIn = (desk      , region                    ) =>
  region === 'all' ? 'All regions' : regionIn(desk, region) .name

// Opens the regions over the list, and shuts them.
function picker({ ui, s, desk, set }   )          {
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
      .px(11)
      .gap(7)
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
      .child(name)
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
      ? [null, 'You are here']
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
        .px(12)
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
            .child(div().text_size(size.text.label).child(words)),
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
  return v_flex()
    .id('regions')
    .role('group')
    .accessibility_label('Regions')
    .flex_1()
    .min_h(0)
    .overflow_y_scroll()
    .track_scroll(ui.menuScroll)
    .px(size.pad)
    .pt(6)
    .pb(8)
    .gap(5)
    .children(ids.map(one))
}

function progress(hands   )          {
  const { ui, s, desk } = hands
  const { p, size } = ui
  const { seen, caught, total, goal, done, link } = standingOf(s.region, desk)
  return v_flex()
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
    .child(
      h_flex()
        .flex_wrap()
        .items_center()
        .justify_between()
        .gap_x(10)
        .min_h(32)
        .text_size(size.text.label)
        .text_color(p.ink)
        .child(
          h_flex()
            .gap(4)
            .items_baseline()
            .children([bold(`${seen}`), `of ${total} seen,`, bold(`${caught}`), 'caught']),
        )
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
          text: `${m.name} is in your ${m.place === 'party' ? 'party' : 'PC Box'}`,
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
        .child(button(ui, { id: 'partner', kind: 'main', label: 'Choose your partner', onPress })),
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

function chain(hands   , page         , { title, stages }                                     )                    {
  const { ui, s, desk } = hands
  const isLong = stages.some(stage => stage.length > 2)
  const steps = stages.map((stage, depth) =>
    stage.map(it => ({
      id: it.id,
      name: it.row.state === 'unseen' && isLong ? `???, No. ${no(it.number)}` : it.name,
      picture: pictureOf(hands, it.row, ui.size.picture, it.form),
      isHere: it.isHere,
      // In a narrow row its number needs the room.
      ...(it.region && !(isLong && ui.size.isSmall) ? { region: it.region } : {}),
      ways:
        isLong && !depth
          ? [{ text: 'First' }]
          : it.ways.map(({ text, item }) =>
              item ? { text, onPress: () => hands.go({ to: 'mart', at: item }) } : { text },
            ),
      speech: it.row.state === 'unseen' ? `Not seen, number ${no(it.number)}` : it.name,
      onPress: () => {
        const to = formAt(it.number, it.form)
        if (it.isHere) return
        if (isListed({ ...s, ...to }, desk)) hands.set(to)
        else hands.go({ to: 'dex', ...to })
      },
    })),
  )
  // A part each, or the keys would pass over what a low window doesn't show of a long one.
  return [
    ...(title ? [() => section(ui, title, [])] : []),
    ...evolutionParts(ui, { paint: paintOf(page.types, ui.p.isDark), stages: steps }).map((part, i) =>
      // A row's ground is as dark as a silhouette: these get that of the cards in the list.
      isLong && stages.flat()[i] .row.state === 'unseen' ? () => part().bg(ui.p.off) : part,
    ),
  ]
}

// A press that evolves one of them, or what has to be done first.
function growths({ ui, desk, off, deal }   , page         )                    {
  const isTight = (label        ) => widthOf(label) * ui.size.text.body > ui.size.side - 90
  const all = growthsOf(page, desk)
  const whyOf = ({ choice }                      ) => choice.off ?? off ?? undefined
  const buttons = all.map((it, i) => () => {
    const { choice, mon, short } = it
    const why = whyOf(it)
    const next = all[i + 1]
    const { label, ...rest } = deal({ ...choice, ...(why ? { off: why } : {}) })
    // One in words and one short would look like two kinds.
    const isShort = all.some(g => g.mon === mon && isTight(g.choice.label))
    return (
      v_flex()
        .gap(4)
        .items_start()
        .when(isShort && all[i - 1]?.mon !== mon, el => el.child(note(ui, { text: longName(mon, desk) })))
        .child(
          button(ui, {
            id: `evolve-${i}`,
            label: isShort ? short : label,
            speech: label,
            isSmall: true,
            icon: label.startsWith('Use') ? 'gem' : 'up',
            ...rest,
          }),
        )
        // Of several off for the same reason, under the last.
        .when(why !== undefined && !(next && whyOf(next) === why), el => el.child(note(ui, { text: why  })))
    )
  })
  if (all.length || page.yours[0]?.place !== 'box') return buttons
  const uses = inBox(page).flatMap(mon =>
    (desk.detail(mon.id)?.growth ?? []).flatMap(({ item, into }) => (item?.count ? [{ mon, item, into }] : [])),
  )
  const use = uses.find(({ mon }) => mon.form === page.form) ?? uses[0]
  if (!use) return []
  const which = use.mon.form === page.form ? 'this one' : use.mon.kind
  const whom = use.into.only ? `${which} if it is ${use.into.only}` : which
  return [() => text(ui, `Your ${use.item.name} works on ${whom}. Put one in your party first.`)]
}

function yours({ ui, go }   , page         )                    {
  const all = [...page.yours].sort((a, b) => b.level - a.level)
  if (!all.length) return page.caught ? [() => section(ui, 'You have none now', [])] : []
  const rows = all.slice(0, MOST_YOURS).map(m => () => {
    const marks = [m.gender, m.isShiny && 'shiny', m.held && 'item'].filter(Boolean)              
    const place = placeOf(m)
    const about = [m.gender, m.isShiny && 'shiny', m.held && `holding ${m.held.name}`]
    return row(ui, {
      id: `mine-${m.id}`,
      title: m.name,
      cells: [`Lv ${m.level}`, ...marks.map(icon => ({ icon })), place],
      speech: [m.name, `level ${m.level}`, ...about, place].filter(Boolean).join(', '),
      onPress: () => go({ to: 'box', at: m.id }),
    })
  })
  return [
    () => section(ui, `You have ${all.length}`, []),
    ...rows,
    ...(all.length > MOST_YOURS ? [() => small(ui, `and ${all.length - MOST_YOURS} more`)] : []),
    ...(all.length > page.caught ? [() => small(ui, 'Some joined you without being caught.')] : []),
  ]
}

function where(hands   , page         )                {
  const { ui, desk } = hands
  const { text: words, now, link } = whereOf(page, desk)
  return () =>
    section(ui, 'Where to look', [
      text(ui, words),
      ...(now ? [small(ui, now)] : []),
      ...(link ? [button(ui, { id: 'where', kind: 'link', isSmall: true, ...hands.deal(link) })] : []),
    ])
}

function facts(ui    , desk      , page         )          {
  const pairs = [
    ['Rarity', titleCase(page.tier )],
    ['Region', nameIn(desk, page.region)],
    ...(page.shiny ? [['Shiny seen', `${page.shiny}`]] : []),
  ]
  return h_flex()
    .flex_wrap()
    .gap_x(16)
    .gap_y(4)
    .text_color(ui.p.ink)
    .text_size(ui.size.text.body)
    .children(
      pairs.map(([what, is]) => h_flex().gap(6).child(div().text_color(ui.p.muted).child(what )).child(bold(is ))),
    )
}

// Only those there is a picture of, and one look once: the sprite list has some under two names.
function forms({ ui, set }   , page         )                    {
  const pictures = PICTURED[page.species ] ?? {}
  const lookOf = (form        ) => pictures[form] ?? form
  const all = page.forms.filter(form => pictures[form] && page.forms.find(f => lookOf(f) === lookOf(form)) === form)
  const one = (form        ) => ({
    id: form,
    label: labelOf(form),
    isOn: lookOf(form) === lookOf(page.form),
    onPress: () => set(formAt(page.number, form)),
  })
  const row = () => chips(ui, { id: 'form', label: 'Forms', chips: ['regular', ...all].map(one) })
  return all.length ? [() => section(ui, 'Forms', [row()])] : []
}

function right(hands   )          {
  const { ui, s, desk } = hands
  const { isDark } = ui.p
  const page = pageOf(s, desk)
  if (!page) {
    const paint = paintOf([], isDark)
    return side(ui, {
      paint,
      art: artwork(ui, { paint, picture: { path: null, mark: 'dex' }, name: 'Nobody chosen' }),
      parts: [() => text(ui, 'Choose a species to see it here.').text_color(ui.p.ink)],
    })
  }
  const isSeen = page.state !== 'unseen'
  if (isSeen) looked.add(page.number)
  const paint = paintOf(page.types, isDark)
  const art = artwork(ui, {
    paint,
    picture: pictureOf(hands, page, bigSize(ui), page.form),
    over: `No. ${no(page.number)}`,
    name: page.name ?? '???',
    ...(isSeen
      ? {
          types: page.types,
          ...(page.isRare ? { tags: [{ label: titleCase(page.tier ), icon: 'crown'          }] } : {}),
          facts: [
            { value: `${page.seen}`, label: 'Seen' },
            { value: `${page.caught}`, label: 'Times caught' },
          ],
        }
      : { line: 'Not seen yet' }),
  })
  const chains = chainsOf(page, hands.family(page.number), desk).map((it, i, all) =>
    // Two lines of one name are under one heading.
    chain(hands, page, { ...it, title: it.title === all[i - 1]?.title ? '' : it.title }),
  )
  const look = where(hands, page)
  const parts = isSeen
    ? [
        ...(chains.length ? chains : [() => section(ui, 'Evolution', [small(ui, "This one doesn't evolve.")])]),
        growths(hands, page),
        yours(hands, page),
        look,
        forms(hands, page),
        () => facts(ui, desk, page),
      ]
    : [look, ...chains]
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
      title: `${evolves(nameOf(mon, desk), growth, mon.growth ?? [])}?`,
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
  cell(key, hands, look) {
    const { desk, ui } = hands
    const it = rowOf(key, desk)
    if (!it) return div()
    const { state, number } = it
    const isFresh = isNew(it)
    const how = { unseen: 'not seen yet', seen: 'seen, not caught', caught: 'caught' }[state]
    const marks             = state === 'unseen' ? [] : [state === 'caught' ? 'ball' : 'eye']
    return cardFace(
      ui,
      {
        corner: no(number),
        marks,
        picture: pictureOf(hands, it),
        name: it.name ?? '???',
        state,
        paint: paintOf(it.types, ui.p.isDark),
        isNew: isFresh,
        speech: `${no(number)} ${it.name ? `${it.name}, ` : ''}${how}${isFresh ? ', new' : ''}`,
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
