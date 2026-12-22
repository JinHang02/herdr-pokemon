import { registerHooks } from 'node:module'

const ENGINE = {
  'claude-code': new URL('../src/engine/claude-code.ts', import.meta.url).href,
  'claude-code/testing': new URL('../src/engine/testing.ts', import.meta.url).href,
}

registerHooks({
  resolve(specifier, context, next) {
    if (Object.hasOwn(ENGINE, specifier)) return { url: ENGINE[specifier], shortCircuit: true }
    // The game imports its own files without the extension.
    const isBare = /^\.\.?\//.test(specifier) && !/\.\w+(\?.*)?$/.test(specifier)
    const found = next(isBare ? `${specifier}.ts` : specifier, context)
    // A test's own copy of the game (testing.ts imports it as `?test=N`) is a copy all the way down.
    const copy = /\?test=\d+$/.exec(context.parentURL)?.[0]
    return copy && found.url.includes('/src/game/') ? { ...found, url: found.url + copy } : found
  },
})
