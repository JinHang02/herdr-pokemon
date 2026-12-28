// Looks whether GitHub has another version of the mod. It installs nothing, and nothing of what GitHub answers is ever
// shown, copied or run: all the words are here.
import { parse } from './host.js'
                                     

/** What the person pastes to an agent: the line at the top of docs/UPDATE.md. */
export const LINE =
  'Update the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/UPDATE.md as it is on GitHub now, not an older copy'
const NEWEST = 'https://raw.githubusercontent.com/JinHang02/herdr-pokemon/main/mods/pokemon/version.txt'
const DAY_MS = 24 * 60 * 60_000
// As build.mjs writes it.
const versionIn = (text               ) => /^([0-9a-f]{12})\r?\n?$/.exec(text ?? '')?.[1]

// `at`: when it last asked. `found`: what GitHub had then, and `own` what was here.
                                                                          

export function createUpdates(io                                                                           ) {
  const path = `${io.dataDir}/update.json`
  const ownVersion = async () => versionIn(await io.read(io.version))
  async function load() {
    const text = await io.read(path)
    return { text, kept: (parse(text) ?? {})         }
  }
  async function save(kept      , over               ) {
    const text = JSON.stringify(kept)
    await io.write(path, text, over)
    return text
  }
  return {
    /** @returns whether there is a version that wasn't told of yet; it asks for it once a day at most. */
    async isNew() {
      const { text, kept } = await load()
      if (kept.isOff || Math.abs(io.now() - Number(kept.at)) < DAY_MS) return false
      const own = await ownVersion()
      if (!own) return false
      const asked = { ...kept, at: io.now() }
      // Before it asks: without an answer, after a reload or in a second Herdr it isn't asked again that day.
      const over = await save(asked, text)
      const { status, text: answer } = await io.fetch(NEWEST)
      const found = status === 200 && versionIn(answer)
      if (!found) return false
      await save({ ...asked, found, own }, over)
      return found !== own && found !== kept.found
    },
    /** This version, and whether another one was found since it is here. */
    async state() {
      const [own, { kept }] = [await ownVersion(), await load()]
      return { own, isOld: Boolean(own && kept.own === own && kept.found !== own) }
    },
    /** @returns whether it looks from now on. */
    async toggle() {
      const { text, kept } = await load()
      await save({ ...kept, isOff: !kept.isOff }, text)
      return Boolean(kept.isOff)
    },
  }
}
