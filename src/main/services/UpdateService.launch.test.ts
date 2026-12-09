import type { UpdateState } from '@shared/types'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const notif = vi.hoisted(() => ({ shown: [] as unknown[] }))

const updater = await vi.hoisted(async () => {
  const { EventEmitter } = await import('node:events')
  return Object.assign(new EventEmitter(), {
    checkForUpdatesAndNotify: vi.fn(async () => null),
    checkForUpdates: vi.fn(async () => null),
    downloadUpdate: vi.fn(async () => []),
    autoDownload: true,
    autoInstallOnAppQuit: true,
  })
})

vi.mock('electron', () => ({
  app: { isPackaged: true, getVersion: () => '1.0.0', getName: () => 'Slate' },
  shell: { openExternal: vi.fn() },
  Notification: class {
    static isSupported = () => true
    constructor(public opts: unknown) {}
    on = vi.fn()
    show = () => void notif.shown.push(this.opts)
  },
}))
vi.mock('electron-updater', () => ({ autoUpdater: updater }))

import { UpdateService } from './UpdateService'

describe('UpdateService.checkOnLaunch', () => {
  beforeEach(() => {
    updater.removeAllListeners()
    notif.shown.length = 0
    vi.clearAllMocks()
  })

  it.skipIf(process.platform === 'darwin')(
    'feeds a launch-time download into the in-app update state (#18)',
    () => {
      const states: UpdateState[] = []
      const svc = new UpdateService((s) => states.push(s))
      svc.checkOnLaunch()
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)
      expect(updater.checkForUpdatesAndNotify).not.toHaveBeenCalled()

      updater.emit('update-available', { version: '2.0.0', releaseNotes: 'Fixes' })
      // Nothing downloads on its own: auto download/install are off, notification sent.
      expect(updater.autoDownload).toBe(false)
      expect(updater.autoInstallOnAppQuit).toBe(false)
      expect(notif.shown).toHaveLength(1)
      svc.download()
      expect(updater.downloadUpdate).toHaveBeenCalledTimes(1)
      updater.emit('download-progress', { percent: 41.6 })
      updater.emit('update-downloaded', { version: '2.0.0', releaseNotes: null })
      expect(states.map((s) => s.status)).toEqual(['available', 'downloading', 'downloaded'])
      expect(states[1]).toMatchObject({ percent: 42 })
      // One native notification per version, even if the event repeats.
      updater.emit('update-downloaded', { version: '2.0.0', releaseNotes: null })
      expect(notif.shown).toHaveLength(2) // available + ready
    },
  )

  it('a later manual check reuses the same listeners (no duplicate events)', () => {
    const states: UpdateState[] = []
    const svc = new UpdateService((s) => states.push(s))
    svc.checkOnLaunch()
    svc.check()
    expect(updater.listenerCount('update-downloaded')).toBeLessThanOrEqual(1)
  })
})
