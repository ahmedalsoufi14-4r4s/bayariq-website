// Days for the calendar of the panel and for the shop's offer dates. A day is a text like
// "2026-12-05" (year-month-day), which sorts like a date, so plain comparison works. All the
// arithmetic is in UTC, so a daylight-saving change or the computer's time zone cannot move a day.
// The week runs from Sunday to Saturday.

function toParts(isoDay) {
  const [year, month, day] = isoDay.split('-').map(Number)
  return { year, month, day }
}

function fromDate(date) {
  return date.toISOString().slice(0, 10)
}

function toDate(isoDay) {
  const { year, month, day } = toParts(isoDay)
  return new Date(Date.UTC(year, month - 1, day))
}

// "2026-12-05" and 7 -> "2026-12-12".
export function addDays(isoDay, days) {
  const { year, month, day } = toParts(isoDay)
  return fromDate(new Date(Date.UTC(year, month - 1, day + days)))
}

// 0 for Sunday … 6 for Saturday.
export function weekdayOf(isoDay) {
  return toDate(isoDay).getUTCDay()
}

// The Saturday that ends the week of this day (the day itself when it is a Saturday).
export function endOfWeek(isoDay) {
  return addDays(isoDay, 6 - weekdayOf(isoDay))
}

// The last day of this day's month: "2026-12-05" -> "2026-12-31".
export function endOfMonth(isoDay) {
  const { year, month } = toParts(isoDay)
  return fromDate(new Date(Date.UTC(year, month, 0)))
}

// The first day of this day's month, moved by a number of months: ("2026-12-05", 1) -> "2027-01-01".
export function addMonths(isoDay, months) {
  const { year, month } = toParts(isoDay)
  return fromDate(new Date(Date.UTC(year, month - 1 + months, 1)))
}

// How many days a range has, both ends counted: "2026-12-05" to "2026-12-05" is 1.
export function countDays(firstDay, lastDay) {
  return Math.round((toDate(lastDay) - toDate(firstDay)) / 86_400_000) + 1
}

// The month of `isoDay` as weeks of 7 cells, Sunday first: a day, or null before the 1st and
// after the last day. "2026-12-05" gives 5 weeks (Dec 2026 starts on a Tuesday).
export function monthGrid(isoDay) {
  const first = addMonths(isoDay, 0)
  const last = endOfMonth(isoDay)
  const cells = Array(weekdayOf(first)).fill(null)
  for (let day = first; day <= last; day = addDays(day, 1)) cells.push(day)
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, week) =>
    cells.slice(week * 7, week * 7 + 7),
  )
}

// Today's date in Saudi Arabia as "YYYY-MM-DD" (the day an offer starts and ends there, as in
// get_public_settings), whatever time zone the computer is set to. The "en-CA" form is
// year-month-day.
export function getSaudiToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh',
  }).format(now)
}
