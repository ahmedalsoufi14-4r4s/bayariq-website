import { useEffect } from 'react'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'

// Sets the browser tab title of a page, like "ألبان وأجبان | أسواق بيارق الخير الاقتصادية".
// Without a title (the home page) the tab shows the store's own title ("meta" in ar.json).
export function usePageTitle(title) {
  const { t, localize } = useLanguage()
  const text = title ? `${title} | ${localize(store, 'name')}` : t.meta.title

  useEffect(() => {
    document.title = text
  }, [text])
}
