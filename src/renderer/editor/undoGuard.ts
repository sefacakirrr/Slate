import { redo, undo } from '@codemirror/commands'
import { Prec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { editEpoch, lastHistoryStepWasStamp } from './itemStamp'

/**
 * Makes CodeMirror the sole owner of undo/redo.
 *
 * `historyKeymap`'s `undo` returns false when CM's history is empty (a fresh
 * tab, or after undoing everything). The keydown then falls through to
 * Chromium's native contenteditable undo — whose stack still holds DOM edits
 * from typing, possibly in *another* tab's document since all tabs share one
 * view via `view.setState`. Replaying those on CM's DOM corrupts it and hidden
 * formatting markers come back as raw text. So: always claim the keys, and
 * cancel any `historyUndo`/`historyRedo` beforeinput (menu/OS-triggered).
 */
export function undoGuardExtension() {
  // A list-item stamp written on leaving an item is a history step of its own;
  // undoing it also takes back the edit it stamped (and redo restores both).
  const chained = new WeakMap<EditorView, number>()
  const runUndo = (view: EditorView) => {
    undo(view)
    if (lastHistoryStepWasStamp(view.state)) {
      const epoch = editEpoch(view.state)
      if (undo(view)) chained.set(view, epoch)
    }
    return true
  }
  const runRedo = (view: EditorView) => {
    redo(view)
    const pending = chained.get(view)
    chained.delete(view)
    if (pending !== undefined && pending === editEpoch(view.state)) redo(view)
    return true
  }
  return [
    Prec.highest(
      keymap.of([
        { key: 'Mod-z', run: runUndo, preventDefault: true },
        { key: 'Mod-y', run: runRedo, preventDefault: true },
        { key: 'Mod-Shift-z', run: runRedo, preventDefault: true },
      ]),
    ),
    Prec.highest(
      EditorView.domEventHandlers({
        beforeinput(event, view) {
          if (event.inputType === 'historyUndo') {
            event.preventDefault()
            runUndo(view)
            return true
          }
          if (event.inputType === 'historyRedo') {
            event.preventDefault()
            runRedo(view)
            return true
          }
          return false
        },
      }),
    ),
  ]
}
