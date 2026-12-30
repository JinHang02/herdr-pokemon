// What a window (Party, Pokédex, PC Box, Mart, Region) is made of, and all that the five share but for the drawing: where the
// person is and was, what is on its way, undo, and what changed by itself. Nothing here needs Herdr.
                                      
                                       

                                                                                 
import { no, regionIn } from './game/desk-read.js'
import { stagesOf } from './game/evolutions.js'
import { newId, TOO_NEW } from './game/save.js'
                                                      
                                     
import { messageOf } from './host.js'
import { Away } from './shared.js'
                                     
                                            
                                                             

                    

// ── What a view is ──

// Where a link leads. `at`: what is chosen there.
                  
                                
                                                                   
                                                                                 
                                                                                                       
                                                              
                                  
                               
                                   

// Every view's state has these; plain data, as going back copies it. `at`: the key of what is chosen, '' for nobody.
// `q`: what is searched for. `ask`: which question is open. `form`: which one of it the Pokédex shows, as `formAt` puts it.
                                                                                                     
// What the list shows. A key is a Pokémon's id, a national number, an item's id or a region's. No count in a title: by it
// a group is known again.
                                                      
/** Where the Pokédex shows that form. With its number, so that another species chosen since is shown as the plain one. */
export const formAt = (number               , form        ) => ({ at: `${number}`, form: `${number}-${form}` })
                                                                                                         
/** What one becomes: by its number while not seen, and two forms can have the same. */
export const intoName = ({ number, form, name }      ) =>
  name ?? `No. ${no(number)}${form === 'regular' ? '' : ', other form'}`
/** A shiny one by that first of all: it is what nobody wants to give the wrong stone, or to let go. */
export const named = (m                               ) => (m.isShiny ? `Shiny ${m.name}` : m.name)
/** What is told of an item but that it is to be held, where that is seen already, or isn't so here. */
export const withoutHeld = (text        ) => text.replace(/^An item to be held by [^.]*\. /, '')
// With spaces no line ends in: a question broke between "no." and its number.
export const placeOf = (m     ) => `${m.place === 'party' ? 'Party' : 'Box'}, no.\u00a0${m.at + 1}`
/** With its level, and with its place if another in the party, or `among` others, has the same. */
export function longName(mon     , desk      , among                 = desk.party) {
  const hasTwin = among.some(m => m.id !== mon.id && named(m) === named(mon) && m.level === mon.level)
  return `${named(mon)}, Lv\u00a0${mon.level}${hasTwin ? ` (${placeOf(mon)})` : ''}`
}
/** Its name alone, if no other in the party goes by it. */
export const nameAmong = (mon     , desk      ) =>
  desk.party.some(m => m.id !== mon.id && named(m) === named(mon)) ? longName(mon, desk) : named(mon)

/** Asked before the first partner is chosen, wherever that is. */
export function partnerQuestion({ partner }      , species                    )                  {
  const one = partner?.choices.find(c => c.species === species)
  if (!one) return null
  return {
    title: `Choose ${one.name}?`,
    text: 'You choose once. The other two can still turn up in the wild.',
    keep: 'Not yet',
    yes: `Choose ${one.name}`,
    act: { do: 'partner', region: partner .region, species: one.species },
  }
}
/** Asked before one evolves. `becomes`: into what, in a sentence. */
export const evolveQuestion = (
  { id, name, isShiny, species, form, held }     ,
  { into, item }        ,
  {
    title = `Evolve ${named({ name, isShiny })}?`,
    becomes = into.name ? `It becomes ${into.name}.` : "You haven't seen what it becomes yet.",
  } = {},
)           => {
  const isByHeld = stagesOf(species, form).some(({ way }) => way.kind === 'hold' && way.item === held?.id)
  const used = item ? `one ${item.name}` : isByHeld && `its ${held .name}`
  return {
    title,
    text: `${becomes} It can't change back.${used ? ` This uses ${used}.` : ''}`,
    keep: 'Not now',
    yes: `Evolve ${name}`,
    act: {
      do: 'evolve',
      id,
      into: { number: into.number, form: into.form },
      ...(item ? { item: item.id } : {}),
      as: `${species}|${form}`,
    },
  }
}
// Something to press, the same on a button and in the menu of a right click. `off`: why it can't be pressed.
                                                                         
                                                   
 

/**
 * One of the five windows. All but `cell` and `draw` are plain functions of the state and the desk, to be tested without
 * Herdr; none of them changes what it is given.
 */
                                                            
                                  
                      
                                                                                                      
                                                             
                                                            
                                 
                                                                                             
                                                
                                                             
                               
                                                                            
                                              
                                                                                                                    
                         
                                                                                       
                 
                                                                                             
                                                         
                                                                             
                                      
                                                                                                       
                                        
                                                   
                               
                                   
                                  
                                                                  
                                          
                                                                                         
                                                              
                                                                 
                                                               
 

/**
 * A choice as `button` and a menu take it. While a change is on its way nothing else can be asked; the buttons say so,
 * and the one pressed that it waits, once that takes long enough to be seen.
 */
                                                                                                     
/** What a view gets to draw with and to act by. */
                                      
            
      
                                                       
        
                                                                    
                    
                           
                             
                                                                            
                        
                                 
                      
                               
                                                                                   
                   
                
                                                                           
                                   
                                                                       
                                                     
     
                                                                                                  
                                                                                                 
     
                                                                                            
     
                                                                                
                                                                                                  
                                                                   
                                                                             
     
                                                                 
                                                                                                                              
                    
                                                                                                      
                                     
 

                                                                                                                   

// ── The list ──

const keysOf = (groups         ) => groups.flatMap(g => g.keys)

/**
 * The list after something changed by itself, with nobody moved: one that went leaves its place empty (''), a new one
 * takes such a place, or the end.
 */
export function steady(was         , now         )          {
  return now.map((group, i) => {
    const shown = was.length === now.length ? was[i] : was.find(g => g.title === group.title)
    if (!shown) return group
    const left = new Set(group.keys)
    const keys = shown.keys.map(key => (left.delete(key) ? key : ''))
    for (const key of left) {
      const hole = keys.indexOf('')
      if (hole < 0) keys.push(key)
      else keys[hole] = key
    }
    while (keys.at(-1) === '') keys.pop()
    return { ...group, keys }
  })
}

/**
 * Which row to bring into sight, by the least scrolling, for a list to stand at `top` again; null when it does.
 * @param now where it stands, in points.
 */
export function rowTo(heights          , { offset, height }     , now        )                {
  if (Math.abs(now - offset) < 1) return null
  const isUp = now > offset
  const goal = isUp ? offset : offset + height
  const edges = heights.map((_, i) => heights.slice(0, i + (isUp ? 0 : 1)).reduce((sum, h) => sum + h, 0))
  return edges.reduce((best, edge, i) => (Math.abs(edge - goal) < Math.abs(edges[best]  - goal) ? i : best), 0)
}

// ── What changed by itself ──

// `of`: whom it tells of. `isOwn`: of what the person just did, and it says more than the answer. `tab`: of what that
// window alone hides.
                                                                                                       
/** @param mine whose change the person asked for: that is told where it was asked. */
export function newsOf(was      , now      , mine                         )              {
  const before = new Map([...was.party, ...was.box].map(m => [m.id, m]))
  const evolved         = []
  const came         = []
  const moved         = []
  const grown         = []
  for (const m of [...now.party, ...now.box]) {
    const old = before.get(m.id)
    before.delete(m.id)
    if (mine(m.id) || old === m) continue
    // A page is dear, and a change can make every Pokémon anew.
    const isNew = old?.kind !== m.kind && m.number !== null && was.page(m.number)?.state === 'unseen'
    const more                = isNew
      ? { joy: 'New in your Pokédex!', goal: { to: 'dex', ...formAt(m.number, m.form) } }
      : {}
    if (!old)
      came.push({
        text: `${named(m)} is in your ${m.place} now.`,
        of: [m.id],
        goal: { to: m.place, at: m.id },
        ...more,
      })
    else if (old.kind !== m.kind) evolved.push({ text: `${named(old)} evolved into ${m.kind}.`, of: [m.id], ...more })
    else if (old.place !== m.place) moved.push({ text: `${named(m)} is in your ${m.place} now.`, of: [m.id] })
    else if (m.place === 'party' && m.level > old.level)
      grown.push({ text: `${named(m)} grew to Lv ${m.level}.`, of: [m.id] })
  }
  const gone = [...before.values()]
    .filter(m => !mine(m.id))
    .map((m)       => ({ text: `${named(m)} is no longer here.` }))
  const full = now.regions
    .filter((r, i) => r.caught === r.total && was.regions[i] && was.regions[i].caught < r.total)
    .map((r)       => ({ joy: `${r.name} is complete!`, text: `All ${r.total} caught.` }))
  const most = [full, evolved, came, moved, gone, grown].find(list => list.length)
  if (!most) return null
  const more = most.length - 2
  const text = most.slice(0, 2).map(n => n.text)
  return {
    ...(most.find(n => n.joy) ?? most[0] ),
    text: text.join(' ') + (more > 0 ? ` And ${more} more.` : ''),
    of: most.flatMap(n => n.of ?? []),
  }
}

/** Why an undo no longer fits what is there; null when it does. */
export function undoOff(undo     , desk      )                {
  const find = (id        )                  => [...desk.party, ...desk.box].find(m => m.id === id)
  const isAt = (id        , place         ) => {
    const m = find(id)
    if (!m) return "Can't undo: that Pokémon is no longer here."
    return place && m.place !== place ? `Can't undo: ${named(m)} has moved since.` : null
  }
  // Whose place in the party is no longer the one it was given.
  const isAhead = (id        , of = 0) =>
    find(id) .at <= of ? null : `Can't undo: ${named(find(id) )} has moved since.`
  if (undo.do === 'swap') return isAt(undo.out, 'party') ?? isAt(undo.in, 'box')
  if (undo.do === 'switch')
    return isAt(undo.up, 'party') ?? isAt(undo.down, 'party') ?? isAhead(undo.down, find(undo.up) .at)
  if (undo.do !== 'move') return 'id' in undo && undo.do !== 'buy' ? isAt(undo.id) : null
  // Moved within the party it was made the lead.
  return isAt(undo.id, undo.was) ?? (undo.to === 'party' && undo.was === 'party' ? isAhead(undo.id) : null)
}

// ── The five together ──

/** Where a list stands, in points: how far down, and how much is in sight. */
                                                    
                                                 
                                     
// `at`: when it was last looked for. `why`: that it can't be, in words; '' for once. `lost`: what waited for it.
                                                                     
                                                        
                                                                               
/** What the windows need of the game and of what draws them. */
                      
                     
                           
                                                                          
                                                   
     
                                                                                                                        
              
     
                                             
                                                                                                                           
                               
                        
                                               
                           
                                          
            
                 
                                                     
                 
                                                                                                               
                   
 

// Under this nobody needs to be told that something is waited for.
const SAVING_MS = 300
const LONG_MS = 5000
// An evolution's screen takes some 10 s, and its picture comes first.
const PLAYED_MS = 20_000
// The game answers after 40 s, whatever has happened, unless Herdr has cut that off.
const CUT_MS = 45_000
// The save keeps the ids of the last changes: by then others may have pushed one out.
const OLD_MS = 10 * 60_000
const NEWS_MS = 10_000
// How an answer starts when the game had nothing against the change.
const UNWRITTEN = /^(Nothing was changed|Couldn't do that|One moment)/
// How often a save that can't be read, or doesn't answer, is asked for again.
const CHECK_MS = 5000
// The desk can show a change a moment after its answer.
const MINE_MS = 1000
const BUSY = 'Another change is still being saved. Try again.'
const STARTING = 'The game is starting. Changes come back in a moment.'
const since = (at        ) => Math.abs(Date.now() - at)
const same = (a         , b         ) => JSON.stringify(a) === JSON.stringify(b)
const NOUNS                                   = {
  swap: 'swap',
  move: 'move',
  evolve: 'evolution',
  release: 'release',
  buy: 'purchase',
}
const notMade = (act     ) =>
  act.do === 'name' && act.name
    ? `The nickname ${act.name} was not saved.`
    : `The next ${NOUNS[act.do] ?? 'change'} was not made.`
const idsOf = (act     ) =>
  act.do === 'swap' ? [act.out, act.in] : act.do === 'switch' ? [act.up, act.down] : 'id' in act ? [act.id] : []

/** Outlives the window: closed and opened again, everyone is where they were. */
export class Windows {
  views       
  around        
  tab       = 'party'
  isOpen = false
  /** Counts what a drawing would show anew. */
  changes = 0
  desk              = null
  trouble                 = null
  states         = {}
  // The person's own, where a link has put a filter of its own over it.
  own         = {}
  steps         = []
  goal              = null
  tops                        = {}
  // The list as it is shown, and as the view last had it.
  groups          = []
  listed          = []
  /** Where the list is to go next: back to where it stood, or to the chosen one when that isn't in sight there. */
  wants                                        = null
  /** Which part gets the keyboard next, '' for the list. */
  focus                = null
  said              = null
  /** Whether that was said a moment ago: where a view has no fixed line it is told that long, over the list. */
  isFresh = false
          resumes                          = null
  // With the words its button stands beside, and no others.
  undo                                  = null
  news                                 = null
  // Told after news of joy.
  next              = null
  // `todo`: what was asked for meanwhile.
  doing                                                                         = null
  mine                                  = null
  // Who was asked to evolve, until it has or it is known that it won't.
  evolving                = null
  // The last change may or may not have been made.
  unsure                = null
  // A change being taken in, and what is still to be worked out for it.
  coming                                                           = null
  posed                                            = null
  families = new Map                   ()

  constructor(views       , around        ) {
    this.views = views
    this.around = around
  }

          bump() {
    this.changes++
    this.around.changed()
  }
  get view()            {
    return this.views[this.tab]             
  }
  /** Of the window shown. Only with a desk. */
  get s()        {
    return (this.states[this.tab] ??= this.view.start(this.desk ))
  }
  get off()                {
    if (this.trouble) return this.trouble.text
    if (!this.around.desk()) return STARTING
    return this.unsure && (this.unsure.why || 'Checking your save…')
  }

  /** `off` as every button tells it: the notice has the whole of it. */
  get offShort() {
    return this.trouble ? 'Changes are off for now.' : this.off
  }

  // ── Opening, links and back ──

  /** The window at `goal`, from outside. */
  open(goal      ) {
    if (this.isOpen) {
      if (this.desk) this.leave()
      this.home()
    }
    // What happened while it was closed is no news.
    else {
      this.families.clear()
      Object.assign(this, { isOpen: true, desk: this.around.desk() ?? this.desk, trouble: this.around.trouble() })
      // The mod was loaded again in the middle of it.
      const id = this.doing ? null : this.around.noted()
      if (id) this.unsure ??= { id, at: 0 }
    }
    // Without a save yet, it goes there once there is one.
    this.goal = this.desk ? null : goal
    if (Object.keys(goal).length > 1 && this.desk) this.arrive(goal)
    else this.enter(goal.to, this.left(goal.to))
    if (!this.desk || !this.resumes) return
    const { at, typed, focus } = this.resumes
    const isThere = this.s.at === at
    this.resumes = null
    // Not by a link: there is nothing to go back to.
    this.own = {}
    this.set(typed)
    if (!isThere) this.states[this.tab] = this.with(this.s, this.s.at)
    this.focus = focus
  }

  /** For when the mod is loaded again under the window: where it is, and what is typed. */
  rest()              {
    if (!this.desk) return null
    const typed = Object.keys(this.view.fields ?? {}).map(key => [key, (this.s                           )[key]])
    return {
      to: this.tab,
      at: this.s.at,
      form: this.s.form,
      typed: Object.fromEntries(typed),
      focus: this.around.focus(),
    }
  }

  resume({ to, ...rest }      ) {
    this.resumes = rest
    this.open({ to, at: rest.at, form: rest.form }        )
  }

  /** What is on its way goes on; its answer is told in a toast. */
  close() {
    if (!this.isOpen) return
    if (this.desk) this.leave(text => this.around.toast(text))
    this.home()
    Object.assign(this, { isOpen: false, said: null, undo: null, news: null, next: null, coming: null })
  }

  /** A click on the rail: where the person left it, with their own filters. */
  show(tab      ) {
    if (this.desk) this.leave()
    this.home()
    // Without a save yet, it goes there once there is one.
    if (!this.desk) this.goal = { to: tab }
    this.enter(tab, this.left(tab))
  }

  go(goal      ) {
    if (!this.desk) return
    const [top, focus, { name }] = [this.around.top(), this.around.focus(), this.s]
    const isKept = this.leave()
    const states = { ...this.states }
    if (isKept) states[this.tab] = { ...states[this.tab] , name }
    this.steps.push({ tab: this.tab, states, own: { ...this.own }, top, focus })
    this.arrive(goal)
  }

  back()          {
    const step = this.steps.pop()
    if (!step) return false
    this.finish()
    this.states = step.states
    this.own = step.own
    this.enter(step.tab, { top: step.top, isAsLeft: true }, step.focus)
    return true
  }

  /** The filter a link brought goes, and the person's own is back. */
  unlink() {
    const own = this.own[this.tab]
    if (!own) return
    this.finish()
    delete this.own[this.tab]
    this.states[this.tab] = this.mixed(own, this.s)
    this.enter(this.tab)
  }

          arrive(goal      ) {
    if (!this.desk) return
    const view = this.views[goal.to]             
    const s = (this.states[goal.to] ??= view.start(this.desk))
    this.own[goal.to] ??= s
    this.states[goal.to] = view.arrive(s, goal, this.desk)
    this.enter(goal.to)
  }

          left(tab      ) {
    const top = this.tops[tab]
    return top ? { top } : {}
  }

          enter(tab      , wants                                = {}, focus = '') {
    // What was said of another page would stand beside this one's buttons. What went wrong is told wherever one is.
    if (tab !== this.tab && !this.said?.isBad) this.isFresh = false
    Object.assign(this, { tab, wants, focus })
    const isElsewhere = (news             ) => news?.tab !== undefined && news.tab !== tab
    if (isElsewhere(this.next)) this.next = null
    if (isElsewhere(this.news)) this.closeNews()
    this.bump()
    if (!this.desk) return
    this.check()
    this.groups = this.listed = this.view.list(this.s, this.desk)
    if (!this.s.at) this.choose(keysOf(this.listed)[0] ?? '')
  }

  /** Whatever leads away from a nickname that is typed, but Escape, saves it for the one it is of, or says why not. */
          finish(tell                         = text => this.tell(text, true))          {
    const { act, off } = this.view.unsaved?.(this.s, this.desk ) ?? {}
    const why = off ?? (act && this.off)
    if (why) tell(`The nickname wasn't saved. ${why}`)
    else if (act) this.act(act)
    return Boolean(why)
  }

  /** Answers whether a nickname that was typed couldn't be saved. */
          leave(tell                         )          {
    const isRefused = this.finish(tell)
    const { ask: _, ...s } = this.s
    this.states[this.tab] = this.view.leave?.(s) ?? s
    this.tops[this.tab] = this.around.top()
    return isRefused
  }

  // No way back any more: every window shows the person's own again.
          home() {
    this.steps = []
    for (const [name, own] of Object.entries(this.own)                   ) {
      this.states[name] = this.mixed(own, this.states[name] , name)
      delete this.own[name]
    }
  }

  // The person's own place, with the one chosen since if it can be seen there.
          mixed(own       , s       , name = this.tab)        {
    const view = this.views[name]             
    const isThere = this.desk && keysOf(view.list(own, this.desk)).includes(s.at)
    return isThere ? { ...own, at: s.at, form: s.form } : own
  }

  // ── The place ──

  /** The list goes to one chosen this way, if that is out of sight. */
  set(next                ) {
    if (!this.desk) return
    const { at } = this.s
    this.change(next)
    // Asked from a menu that was open while another computer changed what it is about.
    if (next.ask) this.check()
    if (this.s.at !== at) this.wants ??= { top: this.around.top() }
  }

  /** In the list itself: under the pointer nothing moves. */
  choose(key        ) {
    const { at, form } = this.s
    // Its card is the plain one's, whichever form its page shows.
    if (this.desk && (key !== at || form)) this.change({ at: key, ...(form ? { form: '' } : {}) })
  }

          change(next                ) {
    if (!this.desk) return
    const s = { ...this.s, ...next }
    if (s.at !== this.s.at) this.finish()
    this.states[this.tab] = s.at === this.s.at ? s : this.with(s, s.at)
    this.bump()
    const list = this.view.list(this.s, this.desk)
    if (same(list, this.listed)) return
    // Nothing can be done with one that is hidden now, nor with nobody.
    const { at } = this.s
    const isHidden = (!at || keysOf(this.listed).includes(at)) && !keysOf(list).includes(at)
    this.groups = this.listed = list
    if (this.news?.tab) this.closeNews()
    this.wants = {}
    if (isHidden) this.choose(keysOf(list)[0] ?? '')
  }

  /** `s` with that one chosen: nothing begun with another, such as a nickname half typed, goes over to it. */
          with(s       , at        )        {
    return this.view.choose?.(s, at) ?? { ...s, at }
  }

  /**
   * Escape, once nothing that the kit has laid over the window is open: what the view has open goes, then what is searched
   * for, then the way back is taken. False: nothing is left, and the window closes.
   */
  escape()          {
    const s = this.desk && (this.view.escape?.(this.s) ?? (this.s.q ? { q: '' } : null))
    if (!s) return this.back()
    this.set(s)
    return true
  }

  choices = ()                => (this.desk && this.view.menu?.(this.s, this.desk)) || []

  /** As it was first shown, whatever changes elsewhere meanwhile: the yes is to that, and the game refuses it if need be. */
  question()                  {
    const now = this.desk && this.s.ask ? this.view.question?.(this.s, this.desk) : null
    if (!now) return (this.posed = null)
    const of = JSON.stringify([this.tab, this.s])
    if (this.posed?.of !== of) this.posed = { of, question: now }
    return this.posed.question
  }

  /** The yes to what is asked. */
  yes() {
    const question = this.question()
    if (!question) return
    const why = this.off ?? (this.doing && BUSY)
    if (why) this.tell(why, true)
    else if (this.act(question.act) && question.act.do === 'evolve') this.evolving = question.act.id
    this.set({ ask: undefined })
  }

  /** Before the window opens anew at another size: it goes on as it is, at the chosen one, as its rows hold others there. */
  keep() {
    // Where the keys are about to go counts: it may have just come from before the mod was loaded again.
    Object.assign(this, { wants: {}, focus: this.focus ?? this.around.focus() })
  }

  /** On the fixed line. */
  say(text        , isBad = false) {
    this.tell(text, isBad)
    this.bump()
  }

          tell(text        , isBad = false)       {
    this.isFresh = true
    return (this.said = { text, isBad, at: Date.now() })
  }

  // ── Acts ──

  /** Answers whether the game is asked, now or after the change that is being saved. */
  act(act     , isUndo = false)          {
    if (this.off) return false
    if (this.doing) {
      const { todo } = this.doing
      const isNew = !same(act, todo.at(-1) ?? this.doing.act)
      if (isNew) todo.push(act)
      return isNew
    }
    // With the time it was made at in front.
    const id = `${Date.now().toString(36)}-${newId()}`
    const doing                                = (this.doing = { act, id, at: Date.now(), told: '', todo: [] })
    this.around.note(id)
    // Told of the change before, such as whom a filter hides now; or no longer so: put in the party, one is not in the box.
    if (this.news?.tab || idsOf(act).some(who => this.news?.of?.includes(who))) this.closeNews()
    this.bump()
    this.around
      .act(act, id)
      .catch((err)         => ({ text: err instanceof Error ? err.message : String(err), isDone: false }))
      .then(answer => {
        if (this.doing !== doing) return
        this.doing = null
        if (!answer?.isUnsure) this.around.note(null)
        if (act.do === 'evolve' && !answer?.isDone && !answer?.isUnsure) this.evolving = null
        this.mine = { act, at: Date.now() }
        this.bump()
        if (!answer) return void this.tell(BUSY, true)
        const { isDone, isUnsure, undo } = answer
        if (isUnsure) this.readAgain((this.unsure = { id, at: 0 }))
        if (act.do === 'sail' && isDone && this.isOpen && this.around.sailed()) return
        const text = isUndo && isDone ? `Undone. ${answer.text}` : answer.text
        if (!this.isOpen) return this.around.toast(text)
        const said = this.tell(text, !isDone)
        // What was refused changed nothing: the one before can still be undone. An Undo refused can't, unless it only
        // couldn't be written.
        if (isDone || isUnsure) this.undo = !isUndo && undo ? { act: undo, said } : null
        else if (isUndo && this.undo)
          this.undo = UNWRITTEN.test(text) || this.around.trouble() ? { act: this.undo.act, said } : null
      })
      .then(() => this.goOn(doing.todo))
    return true
  }

  // The first of those that waited is asked now, and the others wait for it in turn. None waits for longer than one
  // change: it would be made when nobody thinks of it any more.
          goOn(todo       ) {
    if (!todo.length) return
    // Closed, the window doesn't look by itself.
    this.trouble = this.around.trouble()
    const lost = todo
      .splice(0)
      .filter(act => !this.act(act))
      .map(notMade)
      .join(' ')
    if (!lost) return
    if (this.unsure) this.unsure.lost = lost
    const said = this.said?.text.replace(/[^.!?]$/, '$&.')
    if (this.isOpen) this.tell([said, lost].join(' ').trim(), true)
    else this.around.toast(lost)
    this.bump()
  }

  // No press may make a second time what was made already: nothing goes on before it is known, and said.
          readAgain(unsure        ) {
    unsure.at = Date.now()
    this.around.settle(unsure.id).then(
      isMade => {
        if (this.unsure !== unsure) return
        this.unsure = null
        this.around.note(null)
        if (!isMade) this.evolving = null
        const text = isMade
          ? 'Your last change was saved.'
          : isMade === false && since(parseInt(unsure.id, 36)) < OLD_MS
            ? 'Your last change was not saved: nothing was changed.'
            : 'Nobody can tell any more whether your last change was saved. Look before you do it again.'
        const says = [text, unsure.lost].join(' ').trim()
        if (this.isOpen) this.say(says, !isMade || Boolean(unsure.lost))
        else this.around.toast(says)
      },
      err => {
        // The party is away, or nobody can tell: no fault of the save's.
        if (this.around.trouble() || err instanceof Away || ['Conflict', 'Unsure'].includes(err?.name)) return
        const text = messageOf(err)
        const why =
          text === TOO_NEW
            ? text
            : `Your save can't be written now: ${text.replace(/\.$/, '')}. Make room on the disk if it is full: then this goes on by itself.`
        // One that fails once may be over by the next time.
        const says = unsure.why === undefined ? '' : why
        if (this.unsure !== unsure || says === unsure.why) return
        unsure.why = says
        this.bump()
      },
    )
  }

  takeBack() {
    if (!this.undo || !this.desk || this.doing || this.off) return
    // Right after an answer the window may not have taken the change in yet.
    const text = undoOff(this.undo.act, this.around.desk() ?? this.desk)
    // It stays typed, unsaved, and the keyboard with it.
    if (this.s.name !== undefined) this.focus = 'name'
    if (!text) return void this.act(this.undo.act, true)
    this.undo = null
    this.tell(text, true)
    this.bump()
  }

  /** What the fixed line has to say; null for nothing of its own. */
  line(isPlan = false)                                                            {
    // While nothing can be changed, only why something couldn't be: the last change and its Undo are there again after it.
    const isOff = this.off !== null
    // Beside a plan it would take back the change before.
    const own = isOff || (isPlan && !this.isFresh) ? null : this.undo?.said
    const said = this.isFresh && (!isOff || this.said?.isBad) ? this.said : own
    const told = this.doing?.told
    return {
      text: told || (said?.text ?? null),
      isBad: !told && Boolean(said?.isBad),
      canUndo: !told && Boolean(own) && said === own,
    }
  }

  deal(choice             )       {
    const { tab } = this
    // Also what only leads to the question.
    const isAct = 'act' in choice || ('set' in choice && Boolean(choice.set.ask))
    const isWaiting = 'act' in choice && Boolean(this.doing?.told) && same(this.doing .act, choice.act)
    const off = choice.off ?? (isAct ? (this.offShort ?? (this.doing?.told ? 'One moment' : undefined)) : undefined)
    return {
      label: isWaiting ? 'Saving…' : choice.label,
      ...(off ? { off } : {}),
      ...(isWaiting ? { isWaiting } : {}),
      ...(choice.isBad ? { isBad: true } : {}),
      onPress: () => {
        if (choice.off) return
        if ('act' in choice) this.act(choice.act)
        else if ('go' in choice) this.go(choice.go)
        // One page's place means nothing on another, opened since this was drawn.
        else if (this.tab === tab && (!isAct || !this.off)) this.set(choice.set)
      },
    }
  }

  family(number        )            {
    const known = this.families.get(number) ?? this.around.family(this.desk , number)
    this.families.set(number, known)
    return known
  }

  // ── Time ──

  closeNews() {
    this.news = this.next && { ...this.next, at: Date.now() }
    this.next = null
    this.bump()
  }

  get isTakingIn() {
    return this.coming !== null
  }

  /**
   * Looks what is new. Does next to nothing when nothing is.
   * @param isUnder an evolution plays over the window: what is told meanwhile stays until it was in sight.
   */
  tick(isUnder = false) {
    if (!this.isOpen) return
    if (isUnder) for (const told of [this.said, this.news]) if (told) told.at = Date.now()
    const [desk, trouble] = [this.around.desk(), this.around.trouble()]
    if (trouble !== this.trouble) {
      this.trouble = trouble
      // Looked for at once, as soon as it is back.
      if (this.unsure) this.unsure = { ...this.unsure, at: 0, why: undefined }
      this.bump()
    }
    // While the game starts again, what was known stays in sight.
    if (desk && !this.desk) this.settle(desk)
    // Worked out piece by piece, each kept by the desk: in one go it holds the strip up when the box is full.
    else if (this.coming || (desk && desk !== this.desk)) {
      const { desk: next, todo } = (this.coming ??= {
        desk: desk ,
        todo: [d => d.box, d => d.regions, d => this.view.list(this.s, d)],
      })
      const work = todo.shift()
      if (work) work(next)
      else {
        this.coming = null
        this.settle(next)
      }
    }
    if (this.doing) {
      const ms = since(this.doing.at)
      const [does, long] = this.doing.act.do === 'evolve' ? ['Evolving…', PLAYED_MS] : ['Saving…', LONG_MS]
      const told = ms < SAVING_MS ? '' : ms < long ? does : 'Still waiting for an answer…'
      if (told !== this.doing.told) {
        this.doing.told = told
        this.bump()
      }
      if (ms >= CUT_MS) {
        const { id, todo } = this.doing
        this.unsure = { id, at: 0 }
        this.doing = this.undo = null
        this.tell('It may have been saved, but no answer came.', true)
        this.goOn(todo)
        this.bump()
      }
    }
    if (this.unsure && desk && since(this.unsure.at) >= CHECK_MS) this.readAgain(this.unsure)
    if (this.news && since(this.news.at) >= NEWS_MS) this.closeNews()
    if (this.isFresh && since(this.said?.at ?? 0) >= NEWS_MS) {
      this.isFresh = false
      this.bump()
    }
  }

          settle(desk      ) {
    const was = this.desk
    this.desk = desk
    this.families.clear()
    this.bump()
    if (!was) return this.open(this.goal ?? { to: this.tab })
    // Another computer has changed what the line tells of: the news says so.
    if (this.undo && !undoOff(this.undo.act, was) && undoOff(this.undo.act, desk)) {
      if (this.said === this.undo.said) this.isFresh = false
      this.undo = null
    }
    const { at } = this.s
    const [keys, isEmpty] = [keysOf(this.groups), !keysOf(this.listed).length]
    const lost = this.check(was)
    this.listed = this.view.list(this.s, desk)
    this.groups = steady(this.groups, this.listed)
    // Whom the person sent to the box, out of sight there by a filter or the search.
    const isHidden = ({ id }     ) => desk.box.some(m => m.id === id) && !keysOf(this.listed).includes(id)
    const hidden = this.tab === 'box' && was.party.find(m => this.isMine(m.id) && isHidden(m))
    // Of the chosen one the fixed line has told that it is gone.
    const news              = hidden
      ? {
          text: `${named(hidden)} is in the box, hidden by your filter.`,
          goal: { to: 'box', at: hidden.id },
          tab: 'box',
        }
      : (lost ?? this.evolved(was, desk) ?? newsOf(was, desk, id => this.isMine(id) || (id === at && !this.s.at)))
    if (news && this.news?.joy && !news.joy) this.next = news
    else if (news) this.news = { ...news, at: Date.now() }
    // One taken away elsewhere leaves nobody chosen: the next press was meant for that one.
    if (this.s.at || !(isEmpty || this.isMine(at))) return
    const now = keysOf(this.listed)
    const i = keys.indexOf(at)
    const next = [...keys.slice(i + 1), ...keys.slice(0, Math.max(i, 0)).reverse()].find(key => now.includes(key))
    this.choose(next ?? now[0] ?? '')
  }

  // From the page of what it was to that of what it is; the news, where the list doesn't show that one.
          evolved(was      , desk      )              {
    const [old, now] = [was, desk].map(({ party }) => party.find(m => m.id === this.evolving))
    if (!old || !now?.number || old.number === now.number) return null
    this.evolving = null
    if (this.tab !== 'dex' || this.s.at !== `${old.number}`) return null
    const to = formAt(now.number, now.form)
    if (keysOf(this.listed).includes(to.at)) {
      this.set(to)
      return null
    }
    const { name } = regionIn(desk, now.region) 
    const text = `${named(old)} evolved into ${now.kind}. It is in ${name}, hidden by your filter.`
    return { text, goal: { to: 'dex', ...to }, isOwn: true, tab: 'dex' }
  }

  // What the person asked for: under way, or done just now.
          get acts() {
    return [this.doing?.act, this.mine && since(this.mine.at) < MINE_MS ? this.mine.act : null]
  }

  get isActing() {
    // One whose answer was lost may still come about.
    return Boolean(this.unsure) || this.acts.some(Boolean)
  }

          isMine(id        ) {
    // Those that bring or take Pokémon whose ids aren't known beforehand.
    return this.acts.some(act => act && (idsOf(act).includes(id) || ['partner', 'keep', 'fresh'].includes(act.do)))
  }

  // Nobody stays chosen, and nothing asked, who isn't there any more. Answers with news of a nickname lost by what the
  // person did: the fixed line is for the answer to that.
          check(was       )              {
    const { at, ask } = this.s
    if (at && this.view.nameOf(at, this.desk ) === null) {
      const name = was && this.view.nameOf(at, was)
      const typed = was && this.view.unsaved?.(this.s, was)
      const lost = typed?.act || typed?.off ? ", so the nickname wasn't saved" : ''
      const isBoxed = this.desk .box.some(m => m.id === at)
      const where = isBoxed ? 'is in your PC Box now' : 'is no longer here'
      if (name && !this.isMine(at)) this.tell(`${name} ${where}${lost}.`, true)
      this.states[this.tab] = { ...this.with(this.s, ''), ask: undefined }
      const m = lost && this.isMine(at) && this.desk .box.find(m => m.id === at)
      if (m) return { text: `${named(m)} is in your box now${lost}.`, goal: { to: 'box', at } }
    } else if (ask && !this.question()) {
      this.states[this.tab] = { ...this.s, ask: undefined }
      this.tell('It has changed since: look again.', true)
    }
    return null
  }
}
