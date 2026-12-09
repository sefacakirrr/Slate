import type { UpdateState } from '@shared/types'
import { app, Notification, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import { tm } from '../i18n'
import { MacSelfUpdater, type ReleaseAsset } from './MacSelfUpdater'

const GITHUB_OWNER = 'sefacakirrr'
const GITHUB_REPO = 'Slate'
/** Periodic re-check cadence: Slate lives in the tray for days. */
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
const RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases`

/**
 * True if version `a` is strictly greater than `b` (major.minor.patch, then a
 * `-beta.N`-style prerelease, which sorts below its release). Tolerates a
 * leading `v` and non-numeric junk. Pure.
 */
export function semverGt(a: string, b: string): boolean {
  const parse = (v: string): { core: [number, number, number]; pre: string[] } => {
    const [core = '', ...rest] = v.trim().replace(/^v/i, '').split('-')
    const parts = core.split('.').map((n) => Number.parseInt(n, 10) || 0)
    const pre = rest.join('-')
    return { core: [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0], pre: pre ? pre.split('.') : [] }
  }
  const pa = parse(a)
  const pb = parse(b)
  for (let i = 0; i < 3; i++) {
    if (pa.core[i] !== pb.core[i]) return (pa.core[i] ?? 0) > (pb.core[i] ?? 0)
  }
  if (pa.pre.length === 0 || pb.pre.length === 0) return pa.pre.length === 0 && pb.pre.length > 0
  for (let i = 0; i < Math.max(pa.pre.length, pb.pre.length); i++) {
    const x = pa.pre[i]
    const y = pb.pre[i]
    if (x === undefined) return false
    if (y === undefined) return true
    if (x === y) continue
    const nx = /^\d+$/.test(x) ? Number(x) : Number.NaN
    const ny = /^\d+$/.test(y) ? Number(y) : Number.NaN
    if (!Number.isNaN(nx) && !Number.isNaN(ny)) return nx > ny
    return x > y
  }
  return false
}

export function isPrerelease(version: string): boolean {
  return version.includes('-')
}

/**
 * The newest non-draft release in a `/releases` listing. Prereleases count only
 * when `includePrerelease` is set (a beta build follows the beta channel; a
 * stable build never sees betas). Pure.
 */
export function pickNewestRelease<
  T extends { tag_name?: string; draft?: boolean; prerelease?: boolean },
>(releases: T[], includePrerelease: boolean): T | undefined {
  let best: T | undefined
  for (const r of releases) {
    if (r.draft || !r.tag_name || (r.prerelease && !includePrerelease)) continue
    if (!best?.tag_name || semverGt(r.tag_name, best.tag_name)) best = r
  }
  return best
}

/** Release-notes summary limits: keep the settings panel compact. */
const NOTES_MAX_LINES = 8
const NOTES_MAX_CHARS = 600

/**
 * Normalizes raw release notes (GitHub markdown body, or electron-updater's
 * HTML string / per-version array) into a short plain-text summary for the
 * settings panel. Pure — unit-testable.
 */
export function summarizeReleaseNotes(
  raw: string | { version: string; note: string | null }[] | null | undefined,
): string | undefined {
  const text = Array.isArray(raw)
    ? raw.map((r) => (r.note === null ? '' : `${r.version}: ${r.note}`)).join('\n')
    : (raw ?? '')

  const plain = text
    // HTML from electron-updater's GitHub provider → text.
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|ul|ol|h[1-6]|div)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // Markdown noise from a GitHub release body → readable text.
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\r/g, '')

  const lines = plain
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
  if (lines.length === 0) return undefined

  let summary = lines.slice(0, NOTES_MAX_LINES).join('\n')
  if (summary.length > NOTES_MAX_CHARS) summary = `${summary.slice(0, NOTES_MAX_CHARS - 1)}…`
  else if (lines.length > NOTES_MAX_LINES) summary += '\n…'
  return summary
}

type GithubRelease = {
  tag_name?: string
  html_url?: string
  body?: string
  draft?: boolean
  prerelease?: boolean
  assets?: ReleaseAsset[]
}

/**
 * Drives in-app updates (Epic 12) with a platform split, both feeding one
 * `UpdateState` stream (checking, available, downloading, downloaded):
 * - Windows: `electron-updater` checks, downloads and installs.
 * - macOS: Squirrel.Mac can't run for an unsigned app, so `MacSelfUpdater`
 *   downloads the release zip, verifies it and swaps the bundle on quit. When
 *   the install can't be replaced in place (translocated, DMG, read-only,
 *   Intel, earlier failed swap) it falls back to `available` with a Releases
 *   `url`. The mac path never touches `autoUpdater`.
 *
 * Both check at launch and every 6h and notify once per version, but nothing
 * downloads until the user clicks Download, and nothing installs until "Restart
 * now". Real checks run only in a packaged app; in dev `check()` emits
 * `dev-disabled`.
 */
export class UpdateService {
  private readonly emitState: (state: UpdateState) => void
  private readonly onShowWindow: () => void
  private readonly isMac = process.platform === 'darwin'
  private winWired = false
  private timer: ReturnType<typeof setInterval> | null = null
  private lastState: UpdateState | null = null
  private macChecking = false
  private mac: MacSelfUpdater | null = null
  /** Release found by the last mac check, waiting for the user to click Download. */
  private macOffer: { version: string; assets: ReleaseAsset[] } | null = null
  private readonly notified = new Set<string>()
  /** Notes from the last `available` event, re-attached to progress emits so
   *  the "What's new" summary stays visible while the download runs. */
  private lastNotes: string | undefined

  constructor(emit: (state: UpdateState) => void, opts: { onShowWindow?: () => void } = {}) {
    this.emitState = emit
    this.onShowWindow = opts.onShowWindow ?? (() => undefined)
  }

  private emit(state: UpdateState): void {
    this.lastState = state
    this.emitState(state)
  }

  private get pending(): boolean {
    const s = this.lastState?.status
    return s === 'downloading' || s === 'downloaded'
  }

  check(): void {
    if (!app.isPackaged) {
      this.emit({ status: 'dev-disabled' })
      return
    }
    if (this.macChecking || this.pending) {
      if (this.lastState) this.emit(this.lastState)
      return
    }
    this.emit({ status: 'checking' })
    if (this.isMac) void this.checkMac()
    else this.checkWindows()
  }

  /** User clicked Download: start fetching the update found by the last check. */
  download(): void {
    if (this.lastState?.status !== 'available') return
    if (this.isMac) {
      void this.downloadMac()
      return
    }
    autoUpdater
      .downloadUpdate()
      .catch((err) =>
        this.emit({ status: 'error', error: err instanceof Error ? err.message : String(err) }),
      )
  }

  /** "Restart now": install the downloaded update and relaunch. */
  install(): void {
    if (this.isMac) {
      this.macUpdater().prepareRelaunch()
      app.quit()
      return
    }
    autoUpdater.quitAndInstall(true, true)
  }

  /** The quit was cancelled (unsaved-changes prompt): forget a pending "Restart now". */
  cancelInstall(): void {
    this.mac?.cancelRelaunch()
  }

  /** Call from `will-quit`: on macOS, swaps in a staged update once the app is gone. */
  onWillQuit(): void {
    if (this.isMac) this.mac?.spawnInstallIfStaged()
  }

  /** Open the GitHub Releases page (or any provided URL) in the browser. */
  async openReleases(url?: string): Promise<void> {
    await shell.openExternal(
      url ?? `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
    )
  }

  /**
   * Silent launch-time check (packaged builds), then a re-check every 6h. On
   * Windows the electron-updater listeners are wired first so a background
   * download drives the in-app progress bar / "Restart now" too.
   */
  checkOnLaunch(): void {
    if (!app.isPackaged) return
    if (this.timer) return
    this.runBackgroundCheck()
    this.timer = setInterval(() => this.runBackgroundCheck(), CHECK_INTERVAL_MS)
    this.timer.unref?.()
  }

  private runBackgroundCheck(): void {
    const s = this.lastState?.status
    if (this.pending || s === 'available') return
    if (this.isMac) {
      if (!this.macChecking) void this.checkMac()
      return
    }
    this.wireWindows()
    autoUpdater.checkForUpdates().catch((err) => console.error('auto-update check failed:', err))
  }

  private macUpdater(): MacSelfUpdater {
    this.mac ??= new MacSelfUpdater({
      exePath: app.getPath('exe'),
      arch: process.arch,
      tempDir: app.getPath('temp'),
      pid: process.pid,
    })
    return this.mac
  }

  /** Native notification, once per kind+version per run. Click runs `onClick`. */
  private notify(kind: 'available' | 'ready', version: string, onClick: () => void): void {
    const key = `${kind}:${version}`
    if (this.notified.has(key)) return
    this.notified.add(key)
    try {
      if (!Notification.isSupported()) return
      const vars: Record<string, string> = { appName: app.getName(), version }
      const fill = (s: string): string => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '')
      const ready = kind === 'ready'
      const n = new Notification({
        title: fill(
          tm(ready ? 'notification.updateReadyTitle' : 'notification.updateAvailableTitle'),
        ),
        body: fill(tm(ready ? 'notification.updateReadyBody' : 'notification.updateAvailableBody')),
      })
      n.on('click', onClick)
      n.show()
    } catch (err) {
      console.error('update notification failed:', err)
    }
  }

  /** Windows path: electron-updater checks, auto-downloads, and reports progress. */
  private checkWindows(): void {
    this.wireWindows()
    autoUpdater
      .checkForUpdates()
      .catch((err) =>
        this.emit({ status: 'error', error: err instanceof Error ? err.message : String(err) }),
      )
  }

  /** Subscribes to electron-updater events once and forwards them as `UpdateState`. */
  private wireWindows(): void {
    if (!this.winWired) {
      autoUpdater.autoDownload = false
      autoUpdater.autoInstallOnAppQuit = false
      autoUpdater.on('update-available', (info) => {
        this.lastNotes = summarizeReleaseNotes(info.releaseNotes)
        this.emit({ status: 'available', version: info.version, notes: this.lastNotes })
        this.notify('available', info.version, this.onShowWindow)
      })
      autoUpdater.on('update-not-available', () => this.emit({ status: 'up-to-date' }))
      autoUpdater.on('download-progress', (p) =>
        this.emit({ status: 'downloading', percent: Math.round(p.percent), notes: this.lastNotes }),
      )
      autoUpdater.on('update-downloaded', (info) => {
        this.emit({
          status: 'downloaded',
          version: info.version,
          notes: summarizeReleaseNotes(info.releaseNotes) ?? this.lastNotes,
        })
        this.notify('ready', info.version, this.onShowWindow)
      })
      autoUpdater.on('error', (err) =>
        this.emit({ status: 'error', error: err instanceof Error ? err.message : String(err) }),
      )
      this.winWired = true
    }
  }

  /** macOS: download + verify + extract the offered release after the user's click. */
  private async downloadMac(): Promise<void> {
    const offer = this.macOffer
    if (!offer || this.macChecking) return
    this.macChecking = true
    const notes = this.lastNotes
    try {
      this.emit({ status: 'downloading', percent: 0, notes })
      await this.macUpdater().download(offer.version, offer.assets, (percent) =>
        this.emit({ status: 'downloading', percent, notes }),
      )
      this.emit({ status: 'downloaded', version: offer.version, notes })
      this.notify('ready', offer.version, this.onShowWindow)
    } catch (err) {
      this.emit({ status: 'error', error: err instanceof Error ? err.message : String(err) })
    } finally {
      this.macChecking = false
    }
  }

  /** macOS path: compare the latest GitHub release, then self-install or fall back. */
  private async checkMac(): Promise<void> {
    this.macChecking = true
    try {
      // A beta build follows the newest release including prereleases; a stable
      // build only ever sees `releases/latest`, which GitHub never sets to one.
      const beta = isPrerelease(app.getVersion())
      const res = await fetch(beta ? `${RELEASES_API}?per_page=20` : `${RELEASES_API}/latest`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Slate-Updater' },
      })
      if (!res.ok) {
        this.emit({ status: 'error', error: `GitHub API ${res.status}` })
        return
      }
      const data = beta
        ? (pickNewestRelease((await res.json()) as GithubRelease[], true) ?? {})
        : ((await res.json()) as GithubRelease)
      const latest = data.tag_name ?? ''
      if (!latest || !semverGt(latest, app.getVersion())) {
        this.emit({ status: 'up-to-date' })
        return
      }
      const version = latest.replace(/^v/i, '')
      const notes = summarizeReleaseNotes(data.body)
      const url =
        data.html_url ?? `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`
      const assets = data.assets ?? []
      const mac = this.macUpdater()

      if (!(await mac.canSelfInstall(version, assets))) {
        // Manual fallback: the renderer shows "open releases" because `url` is set.
        this.emit({ status: 'available', version, url, notes })
        this.notify('available', version, () => void this.openReleases(url))
        return
      }

      this.lastNotes = notes
      this.macOffer = { version, assets }
      this.emit({ status: 'available', version, notes })
      this.notify('available', version, this.onShowWindow)
    } catch (err) {
      this.emit({ status: 'error', error: err instanceof Error ? err.message : String(err) })
    } finally {
      this.macChecking = false
    }
  }
}
