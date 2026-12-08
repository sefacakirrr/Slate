import { describe, expect, it } from 'vitest'
import {
  formatItemStamp,
  ITEM_STAMP_RE,
  LIST_ITEM_RE,
  parseItemStamp,
  stripItemStamps,
} from './itemStamp'

describe('item stamp', () => {
  it('formats and parses', () => {
    expect(formatItemStamp({ at: '2026-12-08T10:56' })).toBe(' {at:2026-12-08T10:56}')
    const s = formatItemStamp({ at: '2026-12-05T14:20', ed: '2026-12-08T10:41' })
    expect(s).toBe(' {at:2026-12-05T14:20|ed:2026-12-08T10:41}')
    expect(parseItemStamp(s)).toEqual({ at: '2026-12-05T14:20', ed: '2026-12-08T10:41' })
    expect(parseItemStamp('{at:2026-12-05T14:20}')).toEqual({ at: '2026-12-05T14:20' })
    expect(parseItemStamp(' {at:nope}')).toBeNull()
  })

  it('matches only at line end', () => {
    const t =
      '- a {at:2026-12-08T10:56}\n- b {at:2026-12-08T10:56|ed:2026-12-09T11:00}\n- c {at:2026-12-08T10:56} tail'
    expect([...t.matchAll(ITEM_STAMP_RE)].length).toBe(2)
    expect(stripItemStamps(t)).toBe('- a\n- b\n- c {at:2026-12-08T10:56} tail')
  })

  it('handles CRLF', () => {
    expect(stripItemStamps('- a {at:2026-12-08T10:56}\r\n- b')).toBe('- a\r\n- b')
  })

  it('detects list items', () => {
    for (const l of ['- a', '  * a', '+ a', '1. a', '12. a', '\t- a'])
      expect(LIST_ITEM_RE.test(l)).toBe(true)
    for (const l of ['-a', '# a', 'text', '1.a', '']) expect(LIST_ITEM_RE.test(l)).toBe(false)
  })
})
