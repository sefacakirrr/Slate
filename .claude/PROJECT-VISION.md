# Project Vision: Slate

> **Status**: Inception
> **Created**: 2026-05-18
> **Revised**: 2026-12-08 — mobile companion + sync via the user's own OneDrive (/project-revise)
> **Skill**: /project-vision

## Problem

Notes get scattered across multiple tools. Code notes land in Sublime or VS Code. Life notes and todos end up in Notion or Coda. Switching between apps for "where did I put that snippet?" or "where did I write down that idea?" is constant friction. Existing options fail in different ways:

- **Notion / Coda** — cloud-bound, heavy, opinionated structure, slow to open, friction to capture.
- **Sublime / VS Code** — great for code, not built for prose or life notes, no unified note library, no quick-capture concept.
- **Obsidian / Logseq / Bear / others** — closer to the goal, but each carries its own assumptions (graph database, vault complexity, ecosystem plugins, opinionated formats).

The user wants one **personal**, **local**, **frictionless** place that handles code and life notes equally well — without a vendor cloud, without complexity, without thinking about where to save anything.

## Core Value Proposition

A unified, frictionless, local-first notes app for both code and life — fast, file-based, no vendor cloud, no friction. The same notes are available on the user's phone through their own OneDrive.

## Target Audience

- **Primary user**: the developer themselves — a programmer who takes both code notes (snippets, configs, dev context) and personal/life notes (todos, ideas, reminders to self) on a desktop computer, and who wants those same notes on their phone (Android first, iOS later) to read, capture, and edit on the go.
- **Not optimized for**: teams, non-programmers, shared/collaborative use, mobile-first users (mobile is a companion to the desktop app, not the primary surface).

## Scope

### What We're Building (v1)

- Desktop, single-user, local-first application
- Unified library — no per-save folder picker; notes live in one place on disk
- Notes stored as plain markdown files (portable, future-proof)
- WYSIWYG-style editing — markdown rendered inline as you type (Typora/Notion live-preview feel)
- Fixed palette of highlight colors (4–6 colors), no font/size customization
- Code blocks with syntax highlighting
- Image paste/drag-in and file attachments
- Global quick-capture hotkey (from anywhere on the OS)
- Full-text search across the entire library
- Folders + inline `#hashtag` tags for cross-cutting organization
- Tabbed editor (multiple notes open simultaneously)
- Dark mode
- Optional per-note at-rest encryption — the user can lock selected notes behind a single vault password. Locked notes are encrypted on disk (scrypt-derived key, AES-256-GCM) and unreadable without the password. Fully local; adds no cloud or sync. *(Added 2026-07-01 via /project-revise.)*
- Optional desktop sticky notes — the user can pin selected notes as small, frameless, always-on-top windows that float above other apps (like the OS "sticky notes" concept). The vault `.md` file stays the source of truth; edits in a sticky save straight to the file. Which notes are stuck and their positions persist and restore on launch. Cross-platform via Electron's own window APIs — no native code. *(Added 2026-07-01 via /project-revise.)*
- Mobile companion app — Android first (sideloaded APK), iOS later (free AltStore sideload) — built from the same React + CodeMirror code base. Covers the note core: folders and notes, the same editor and formatting, full-text search, locked notes, and calendar/reminders where the desktop has them. *(Added 2026-12-08 via /project-revise.)*
- Sync between desktop and phone through the user's **own OneDrive**: the desktop keeps using the vault folder that OneDrive already syncs; the mobile app reads and writes the same `.md` files via the Microsoft Graph API. Slate operates no server and no account system. Conflicting edits never lose data — the losing side is kept as a conflict copy. *(Added 2026-12-08 via /project-revise.)*
- Zero-cost constraint for now: no paid developer accounts (no Apple Developer Program, no Play Store); distribution is by sideloading. *(Added 2026-12-08 via /project-revise.)*

### What We're NOT Building

- No web or browser version
- No feature-parity mobile port: desktop-integration features — sticky notes, global hotkeys, tray, quick-capture window, Open With, Recycle Bin — stay desktop-only *(Added 2026-12-08 via /project-revise.)*
- No Slate-operated cloud, server, or user accounts — sync goes only through the user's own OneDrive. Encryption stays zero-knowledge: the password and key never leave the device (no keychain/cloud escrow, no key recovery service); only ciphertext (`.md.enc`) and the non-secret salt/verifier are synced
- No password recovery or backdoor for locked notes — forgetting the vault password means the encrypted content is permanently unrecoverable (deliberate zero-knowledge stance)
- No collaboration, sharing, or multiplayer
- No reminders or notifications — sticky notes are passive always-on-top windows the user pins deliberately; they never alert, schedule, or notify
- No desktop-embedded / wallpaper-level widgets (behind app windows, Rainmeter-style) — that needs fragile native Win32 (`WorkerW` reparenting) and unsupported macOS window-level hacks, which conflict with the cross-platform, low-dependency goal. Sticky notes float *above* apps, not embedded in the desktop
- No plugin system
- No AI integration
- No browser webclipper / extension
- No Word-style per-character font/size formatting
- No Tier-2 niceties in v1 (backlinks, templates, daily notes, outlines) — added only when concrete pain justifies them after dogfooding

## Success Criteria

- **Daily use over 3+ months**, replacing Notion/Sublime for note-taking.
- **Quick-capture under 5 seconds** from any context — keystroke to note saved.
- **Notes are portable markdown** that survive even if Slate is abandoned — readable by any other markdown editor. *Exception: notes the user deliberately locks are encrypted at rest and readable only through Slate with the vault password. This is a conscious, opt-in trade-off — the default and the vast majority of notes stay plain, portable markdown.*
- **Search returns results in under 2 seconds** across the entire library.
- **A note saved on the desktop is on the phone** within 30 seconds of opening or resuming the mobile app (and vice versa), with no data lost on conflicting edits.

## Risks & Assumptions

- **Assumption**: a markdown + WYSIWYG editing experience (Typora-style live preview) is achievable using existing editor frameworks rather than writing a custom rich-text engine.
- **Risk**: scope creep from Tier-2 features (backlinks, templates, daily notes) being added pre-emptively before v1 is dogfooded and proven.
- **Risk**: the name "Slate" overlaps with a popular JavaScript rich-text editor framework. Not a v1 blocker since the project is personal, but may cause confusion if it ever goes public.
- **Risk (encryption)**: no password recovery means a forgotten vault password is unrecoverable data loss. Mitigation is UX-only — clear warnings at lock time, an unmistakable confirmation that there is no reset. Accepted deliberately for the zero-knowledge guarantee.
- **Risk (encryption interop)**: a locked note is no longer a plain `.md` readable by other tools, and must be excluded from the plaintext search index or it leaks. Contained by keeping locking opt-in and per-note, and by treating index exclusion as a hard requirement of the feature.
- **Risk (sticky multi-window consistency)**: the same note can be open in the main window and one or more stickies at once; concurrent edits could clobber each other or drift. Contained by keeping the vault file the single source of truth and reusing the existing file-change notification path so all windows reconcile — the dirty/save model already handles this for tabs.
- **Risk (sticky platform behavior)**: always-on-top + show-on-all-workspaces behaves slightly differently per OS (Spaces/fullscreen on macOS, virtual desktops on Windows). Contained by using only Electron's documented window APIs and accepting minor per-OS cosmetic differences rather than native hacks.

- **Risk (sync conflicts)**: the same note edited on two devices while offline. Contained by eTag-checked writes and conflict copies (never silent overwrite) — the user merges by hand.
- **Risk (OneDrive / Graph dependency)**: sync relies on Microsoft's API and OAuth app registration; an API or policy change could break mobile sync. Contained by keeping the vault plain files — the desktop app and the notes keep working without it.
- **Risk (free iOS sideload)**: AltStore-installed apps expire every 7 days and need a refresh from the PC. Accepted under the zero-cost constraint; the Apple Developer Program ($99/yr) is the escape hatch if it gets annoying.
- **Risk (mobile editor UX)**: the CodeMirror live-preview with hidden atomic markers was built for mouse + keyboard; touch selection and on-screen keyboards may behave differently. Needs mobile-specific testing early.
- **Assumption**: the user's vault stays inside their OneDrive folder.

## Open Questions

- Mobile screen layout (sidebar, tabs, toolbar on a phone) is undesigned — must go through the design workflow (`/design-plan`) before implementation.
- Registering the Graph OAuth app with a personal Microsoft account — confirm the free path during the first mobile epic.
- Drift noted, not resolved here: the "No reminders or notifications" non-goal predates the calendar/reminders shipped in v0.1.15 and should be reconciled in its own revision.
