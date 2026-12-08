import { api } from '@renderer/api'
import { Logo } from '@renderer/components/Logo'
import { useT } from '@renderer/i18n'
import { useThemeStore } from '@renderer/stores/themeStore'
import { Minus, X } from 'lucide-react'
import { useEffect, useState } from 'react'

const isMac = api.platform === 'darwin'

/** Maximize glyph — a single square (shown when the window is restored). */
function MaximizeIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <rect x="0.5" y="0.5" width="9" height="9" rx="1" stroke="currentColor" />
    </svg>
  )
}

/** Restore glyph — two offset squares (shown when the window is maximized). */
function RestoreIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <rect x="2.5" y="0.5" width="7" height="7" rx="1" stroke="currentColor" />
      <rect x="0.5" y="2.5" width="7" height="7" rx="1" stroke="currentColor" fill="#0f172a" />
    </svg>
  )
}

/**
 * Custom window title bar for the frameless window (native chrome is disabled in
 * main via `frame: false`). The bar itself is the drag region; the controls and
 * logo opt out with `-webkit-app-region: no-drag` so they stay clickable.
 */
export function TitleBar() {
  const [maximized, setMaximized] = useState(false)
  const t = useT()
  const hasBackground = useThemeStore((s) => s.backgroundImage !== null)
  const maximizeLabel = maximized ? t('app.titleBar.restore') : t('app.titleBar.maximize')

  useEffect(() => {
    api.window.isMaximized().then((r) => {
      if (r.ok) setMaximized(r.data)
    })
    return api.window.onMaximizeChange(setMaximized)
  }, [])

  return (
    <div
      className={`slate-titlebar flex h-9 shrink-0 items-center justify-between border-b border-slate-800 light:border-slate-200 [-webkit-app-region:drag] ${
        hasBackground ? 'bg-slate-900/75 light:bg-white/75' : 'bg-slate-900 light:bg-white'
      }`}
      style={isMac ? { paddingLeft: '78px' } : { paddingLeft: '12px' }}
    >
      <div className="flex items-center gap-2 [-webkit-app-region:no-drag]">
        <Logo className="size-5 shrink-0 rounded-[5px]" />
        <span className="text-sm font-semibold tracking-tight text-slate-100 light:text-slate-900">
          {t('common.appName')}
        </span>
      </div>

      {!isMac && (
        <div className="flex h-full items-stretch [-webkit-app-region:no-drag]">
          <button
            type="button"
            onClick={() => api.window.minimize()}
            title={t('app.titleBar.minimize')}
            className="flex w-11 items-center justify-center text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 light:text-slate-500 light:hover:bg-slate-100 light:hover:text-slate-900"
          >
            <Minus className="size-4" aria-hidden="true" />
            <span className="sr-only">{t('app.titleBar.minimize')}</span>
          </button>
          <button
            type="button"
            onClick={() => api.window.toggleMaximize().then((r) => r.ok && setMaximized(r.data))}
            title={maximizeLabel}
            className="flex w-11 items-center justify-center text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 light:text-slate-500 light:hover:bg-slate-100 light:hover:text-slate-900"
          >
            {maximized ? <RestoreIcon /> : <MaximizeIcon />}
            <span className="sr-only">{maximizeLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => api.window.close()}
            title={t('app.titleBar.close')}
            className="flex w-11 items-center justify-center text-slate-400 transition hover:bg-red-600 hover:text-white light:text-slate-500"
          >
            <X className="size-4" aria-hidden="true" />
            <span className="sr-only">{t('app.titleBar.close')}</span>
          </button>
        </div>
      )}
    </div>
  )
}
