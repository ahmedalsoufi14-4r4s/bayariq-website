import { useCart } from '../cart/CartContext.js'
import categories from '../data/categories.json'
import offers from '../data/offers.json'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { buildAnswer, getQuestionLabel } from '../lib/chatAnswers.js'
import { formatPrice } from '../lib/price.js'
import { productHash } from '../lib/routes.js'
import { useProducts } from '../products/ProductsContext.js'
import {
  CartIcon,
  CategoryIcon,
  ChatIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
} from './Icons.jsx'
import Photo from './Photo.jsx'
import ProductName from './ProductName.jsx'
import Link from '../router/Link.jsx'
import { BUTTON_MAIN, BUTTON_OUTLINE, CARD } from './styles.js'

// Messages grow in from a little below (pop-in in index.css).
const POP_IN = 'motion-safe:animate-pop-in'

// A quick question to tap: green text and outline on white. Like the other buttons it lifts
// under the pointer and shrinks a little while pressed. min-h-11 makes it 44px for fingers.
const CHIP =
  'min-h-11 rounded-full border border-main-ink/30 bg-surface px-4 text-sm text-main-ink transition duration-150 ease-out hover:border-main-ink hover:bg-main-soft motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-95'

// The icon on each kind of link in an answer (see chatAnswers.js).
const LINK_ICONS = { whatsapp: ChatIcon, call: PhoneIcon, map: MapPinIcon }

// Three dots that hop one after another while the helper "types" (typing in index.css).
// Screen readers skip them and read the answer when it comes.
function TypingDots() {
  return (
    <div
      aria-hidden="true"
      className={`flex w-fit gap-1.5 rounded-2xl rounded-es-sm bg-surface px-4 py-4 shadow-sm ring-1 ring-line ${POP_IN}`}
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: `${delay}ms` }}
          className="size-2 rounded-full bg-muted motion-safe:animate-typing"
        />
      ))}
    </div>
  )
}

// A product the helper found, with its photo (or its category icon), its name linking to its
// page, and its own green Add to cart button (like on the product cards). It is a card, so it lifts and glows under the pointer or
// a tap, and its picture hops.
function ChatProduct({ product }) {
  const { t } = useLanguage()
  const { add, getQuantity } = useCart()
  const quantity = getQuantity(product.id)
  const category = categories.find((item) => item.id === product.category)

  return (
    <li className={`${CARD} flex flex-wrap items-center gap-x-3 gap-y-2 p-3`}>
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-main-soft text-main-ink motion-safe:card-active:animate-hop">
        <Photo
          src={product.image}
          alt={product.name}
          width={400}
          height={400}
          className="size-full object-contain"
          fallback={<CategoryIcon name={category?.icon} className="size-6" />}
        />
      </span>
      {/* min-w-40 keeps room for long names: the button then moves to its own line. */}
      <div className="min-w-40 flex-1">
        <p className="font-bold">
          <Link
            to={productHash(product)}
            className="underline-offset-4 hover:underline"
          >
            <ProductName product={product} />
          </Link>
        </p>
        <p className="text-sm text-muted">
          {t.products.units[product.unit]} ·{' '}
          {product.price === null
            ? t.products.priceOnRequest
            : formatPrice(product.price, t.currency)}
        </p>
        {/* A new key makes React draw a new line, so it slides in again on every change. */}
        {quantity > 0 && (
          <p
            key={quantity}
            className="text-sm font-bold text-main-ink motion-safe:animate-appear"
          >
            {t.cart.inCart} {quantity}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => add(product)}
        aria-label={`${t.cart.add}: ${product.name}`}
        className={`${BUTTON_MAIN} min-h-11 grow px-3 text-sm`}
      >
        <PlusIcon className="size-4" />
        {t.cart.add}
      </button>
    </li>
  )
}

// One message in the chat. The visitor's sit on the end side in green, the helper's on the
// start side in white. Both are cards (card in index.css): they lift, tilt and glow a little
// under the pointer or a tap, like every box on the page. The answer is built here, on every render, from the question
// (chatAnswers.js), so the whole conversation follows the language switch.
// The hidden "أنت:" / "مساعد بيارق:" tells screen reader users who is speaking.
function ChatMessage({ message, isTyping, onAsk }) {
  const { t, language } = useLanguage()
  const { products } = useProducts()
  const context = { store, offers, products, t, language, now: new Date() }

  if (message.from === 'visitor') {
    return (
      <div className={`flex justify-end ${POP_IN}`}>
        <p className="card max-w-[85%] rounded-2xl rounded-ee-sm bg-main px-4 py-2 text-on-main">
          <span className="sr-only">{t.chat.you}: </span>
          {message.text ?? getQuestionLabel(message.question, context)}
        </p>
      </div>
    )
  }

  if (isTyping) return <TypingDots />

  const answer = buildAnswer(message.question, context)
  const hasButtons = answer.links?.length > 0 || answer.showCart

  return (
    <div className={`flex flex-col items-start gap-2 ${POP_IN}`}>
      <div className={`${CARD} max-w-[90%] rounded-es-sm px-4 py-3`}>
        <span className="sr-only">{t.chat.title}: </span>
        <p>{answer.text}</p>
        {answer.list && (
          <ul className="mt-2 list-disc space-y-1 ps-5">
            {answer.list.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        )}
        {answer.steps && (
          <ol className="mt-2 list-decimal space-y-1 ps-5">
            {answer.steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        )}
        {answer.note && (
          <p className="mt-2 text-sm text-muted">{answer.note}</p>
        )}
      </div>

      {answer.products && (
        <ul className="w-full space-y-2">
          {answer.products.map((product) => (
            <ChatProduct key={product.id} product={product} />
          ))}
        </ul>
      )}

      {hasButtons && (
        <div className="flex flex-wrap gap-2">
          {answer.links?.map((link) => {
            const LinkIcon = LINK_ICONS[link.type]
            // A call stays in this tab; WhatsApp and Google Maps open in a new one.
            const newTab = link.type !== 'call'
            return (
              <a
                key={link.href}
                href={link.href}
                target={newTab ? '_blank' : undefined}
                rel={newTab ? 'noopener noreferrer' : undefined}
                className={`${BUTTON_MAIN} min-h-11 px-4 text-sm`}
              >
                <LinkIcon className="size-5" />
                {link.label}
              </a>
            )
          })}
          {answer.showCart && (
            <Link
              to="#/cart"
              className={`${BUTTON_OUTLINE} min-h-11 px-4 text-sm`}
            >
              <CartIcon className="size-5" />
              {t.chat.openCart}
            </Link>
          )}
        </div>
      )}

      {answer.chips && (
        <div
          role="group"
          aria-label={t.chat.suggestions}
          className="flex flex-wrap gap-2"
        >
          {answer.chips.map((chip) => (
            <button
              key={`${chip.topic} ${chip.branchId ?? ''}`}
              type="button"
              onClick={() => onAsk(chip)}
              className={CHIP}
            >
              {getQuestionLabel(chip, context)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default ChatMessage
