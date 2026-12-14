// The two loader tools the gate itself exposes: `enable_tools` and
// `list_tool_groups`.

import { ENABLE_TOOL, LIST_TOOL } from './constants.js'

/**
 * @param ctx - the Host context (`ctx.tools`).
 * @param gate - {@link Gate} resolving and applying the visible set.
 * @param rules - {@link RulesStore} for the pack table.
 * @param telemetry - {@link Telemetry} for the decision trail.
 * @param coreTools - live `() => Set<string>` reading the Config.
 */
export function registerLoaderTools(ctx, { gate, rules, telemetry, coreTools }) {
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
      const state = gate.stateOf(agent)
      const known = gate.currentFullNames(state)
      const hidden = gate.hiddenNames(known, state)
      const { enabled, notFound } = gate.resolveRequested(args.names, known, hidden)
      gate.applyRestriction(agent, state, new Set([...state.enabled, ...enabled]))
      telemetry.record('tool-enable', `requested "${args.names.join('", "')}" → ${enabled.size} tool(s)`)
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
      const state = agent ? gate.stateOf(agent) : { enabled: new Set() }
      const known = gate.currentFullNames(state)
      const hidden = [...gate.hiddenNames(known, state)].sort()
      const hiddenByPrefix = {}
      for (const name of hidden) {
        const sep = name.indexOf('_')
        const prefix = sep > 0 ? name.slice(0, sep + 1) : name.slice(0, 1)
        ;(hiddenByPrefix[prefix] ??= []).push(name)
      }
      const packs = {}
      for (const [id, pack] of Object.entries(rules.readRules().packs)) {
        packs[pack.name] = { id, tools: pack.tools.length }
      }
      return {
        hiddenByPrefix,
        packs,
        enabled: [...state.enabled],
        core: [...coreTools()].filter(name => known.has(name)),
      }
    },
  })
}
