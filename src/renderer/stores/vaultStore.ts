import { api } from '@renderer/api'
import { useTagsStore } from '@renderer/stores/tagsStore'
import { useTrashStore } from '@renderer/stores/trashStore'
import { useWorkspaceStore } from '@renderer/stores/workspaceStore'
import type { NoteTime } from '@shared/types'
import { create } from 'zustand'

type VaultState = {
  /** Absolute path to the active vault folder, or null when none is chosen. */
  vaultPath: string | null
  /** True while an async vault operation (load/pick) is in flight. */
  loading: boolean

  /** Flat list of vault-relative note paths (forward slashes). */
  fileList: string[]
  /** Flat list of vault-relative folder paths (no trailing slash). */
  folderList: string[]
  /** Created/updated times keyed by vault-relative note path (E17). */
  times: Record<string, NoteTime>
  /** Re-reads one note's times (after a save); no-op on failure. */
  refreshTime: (path: string) => Promise<void>
  /** True while the file list is being (re)loaded. */
  treeLoading: boolean
  /**
   * True right after the first-ever vault selection (Epic 15): the app offers
   * the import wizard once. Cleared by `dismissFirstRunImport`.
   */
  offerFirstRunImport: boolean
  dismissFirstRunImport: () => void

  /**
   * Custom sidebar ordering: folder path ('' = root) → child names in display
   * order. Names missing from a level's list sort after it alphabetically.
   */
  noteOrder: Record<string, string[]>
  loadNoteOrder: () => Promise<void>
  /** Persists one level's order (optimistic; keyed by folder path). */
  setLevelOrder: (folder: string, names: string[]) => Promise<void>

  /** Reads the persisted vault path on startup. */
  loadVaultPath: () => Promise<void>
  /** Opens the native folder picker; persists and adopts the choice if made. */
  pickAndSetVault: () => Promise<void>
  /** (Re)loads the note list for the active vault. */
  loadFiles: () => Promise<void>
  /**
   * Creates a new empty note (optimistic). Returns its relative path on
   * success, or null on failure (list reverted; `onError` gets the error code).
   */
  createNote: (name?: string, onError?: (code: string) => void) => Promise<string | null>
  /** Moves a note to the trash (optimistic, reverts on failure) and offers undo. True on success. */
  deleteNote: (path: string) => Promise<boolean>
  /** Moves a folder and everything in it to the trash (optimistic) and offers undo. True on success. */
  deleteFolder: (folderPath: string) => Promise<boolean>
  /**
   * Renames a note. Returns null on success, or the error message on failure
   * (e.g. `file-exists`, `invalid-extension`) so the caller can surface it.
   * Tab bookkeeping for an open note is handled by the caller via the workspace.
   */
  renameNote: (from: string, to: string) => Promise<string | null>
  /** Creates a new folder in the vault and refreshes the file list. */
  createFolder: (path: string) => Promise<string | null>
  /**
   * Moves/renames a folder within the vault. Returns error string or null.
   * Optimistic by default (drag-move); `optimistic: false` updates the tree
   * only once it succeeded, so an inline rename input survives a failure.
   */
  moveFolder: (from: string, to: string, opts?: { optimistic?: boolean }) => Promise<string | null>
}

/** Case-insensitive alphabetical sort, matching VaultService's listing order. */
function sortPaths(paths: string[]): string[] {
  return [...paths].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
}

export const useVaultStore = create<VaultState>((set, get) => ({
  vaultPath: null,
  loading: true,
  fileList: [],
  folderList: [],
  treeLoading: false,
  times: {},
  refreshTime: async (path) => {
    try {
      const result = await api.vault.noteTime(path)
      if (result.ok) set((s) => ({ times: { ...s.times, [path]: result.data } }))
    } catch (err) {
      console.error(`refreshTime failed for ${path}: ${String(err)}`)
    }
  },
  offerFirstRunImport: false,
  dismissFirstRunImport: () => set({ offerFirstRunImport: false }),

  noteOrder: {},
  loadNoteOrder: async () => {
    const result = await api.settings.getNoteOrder()
    if (result.ok) set({ noteOrder: result.data })
  },
  setLevelOrder: async (folder, names) => {
    set((s) => ({ noteOrder: { ...s.noteOrder, [folder]: names } }))
    const result = await api.settings.setNoteOrder({ folder, names })
    if (!result.ok) console.error(`setNoteOrder failed: ${result.error}`)
  },

  loadVaultPath: async () => {
    set({ loading: true })
    const result = await api.settings.getVaultPath()
    set({ vaultPath: result.ok ? result.data : null, loading: false })
  },

  pickAndSetVault: async () => {
    const picked = await api.dialog.pickFolder()
    if (!picked.ok || picked.data === null) return

    // First-ever vault selection (no vault before) → offer the import wizard.
    const isFirstRun = get().vaultPath === null

    set({ loading: true })
    const saved = await api.settings.setVaultPath(picked.data)
    // New vault → the open tabs belong to the old vault; clear the workspace.
    useWorkspaceStore.getState().reset()
    set({
      vaultPath: saved.ok ? picked.data : null,
      loading: false,
      fileList: [],
      offerFirstRunImport: saved.ok && isFirstRun,
    })
    // Reload tags for the new vault (clears stale tags from the previous vault).
    void useTagsStore.getState().loadTags()
  },

  loadFiles: async () => {
    set({ treeLoading: true })
    const [notes, dirs, noteTimes] = await Promise.all([
      api.vault.listNotes(),
      api.vault.listDirs(),
      Promise.resolve(api.vault.noteTimes?.()).catch(() => null),
    ])
    set({
      fileList: notes.ok ? notes.data : [],
      folderList: dirs.ok ? dirs.data : [],
      times: noteTimes?.ok ? Object.fromEntries(noteTimes.data.map((n) => [n.path, n])) : {},
      treeLoading: false,
    })
  },

  createNote: async (name, onError) => {
    const path = name ?? `untitled-${Date.now()}.md`
    const previous = get().fileList

    // Optimistic: show the file immediately.
    set({ fileList: sortPaths([...previous, path]) })

    const result = await api.vault.createNote(path)
    if (!result.ok) {
      console.error(`createNote failed: ${result.error}`)
      set({ fileList: previous })
      onError?.(result.error)
      return null
    }
    return path
  },

  deleteNote: async (path) => {
    const previous = get().fileList
    set({ fileList: previous.filter((p) => p !== path) })
    const result = await api.vault.deleteNote(path)
    if (!result.ok) {
      console.error(`deleteNote failed: ${result.error}`)
      set({ fileList: previous })
      useTrashStore.getState().notifyDeleteFailed(path, result.error)
      return false
    }
    useTrashStore.getState().notifyTrashed(result.data)
    return true
  },

  deleteFolder: async (folderPath) => {
    const prevFiles = get().fileList
    const prevFolders = get().folderList
    const prefix = `${folderPath}/`
    set({
      fileList: prevFiles.filter((p) => !p.startsWith(prefix)),
      folderList: prevFolders.filter((p) => p !== folderPath && !p.startsWith(prefix)),
    })
    const result = await api.vault.deleteFolder(folderPath)
    if (!result.ok) {
      console.error(`deleteFolder failed: ${result.error}`)
      set({ fileList: prevFiles, folderList: prevFolders })
      useTrashStore.getState().notifyDeleteFailed(folderPath, result.error)
      return false
    }
    useTrashStore.getState().notifyTrashed(result.data)
    return true
  },

  renameNote: async (from, to) => {
    if (from === to) return null
    const result = await api.vault.renameNote({ from, to })
    if (!result.ok) {
      console.error(`renameNote failed: ${result.error}`)
      return result.error
    }
    set((s) => ({ fileList: sortPaths(s.fileList.map((p) => (p === from ? to : p))) }))
    return null
  },

  createFolder: async (path) => {
    const prevFolders = get().folderList
    set({
      folderList: [...prevFolders, path].sort((a, b) =>
        a.toLowerCase().localeCompare(b.toLowerCase()),
      ),
    })
    const result = await api.vault.createFolder(path)
    if (!result.ok) {
      console.error(`createFolder failed: ${result.error}`)
      set({ folderList: prevFolders })
      return result.error
    }
    return null
  },

  moveFolder: async (from, to, opts) => {
    if (from === to) return null
    const optimistic = opts?.optimistic ?? true
    const fromPrefix = `${from}/`
    const toPrefix = `${to}/`
    const applyMove = () => {
      const { fileList, folderList } = get()
      set({
        fileList: sortPaths(
          fileList.map((p) =>
            p.startsWith(fromPrefix) ? toPrefix + p.slice(fromPrefix.length) : p,
          ),
        ),
        // A Set: a files-changed reload may already list the new paths.
        folderList: sortPaths([
          ...new Set([
            ...folderList.filter((p) => p !== from && !p.startsWith(fromPrefix)),
            to,
            ...folderList
              .filter((p) => p.startsWith(fromPrefix))
              .map((p) => toPrefix + p.slice(fromPrefix.length)),
          ]),
        ]),
      })
    }
    const prevFiles = get().fileList
    const prevFolders = get().folderList
    if (optimistic) applyMove()
    const result = await api.vault.renameFolder({ from, to })
    if (!result.ok) {
      console.error(`moveFolder failed: ${result.error}`)
      if (optimistic) set({ fileList: prevFiles, folderList: prevFolders })
      return result.error
    }
    if (!optimistic) applyMove()
    return null
  },
}))
