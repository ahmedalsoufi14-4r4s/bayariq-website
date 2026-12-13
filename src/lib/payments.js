// The payments of delivered orders (order_payments in the database): the day's summary the panel
// shows, the same shape payments_summary gives (supabase/migrations/20261213120000_drivers.sql).
// The in-memory backend of the browser tests (adminMock.js) builds it with summarizePayments; the
// panel adds the branches up with totalOfDay.
import { getSaudiToday } from './calendar.js'

const add = (sum, payment) => Math.round((sum + payment.amount) * 100) / 100

function byMethod(list, method) {
  const chosen = list.filter((payment) => payment.method === method)
  return { count: chosen.length, amount: chosen.reduce(add, 0) }
}

// payments: [{ branchId, method, amount, driverId, recordedAt, handedOverAt, handedOverBy }]
// drivers: [{ userId, name, branchId, deletedAt }]; names: { userId: name } for who handed over.
// date: "2026-12-13" (Saudi date); branchIds: the branches this login sees.
export function summarizePayments({
  payments,
  drivers,
  branchIds,
  date,
  names = {},
}) {
  const dayOf = (iso) => getSaudiToday(new Date(iso))
  return {
    date,
    branches: branchIds.map((branchId) => {
      const ofBranch = payments.filter(
        (payment) => payment.branchId === branchId,
      )
      const ofDay = ofBranch.filter(
        (payment) => dayOf(payment.recordedAt) === date,
      )
      const waitingOf = (driverId) =>
        ofBranch.filter(
          (payment) =>
            payment.driverId === driverId &&
            payment.method === 'cash' &&
            !payment.handedOverAt,
        )
      const handovers = new Map()
      for (const payment of ofBranch) {
        if (!payment.driverId || !payment.handedOverAt) continue
        if (dayOf(payment.handedOverAt) !== date) continue
        const key = `${payment.driverId}|${payment.handedOverBy}|${payment.handedOverAt}`
        const handover = handovers.get(key) ?? {
          driverId: payment.driverId,
          count: 0,
          amount: 0,
          by: names[payment.handedOverBy] ?? null,
          at: payment.handedOverAt,
        }
        handover.count += 1
        handover.amount = add(handover.amount, payment)
        handovers.set(key, handover)
      }
      return {
        branchId,
        cash: byMethod(ofDay, 'cash'),
        card: byMethod(ofDay, 'card'),
        drivers: drivers
          .filter(
            (driver) =>
              driver.branchId === branchId &&
              (!driver.deletedAt || waitingOf(driver.userId).length > 0),
          )
          .map((driver) => ({
            driverId: driver.userId,
            name: driver.name,
            cashOfDay: ofDay
              .filter(
                (payment) =>
                  payment.driverId === driver.userId &&
                  payment.method === 'cash',
              )
              .reduce(add, 0),
            waiting: waitingOf(driver.userId).reduce(add, 0),
            waitingCount: waitingOf(driver.userId).length,
          })),
        handovers: [...handovers.values()].sort((a, b) =>
          a.at.localeCompare(b.at),
        ),
      }
    }),
  }
}

// The day's cash and card of every branch in a summary, added up:
// { cash, card, count, cashCount, cardCount } (amounts, and how many orders).
export function totalOfDay(summary) {
  const total = { cash: 0, card: 0, count: 0, cashCount: 0, cardCount: 0 }
  for (const branch of summary?.branches ?? []) {
    total.cash =
      Math.round((total.cash + Number(branch.cash.amount)) * 100) / 100
    total.card =
      Math.round((total.card + Number(branch.card.amount)) * 100) / 100
    total.cashCount += Number(branch.cash.count)
    total.cardCount += Number(branch.card.count)
  }
  total.count = total.cashCount + total.cardCount
  return total
}

// The drivers' cash that has not reached the branch yet, whatever the day, for "تم التسليم للفرع":
// [{ branchId, driver }] where driver is the summary's { driverId, name, waiting, waitingCount }.
export function cashWaiting(summary) {
  return (summary?.branches ?? []).flatMap((branch) =>
    branch.drivers
      .filter((driver) => Number(driver.waiting) > 0)
      .map((driver) => ({ branchId: branch.branchId, driver })),
  )
}
