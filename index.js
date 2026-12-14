// Tool gate — entry point.
//
// The host implementation lives in `lib/`: `constants.js` (limits and defaults),
// `text.js` (pure helpers), `rules.js` (rules.json + packs), `telemetry.js`
// (activity, debug log, stats), `gate.js` (hidden-set state machine),
// `loader-tools.js` (enable_tools / list_tool_groups), and `service.js` (the
// Remote service that wires them together).

export { ToolGateService, apply, inject, Config } from './lib/service.js'
