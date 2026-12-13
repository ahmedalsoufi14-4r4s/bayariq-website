import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import DriverApp from './driver/DriverApp.jsx'
import driverAr from './i18n/driver.ar.json'
import driverEn from './i18n/driver.en.json'
import ar from './i18n/ar.json'
import en from './i18n/en.json'
import LanguageProvider from './i18n/LanguageProvider.jsx'

// The delivery drivers' screen (driver.html), a small page of its own like the panel. Its texts are
// under "driver" (src/i18n/driver.ar.json and driver.en.json), next to the shop's texts it shares
// (the language button, the currency, the date format, the error message).
const texts = {
  ar: { ...ar, driver: driverAr },
  en: { ...en, driver: driverEn },
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider texts={texts}>
      <ErrorBoundary>
        <DriverApp />
      </ErrorBoundary>
    </LanguageProvider>
  </StrictMode>,
)
