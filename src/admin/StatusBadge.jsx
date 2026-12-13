import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  StoreIcon,
  TruckIcon,
} from '../components/Icons.jsx'
import { useLanguage } from '../i18n/LanguageContext.js'

// Each status has an icon and a word, so its color never carries the meaning alone. Red (the
// accent) only for "new" and "delivery_failed": the orders waiting for someone at the branch.
const LOOKS = {
  new: { Icon: AlertIcon, className: 'bg-accent text-on-accent' },
  preparing: { Icon: ClockIcon, className: 'bg-main-soft text-main-ink' },
  out_for_delivery: {
    Icon: TruckIcon,
    className: 'bg-main-soft text-main-ink',
  },
  ready_for_pickup: {
    Icon: StoreIcon,
    className: 'bg-main-soft text-main-ink',
  },
  delivered: {
    Icon: CheckIcon,
    className: 'bg-canvas text-ink ring-1 ring-line',
  },
  picked_up: {
    Icon: CheckIcon,
    className: 'bg-canvas text-ink ring-1 ring-line',
  },
  cancelled: {
    Icon: CloseIcon,
    className: 'bg-canvas text-muted ring-1 ring-line',
  },
  delivery_failed: { Icon: AlertIcon, className: 'bg-accent text-on-accent' },
}

function StatusBadge({ status }) {
  const { t } = useLanguage()
  const { Icon, className } = LOOKS[status] ?? LOOKS.new
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold whitespace-nowrap ${className}`}
    >
      <Icon className="size-4 shrink-0" />
      {t.admin.status[status]}
    </span>
  )
}

export default StatusBadge
