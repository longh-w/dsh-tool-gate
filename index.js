// Tool gate — on-demand tool loading for DeepSeek Harness.
//
// Keeps the "standard mode" tool set always visible and hides every other
// global tool (MCP tools, extra plugin tools) until the model enables them
// through `enable_tools` or a project-level keyword rule. Hiding a tool
// removes its whole schema from the system prompt and request header, so a
// fresh session starts with only the core schemas in context.
//
// Two layers:
//   global  — `coreTools`, the always-on standard set (read-only in the UI).
//   project — one keyword rule set per Workspace, stored in
//             `$DSH_HOME/dsh-tool-gate/rules.json` (default `~/.dsh/...`).
//
// The plugin is a TypertRemoteService so the Web page can read the tool
// catalog, edit project rules, and inspect activity and statistics.

import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import z from '@deepseek-ai/schemastery'
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'

// String key under which the Remote method markers live on a Service prototype.
// Equivalent to what the (TypeScript-only) `@Remote('name')` decorator writes.
const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods'

const DEFAULT_CORE = [
  'read', 'write', 'edit', 'read_image', 'glob', 'grep',
  'bash', 'pwsh', 'skill', 'todo_write', 'working_directory',
  'web_search', 'web_fetch', 'ask_user_question', 'present',
  'create_goal', 'get_goal', 'update_goal',
  'job_list', 'job_output', 'job_kill',
  'schedule_create', 'schedule_edit', 'schedule_list', 'schedule_view',
  'office_convert', 'office_recalculate', 'office_render',
  'subagent', 'subagent_fork', 'list_subagent_models',
  'list_agents', 'send_message', 'wait_agent',
  'workflow', 'exit_plan_mode', 'plugin_manager',
]

const ENABLE_TOOL = 'enable_tools'
const LIST_TOOL = 'list_tool_groups'

/** `~/.dsh` (or the deployment's DSH_HOME) holding this plugin's own files. */
function dshHome() {
  const configured = process.env.DSH_HOME
  return configured && configured.length > 0 ? configured : path.join(os.homedir(), '.dsh')
}

const RULES_DIR = path.join(dshHome(), 'dsh-tool-gate')
const RULES_FILE = path.join(RULES_DIR, 'rules.json')
const STATS_FILE = path.join(RULES_DIR, 'stats.jsonl')
const DEBUG_FILE = path.join(RULES_DIR, 'debug.log')
const DEBUG_FILE_MAX_BYTES = 512 * 1024
const RULES_VERSION = 1
const ACTIVITY_LIMIT = 200
const SEEN_LIMIT = 64
// Rare, high-information events reach the debug file even with the switch off,
// so a rule hit or a failure can be reconstructed after the fact. Only the
// high-frequency `restrict` trail waits for the switch.
const ALWAYS_LOGGED = new Set(['keyword', 'tool-enable', 'error', 'stats-error'])

export class ToolGateService extends TypertRemoteService {
  static inject = ['tools']

  static Config = z.object({
    // The global layer. Volatile so the entry keeps a live settings form and
    // the page can display it; it is written only through `setCoreTools`.
    coreTools: z.array(z.string()).default(DEFAULT_CORE).volatile(),
    // Mirror gate decisions into the Host log as they happen.
    debug: z.boolean().default(false).volatile(),
  })

  constructor(ctx, config) {
    super(ctx, 'toolGate')
    this.config = config
    // Per-agent state, keyed by the live agent object.
    this.states = new WeakMap()
    // Tool descriptions captured from agent views (preset tools are not in the global view).
    this.toolDescriptions = new Map()
    // Cached rules file, reloaded when its mtime changes.
    this.rulesCache = undefined
    this.rulesStamp = undefined
    // Bounded in-memory decision trail, surfaced by `getActivity`.
    this.activity = []

    this.registerLoaderTools()
    this.installGate()
  }

  /** Read a Config field: volatile fields expose a live getter, plain fields a value. */
  readField(value) {
    if (value && typeof value.get === 'function') {
      try { return value.get() } catch { return undefined }
    }
    return value
  }

  /** Always-visible core tool names, read live from Config. */
  get coreTools() {
    const core = this.readField(this.config.coreTools)
    return new Set(Array.isArray(core) && core.length > 0 ? core : DEFAULT_CORE)
  }

  get debugEnabled() {
    return this.readField(this.config.debug) === true
  }

  // ---------------------------------------------------------------- own rules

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

  /** Workspaces the panel can offer, from the durable registry when present. */
  listWorkspaces() {
    const registry = this.ctx.get('workspaceRegistry')
    if (!registry || typeof registry.list !== 'function') return []
    try {
      return registry.list().map(workspace => ({ path: workspace.path, title: workspace.title }))
    } catch {
      return []
    }
  }

  // ------------------------------------------------------------ activity/stats

  /** Append one decision to the bounded trail, and mirror it to the debug file when enabled. */
  record(kind, detail) {
    const entry = { at: Date.now(), kind: String(kind), detail: String(detail) }
    this.activity.push(entry)
    if (this.activity.length > ACTIVITY_LIMIT) {
      this.activity.splice(0, this.activity.length - ACTIVITY_LIMIT)
    }
    if (this.debugEnabled || ALWAYS_LOGGED.has(entry.kind)) {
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

  // ---------------------------------------------------------------- remote api

  /** Remote: registered tools with model-facing descriptions, minus the gate's own loaders. */
  async listTools() {
    try {
      const all = new Map()
      for (const tool of this.ctx.tools.schemas()) {
        if (tool.name !== ENABLE_TOOL && tool.name !== LIST_TOOL) {
          all.set(tool.name, tool.description || '')
        }
      }
      for (const name of this.coreTools) {
        if (name === ENABLE_TOOL || name === LIST_TOOL || all.has(name)) continue
        all.set(name, this.toolDescriptions.get(name) || '')
      }
      return [...all.entries()]
        .map(([name, description]) => ({ name, description }))
        .sort((a, b) => a.name.localeCompare(b.name))
    } catch {
      return []
    }
  }

  /** Remote: stored project rules plus the projects the panel may offer. */
  async getRuleState() {
    const rules = this.readRules()
    return {
      version: rules.version,
      coreTools: [...this.coreTools],
      // The standard set the gate always keeps: these never leave the always-on
      // set through the UI, only tools contributed by plugins or MCP servers do.
      defaultCore: DEFAULT_CORE,
      debug: this.debugEnabled,
      packs: rules.packs,
      projects: rules.projects,
      workspaces: this.listWorkspaces(),
      rulesFile: RULES_FILE,
      statsFile: STATS_FILE,
    }
  }

  /** Remote: the in-memory decision trail and the session statistics summary. */
  async getActivity() {
    const rows = this.readStats()
    const sessions = rows.length
    const total = key => rows.reduce((sum, row) => sum + (typeof row[key] === 'number' ? row[key] : 0), 0)
    const revealed = rows.filter(row => (row.reveals || 0) > 0)
    const firstTurns = revealed
      .map(row => row.firstRevealTurn)
      .filter(value => typeof value === 'number')
    return {
      debug: this.debugEnabled,
      activity: this.activity.slice(-80).reverse(),
      stats: {
        sessions,
        hiddenAvg: sessions > 0 ? Math.round(total('hiddenAtStart') / sessions) : 0,
        savedCharsAvg: sessions > 0 ? Math.round(total('savedChars') / sessions) : 0,
        revealRate: sessions > 0 ? revealed.length / sessions : 0,
        firstRevealAvg: firstTurns.length > 0
          ? Math.round((firstTurns.reduce((a, b) => a + b, 0) / firstTurns.length) * 10) / 10
          : null,
      },
      statsFile: STATS_FILE,
      rulesFile: RULES_FILE,
      debugFile: DEBUG_FILE,
    }
  }

  /** Remote: mirror decisions into the debug log file. */
  async setDebug(enabled) {
    const settings = this.ctx.get('settings')
    if (!settings || typeof settings.update !== 'function') {
      return { ok: false, message: 'the settings service is unavailable' }
    }
    try {
      await settings.update(this.settingsNamespace(), { debug: enabled === true })
      return { ok: true, debug: this.debugEnabled }
    } catch (err) {
      return { ok: false, message: err && err.message ? err.message : String(err) }
    }
  }

  /** Settings namespace of this plugin's own entry, used for live global edits. */
  settingsNamespace() {
    try {
      const editor = this.ctx.get('configEditor')
      const entries = editor && typeof editor.configuration === 'function' ? editor.configuration() : []
      for (const record of entries) {
        const options = record && record.entry ? record.entry.options : undefined
        if (options && options.name === '@local/dsh-tool-gate' && typeof options.id === 'string') return options.id
      }
    } catch { /* fall through to the patch row id */ }
    return 'tool-gate'
  }

  /** Remote: replace the global always-on set through the live settings form. */
  async setCoreTools(coreTools) {
    if (!Array.isArray(coreTools) || coreTools.some(name => typeof name !== 'string')) {
      return { ok: false, message: 'coreTools must be a list of tool names' }
    }
    const settings = this.ctx.get('settings')
    if (!settings || typeof settings.update !== 'function') {
      return { ok: false, message: 'the settings service is unavailable' }
    }
    // The standard set is a floor: a write may add plugin/MCP tools but never
    // drop a tool the gate always keeps.
    const wanted = [...new Set([...DEFAULT_CORE, ...coreTools])]
    try {
      await settings.update(this.settingsNamespace(), { coreTools: wanted })
      this.record('core-tools', `always-on set is now ${[...this.coreTools].length} tool(s)`)
      return { ok: true, coreTools: [...this.coreTools] }
    } catch (err) {
      return { ok: false, message: err && err.message ? err.message : String(err) }
    }
  }

  /** Remote: replace one project's keyword rules. */
  async saveProjectRules(projectPath, keywords) {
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

  /** Remote: create or replace one tool pack. `packId` empty creates a new pack. */
  async savePack(packId, name, description, tools) {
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
   * Remote: delete one pack. A referenced pack is refused unless `force` is
   * true, so the UI can show exactly which rules point at it first.
   */
  async deletePack(packId, force) {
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

  // ---------------------------------------------------------------- tools

  /** Capture name → description for every tool an agent can see, including preset tools. */
  cacheToolDescriptions(agent) {
    try {
      for (const tool of this.ctx.tools.schemas(agent)) {
        this.toolDescriptions.set(tool.name, tool.description || '')
      }
    } catch { /* ignore */ }
  }

  log(...args) {
    const text = args.map(value => (value instanceof Error ? value.message : String(value))).join(' ')
    this.appendDebug('warn', 'host', text)
    try {
      if (this.ctx.logger && typeof this.ctx.logger.warn === 'function') this.ctx.logger.warn('[tool-gate]', ...args)
      else console.warn('[tool-gate]', ...args)
    } catch { /* ignore */ }
  }

  globalToolNames() {
    try {
      return new Set(this.ctx.tools.schemas().map(tool => tool.name))
    } catch {
      return new Set()
    }
  }

  currentFullNames(state) {
    const names = new Set(state.fullNames)
    for (const name of this.globalToolNames()) names.add(name)
    return names
  }

  /** Model-visible size of the named tools, measured once per agent. */
  schemaChars(agent, names) {
    if (names.size === 0) return 0
    let chars = 0
    try {
      for (const tool of this.ctx.tools.schemas(agent)) {
        if (!names.has(tool.name)) continue
        chars += JSON.stringify(tool).length
      }
    } catch { /* ignore */ }
    return chars
  }

  /**
   * Resolve requested names, prefixes and `@pack` references against one agent's
   * hidden set. A pack expands to its own entries (never to another pack).
   * @param requestedNames - tool names, prefixes, or `@<pack id>` / `@<pack name>`.
   * @param knownNames - every tool name this agent can see before restriction.
   * @param hiddenNames - tools currently hidden by the gate.
   * @param depth - recursion guard for pack expansion.
   * @returns the enabled names and the tokens that resolved to nothing.
   */
  resolveRequested(requestedNames, knownNames, hiddenNames, depth = 0) {
    const enabled = new Set()
    const notFound = []
    const packs = depth === 0 ? this.readRules().packs : {}
    for (const token of requestedNames) {
      if (typeof token !== 'string' || token.length === 0) { notFound.push(token); continue }

      if (token.startsWith('@')) {
        const reference = token.slice(1)
        if (depth >= 2) { notFound.push(token); continue }
        const pack = packs[reference] ?? Object.values(packs).find(candidate => candidate.name === reference)
        if (pack === undefined) { notFound.push(token); continue }
        const expanded = this.resolveRequested(pack.tools, knownNames, hiddenNames, depth + 1)
        if (expanded.enabled.size === 0) notFound.push(token)
        for (const name of expanded.enabled) enabled.add(name)
        continue
      }

      if (hiddenNames.has(token)) { enabled.add(token); continue }
      const prefixMatches = [...hiddenNames].filter(name => name.startsWith(token))
      if (prefixMatches.length > 0) {
        for (const name of prefixMatches) enabled.add(name)
        continue
      }
      if (!knownNames.has(token)) notFound.push(token)
    }
    return { enabled, notFound }
  }

  /**
   * Apply the visible set. Re-registering a restriction rebuilds the request
   * tool table and invalidates the prefix cache, so an unchanged set is a no-op.
   * @returns whether a new restriction was installed.
   */
  applyRestriction(agent, state, extraEnabled) {
    const known = this.currentFullNames(state)
    const wanted = new Set([...this.coreTools, ENABLE_TOOL, LIST_TOOL, ...extraEnabled])
    const allowed = [...wanted].filter(name => known.has(name)).sort()
    state.enabled = new Set(extraEnabled)

    const unchanged = state.dispose !== undefined
      && state.allowed.length === allowed.length
      && state.allowed.every((name, index) => name === allowed[index])
    if (unchanged) return false

    if (state.dispose) {
      try { state.dispose() } catch { /* ignore */ }
      state.dispose = undefined
    }
    try {
      state.dispose = agent.ctx.tools.restrict({ allow: allowed })
      state.allowed = allowed
      state.restricts += 1
      this.record('restrict', `allow ${allowed.length} of ${known.size} visible tool(s)`)
    } catch (err) {
      this.log('restrict failed, keeping only self tools:', err && err.message ? err.message : err)
      state.enabled = new Set()
      try {
        state.dispose = agent.ctx.tools.restrict({ allow: [ENABLE_TOOL, LIST_TOOL] })
        state.allowed = [ENABLE_TOOL, LIST_TOOL]
      } catch (err2) {
        this.log('fallback restrict also failed:', err2 && err2.message ? err2.message : err2)
      }
    }
    return true
  }

  stateOf(agent) {
    let state = this.states.get(agent)
    if (!state) {
      let fullNames = new Set()
      try { fullNames = new Set(this.ctx.tools.schemas(agent).map(tool => tool.name)) } catch { /* ignore */ }
      let projectPath
      try { projectPath = this.projectOf(agent.session && agent.session.header && agent.session.header.cwd) } catch { /* ignore */ }
      // Measure the hidden surface BEFORE the first restriction: afterwards the
      // agent view no longer exposes the hidden schemas.
      const core = this.coreTools
      const hiddenNames = new Set([...fullNames].filter(name =>
        !core.has(name) && name !== ENABLE_TOOL && name !== LIST_TOOL,
      ))
      state = {
        dispose: undefined,
        enabled: new Set(),
        allowed: [],
        fullNames,
        projectPath,
        hiddenAtStart: hiddenNames.size,
        savedChars: this.schemaChars(agent, hiddenNames),
        reveals: 0,
        firstRevealTurn: undefined,
        restricts: 0,
        turn: 0,
        step: 0,
        seen: new Set(),
        startedAt: Date.now(),
      }
      this.states.set(agent, state)
      this.applyRestriction(agent, state, new Set())
      this.record('agent-created', projectPath === undefined ? 'no project' : projectPath)
    }
    return state
  }

  hiddenNames(known, state) {
    return new Set([...known].filter(name =>
      !this.coreTools.has(name) && name !== ENABLE_TOOL && name !== LIST_TOOL && !state.enabled.has(name),
    ))
  }

  /**
   * Judge one batch of incoming messages against the project's keyword rules.
   * Only real user input counts: injected context (`runtime-context`,
   * `agent-instructions`, `goal`, `compaction`, …) shares the user role but
   * carries another `source.kind`, and looking at it fires rules the user never
   * asked for. Each message is judged once, so the inbox edge and the step-1
   * fallback cannot double-reveal.
   */
  scanMessages(agent, messages, origin) {
    const state = this.stateOf(agent)
    const texts = []
    for (const message of messages ?? []) {
      if (!message || typeof message !== 'object') continue
      if (typeof message.role === 'string' && message.role !== 'user') continue
      const kind = message.source && message.source.kind
      if (kind !== undefined && kind !== 'user') continue
      const id = message.id
      if (typeof id === 'string') {
        if (state.seen.has(id)) continue
        state.seen.add(id)
        if (state.seen.size > SEEN_LIMIT) {
          state.seen = new Set([...state.seen].slice(-Math.floor(SEEN_LIMIT / 2)))
        }
      }
      const text = cleanUserText(textOf(message.content))
      if (text.length > 0) texts.push(text)
    }
    if (texts.length === 0) return

    const haystack = texts.join('\n').toLowerCase()
    const keywords = this.keywordsFor(state.projectPath)
    if (Object.keys(keywords).length === 0) return

    const known = this.currentFullNames(state)
    const hidden = this.hiddenNames(known, state)
    const toEnable = new Set()
    const hits = []
    for (const [keyword, targets] of Object.entries(keywords)) {
      const matched = splitKeywords(keyword).find(part => haystack.includes(part.toLowerCase()))
      if (matched === undefined) continue
      const { enabled } = this.resolveRequested(Array.isArray(targets) ? targets : [targets], known, hidden)
      if (enabled.size === 0) continue
      hits.push(matched)
      for (const name of enabled) toEnable.add(name)
    }
    if (toEnable.size === 0) return

    const changed = this.applyRestriction(agent, state, new Set([...state.enabled, ...toEnable]))
    if (changed) {
      state.reveals += 1
      if (state.firstRevealTurn === undefined) state.firstRevealTurn = state.turn
    }
    this.record('keyword', `${origin} hit "${hits.join('", "')}" → ${toEnable.size} tool(s)`)
  }

  registerLoaderTools() {
    const ctx = this.ctx

    ctx.tools.register({
      name: ENABLE_TOOL,
      description:
        'Load (unhide) tools on demand. Pass tool names or name prefixes ' +
        '(for example "email" or "mcp__chengdu_db"). Hidden tools cost no context until enabled. ' +
        'Use list_tool_groups to see what is available.',
      parameters: {
        type: 'object',
        properties: {
          names: {
            type: 'array',
            items: { type: 'string' },
            description: 'Tool names or prefixes to enable.',
          },
        },
        required: ['names'],
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            enabled: { type: 'array', items: { type: 'string' } },
            notFound: { type: 'array', items: { type: 'string' } },
          },
          required: ['enabled', 'notFound'],
        },
        render: (_args, value) => [{
          type: 'text',
          text: 'Enabled: ' + (value.enabled.length ? value.enabled.join(', ') : '(none)')
            + ' | Not found: ' + (value.notFound.length ? value.notFound.join(', ') : '(none)'),
        }],
      },
      execute: async (args, exec) => {
        const agent = exec.agent
        if (!agent) return { enabled: [], notFound: args.names }
        const state = this.stateOf(agent)
        const known = this.currentFullNames(state)
        const hidden = this.hiddenNames(known, state)
        const { enabled, notFound } = this.resolveRequested(args.names, known, hidden)
        this.applyRestriction(agent, state, new Set([...state.enabled, ...enabled]))
        this.record('tool-enable', `requested "${args.names.join('", "')}" → ${enabled.size} tool(s)`)
        return { enabled: [...enabled], notFound }
      },
    })

    ctx.tools.register({
      name: LIST_TOOL,
      description:
        'List the tools that are hidden by default and can be enabled on demand. ' +
        'Returns names only (a compact index), grouped by prefix.',
      parameters: { type: 'object', properties: {} },
      output: {
        schema: { type: 'object' },
        render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
      },
      execute: async (_args, exec) => {
        const agent = exec.agent
        const state = agent ? this.stateOf(agent) : { enabled: new Set() }
        const known = this.currentFullNames(state)
        const hidden = [...this.hiddenNames(known, state)].sort()
        const hiddenByPrefix = {}
        for (const name of hidden) {
          const sep = name.indexOf('_')
          const prefix = sep > 0 ? name.slice(0, sep + 1) : name.slice(0, 1)
          ;(hiddenByPrefix[prefix] ??= []).push(name)
        }
        const packs = {}
        for (const [id, pack] of Object.entries(this.readRules().packs)) {
          packs[pack.name] = { id, tools: pack.tools.length }
        }
        return {
          hiddenByPrefix,
          packs,
          enabled: [...state.enabled],
          core: [...this.coreTools].filter(name => known.has(name)),
        }
      },
    })
  }

  installGate() {
    this.ctx.on('agent/created', async ({ agent }) => {
      this.cacheToolDescriptions(agent)
      this.stateOf(agent)
    })

    // Judge a message the moment it enters the inbox: this runs before the
    // turn resolves its tools, so a first-message rule applies to step 1.
    this.ctx.on('agent/inbox/inserted', async ({ agent, message }) => {
      if (!agent) return
      try {
        this.scanMessages(agent, [message], 'inbox')
      } catch (err) {
        this.record('error', 'inbox scan failed: ' + (err && err.message ? err.message : String(err)))
      }
    })

    // Fallback for sessions restored before this plugin attached, where the
    // claimed messages never produced an inbox edge we saw.
    this.ctx.on('agent/pre-step', async ({ agent, messages, turn, step }, next) => {
      try {
        if (agent) {
          const state = this.stateOf(agent)
          if (typeof turn === 'number') state.turn = turn
          if (typeof step === 'number') state.step = step
          this.scanMessages(agent, messages, 'pre-step')
        }
      } catch (err) {
        this.record('error', 'pre-step scan failed: ' + (err && err.message ? err.message : String(err)))
      }
      return next()
    })

    this.ctx.on('agent/disposed', async ({ agent }) => {
      try {
        const state = this.states.get(agent)
        if (!state) return
        let sessionId
        try {
          sessionId = agent.session && typeof agent.session.id === 'string' ? agent.session.id : agent.id
        } catch { /* ignore */ }
        this.appendStats({
          at: new Date().toISOString(),
          sessionId,
          project: state.projectPath,
          hiddenAtStart: state.hiddenAtStart ?? 0,
          savedChars: state.savedChars ?? 0,
          reveals: state.reveals,
          // An inbox-edge reveal happens before the first step, when `turn` is
          // still 0; report it as turn 1 rather than turn 0.
          firstRevealTurn: state.firstRevealTurn === undefined ? null : Math.max(1, state.firstRevealTurn),
          restricts: state.restricts,
          lastTurn: state.turn,
          durationMs: Date.now() - state.startedAt,
        })
        this.record('agent-disposed', `reveals ${state.reveals}, restricts ${state.restricts}`)
      } catch (err) {
        this.record('error', 'stats append failed: ' + (err && err.message ? err.message : String(err)))
      }
    })
  }
}

// Mark the page-facing methods as Remote, exactly as `@Remote('name')` would.
Object.defineProperty(ToolGateService.prototype, REMOTE_METHOD_DESCRIPTOR, {
  configurable: true,
  value: Object.freeze({
    version: 1,
    methods: Object.freeze([
      Object.freeze({ method: 'listTools', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'getRuleState', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'getActivity', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'saveProjectRules', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'savePack', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'deletePack', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'setCoreTools', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'setDebug', invocation: Object.freeze({ kind: 'direct' }) }),
    ]),
  }),
})

export const inject = ['tools']
export const Config = ToolGateService.Config

/**
 * Mount the gate. The Service table is shared by the whole Context tree, so a
 * Service provided on this row's Context is visible to the Gateway's
 * source-mode discovery (which scans `ctx.reflect.props`) while its disposer
 * stays owned by this plugin's fiber, so a reload or uninstall releases it.
 */
export function apply(ctx, config) {
  new ToolGateService(ctx, config)
}

/** Accept only `{ keyword: string[] }`; `undefined` means the shape is wrong. */
function normalizeKeywords(value) {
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

/** Coerce a parsed file into the documented shape, discarding anything unexpected. */
/** One stored keyword cell may carry several keywords: `邮件, email, gmail`. */
function splitKeywords(value) {
  return String(value)
    .split(/[,，、|/]+/)
    .map(part => part.trim())
    .filter(part => part.length > 0)
}

function normalizeToolList(value) {
  const list = Array.isArray(value) ? value : [value]
  return [...new Set(list.map(item => String(item).trim()).filter(item => item.length > 0))]
}

function normalizeRules(value) {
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

/** Exact model-facing text of one message's content blocks. */
function textOf(content) {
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
function cleanUserText(text) {
  if (typeof text !== 'string' || text.length === 0) return ''
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[A-Za-z]:\\[^\s，。；、）】]+/g, ' ')
    .replace(/(^|\s)\/[^\s，。；、）】]+/g, ' ')
    .trim()
}
