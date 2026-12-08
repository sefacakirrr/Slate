import { describe, expect, it } from 'vitest'
import {
  formatLocalStamp,
  parseFrontmatter,
  parseLocalStamp,
  stripFrontmatter,
  withCreatedFrontmatter,
} from './frontmatter'

describe('parseFrontmatter', () => {
  it('parses an LF block', () => {
    const t = '---\ncreated: 2026-12-08T10:56\n---\nhello'
    const fm = parseFrontmatter(t)
    expect(fm?.created).toBe('2026-12-08T10:56')
    expect(t.slice(fm?.bodyStart)).toBe('hello')
    expect(fm?.raw).toBe('---\ncreated: 2026-12-08T10:56\n---\n')
  })

  it('parses a CRLF block', () => {
    const t = '---\r\ncreated: 2026-12-08T10:56\r\n---\r\nbody\r\n'
    const fm = parseFrontmatter(t)
    expect(fm?.created).toBe('2026-12-08T10:56')
    expect(t.slice(fm?.bodyStart)).toBe('body\r\n')
  })

  it('returns null with no block', () => {
    expect(parseFrontmatter('hello\n---\ncreated: x\n---\n')).toBeNull()
    expect(parseFrontmatter('')).toBeNull()
  })

  it('returns null when the block is not at the start', () => {
    expect(parseFrontmatter('\n---\ncreated: 2026-12-08T10:56\n---\n')).toBeNull()
    expect(parseFrontmatter('# t\n---\ncreated: 2026-12-08T10:56\n---\n')).toBeNull()
  })

  it('returns null when the block is never closed', () => {
    expect(parseFrontmatter('---\ncreated: 2026-12-08T10:56\nbody')).toBeNull()
  })

  it('handles an empty body and a closing fence without trailing newline', () => {
    const t = '---\ncreated: 2026-12-08T10:56\n---'
    const fm = parseFrontmatter(t)
    expect(fm?.bodyStart).toBe(t.length)
    expect(stripFrontmatter(t)).toBe('')
    expect(stripFrontmatter('---\ncreated: 2026-12-08T10:56\n---\n')).toBe('')
  })

  it('yields created=null when missing or garbled but still skips the block', () => {
    expect(parseFrontmatter('---\ntitle: x\n---\nbody')?.created).toBeNull()
    const bad = '---\ncreated: yesterday\n---\nbody'
    expect(parseFrontmatter(bad)?.created).toBeNull()
    expect(stripFrontmatter(bad)).toBe('body')
    expect(parseFrontmatter('---\ncreated: 2026-13-45T99:99\n---\n')?.created).toBeNull()
  })
})

describe('stripFrontmatter', () => {
  it('returns text unchanged when there is no block', () => {
    expect(stripFrontmatter('# Title\nbody')).toBe('# Title\nbody')
  })
  it('removes only the leading block', () => {
    expect(stripFrontmatter('---\ncreated: 2026-12-08T10:56\n---\n# T\n---\nx')).toBe('# T\n---\nx')
  })
})

describe('withCreatedFrontmatter / stamps', () => {
  it('round-trips', () => {
    const t = withCreatedFrontmatter('body', '2026-12-08T10:56')
    expect(t).toBe('---\ncreated: 2026-12-08T10:56\n---\nbody')
    expect(parseFrontmatter(t)?.created).toBe('2026-12-08T10:56')
    expect(stripFrontmatter(t)).toBe('body')
  })
  it('formats and parses local stamps', () => {
    const d = new Date(2026, 11, 8, 9, 5)
    expect(formatLocalStamp(d)).toBe('2026-12-08T09:05')
    expect(parseLocalStamp('2026-12-08T09:05')).toBe(d.getTime())
    expect(parseLocalStamp('2026-12-08')).toBeNull()
    expect(parseLocalStamp('2026-02-31T10:00')).toBeNull()
  })
})
