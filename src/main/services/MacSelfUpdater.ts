import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, createReadStream, writeFileSync } from 'node:fs'
import { access, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export type ReleaseAsset = { name: string; browser_download_url: string }

/** `<...>/Slate.app` from `<...>/Slate.app/Contents/MacOS/Slate`; null if not inside a bundle. */
export function bundlePathFromExe(exePath: string): string | null {
  const m = /^(.*?\.app)\/Contents\/MacOS\/[^/]+$/.exec(exePath)
  return m ? (m[1] ?? null) : null
}

/**
 * Path-only rules for whether the running bundle can be replaced in place: a
 * Gatekeeper-translocated copy (randomized read-only mount) or a bundle run
 * straight from a mounted DMG can't be.
 */
export function isReplaceablePath(bundlePath: string): boolean {
  if (bundlePath.includes('/AppTranslocation/')) return false
  if (bundlePath.startsWith('/Volumes/')) return false
  return true
}

/** The release zip built for `arch` (`Slate-1.2.3-arm64.zip`), or undefined. */
export function pickZipAsset(assets: ReleaseAsset[], arch: string): ReleaseAsset | undefined {
  return assets.find((a) => a.name.toLowerCase().endsWith(`-${arch}.zip`))
}

export type YmlFile = { url: string; sha512: string }

/**
 * Minimal parser for electron-builder's `latest-mac.yml` `files:` list (no YAML
 * dependency). Only `url` and `sha512` of each list entry are read.
 */
export function parseLatestMacYml(text: string): YmlFile[] {
  const files: YmlFile[] = []
  let inFiles = false
  let current: Partial<YmlFile> | null = null
  const flush = (): void => {
    if (current?.url && current.sha512) files.push({ url: current.url, sha512: current.sha512 })
    current = null
  }
  const unquote = (v: string): string => v.trim().replace(/^['"]|['"]$/g, '')
  const assign = (cur: Partial<YmlFile>, key: string | undefined, value: string | undefined) => {
    if (key === 'url') cur.url = unquote(value ?? '')
    else if (key === 'sha512') cur.sha512 = unquote(value ?? '')
  }
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    if (/^files:\s*$/.test(raw)) {
      inFiles = true
      continue
    }
    if (!inFiles) continue
    if (/^\S/.test(raw)) {
      flush()
      inFiles = false
      continue
    }
    const item = /^\s*-\s+(\w+):\s*(.*)$/.exec(raw)
    if (item) {
      flush()
      current = {}
      assign(current, item[1], item[2])
      continue
    }
    const kv = /^\s+(\w+):\s*(.*)$/.exec(raw)
    if (kv && current) assign(current, kv[1], kv[2])
  }
  flush()
  return files
}

/** Expected base64 sha512 for the named file, or undefined. */
export function sha512ForFile(files: YmlFile[], name: string): string | undefined {
  return files.find((f) => f.url === name)?.sha512
}

/**
 * POSIX sh that swaps the bundle after the app exits. Args: parent PID, new app,
 * target bundle, relaunch (1/0), failure marker. On any failure the old bundle
 * is restored and the marker touched so the next check falls back to a manual
 * download for that version.
 */
export function buildInstallScript(): string {
  return [
    '#!/bin/sh',
    'PID="$1"; NEW="$2"; TARGET="$3"; RELAUNCH="$4"; MARKER="$5"',
    'while kill -0 "$PID" 2>/dev/null; do sleep 0.5; done',
    'BACKUP="$TARGET.old-$$"',
    'if mv "$TARGET" "$BACKUP" 2>/dev/null; then',
    '  if mv "$NEW" "$TARGET" 2>/dev/null; then',
    '    rm -rf "$BACKUP"',
    '  else',
    '    rm -rf "$TARGET"',
    '    mv "$BACKUP" "$TARGET"',
    '    touch "$MARKER"',
    '  fi',
    'else',
    '  touch "$MARKER"',
    'fi',
    'if [ "$RELAUNCH" = "1" ]; then open "$TARGET"; fi',
    '',
  ].join('\n')
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': 'Slate-Updater' } })
  if (!res.ok) throw new Error(`Download failed (${res.status})`)
  return res.text()
}

async function sha512OfFile(path: string): Promise<string> {
  const hash = createHash('sha512')
  await pipeline(createReadStream(path), hash)
  return hash.digest('base64')
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

export type MacSelfUpdaterDeps = {
  exePath: string
  arch: string
  tempDir: string
  pid: number
}

/**
 * Unsigned-macOS self-updater (no Squirrel.Mac): downloads the release zip,
 * verifies it against `latest-mac.yml`, extracts the new bundle, and swaps it
 * in with a detached shell script once the app exits.
 */
export class MacSelfUpdater {
  private staged: { version: string; appPath: string } | null = null
  private installSpawned = false
  private relaunch = false
  private readonly deps: MacSelfUpdaterDeps

  constructor(deps: MacSelfUpdaterDeps) {
    this.deps = deps
  }

  hasStaged(): boolean {
    return this.staged !== null
  }

  private root(): string {
    return join(this.deps.tempDir, 'slate-update')
  }

  private markerPath(version: string): string {
    return join(this.root(), `${version}.failed`)
  }

  /** Whether this install can be replaced in place. */
  async canSelfInstall(version: string, assets: ReleaseAsset[]): Promise<boolean> {
    const bundle = bundlePathFromExe(this.deps.exePath)
    if (!bundle || !isReplaceablePath(bundle)) return false
    if (!pickZipAsset(assets, this.deps.arch)) return false
    try {
      await access(bundle, constants.W_OK)
      await access(dirname(bundle), constants.W_OK)
    } catch {
      return false
    }
    return !(await exists(this.markerPath(version)))
  }

  /** Downloads, verifies and extracts the new bundle; reports whole-percent progress. */
  async download(
    version: string,
    assets: ReleaseAsset[],
    onProgress: (percent: number) => void,
  ): Promise<void> {
    const zip = pickZipAsset(assets, this.deps.arch)
    const ymlAsset = assets.find((a) => a.name === 'latest-mac.yml')
    if (!zip || !ymlAsset) throw new Error('Release is missing the macOS update files')

    const stagingDir = join(this.root(), version)
    const appPath = join(stagingDir, 'Slate.app')
    // Written only after a verified, complete extraction: a bare Slate.app here
    // may be half-extracted from an interrupted run.
    const readyMarker = join(stagingDir, '.ready')
    if (await exists(readyMarker)) {
      this.staged = { version, appPath }
      return
    }
    await rm(stagingDir, { recursive: true, force: true })
    await mkdir(stagingDir, { recursive: true })
    const zipPath = join(stagingDir, zip.name)

    try {
      const expected = sha512ForFile(
        parseLatestMacYml(await fetchText(ymlAsset.browser_download_url)),
        zip.name,
      )
      if (!expected) throw new Error('Update checksum not found')

      const res = await fetch(zip.browser_download_url, {
        headers: { 'User-Agent': 'Slate-Updater' },
      })
      if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`)
      const total = Number(res.headers.get('content-length') ?? 0)
      // Collect copies of the received chunks and hash those exact bytes, then
      // write the file in one go. The streamed pipeline this replaces failed the
      // checksum inside the packaged mac app while the same bytes verified fine
      // outside it; nothing here depends on stream or disk-write timing.
      const chunks: Buffer[] = []
      const hash = createHash('sha512')
      let received = 0
      let lastPercent = -1
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = Buffer.from(value)
        chunks.push(chunk)
        hash.update(chunk)
        received += chunk.length
        if (total > 0) {
          const percent = Math.min(100, Math.floor((received / total) * 100))
          if (percent !== lastPercent) {
            lastPercent = percent
            onProgress(percent)
          }
        }
      }
      const got = hash.digest('base64')
      if (got !== expected) {
        throw new Error(
          `Update checksum mismatch (downloaded ${received} of ${total} bytes, sha512 ${got.slice(0, 10)}… expected ${expected.slice(0, 10)}…)`,
        )
      }
      await writeFile(zipPath, Buffer.concat(chunks, received))
      chunks.length = 0
      const onDisk = await sha512OfFile(zipPath)
      if (onDisk !== expected) {
        throw new Error(
          `Update file changed on disk (sha512 ${onDisk.slice(0, 10)}… expected ${expected.slice(0, 10)}…)`,
        )
      }

      await execFileAsync('/usr/bin/ditto', ['-x', '-k', zipPath, stagingDir])
      if (!(await exists(appPath))) throw new Error('Update archive did not contain Slate.app')
      await execFileAsync('/usr/bin/xattr', ['-dr', 'com.apple.quarantine', appPath]).catch(
        () => undefined,
      )
      await rm(zipPath, { force: true })
      writeFileSync(readyMarker, version)
    } catch (err) {
      await rm(stagingDir, { recursive: true, force: true })
      throw err
    }
    this.staged = { version, appPath }
  }

  /** "Restart now": the swap will relaunch the app; the caller then really quits. */
  prepareRelaunch(): void {
    this.relaunch = true
  }

  /** The quit was cancelled: drop the pending install request. */
  cancelRelaunch(): void {
    this.relaunch = false
  }

  /**
   * Call once the quit is committed (`will-quit`). Synchronous so it finishes
   * before the process exits. Spawns the detached swap script if an update is
   * staged; a second call is a no-op.
   */
  spawnInstallIfStaged(): void {
    // A plain quit never swaps: only an explicit "Restart now" (prepareRelaunch).
    if (!this.staged || this.installSpawned || !this.relaunch) return
    const bundle = bundlePathFromExe(this.deps.exePath)
    if (!bundle) return
    this.installSpawned = true
    const { version, appPath } = this.staged
    const scriptPath = join(this.root(), version, 'install.sh')
    try {
      writeFileSync(scriptPath, buildInstallScript(), { mode: 0o755 })
      const child = spawn(
        '/bin/sh',
        [
          scriptPath,
          String(this.deps.pid),
          appPath,
          bundle,
          this.relaunch ? '1' : '0',
          this.markerPath(version),
        ],
        { detached: true, stdio: 'ignore' },
      )
      child.unref()
    } catch (err) {
      console.error('failed to start update installer:', err)
    }
  }
}
