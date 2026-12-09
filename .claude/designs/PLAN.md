# Design Plan

> **Project**: Slate
> **Last updated**: 2026-12-08
> **Skill**: /design-plan (bootstrapped by /epic-create "Desktop Sync Readiness")

The index of design work. Per-design folders at `.claude/designs/<name>/` hold artifacts (BRIEF, SPEC, refs/) and narrative (CURRENT.md). This file is the lifecycle index — one row per design, one state per row.

## Lifecycle states

- `planned` — known need, brief not yet drafted (folder may not exist yet)
- `briefing` — BRIEF.md being written or revised (/design-brief active)
- `commissioned` — brief sent to design source, awaiting return
- `returned` — design back in refs/round-N/, awaiting /design-intake
- `accepted` — spec exists (`SPEC.md`; for `Origin: figma`, a DESIGN-HANDOVER anchor or Figma node; for `Origin: inherited`, an upstream path plus commit SHA), awaiting implementation
- `revising` — /design-intake rejected the returned design; new round expected
- `implemented` — code matches SPEC, awaiting /design-verify
- `done` — /design-verify PASS; design closed for this round
- `abandoned` — work explicitly dropped (folder retained as archive)

## State transitions

- `planned → briefing`: /design-brief (new brief)
- `briefing → commissioned`: user marks brief sent (/design-brief end-of-run prompt, or manual)
- `commissioned → returned`: /design-intake on artifact receipt (before audit)
- `returned → accepted | revising`: /design-intake verdict
- `revising → briefing`: /design-brief revision round
- `accepted → implemented`: sprint/epic close that built the UI references this design
- `accepted | implemented → done`: /design-verify PASS (a FAIL leaves the state; it is recorded in the VERIFY log)
- `accepted | implemented | done`, re-opened by /design-brief: no change until /design-intake accepts the new round (then `accepted`); a rejected re-opened round keeps the state
- `any → abandoned`: explicit user decision

---

## Items

### note-time-sidebar

- **State**: accepted
- **Added**: 2026-12-08 (by /epic-create "Note Timestamps")
- **Folder**: .claude/designs/note-timestamps/ (shared brief)
- **Round**: 1
- **Spec**: .claude/designs/note-timestamps/SPEC.md (1A · 2A · 3A)
- **Last transition**: 2026-12-08 — commissioned → returned → accepted
- **Source**: epic VISION "17-Note-Timestamps"
- **Rationale**: show each note's last-updated time next to its name in the sidebar tree.

### note-time-editor-meta

- **State**: accepted
- **Added**: 2026-12-08 (by /epic-create "Note Timestamps")
- **Folder**: .claude/designs/note-timestamps/ (shared brief)
- **Round**: 1
- **Spec**: .claude/designs/note-timestamps/SPEC.md (1A · 2A · 3A)
- **Last transition**: 2026-12-08 — commissioned → returned → accepted
- **Source**: epic VISION "17-Note-Timestamps"
- **Rationale**: a "Created · Updated" meta line above the editor for the open note.

### note-item-timestamp

- **State**: accepted
- **Added**: 2026-12-08 (by /epic-create "Note Timestamps")
- **Folder**: .claude/designs/note-timestamps/ (shared brief)
- **Round**: 1
- **Spec**: .claude/designs/note-timestamps/SPEC.md (1A · 2A · 3A)
- **Last transition**: 2026-12-08 — commissioned → returned → accepted
- **Source**: epic VISION "17-Note-Timestamps"
- **Rationale**: how a list item's written / edited time renders inline (muted label beside the item, edited shown only when different).

### external-change-notice

- **State**: planned
- **Added**: 2026-12-08 (by /epic-create "Desktop Sync Readiness")
- **Folder**: not yet scaffolded
- **Source**: epic "Desktop Sync Readiness" (E18, proposed — VISION not yet written)
- **Rationale**: an open tab whose file was deleted or renamed on disk (another device via OneDrive) must tell the user instead of silently recreating the file on save; needs a designed notice/tab state.

### mobile-shell-layout

- **State**: planned
- **Added**: 2026-12-08 (by /epic-create "Desktop Sync Readiness")
- **Folder**: not yet scaffolded
- **Source**: ROADMAP § Mobile Companion & Sync (E19 Mobile UI)
- **Rationale**: phone navigation replacing the desktop shell (title bar, resizable sidebar panel, tab bar): notes list / folder drawer → note screen, search and new-note entry points.

### mobile-note-actions

- **State**: planned
- **Added**: 2026-12-08 (by /epic-create "Desktop Sync Readiness")
- **Folder**: not yet scaffolded
- **Source**: ROADMAP § Mobile Companion & Sync (E19 Mobile UI)
- **Rationale**: rename / lock / delete / move are hover-only buttons and HTML5 drag-and-drop on desktop — unreachable on touch; needs a long-press / action-sheet pattern.

### mobile-editor-toolbar

- **State**: planned
- **Added**: 2026-12-08 (by /epic-create "Desktop Sync Readiness")
- **Folder**: not yet scaffolded
- **Source**: ROADMAP § Mobile Companion & Sync (E19 Mobile UI)
- **Rationale**: the floating selection toolbar assumes mouse/keyboard selection and a ≥340px editor and collides with Android's native selection menu; needs a touch formatting bar (e.g. above the keyboard).

### mobile-sync-account

- **State**: planned
- **Added**: 2026-12-08 (by /epic-create "Desktop Sync Readiness")
- **Folder**: not yet scaffolded
- **Source**: ROADMAP § Mobile Companion & Sync (E18/E19)
- **Rationale**: OneDrive sign-in, vault folder selection, sync status / "Sync now", and the conflict-copy notice on the phone.

### mobile-settings

- **State**: planned
- **Added**: 2026-12-08 (by /epic-create "Desktop Sync Readiness")
- **Folder**: not yet scaffolded
- **Source**: ROADMAP § Mobile Companion & Sync (E19 Mobile UI)
- **Rationale**: mobile settings without the desktop-only items (launch at login, close to tray, updates, global hotkey).

### background-image-chrome

- **State**: implemented (design rule waived)
- **Added**: 2026-12-08 (user request, direct implementation)
- **Folder**: none
- **Spec**: none — **user waiver 2026-12-08**: small extension of the existing Settings "Background image" section; user chose to skip /design-brief.
- **Source**: user request — image hidden in the editor and drawn over the title bar/sidebar text.
- **Rationale**: background image moved behind all UI; translucent chrome when an image is set; blurred image in the editor (Settings toggle + blur slider, tab-bar quick toggle); per-area text colours for tabs, sidebar, and title bar.

### update-bar-available

- **State**: accepted
- **Added**: 2026-12-09 (user request, direct implementation)
- **Folder**: none
- **Spec**: none — user-approved mock in conversation 2026-12-09; reuses the `downloaded` row layout of `UpdateBar` (same classes), with an `available` row: "New version {version} available" + "Download and install" (or "Download" opening Releases on the macOS manual fallback).
- **Last transition**: 2026-12-09 — accepted
- **Source**: user decision — updates never download or install on their own on either platform.
- **Rationale**: surface the new-version state in the update bar so the user starts the download explicitly.
