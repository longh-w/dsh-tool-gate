// The gate itself: per-agent hidden sets, the `restrict` call that removes
// tools from the model's view, and the keyword rules that reveal them again.

import { ENABLE_TOOL, LIST_TOOL, SEEN_LIMIT } from './constants.js'
import { cleanUserText, splitKeywords, textOf } from './text.js'

export class Gate {
  /**
   * @param ctx - the Host context (`ctx.tools`, `ctx.on`).
   * @param rules - {@link RulesStore} for packs and keyword rules.
   * @param telemetry - {@link Telemetry} for the decision trail and stats.
   * @param coreTools - live `() => Set<string>` reading the Config.
   */
  constructor({ ctx, rules, telemetry, coreTools }) {
    this.ctx = ctx
    this.rules = rules
    this.telemetry = telemetry
    this.coreTools = coreTools
    // Per-agent state, keyed by the live agent object.
    this.states = new WeakMap()
    // Tool descriptions captured from agent views (preset tools are not in the global view).
    this.toolDescriptions = new Map()
  }

  /** Capture name → description for every tool an agent can see, including preset tools. */
  cacheToolDescriptions(agent) {
    try {
      for (const tool of this.ctx.tools.schemas(agent)) {
        this.toolDescriptions.set(tool.name, tool.description || '')
      }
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
    const packs = depth === 0 ? this.rules.readRules().packs : {}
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
    const wanted = new Set([...this.coreTools(), ENABLE_TOOL, LIST_TOOL, ...extraEnabled])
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
      this.telemetry.record('restrict', `allow ${allowed.length} of ${known.size} visible tool(s)`)
    } catch (err) {
      this.telemetry.log('restrict failed, keeping only self tools:', err && err.message ? err.message : err)
      state.enabled = new Set()
      try {
        state.dispose = agent.ctx.tools.restrict({ allow: [ENABLE_TOOL, LIST_TOOL] })
        state.allowed = [ENABLE_TOOL, LIST_TOOL]
      } catch (err2) {
        this.telemetry.log('fallback restrict also failed:', err2 && err2.message ? err2.message : err2)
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
      try { projectPath = this.rules.projectOf(agent.session && agent.session.header && agent.session.header.cwd) } catch { /* ignore */ }
      // Measure the hidden surface BEFORE the first restriction: afterwards the
      // agent view no longer exposes the hidden schemas.
      const core = this.coreTools()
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
      this.telemetry.record('agent-created', projectPath === undefined ? 'no project' : projectPath)
    }
    return state
  }

  hiddenNames(known, state) {
    return new Set([...known].filter(name =>
      !this.coreTools().has(name) && name !== ENABLE_TOOL && name !== LIST_TOOL && !state.enabled.has(name),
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
    const keywords = this.rules.keywordsFor(state.projectPath)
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
    this.telemetry.record('keyword', `${origin} hit "${hits.join('", "')}" → ${toEnable.size} tool(s)`)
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
        this.telemetry.record('error', 'inbox scan failed: ' + (err && err.message ? err.message : String(err)))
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
        this.telemetry.record('error', 'pre-step scan failed: ' + (err && err.message ? err.message : String(err)))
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
        this.telemetry.appendStats({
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
        this.telemetry.record('agent-disposed', `reveals ${state.reveals}, restricts ${state.restricts}`)
      } catch (err) {
        this.telemetry.record('error', 'stats append failed: ' + (err && err.message ? err.message : String(err)))
      }
    })
  }
}
