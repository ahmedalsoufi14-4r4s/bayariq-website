// Dates and times in the panel, in the page's language with Western digits and the Gregorian
// calendar (t.dateLocale: "ar-SA-u-ca-gregory-nu-latn" or "en-GB").

// "5 ديسمبر، 2:30 م" for the list and the history.
export function formatDateTime(isoText, locale) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(isoText))
}
