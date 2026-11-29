import ProductCard from './ProductCard.jsx'

// Product cards side by side in one row that scrolls sideways, like the shelves of a
// supermarket app. snap- makes the scrolling stop with a card at the start edge. The padding
// leaves room for a card to lift under the pointer.
function ProductRow({ products, label }) {
  return (
    <ul
      aria-label={label}
      className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-2 pb-4"
    >
      {products.map((product) => (
        <li key={product.id} className="w-40 shrink-0 snap-start sm:w-48">
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  )
}

export default ProductRow
