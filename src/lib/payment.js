// Paying when the order arrives or is picked up. The rules come from "payment" in store.json:
//   methods      the ways to pay, like ['cash', 'card']
//   changeNotes  the notes a branch can give change for when the customer pays cash, in SAR
// and the fees from "delivery" (see delivery.js).

// The most the customer may pay at the door: the total with the delivery fee. While the fee still
// depends on the distance (fee is null), the highest fee, so a note offered for change is always
// enough.
export function getMostToPay({ total, fee, delivery }) {
  const highestFee = Math.max(...delivery.zones.map((zone) => zone.fee))
  return total + (fee ?? highestFee)
}

// The notes worth asking change for: only those larger than the amount. A note of exactly the
// amount needs no change ("exact amount"), and a smaller one is not enough.
export function getChangeNotes(amount, notes) {
  return notes.filter((note) => note > amount)
}

// The ways to pay in words: "كاش أو شبكة" or "Cash or card". labels are the "payment" texts of
// ar.json or en.json. Intl.ListFormat joins them the way each language writes "or".
export function formatPaymentMethods(methods, labels, language) {
  const list = new Intl.ListFormat(language, { type: 'disjunction' })
  return list.format(methods.map((method) => labels[method]))
}
