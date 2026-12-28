// Looks whether GitHub has a newer version of the mod. It installs nothing, and nothing of what GitHub answers is ever
// shown, copied or run: all the words are here.
import { parse } from './host.js'
                                     

/** What the person pastes to an agent: the line at the top of docs/UPDATE.md. */
export const LINE =
  'Update the Herdr mod github.com/JinHang02/herdr-pokemon: follow its docs/UPDATE.md as it is on GitHub now, not an older copy'
const NEWEST = 'https://raw.githubusercontent.com/JinHang02/herdr-pokemon/main/mods/pokemon/version.txt'
const DAY_MS = 24 * 60 * 60_000
/** What version.txt holds: a number raised by hand. */
export const VERSION = /^[1-9]\d{0,5}\r?\n?$/
const versionIn = (text               ) => (VERSION.test(text ?? '') ? Number(text) : 0)

// `at`: when it last asked. `found`: what GitHub had then. `told`: the last one told of.
                                                                           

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
    /**
     * Asks GitHub once a day at most.
     * @param canTell whether a message would be seen now.
     * @returns whether there is a version to tell of, which counts as told from now on.
     */
    async isNew(canTell               ) {
      let { text, kept } = await load()
      if (kept.isOff) return false
      const own = await ownVersion()
      if (!own) return false
      if (!(Math.abs(io.now() - Number(kept.at)) < DAY_MS)) {
        // Before it asks: without an answer, after a reload or in a second Herdr it isn't asked again that day.
        text = await save((kept = { ...kept, at: io.now() }), text)
        const { status, text: answer } = await io.fetch(NEWEST)
        const found = status === 200 && versionIn(answer)
        if (found) text = await save((kept = { ...kept, found }), text)
      }
      // Not `> told`: one number too high by mistake would keep all the right ones after it from being told.
      if (!(Number(kept.found) > own) || kept.found === kept.told || !canTell()) return false
      await save({ ...kept, told: kept.found }, text)
      return true
    },
    /** This version, 0 if it can't tell, and whether a newer one was found. */
    async state() {
      const [own, { kept }] = [await ownVersion(), await load()]
      return { own, isOld: Number(kept.found) > own }
    },
    /** @returns whether it looks from now on. */
    async toggle() {
      const { text, kept } = await load()
      await save({ ...kept, isOff: !kept.isOff }, text)
      return Boolean(kept.isOff)
    },
  }
}
