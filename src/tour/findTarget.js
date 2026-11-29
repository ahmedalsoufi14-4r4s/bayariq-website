// The element a tour step points at: the first one on screen that matches the step's selector.
// Some parts exist twice, one for phones and one for wider screens (the cart is in the bottom
// bar on phones and in the header from md up), and the hidden one has no box.
export function findTarget(selector) {
  return [...document.querySelectorAll(selector)].find(
    (element) => element.getClientRects().length > 0,
  )
}
