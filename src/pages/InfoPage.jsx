import { useBranchLabel } from '../branch/useBranchLabel.js'
import Breadcrumbs from '../components/Breadcrumbs.jsx'
import ContactButtons from '../components/ContactButtons.jsx'
import {
  CashIcon,
  ClockIcon,
  DocumentIcon,
  MapPinIcon,
  PhoneIcon,
  ReturnIcon,
  ShieldIcon,
  TruckIcon,
} from '../components/Icons.jsx'
import LegalDetails from '../components/LegalDetails.jsx'
import PageTitle from '../components/PageTitle.jsx'
import { CARD, TEXT_BUTTON } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getMaxKm } from '../lib/delivery.js'
import { formatPaymentMethods } from '../lib/payment.js'
import { isPlaceholder } from '../lib/placeholder.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'
import { useStore } from '../settings/SettingsContext.js'

const { payment } = store

const PAGE_ICONS = {
  delivery: TruckIcon,
  returns: ReturnIcon,
  privacy: ShieldIcon,
  contact: PhoneIcon,
}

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
// NEEDS-AHMED: a section with "draft": true is new text waiting for the family's approval (the
// privacy page's parts about saved orders, NEEDS_FROM_AHMED.md); it says so at its top. Remove
// "draft" from the JSON once it is approved.
function TextSections({ sections }) {
  const { t } = useLanguage()
  return sections.map((section) => (
    <InfoSection key={section.title} title={section.title}>
      {section.draft && (
        <p className="flex items-start gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-sm text-muted">
          <DocumentIcon className="mt-0.5 size-5 shrink-0" />
          {t.info.draftSection}
        </p>
      )}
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

// The title, the page's sections, and the company's legal details last. The family approved
// every policy page; only the privacy page's new parts about saved orders wait (see above).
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
      <div className="mt-6 space-y-4">
        {children}
        <InfoSection title={t.info.legalTitle} Icon={DocumentIcon}>
          <LegalDetails className="space-y-1" />
        </InfoSection>
      </div>
    </div>
  )
}

// The delivery rules, worked out from "delivery" and "payment" in store.json, so the page always
// matches the fees the cart charges and the choices of the order form.
function DeliveryPolicy() {
  const { t, language, localize } = useLanguage()
  const branchLabel = useBranchLabel()
  const texts = t.info.delivery
  const price = (amount) => formatPrice(amount, t.currency)
  // The fees, minimum and free amount are the ones the panel saved, like the cart charges.
  const { branches, delivery } = useStore()
  const deliveringBranches = branches.filter((branch) => branch.delivers)
  const pickupOnlyBranches = branches.filter(
    (branch) => branch.delivers === false,
  )
  // "50 أو 100 أو 200 أو 500": the notes a branch gives change for.
  const notes = new Intl.ListFormat(language, { type: 'disjunction' }).format(
    payment.changeNotes.map(String),
  )

  return (
    <InfoLayout page="delivery">
      <InfoSection title={texts.feesTitle} Icon={TruckIcon}>
        <ul className="list-disc space-y-1 ps-5">
          {delivery.zones.map((zone, index) => (
            <li key={zone.maxKm}>
              {index === 0
                ? fillIn(texts.zone, {
                    km: zone.maxKm,
                    fee: price(zone.fee),
                    time: localize(zone, 'time'),
                  })
                : fillIn(texts.nextZone, {
                    from: delivery.zones[index - 1].maxKm,
                    km: zone.maxKm,
                    fee: price(zone.fee),
                    time: localize(zone, 'time'),
                  })}
            </li>
          ))}
          <li>{fillIn(texts.beyond, { km: getMaxKm(delivery) })}</li>
        </ul>
        <p>{texts.distance}</p>
        <p className="font-bold">{texts.cartons}</p>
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
            <li key={branch.id}>{branchLabel(branch)}</li>
          ))}
        </ul>
        {pickupOnlyBranches.map((branch) => (
          <p key={branch.id}>
            {fillIn(texts.pickupOnly, { branch: branchLabel(branch) })}
          </p>
        ))}
      </InfoSection>

      <InfoSection title={texts.paymentTitle} Icon={CashIcon}>
        <p>
          {fillIn(texts.payment, {
            methods: formatPaymentMethods(payment.methods, t.payment, language),
          })}
        </p>
        {payment.methods.includes('cash') && (
          <p>{fillIn(texts.paymentChange, { notes })}</p>
        )}
      </InfoSection>
    </InfoLayout>
  )
}

// The rules the family approved: within "returnDays" (store.json) of the purchase, and only with
// the invoice.
function ReturnsPolicy() {
  const { t } = useLanguage()
  const texts = t.info.returns

  return (
    <InfoLayout page="returns">
      <InfoSection title={texts.rulesTitle} Icon={ReturnIcon}>
        <ul className="list-disc space-y-1 ps-5">
          <li>{fillIn(texts.period, { days: store.returnDays })}</li>
          <li>{texts.invoice}</li>
        </ul>
      </InfoSection>
      <InfoSection title={texts.helpTitle} Icon={PhoneIcon}>
        <p>{texts.help}</p>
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
  const branchLabel = useBranchLabel()
  const texts = t.info.contact

  return (
    <InfoLayout page="contact">
      {store.branches.map((branch) => {
        const label = branchLabel(branch)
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
