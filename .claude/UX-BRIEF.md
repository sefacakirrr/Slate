# UX Brief: Slate

> **Status**: Initial brief (reverse-derived from the shipped v0.1.17 UI + dialogue)
> **Created**: 2026-12-08
> **Skill**: /project-ux-brief
> **Inputs**: PROJECT-VISION.md, TECHSTACK.md, ARCHITECTURE.md, `src/renderer/` (existing visual system)
> **Readers**: Design team, AI design agents

## 1. Product Context

Slate is a personal, local-first notes app for both code notes and life notes. Notes are plain markdown files in a vault folder, edited in a live-preview (WYSIWYG-style) editor with first-class code blocks, searchable in under 2 seconds, and capturable from anywhere in under 5 seconds. A desktop app (Electron) is shipped; an Android companion app is planned, syncing through the user's own OneDrive (PROJECT-VISION § Core Value Proposition, § Scope).

## 2. Audience

- **Primary and only user**: a developer who keeps code snippets, configs, and dev context next to todos, ideas, and personal notes (PROJECT-VISION § Target Audience).
- Uses the desktop daily; wants the same notes on the phone to read, capture, and edit on the go.
- Not designed for teams, sharing, or non-technical users.

## 3. Platform & Form Factor

- **Desktop** (shipped): Electron on Windows and macOS. Frameless window with a custom title bar, resizable sidebar + content split, tabbed editor, plus secondary windows (quick capture, always-on-top sticky notes) (TECHSTACK § Runtime, ARCHITECTURE § WindowManager).
- **Android** (planned, E19–E20): Capacitor WebView running the same React renderer; phone form factor, touch input, on-screen keyboard. iOS later from the same code (TECHSTACK § Mobile companion).

## 4. Critical Capabilities

- Vault: folder tree, create / rename / move / delete notes and folders, in-app trash (PROJECT-VISION § Scope).
- Editor: live-preview markdown, hidden formatting markers, highlight palette, text color, font size, alignment, task lists with completion stamps, code blocks with syntax highlighting, images and attachments.
- Tabs (desktop), full-text search, `#hashtag` tags.
- Quick capture (global hotkey, desktop).
- Locked (encrypted) notes behind a single vault password — no recovery.
- Sticky notes (desktop only).
- Calendar / daily notes and reminders.
- Settings: theme, language, font size, auto-save, editor color theme.
- Planned: note and list-item timestamps (E17), mobile companion + OneDrive sync (E18–E20).

## 5. UX-Relevant Constraints

- **Speed budgets**: quick capture under 5 s from keystroke to saved; search results under 2 s (PROJECT-VISION § Success Criteria).
- **Files are the source of truth**: anything the UI shows must be derivable from the vault files or rebuildable; hidden markup must never surface as raw text (ARCHITECTURE § Overview).
- **Locked notes**: content unavailable until unlocked; forgetting the password is permanent — warnings must be unmistakable (PROJECT-VISION § Risks).
- **Sync (planned)**: changes from another device can arrive at any time; conflicting edits produce a conflict copy rather than a silent overwrite (ARCHITECTURE § SyncService).
- **Desktop-only features** (sticky notes, global hotkey, tray, quick-capture window, Open With, OS recycle bin, launch at login, updates) do not exist on mobile and must not appear there.
- **Accessibility**: WCAG AA (§ 8).

## 6. Brand & Voice

- **Personality**: technical, dense, fast — a developer's tool, not a lifestyle app.
- **Voice**: short, precise, dry UI copy; labels over sentences; no exclamation marks or cheerleading. Warnings (locked notes, deletes) are direct and unambiguous.
- **Identity**: a violet brand accent and the app icon's purple identity (see § 8). No separate brand guide exists.

## 7. Visual Direction

- **References**: VS Code / Sublime Text (density, keyboard-first, themeable), Obsidian (dark file tree + editor, markdown notes), Bear / Apple Notes (calm typography, readable prose), Notion (inline formatting feel).
- **Interpretation** (the references span dense and spacious): the **app chrome** (sidebar, tabs, toolbars, meta text) follows the dense developer-tool end — compact rows, small type, muted secondary text. The **editor content** follows the calm, readable end — prose and lists must read comfortably. Notion is a reference for inline formatting interactions, not for weight: PROJECT-VISION § Problem names Notion as "heavy, slow to open".
- **Aesthetic axis**: minimalist; dense chrome; neutral surfaces with a single bold accent used sparingly.
- **Anti-references**: heavy, slow, opinionated-structure tools (PROJECT-VISION § Problem).

## 8. Design System

**Adopt the existing system shipped in `src/renderer/` — do not build a new one.** New surfaces reuse it:

- **Accent**: violet scale `accent-100…700` (`src/renderer/index.css` `@theme`), reserved for interactive, active, and brand moments — never large fills.
- **Neutrals**: Tailwind `slate` with retuned dark end (`slate-700…950`); dark-mode ground is `slate-950`. Text hierarchy in use: `slate-200/300` primary, `slate-400/500` secondary/meta, `slate-600/700` disabled/dividers (dark mode); mirrored darker values in light mode.
- **Type**: system UI font; chrome mostly `text-xs` / `text-sm` / `11px`; editor content follows the user's font-size setting.
- **Icons**: Lucide.
- **Themes**: dark, light, system, plus 9 editor color themes (`src/renderer/editor/colorThemes.ts`: Dracula, Nord, Monokai, Solarized dark/light, GitHub Dark, One Dark, defaults). Every new surface must work in both dark and light and stay legible under the editor themes.
- **Existing patterns to reuse**: relative date formatting in `NotesList.tsx` (time today → "yesterday" → "n days ago" → short date); the hidden-marker system for inline markup; the task completion stamp `✓ dd.mm.yyyy hh:mm`; tooltips disabled on touch (`TooltipLayer.tsx`).
- **Accessibility target**: WCAG AA — text contrast ≥ 4.5:1 (≥ 3:1 for large text), full keyboard operability on desktop, touch targets ≥ 44 px on mobile, no information conveyed by color alone.
- **Internationalization**: Turkish and English for all strings; dates and times follow the active locale; no RTL.

## 9. Key User Flows

1. Capture a thought fast (desktop quick capture; mobile new-note entry point).
2. Find a note (search, tags, folder tree) and open it.
3. Write and format a note (inline formatting, tasks, code blocks) without markup leaking.
4. See when a note and its items were written or changed (E17).
5. Lock / unlock a sensitive note.
6. Read and edit the same notes on the phone, with sync state and conflicts visible (E19–E20).

## 10. Information Architecture

- **Desktop**: title bar → left sidebar (folder tree, tags, calendar, trash, list views) → content pane (tab bar + editor). Settings, search, and import are overlay panels.
- **Mobile**: Open — design team to propose (planned items `mobile-shell-layout`, `mobile-note-actions` in `.claude/designs/PLAN.md`). Constraint: no tab bar or resizable split on a phone.

## 11. Platform-Specific Notes

- **Desktop-first**; mobile is a companion, not parity (PROJECT-VISION § Target Audience).
- **Mobile look**: Slate's own visual language (same accent, neutrals, type, themes) on Android and later iOS — not Material or HIG. Only navigation and touch patterns adapt: hover-only actions, right-click menus, HTML5 drag-and-drop, and the floating selection toolbar must get touch equivalents.
- **Dark mode**: required on every platform; light mode and system mode equally supported.

## 12. Out-of-Scope

- Marketing site, app-store listing assets.
- Web / browser version (PROJECT-VISION § What We're NOT Building).
- Collaboration or sharing UI.
- A plugin or theming SDK.

## 13. Open Questions

- Mobile information architecture (§ 10) — to be proposed in the mobile design items.

## 14. References Back

- PROJECT-VISION: `.claude/PROJECT-VISION.md`
- TECHSTACK: `.claude/TECHSTACK.md`
- ARCHITECTURE: `.claude/ARCHITECTURE.md`
- Project conventions: `.claude/CLAUDE.md`
- Existing visual system: `src/renderer/index.css`, `src/renderer/editor/colorThemes.ts`, `src/renderer/components/`
- Design backlog: `.claude/designs/PLAN.md`
