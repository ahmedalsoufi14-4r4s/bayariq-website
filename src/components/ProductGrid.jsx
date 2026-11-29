import ProductCard from './ProductCard.jsx'
import { reveal } from './reveal.js'

// The product cards of a page in a grid: two columns on phones, up to five on wide screens.
// Cards fade in as they scroll into view; cards that arrive together start one after another
// (see reveal.js). The first 4 cards are on screen at once, so their photos load right away.
const EAGER_COUNT = 4

function ProductGrid({ products }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {products.map((product, index) => (
        <li key={product.id} ref={reveal} className="reveal">
          <ProductCard product={product} eager={index < EAGER_COUNT} />
        </li>
      ))}
    </ul>
  )
}

export default ProductGrid
