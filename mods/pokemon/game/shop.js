import { h } from '../engine/claude-code.js'
                                               

import { commas } from './items.js'
                                                    

// A pill laid over a top corner of the band's scene: the wallet at the right, the region at the left.
// `dot`: the colour of a `●` before the row's text. `act`: the Mart tab a click opens.
                                                    
                                                                    
// The wallet the right pill shows: the balance, and `+₽` under it for a moment after earning.
                                                      

const UNITS = [
  ['T', 1e12],
  ['B', 1e9],
  ['M', 1e6],
  ['k', 1e3],
]         

// The wallet as the button shows it, within its 13 columns (🛒 takes two): `₽ 99,999` in full, then `₽ 100k`,
// `₽ 1.2M`, rounded down so it never shows more than there is.
export function walletLabel(balance        )         {
  if (balance < 100_000) return ` 🛒 ₽ ${commas(balance)} `
  const [unit, size] = UNITS.find(([, size]) => balance >= size) ?? ['k', 1e3]
  // One decimal below 10 of a unit: `1.2M`, `100k`.
  const short = balance < 10 * size ? Math.floor((balance * 10) / size) / 10 : Math.floor(balance / size)
  return ` 🛒 ₽ ${short}${unit} `
}

const GOLD = '#ffd75e'
const PILL = '#1d2029'

// How many columns a label takes: 🛒 takes two.
const columnsOf = (text        ) => [...text].reduce((n, c) => n + (c === '🛒' ? 2 : 1), 0)

// The button's rows, right-aligned on one dark pill so they read on any sky: the wallet, and `+₽` while it shows.
export function shopRows(p        )           {
  const labels = [walletLabel(p.balance), ...(p.plus ? [` +₽${p.plus} `] : [])]
  const columns = Math.max(...labels.map(columnsOf))
  return labels.map(label => ' '.repeat(columns - columnsOf(label)) + label)
}

export const walletPill = (w        )            => ({ rows: shopRows(w).map(text => ({ text })), act: 'mart' })

const REGION_WHOLE_COLUMNS = 48
const REGION_LETTERS = 3

/** `r`'s label on a band `columns` wide: `KANTO`, or `KAN` below `wholeFrom` columns. */
export const regionLabelText = (r              , columns        , wholeFrom = REGION_WHOLE_COLUMNS)         =>
  (columns >= wholeFrom ? r.name : r.name.slice(0, REGION_LETTERS)).toUpperCase()

const DOT = '●'
const dotted = (row         ) => (row.dot === undefined ? row.text : ` ${DOT} ${row.text} `)

export function shopSize(p           )                                    {
  return { columns: Math.max(...p.rows.map(row => columnsOf(dotted(row)))), rows: p.rows.length }
}

const Pill                                = (p, s) => {
  if (s.state === undefined) {
    s.onPointer(e => {
      if (e.type === 'down' && e.button === 'left') s.post({ open: p.act })
    })
    s.setState(true)
  }
  const { Box, Text } = s.elements
  return h(
    Box,
    { flexDirection: 'column' },
    p.rows.map((row, y) =>
      row.dot === undefined
        ? h(Text, { key: `r${y}`, color: GOLD, backgroundColor: PILL, bold: y === 1 }, row.text)
        : h(
            Text,
            { key: `r${y}`, backgroundColor: PILL, bold: true },
            h(Text, { key: 'pad' }, ' '),
            h(Text, { key: 'dot', color: row.dot }, DOT),
            h(Text, { key: 'text', color: GOLD }, ` ${row.text} `),
          ),
    ),
  )
}

export default Pill
