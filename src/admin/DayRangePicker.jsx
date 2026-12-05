import { useMemo, useState } from 'react'
import { ChevronIcon } from '../components/Icons.jsx'
import { BUTTON_OUTLINE, ICON_BUTTON } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  addDays,
  addMonths,
  countDays,
  endOfMonth,
  endOfWeek,
  monthGrid,
} from '../lib/calendar.js'
import { fillIn } from '../lib/text.js'

// A day as the calendar's buttons and the summary say it ("Saturday 5 December"), in the page's
// language, Gregorian, Western digits. The day is read in UTC, so the computer's time zone never
// shifts it.
function dayFormatter(locale, options) {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
}

function asDate(isoDay) {
  return new Date(`${isoDay}T00:00:00Z`)
}

// Chooses the first and last day of an offer on a month calendar, the way a phone's calendar
// works: tap the first day, then the last day (or tap one of the shortcuts: today only, until the
// end of the week, until the end of the month). The days before today cannot be chosen.
//   startsOn, endsOn: "2026-12-05" texts (the last day counts)
//   today:            today's Saudi date
//   onChange(startsOn, endsOn)
function DayRangePicker({ startsOn, endsOn, today, onChange }) {
  const { t } = useLanguage()
  const texts = t.admin.calendar
  // The month on show (its first day), and whether the next tap chooses the last day.
  const [month, setMonth] = useState(() => addMonths(startsOn, 0))
  const [isPickingEnd, setIsPickingEnd] = useState(false)

  const monthName = dayFormatter(t.dateLocale, {
    month: 'long',
    year: 'numeric',
  })
  const fullDay = dayFormatter(t.dateLocale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const weekdays = useMemo(() => {
    const names = dayFormatter(t.dateLocale, { weekday: 'short' })
    // 2026-12-06 is a Sunday: the week starts there.
    return Array.from({ length: 7 }, (_, index) =>
      names.format(asDate(addDays('2026-12-06', index))),
    )
  }, [t.dateLocale])
  const weeks = monthGrid(month)

  // Going back is only for looking at the month of an offer that already started.
  const firstMonth = addMonths(startsOn < today ? startsOn : today, 0)

  function choose(day) {
    if (!isPickingEnd || day < startsOn) {
      onChange(day, day)
      setIsPickingEnd(true)
    } else {
      onChange(startsOn, day)
      setIsPickingEnd(false)
    }
  }

  function applyShortcut(lastDay) {
    onChange(today, lastDay)
    setMonth(addMonths(today, 0))
    setIsPickingEnd(false)
  }

  // The week ends on Saturday. On a Saturday itself "until the end of the week" would only repeat
  // "today only", so it means the Saturday after.
  const weekEnd =
    endOfWeek(today) === today ? addDays(today, 7) : endOfWeek(today)
  const shortcuts = [
    ['todayOnly', today],
    ['endOfWeek', weekEnd],
    ['endOfMonth', endOfMonth(today)],
  ]
  const isOneDay = startsOn === endsOn
  const summary = isOneDay
    ? fillIn(texts.oneDay, { day: fullDay.format(asDate(startsOn)) })
    : fillIn(texts.range, {
        from: fullDay.format(asDate(startsOn)),
        to: fullDay.format(asDate(endsOn)),
        count: countDays(startsOn, endsOn),
      })

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label={texts.shortcuts}
      >
        {shortcuts.map(([name, lastDay]) => {
          const isOn = startsOn === today && endsOn === lastDay
          return (
            <button
              key={name}
              type="button"
              onClick={() => applyShortcut(lastDay)}
              aria-pressed={isOn}
              className={`${BUTTON_OUTLINE} min-h-11 px-4 ${isOn ? 'bg-main-soft ring-2 ring-main-ink' : ''}`}
            >
              {texts[name]}
            </button>
          )
        })}
      </div>

      {/* On a phone the calendar reaches into the card's padding, so each of the seven days is 44 px wide. */}
      <div className="-mx-3 rounded-2xl border border-line bg-surface px-0 py-3 sm:mx-0 sm:p-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, -1))}
            disabled={month <= firstMonth}
            aria-label={texts.previousMonth}
            className={`${ICON_BUTTON} hover:not-disabled:bg-main-soft disabled:opacity-40`}
          >
            <ChevronIcon className="size-5 rotate-180" />
          </button>
          <h3 aria-live="polite" className="text-lg font-bold">
            {monthName.format(asDate(month))}
          </h3>
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, 1))}
            aria-label={texts.nextMonth}
            className={`${ICON_BUTTON} hover:bg-main-soft`}
          >
            <ChevronIcon className="size-5" />
          </button>
        </div>

        <div role="grid" aria-label={monthName.format(asDate(month))}>
          <div
            role="row"
            className="grid grid-cols-7 text-center text-sm text-muted"
          >
            {weekdays.map((name) => (
              <span key={name} role="columnheader" className="py-1">
                {name}
              </span>
            ))}
          </div>
          {weeks.map((week, weekIndex) => (
            <div
              key={weekIndex}
              role="row"
              className="grid grid-cols-7 gap-y-1"
            >
              {week.map((day, index) => {
                if (day === null) {
                  return <span key={index} role="gridcell" aria-hidden="true" />
                }
                const isFirst = day === startsOn
                const isLast = day === endsOn
                const isInside = day > startsOn && day < endsOn
                const isPast = day < today
                const labels = [fullDay.format(asDate(day))]
                if (day === today) labels.push(texts.today)
                if (isFirst) labels.push(texts.firstDay)
                if (isLast) labels.push(texts.lastDay)
                let look = 'hover:not-disabled:bg-main-soft'
                if (isFirst || isLast) look = 'bg-main font-bold text-on-main'
                else if (isInside) look = 'bg-main-soft font-bold text-main-ink'
                return (
                  <span
                    key={day}
                    role="gridcell"
                    className="flex justify-center"
                  >
                    <button
                      type="button"
                      onClick={() => choose(day)}
                      disabled={isPast}
                      aria-label={labels.join('، ')}
                      aria-pressed={isFirst || isLast || isInside}
                      className={`relative size-11 rounded-full transition duration-150 ease-out disabled:cursor-not-allowed disabled:text-muted disabled:opacity-40 motion-safe:active:not-disabled:scale-90 ${look} ${day === today ? 'ring-2 ring-main-ink ring-offset-1' : ''}`}
                    >
                      {Number(day.slice(8))}
                    </button>
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <p
        role="status"
        className="rounded-xl bg-main-soft px-4 py-3 font-bold text-main-ink"
      >
        {summary}
      </p>
      <p className="text-sm text-muted">
        {isPickingEnd ? texts.pickLast : texts.help}
      </p>
    </div>
  )
}

export default DayRangePicker
