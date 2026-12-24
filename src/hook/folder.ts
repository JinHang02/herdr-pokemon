/** A number that knows a folder again and doesn't name it. */
export function folderKey(path: string) {
  let key = 0
  for (const c of path) key = (Math.imul(key, 31) + c.codePointAt(0)!) | 0
  return key
}
