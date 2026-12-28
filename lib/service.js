// Tool gate — on-demand tool loading for DeepSeek Harness.
//
// Keeps the "standard mode" tool set always visible and hides every other
// global tool (MCP tools, extra plugin tools) until the model enables them
// through `enable_tools` or a project-level keyword rule. Hiding a tool
// removes its whole schema from the system prompt and request header, so a
// fresh session starts with only the core schemas in context.
//
// Two layers:
//   global  — `coreTools`, the always-on standard set.
//   project — one keyword rule set per Workspace, stored in
//             `$DSH_HOME/dsh-tool-gate/rules.json` (default `~/.dsh/...`).
//
// The plugin is a TypertRemoteService so the Web page can read the tool
// catalog, edit project rules, and inspect activity and statistics.

import z from '@deepseek-ai/schemastery'
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'

import {
  DEFAULT_CORE,
  DEBUG_FILE,
  ENABLE_TOOL,
  LEGACY_CORE_NAMES,
  LIST_TOOL,
  RULES_FILE,
  STATS_FILE,
} from './constants.js'
import { Gate } from './gate.js'
import { registerLoaderTools } from './loader-tools.js'
import { RulesStore } from './rules.js'
import { Telemetry } from './telemetry.js'

// String key under which the Remote method markers live on a Service prototype.
// Equivalent to what the (TypeScript-only) `@Remote('name')` decorator writes.
const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods'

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
    this.telemetry = new Telemetry({
      debugEnabled: () => this.debugEnabled,
      loggerOf: () => this.ctx.logger,
    })
    this.rules = new RulesStore({
      log: (...args) => this.telemetry.log(...args),
      record: (kind, detail) => this.telemetry.record(kind, detail),
    })
    this.gate = new Gate({
      ctx,
      rules: this.rules,
      telemetry: this.telemetry,
      coreTools: () => this.coreTools,
    })

    registerLoaderTools(ctx, {
      gate: this.gate,
      rules: this.rules,
      telemetry: this.telemetry,
      coreTools: () => this.coreTools,
    })
    this.gate.installGate()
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
    const names = Array.isArray(core) && core.length > 0 ? core : DEFAULT_CORE
    return new Set(names.map(name => LEGACY_CORE_NAMES[name] ?? name))
  }

  get debugEnabled() {
    return this.readField(this.config.debug) === true
  }

  /** Workspaces the panel can offer, from the durable registry when present. */
  listWorkspaces() {
    const registry = this.ctx.get('workspaceRegistry')
    if (!registry || typeof registry.list !== 'function') return []
    try {
      return registry.list().map(workspace => ({
        path: registry.environments.mainDirectory(workspace.defaultEnvironmentId),
        title: workspace.title,
      }))
    } catch {
      return []
    }
  }

  // ---------------------------------------------------------------- remote api

  /** Remote: registered tools with model-facing descriptions, minus the gate's own loaders. */
  async listTools() {
    try {
      const all = new Map()
      for (const tool of this.ctx.tools.getAll()) {
        if (tool.name !== ENABLE_TOOL && tool.name !== LIST_TOOL) {
          all.set(tool.name, tool.description || '')
        }
      }
      for (const name of this.coreTools) {
        if (name === ENABLE_TOOL || name === LIST_TOOL || all.has(name)) continue
        all.set(name, this.gate.toolDescriptions.get(name) || '')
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
    const rules = this.rules.readRules()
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
    const rows = this.telemetry.readStats()
    const sessions = rows.length
    const total = key => rows.reduce((sum, row) => sum + (typeof row[key] === 'number' ? row[key] : 0), 0)
    const revealed = rows.filter(row => (row.reveals || 0) > 0)
    const firstTurns = revealed
      .map(row => row.firstRevealTurn)
      .filter(value => typeof value === 'number')
    return {
      debug: this.debugEnabled,
      activity: this.telemetry.activity.slice(-80).reverse(),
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
        if (options && options.name === '@longh-w/dsh-tool-gate' && typeof options.id === 'string') return options.id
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
      this.telemetry.record('core-tools', `always-on set is now ${[...this.coreTools].length} tool(s)`)
      return { ok: true, coreTools: [...this.coreTools] }
    } catch (err) {
      return { ok: false, message: err && err.message ? err.message : String(err) }
    }
  }

  /** Remote: replace one project's keyword rules. */
  async saveProjectRules(projectPath, keywords) {
    return this.rules.saveProjectRules(projectPath, keywords)
  }

  /** Remote: create or replace one tool pack. `packId` empty creates a new pack. */
  async savePack(packId, name, description, tools) {
    return this.rules.savePack(packId, name, description, tools)
  }

  /** Remote: delete one pack; a referenced pack needs the caller's confirmation. */
  async deletePack(packId, force) {
    return this.rules.deletePack(packId, force)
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
