# Design Brief: note-timestamps

> **Round**: 1
> **Created**: 2026-12-08
> **Source-of-truth**: This brief inherits from `.claude/UX-BRIEF.md`. If the two disagree, UX-BRIEF wins — flag and resolve via `/project-ux-brief`.

---

## 1. Scope

Three desktop surfaces for epic 17 (Note Timestamps), covering PLAN.md items `note-time-sidebar`, `note-time-editor-meta`, `note-item-timestamp`:

1. **Sidebar tree row** — each note row shows when the note was last updated.
2. **Editor meta line** — above the open note: when it was created and last updated.
3. **List-item timestamp** — beside each list item (`-`, `*`, `1.`, task): when it was written and, if changed later, when it was last edited.

Out of scope: sorting/filtering by time, mobile layouts (E20), the existing todo completion stamp `✓ dd.mm.yyyy hh:mm` (unchanged), the notes-list view (already shows a relative date).

Related designs: none accepted yet; `mobile-*` items in PLAN.md will later need mobile variants of these.

## 2. Inherits From

From `.claude/UX-BRIEF.md`:
- § 6 Brand & Voice: technical, dense, fast; short dry labels.
- § 7 Visual Direction: dense chrome, calm readable editor content; minimalist; accent used sparingly.
- § 8 Design System: existing violet accent + slate neutrals, `text-xs`/`11px` meta text, Lucide icons, dark/light/system + 9 editor themes, relative date pattern from `NotesList.tsx`, WCAG AA, TR + EN.
- § 5 UX-Relevant Constraints: hidden markup must never surface as raw text.

Designers should read UX-BRIEF.md before consuming this brief.

## 3. Project Invariants (Non-Negotiable)

- Files are the source of truth: the created time lives in the note's frontmatter, the updated time is the file's modified time, item times live in a hidden inline marker — the design only decides presentation — source: `.claude/ARCHITECTURE.md` § Overview; `.claude/epics/17-Note-Timestamps/VISION.md` § 3.
- Hidden markers and frontmatter must never render as raw text; the caret cannot land inside them — source: `.claude/CLAUDE.md` (editor conventions), `src/renderer/editor/highlight.ts`.
- Timestamps must not be selectable or copyable as note text (they are not part of what the user wrote) — source: VISION § 5.
- Locked notes show no content until unlocked; the sidebar row of a locked note may show its updated time (from the file) but nothing from inside it — source: `.claude/ARCHITECTURE.md` § EncryptionService.
- Must work in dark and light mode and under all 9 editor color themes — source: UX-BRIEF § 8.

## 4. Audience

The single developer-user (UX-BRIEF § 2), scanning many notes and long lists quickly; wants time context at a glance without it competing with the content.

## 5. Functional Requirements

**Sidebar row**
- Shows the note's last-updated time, using the relative pattern (today → `14:20`, yesterday, `n days ago`, then short date).
- The existing hover actions (pin sticky, rename, lock, delete) appear on the row's right on hover — the time and the actions must not collide.
- Rows stay one line; long names truncate before the time is hidden.
- Folder rows show no time.

**Editor meta line**
- Shows "Created <date time>" and "Updated <date time>" for the open note (absolute, locale-formatted).
- Today there is a path bar under the tab bar (`ContentPane.tsx`, mono `text-xs` `slate-500`); the design decides whether the meta joins that bar or gets its own line.
- Updated refreshes after each save.
- Notes without frontmatter show the filesystem created time (best effort) — the design may mark it as approximate or not.
- External (non-vault) files and `.txt` notes: show updated only, or both — design decides.

**List-item timestamp**
- Written time shown beside every stamped list item; edited time shown only when it differs from written.
- Must coexist with: task checkboxes (left gutter), the completion stamp `✓ …` at the end of checked items, highlights/colors inside the item, wrapped long items, nested items.
- Compact form for the default view; full date/time available on demand (hover on desktop).
- Items in code blocks, headings, and paragraphs never show a time.

## 6. Required States

| State | Required | Notes |
|-------|----------|-------|
| Default | yes | all three surfaces |
| Hover | yes | sidebar row (time vs actions), item stamp (full date/time) |
| Focus (keyboard) | yes | sidebar row keyboard focus; caret on a stamped item line |
| Disabled | yes | item stamps turned off in settings → existing stamps: visible or hidden (design decides) |
| Loading | n/a | times are available with the file list / document |
| Empty | yes | note without frontmatter (fallback created time); item not yet stamped (being typed) |
| Error | n/a | no failing operation |
| Success | n/a | no confirmation moment |
| Mobile breakpoint | n/a | mobile is E20 (`mobile-*` designs) |
| Tablet breakpoint | n/a | |
| Desktop breakpoint | yes | narrow sidebar (min ~18% of window) and wide |
| Dark mode | yes | plus light mode and at least one editor theme (e.g. Solarized Light) |

## 7. Interactions

- Sidebar: on row hover, actions take precedence over the time (design decides: replace, shift, or fade).
- Item stamp: appears when the caret leaves a newly written item; edited time updates when the caret leaves a changed item — no animation beyond a subtle fade at most.
- Hover on an item stamp shows the full date and time (tooltip; desktop only).
- Timestamps are not clickable in this round.

## 8. Copy & Voice

Voice: dry, compact (UX-BRIEF § 6). Key strings (TR / EN), final wording may be shortened by the design:
- Created / Oluşturuldu
- Updated / Güncellendi
- Edited / Düzenlendi
- Yesterday / Dün; n days ago / n gün önce (existing keys `common.time.*`)

## 9. Platform & Responsive

Desktop (Electron, Windows + macOS). Sidebar width is user-resizable; the design must hold at the narrow end.

## 10. Constraints

- WCAG AA: meta text ≥ 4.5:1 contrast against its background in dark and light modes.
- Timestamps must not shift note content horizontally when they appear (no reflow of the item text).
- Rendering cost: hundreds of stamped items in one note must stay smooth (prefer CSS-only presentation).

## 11. Open Questions

- Item stamp position: end of line (right-aligned or inline after text) vs left gutter.
- Item stamp visibility: always visible vs visible on hover/caret line only.
- Editor meta: merged into the path bar vs its own line.
- Whether the fallback created time is marked as approximate.

## 12. Acceptance Criteria

The returned design will be accepted by `/design-intake` only if it demonstrates:

- [ ] All required states (per § 6)
- [ ] Compliance with all project invariants (per § 3)
- [ ] Functional requirements covered (per § 5)
- [ ] Voice aligned with UX-BRIEF (per § 8)
- [ ] Interactions specified (per § 7)
- [ ] Open questions resolved or explicitly deferred (per § 11)

## 13. References

- Project UX brief: `.claude/UX-BRIEF.md`
- Epic vision: `.claude/epics/17-Note-Timestamps/VISION.md`
- Architecture: `.claude/ARCHITECTURE.md`
- Vision: `.claude/PROJECT-VISION.md`
- Conventions: `.claude/CLAUDE.md`
- Existing surfaces: `src/renderer/components/Sidebar.tsx` (rows), `ContentPane.tsx` (path bar), `NotesList.tsx` (relative date), `editor/checkboxWidget.ts` (completion stamp)
