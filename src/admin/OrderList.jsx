import { AlertIcon } from '../components/Icons.jsx'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { driverWarning } from '../lib/driverSteps.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import { formatDateTime } from './format.js'
import StatusBadge from './StatusBadge.jsx'

// The orders as a table from md up and as cards on phones (only one of the two shows). Each order
// opens its details: the number is a button, and the whole row or card reacts and opens it too.
// showBranch: owners see every branch, so the branch gets a column. drivers: the branches'
// drivers, for the "No driver" mark on a delivery no driver will see (null while unknown).
function OrderList({ orders, showBranch, drivers = null, onOpen }) {
  const { t, localize } = useLanguage()
  // An icon and words, never colour alone.
  const noDriver = (order) =>
    driverWarning(order, drivers) && (
      <span className="inline-flex items-center gap-1 text-sm font-bold whitespace-nowrap">
        <AlertIcon className="size-4 shrink-0" />
        {t.admin.orders.noDriver}
      </span>
    )
  const columns = t.admin.orders.columns
  const branchName = (id) => {
    const branch = store.branches.find((item) => item.id === id)
    return branch ? localize(branch, 'district') : id
  }
  const time = (order) => formatDateTime(order.createdAt, t.dateLocale)
  const total = (order) => formatPrice(order.total, t.currency)
  const label = (order) =>
    fillIn(t.admin.orders.openOrder, { number: order.number })

  return (
    <>
      <table className="hidden w-full overflow-hidden rounded-2xl bg-surface text-start shadow-sm ring-1 ring-line md:table">
        <thead className="bg-main-soft text-sm">
          <tr>
            <th className="px-4 py-3 text-start">{columns.number}</th>
            <th className="px-4 py-3 text-start">{columns.time}</th>
            {showBranch && (
              <th className="px-4 py-3 text-start">{columns.branch}</th>
            )}
            <th className="px-4 py-3 text-start">{columns.customer}</th>
            <th className="px-4 py-3 text-start">{columns.mode}</th>
            <th className="px-4 py-3 text-start">{columns.total}</th>
            <th className="px-4 py-3 text-start">{columns.status}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {orders.map((order) => (
            <tr
              key={order.id}
              onClick={() => onOpen(order)}
              className="cursor-pointer transition duration-150 ease-out hover:bg-main-soft motion-safe:animate-appear"
            >
              <td className="px-4 py-2">
                <button
                  type="button"
                  dir="ltr"
                  aria-label={label(order)}
                  onClick={(event) => {
                    // The row would open it a second time.
                    event.stopPropagation()
                    onOpen(order)
                  }}
                  className="min-h-11 font-bold text-main-ink underline-offset-4 hover:underline"
                >
                  {order.number}
                </button>
              </td>
              <td className="px-4 py-2 text-sm">{time(order)}</td>
              {showBranch && (
                <td className="px-4 py-2">{branchName(order.branchId)}</td>
              )}
              <td className="px-4 py-2">{order.customerName}</td>
              <td className="px-4 py-2">{t.admin.mode[order.mode]}</td>
              <td className="px-4 py-2 font-bold">{total(order)}</td>
              <td className="space-y-1 px-4 py-2">
                <StatusBadge status={order.status} />
                {noDriver(order)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="space-y-3 md:hidden">
        {orders.map((order) => (
          <li key={order.id} className="motion-safe:animate-appear">
            {/* Its name is everything on the card: number, status, customer, type, time, total. */}
            <button
              type="button"
              onClick={() => onOpen(order)}
              className="w-full space-y-2 rounded-2xl bg-surface p-4 text-start shadow-sm ring-1 ring-line transition duration-150 ease-out hover:ring-main-ink motion-safe:active:scale-98"
            >
              <span className="flex items-center justify-between gap-3">
                <span dir="ltr" className="font-bold text-main-ink">
                  {order.number}
                </span>
                <StatusBadge status={order.status} />
              </span>
              <span className="flex flex-wrap justify-between gap-x-3 text-sm">
                <span>{order.customerName}</span>
                <span className="text-muted">
                  {t.admin.mode[order.mode]}
                  {showBranch && ` · ${branchName(order.branchId)}`}
                </span>
              </span>
              <span className="flex justify-between gap-3 text-sm">
                <span className="text-muted">{time(order)}</span>
                <span className="font-bold">{total(order)}</span>
              </span>
              {noDriver(order)}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

export default OrderList
