import { describe, expect, it } from 'vitest'
import {
  buildInstallScript,
  bundlePathFromExe,
  isReplaceablePath,
  parseLatestMacYml,
  pickZipAsset,
  sha512ForFile,
} from './MacSelfUpdater'

const YML = `version: 0.1.20
files:
  - url: Slate-0.1.20-arm64.zip
    sha512: abc+/==
    size: 123
  - url: Slate-0.1.20-arm64.dmg
    sha512: "def=="
    size: 456
path: Slate-0.1.20-arm64.zip
sha512: abc+/==
releaseDate: '2026-01-01T00:00:00.000Z'
`

describe('parseLatestMacYml', () => {
  it('reads url + sha512 of each files entry and stops at the next top-level key', () => {
    const files = parseLatestMacYml(YML)
    expect(files).toEqual([
      { url: 'Slate-0.1.20-arm64.zip', sha512: 'abc+/==' },
      { url: 'Slate-0.1.20-arm64.dmg', sha512: 'def==' },
    ])
    expect(sha512ForFile(files, 'Slate-0.1.20-arm64.zip')).toBe('abc+/==')
    expect(sha512ForFile(files, 'nope.zip')).toBeUndefined()
  })

  it('handles CRLF and returns [] without a files block', () => {
    expect(parseLatestMacYml(YML.replace(/\n/g, '\r\n'))).toHaveLength(2)
    expect(parseLatestMacYml('version: 1\n')).toEqual([])
  })
})

describe('bundlePathFromExe', () => {
  it('derives the .app directory from the executable path', () => {
    expect(bundlePathFromExe('/Applications/Slate.app/Contents/MacOS/Slate')).toBe(
      '/Applications/Slate.app',
    )
    expect(bundlePathFromExe('/Users/a/My Apps/Slate.app/Contents/MacOS/Slate')).toBe(
      '/Users/a/My Apps/Slate.app',
    )
  })
  it('is null outside a bundle', () => {
    expect(bundlePathFromExe('/usr/local/bin/electron')).toBeNull()
  })
})

describe('isReplaceablePath', () => {
  it('rejects translocated and DMG-mounted bundles', () => {
    expect(isReplaceablePath('/private/var/folders/x/AppTranslocation/ABC/d/Slate.app')).toBe(false)
    expect(isReplaceablePath('/Volumes/Slate/Slate.app')).toBe(false)
  })
  it('accepts normal locations', () => {
    expect(isReplaceablePath('/Applications/Slate.app')).toBe(true)
    expect(isReplaceablePath('/Users/a/Applications/Slate.app')).toBe(true)
  })
})

describe('pickZipAsset', () => {
  const assets = [
    { name: 'Slate-1.0.0-arm64.dmg', browser_download_url: 'u1' },
    { name: 'Slate-1.0.0-arm64.zip', browser_download_url: 'u2' },
    { name: 'latest-mac.yml', browser_download_url: 'u3' },
  ]
  it('matches the zip for the running arch', () => {
    expect(pickZipAsset(assets, 'arm64')?.browser_download_url).toBe('u2')
  })
  it('is undefined when no zip exists for the arch (Intel fallback)', () => {
    expect(pickZipAsset(assets, 'x64')).toBeUndefined()
  })
})

describe('buildInstallScript', () => {
  it('waits for the parent, restores on failure and marks it', () => {
    const s = buildInstallScript()
    expect(s.startsWith('#!/bin/sh')).toBe(true)
    expect(s).toContain('kill -0 "$PID"')
    expect(s).toContain('touch "$MARKER"')
    expect(s).toContain('open "$TARGET"')
  })
})
