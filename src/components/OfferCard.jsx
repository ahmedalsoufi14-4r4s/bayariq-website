import { useLanguage } from '../i18n/LanguageContext.js'
import { formatDate } from '../lib/offers.js'
import { offerHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { ClockIcon, TagIcon } from './Icons.jsx'
import Photo from './Photo.jsx'
import { BUTTON_MAIN, CARD } from './styles.js'

// One offer: its picture (the tag icon when it has none), title, details and last day. An offer
// that lists products has a link to its page, where they show at their usual prices.
function OfferCard({ offer }) {
  const { t, localize } = useLanguage()
  const title = localize(offer, 'title')
  const hasProducts = offer.items?.length > 0

  return (
    // The photo has its own rounded top corners, because the card cannot clip it
    // (overflow-hidden would cut off the card's glow).
    <article className={`flex h-full flex-col text-ink ${CARD}`}>
      <Photo
        src={offer.image}
        alt={title}
        width={640}
        height={360}
        className="aspect-video w-full rounded-t-2xl object-cover"
        fallback={
          <div className="flex aspect-video w-full items-center justify-center rounded-t-2xl bg-main-soft text-main-ink">
            <TagIcon className="size-12 motion-safe:card-active:animate-wiggle" />
          </div>
        }
      />

      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="text-muted">{localize(offer, 'details')}</p>
        <p className="mt-auto flex items-center gap-1.5 pt-2 text-sm font-bold text-main-ink">
          <ClockIcon className="size-4 motion-safe:card-active:animate-spin-once" />
          <span>
            {t.offers.validUntil}{' '}
            <time dateTime={offer.validUntil}>
              {formatDate(offer.validUntil, t.dateLocale)}
            </time>
          </span>
        </p>
        {hasProducts && (
          <Link
            to={offerHash(offer)}
            aria-label={fillIn(t.offers.viewProductsLabel, { title })}
            className={`${BUTTON_MAIN} mt-1 px-5 py-2`}
          >
            {t.offers.viewProducts}
          </Link>
        )}
      </div>
    </article>
  )
}

export default OfferCard
