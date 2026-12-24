/** What knows a folder again and doesn't name it: 64 bits in two halves, for Herdr's BigInt counts otherwise than Node's. */
export function folderKey(path: string) {
  let [a, b] = [0x811c9dc5, 0]
  for (const c of path) {
    const code = c.codePointAt(0)!
    a = Math.imul(a ^ code, 0x01000193)
    b = Math.imul(b + code, 0x5bd1e995)
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`
}
