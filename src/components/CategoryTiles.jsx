import categories from '../data/categories.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { categoryHash } from '../lib/routes.js'
import Link from '../router/Link.jsx'
import { CategoryIcon } from './Icons.jsx'
import { reveal } from './reveal.js'

// The tile behind each category's icon: one of three soft greens ("tint" in categories.json).
const TINTS = {
  leaf: 'bg-tint-leaf',
  mint: 'bg-tint-mint',
  mist: 'bg-tint-mist',
}

// Every category as a tile with its icon and name, linking to its page. Like the product cards,
// a tile lifts and glows under the pointer or a tap (card in index.css), and its icon rocks.
function CategoryTiles() {
  const { localize } = useLanguage()

  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
      {categories.map((category) => (
        <li key={category.id} ref={reveal} className="reveal">
          <Link
            to={categoryHash(category.id)}
            className="card flex h-full flex-col items-center gap-2 rounded-2xl bg-surface p-3 text-center shadow-sm ring-1 ring-line"
          >
            <span
              className={`flex size-14 items-center justify-center rounded-2xl text-main-ink ${TINTS[category.tint]}`}
            >
              <CategoryIcon
                name={category.icon}
                className="size-8 motion-safe:card-active:animate-wiggle"
              />
            </span>
            <span className="line-clamp-3 text-xs font-bold sm:text-sm">
              {localize(category, 'name')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default CategoryTiles
