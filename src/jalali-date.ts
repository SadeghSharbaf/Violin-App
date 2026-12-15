import { LOCALE, TIME_ZONE } from './config'

const dateParts = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE,
})
const numericParts = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', {
  day: 'numeric', month: 'numeric', year: 'numeric', timeZone: TIME_ZONE,
})
const clock = new Intl.DateTimeFormat(LOCALE, { timeStyle: 'short', timeZone: TIME_ZONE })
const weekday = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', timeZone: TIME_ZONE })
const dayMs = 86_400_000

export function dateFromISO(value: string) {
  return new Date(value + 'T12:00:00+03:30')
}

export function formatJalali(date: Date) {
  const parts = dateParts.formatToParts(date)
  return ['day', 'month', 'year'].map((type) => parts.find((part) => part.type === type)?.value).join(' ')
}

export const formatJalaliDay = (value: string) => formatJalali(dateFromISO(value))
export const formatJalaliTime = (date: Date) => formatJalali(date) + '، ' + clock.format(date)
export const formatJalaliWeekday = (date: Date) => weekday.format(date) + '، ' + formatJalali(date)

export function jalaliParts(date: Date) {
  const parts = numericParts.formatToParts(date)
  const get = (type: 'day' | 'month' | 'year') => Number(parts.find((part) => part.type === type)?.value)
  return { year: get('year'), month: get('month'), day: get('day') }
}

export function shiftISO(value: string, days: number) {
  return new Date(Date.parse(value + 'T00:00:00Z') + days * dayMs).toISOString().slice(0, 10)
}

function monthStart(year: number, month: number) {
  // The Persian year starts in March of Gregorian year + 621.
  let low = Date.UTC(year + 621, 0, 1) / dayMs
  let high = Date.UTC(year + 622, 5, 1) / dayMs
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const parts = jalaliParts(new Date(mid * dayMs))
    if (parts.year * 12 + parts.month < year * 12 + month) low = mid + 1
    else high = mid
  }
  return new Date(low * dayMs).toISOString().slice(0, 10)
}

export function jalaliMonth(value: string) {
  const { year, month, day } = jalaliParts(dateFromISO(value))
  const from = shiftISO(value, 1 - day)
  const until = month === 12 ? monthStart(year + 1, 1) : monthStart(year, month + 1)
  return { from, until }
}

export function jalaliMonthDates(year: number, month: number) {
  const from = monthStart(year, month)
  const { until } = jalaliMonth(from)
  const dates: string[] = []
  for (let day = from; day < until; day = shiftISO(day, 1)) dates.push(day)
  return dates
}
