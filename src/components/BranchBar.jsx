import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { useTour } from '../tour/TourContext.js'
import { HelpIcon, MapPinIcon, StoreIcon, TruckIcon } from './Icons.jsx'

// A quiet button on the white bar: it lights up under the pointer and shrinks while pressed.
const BAR_BUTTON =
  'group flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm transition duration-150 ease-out hover:bg-main-soft motion-safe:active:scale-97'

// The white bar under the header: how the order arrives and from which branch ("التوصيل من:
// فرع المحاميد"), with a button to change it, the branches page, and Help, which starts the
// tour of the site. It scrolls away with the page, so the sticky header stays small.
function BranchBar() {
  const { t, localize } = useLanguage()
  const { choice, branch, openChooser } = useBranchChoice()
  const { startTour } = useTour()

  const Icon = choice?.method === 'pickup' ? StoreIcon : TruckIcon
  const label = branch
    ? fillIn(t.branchBar[choice.method], {
        branch: fillIn(t.contact.branch, {
          district: localize(branch, 'district'),
        }),
      })
    : t.branchBar.choose

  return (
    <div className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-2 md:px-2">
        <button
          type="button"
          data-tour="branch"
          onClick={openChooser}
          className={`${BAR_BUTTON} min-w-0`}
        >
          <Icon className="size-5 shrink-0 text-main-ink motion-safe:group-hover:animate-hop" />
          <span className="truncate font-bold">{label}</span>
          <span className="shrink-0 text-main-ink underline underline-offset-4">
            {t.branchBar.change}
          </span>
        </button>

        <div className="flex shrink-0 items-center">
          <div className="hidden md:block">
            <Link to="#/branches" className={BAR_BUTTON}>
              <MapPinIcon className="size-5 text-main-ink motion-safe:group-hover:animate-hop" />
              {t.branchBar.branches}
            </Link>
          </div>
          {/* Focus comes back to this button when the tour ends. */}
          <button
            type="button"
            onClick={(event) => startTour(event.currentTarget)}
            className={BAR_BUTTON}
          >
            <HelpIcon className="size-5 text-main-ink motion-safe:group-hover:animate-wiggle" />
            {t.branchBar.help}
          </button>
        </div>
      </div>
    </div>
  )
}

export default BranchBar
