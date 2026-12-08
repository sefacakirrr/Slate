import { WidgetType } from '@codemirror/view'
import { getLanguage, localeTag, t } from '@renderer/i18n'

/** `2026-12-08T10:56` -> `08.12 10:56`. */
export function compactStamp(s: string): string {
  return `${s.slice(8, 10)}.${s.slice(5, 7)} ${s.slice(11, 16)}`
}

/** `2026-12-08T10:56` -> `8 December 2026 10:56` (locale-aware month name). */
export function longStamp(s: string, locale: string): string {
  const y = Number(s.slice(0, 4))
  const mo = Number(s.slice(5, 7))
  const d = Number(s.slice(8, 10))
  const date = new Date(y, mo - 1, d).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return `${date} ${s.slice(11, 16)}`
}

/** The right-aligned label text: written time, plus the edit time when it differs. */
export function stampLabel(at: string, ed: string | undefined): string {
  return ed !== undefined && ed !== at
    ? `${compactStamp(at)} · ✎ ${compactStamp(ed)}`
    : compactStamp(at)
}

export function stampTooltip(at: string, ed: string | undefined, locale: string): string {
  const written = `${t('editor.itemStamp.written')} ${longStamp(at, locale)}`
  return ed !== undefined && ed !== at
    ? `${written} · ${t('editor.itemStamp.edited')} ${longStamp(ed, locale)}`
    : written
}

// App-theme meta color (SPEC: dark slate-400, light slate-500) - deliberately
// not taken from the editor color theme.
const META_DARK = '#94a3b8'
const META_LIGHT = '#64748b'

/**
 * Muted, right-aligned label standing in for a hidden ` {at:…|ed:…}` marker.
 * Absolutely positioned at the line's right edge (the line reserves room for
 * it), so the item text never shifts and long items wrap to its left.
 */
export class ItemStampWidget extends WidgetType {
  constructor(
    private readonly at: string,
    private readonly ed: string | undefined,
    private readonly isDark: boolean,
  ) {
    super()
  }

  eq(other: ItemStampWidget): boolean {
    return this.at === other.at && this.ed === other.ed && this.isDark === other.isDark
  }

  toDOM(): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = 'cm-item-stamp'
    wrap.contentEditable = 'false'
    wrap.style.cssText =
      'position:absolute;right:2px;bottom:0;height:1lh;display:inline-flex;align-items:center;' +
      'white-space:nowrap;user-select:none;-webkit-user-select:none;'
    wrap.title = stampTooltip(this.at, this.ed, localeTag(getLanguage()))

    const label = document.createElement('span')
    label.style.cssText = `font-size:11px;line-height:1;font-weight:400;font-style:normal;text-decoration:none;font-variant-numeric:tabular-nums;color:${this.isDark ? META_DARK : META_LIGHT};`
    label.textContent = stampLabel(this.at, this.ed)
    wrap.appendChild(label)
    return wrap
  }

  ignoreEvent(): boolean {
    return false
  }
}
