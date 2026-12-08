import { EditorSelection, EditorState, Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import {
  clipChanges,
  frontmatterEnd,
  frontmatterExtension,
  initialSelection,
} from './frontmatterHide'

const FM = '---\ncreated: 2026-12-08T10:56\n---\n'

const mk = (doc: string, anchor = 0, head = anchor) =>
  EditorState.create({
    doc,
    selection: EditorSelection.single(anchor, head),
    extensions: [frontmatterExtension()],
  })

describe('frontmatterEnd', () => {
  it('finds the end of a created block', () => {
    expect(frontmatterEnd(Text.of(`${FM}body`.split('\n')))).toBe(FM.length)
  })
  it('ignores notes without one, and bare rule pairs', () => {
    expect(frontmatterEnd(Text.of('hello'.split('\n')))).toBe(0)
    expect(frontmatterEnd(Text.of('---\nfoo\n---\nbar'.split('\n')))).toBe(0)
  })
  it('does not hide a block that ends the document without a line break', () => {
    expect(frontmatterEnd(Text.of('---\ncreated: 2026-12-08T10:56\n---'.split('\n')))).toBe(0)
  })
  it('starts the caret past the block', () => {
    expect(initialSelection(`${FM}x`).anchor).toBe(FM.length)
  })
})

describe('clipChanges', () => {
  it('drops deletions inside and trims straddling ones', () => {
    expect(clipChanges([{ from: 0, to: 5, insert: '' }], 10)).toEqual([])
    expect(clipChanges([{ from: 0, to: 20, insert: '' }], 10)).toEqual([
      { from: 10, to: 20, insert: '' },
    ])
  })
  it('moves inserts inside the block to its end', () => {
    expect(clipChanges([{ from: 0, to: 0, insert: 'x' }], 10)).toEqual([
      { from: 10, to: 10, insert: 'x' },
    ])
  })
})

describe('frontmatter protection', () => {
  it('survives select-all + delete', () => {
    const s = mk(`${FM}body text`, FM.length).update({
      changes: { from: 0, to: FM.length + 9 },
      userEvent: 'delete',
    }).state
    expect(s.doc.toString()).toBe(FM)
  })
  it('survives Backspace at the start of the body (atomic delete of the whole block)', () => {
    const s = mk(`${FM}body`, FM.length).update({
      changes: { from: 0, to: FM.length },
      userEvent: 'delete.backward',
    }).state
    expect(s.doc.toString()).toBe(`${FM}body`)
  })
  it('select-all + typing replaces only the body', () => {
    const s = mk(`${FM}body`, FM.length).update({
      changes: { from: 0, to: FM.length + 4, insert: 'new' },
      userEvent: 'input.type',
    }).state
    expect(s.doc.toString()).toBe(`${FM}new`)
  })
  it('allows programmatic replacement (disk reload)', () => {
    const s = mk(`${FM}body`, FM.length).update({
      changes: { from: 0, to: FM.length + 4, insert: 'other' },
    }).state
    expect(s.doc.toString()).toBe('other')
  })
  it('keeps the caret out of the block', () => {
    const s = mk(`${FM}body`, FM.length).update({
      selection: { anchor: 0 },
      userEvent: 'select',
    }).state
    expect(s.selection.main.head).toBe(FM.length)
    const all = mk(`${FM}body`, FM.length).update({
      selection: { anchor: 0, head: FM.length + 4 },
      userEvent: 'select',
    }).state
    expect(all.selection.main.from).toBe(FM.length)
  })
})
