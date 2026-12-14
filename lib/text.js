// Pure text helpers: keyword splitting and user-message extraction.

/** One stored keyword cell may carry several keywords: `邮件, email, gmail`. */
export function splitKeywords(value) {
  return String(value)
    .split(/[,，、|/]+/)
    .map(part => part.trim())
    .filter(part => part.length > 0)
}

/** Exact model-facing text of one message's content blocks. */
export function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (!block || typeof block !== 'object') continue
    if (typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n')
}

/**
 * Drop material that only looks like intent: pasted code, quoted inline code,
 * URLs, and local paths. Keyword matching runs on what the user actually says.
 */
export function cleanUserText(text) {
  if (typeof text !== 'string' || text.length === 0) return ''
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[A-Za-z]:\\[^\s，。；、）】]+/g, ' ')
    .replace(/(^|\s)\/[^\s，。；、）】]+/g, ' ')
    .trim()
}
