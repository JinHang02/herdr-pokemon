// Herdr's cores as its command line answers for them, made up: each machine's documents with their versions.
type Kept = { value: any; version: number }
type Files = { read(path: string): Promise<string | null> }

// A core sorts the fields of objects.
const sorted = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
        : v,
    ),
  )

export function createCores(...ids: string[]) {
  const docs = new Map<string, Kept>()
  const cores = {
    // No other machine can be reached.
    isDown: false,
    // What `machine ls` says of one then.
    downAs: 'unavailable',
    // This machine's own core doesn't answer.
    isSilent: false,
    // What another machine is called now, and the ones Herdr has forgotten.
    names: {} as Record<string, string>,
    forgotten: [] as string[],
    // The next write's answer is lost, before or after it lands; `whenDropped` runs right then.
    dropNext: null as 'before' | 'after' | null,
    whenDropped: () => {},
    // The next read is refused, as when the line is down for a moment.
    refuseNext: false,
    // Every write is refused, for no reason the mod knows.
    isRefusing: false,
    refusesAs: 'internal',
    // Runs before each write is looked at, by the machine that asks.
    beforeSet: async (_by: string, _value: any) => {},
    asked: [] as string[],
    get: (id: string): Kept => docs.get(id) ?? { value: null, version: 0 },
    put: (id: string, value: unknown) => void docs.set(id, { value, version: cores.get(id).version + 1 }),
    /** What `io.exec` answers on the machine `me`. */
    execOn: (me: string, files: Files) => async (cmd: string, args: string[]) => {
      if (cores.isSilent && [cmd, ...args].includes('herdr-core')) throw new Error('timed out')
      const answer = (it: unknown) => ({ code: 0, stdout: `${JSON.stringify(it)}\n` })
      if (cmd === 'herdr-core' && args.join(' ') === 'server status --json') return answer({ core: { id: me } })
      if (cmd === 'herdr-core' && args.join(' ') === 'machine ls --json')
        return answer({
          machines: ids
            .filter(id => id !== me && !cores.forgotten.includes(id))
            .map(id => ({
              id,
              name: cores.names[id] ?? `Mac ${id}`,
              state: cores.isDown ? cores.downAs : 'connected',
              via: 'ssh',
            })),
        })
      if (cmd !== 'sh' || args[1] !== 'exec "$1" connect < "$2"' || args[3] !== 'herdr-core')
        return { code: 0, stdout: '' }
      const { id, method, params } = JSON.parse((await files.read(args[4]!))!)
      cores.asked.push(method)
      const refuse = (kind: string) => answer({ jsonrpc: '2.0', id, error: { message: 'no', data: { kind } } })
      if (method === 'doc.set') await cores.beforeSet(me, params.value)
      if (method === 'doc.set' && cores.isRefusing) return refuse(cores.refusesAs)
      const on = params.on ?? me
      if (!ids.includes(on) || cores.forgotten.includes(on)) return refuse('machine_unknown')
      if (cores.isDown && on !== me) return refuse('unavailable')
      if (method === 'doc.get' && cores.refuseNext) {
        cores.refuseNext = false
        return refuse('unavailable')
      }
      const { value, version } = cores.get(on)
      if (method === 'doc.get') return answer({ jsonrpc: '2.0', id, result: { value: sorted(value), version } })
      const drop = cores.dropNext
      cores.dropNext = null
      const isStale = params.version !== version
      if (drop !== 'before' && !isStale) cores.put(on, params.value)
      if (drop) {
        cores.whenDropped()
        throw new Error('timed out')
      }
      return isStale ? refuse('conflict') : answer({ jsonrpc: '2.0', id, result: { version: version + 1 } })
    },
  }
  return cores
}
