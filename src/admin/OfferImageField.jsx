import { useRef, useState } from 'react'
import { PhotoIcon } from '../components/Icons.jsx'
import Photo from '../components/Photo.jsx'
import { BUTTON_OUTLINE } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getOfferImageUrl, uploadOfferImage } from '../lib/backend/admin.js'
import { imageFolder, makeImagePath } from '../lib/offerImage.js'
import MessageArea from './MessageArea.jsx'
import { prepareOfferImage } from './prepareOfferImage.js'

// The picture of an offer: choose one from the phone, and it is made ready here (cut to 16 to 9,
// made smaller, saved again as WebP without the phone's location and other hidden data, see
// prepareOfferImage.js) and uploaded at once, so the preview can show it. `image` is the picture's
// path in storage, or null; onChange(path or null) tells the offer.
function OfferImageField({ staff, image, onChange }) {
  const { t } = useLanguage()
  const texts = t.admin.image
  const inputRef = useRef(null)
  const [isWorking, setIsWorking] = useState(false)
  const [message, setMessage] = useState(null)

  async function handleFile(event) {
    const file = event.target.files[0]
    // Cleared, so choosing the same file again still counts as a change.
    event.target.value = ''
    if (!file) return
    setIsWorking(true)
    setMessage(null)
    try {
      const { blob, extension } = await prepareOfferImage(file)
      const path = makeImagePath(
        imageFolder(staff),
        crypto.randomUUID(),
        extension,
      )
      const result = await uploadOfferImage(path, blob)
      if (!result.ok) {
        setMessage({
          tone: 'error',
          text: t.admin.errors[result.code] ?? t.admin.errors.unknown,
        })
      } else {
        onChange(path)
        setMessage({ tone: 'done', text: texts.ready })
      }
    } catch (error) {
      setMessage({
        tone: 'error',
        text: t.admin.errors[error.code] ?? t.admin.errors.unknown,
      })
    }
    setIsWorking(false)
  }

  return (
    <div className="space-y-3">
      <p className="font-bold">{texts.label}</p>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        tabIndex={-1}
        aria-label={texts.input}
        className="hidden"
      />
      {isWorking ? (
        <div
          role="status"
          className="flex aspect-video max-w-md items-center justify-center rounded-2xl bg-main-soft font-bold text-main-ink motion-safe:animate-pulse"
        >
          {texts.working}
        </div>
      ) : image ? (
        <Photo
          src={getOfferImageUrl(image)}
          alt={texts.alt}
          width={640}
          height={360}
          className="aspect-video w-full max-w-md rounded-2xl object-cover"
          fallback={
            <div className="flex aspect-video max-w-md items-center justify-center rounded-2xl bg-main-soft text-main-ink">
              <PhotoIcon className="size-12" />
            </div>
          }
        />
      ) : (
        <div className="flex aspect-video max-w-md flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line p-4 text-center text-muted">
          <PhotoIcon className="size-10" />
          <p>{texts.none}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => inputRef.current.click()}
          disabled={isWorking}
          className={`${BUTTON_OUTLINE} min-h-11 px-5`}
        >
          <PhotoIcon className="size-5" />
          {image ? texts.change : texts.choose}
        </button>
        {image && !isWorking && (
          <button
            type="button"
            onClick={() => {
              onChange(null)
              setMessage({ tone: 'done', text: texts.removed })
            }}
            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
          >
            {texts.remove}
          </button>
        )}
      </div>
      <p className="text-sm text-muted">{texts.hint}</p>
      <MessageArea message={message} />
    </div>
  )
}

export default OfferImageField
