// Rules storage: one keyword rule set per Workspace plus reusable tool packs,
// persisted in `$DSH_HOME/dsh-tool-gate/rules.json`.

import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { RULES_DIR, RULES_FILE, RULES_VERSION } from './constants.js'

export class RulesStore {
  /**
   * @param log - `(...args)` sink used when the rules file cannot be parsed.
   * @param record - `(kind, detail)` activity sink for rule mutations.
   */
  constructor({ log, record } = {}) {
    this.log = typeof log === 'function' ? log : () => {}
    this.record = typeof record === 'function' ? record : () => {}
    // Cached rules file, reloaded when its mtime changes.
    this.rulesCache = undefined
    this.rulesStamp = undefined
  }

  /** Read `rules.json`, reusing the cache while its mtime and size are unchanged. */
  readRules() {
    let stat
    try {
      stat = fs.statSync(RULES_FILE)
    } catch {
      this.rulesCache = { version: RULES_VERSION, packs: {}, projects: {} }
      this.rulesStamp = undefined
      return this.rulesCache
    }
    const stamp = `${stat.mtimeMs}:${stat.size}`
    if (this.rulesCache !== undefined && this.rulesStamp === stamp) return this.rulesCache
    let parsed
    try {
      parsed = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'))
    } catch (err) {
      this.log('rules file is not readable JSON, using defaults:', err && err.message ? err.message : err)
      parsed = undefined
    }
    this.rulesCache = normalizeRules(parsed)
    this.rulesStamp = stamp
    return this.rulesCache
  }

  /** Persist rules atomically and refresh the cache. */
  writeRules(rules) {
    const normalized = normalizeRules(rules)
    fs.mkdirSync(RULES_DIR, { recursive: true })
    const temporary = `${RULES_FILE}.${process.pid}.tmp`
    fs.writeFileSync(temporary, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8')
    fs.renameSync(temporary, RULES_FILE)
    this.rulesCache = normalized
    try {
      const stat = fs.statSync(RULES_FILE)
      this.rulesStamp = `${stat.mtimeMs}:${stat.size}`
    } catch {
      this.rulesStamp = undefined
    }
    return normalized
  }

  /** Canonical spelling of a directory, falling back to the raw path. */
  canonical(pathname) {
    try {
      return fs.realpathSync(pathname)
    } catch {
      return pathname
    }
  }

  /** Rule key for a session cwd: exact project, else the longest containing project. */
  projectOf(cwd) {
    if (typeof cwd !== 'string' || cwd.length === 0) return undefined
    const key = this.canonical(cwd)
    const projects = this.readRules().projects
    if (Object.hasOwn(projects, key)) return key
    let best
    for (const candidate of Object.keys(projects)) {
      const prefix = candidate.endsWith(path.sep) ? candidate : candidate + path.sep
      if (key === candidate || key.startsWith(prefix)) {
        if (best === undefined || candidate.length > best.length) best = candidate
      }
    }
    return best ?? key
  }

  /** Keyword rules that apply to one project path. */
  keywordsFor(projectPath) {
    if (projectPath === undefined) return {}
    const entry = this.readRules().projects[projectPath]
    return entry && entry.keywords ? entry.keywords : {}
  }

  /** Where a pack is referenced: one entry per rule that names it. */
  packUsage(packId) {
    const target = '@' + packId
    const usage = []
    for (const [projectPath, entry] of Object.entries(this.readRules().projects)) {
      for (const [keyword, tools] of Object.entries(entry.keywords || {})) {
        if (Array.isArray(tools) && tools.includes(target)) usage.push({ project: projectPath, keyword })
      }
    }
    return usage
  }

  /** Replace one project's keyword rules. */
  saveProjectRules(projectPath, keywords) {
    if (typeof projectPath !== 'string' || projectPath.trim().length === 0) {
      return { ok: false, message: 'project path is required' }
    }
    const cleaned = normalizeKeywords(keywords)
    if (cleaned === undefined) {
      return { ok: false, message: 'keywords must map a keyword to a list of tool names' }
    }
    try {
      const rules = this.readRules()
      const projects = { ...rules.projects }
      const key = this.canonical(projectPath.trim())
      projects[key] = { keywords: cleaned }
      // Keep packs: a rule save must never drop the pack table.
      this.writeRules({ version: RULES_VERSION, packs: rules.packs, projects })
      this.record('rules-saved', `${key}: ${Object.keys(cleaned).length} rule(s)`)
      return { ok: true, project: key }
    } catch (err) {
      return { ok: false, message: err && err.message ? err.message : String(err) }
    }
  }

  /** Create or replace one tool pack. `packId` empty creates a new pack. */
  savePack(packId, name, description, tools) {
    const display = String(name || '').trim()
    if (display.length === 0) return { ok: false, message: '包名不能为空' }
    const note = String(description || '').trim()
    const list = normalizeToolList(tools)
    if (list.length === 0) return { ok: false, message: '至少选择一个工具' }
    try {
      const rules = this.readRules()
      const packs = { ...rules.packs }
      const id = typeof packId === 'string' && packId.length > 0 ? packId : 'pk_' + randomUUID().slice(0, 8)
      if (packs[id] === undefined && Object.hasOwn(packs, id)) return { ok: false, message: '包 id 冲突' }
      // Display names address packs from `enable_tools`, so keep them unique.
      const clash = Object.entries(packs).find(([otherId, pack]) => otherId !== id && pack.name === display)
      if (clash !== undefined) return { ok: false, message: `已存在同名工具包「${display}」` }
      packs[id] = { name: display, description: note, tools: list }
      this.writeRules({ version: RULES_VERSION, packs, projects: rules.projects })
      this.record('pack-saved', `${display} (${id}): ${list.length} entries`)
      return { ok: true, pack: { id, name: display, description: note, tools: list } }
    } catch (err) {
      return { ok: false, message: err && err.message ? err.message : String(err) }
    }
  }

  /**
   * Delete one pack. A referenced pack is refused unless `force` is
   * true, so the UI can show exactly which rules point at it first.
   */
  deletePack(packId, force) {
    try {
      const rules = this.readRules()
      const packs = { ...rules.packs }
      const pack = packs[packId]
      if (pack === undefined) return { ok: false, message: '工具包不存在' }
      const usage = this.packUsage(packId)
      // Deletion always waits for the caller's confirmation, which shows the
      // referencing rules when there are any.
      if (force !== true) {
        return {
          ok: false,
          usage,
          message: usage.length > 0
            ? `有 ${usage.length} 条规则正在使用这个工具包`
            : '删除前需要确认',
        }
      }
      delete packs[packId]
      // Remove the pack's references from every rule at the same time; a rule
      // left without any entry disappears with its keyword.
      const reference = '@' + packId
      let removed = 0
      const cleanedProjects = {}
      for (const [projectPath, entry] of Object.entries(rules.projects)) {
        const keywords = {}
        for (const [keyword, tools] of Object.entries(entry.keywords || {})) {
          const list = Array.isArray(tools) ? tools : []
          const kept = list.filter(item => item !== reference)
          removed += list.length - kept.length
          if (kept.length > 0) keywords[keyword] = kept
        }
        cleanedProjects[projectPath] = { keywords }
      }
      this.writeRules({ version: RULES_VERSION, packs, projects: cleanedProjects })
      this.record('pack-deleted', `${pack.name} (${packId}), removed ${removed} reference(s) from ${usage.length} rule(s)`)
      return { ok: true, usage, removed }
    } catch (err) {
      return { ok: false, message: err && err.message ? err.message : String(err) }
    }
  }
}

/** Accept only `{ keyword: string[] }`; `undefined` means the shape is wrong. */
export function normalizeKeywords(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const result = {}
  for (const [keyword, targets] of Object.entries(value)) {
    const name = String(keyword).trim()
    if (name.length === 0) continue
    const list = Array.isArray(targets) ? targets : [targets]
    const tools = list.map(item => String(item).trim()).filter(item => item.length > 0)
    if (tools.length > 0) result[name] = tools
  }
  return result
}

export function normalizeToolList(value) {
  const list = Array.isArray(value) ? value : [value]
  return [...new Set(list.map(item => String(item).trim()).filter(item => item.length > 0))]
}

/** Coerce a parsed file into the documented shape, discarding anything unexpected. */
export function normalizeRules(value) {
  const source = value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const packs = {}
  const rawPacks = source.packs !== null && typeof source.packs === 'object' && !Array.isArray(source.packs)
    ? source.packs
    : {}
  for (const [id, entry] of Object.entries(rawPacks)) {
    if (typeof id !== 'string' || id.length === 0) continue
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue
    const name = typeof entry.name === 'string' ? entry.name.trim() : ''
    if (name.length === 0) continue
    packs[id] = {
      name,
      description: typeof entry.description === 'string' ? entry.description.trim() : '',
      tools: normalizeToolList(entry.tools),
    }
  }
  const projects = {}
  const rawProjects = source.projects !== null && typeof source.projects === 'object' && !Array.isArray(source.projects)
    ? source.projects
    : {}
  for (const [projectPath, entry] of Object.entries(rawProjects)) {
    if (typeof projectPath !== 'string' || projectPath.length === 0) continue
    const keywords = entry !== null && typeof entry === 'object' ? normalizeKeywords(entry.keywords) : undefined
    if (keywords === undefined) continue
    projects[projectPath] = { keywords }
  }
  return { version: RULES_VERSION, packs, projects }
}
