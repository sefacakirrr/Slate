# E17 implementation contract (shared by all parts)

Read with: `VISION.md` (this folder) and `.claude/designs/note-timestamps/SPEC.md`.
Project rules: `.claude/CLAUDE.md`. Tests: `npm run test` (never call vitest directly). Typecheck: `npm run typecheck`. Lint changed files: `npx biome check <files>` (never `--write --unsafe`).

## Data formats (owned by Part A, used by all)

### Frontmatter — `src/shared/frontmatter.ts` (pure, no fs/DOM)
A note may start with a YAML frontmatter block:
```
---
created: 2026-12-08T10:56
---
```
- Only recognised when the file's first line is exactly `---` and a later line is exactly `---` (LF or CRLF).
- `created` value: local time `YYYY-MM-DDTHH:mm`.
- Exports:
  - `parseFrontmatter(text): { created: string | null; bodyStart: number; raw: string } | null` — `bodyStart` = index of the first char after the closing `---` line's newline; `null` when no block.
  - `stripFrontmatter(text): string` — body only.
  - `withCreatedFrontmatter(body: string, created: string): string` — prepends the block.
  - `formatLocalStamp(date: Date): string` — `YYYY-MM-DDTHH:mm` local.
  - `parseLocalStamp(s: string): number | null` — epoch ms.

### List-item stamp marker — `src/shared/itemStamp.ts` (pure)
- Marker at the very end of a list-item line: `{at:YYYY-MM-DDTHH:mm}` or `{at:YYYY-MM-DDTHH:mm|ed:YYYY-MM-DDTHH:mm}`, preceded by one space.
- Exports: `ITEM_STAMP_RE` (global, multiline, matches ` {at:…(|ed:…)?}` at line end), `parseItemStamp(s)`, `formatItemStamp({ at, ed? })`, `LIST_ITEM_RE` (line starts with optional indent + `-`/`*`/`+`/`\d+.` + space).

## IPC additions (owned by Part A)

- Type `NoteTime = { path: string; mtime: number; created: number; createdApprox: boolean }` in `src/shared/types.ts`.
  - `created` = frontmatter `created` if present, else file `birthtime` (approx = true). Locked `.md.enc` notes: birthtime, approx = true.
- `vault:noteTimes` → `NoteTime[]` for every note in the vault (read only the first ~512 bytes of each file for frontmatter).
- `vault:noteTime` (request: path) → `NoteTime` (single refresh after save/open; works for external absolute paths too: mtime from stat, created approx).
- Settings: `settings:getItemTimestamps` / `settings:setItemTimestamps` (boolean, default `true`) — same pattern as autoSave.
- `api.vault.noteTimes()`, `api.vault.noteTime(path)`, `api.settings.getItemTimestamps()`, `api.settings.setItemTimestamps(v)` exposed in preload and typed in `Api`.

## Renderer state (owned by Part C)

- `useVaultStore` gains `times: Record<string, NoteTime>` loaded together with the note list (`vaultStore.ts` load) and `refreshTime(path)` (calls `api.vault.noteTime`, updates the map).
- `useSettingsStore` (or the store that owns `autoSave`) gains `itemTimestamps: boolean` + `setItemTimestamps(v)`. Part B reads exactly this field name.
- i18n keys (TR + EN), created by Part C, used by Part B:
  - `editor.itemStamp.written` = "Yazıldı" / "Written"
  - `editor.itemStamp.edited` = "Düzenlendi" / "Edited"
  - `app.noteTime.created` = "Oluşturuldu" / "Created"
  - `app.noteTime.updated` = "Güncellendi" / "Updated"
  - `app.noteTime.approx` = "Bu notta oluşturulma bilgisi yok; dosya sisteminden tahmin edildi" / "No creation date in this note; estimated from the file system"
  - `settings.itemTimestamps.label` = "Liste maddelerine zaman ekle" / "Timestamp list items"
  - `settings.itemTimestamps.hint` = "Kapalıyken yeni zaman eklenmez; mevcut zamanlar görünmeye devam eder." / "When off, no new timestamps are added; existing ones stay visible."

## File ownership (do not edit another part's files)

- **Part A (data/main)**: `src/shared/frontmatter.ts`, `src/shared/itemStamp.ts`, `src/shared/types.ts`, `src/shared/ipc.ts`, `src/preload/index.ts`, everything in `src/main/**` (VaultService, IndexService/SearchService/snippets/title, SettingsService, handlers, ImportService/importers, capture, daily notes), their tests.
- **Part B (editor)**: everything in `src/renderer/editor/**` (incl. `EditorHost.tsx`, `highlight.ts`, `checkboxWidget.ts`, `setup.ts`), their tests.
- **Part C (UI)**: `src/renderer/components/**`, `src/renderer/stores/**`, `src/renderer/i18n/**`, a new `src/renderer/lib/time.ts` (shared formatters), their tests.
- E2E specs: Part B writes `e2e/item-timestamps.spec.ts`; Part C writes `e2e/note-times.spec.ts`. Do not edit other specs except to fix a break you caused.
