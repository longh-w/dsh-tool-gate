// Diagnostics: the in-memory decision trail, the debug log file, and the
// per-session statistics appended when an agent is disposed.

import fs from 'node:fs'

import {
  ACTIVITY_LIMIT,
  ALWAYS_LOGGED,
  DEBUG_FILE,
  DEBUG_FILE_MAX_BYTES,
  RULES_DIR,
  STATS_FILE,
} from './constants.js'

export class Telemetry {
  /**
   * @param debugEnabled - live `() => boolean` reading the Config switch.
   * @param loggerOf - live `() => logger` for the Host logger.
   */
  constructor({ debugEnabled, loggerOf } = {}) {
    this.debugEnabled = typeof debugEnabled === 'function' ? debugEnabled : () => false
    this.loggerOf = typeof loggerOf === 'function' ? loggerOf : () => undefined
    // Bounded in-memory decision trail, surfaced by `getActivity`.
    this.activity = []
  }

  /** Append one decision to the bounded trail, and mirror it to the debug file when enabled. */
  record(kind, detail) {
    const entry = { at: Date.now(), kind: String(kind), detail: String(detail) }
    this.activity.push(entry)
    if (this.activity.length > ACTIVITY_LIMIT) {
      this.activity.splice(0, this.activity.length - ACTIVITY_LIMIT)
    }
    if (this.debugEnabled() || ALWAYS_LOGGED.has(entry.kind)) {
      this.appendDebug('info', entry.kind, entry.detail)
    }
    return entry
  }

  /**
   * Append one line to `debug.log`. The Host logger keeps warnings in memory
   * only — no exporter persists them — so a file is the surface a user can
   * actually read after the fact.
   */
  appendDebug(level, kind, detail) {
    try {
      fs.mkdirSync(RULES_DIR, { recursive: true })
      try {
        const stat = fs.statSync(DEBUG_FILE)
        if (stat.size > DEBUG_FILE_MAX_BYTES) fs.writeFileSync(DEBUG_FILE, '', 'utf8')
      } catch { /* first write */ }
      fs.appendFileSync(DEBUG_FILE, `${new Date().toISOString()} ${level} ${kind} ${detail}\n`, 'utf8')
    } catch { /* diagnostics must never break gating */ }
  }

  /** Appended session rows, newest last; unreadable history degrades to empty. */
  readStats() {
    try {
      const text = fs.readFileSync(STATS_FILE, 'utf8')
      const rows = []
      for (const line of text.split('\n').slice(-1000)) {
        if (line.trim().length === 0) continue
        try { rows.push(JSON.parse(line)) } catch { /* skip a torn line */ }
      }
      return rows
    } catch {
      return []
    }
  }

  appendStats(row) {
    try {
      fs.mkdirSync(RULES_DIR, { recursive: true })
      fs.appendFileSync(STATS_FILE, `${JSON.stringify(row)}\n`, 'utf8')
    } catch (err) {
      this.record('stats-error', err && err.message ? err.message : String(err))
    }
  }

  log(...args) {
    const text = args.map(value => (value instanceof Error ? value.message : String(value))).join(' ')
    this.appendDebug('warn', 'host', text)
    try {
      const logger = this.loggerOf()
      if (logger && typeof logger.warn === 'function') logger.warn('[tool-gate]', ...args)
      else console.warn('[tool-gate]', ...args)
    } catch { /* ignore */ }
  }
}
