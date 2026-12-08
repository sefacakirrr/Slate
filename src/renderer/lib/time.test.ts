import { applyLanguage } from '@renderer/i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatAbsolute, formatDate } from './time'

const NOW = new Date(2026, 11, 8, 15, 30)

describe('time formatters', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    applyLanguage('tr')
  })
  afterEach(() => {
    vi.useRealTimers()
    applyLanguage('en')
  })

  it('formatAbsolute uses dd.MM.yyyy HH:mm in Turkish', () => {
    expect(formatAbsolute(new Date(2026, 11, 8, 9, 5).getTime())).toBe('08.12.2026 09:05')
  })

  it('formatAbsolute is locale-aware in English', () => {
    applyLanguage('en')
    const out = formatAbsolute(new Date(2026, 11, 8, 9, 5).getTime())
    expect(out).toContain('2026')
    expect(out).toContain('09')
    expect(out).not.toBe('08.12.2026 09:05')
  })

  it('formatDate: today shows the time', () => {
    expect(formatDate(new Date(2026, 11, 8, 9, 5).getTime())).toMatch(/09[:.]05/)
  })

  it('formatDate: yesterday and n days ago', () => {
    expect(formatDate(new Date(2026, 11, 7, 15, 30).getTime())).toBe('Dün')
    expect(formatDate(new Date(2026, 11, 5, 15, 30).getTime())).toBe('3 gün önce')
  })

  it('formatDate: older than a week shows a short date', () => {
    const out = formatDate(new Date(2026, 10, 20, 12, 0).getTime())
    expect(out).toContain('20')
  })
})
