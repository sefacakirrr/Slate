// Pure frontmatter helpers (no fs/DOM). Shared by main and renderer.
// Format: a note may start with
//   ---
//   created: 2026-12-08T10:56
//   ---

export interface Frontmatter {
  created: string | null
  /** Index of the first char after the closing `---` line's newline. */
  bodyStart: number
  /** The raw block text including both fences and the trailing newline. */
  raw: string
}

const CREATED_RE = /^created:[ \t]*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})[ \t]*$/

export function parseFrontmatter(text: string): Frontmatter | null {
  // Tolerate a UTF-8 BOM? No: only a first line of exactly `---` counts.
  const first = text.match(/^---(\r?\n)/)
  if (!first) return null
  let pos = first[0].length
  let created: string | null = null
  while (pos <= text.length) {
    const nl = text.indexOf('\n', pos)
    const lineEnd = nl === -1 ? text.length : nl
    let line = text.slice(pos, lineEnd)
    if (line.endsWith('\r')) line = line.slice(0, -1)
    if (line === '---') {
      const bodyStart = nl === -1 ? text.length : nl + 1
      return { created, bodyStart, raw: text.slice(0, bodyStart) }
    }
    if (created === null) {
      const m = CREATED_RE.exec(line)
      if (m && parseLocalStamp(m[1]) !== null) created = m[1]
    }
    if (nl === -1) return null
    pos = nl + 1
  }
  return null
}

export function stripFrontmatter(text: string): string {
  const fm = parseFrontmatter(text)
  return fm ? text.slice(fm.bodyStart) : text
}

export function withCreatedFrontmatter(body: string, created: string): string {
  return `---\ncreated: ${created}\n---\n${body}`
}

const pad = (n: number): string => String(n).padStart(2, '0')

export function formatLocalStamp(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function parseLocalStamp(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s)
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1).map(Number)
  const dt = new Date(y, mo - 1, d, h, mi)
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== mo - 1 ||
    dt.getDate() !== d ||
    dt.getHours() !== h ||
    dt.getMinutes() !== mi
  )
    return null
  return dt.getTime()
}
