import { useFavorites } from '../favorites/FavoritesContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { HeartIcon } from './Icons.jsx'

// The heart that adds a product to the favorites or takes it out. aria-pressed tells screen
// readers whether it is a favorite. A favorite's heart is filled red (an active state, one of the
// few red things); otherwise it is a grey outline. Under the pointer the heart grows a little, and
// it pops when it is pressed. withText shows the words next to it (the product page).
// group/heart is a named group, so hovering the product card around it does not move it.
function FavoriteButton({ product, withText = false, className = '' }) {
  const { t } = useLanguage()
  const { isFavorite, toggle } = useFavorites()
  const isOn = isFavorite(product.id)
  const label = isOn ? t.favorites.remove : t.favorites.add

  return (
    <button
      type="button"
      onClick={() => toggle(product)}
      aria-pressed={isOn}
      aria-label={withText ? undefined : `${label}: ${product.name}`}
      className={`group/heart flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full transition duration-150 ease-out motion-safe:active:scale-90 ${className}`}
    >
      {/* A new key draws the heart again, so it pops each time it changes. */}
      <HeartIcon
        key={String(isOn)}
        filled={isOn}
        className={`size-6 transition duration-150 ease-out motion-safe:group-hover/heart:scale-110 ${isOn ? 'text-accent-ink motion-safe:animate-pop' : 'text-muted'}`}
      />
      {withText && <span>{label}</span>}
    </button>
  )
}

export default FavoriteButton
