// How rare a species is, as a player is told it. The game's own rules go by its tier.
import { SPECIES } from './species-data'

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary' | 'mythical' | 'ultra-beast'

export const RARITIES: Record<Rarity, { name: string; hint: string }> = {
  common: { name: 'Common', hint: 'Easy to catch.' },
  uncommon: { name: 'Uncommon', hint: 'Harder to catch.' },
  rare: { name: 'Rare', hint: 'Hard to catch.' },
  legendary: { name: 'Legendary', hint: 'Very rare.' },
  mythical: { name: 'Mythical', hint: 'Very rare.' },
  'ultra-beast': { name: 'Ultra Beast', hint: 'Very rare.' },
}

/** Null for one that this version doesn't know. */
export function rarityOf(species: string): Rarity | null {
  if (!Object.hasOwn(SPECIES, species)) return null
  const { tier, rate } = SPECIES[species]!
  if (tier !== 'common') return tier
  return rate >= 120 ? 'common' : rate > 45 ? 'uncommon' : 'rare'
}
