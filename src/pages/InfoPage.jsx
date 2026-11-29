import Breadcrumbs from '../components/Breadcrumbs.jsx'
import ContactButtons from '../components/ContactButtons.jsx'
import {
  ClockIcon,
  DocumentIcon,
  MapPinIcon,
  PhoneIcon,
  ReturnIcon,
  ShieldIcon,
  TruckIcon,
} from '../components/Icons.jsx'
import PageTitle from '../components/PageTitle.jsx'
import { CARD, TEXT_BUTTON } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getMaxKm } from '../lib/delivery.js'
import { isPlaceholder } from '../lib/placeholder.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'

const { delivery } = store

const PAGE_ICONS = {
  delivery: TruckIcon,
  returns: ReturnIcon,
  privacy: ShieldIcon,
  contact: PhoneIcon,
}

// NEEDS-AHMED: these policies are drafts written from the site's own rules, until the family
// approves them (NEEDS_FROM_AHMED.md). Each says so at the top. Remove a page from this list
// once it is approved.
const DRAFT_PAGES = ['delivery', 'returns', 'privacy']

// One part of a page, in a card that lifts and glows under the pointer like every box.
function InfoSection({ title, Icon, children }) {
  return (
    <section className={`p-5 ${CARD}`}>
      <h2 className="flex items-center gap-2 text-lg font-bold">
        {Icon && (
          <Icon className="size-5 shrink-0 text-main-ink motion-safe:card-active:animate-hop" />
        )}
        {title}
      </h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  )
}

// The sections written out in ar.json and en.json: a title and paragraphs, or a list.
function TextSections({ sections }) {
  return sections.map((section) => (
    <InfoSection key={section.title} title={section.title}>
      {section.text?.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      {section.list && (
        <ul className="list-disc space-y-1 ps-5">
          {section.list.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </InfoSection>
  ))
}

// The title, the "draft" note and the page's sections.
function InfoLayout({ page, children }) {
  const { t } = useLanguage()
  const texts = t.info[page]
  const Icon = PAGE_ICONS[page]
  usePageTitle(texts.title)

  return (
    <div className="mx-auto max-w-3xl px-4 pt-2 pb-16">
      <Breadcrumbs items={[{ label: texts.title }]} />
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-main text-on-main">
          <Icon className="size-7" />
        </span>
        <PageTitle>{texts.title}</PageTitle>
      </div>
      <p className="mt-4 text-lg">{texts.intro}</p>
      {DRAFT_PAGES.includes(page) && (
        <p className="mt-4 flex items-start gap-2 rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted">
          <DocumentIcon className="mt-0.5 size-5 shrink-0" />
          {t.info.draft}
        </p>
      )}
      <div className="mt-6 space-y-4">{children}</div>
    </div>
  )
}

// The delivery rules, worked out from "delivery" in store.json, so the page always matches the
// fees the cart charges.
function DeliveryPolicy() {
  const { t, language, localize } = useLanguage()
  const texts = t.info.delivery
  const price = (amount) => formatPrice(amount, t.currency)
  const deliveringBranches = store.branches.filter((branch) => branch.delivers)
  const payment = localize(store, 'paymentOnDelivery')

  return (
    <InfoLayout page="delivery">
      <InfoSection title={texts.feesTitle} Icon={TruckIcon}>
        <ul className="list-disc space-y-1 ps-5">
          {delivery.zones.map((zone, index) => (
            <li key={zone.maxKm}>
              {index === 0
                ? fillIn(texts.zone, { km: zone.maxKm, fee: price(zone.fee) })
                : fillIn(texts.nextZone, {
                    from: delivery.zones[index - 1].maxKm,
                    km: zone.maxKm,
                    fee: price(zone.fee),
                  })}
            </li>
          ))}
          <li>{fillIn(texts.beyond, { km: getMaxKm(delivery) })}</li>
        </ul>
        <p>{texts.distance}</p>
      </InfoSection>

      <InfoSection title={texts.minimumTitle}>
        <ul className="list-disc space-y-1 ps-5">
          <li>
            {fillIn(texts.minimum, { amount: price(delivery.minimumOrder) })}
          </li>
          <li>{fillIn(texts.free, { amount: price(delivery.freeFrom) })}</li>
        </ul>
      </InfoSection>

      <InfoSection title={texts.hoursTitle} Icon={ClockIcon}>
        <ul className="space-y-1">
          {delivery.hours.map((row) => (
            <li key={row.days_en}>
              {row[`days_${language}`]}: {row[`time_${language}`]}
            </li>
          ))}
        </ul>
      </InfoSection>

      <InfoSection title={texts.branchesTitle} Icon={MapPinIcon}>
        <ul className="list-disc space-y-1 ps-5">
          {deliveringBranches.map((branch) => (
            <li key={branch.id}>
              {fillIn(t.contact.branch, {
                district: localize(branch, 'district'),
              })}
            </li>
          ))}
        </ul>
      </InfoSection>

      {/* NEEDS-AHMED: cash and/or card on delivery ("paymentOnDelivery" in store.json). */}
      <InfoSection title={texts.paymentTitle}>
        <p>{isPlaceholder(payment) ? t.comingSoon : payment}</p>
      </InfoSection>
    </InfoLayout>
  )
}

function ReturnsPolicy() {
  const { t } = useLanguage()
  const texts = t.info.returns

  return (
    <InfoLayout page="returns">
      <TextSections sections={texts.sections} />
      {/* NEEDS-AHMED: how many days ("returnDays" in store.json). */}
      <InfoSection title={texts.periodTitle} Icon={ClockIcon}>
        <p>
          {isPlaceholder(store.returnDays)
            ? t.comingSoon
            : fillIn(texts.period, { days: store.returnDays })}
        </p>
      </InfoSection>
      <p>
        <Link to="#/contact" className={TEXT_BUTTON}>
          {texts.contact}
        </Link>
      </p>
    </InfoLayout>
  )
}

function PrivacyPolicy() {
  const { t } = useLanguage()

  return (
    <InfoLayout page="privacy">
      <TextSections sections={t.info.privacy.sections} />
    </InfoLayout>
  )
}

// Every branch with its phone, address and buttons, and the social accounts.
function ContactPage() {
  const { t, localize } = useLanguage()
  const texts = t.info.contact

  return (
    <InfoLayout page="contact">
      {store.branches.map((branch) => {
        const label = fillIn(t.contact.branch, {
          district: localize(branch, 'district'),
        })
        return (
          <InfoSection key={branch.id} title={label} Icon={MapPinIcon}>
            {!isPlaceholder(branch.phone) && (
              <p>
                <span className="text-muted">{t.contact.phone}: </span>
                {/* dir="ltr" keeps the groups of digits in order inside Arabic text. */}
                <span dir="ltr">{branch.phone}</span>
              </p>
            )}
            {!isPlaceholder(branch.address_ar) && (
              <p>{localize(branch, 'address')}</p>
            )}
            <ContactButtons branch={branch} branchLabel={label} />
          </InfoSection>
        )
      })}
      {/* NEEDS-AHMED: the social accounts ("social" in store.json). */}
      <InfoSection title={texts.socialTitle}>
        <p>{isPlaceholder(store.social) ? t.comingSoon : store.social}</p>
      </InfoSection>
      <p>
        <Link to="#/branches" className={TEXT_BUTTON}>
          {texts.branches}
        </Link>
      </p>
    </InfoLayout>
  )
}

const PAGES = {
  delivery: DeliveryPolicy,
  returns: ReturnsPolicy,
  privacy: PrivacyPolicy,
  contact: ContactPage,
}

// The info pages: delivery, returns and exchange, privacy and contact (#/delivery and so on).
function InfoPage({ route }) {
  const Page = PAGES[route.name]
  return <Page />
}

export default InfoPage
