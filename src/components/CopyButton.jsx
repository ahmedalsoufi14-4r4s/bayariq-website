import { useEffect, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import { CheckIcon, CopyIcon } from './Icons.jsx'
import { BUTTON_OUTLINE } from './styles.js'

// "نسخ الرقم": copies an order number, then says "تم النسخ" for two seconds (read out too).
// navigator.clipboard asks nothing for a copy made by a tap; where it is missing or refused, the
// button says so and the number stays on screen to copy by hand.
function CopyButton({ text, className = '' }) {
  const { t } = useLanguage()
  const texts = t.copyNumber
  // 'idle', 'copied' or 'failed'.
  const [state, setState] = useState('idle')

  useEffect(() => {
    if (state === 'idle') return undefined
    const timer = setTimeout(() => setState('idle'), 2000)
    return () => clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={fillIn(texts.label, { number: text })}
        className={`${BUTTON_OUTLINE} group min-h-11 gap-2 px-4 ${className}`}
      >
        {state === 'copied' ? (
          <CheckIcon className="size-5 text-main-ink motion-safe:animate-pop" />
        ) : (
          <CopyIcon className="size-5 motion-safe:group-hover:animate-wiggle" />
        )}
        {state === 'copied' ? texts.copied : texts.button}
      </button>
      <span role="status" className="sr-only">
        {state === 'copied' && texts.copied}
        {state === 'failed' && texts.failed}
      </span>
      {state === 'failed' && (
        <span className="block text-sm text-muted">{texts.failed}</span>
      )}
    </>
  )
}

export default CopyButton
