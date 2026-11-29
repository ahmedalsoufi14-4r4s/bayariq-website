import OfferCard from '../components/OfferCard.jsx'
import { reveal } from '../components/reveal.js'
import SectionHeading from '../components/SectionHeading.jsx'
import WaveDivider from '../components/WaveDivider.jsx'
import offers from '../data/offers.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getActiveOffers } from '../lib/offers.js'

// The running offers on a green band between two waves, so they stand out from the rest of the
// home page. Without a running offer the band is not shown at all (offers.json is empty until
// the family sends real offers: NEEDS-AHMED). The chat helper still answers "coming soon".
// The <> </> (a fragment) returns the waves and the band side by side without an extra element.
function Offers() {
  const { t } = useLanguage()
  const activeOffers = getActiveOffers(offers, new Date())
  if (activeOffers.length === 0) return null

  return (
    <>
      <WaveDivider />
      <section
        id="offers"
        aria-labelledby="offers-title"
        className="surface-main"
      >
        <div className="mx-auto max-w-6xl px-4 py-12">
          <SectionHeading id="offers-title">{t.offers.title}</SectionHeading>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeOffers.map((offer) => (
              <li key={offer.id} ref={reveal} className="reveal">
                <OfferCard offer={offer} />
              </li>
            ))}
          </ul>
        </div>
      </section>
      <WaveDivider flip />
    </>
  )
}

export default Offers
