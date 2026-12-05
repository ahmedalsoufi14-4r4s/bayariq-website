import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AdminApp from './admin/AdminApp.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import adminAr from './i18n/admin.ar.json'
import adminEn from './i18n/admin.en.json'
import ar from './i18n/ar.json'
import en from './i18n/en.json'
import LanguageProvider from './i18n/LanguageProvider.jsx'

// The control panel (admin.html). Its texts are under "admin" (src/i18n/admin.ar.json and
// admin.en.json, kept apart so the shop never downloads them), next to the shop's texts it shares
// (the language button, units, currency, the error message).
const texts = {
  ar: { ...ar, admin: adminAr },
  en: { ...en, admin: adminEn },
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider texts={texts}>
      <ErrorBoundary>
        <AdminApp />
      </ErrorBoundary>
    </LanguageProvider>
  </StrictMode>,
)
