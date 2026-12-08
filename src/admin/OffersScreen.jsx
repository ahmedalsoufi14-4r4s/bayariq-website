import { useEffect, useState } from 'react'
import {
  CheckIcon,
  ClockIcon,
  CloseIcon,
  LockIcon,
  PauseIcon,
  PlusIcon,
  TagIcon,
} from '../components/Icons.jsx'
import Photo from '../components/Photo.jsx'
import { BUTTON_MAIN, BUTTON_OUTLINE } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  deleteOffer,
  getOfferImageUrl,
  listOffers,
  saveOffer,
} from '../lib/backend/admin.js'
import { countDays } from '../lib/calendar.js'
import { formatDate, formatDayName } from '../lib/offers.js'
import {
  cleanOffer,
  emptyOffer,
  getOfferStatus,
  getSaudiToday,
  offerLockReason,
  sortOffersForPanel,
} from '../lib/offerSettings.js'
import { fillIn } from '../lib/text.js'
import MessageArea from './MessageArea.jsx'
import OfferWizard from './OfferWizard.jsx'
import { useCatalog } from './useCatalog.js'

const CARD_LOOK =
  'space-y-4 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line'

// Each status has an icon and a word, so colour never carries the meaning alone.
const STATUS_LOOKS = {
  running: { Icon: CheckIcon, className: 'bg-main-soft text-main-ink' },
  scheduled: {
    Icon: ClockIcon,
    className: 'bg-canvas text-ink ring-1 ring-line',
  },
  paused: { Icon: PauseIcon, className: 'bg-canvas text-ink ring-1 ring-line' },
  ended: {
    Icon: CloseIcon,
    className: 'bg-canvas text-muted ring-1 ring-line',
  },
}

// An offer that has not started says the day it starts, and one that is over the day it ended, in
// plain words ("starts tomorrow, Sunday 6 December"), instead of "scheduled" and "ended".
function OfferStatusBadge({ offer, today }) {
  const { t } = useLanguage()
  const texts = t.admin.offers
  const status = getOfferStatus(offer, today)
  const { Icon, className } = STATUS_LOOKS[status]
  let text = texts.status[status]
  if (status === 'scheduled') {
    const isTomorrow = countDays(today, offer.startsOn) === 2
    text = fillIn(isTomorrow ? texts.startsTomorrow : texts.startsOn, {
      day: formatDayName(offer.startsOn, t.dateLocale),
    })
  } else if (status === 'ended') {
    text = fillIn(texts.endedOn, {
      day: formatDayName(offer.endsOn, t.dateLocale),
    })
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold ${className}`}
    >
      <Icon className="size-4 shrink-0" />
      {text}
    </span>
  )
}

// The offers screen: every offer with where it stands today (running, scheduled, paused or ended),
// the button that starts the new-offer steps, and for each offer Edit, Pause or Resume, and Delete
// (which asks first, and can be undone). An owner changes any offer; a manager only the offers a
// manager made for their own branch alone, and sees the others with the reason (the database
// decides again). Offers have no special prices: each lists
// products at their usual price.
function OffersScreen({ staff, onFlowChange }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.offers
  const catalog = useCatalog()
  // null while loading, 'failed', or the list of offers.
  const [offers, setOffers] = useState(null)
  // null (the list), or { key, offer }: the steps, for a new offer or a changed one.
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState(null)
  // The offer whose delete is waiting for "yes", and the one being saved.
  const [confirmingId, setConfirmingId] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const today = getSaudiToday()
  const isEditing = editing !== null

  // While the steps are open the panel hides its bottom bar (more room, and nobody leaves by
  // accident).
  useEffect(() => {
    onFlowChange(isEditing)
    return () => onFlowChange(false)
  }, [isEditing, onFlowChange])

  function reload() {
    return listOffers()
      .then((list) => setOffers(list ?? 'failed'))
      .catch(() => setOffers('failed'))
  }

  useEffect(() => {
    let isCurrent = true
    listOffers()
      .then((list) => isCurrent && setOffers(list ?? 'failed'))
      .catch(() => isCurrent && setOffers('failed'))
    return () => {
      isCurrent = false
    }
  }, [])

  function problem(code) {
    return {
      tone: 'error',
      text: t.admin.errors[code] ?? t.admin.errors.unknown,
    }
  }

  function startNew() {
    const scope = staff.role === 'owner' ? null : [staff.branchId]
    setMessage(null)
    setEditing({ key: 'new', offer: emptyOffer(today, scope) })
  }

  function startEdit(offer) {
    setMessage(null)
    setEditing({ key: offer.id, offer })
  }

  // The steps saved: back to the list, which loads again.
  function handleSaved(done) {
    setEditing(null)
    setMessage(done)
    reload()
  }

  // Pause or resume. "Undo" does the opposite.
  async function setActive(offer, isActive) {
    setBusyId(offer.id)
    setMessage(null)
    const result = await saveOffer(cleanOffer({ ...offer, active: isActive }))
    setBusyId(null)
    if (!result.ok) {
      setMessage(problem(result.code))
      return
    }
    setMessage({
      tone: 'done',
      text: fillIn(isActive ? texts.resumed : texts.paused, {
        title: offer.titleAr,
      }),
      action: {
        label: texts.undo,
        onClick: () => setActive(offer, !isActive),
      },
    })
    reload()
  }

  // Delete, and "Undo" makes the offer again with the same texts, days, picture and products
  // (it gets a new id).
  async function remove(offer) {
    setBusyId(offer.id)
    setConfirmingId(null)
    const result = await deleteOffer(offer.id)
    setBusyId(null)
    if (!result.ok) {
      setMessage(problem(result.code))
      return
    }
    setMessage({
      tone: 'done',
      text: fillIn(texts.deleted, { title: offer.titleAr }),
      action: {
        label: texts.undo,
        onClick: async () => {
          const again = await saveOffer(cleanOffer({ ...offer, id: null }))
          if (!again.ok) {
            setMessage(problem(again.code))
            return
          }
          setMessage({
            tone: 'done',
            text: fillIn(texts.restored, { title: offer.titleAr }),
          })
          reload()
        },
      },
    })
    reload()
  }

  const branchesText = (offer) =>
    offer.branchIds
      ? offer.branchIds
          .map((id) =>
            localize(
              store.branches.find((branch) => branch.id === id) ?? {},
              'district',
            ),
          )
          .join('، ')
      : texts.allBranches

  return (
    <main
      className={`mx-auto max-w-4xl space-y-5 px-4 pt-6 ${isEditing ? 'pb-4' : 'pb-16'}`}
    >
      <h1 className="text-2xl font-bold">{texts.title}</h1>

      {editing ? (
        <OfferWizard
          key={editing.key}
          initial={editing.offer}
          staff={staff}
          catalog={catalog}
          onSaved={handleSaved}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <>
          <p className="text-muted">{texts.intro}</p>
          <button
            type="button"
            onClick={startNew}
            className={`${BUTTON_MAIN} min-h-12 px-6 text-lg font-bold`}
          >
            <PlusIcon className="size-6" />
            {texts.new}
          </button>
          <MessageArea message={message} />
          {offers === null && <p>{t.admin.loading}</p>}
          {offers === 'failed' && (
            <p role="alert" className="font-bold">
              {texts.loadFailed}
            </p>
          )}
          {Array.isArray(offers) && offers.length === 0 && (
            <div className="space-y-3 rounded-2xl border border-dashed border-line p-6 text-center">
              <TagIcon className="mx-auto size-10 text-main-ink" />
              <p className="text-lg font-bold">{texts.emptyTitle}</p>
              <p className="text-muted">{texts.empty}</p>
            </div>
          )}
          {Array.isArray(offers) && offers.length > 0 && (
            <ul aria-label={texts.listLabel} className="space-y-3">
              {sortOffersForPanel(offers, today).map((offer) => {
                const isBusy = busyId === offer.id
                const lockReason = offerLockReason(staff, offer)
                return (
                  <li key={offer.id} className={CARD_LOOK}>
                    <div className="flex items-start gap-3">
                      {offer.image && (
                        <Photo
                          src={getOfferImageUrl(offer.image)}
                          alt=""
                          width={128}
                          height={72}
                          className="aspect-video w-24 shrink-0 rounded-lg object-cover"
                          fallback={null}
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <h2 className="text-lg font-bold">
                          <bdi>{offer.titleAr}</bdi>
                        </h2>
                        <OfferStatusBadge offer={offer} today={today} />
                      </div>
                    </div>
                    <p className="text-sm text-muted">
                      {fillIn(texts.dates, {
                        from: formatDate(offer.startsOn, t.dateLocale),
                        to: formatDate(offer.endsOn, t.dateLocale),
                      })}
                      <br />
                      {fillIn(texts.for, { branches: branchesText(offer) })}
                      {' · '}
                      {fillIn(texts.products, { count: offer.items.length })}
                      {offer.createdByName && (
                        <>
                          <br />
                          {fillIn(texts.madeBy, {
                            name: offer.createdByName,
                          })}
                        </>
                      )}
                    </p>
                    {lockReason === null ? (
                      <>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(offer)}
                            disabled={isBusy}
                            aria-label={fillIn(texts.editLabel, {
                              title: offer.titleAr,
                            })}
                            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
                          >
                            {texts.edit}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActive(offer, !offer.active)}
                            disabled={isBusy}
                            aria-label={fillIn(
                              offer.active
                                ? texts.pauseLabel
                                : texts.resumeLabel,
                              { title: offer.titleAr },
                            )}
                            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
                          >
                            {offer.active ? texts.pause : texts.resume}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingId(offer.id)}
                            disabled={isBusy}
                            aria-label={fillIn(texts.deleteLabel, {
                              title: offer.titleAr,
                            })}
                            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
                          >
                            {texts.delete}
                          </button>
                        </div>
                        {confirmingId === offer.id && (
                          <div
                            role="alertdialog"
                            aria-label={fillIn(texts.confirmDelete, {
                              title: offer.titleAr,
                            })}
                            className="space-y-3 rounded-xl border border-line bg-canvas p-3"
                          >
                            <p className="font-bold">
                              {fillIn(texts.confirmDelete, {
                                title: offer.titleAr,
                              })}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => remove(offer)}
                                className={`${BUTTON_MAIN} min-h-11 px-5`}
                              >
                                {texts.confirmYes}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmingId(null)}
                                className={`${BUTTON_OUTLINE} min-h-11 px-5`}
                              >
                                {texts.confirmNo}
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="flex items-center gap-2 text-sm font-bold">
                        <LockIcon className="size-5 shrink-0 text-main-ink" />
                        {lockReason === 'owner'
                          ? texts.readOnlyOwner
                          : texts.readOnly}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </main>
  )
}

export default OffersScreen
