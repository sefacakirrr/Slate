import { invertedEffects, isolateHistory } from '@codemirror/commands'
import { ensureSyntaxTree } from '@codemirror/language'
import {
  EditorSelection,
  EditorState,
  type Extension,
  StateEffect,
  StateField,
  type Text,
  Transaction,
  type TransactionSpec,
} from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { formatLocalStamp } from '@shared/frontmatter'
import { formatItemStamp, ITEM_STAMP_RE, type ItemStamp, LIST_ITEM_RE } from '@shared/itemStamp'
import { findFencedCode } from './highlight'

/**
 * List-item timestamps (E17). A ` {at:…|ed:…}` marker at the end of a list-item
 * line is hidden and drawn as a label by `highlight.ts`; this module writes it:
 * when the caret leaves an item the user edited, the marker is appended
 * (`at`) or its `ed` part refreshed - inside the very transaction that moves the
 * caret away, so no extra "dirty" edit exists for plain navigation.
 */

const LINE_STAMP_RE = new RegExp(ITEM_STAMP_RE.source)

export interface SplitLine {
  /** Line text without its trailing stamp marker. */
  body: string
  stamp: ItemStamp | null
  /** Offset in the line where the marker starts (line length when none). */
  markerFrom: number
  /** Offset in the line where the marker ends (line length when none). */
  markerTo: number
}

/** Splits a trailing item-stamp marker off a line. */
export function splitStamp(line: string): SplitLine {
  const m = LINE_STAMP_RE.exec(line)
  if (m === null) return { body: line, stamp: null, markerFrom: line.length, markerTo: line.length }
  const stamp: ItemStamp = m[2] === undefined ? { at: m[1] } : { at: m[1], ed: m[2] }
  return {
    body: line.slice(0, m.index),
    stamp,
    markerFrom: m.index,
    markerTo: m.index + m[0].length,
  }
}

/** True when a list-item line (marker already removed) has any text after its bullet / task box. */
export function hasItemContent(body: string): boolean {
  const rest = body.replace(LIST_ITEM_RE, '').replace(/^\[[ xX]\][ \t]?/, '')
  return rest.trim().length > 0
}

export interface StampDecision {
  /** Offsets within the line. */
  from: number
  to: number
  insert: string
}

/**
 * What to do with an item line the caret just left. `base` is the line's text
 * (marker excluded) when the caret entered it.
 *
 * - no content (bullet only): a leftover marker is removed;
 * - unchanged since entry: nothing (visiting never stamps);
 * - changed and unstamped: append `{at:now}`;
 * - changed and stamped: set `ed:now` (unless it equals `at`/`ed`).
 */
export function decideStamp(opts: {
  line: string
  base: string
  now: string
  enabled: boolean
}): StampDecision | null {
  const { line, base, now, enabled } = opts
  if (!LIST_ITEM_RE.test(line)) return null
  const { body, stamp, markerFrom, markerTo } = splitStamp(line)
  if (!hasItemContent(body)) {
    return stamp === null ? null : { from: markerFrom, to: markerTo, insert: '' }
  }
  if (!enabled || body === base) return null
  if (stamp === null)
    return { from: line.length, to: line.length, insert: formatItemStamp({ at: now }) }
  if (now === stamp.at || now === stamp.ed) return null
  return { from: markerFrom, to: markerTo, insert: formatItemStamp({ at: stamp.at, ed: now }) }
}

/** Edits whose line tracking is reliable: typing, paste, deletion (not format/toggle/undo/move). */
function isTrackedEdit(tr: Transaction): boolean {
  if (tr.annotation(Transaction.remote)) return false
  if (tr.isUserEvent('input.format') || tr.isUserEvent('input.toggle-task')) return false
  if (tr.isUserEvent('input.paste') || tr.isUserEvent('input.drop')) {
    // A pasted block is not "writing" one item: its lines are left unstamped.
    let multiline = false
    tr.changes.iterChanges((_a, _b, _c, _d, inserted) => {
      if (inserted.lines > 1) multiline = true
    })
    if (multiline) return false
  }
  return tr.isUserEvent('input') || tr.isUserEvent('delete')
}

interface Visit {
  /** Start of the line the caret is in. */
  from: number
  /** That line's text (marker excluded) when the caret entered it. */
  base: string
}

function visitAt(doc: Text, head: number): Visit {
  const line = doc.lineAt(head)
  return { from: line.from, base: splitStamp(line.text).body }
}

const visitField = StateField.define<Visit>({
  create: (state) => visitAt(state.doc, state.selection.main.head),
  update(v, tr) {
    if (!tr.docChanged && !tr.selection) return v
    const doc = tr.newDoc
    const head = doc.lineAt(tr.newSelection.main.head)
    if (tr.docChanged && !isTrackedEdit(tr))
      return { from: head.from, base: splitStamp(head.text).body }
    const mapped = tr.docChanged ? tr.changes.mapPos(v.from, -1) : v.from
    return mapped === head.from ? v : { from: head.from, base: splitStamp(head.text).body }
  },
})

/** Marks a transaction that holds nothing but a stamp write (so undo can take it back with the edit before it). */
const stampOnly = StateEffect.define<null>()

/** Epoch of the last real edit; `true` in the second slot while the last history step was a stamp-only one. */
const historyField = StateField.define<{ epoch: number; lastWasStampOnly: boolean }>({
  create: () => ({ epoch: 0, lastWasStampOnly: false }),
  update(v, tr) {
    if (tr.isUserEvent('undo') || tr.isUserEvent('redo')) {
      return { epoch: v.epoch, lastWasStampOnly: tr.effects.some((e) => e.is(stampOnly)) }
    }
    if (tr.docChanged) return { epoch: v.epoch + 1, lastWasStampOnly: false }
    return v
  },
})

/** True when the transaction that just ran was an undo/redo of a stamp-only step. */
export function lastHistoryStepWasStamp(state: EditorState): boolean {
  return state.field(historyField, false)?.lastWasStampOnly === true
}

/** Counter that changes on every real edit (undo/redo chaining is only valid while it stays put). */
export function editEpoch(state: EditorState): number {
  return state.field(historyField, false)?.epoch ?? 0
}

function inCode(state: EditorState, lineFrom: number, lineText: string, doc: string): boolean {
  if (findFencedCode(doc).some((r) => r.from <= lineFrom && lineFrom < r.to)) return true
  const indent = lineText.length - lineText.trimStart().length
  const tree = ensureSyntaxTree(state, Math.min(state.doc.length, lineFrom + lineText.length), 30)
  if (tree === null) return false
  for (let n: SyntaxNode | null = tree.resolveInner(lineFrom + indent, 1); n; n = n.parent) {
    if (n.name === 'FencedCode' || n.name === 'CodeBlock') return true
  }
  return false
}

export interface ItemStampOptions {
  /** The `itemTimestamps` setting; off = no new stamps (existing ones still render). */
  enabled: () => boolean
  /** Clock, `YYYY-MM-DDTHH:mm` local (tests). */
  now?: () => string
}

function stampFilter(opts: ItemStampOptions) {
  return EditorState.transactionFilter.of((tr): Transaction | TransactionSpec[] => {
    if (!tr.docChanged && !tr.selection) return tr
    if (tr.isUserEvent('undo') || tr.isUserEvent('redo')) return tr
    if (tr.docChanged && !isTrackedEdit(tr)) return tr
    const visit = tr.startState.field(visitField, false)
    if (visit === undefined) return tr

    const newDoc = tr.newDoc
    const head = newDoc.lineAt(tr.newSelection.main.head)
    const mapped = tr.docChanged ? tr.changes.mapPos(visit.from, -1) : visit.from
    if (mapped === head.from || mapped > newDoc.length) return tr

    const target = newDoc.lineAt(mapped)
    const decision = decideStamp({
      line: target.text,
      base: visit.base,
      now: (opts.now ?? (() => formatLocalStamp(new Date())))(),
      enabled: opts.enabled(),
    })
    if (decision === null) return tr
    if (inCode(tr.state, target.from, target.text, newDoc.toString())) return tr

    const stampSpec: TransactionSpec = {
      changes: {
        from: target.from + decision.from,
        to: target.from + decision.to,
        insert: decision.insert,
      },
      sequential: true,
    }
    if (!tr.docChanged) {
      // Pure navigation: keep the stamp an undo step of its own.
      stampSpec.effects = stampOnly.of(null)
      stampSpec.annotations = isolateHistory.of('full')
    }
    return [
      {
        changes: tr.changes,
        selection: tr.selection,
        effects: tr.effects,
        userEvent: tr.annotation(Transaction.userEvent),
        annotations: [
          ...(tr.annotation(Transaction.addToHistory) === false
            ? [Transaction.addToHistory.of(false)]
            : []),
          ...(tr.annotation(isolateHistory) === undefined
            ? []
            : [isolateHistory.of(tr.annotation(isolateHistory) as 'before' | 'after' | 'full')]),
        ],
        scrollIntoView: tr.scrollIntoView,
      },
      stampSpec,
    ]
  })
}

/**
 * Typing right after a trailing stamp would push it mid-line (and show it as
 * raw text), and a line break right before it would carry it onto the next
 * item. Both insertions are moved to the other side of the marker.
 */
function insertionFilter() {
  return EditorState.transactionFilter.of((tr): Transaction | TransactionSpec => {
    if (!tr.docChanged || !tr.isUserEvent('input') || tr.isUserEvent('input.format')) return tr
    const all: { from: number; to: number; text: string }[] = []
    tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
      all.push({ from: fromA, to: toA, text: inserted.toString() })
    })
    const ch = all[0]
    if (all.length !== 1 || ch.from !== ch.to || ch.text === '') return tr
    const line = tr.startState.doc.lineAt(ch.from)
    if (!LIST_ITEM_RE.test(line.text)) return tr
    const { stamp, markerFrom, markerTo } = splitStamp(line.text)
    if (stamp === null) return tr
    const at = ch.from - line.from
    let pos: number
    if (at === markerTo && !ch.text.includes('\n')) pos = line.from + markerFrom
    else if (at === markerFrom && ch.text.startsWith('\n')) pos = line.from + markerTo
    else return tr
    if (
      findFencedCode(tr.startState.doc.toString()).some(
        (r) => r.from <= line.from && line.from < r.to,
      )
    ) {
      return tr
    }
    return {
      changes: { from: pos, insert: ch.text },
      selection: EditorSelection.cursor(pos + ch.text.length),
      userEvent: tr.annotation(Transaction.userEvent),
      scrollIntoView: tr.scrollIntoView,
    }
  })
}

/** List-item timestamp stamping for markdown notes. */
export function itemStampExtension(opts: ItemStampOptions): Extension {
  return [
    visitField,
    historyField,
    invertedEffects.of((tr) =>
      tr.effects.filter((e) => e.is(stampOnly)).map(() => stampOnly.of(null)),
    ),
    insertionFilter(),
    stampFilter(opts),
  ]
}
