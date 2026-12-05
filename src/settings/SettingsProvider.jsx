import { useCallback, useEffect, useMemo, useState } from 'react'
import staticOffers from '../data/offers.json'
import staticStore from '../data/store.json'
import { getPublicSettings, offerImageSrc } from '../lib/backend/index.js'
import { featuredFromSettings } from '../lib/featured.js'
import { offersFromSettings } from '../lib/offers.js'
import { productSettingsFromSettings } from '../lib/productSettings.js'
import { applyPublicSettings } from '../lib/storeSettings.js'
import { SettingsContext } from './SettingsContext.js'

// Keeps what the panel changed: each branch's settings (whether it delivers, its hours, fees,
// minimum order and free-delivery amount), the offers, the featured products of each branch, and
// what the staff decided about products (hidden ones, price review answers).
// The page starts at once with the static files (store.json, offers.json, the default featured
// list); when the database answers, the pages switch to its values, and when it never answers they
// stay as they are. The database is asked once when the page opens, and again after an order was
// refused (refresh), because the page's copy may be out of date by then.
// status is 'loading' until the first answer, then 'ready', or 'failed' when none came.
function SettingsProvider({ children }) {
  const [state, setState] = useState({ settings: null, status: 'loading' })

  const refresh = useCallback(() => {
    getPublicSettings().then((answer) => {
      setState((current) => {
        if (answer) return { settings: answer, status: 'ready' }
        // No answer: keep what an earlier one gave.
        return {
          settings: current.settings,
          status: current.settings ? 'ready' : 'failed',
        }
      })
    })
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const value = useMemo(
    () => ({
      store: applyPublicSettings(staticStore, state.settings),
      offers: offersFromSettings(staticOffers, state.settings, offerImageSrc),
      featured: featuredFromSettings(state.settings),
      productSettings: productSettingsFromSettings(state.settings),
      status: state.status,
      refresh,
    }),
    [state, refresh],
  )
  return <SettingsContext value={value}>{children}</SettingsContext>
}

export default SettingsProvider
