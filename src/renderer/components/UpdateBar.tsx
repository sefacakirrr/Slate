import { api } from '@renderer/api'
import { useT } from '@renderer/i18n'
import type { UpdateState } from '@shared/types'
import { useEffect, useState } from 'react'

export function UpdateBar() {
  const t = useT()
  const [update, setUpdate] = useState<UpdateState | null>(null)

  useEffect(() => {
    return api.update.onState((state: UpdateState) => setUpdate(state))
  }, [])

  if (!update) return null
  if (update.status === 'downloading') {
    const percent = update.percent ?? 0
    return (
      <div className="relative h-1 w-full overflow-hidden bg-slate-800 light:bg-slate-200">
        <div
          className="absolute inset-y-0 left-0 bg-accent-500 transition-[width] duration-300 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
    )
  }

  if (update.status === 'available') {
    const url = update.url
    return (
      <div className="flex items-center justify-between bg-accent-500/10 px-3 py-1">
        <span className="text-[11px] text-accent-400">
          {t('settings.updateBar.available', { version: update.version ?? '' })}
        </span>
        <button
          type="button"
          onClick={() => (url ? api.update.openReleases(url) : api.update.download())}
          className="rounded px-2 py-0.5 text-[11px] font-medium text-accent-400 transition hover:bg-accent-500/20"
        >
          {url ? t('settings.updateBar.downloadOnly') : t('settings.updateBar.download')}
        </button>
      </div>
    )
  }

  if (update.status === 'downloaded') {
    return (
      <div className="flex items-center justify-between bg-accent-500/10 px-3 py-1">
        <span className="text-[11px] text-accent-400">{t('settings.updateBar.ready')}</span>
        <button
          type="button"
          onClick={() => api.update.install()}
          className="rounded px-2 py-0.5 text-[11px] font-medium text-accent-400 transition hover:bg-accent-500/20"
        >
          {t('settings.updateBar.restartNow')}
        </button>
      </div>
    )
  }

  return null
}
