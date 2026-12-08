import { markdown } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { checkLine, uncheckLine } from './checkboxWidget'
import { collectMarkup, planMarkerDeletion } from './highlight'
import { decideStamp, hasItemContent, itemStampExtension, splitStamp } from './itemStamp'
import { compactStamp, stampLabel } from './itemStampWidget'

const AT = '2026-01-01T10:00'
const NOW = '2026-12-08T10:56'
const MARK = ` {at:${AT}}`

describe('splitStamp / hasItemContent', () => {
  it('splits a trailing marker off', () => {
    const r = splitStamp(`- foo {at:${AT}}`)
    expect(r.body).toBe('- foo')
    expect(r.stamp).toEqual({ at: AT })
    expect(r.markerFrom).toBe(5)
  })
  it('reads the edited part', () => {
    expect(splitStamp(`- foo {at:${AT}|ed:${NOW}}`).stamp).toEqual({ at: AT, ed: NOW })
  })
  it('ignores a marker that is not at the end', () => {
    expect(splitStamp(`- foo {at:${AT}} bar`).stamp).toBeNull()
  })
  it('detects empty items', () => {
    expect(hasItemContent('- ')).toBe(false)
    expect(hasItemContent('- [ ] ')).toBe(false)
    expect(hasItemContent('  1. x')).toBe(true)
    expect(hasItemContent('- [x] done')).toBe(true)
  })
})

describe('decideStamp', () => {
  const run = (line: string, base: string, enabled = true) =>
    decideStamp({ line, base, now: NOW, enabled })

  it('appends {at} to a changed, unstamped item', () => {
    expect(run('- foo', '- ')).toEqual({ from: 5, to: 5, insert: ` {at:${NOW}}` })
  })
  it('does nothing for an item that was only visited', () => {
    expect(run('- foo', '- foo')).toBeNull()
    expect(run(`- foo {at:${AT}}`, '- foo')).toBeNull()
  })
  it('sets ed on a changed, stamped item', () => {
    const line = `- foox {at:${AT}}`
    expect(run(line, '- foo')).toEqual({
      from: 6,
      to: line.length,
      insert: ` {at:${AT}|ed:${NOW}}`,
    })
  })
  it('replaces an older ed', () => {
    const line = `- foox {at:${AT}|ed:2026-02-02T10:00}`
    expect(run(line, '- foo')?.insert).toBe(` {at:${AT}|ed:${NOW}}`)
  })
  it('skips ed when it equals at', () => {
    expect(run(`- foox {at:${NOW}}`, '- foo')).toBeNull()
  })
  it('never stamps non-list lines', () => {
    expect(run('# heading', '# head')).toBeNull()
    expect(run('plain text', 'plain')).toBeNull()
    expect(run('', 'x')).toBeNull()
  })
  it('does not stamp an empty item, and clears a leftover marker', () => {
    expect(run('- ', '- x')).toBeNull()
    expect(run(`- ${MARK}`, '- x')).toEqual({ from: 2, to: 2 + MARK.length, insert: '' })
  })
  it('respects the setting (off = no new stamps)', () => {
    expect(run('- foo', '- ', false)).toBeNull()
    expect(run(`- foox {at:${AT}}`, '- foo', false)).toBeNull()
  })
  it('stamps task items after their completion time', () => {
    const line = '- [x] foo ✓ 08.12.2026 10:56'
    expect(run(line, '- [ ] foo')?.insert).toBe(` {at:${NOW}}`)
  })
})

describe('collectMarkup with item stamps', () => {
  it('hides the marker of a list item and reports it', () => {
    const m = collectMarkup(`- foo${MARK}\ntext`)
    expect(m.stamps).toEqual([{ from: 5, to: 5 + MARK.length, at: AT }])
    expect(m.hidden).toEqual([{ from: 5, to: 5 + MARK.length }])
  })
  it('hides the edited form too', () => {
    const m = collectMarkup(`1. a {at:${AT}|ed:${NOW}}`)
    expect(m.stamps[0]).toMatchObject({ at: AT, ed: NOW })
  })
  it('leaves non-list lines alone', () => {
    expect(collectMarkup(`paragraph${MARK}`).stamps).toEqual([])
    expect(collectMarkup(`# head${MARK}`).stamps).toEqual([])
  })
  it('leaves code alone', () => {
    expect(collectMarkup(`\`\`\`\n- a${MARK}\n\`\`\``).stamps).toEqual([])
    expect(collectMarkup(`- a \`x${MARK}\``).stamps).toEqual([])
  })
})

describe('planMarkerDeletion with stamps', () => {
  const doc = `- foo${MARK}\n- bar`
  const markup = collectMarkup(doc)
  const markerEnd = 5 + MARK.length
  it('deleting the text tail keeps the stamp', () => {
    expect(planMarkerDeletion(doc, markup, { from: 3, to: 5 }, null)).toEqual([{ from: 3, to: 5 }])
  })
  it('joining the next line takes the stamp along', () => {
    expect(
      planMarkerDeletion(doc, markup, { from: markerEnd, to: markerEnd + 1 }, 'backward'),
    ).toEqual([{ from: 5, to: markerEnd + 1 }])
  })
  it('deleting the bullet takes the stamp along', () => {
    expect(planMarkerDeletion(doc, markup, { from: 0, to: markerEnd }, null)).toEqual([
      { from: 0, to: markerEnd },
    ])
  })
  it('selecting the item text through the marker removes the marker with it', () => {
    expect(planMarkerDeletion(doc, markup, { from: 2, to: markerEnd }, null)).toEqual([
      { from: 2, to: markerEnd },
    ])
  })
})

describe('stamping through transactions', () => {
  const setup = (doc: string, caret: number, enabled = true) =>
    EditorState.create({
      doc,
      selection: EditorSelection.cursor(caret),
      extensions: [markdown(), itemStampExtension({ enabled: () => enabled, now: () => NOW })],
    })
  const typeAt = (s: EditorState, pos: number, text: string) =>
    s.update({
      changes: { from: pos, insert: text },
      selection: { anchor: pos + text.length },
      userEvent: 'input.type',
    }).state
  const goTo = (s: EditorState, pos: number) =>
    s.update({ selection: { anchor: pos }, userEvent: 'select' }).state

  it('stamps an edited item when the caret moves to another line', () => {
    let s = typeAt(setup('- a\n- b', 3), 3, 'x')
    expect(s.doc.toString()).toBe('- ax\n- b')
    s = goTo(s, s.doc.length)
    expect(s.doc.toString()).toBe(`- ax {at:${NOW}}\n- b`)
  })

  it('does not touch a clean doc on plain navigation', () => {
    let s = goTo(setup('- a\n- b', 3), 6)
    s = goTo(s, 0)
    expect(s.doc.toString()).toBe('- a\n- b')
  })

  it('stamps on Enter in the same transaction', () => {
    let s = typeAt(setup('- ', 2), 2, 'hi')
    s = s.update({
      changes: { from: 4, insert: '\n- ' },
      selection: { anchor: 7 },
      userEvent: 'input',
    }).state
    expect(s.doc.toString()).toBe(`- hi {at:${NOW}}\n- `)
    expect(s.selection.main.head).toBe(s.doc.length)
  })

  it('sets ed when a stamped item is edited', () => {
    let s = typeAt(setup(`- a${MARK}\n- b`, 3), 3, 'x')
    s = goTo(s, s.doc.length)
    expect(s.doc.toString()).toBe(`- ax {at:${AT}|ed:${NOW}}\n- b`)
  })

  it('never stamps headings, paragraphs, or code', () => {
    for (const doc of ['# h', 'para', '```\n- a\n```', '    - indented code']) {
      let s = typeAt(setup(`${doc}\n\nz`, doc.length), doc.length, 'x')
      s = goTo(s, s.doc.length)
      expect(s.doc.toString()).not.toContain('{at:')
    }
  })

  it('skips programmatic and format edits', () => {
    let s = setup('- a\n- b', 3).update({ changes: { from: 3, insert: 'x' } }).state
    s = goTo(s, s.doc.length)
    expect(s.doc.toString()).toBe('- ax\n- b')
    s = setup('- a\n- b', 3).update({
      changes: { from: 3, insert: '**' },
      userEvent: 'input.format',
    }).state
    s = goTo(s, s.doc.length)
    expect(s.doc.toString()).not.toContain('{at:')
  })

  it('writes nothing when the setting is off', () => {
    let s = typeAt(setup('- a\n- b', 3, false), 3, 'x')
    s = goTo(s, s.doc.length)
    expect(s.doc.toString()).toBe('- ax\n- b')
  })

  it('moves typing after a trailing stamp in front of it', () => {
    const doc = `- a${MARK}`
    const s = typeAt(setup(doc, doc.length), doc.length, 'z')
    expect(s.doc.toString()).toBe(`- az${MARK}`)
    expect(s.selection.main.head).toBe(4)
  })

  it('keeps the stamp on its line when Enter is pressed before it', () => {
    const s = setup(`- a${MARK}`, 3).update({
      changes: { from: 3, insert: '\n- ' },
      selection: { anchor: 6 },
      userEvent: 'input',
    }).state
    expect(s.doc.toString().startsWith(`- a${MARK}\n- `)).toBe(true)
  })
})

describe('todo completion stamp with an item marker', () => {
  const stamp = '08.12.2026 10:56'
  it('checks before the marker', () => {
    expect(checkLine(`- [ ] foo${MARK}`, stamp)).toBe(`- [x] foo ✓ ${stamp}${MARK}`)
    expect(checkLine('- [ ] foo', stamp)).toBe(`- [x] foo ✓ ${stamp}`)
  })
  it('unchecks and keeps the marker', () => {
    expect(uncheckLine(`- [x] foo ✓ ${stamp}${MARK}`)).toBe(`- [ ] foo${MARK}`)
    expect(uncheckLine(`- [x] foo ✓ ${stamp}`)).toBe('- [ ] foo')
  })
})

describe('stamp label', () => {
  it('formats compactly', () => {
    expect(compactStamp(NOW)).toBe('08.12 10:56')
    expect(stampLabel(AT, undefined)).toBe('01.01 10:00')
    expect(stampLabel(AT, NOW)).toBe('01.01 10:00 · ✎ 08.12 10:56')
    expect(stampLabel(AT, AT)).toBe('01.01 10:00')
  })
})
