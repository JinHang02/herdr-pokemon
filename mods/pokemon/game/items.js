// The PokéMart's stock and what a Bag can hold: the games' names, prices and descriptions, bundled so the Mart
// works offline. `ball`: thrown at a wild Pokémon (catch.ts), its text what it does here. `evolve`: given, it evolves the
// Pokémon at once and is used up (stones, trade items, the Linking Cord). `hold`: given, the Pokémon holds it. `candy`:
// given, one level.
                                                                                          
                                                       
                    
            
              
          
            
               
                                     
               
              
                
 

export const TABS        = ['Balls', 'Stones', 'For evolving', 'Special', 'Hold items', 'Other']
export const MAX_BAG = 999
// The ball that is always there: in no Mart and no Bag, but with a picture like theirs.
export const FREE_BALL = 'poke-ball'
// `1,234`: Herdr's own toLocaleString puts in no commas.
export const commas = (n        ) => String(n).replace(/\B(?=(\d{3})+$)/g, ',')

// Items of one kind and price, a row each: the name, its colour and its text. The id, which saves keep, is the name's.
const stock = (tab     , kind      , price        , rows        )         =>
  rows
    .trim()
    .split('\n')
    .map(row => {
      const [, name = '', color = '', text = ''] = /^\s*(.+?) (#\w+) (.+)$/.exec(row) ?? []
      return { id: name.toLowerCase().replace(/'/g, '').replace(/ /g, '-'), name, tab, kind, price, color, text }
    })

export const ITEMS         = [
  ...stock('Balls', 'ball', 300, 'Great Ball #2f6fe0 1.5 times better than a Poké Ball.'),
  ...stock('Balls', 'ball', 600, 'Ultra Ball #f6c52c 2 times better than a Poké Ball.'),
  ...stock(
    'Balls',
    'ball',
    1000,
    `
    Net Ball #26b0a8 3.5 times better on Bug and Water types.
    Dusk Ball #3fa35c 3 times better from 5 pm to 5 am.
    Timer Ball #d8d8e0 Better each time the same one breaks free: 2, 3, then 4 times.
  `,
  ),
  ...stock(
    'Stones',
    'evolve',
    3000,
    `
    Fire Stone #f08030 A peculiar stone that can make certain species of Pokémon evolve. The stone has a fiery orange heart.
    Water Stone #6890f0 A peculiar stone that can make certain species of Pokémon evolve. It is the blue of a pool of clear water.
    Thunder Stone #f8d030 A peculiar stone that can make certain species of Pokémon evolve. It has a distinct thunderbolt pattern.
    Leaf Stone #78c850 A peculiar stone that can make certain species of Pokémon evolve. It has an unmistakable leaf pattern.
    Ice Stone #98d8d8 A peculiar stone that can make certain species of Pokémon evolve. It has an unmistakable snowflake pattern.
    Moon Stone #705898 A peculiar stone that can make certain species of Pokémon evolve. It is as black as the night sky.
    Sun Stone #f85838 A peculiar stone that can make certain species of Pokémon evolve. It burns as red as the evening sun.
    Shiny Stone #f8f8f8 A peculiar stone that can make certain species of Pokémon evolve. It shines with a dazzling light.
    Dusk Stone #705848 A peculiar stone that can make certain species of Pokémon evolve. It holds shadows as dark as can be.
    Dawn Stone #60e0f8 A peculiar stone that can make certain species of Pokémon evolve. It sparkles like a glittering eye.
  `,
  ),
  ...stock(
    'For evolving',
    'evolve',
    5000,
    `
    Metal Coat #b8b8d0 An item to be held by a Pokémon. It's a special metallic film that can boost the power of Steel-type moves.
    King's Rock #e0c040 An item to be held by a Pokémon. When the holder successfully inflicts damage, the target may also flinch.
    Dragon Scale #7058f8 A very tough and inflexible scale. Dragon-type Pokémon may be holding this item when caught.
    Up-Grade #e85050 A transparent device somehow filled with all sorts of data. It was produced by Silph Co.
    Dubious Disc #a070d0 A transparent device overflowing with dubious data. Its producer is unknown.
    Protector #a08060 A protective item of some sort. It is extremely stiff and heavy. It's loved by a certain Pokémon.
    Electirizer #f8d030 A box packed with a tremendous amount of electric energy. It's loved by a certain Pokémon.
    Magmarizer #f08030 A box packed with a tremendous amount of magma energy. It's loved by a certain Pokémon.
    Reaper Cloth #705898 A cloth imbued with horrifyingly strong spiritual energy. It's loved by a certain Pokémon.
    Deep Sea Tooth #c0c8e0 An item to be held by Clamperl. This fang gleams a sharp silver and raises the holder's Sp. Atk stat.
    Deep Sea Scale #f0a0c0 An item to be held by Clamperl. This scale shines with a faint pink and raises the holder's Sp. Def stat.
    Prism Scale #c0e0f8 A mysterious scale that causes a certain Pokémon to evolve. It shines in rainbow colors.
    Sachet #f0a0d0 A sachet filled with fragrant perfumes that are just slightly too overwhelming. Yet it's loved by a certain Pokémon.
    Whipped Dream #f8e0f0 A soft and sweet treat made of fluffy, puffy, whipped, and whirled cream. It's loved by a certain Pokémon.
  `,
  ),
  ...stock(
    'For evolving',
    'hold',
    5000,
    `
    Razor Claw #c0c0c0 An item to be held by a Pokémon. This sharply hooked claw increases the holder's critical-hit ratio.
    Razor Fang #e0e0e0 An item to be held by a Pokémon. When the holder successfully inflicts damage, the target may also flinch.
    Oval Stone #e8e0c8 A peculiar stone that can make certain species of Pokémon evolve. It's as round as a Pokémon Egg.
    Strawberry Sweet #f05070 A strawberry-shaped sweet. When a Milcery holds this, it will spin around happily.
  `,
  ),
  ...stock(
    'Special',
    'evolve',
    5000,
    `
    Linking Cord #a0d0f8 A string exuding a mysterious energy that makes you feel a strange sense of connection. It's loved by certain Pokémon.
    Tart Apple #a8d040 A peculiar apple that can make a certain species of Pokémon evolve. It's exceptionally tart.
    Sweet Apple #e05050 A peculiar apple that can make a certain species of Pokémon evolve. It's exceptionally sweet.
    Cracked Pot #c08050 A peculiar teapot that can make a certain species of Pokémon evolve. It may be cracked, but tea poured from it is delicious.
    Chipped Pot #c08050 A peculiar teapot that can make a certain species of Pokémon evolve. It may be chipped, but tea poured from it is delicious.
    Black Augurite #404048 A glassy black stone that produces a sharp cutting edge when split. It's loved by a certain Pokémon.
    Peat Block #806040 A block of muddy material that can be used as fuel for burning when it is dried. It's loved by a certain Pokémon.
    Scroll of Darkness #383838 A peculiar scroll that can make a certain species of Pokémon evolve. Written upon it are the true secrets of the path of darkness.
    Scroll of Waters #4080d0 A peculiar scroll that can make a certain species of Pokémon evolve. Written upon it are the true secrets of the path of water.
    Galarica Cuff #b07850 A cuff made from woven-together Galarica Twigs. Giving it to Galarian Slowpoke makes the Pokémon very happy.
    Galarica Wreath #b07850 A wreath made from woven-together Galarica Twigs. Placing it on the head of a Galarian Slowpoke makes the Pokémon very happy.
  `,
  ),
  ...stock(
    'Other',
    'candy',
    4800,
    `
    Rare Candy #a070f0 A candy that is packed with energy. When consumed, it will instantly raise the level of a single Pokémon by one.
  `,
  ),
  ...stock(
    'Hold items',
    'hold',
    10000,
    `
    Lucky Egg #f8f0d0 An item to be held by a Pokémon. It's an egg filled with happiness that earns the holder extra XP as you work together.
  `,
  ),
  ...stock(
    'Hold items',
    'hold',
    4000,
    `
    Soothe Bell #f0d060 An item to be held by a Pokémon. The comforting chime of this bell calms the holder, making it friendly faster.
  `,
  ),
  ...stock(
    'Hold items',
    'hold',
    0,
    `
    Everstone #c8c8c8 An item to be held by a Pokémon. A Pokémon holding this peculiar stone is prevented from evolving by itself.
  `,
  ).map(item => ({ ...item, isSold: false          })),
]

const BY_ID = new Map(ITEMS.map(i => [i.id, i]))

export const itemById = (id        )                   => BY_ID.get(id)
export const isItemId = (id         )               => typeof id === 'string' && BY_ID.has(id)
export const isForSale = (item                  ) => Boolean(item && item.isSold !== false)
export const forSale = ()         => ITEMS.filter(isForSale)
export const titleCase = (name        ) =>
  name
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
// One of a newer version by its id, as such a Pokémon is.
export const itemName = (id        ) => itemById(id)?.name ?? titleCase(id)

// "a Thunder Stone", "an Up-Grade".
export const withArticle = (name        ) => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`

// The item a give names, from slugged words, and the words left for the Pokémon: the item comes first or last.
export function splitGive(words          )                                        {
  for (let n = words.length; n > 0; n--) {
    const front = itemById(words.slice(0, n).join('-'))
    if (front) return { item: front, rest: words.slice(n) }
    const back = itemById(words.slice(words.length - n).join('-'))
    if (back) return { item: back, rest: words.slice(0, words.length - n) }
  }
  return null
}
