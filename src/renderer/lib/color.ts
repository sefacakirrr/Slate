/**
 * Parses a 3/4/6/8-digit hex colour (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`)
 * into 0-255 channels and a 0-1 alpha. Returns null for anything else.
 */
export function parseHex(hex: string): { r: number; g: number; b: number; a: number } | null {
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim())
  if (!m) return null
  let h = m[1]
  if (h.length <= 4) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('')
  }
  const r = Number.parseInt(h.slice(0, 2), 16)
  const g = Number.parseInt(h.slice(2, 4), 16)
  const b = Number.parseInt(h.slice(4, 6), 16)
  const a = h.length === 8 ? Number.parseInt(h.slice(6, 8), 16) / 255 : 1
  return { r, g, b, a }
}

/**
 * `rgba(...)` for a hex colour at `alpha` (0-1, clamped), multiplied by any
 * alpha the hex already carries. Returns `fallback` when the hex is not valid.
 */
export function hexToRgba(hex: string, alpha: number, fallback = 'transparent'): string {
  const c = parseHex(hex)
  if (!c) return fallback
  const a = Math.min(1, Math.max(0, alpha)) * c.a
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${Math.round(a * 1000) / 1000})`
}
