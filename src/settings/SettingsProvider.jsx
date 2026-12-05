import { useCallback, useEffect, useMemo, useState } from 'react'
import staticStore from '../data/store.json'
import { getPublicSettings } from '../lib/backend/index.js'
import { applyPublicSettings } from '../lib/storeSettings.js'
import { SettingsContext } from './SettingsContext.js'

// Keeps the store's branch settings the panel changed (whether a branch delivers, its hours, fees,
// minimum order and free-delivery amount). The page starts at once with store.json; when the
// database answers, the pages switch to its values, and when it never answers they stay as they
// are. The database is asked once when the page opens, and again after an order was refused
// (refresh), because the page's copy may be out of date by then.
function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(null)

  const refresh = useCallback(() => {
    getPublicSettings().then((answer) => {
      if (answer) setSettings(answer)
    })
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const value = useMemo(
    () => ({ store: applyPublicSettings(staticStore, settings), refresh }),
    [settings, refresh],
  )
  return <SettingsContext value={value}>{children}</SettingsContext>
}

export default SettingsProvider
