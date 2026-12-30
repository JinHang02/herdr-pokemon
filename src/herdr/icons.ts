// The icons of the five windows. For build.mjs alone, which writes a file of each: Herdr tints a file, not a text.
const LINES = {
  dex: `<rect x="4" y="2.500" width="16" height="19" rx="3"/><circle cx="9.500" cy="8" r="2.700"/><path d="M15 7h1.500M8 14.500h8M8 17.500h5"/>`,
  box: `<path d="M4 9.500h16V18a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM2.500 5.500A1.500 1.500 0 0 1 4 4h16a1.500 1.500 0 0 1 1.500 1.500v4h-19zM9.500 13.500h5"/>`,
  mart: `<path d="M4.500 8h15l1 11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM8 11V7a4 4 0 0 1 8 0v4"/>`,
  region: `<path d="M12 3v11M12 4l6 8h-6M3 15h18l-2.500 5h-13z"/>`,
  find: `<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>`,
  x: `<path d="m6 6 12 12M18 6 6 18"/>`,
  lock: `<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>`,
  menu: `<path d="M4 6h16M4 12h16M4 18h16"/>`,
  ball: `<circle cx="12" cy="12" r="9"/><path d="M3 12h6M15 12h6"/><circle cx="12" cy="12" r="3"/>`,
  eye: `<path d="M2 12c2-4 5.500-6.500 10-6.500S20 8 22 12c-2 4-5.500 6.500-10 6.500S4 16 2 12z"/><circle cx="12" cy="12" r="2.800"/>`,
  male: `<circle cx="10" cy="14" r="5.500"/><path d="m14 10 6-6M15 4h5v5"/>`,
  female: `<circle cx="12" cy="9" r="5.500"/><path d="M12 14.500V22M8.500 18.500h7"/>`,
  item: `<rect x="4" y="9" width="16" height="12" rx="2"/><path d="M3 9h18M12 9v12M12 8C8 8 6.500 6 7.500 4.500S12 4 12 8c0-4 3.500-5 4.500-3.500S16 8 12 8z"/>`,
  up: `<path d="M12 20V5M5 11.500 12 4.500l7 7"/>`,
  swap: `<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>`,
  right: `<path d="m9 5 7 7-7 7"/>`,
  left: `<path d="m15 5-7 7 7 7"/>`,
  sort: `<path d="M4 6.500h16M4 12h11M4 17.500h6"/>`,
  down: `<path d="m5 9 7 7 7-7"/>`,
  ok: `<path d="m4.500 12.500 5 5 10-11"/>`,
  ask: `<path d="M8 8.500a4 4 0 1 1 5.500 3.700c-1 .5-1.500 1.200-1.500 2.800"/><path d="M12 19.500v.1"/>`,
  medal: `<circle cx="12" cy="9" r="6"/><path d="m8 14-2 8 6-3 6 3-2-8"/>`,
  crown: `<path d="M4 18 2.500 7l5.500 4 4-7 4 7 5.500-4L20 18z"/>`,
  minus: `<path d="M5 12h14"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  wait: `<path d="M12 3a9 9 0 1 1-9 9"/>`,
  clock: `<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`,
  strong: `<path d="m5 12 7-7 7 7M5 19l7-7 7 7"/>`,
  pen: `<path d="M4 20l1-4.500L16 4.500a2.100 2.100 0 0 1 3.500 3.500L8.500 19z"/>`,
  same: `<rect x="3" y="7.500" width="12" height="13" rx="3"/><path d="M8 3.500h10a3 3 0 0 1 3 3V16"/>`,
  free: `<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M9.500 12H21M17 8l4 4-4 4"/>`,
  more: `<path d="M5 12v.1M12 12v.1M19 12v.1"/>`,
  sun: `<circle cx="12" cy="12" r="4.200" fill="currentColor"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>`,
  dawn: `<path d="M2.500 18.500h19M6.500 18.500a5.500 5.500 0 0 1 11 0M12 9.500v-6M9 6l3-3 3 3"/>`,
  dusk: `<path d="M2.500 18.500h19M6.500 18.500a5.500 5.500 0 0 1 11 0M12 3v6M9 6.500l3 3 3-3"/>`,
  fight: `<path d="M14.500 17.500 3 6V3h3l11.500 11.500M13 19l6-6M16 16l4 4M14.500 6.500 18 3h3v3l-3.500 3.500M5 14l4 4M7 17l-3 3"/>`,
  pin: `<path d="M12 21.500c5-6 7-8.500 7-12a7 7 0 0 0-14 0c0 3.500 2 6 7 12z"/><circle cx="12" cy="9.500" r="2.300"/>`,
}
// Drawn thicker, as they are shown smaller.
const THICK: Record<string, number> = { x: 3, left: 3, right: 3, down: 3.5, ok: 3, strong: 2.8, more: 3.6 }
const SOLID = {
  type_fire: `<path d="M12.500 2c.6 4.300 6 6 6 12a6.500 6.500 0 0 1-13 .2c0-3 1.700-4.300 2.200-7.200 1.800.8 2.800 2 3 3.800C12.300 8.500 12.900 5.500 12.500 2z"/>`,
  type_water: `<path d="M12 2.500c4.200 5 6.500 8 6.500 11.700a6.500 6.500 0 0 1-13 0c0-3.700 2.300-6.700 6.500-11.700z"/>`,
  type_grass: `<path d="M20.500 3.500C9 3 3.500 8 4.800 16.200L3 20.500l1.500.8 2-3C15.500 20 21 14 20.500 3.500zM8 15.500c1.500-3 3.600-5 6.800-6.800-2 2.300-3.600 4.700-5 7.600z" fill-rule="evenodd"/>`,
  type_electric: `<path d="M14 1.500 4 14h6.200L8.500 22.500 19.500 9.500h-6.800z"/>`,
  type_normal: `<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4.500a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9z" fill-rule="evenodd"/>`,
  type_fighting: `<path d="M4 10.500V8a2 2 0 0 1 4 0V6a2 2 0 0 1 4 0 2 2 0 0 1 4 0v1a2 2 0 0 1 4 1v6c0 4-2.500 7-7 7-5 0-8.500-3-9-7.500 0-1.500.8-2.500 2.500-2.500H13v2H8v1.500h7V10z"/>`,
  type_flying: `<path d="M2.500 5C10 3 17.500 4.500 21.500 8c-1.200 1-2.400 1.300-3.500 1.300.8 1.500-.6 3.200-2.800 3.200.3 1.800-1.600 3.200-4 2.800C6.500 14.700 3.200 11 2.500 5zM7 18c2 1 4.500 1.200 7 .5l-1 2c-2.300.5-4.500 0-6-2.500z"/>`,
  type_poison: `<circle cx="9.500" cy="14" r="6.500"/><circle cx="17.500" cy="7" r="3.500"/><circle cx="19" cy="15.500" r="2"/>`,
  type_ground: `<path d="M2 19.500 8.500 7.500c.5-1 1.800-1 2.300 0l2.700 5 1.300-2c.5-.8 1.600-.8 2.100 0l5.100 9z"/>`,
  type_rock: `<path d="M7 4h8.500L21 11l-3.500 9H6L2.500 12zM8.200 6.500 5.800 11.500l5.500-1z" fill-rule="evenodd"/>`,
  type_bug: `<path d="M8 3.500 9.500 6a4 4 0 0 1 5 0L16 3.500l1.500 1L16 7.500c.3.500.5 1 .5 1.500h-9c0-.5.2-1 .5-1.500l-1.500-3zM11.200 10.500v11C7.500 21 5 18.300 5 15c0-1.700.5-3.200 1.500-4.500zm1.600 0h4.700c1 1.300 1.500 2.800 1.500 4.500 0 3.300-2.500 6-6.200 6.500z"/>`,
  type_ghost: `<path d="M12 2.500c4.500 0 7.500 3.300 7.500 8v11L16 19l-2 2.500-2-2.500-2 2.500L8 19l-3.500 2.500v-11c0-4.700 3-8 7.500-8zM9 8.500a1.600 2 0 1 0 0 4 1.600 2 0 0 0 0-4zm6 0a1.600 2 0 1 0 0 4 1.600 2 0 0 0 0-4z" fill-rule="evenodd"/>`,
  type_steel: `<path d="M7 3h10l5 9-5 9H7l-5-9zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill-rule="evenodd"/>`,
  type_psychic: `<path d="M12 5c5 0 8.500 3.500 10 7-1.500 3.500-5 7-10 7S3.500 15.500 2 12c1.500-3.500 5-7 10-7zm0 2.800a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400zm0 2.400a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600z" fill-rule="evenodd"/>`,
  type_ice: `<path d="M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9 3.500l3 3 3-3M9 20.500l3-3 3 3" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>`,
  type_dragon: `<path d="M3 3c5 .5 8 2.500 9 6 1-3.500 4-5.500 9-6-1 3-1 5-3.500 7.500L20 14l-4 .5L12 22l-4-7.500L4 14l2.500-3.500C4 8 4 6 3 3z"/>`,
  type_dark: `<path d="M14.500 2.500a9.700 9.700 0 1 0 6.800 12.800A8.500 8.500 0 0 1 14.500 2.500z"/>`,
  type_fairy: `<path d="M12 21C5 15.500 2.500 12 2.500 8.500a5 5 0 0 1 9.500-2 5 5 0 0 1 9.500 2C21.500 12 19 15.500 12 21z"/>`,
  t_common: `<circle cx="12" cy="12" r="6.500"/>`,
  t_uncommon: `<path d="M12 3.500 20.500 12 12 20.500 3.500 12z"/>`,
  t_rare: `<path d="M7 5l6 7-6 7-6-7zM17 5l6 7-6 7-3-3.500 3-3.500-3-3.500z"/>`,
  t_legendary: `<path d="M4 19 2.500 7l5.500 4 4-7 4 7 5.500-4L20 19z"/>`,
  't_ultra-beast': `<path d="M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9M12 7.500a4.500 4.500 0 0 0-4.500 4.500M12 16.500a4.500 4.500 0 0 0 4.500-4.500" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>`,
  gem: `<path d="M7 4h10l5 6-10 11L2 10zM8 6 5 9.500h14L16 6z" fill-rule="evenodd"/>`,
  shiny: `<path d="M12 1.500c1 6 3.500 9 10 10.500-6.500 1.500-9 4.500-10 10.500-1-6-3.500-9-10-10.500 6.500-1.500 9-4.500 10-10.500z"/>`,
}

export type IconName = keyof typeof LINES | keyof typeof SOLID

/** Each icon's file. */
export const iconFiles = (): Record<string, string> =>
  Object.fromEntries(
    [
      ...Object.entries(LINES).map(([name, shape]) => [
        name,
        `fill="none" stroke="#000" stroke-width="${THICK[name] ?? 2.4}" stroke-linecap="round" stroke-linejoin="round">${shape}`,
      ]),
      ...Object.entries(SOLID).map(([name, shape]) => [name, `fill="#000">${shape}`]),
    ].map(([name, rest]) => [
      `${name}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" ${rest!.replaceAll('currentColor', '#000')}</svg>\n`,
    ]),
  )
