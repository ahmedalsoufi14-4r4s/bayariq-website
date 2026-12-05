import { useEffect, useRef } from 'react'
import { AlertIcon, CheckIcon } from '../components/Icons.jsx'
import { BUTTON_OUTLINE } from '../components/styles.js'

// Where a screen tells the person what just happened: "saved", "deleted" (with an Undo button),
// or what went wrong and what to do about it. message is null, or
//   { tone: 'done' | 'error', text, action?: { label, onClick } }.
// A message always has an icon and words, never colour alone. The two wrappers stay on the page
// (empty) so a screen reader reads a message when it appears: "status" politely for good news,
// "alert" at once for an error. A new message scrolls into view, because the button that caused
// it may be far from where the message is on a phone.
function MessageArea({ message }) {
  const ref = useRef(null)

  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [message])

  const isError = message?.tone === 'error'
  const Icon = isError ? AlertIcon : CheckIcon
  const body = message && (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3">
      <Icon className="size-6 shrink-0 text-main-ink" />
      <p className="min-w-0 flex-1 font-bold">{message.text}</p>
      {message.action && (
        <button
          type="button"
          onClick={message.action.onClick}
          className={`${BUTTON_OUTLINE} min-h-11 px-5`}
        >
          {message.action.label}
        </button>
      )}
    </div>
  )

  return (
    <div ref={ref} className="scroll-mb-40">
      <div role="status">{!isError && body}</div>
      <div role="alert">{isError && body}</div>
    </div>
  )
}

export default MessageArea
