import { BUTTON_MAIN, BUTTON_OUTLINE } from '../components/styles.js'

// A question before something that matters, with "yes" and "no" (the Team screen, the cash
// handed over by a driver).
function Question({ text, yes, no, onYes, onNo }) {
  return (
    <div
      role="alertdialog"
      aria-label={text}
      className="space-y-3 rounded-xl border border-line bg-canvas p-3"
    >
      <p className="font-bold">{text}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          autoFocus
          onClick={onYes}
          className={`${BUTTON_MAIN} min-h-11 px-5`}
        >
          {yes}
        </button>
        <button
          type="button"
          onClick={onNo}
          className={`${BUTTON_OUTLINE} min-h-11 px-5`}
        >
          {no}
        </button>
      </div>
    </div>
  )
}

export default Question
