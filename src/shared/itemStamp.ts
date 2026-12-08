// Pure list-item stamp marker helpers. Marker sits at the very end of a list-item
// line, preceded by one space: ` {at:YYYY-MM-DDTHH:mm}` or
// ` {at:YYYY-MM-DDTHH:mm|ed:YYYY-MM-DDTHH:mm}`.

const STAMP = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}`

/** Global + multiline: matches the marker (with its leading space) at line end. Tolerates CR before EOL. */
export const ITEM_STAMP_RE = new RegExp(
  String.raw` \{at:(${STAMP})(?:\|ed:(${STAMP}))?\}(?=\r?$)`,
  'gm',
)

/** Line starts with optional indent + bullet/number marker + space. */
export const LIST_ITEM_RE = /^[ \t]*(?:[-*+]|\d+\.)[ \t]/

export interface ItemStamp {
  at: string
  ed?: string
}

const PARSE_RE = new RegExp(String.raw`^ ?\{at:(${STAMP})(?:\|ed:(${STAMP}))?\}$`)

/** Parse a marker string (with or without the leading space). Returns null if not a valid marker. */
export function parseItemStamp(s: string): ItemStamp | null {
  const m = PARSE_RE.exec(s)
  if (!m) return null
  return m[2] ? { at: m[1], ed: m[2] } : { at: m[1] }
}

/** Returns the marker text including the leading space. */
export function formatItemStamp(stamp: ItemStamp): string {
  return stamp.ed ? ` {at:${stamp.at}|ed:${stamp.ed}}` : ` {at:${stamp.at}}`
}

/** Remove all item-stamp markers (and their leading space) from text. */
export function stripItemStamps(text: string): string {
  return text.replace(ITEM_STAMP_RE, '')
}
