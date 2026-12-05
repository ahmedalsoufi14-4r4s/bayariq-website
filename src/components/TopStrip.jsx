import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import { useDelivery } from '../settings/SettingsContext.js'
import Link from '../router/Link.jsx'
import { TruckIcon } from './Icons.jsx'

// The skip link jumps to the page's content. The site's addresses use the # part (#/cart), so
// instead of a "#main" address it moves focus to <main> itself (App.jsx gives it tabIndex -1).
function skipToContent(event) {
  event.preventDefault()
  document.getElementById('main').focus()
}

// The thin strip at the very top: the delivery rules in one line, from store.json, linking to
// the delivery page. It is a darker green than the header, and scrolls away with the page.
// It comes first on the page, so it also holds the skip link, the first thing Tab reaches.
// --focus-color makes keyboard focus white here, like in the other green areas (index.css).
function TopStrip() {
  const { t } = useLanguage()
  const { zones, freeFrom } = useDelivery()
  const lowestFee = Math.min(...zones.map((zone) => zone.fee))

  return (
    <div className="relative bg-main-hover text-on-main [--focus-color:var(--color-on-main)]">
      <a
        href="#main"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-1 focus:z-50 focus:rounded focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent"
      >
        {t.skipToContent}
      </a>
      <Link
        to="#/delivery"
        className="group mx-auto flex min-h-9 max-w-6xl items-center justify-center gap-2 px-4 text-center text-sm underline-offset-4 hover:underline"
      >
        <TruckIcon className="size-5 shrink-0 motion-safe:group-hover:animate-hop" />
        {fillIn(t.topStrip, { fee: lowestFee, free: freeFrom })}
      </Link>
    </div>
  )
}

export default TopStrip
