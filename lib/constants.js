// Shared constants and on-disk locations for the tool gate.

import os from 'node:os'
import path from 'node:path'

/** `~/.dsh` (or the deployment's DSH_HOME) holding this plugin's own files. */
function dshHome() {
  const configured = process.env.DSH_HOME
  return configured && configured.length > 0 ? configured : path.join(os.homedir(), '.dsh')
}

export const RULES_DIR = path.join(dshHome(), 'dsh-tool-gate')
export const RULES_FILE = path.join(RULES_DIR, 'rules.json')
export const STATS_FILE = path.join(RULES_DIR, 'stats.jsonl')
export const DEBUG_FILE = path.join(RULES_DIR, 'debug.log')
export const DEBUG_FILE_MAX_BYTES = 512 * 1024
export const RULES_VERSION = 1
export const ACTIVITY_LIMIT = 200
export const SEEN_LIMIT = 64
// Rare, high-information events reach the debug file even with the switch off,
// so a rule hit or a failure can be reconstructed after the fact. Only the
// high-frequency `restrict` trail waits for the switch.
export const ALWAYS_LOGGED = new Set(['keyword', 'tool-enable', 'error', 'stats-error'])

export const ENABLE_TOOL = 'enable_tools'
export const LIST_TOOL = 'list_tool_groups'

export const DEFAULT_CORE = [
  'read', 'write', 'edit', 'read_image', 'glob', 'grep',
  'bash', 'pwsh', 'skill', 'todo_write',
  'web_search', 'web_fetch', 'ask_user_question', 'present',
  'create_goal', 'get_goal', 'update_goal',
  'job_list', 'job_output', 'job_kill',
  'schedule_create', 'schedule_edit', 'schedule_list', 'schedule_view',
  'document_convert', 'document_recalculate', 'document_render',
  'subagent', 'subagent_fork', 'list_subagent_models',
  'list_agents', 'send_message', 'wait_agent',
  'workflow', 'exit_plan_mode', 'plugin_manager',
]

// DSH 0.3 renamed the Office tools; keep stored `coreTools` lists working.
export const LEGACY_CORE_NAMES = {
  office_convert: 'document_convert',
  office_recalculate: 'document_recalculate',
  office_render: 'document_render',
}
