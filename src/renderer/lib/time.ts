import { currentLocale, t as translate } from '@renderer/i18n'

/** Relative time for list rows: today → time, yesterday, n days ago, else short date. */
export function formatDate(mtime: number): string {
  const d = new Date(mtime)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffDays === 0) {
    return d.toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit' })
  }
  if (diffDays === 1) return translate('common.time.yesterday')
  if (diffDays < 7) return translate('common.time.daysAgo', { count: diffDays })
  return d.toLocaleDateString(currentLocale(), { month: 'short', day: 'numeric' })
}

const pad2 = (n: number): string => String(n).padStart(2, '0')

/** Absolute timestamp: `dd.MM.yyyy HH:mm` for Turkish, locale date + time otherwise. */
export function formatAbsolute(ms: number): string {
  const d = new Date(ms)
  const locale = currentLocale()
  if (locale.toLowerCase().startsWith('tr')) {
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  }
  const date = d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' })
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  return `${date} ${time}`
}
