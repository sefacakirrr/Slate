import {
  type ChangeSpec,
  EditorSelection,
  EditorState,
  type Extension,
  StateField,
  Text,
  Transaction,
  type TransactionSpec,
} from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view'
import { parseFrontmatter } from '@shared/frontmatter'

/**
 * The leading `---\ncreated: …\n---\n` block (E17) is bookkeeping, not content:
 * it is replaced by an empty decoration (so the first body line takes its place,
 * no blank gap), is atomic, and cannot be edited or deleted by the user.
 */

const MAX_SCAN_LINES = 200

/**
 * End offset (first char of the body) of a hideable frontmatter block, or 0.
 * Only a block carrying a valid `created:` is treated as ours - a bare `---`
 * pair (two horizontal rules) must never swallow the user's text.
 */
export function frontmatterEnd(doc: Text): number {
  if (doc.length < 4 || doc.sliceString(0, 3) !== '---') return 0
  const head = doc.sliceString(0, doc.line(Math.min(doc.lines, MAX_SCAN_LINES)).to)
  const fm = parseFrontmatter(head)
  if (fm === null || fm.created === null) return 0
  // A block with no line break after its closing fence can't be hidden safely
  // (typing at its end would land inside it).
  if (!fm.raw.endsWith('\n')) return 0
  return fm.bodyStart
}

const hideDeco = Decoration.replace({})

interface FmState {
  end: number
  deco: DecorationSet
}

function compute(doc: Text): FmState {
  const end = frontmatterEnd(doc)
  return { end, deco: end > 0 ? Decoration.set([hideDeco.range(0, end)]) : Decoration.none }
}

const fmField = StateField.define<FmState>({
  create: (state) => compute(state.doc),
  update: (v, tr) => (tr.docChanged ? compute(tr.newDoc) : v),
  provide: (f) => [
    EditorView.decorations.from(f, (v) => v.deco),
    EditorView.atomicRanges.of((view) => view.state.field(f).deco),
  ],
})

/** Offset where the visible body starts (0 when the note has no hidden frontmatter). */
export function bodyStartOf(state: EditorState): number {
  return state.field(fmField, false)?.end ?? 0
}

/** Number of hidden lines, for line-number display. */
export function hiddenLineCount(state: EditorState): number {
  const end = bodyStartOf(state)
  return end > 0 ? state.doc.lineAt(end).number - 1 : 0
}

/** Initial caret position for a fresh document: past the hidden block. */
export function initialSelection(doc: string): { anchor: number } {
  const t = Text.of(doc.split('\n'))
  return { anchor: frontmatterEnd(t) }
}

/** Clips user changes so they never touch `[0, end)`; inserts inside it move to `end`. */
export function clipChanges(
  changes: readonly { from: number; to: number; insert: string }[],
  end: number,
): { from: number; to: number; insert: string }[] {
  const out: { from: number; to: number; insert: string }[] = []
  for (const c of changes) {
    if (c.from >= end) out.push(c)
    else if (c.from === c.to) {
      if (c.insert !== '') out.push({ from: end, to: end, insert: c.insert })
    } else if (c.to > end) out.push({ from: end, to: c.to, insert: c.insert })
    // else: a deletion entirely inside the block - dropped.
  }
  return out
}

function protectionFilter() {
  return EditorState.transactionFilter.of((tr): Transaction | TransactionSpec => {
    const startEnd = bodyStartOf(tr.startState)
    let changes = tr.changes
    let modified = false

    if (tr.docChanged && startEnd > 0) {
      const guarded = tr.isUserEvent('input') || tr.isUserEvent('delete') || tr.isUserEvent('move')
      if (guarded) {
        const raw: { from: number; to: number; insert: string }[] = []
        tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
          raw.push({ from: fromA, to: toA, insert: inserted.toString() })
        })
        if (raw.some((c) => c.from < startEnd)) {
          const clipped = clipChanges(raw, startEnd)
          changes = tr.startState.changes(clipped as ChangeSpec[])
          modified = true
        }
      }
    }

    if (!modified) return tr
    const hasInsert = changes.newLength > changes.length
    return {
      changes,
      selection: tr.startState.selection.map(changes, hasInsert ? 1 : -1),
      effects: tr.effects,
      userEvent: tr.annotation(Transaction.userEvent),
      annotations:
        tr.annotation(Transaction.addToHistory) === false
          ? [Transaction.addToHistory.of(false)]
          : [],
      scrollIntoView: tr.scrollIntoView,
    }
  })
}

/** Keeps the caret / selection out of the hidden block (also after programmatic reloads). */
function selectionClamp() {
  return EditorState.transactionFilter.of((tr): Transaction | TransactionSpec => {
    if (tr.isUserEvent('undo') || tr.isUserEvent('redo')) return tr
    const end = frontmatterEnd(tr.newDoc)
    if (end === 0) return tr
    const sel = tr.newSelection
    if (!sel.ranges.some((r) => r.anchor < end || r.head < end)) return tr
    return {
      changes: tr.changes,
      selection: EditorSelection.create(
        sel.ranges.map((r) =>
          EditorSelection.range(Math.max(r.anchor, end), Math.max(r.head, end)),
        ),
        sel.mainIndex,
      ),
      effects: tr.effects,
      userEvent: tr.annotation(Transaction.userEvent),
      annotations:
        tr.annotation(Transaction.addToHistory) === false
          ? [Transaction.addToHistory.of(false)]
          : [],
      scrollIntoView: tr.scrollIntoView,
    }
  })
}

/** Hides and protects the note's leading frontmatter block. */
export function frontmatterExtension(): Extension {
  return [fmField, protectionFilter(), selectionClamp()]
}
