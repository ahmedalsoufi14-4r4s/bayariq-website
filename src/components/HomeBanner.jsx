import { useEffect, useState } from 'react'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { categoryHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import { useProducts } from '../products/ProductsContext.js'
import { useDelivery } from '../settings/SettingsContext.js'
import Link from '../router/Link.jsx'
import Circle from './Circle.jsx'
import { PauseIcon, PlayIcon, TruckIcon } from './Icons.jsx'
import Photo from './Photo.jsx'
import ProductDrawing from './ProductDrawing.jsx'
import ProductImage from './ProductImage.jsx'
import { BUTTON_ACCENT, BUTTON_ON_MAIN } from './styles.js'
import { useMediaQuery } from './useMediaQuery.js'
import WaveDivider from './WaveDivider.jsx'

// How long each slide shows before the next one, while the banner plays.
const SLIDE_MS = 6000

const SLIDES = ['delivery', 'attara', 'featured']

// The banner's glows: red ones and dark green shades, each on its own path. They make the green
// a little darker, never lighter, so the white text stays AA (index.css). The banner is the one
// place of the shop whose background moves.
const BANNER_CIRCLES = [
  {
    color: '--hero-circle-accent',
    size: '30rem',
    top: '-12rem',
    start: '55%',
    x: '24rem',
    y: '12rem',
    xTime: '5s',
    yTime: '4s',
    grow: true,
  },
  {
    color: '--hero-circle-shade',
    size: '32rem',
    top: '-2rem',
    start: '-12rem',
    x: '28rem',
    y: '10rem',
    xTime: '6s',
    yTime: '4.5s',
    grow: true,
  },
  {
    color: '--hero-circle-shade',
    size: '22rem',
    top: '40%',
    start: '70%',
    x: '20rem',
    y: '8rem',
    xTime: '4.5s',
    yTime: '5.5s',
  },
  {
    color: '--hero-circle-accent',
    size: '16rem',
    top: '55%',
    start: '10%',
    x: '18rem',
    y: '9rem',
    xTime: '5.5s',
    yTime: '4.2s',
  },
]

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Depth behind the text: the glows and a faint pattern of eight-pointed stars (two overlapping
// squares, in a darker green) that slowly slides (stars-pan in index.css). mask-b-from-60% fades
// it all out toward the bottom, so it meets the wave under the banner without a hard edge.
function BannerBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 mask-b-from-60%"
    >
      {BANNER_CIRCLES.map((circle) => (
        <Circle key={`${circle.top} ${circle.start}`} {...circle} />
      ))}
      <svg className="stars-pan absolute -top-12 -left-12 h-[calc(100%+3rem)] w-[calc(100%+3rem)] text-black opacity-15">
        <defs>
          <pattern
            id="hero-stars"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M16 16h16v16H16zM24 12.7 35.3 24 24 35.3 12.7 24Z"
              fill="none"
              stroke="currentColor"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#hero-stars)" />
      </svg>
    </div>
  )
}

// A white frame that bobs gently (tile-bob in index.css) and grows a little under the pointer.
function Frame({ delay = 0, className = '', children }) {
  return (
    <div
      style={{ animationDelay: `${delay}s` }}
      className={`tile-bob group overflow-hidden rounded-2xl bg-on-main p-1 shadow-xl shadow-black/20 transition-[scale] duration-300 ease-out motion-safe:hover:scale-104 ${className}`}
    >
      <div className="overflow-hidden rounded-xl">{children}</div>
    </div>
  )
}

// The picture of each slide. Every one is drawn or loaded at once (eager), and a photo that
// cannot load leaves the drawing in its place, so a frame is never empty.
function SlideVisual({ slide }) {
  const { t } = useLanguage()
  const { featured } = useProducts()

  if (slide === 'delivery') {
    return (
      <Frame>
        <Photo
          src="images/al-mahamid-storefront.webp"
          alt={t.photos.storefront}
          width={1080}
          height={350}
          loading="eager"
          fetchPriority="high"
          className="h-auto w-full"
          fallback={
            <div className="flex aspect-[1080/350] items-center justify-center bg-main-soft text-main-ink">
              <TruckIcon className="size-16" />
            </div>
          }
        />
      </Frame>
    )
  }
  if (slide === 'attara') {
    return (
      <Frame className="mx-auto w-40 sm:w-56">
        <div className="bg-surface p-3 text-main-ink">
          <ProductDrawing
            name="mortar"
            className="mx-auto aspect-square w-full"
          />
        </div>
      </Frame>
    )
  }
  // Three featured products of the chosen branch: the ones with a photo first, then the drawings
  // of the others, so the slide is never three empty frames (most featured products have no
  // photo yet, NEEDS_FROM_AHMED.md).
  const shown = [
    ...featured.filter((product) => product.image),
    ...featured.filter((product) => !product.image),
  ].slice(0, 3)
  return (
    <div className="grid grid-cols-3 gap-3">
      {shown.map((product, index) => (
        <Frame key={product.id} delay={index * -0.8}>
          <ProductImage product={product} small />
        </Frame>
      ))}
    </div>
  )
}

// The home page's banner on a green band: three slides (delivery, the Attara category and the
// featured products) that change every 6 seconds. It pauses while the pointer or the keyboard
// focus is on it, and the pause button stops it for good (people need time to read). With less
// motion it never plays by itself. The hidden slides are "inert": not read and not reachable
// with Tab. All slides sit in the same grid cell, so the banner is as tall as the tallest one.
// The titles and texts keep room for a fixed number of lines (min-h in lh, the height of one
// line), so the banner keeps its height when the web font arrives and the words wrap anew.
// The page's h1 is the store's name, above the slides.
// On phones (below sm, 640px) the banner is short, so the category tiles start on the first
// screen: no pictures (they are not even loaded there, and index.html preloads the storefront
// only from 640px), the store's name only for screen readers (the header shows it right above),
// less room around the text, and no "choose your branch" button (the branch bar right above
// does the same, and in English the two buttons would need two lines). From sm up nothing
// changes.
function HomeBanner({ onBrowse }) {
  const { t, localize } = useLanguage()
  const { openChooser } = useBranchChoice()
  const [index, setIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(() => !prefersReducedMotion())
  const [isHeld, setIsHeld] = useState(false)
  const texts = t.banner
  const { zones, freeFrom } = useDelivery()
  const isMoving = isPlaying && !isHeld
  const showPictures = useMediaQuery('(min-width: 640px)')

  useEffect(() => {
    if (!isMoving) return
    const timer = setInterval(
      () => setIndex((current) => (current + 1) % SLIDES.length),
      SLIDE_MS,
    )
    return () => clearInterval(timer)
  }, [isMoving])

  // The banner holds still while focus is anywhere inside it (relatedTarget is where focus goes).
  function handleBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setIsHeld(false)
  }

  const actions = {
    delivery: (
      <>
        <Link
          to="#/delivery"
          className={`${BUTTON_ACCENT} px-6 py-3 ring-2 ring-on-main`}
        >
          {texts.delivery.cta}
        </Link>
        <button
          type="button"
          onClick={openChooser}
          className={`${BUTTON_ON_MAIN} px-5 py-3 max-sm:hidden`}
        >
          {texts.delivery.secondary}
        </button>
      </>
    ),
    attara: (
      <Link
        to={categoryHash('spices')}
        className={`${BUTTON_ACCENT} px-6 py-3 ring-2 ring-on-main`}
      >
        {texts.attara.cta}
      </Link>
    ),
    featured: (
      <button
        type="button"
        onClick={onBrowse}
        className={`${BUTTON_ACCENT} px-6 py-3 ring-2 ring-on-main`}
      >
        {texts.featured.cta}
      </button>
    ),
  }

  return (
    <>
      {/* isolate starts a new layer stack, so -z-10 puts the backdrop behind the text but not
          behind the page. */}
      <section
        id="home"
        aria-roledescription={texts.roledescription}
        aria-label={texts.label}
        onMouseEnter={() => setIsHeld(true)}
        onMouseLeave={() => setIsHeld(false)}
        onFocus={() => setIsHeld(true)}
        onBlur={handleBlur}
        className="surface-main relative isolate overflow-hidden"
      >
        <BannerBackdrop />

        <div className="mx-auto max-w-6xl px-4 pt-5 pb-10 sm:pt-8 sm:pb-14 lg:pt-12 lg:pb-16">
          <h1
            tabIndex={-1}
            className="text-sm font-bold outline-none max-sm:sr-only md:text-base"
          >
            {localize(store, 'name')}
          </h1>

          {/* aria-live reads a new slide when the visitor changes it, not while it plays. */}
          <div aria-live={isMoving ? 'off' : 'polite'} className="grid sm:mt-3">
            {SLIDES.map((slide, slideIndex) => {
              const isActive = slideIndex === index
              return (
                <div
                  key={slide}
                  role="group"
                  aria-roledescription={texts.slide}
                  aria-label={fillIn(texts.position, {
                    current: slideIndex + 1,
                    total: SLIDES.length,
                  })}
                  inert={!isActive}
                  className={`col-start-1 row-start-1 grid content-start items-center gap-6 transition-[opacity,translate,visibility] duration-500 ease-out lg:grid-cols-[1fr_26rem] lg:gap-10 ${isActive ? 'visible opacity-100' : 'invisible translate-y-3 opacity-0'}`}
                >
                  <div>
                    <h2 className="line-clamp-2 min-h-[1lh] max-w-xl text-2xl leading-snug font-bold sm:min-h-[2lh] md:text-4xl lg:min-h-[1lh]">
                      {texts[slide].title}
                    </h2>
                    <p className="mt-3 line-clamp-4 min-h-[3lh] max-w-xl text-on-main md:text-lg">
                      {fillIn(texts[slide].text, {
                        fee: Math.min(...zones.map((zone) => zone.fee)),
                        free: freeFrom,
                      })}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3 sm:mt-6">
                      {actions[slide]}
                    </div>
                  </div>
                  {showPictures && <SlideVisual slide={slide} />}
                </div>
              )
            })}
          </div>

          {/* The dots choose a slide; the button stops or starts the changing. */}
          <div className="mt-3 flex items-center gap-1 sm:mt-6">
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              aria-label={isPlaying ? texts.pause : texts.play}
              className="group flex size-11 items-center justify-center rounded-full transition duration-150 ease-out hover:bg-main-hover motion-safe:active:scale-90"
            >
              {isPlaying ? (
                <PauseIcon className="size-5" />
              ) : (
                <PlayIcon className="size-5 rtl:-scale-x-100" />
              )}
            </button>
            {SLIDES.map((slide, slideIndex) => (
              <button
                key={slide}
                type="button"
                onClick={() => setIndex(slideIndex)}
                aria-label={fillIn(texts.goTo, {
                  current: slideIndex + 1,
                  total: SLIDES.length,
                })}
                aria-current={slideIndex === index ? 'true' : undefined}
                className="group flex size-11 items-center justify-center"
              >
                <span
                  className={`block h-2.5 rounded-full transition-[width,background-color] duration-300 ease-out ${slideIndex === index ? 'w-7 bg-on-main' : 'w-2.5 bg-on-main/50 group-hover:bg-on-main'}`}
                />
              </button>
            ))}
          </div>
        </div>
      </section>
      <WaveDivider flip />
    </>
  )
}

export default HomeBanner
