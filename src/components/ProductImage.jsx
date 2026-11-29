import { getPlaceholderArt } from '../lib/placeholderArt.js'
import Photo from './Photo.jsx'
import ProductDrawing from './ProductDrawing.jsx'

// On a product card (a "group"), the picture grows a little while the pointer is over the card.
const HOVER_ZOOM =
  'transition duration-300 ease-out motion-safe:group-hover:scale-105'

// Shows the product photo, on white. In dark mode it is a little dimmer, so a white tile does
// not glare on the dark page. A product without one, or whose photo fails to load, shows a
// light grey drawing of what its name says it is (a sack for rice, a plain box when the name
// says nothing): quiet and neutral, so it never looks like a photo of something else.
// small (the search suggestions, the chat) leaves out the zoom; eager (the product page and the
// banner) loads the photo right away instead of when it scrolls near.
function ProductImage({
  product,
  className = '',
  small = false,
  eager = false,
}) {
  const zoom = small ? '' : HOVER_ZOOM

  return (
    <div className={`aspect-square overflow-hidden ${className}`}>
      <Photo
        src={product.image}
        alt={product.name}
        width={400}
        height={400}
        loading={eager ? 'eager' : 'lazy'}
        className={`size-full bg-photo-paper object-contain dark:brightness-90 ${zoom}`}
        fallback={
          <div className="flex size-full items-center justify-center bg-placeholder text-muted">
            <ProductDrawing
              name={getPlaceholderArt(product.name)}
              className={`${small ? 'size-3/4' : 'size-1/2'} opacity-70 ${zoom}`}
            />
          </div>
        }
      />
    </div>
  )
}

export default ProductImage
