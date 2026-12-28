import fs from 'node:fs'
import path from 'node:path'

import { RUNNERS } from '../../src/game/reactions'

const text = fs.readFileSync(path.join(import.meta.dirname, '../../src/game/reactions.ts'), 'utf8')
const PATTERNS = {
  TEST: RUNNERS.flatMap(r => r.run ?? []).join('|'),
  BUILD: /^const BUILD =\s+\/\^\((.*)\)\(\\s\|\$\)\/$/m.exec(text)![1]!,
}

// Every command the game's own TEST and BUILD take, from the words of their patterns.
export function commandsOf(name: keyof typeof PATTERNS): string[] {
  const plain = PATTERNS[name]
    .replaceAll(/\(\?:\[:\.-\][^)]*\)\?|\(\?!\(\?:[^)]*\) \)|\(\\w[^)]* \)\*|\(\?:\(\?! -\)\.\)\*|\\S\*|\.\*|s\?/g, '')
    .replaceAll('\\S+', 'x')
    .replaceAll('[ =]', ' ')
    .replaceAll('\\', '')
  const parts = ['']
  let depth = 0
  for (const c of plain) {
    depth += c === '(' ? 1 : c === ')' ? -1 : 0
    if (c === '|' && !depth) parts.push('')
    else parts.push(parts.pop() + c)
  }
  const each = (part: string): string[] => {
    const [group, words, isOptional] = /\(([^()]*)\)(\?)?/.exec(part) ?? []
    return group
      ? [...words!.split('|'), ...(isOptional ? [''] : [])].flatMap(word => each(part.replace(group, word)))
      : [part]
  }
  return [...new Set(parts.flatMap(each))]
}
