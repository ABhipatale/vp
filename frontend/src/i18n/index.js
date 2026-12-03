import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

export const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'hi', label: 'हिंदी', short: 'हि' },
  { code: 'mr', label: 'मराठी', short: 'म' },
]
const STORAGE_KEY = 'w360-lang'

// Every JSON file under locales/<lang>/<namespace>.json is loaded (small files, bundled).
const files = import.meta.glob('./locales/*/*.json', { eager: true })
const resources = {}
for (const [path, mod] of Object.entries(files)) {
  const [, lang, ns] = path.match(/\.\/locales\/([^/]+)\/([^/]+)\.json$/)
  resources[lang] ??= {}
  resources[lang][ns] = mod.default
}

function initialLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (LANGUAGES.some((l) => l.code === saved)) return saved
  } catch { /* storage unavailable */ }
  const nav = (navigator.language || 'en').slice(0, 2)
  return LANGUAGES.some((l) => l.code === nav) ? nav : 'en'
}

i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage(),
  fallbackLng: 'en',
  defaultNS: 'common',
  ns: Object.keys(resources.en || {}),
  interpolation: { escapeValue: false },
  returnNull: false,
})

const applyHtmlLang = (lng) => { document.documentElement.lang = lng }
applyHtmlLang(i18n.language)
i18n.on('languageChanged', (lng) => {
  applyHtmlLang(lng)
  try { localStorage.setItem(STORAGE_KEY, lng) } catch { /* ignore */ }
})

export default i18n
