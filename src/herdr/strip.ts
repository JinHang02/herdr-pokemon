// The strip's two heights in points, a line for the drag above it included: 9 and 14 rows of 2 pixels, 5 points each.
export const SIZES = { small: 91, normal: 141 }

export const snapTo = (px: number): keyof typeof SIZES =>
  Math.abs(px - SIZES.small) < Math.abs(px - SIZES.normal) ? 'small' : 'normal'
