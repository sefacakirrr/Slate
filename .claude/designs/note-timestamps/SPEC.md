# Design Spec: note-timestamps

> **Accepted**: 2026-12-08 (round 1, user choice 1A · 2A · 3A)
> **Brief**: `BRIEF.md` round 1
> **Source**: Claude HTML mockups — https://claude.ai/code/artifact/433eca94-6109-42b2-85bd-63ab3997e178
> **Covers PLAN.md items**: note-time-sidebar, note-time-editor-meta, note-item-timestamp

## Shared tokens

- Meta text: 11px (sidebar, item stamp) / 11.5px (path bar meta), system UI font, `font-variant-numeric: tabular-nums`, no wrap.
- Meta color: dark `slate-400`, light `slate-500` (WCAG AA on their grounds). Emphasised values in the path bar (`<b>`): font-weight 500, dark `slate-300`, light `slate-800`.
- Relative format (sidebar): today → `HH:mm` · yesterday → "Dün"/"Yesterday" · < 7 days → "n gün önce"/"n days ago" · older → locale short date (`5 Ara` / `Dec 5`). Reuse `NotesList.tsx` `formatDate` (move it to a shared renderer util).
- Absolute format (path bar): `dd.MM.yyyy HH:mm` (TR) / locale equivalent (EN).
- Approximate created (no frontmatter): prefixed `~`, dotted underline, tooltip "Bu notta oluşturulma bilgisi yok; dosya sisteminden tahmin edildi" / "No creation date in this note; estimated from the file system".

## 1A — Sidebar tree row

- Note rows only (folders none). Time sits at the row's right end, after the truncating name (`flex: none`); the name truncates first.
- On row hover (and keyboard focus of the row), the time is hidden and the existing action buttons take its place. No animation.
- Active row: time keeps the meta color (not the accent).
- Locked notes: show the file's updated time (from the file, no decryption).

## 2A — Editor meta in the path bar

- Inside the existing path bar under the tab bar (`ContentPane.tsx`), right-aligned after the path: `Oluşturuldu <b>{created}</b> · Güncellendi <b>{updated}</b>` (EN: `Created … · Updated …`).
- The path truncates first (`min-width: 0`, ellipsis); the meta never wraps.
- External (non-vault) files: show only `Güncellendi …`.
- Updated refreshes after every successful save of the active note.

## 3A — List-item timestamp

- Only list items (`-`, `*`, `+`, `1.`, task items); never headings, paragraphs, code (fenced/indented/inline), blank lines, or `.txt` notes.
- Rendered at the end of the item's line, right-aligned in the editor's content width, 11px meta style, separated from the text by ≥ 12px; the item text never shifts when the stamp appears; a long item wraps to the left of the stamp.
- Compact form: `dd.MM HH:mm`; if edited and different from written: `dd.MM HH:mm · ✎ dd.MM HH:mm`.
- Tooltip (desktop hover): `Yazıldı d MMMM yyyy HH:mm · Düzenlendi d MMMM yyyy HH:mm` (EN: `Written … · Edited …`).
- Always visible (not caret-only). Not selectable, not copyable, caret cannot enter it.
- Checked todos keep the existing `✓ dd.mm.yyyy hh:mm` text stamp; the item stamp renders after it.
- Setting "list-item timestamps" off: no new stamps are written; existing stamps still render.

## States

| State | Spec |
|---|---|
| Default | as above |
| Hover | 1A: actions replace time · 3A: tooltip |
| Focus | 1A: row focus behaves like hover |
| Disabled | setting off → stamping off, rendering on |
| Empty | no frontmatter → `~` approximate created; unstamped item → nothing shown |
| Dark / light | tokens above; legible under all editor themes (meta color from the app tokens, not the editor theme) |
