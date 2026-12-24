/** What knows a folder again and doesn't name it: FNV-1a of 64 bits, for a mod has no hash of Node's. */
export function folderKey(path        ) {
  let key = 0xcbf29ce484222325n
  for (const c of path) key = BigInt.asUintN(64, (key ^ BigInt(c.codePointAt(0) )) * 0x100000001b3n)
  return key.toString(36)
}
