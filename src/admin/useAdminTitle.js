import { useEffect } from 'react'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'

// The panel's browser tab title: "الطلبات | لوحة تحكم بيارق", and with new orders waiting
// "(3) الطلبات | …", so staff see them from another tab. screen null leaves the title to another
// component (the orders screen sets its own, with the count).
export function useAdminTitle(screen, newCount = 0) {
  const { t } = useLanguage()
  useEffect(() => {
    if (!screen) return
    document.title = fillIn(
      newCount > 0 ? t.admin.pageTitleWithNew : t.admin.pageTitle,
      { screen, count: newCount },
    )
  }, [screen, newCount, t])
}
