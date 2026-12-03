import { enIN, hi } from 'date-fns/locale'
import i18n from './index'

// date-fns ships no Marathi locale: build one on top of the Hindi locale (same formats),
// replacing month/day names and relative-time words.
const MR_MONTHS = ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर']
const MR_MONTHS_SHORT = ['जाने', 'फेब्रु', 'मार्च', 'एप्रि', 'मे', 'जून', 'जुलै', 'ऑग', 'सप्टें', 'ऑक्टो', 'नोव्हें', 'डिसें']
const MR_DAYS = ['रविवार', 'सोमवार', 'मंगळवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार']
const MR_DAYS_SHORT = ['रवि', 'सोम', 'मंगळ', 'बुध', 'गुरु', 'शुक्र', 'शनि']
const MR_DAYS_NARROW = ['र', 'सो', 'मं', 'बु', 'गु', 'शु', 'श']

const MR_DISTANCE = {
  lessThanXSeconds: ['1 सेकंदापेक्षा कमी', '{{count}} सेकंदांपेक्षा कमी'],
  xSeconds: ['1 सेकंद', '{{count}} सेकंद'],
  halfAMinute: ['अर्धा मिनिट', 'अर्धा मिनिट'],
  lessThanXMinutes: ['1 मिनिटापेक्षा कमी', '{{count}} मिनिटांपेक्षा कमी'],
  xMinutes: ['1 मिनिट', '{{count}} मिनिटे'],
  aboutXHours: ['सुमारे 1 तास', 'सुमारे {{count}} तास'],
  xHours: ['1 तास', '{{count}} तास'],
  xDays: ['1 दिवस', '{{count}} दिवस'],
  aboutXWeeks: ['सुमारे 1 आठवडा', 'सुमारे {{count}} आठवडे'],
  xWeeks: ['1 आठवडा', '{{count}} आठवडे'],
  aboutXMonths: ['सुमारे 1 महिना', 'सुमारे {{count}} महिने'],
  xMonths: ['1 महिना', '{{count}} महिने'],
  aboutXYears: ['सुमारे 1 वर्ष', 'सुमारे {{count}} वर्षे'],
  xYears: ['1 वर्ष', '{{count}} वर्षे'],
  overXYears: ['1 वर्षापेक्षा जास्त', '{{count}} वर्षांपेक्षा जास्त'],
  almostXYears: ['जवळपास 1 वर्ष', 'जवळपास {{count}} वर्षे'],
}

const pick = (arr, width) => arr
export const mr = {
  ...hi,
  code: 'mr',
  formatDistance: (token, count, options) => {
    const [one, many] = MR_DISTANCE[token] || ['', '']
    const text = count === 1 ? one : many.replace('{{count}}', String(count))
    if (options?.addSuffix) return options.comparison > 0 ? `${text} मध्ये` : `${text} पूर्वी`
    return text
  },
  localize: {
    ...hi.localize,
    ordinalNumber: (n) => String(n),
    month: (i, { width } = {}) => (width === 'wide' ? MR_MONTHS : MR_MONTHS_SHORT)[i],
    day: (i, { width } = {}) => pick(width === 'wide' ? MR_DAYS : width === 'narrow' ? MR_DAYS_NARROW : MR_DAYS_SHORT)[i],
    dayPeriod: (p) => ({ am: 'AM', pm: 'PM', midnight: 'मध्यरात्र', noon: 'दुपार', morning: 'सकाळ', afternoon: 'दुपार', evening: 'संध्याकाळ', night: 'रात्र' }[p] || p),
  },
}

// Keep Latin digits for ordinal numbers in Hindi too (business documents use 0-9).
const hiLatin = { ...hi, localize: { ...hi.localize, ordinalNumber: (n) => String(n), dayPeriod: (p) => (p === 'am' ? 'AM' : p === 'pm' ? 'PM' : hi.localize.dayPeriod(p)) } }

export function dateLocale() {
  return { hi: hiLatin, mr }[i18n.language] || enIN
}
