# Epic 17: Note Timestamps

> **Status**: Planning
> **Created**: 2026-12-08
> **Baseline**: `bed62d3` (revert point if epic is abandoned)
> **Target release**: v0.1.18 (together with the formatting-marker nesting fix `edbc972`)

---

## 1. Summary

**Problem**: The user can't see when a note, or an item inside it, was written or last changed. Only checked todos carry a time (`✓ 08.12.2026 10:56`, `checkboxWidget.ts`). The modified date shows only in the secondary notes-list view (`NotesList.tsx:82`); the sidebar tree and the editor show nothing, and a note's creation time isn't kept anywhere that survives OneDrive sync or a copy.

**Vision**: Every note shows when it was created and last updated, in the sidebar tree and above the editor. Every list item shows when it was written and, if changed later, when it was last edited. The creation time travels with the file, so it stays correct on another machine and later on the phone (E19+).

**Key Deliverables**:
1. Per-note created time stored as frontmatter (`created:`) in new notes, hidden in the editor and ignored by search, snippets, and titles.
2. Per-note created/updated shown in the sidebar tree and in a meta line above the editor.
3. Per-list-item written/edited timestamps as a hidden inline marker, stamped on leaving the item.
4. A setting to turn list-item timestamps off.

---

## 2. Exploration Findings

> Codebase exploration performed 2026-12-08 via /epic-create

### Relevant Components
- **`NoteListItem.mtime`** (`src/shared/types.ts:27-32`): already carries the file's modified time to the renderer; `NotesList.tsx:9-21` formats it relative (today → time, yesterday, n days, short date).
- **Todo completion stamp** (`src/renderer/editor/checkboxWidget.ts:14, 161, 178, 213`): visible ` ✓ dd.mm.yyyy hh:mm` appended to a checked item. Stays as-is.
- **Hidden-marker engine** (`src/renderer/editor/highlight.ts`): `collectMarkup` hides marker text, `atomicRanges` keeps the caret out of it, `markerDeletionFilter` / `planMarkerDeletion` keep markers from being orphaned, `balanceFormatRange` keeps format wraps nested. The item stamp must plug into this engine, not a parallel one.
- **Note creation paths**: `vault:createNote` (`handlers.ts:229`), `capture:save` (`handlers.ts:411`), daily notes (`handlers.ts:558-594`), importers (`ImportService`).
- **Search/index** (`IndexService`, `SearchService`) and snippet/title derivation read raw file content.
- **Encryption** (`EncryptionService`): `.md.enc` seals the whole file; frontmatter lives inside the ciphertext.

### Current Implementation
No frontmatter support anywhere (`grep` finds only YAML language detection in `detectLanguage.ts`). Note created time is not stored. Modified time is filesystem `mtime`.

### Gaps Identified
- No created time that survives sync/copy.
- No timestamp in the sidebar tree or editor.
- No per-item time except on todo completion.
- Frontmatter, once written, would leak into the editor view, search results, snippets, and possibly titles.

### Patterns to Follow
- Hidden inline markers with atomic ranges and deletion planning (`highlight.ts`), same as `{color:}` / `{size:}` / `{align:}`.
- Relative date formatting and i18n keys from `NotesList.tsx` (`common.time.*`).
- Settings flag pattern (`SettingsService` typed accessors + `settings:get/set*` IPC + settings store), like `autoSave`.

---

## 3. Architecture

### Current State
```
file.md ── mtime ──▶ NoteListItem.mtime ──▶ NotesList (list view only)
editor: todo check ──▶ " ✓ dd.mm.yyyy hh:mm" (visible text)
```

### Target State
```
file.md
  ---                        ◀── written once on create (create / capture / daily / import)
  created: 2026-12-08T10:56
  ---
  - item {at:2026-12-05T14:20|ed:2026-12-08T10:41}   ◀── hidden marker, stamped on line leave

main:  frontmatter parse (pure helper) ─▶ index/search/snippet skip the block
       NoteListItem { mtime, created? }  (created: frontmatter ▸ fs birthtime fallback)
renderer:
  Sidebar tree row ──▶ short updated date
  Editor meta line ──▶ "Created … · Updated …"
  CM6: frontmatter hidden (atomic) · item stamp hidden + rendered as a muted label
```

The frontmatter parser is a pure function in shared-able code (main + renderer + later mobile) — the shared package stays types-only, so it lives where both sides can import it without breaking that rule (decided in /epic-plan).

---

## 4. Success Criteria

| # | Criterion | Verification |
|---|-----------|-------------|
| 1 | A note created via sidebar, quick capture, daily note, or import has `created:` frontmatter; it is invisible in the editor, search results, snippets, and the title | Unit (parser, index) + E2E (create → open → no `---` visible; search for "created" finds nothing) |
| 2 | Existing notes without frontmatter are never rewritten by this feature; their created time falls back to the filesystem | Unit + E2E (open + save an old note → no frontmatter added) |
| 3 | The sidebar tree and editor meta line show created/updated; updated refreshes after a save | E2E |
| 4 | Typing a list item and pressing Enter stamps it; editing a stamped item and leaving it adds/updates the edited time; Ctrl+Z undoes text and stamp in one step; the marker never shows raw | Unit + E2E |
| 5 | Headings, paragraphs, code blocks, blank lines, and `.txt` notes never get stamps | Unit |
| 6 | The setting turns item stamping off (existing stamps still render) | E2E |
| 7 | Locked notes keep their frontmatter and stamps through lock/unlock | Unit (EncryptionService round-trip) |
| 8 | Shipped UI matches the accepted design specs | /design-verify |
| 9 | All existing unit + E2E tests stay green | `npm run test`, `npm run test:e2e` |

---

## 5. Scope

### In Scope
- Frontmatter `created:` on every new note (all creation paths); hidden + ignored by index/search/snippet/title.
- `NoteListItem.created` (frontmatter, else filesystem birthtime).
- Sidebar tree updated date; editor meta line with created + updated.
- List-item (`-`, `*`, `+`, `1.`, task) written/edited hidden marker; stamped when the caret leaves a non-empty item, edited time only when the text changed; edited shown only when different from written.
- Setting: list-item timestamps on/off (default on).
- TR + EN strings.

### Out of Scope
- Sorting / filtering by time — not asked; later if needed.
- Bulk-writing frontmatter into existing notes — would change every file's mtime and sync the whole vault.
- Paragraph / heading timestamps — clutter; user chose list items only.
- Changing the todo `✓` completion stamp — works today, users' notes already contain it.
- Sync and mobile (E18–E20).

### Design coverage
UI surfaces `note-time-sidebar`, `note-time-editor-meta`, `note-item-timestamp` are added to `.claude/designs/PLAN.md` as `planned` (option 2 of the design gap check). A quick design round (brief → mockups → intake) runs before any UI implementation phase.

### Workflow subsystems
- Database subsystem: out of scope (no Figma design; SQLite is a derived index).
- API subsystem: out of scope (no Figma design; IPC only).

---

## 6. Risks & Open Questions

| Risk | Impact | Mitigation |
|------|--------|------------|
| Hidden item marker interacts with Enter, paste, line moves, undo, and the deletion filter | Orphaned or raw markers, the class of bug fixed in `edbc972` | Reuse `collectMarkup` / `planMarkerDeletion`; stamp in one transaction with the edit's history event; E2E per interaction |
| Frontmatter leaks into search, snippets, or titles | Search results show `created:`; snippets start with `---` | Single pure parser used by index, snippet, title; tests on each |
| Stamping on "line leave" mis-detects edits (IME composition, multi-cursor, programmatic changes) | Wrong or missing edited times | Compare item text on enter vs leave; skip non-user transactions; skip `input.format` |
| Filesystem birthtime is wrong for synced/copied old notes | Misleading created date on old notes | Accepted; documented as best-effort for notes without frontmatter |
| Frontmatter makes notes look different in other markdown editors | Minor visual noise outside Slate | Standard YAML frontmatter — most editors hide or render it as metadata |
| Open: marker syntax (`{at:…|ed:…}` vs other) and where the shared parser lives | — | Decide in /epic-plan |
