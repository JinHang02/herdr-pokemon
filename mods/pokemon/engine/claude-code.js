// The JSX factory as the engine's: nested lists flattened, nothing drawn for null, undefined or a boolean, numbers as
// text, and a tag that is a function called with its props.
export function h(tag         , props                                , ...children           )      {
  const all = {
    ...props,
    children: children
      .flat(Infinity)
      .filter(c => c != null && typeof c !== 'boolean')
      .map(c => (typeof c === 'number' ? String(c) : c)),
  }
  return typeof tag === 'function' ? tag(all) : { type: tag, props: all }
}

                                                               
// The bottom of the chain: each verb takes one event object and answers plainly.
                                                                                   
                                    
                                                                    
                                                                                               
                                          
                                 
                      
                                              
         
                      
                  
                                                                                      
                         
 

// Every call on `$` as its event names its arguments; '...' lays an object argument's own fields on the event.
const CALLS                           = {
  'ui.toast': ['text', '...'],
  'ui.invalidate': ['event'],
  'ui.blit': ['...'],
  'ui.close': ['...'],
  'state.get': ['...'],
  'state.set': ['...', 'value', '...'],
  'store.get': ['key'],
  'store.set': ['key', 'value'],
  'store.keys': [],
  'store.delete': ['key'],
  'clock.now': [],
  'clock.sleep': ['ms'],
  'env.get': ['name'],
  'fs.exists': ['path'],
  'fs.stat': ['path'],
  'fs.read': ['path'],
  'fs.write': ['path', 'text'],
  'http.fetch': ['url', 'init'],
  'process.run': ['argv', 'init'],
  'prompt.fill': ['...'],
  'command.register': ['...'],
}
const ELEMENTS = { Box: 'Box', Text: 'Text', Client: 'Client', Raster: 'Raster' }

// Work no one waits for: what it fails with is logged and goes no further.
async function unawaited(work               ) {
  try {
    await work()
  } catch (err) {
    console.error(`Pokémon: ${err}`)
  }
}
const UNAWAITED = ['ui.toast', 'ui.invalidate']

/** @param state what the game keeps in it, for the engine that takes over from this one. */
export function createEngine(
  register          ,
  host      ,
  state = new Map                                             (),
)         {
  const hooks                                                   = []
  const standing = (key        ) => state.get(key) ?? { value: undefined, version: 0 }
  const own                                           = {
    'state.get': async e => standing(e.key),
    'state.set': async ({ key, value, ifVersion }) => {
      const { version } = standing(key)
      if (ifVersion !== undefined && ifVersion !== version) return { isSet: false, version }
      state.set(key, { value, version: version + 1 })
      // The band is drawn from the state: a write redraws it, without the game asking.
      void unawaited(() => host.ui?.invalidate?.({ event: 'ui.render' }))
      return { isSet: true, version: version + 1 }
    },
    'ui.render': async () => null,
  }
  const answerer = (event        ) => {
    const [noun, verb] = event.split('.')                    
    const answer = host[noun]?.[verb] ?? own[event]
    if (!answer) throw new Error(`nothing answers ${event}`)
    return answer
  }

  function dispatch(event        , input        , bottom      )               {
    const run = async (from        , e     )               => {
      const at = hooks.findIndex(
        (h, i) => i >= from && h.event === event && Object.entries(h.matcher).every(([k, v]) => e[k] === v),
      )
      return at < 0 ? bottom(e) : hooks[at] .hook($, e, lower => run(at + 1, lower))
    }
    return run(0, input)
  }

  const $                  = {}
  for (const [name, params] of Object.entries(CALLS)) {
    const [noun, verb] = name.split('.')                    
    $[noun] ??= {}
    const call = async (...args       ) => {
      const e = Object.assign({}, ...params.map((p, i) => (p === '...' ? args[i] : { [p]: args[i] })))
      const answer = await dispatch(name, e, async lower => ({ value: await answerer(name)(lower) }))
      if (answer.deny) throw new Error(answer.deny)
      return 'value' in answer ? answer.value : answer
    }
    $[noun][verb] = UNAWAITED.includes(name) ? (...args       ) => unawaited(() => call(...args)) : call
  }
  $.ui.resolve = () => ELEMENTS
  const timer = (ms        , fn            , isRepeating         ) => {
    let isOn = true
    const wait = async () => {
      do {
        await $.clock.sleep(ms)
        if (isOn) void unawaited(fn)
      } while (isOn && isRepeating)
    }
    void unawaited(wait)
    return { cancel: () => void (isOn = false) }
  }
  $.clock.after = (ms        , fn            ) => timer(ms, fn, false)
  $.clock.every = (ms        , fn            ) => timer(ms, fn, true)

  register((event, ...rest) => {
    const [matcher, hook] = rest.length === 2 ? rest : [{}, rest[0]]
    hooks.push({ event, matcher, hook })
  })
  const call = (event        , e        ) => dispatch(event, e, lower => answerer(event)(lower))
  return {
    call,
    render: (component, props, extra) => call('ui.render', { requestId: component, ...extra, component, props }),
  }
}

                                                                   
export const atom =    (ref                , initial   )          => ({ ref, initial })

const valueOf =    (a         , value               ) => (value === undefined ? a.initial : value)

export const read = async    ($                 , a         )             =>
  valueOf(a, (await $.state.get(a.ref)).value)

export async function update   ($                 , a         , fn                 )             {
  for (;;) {
    const { value, version } = await $.state.get(a.ref)
    const next = fn(valueOf(a, value))
    if ((await $.state.set(a.ref, next, { ifVersion: version })).isSet) return next
  }
}

                                                                                    
                                  
                                                  
           
           
                                 
                                      
 
                                          
                           
                      
                         
                                              
                                                      
                           
 
                                                                                         
                      
           
                            
                              
                                      
                                    
 
                                                                       

function createClient(module              , props         , send      )         {
  let onKey = (_e                ) => {}
  let onPointer = (_e                    ) => {}
  let isDirty = true
  const surface                = {
    elements: ELEMENTS,
    state: undefined,
    setState(next) {
      surface.state = next
      isDirty = true
    },
    onKey: fn => (onKey = fn),
    onPointer: fn => (onPointer = fn),
    post: data => void unawaited(() => client.post(data)),
  }
  const redraw = () => {
    // A state set while drawing draws once more; one set on every draw would never end.
    for (let turn = 0; isDirty && turn < 3; turn++) {
      isDirty = false
      client.tree = module(props, surface)
    }
  }
  const client         = {
    tree: null,
    draw(next) {
      props = next
      isDirty = true
      redraw()
    },
    key(e) {
      onKey(e)
      redraw()
    },
    pointer(e) {
      onPointer(e)
      redraw()
    },
    async post(data) {
      const answer = await send(data)
      if (answer?.props) client.draw(answer.props)
    },
  }
  redraw()
  return client
}

                                                                           

const clientsIn = (node     )                  =>
  node?.type === 'Client' ? [node.props] : (node?.props?.children ?? []).flatMap(clientsIn)

/**
 * Runs the client modules a drawn tree names: each keeps its state while its key stays in the tree.
 * `modules`: by the path the tree gives. `send`: a post on its way to the game's `ui.message`.
 */
export function createClients(
  modules                              ,
  send                                                            ,
) {
  const live = new Map                ()
  return {
    get: (key        ) => live.get(key),
    keys: () => [...live.keys()],
    update(tree             ) {
      const drawn = clientsIn(tree)
      for (const key of live.keys()) if (!drawn.some(c => c.key === key)) live.delete(key)
      for (const c of drawn) {
        const client = live.get(c.key)
        if (client) client.draw(c.props)
        else
          live.set(
            c.key,
            createClient(modules[c.module] , c.props, data => send(c, data)),
          )
      }
    },
  }
}
