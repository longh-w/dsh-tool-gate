window.__ModuleLoader__.load({
  id: '@longh-w/dsh-tool-gate',
  factory(require) {
    const React = require('react')
    const { useState, useEffect, useMemo, useCallback, useRef } = React
    const h = React.createElement

    // Left-sidebar panel id: it keys the `main` page and the sidebar entry.
    const PANEL_ID = 'tool-gate'
    const PANEL_LABEL = '工具门控'
    // Tools rendered per expanded prefix group before "show the rest".
    const GROUP_CHIP_LIMIT = 18

    // Copy of the Host management pages' design language: .5px borders, 12/18
    // secondary notes, 13/20 controls, theme radius/token scale. Class names are
    // prefixed `tgt-`.
    const CSS = `
.tgt-page{box-sizing:border-box;width:100%;height:100%;max-width:920px;margin:0 auto;padding:24px 28px 0;color:var(--dsw-alias-label-primary);display:flex;flex-direction:column;gap:14px;font-family:inherit;overflow:hidden}
.tgt-page *{box-sizing:border-box}
.tgt-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding-bottom:56px;display:flex;flex-direction:column;gap:16px}
.tgt-head,.tgt-tabs{flex:none}
.tgt-head{display:flex;flex-direction:column;gap:10px}
.tgt-headTop{display:flex;align-items:center;gap:12px;min-width:0;flex-wrap:wrap}
.tgt-back{appearance:none;display:inline-flex;align-items:center;gap:4px;padding:2px 6px 2px 2px;margin-right:4px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;transition:background-color .12s,color .12s}
.tgt-back:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
.tgt-back:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tgt-title{margin:0;font-size:20px;font-weight:600;line-height:28px}
.tgt-tag{border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;padding:1px 6px;white-space:nowrap}
.tgt-banner{margin:0;padding:8px 12px;border-radius:var(--dsw-radius-md);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;overflow-wrap:anywhere}
.tgt-tabs{display:flex;align-items:center;gap:2px;min-width:0;overflow-x:auto;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.tgt-tab{appearance:none;position:relative;flex:none;padding:8px 10px;border:0;border-bottom:2px solid transparent;border-radius:var(--dsw-radius-sm) var(--dsw-radius-sm) 0 0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:20px;white-space:nowrap;cursor:pointer;transition:background-color .12s,color .12s,border-color .12s}
.tgt-tab:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
.tgt-tab[aria-selected=true]{color:var(--dsw-alias-label-primary);font-weight:600;border-bottom-color:var(--dsw-alias-label-primary)}
.tgt-tab:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tgt-tabCount{margin-left:6px;font-size:11px;font-weight:400;color:var(--dsw-alias-label-tertiary)}
.tgt-section{display:flex;flex-direction:column;gap:10px;min-width:0}
.tgt-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0}
.tgt-note{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.tgt-count{border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;padding:1px 6px;white-space:nowrap}
.tgt-input,.tgt-select{box-sizing:border-box;width:100%;height:32px;border-radius:var(--dsw-radius-md);border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;padding:0 10px;outline:none;transition:border-color .12s,background-color .12s}
.tgt-input:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.tgt-input:focus-visible{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tgt-input::placeholder{color:var(--dsw-alias-label-tertiary)}
.tgt-search{max-width:300px}
.tgt-btn{appearance:none;flex:none;height:28px;padding:0 12px;border-radius:var(--dsw-radius-sm);border:.5px solid var(--dsw-alias-border-l3);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;white-space:nowrap;cursor:pointer;transition:background-color .12s,color .12s,border-color .12s}
.tgt-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.tgt-btn:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active)}
.tgt-btn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tgt-btn:disabled{opacity:.45;cursor:default}
.tgt-btnPrimary{background:var(--dsw-alias-state-business-primary);border-color:transparent;color:#fff}
.tgt-btnPrimary:hover:not(:disabled){background:var(--dsw-alias-state-business-primary);opacity:.9}
.tgt-btnLink{appearance:none;height:auto;padding:0;border:0;background:transparent;color:var(--dsw-alias-state-business-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}
.tgt-btnLink:hover{text-decoration:underline}
.tgt-iconBtn{appearance:none;flex:none;display:inline-grid;place-items:center;width:26px;height:26px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);font-size:14px;line-height:1;cursor:pointer;transition:background-color .12s,color .12s}
.tgt-iconBtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tgt-iconBtn[data-danger]:hover{color:var(--dsw-alias-state-error-primary)}
.tgt-iconBtn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tgt-groups{display:flex;flex-direction:column;min-width:0}
.tgt-group{border-top:.5px solid var(--dsw-alias-border-l2);min-width:0}
.tgt-group:first-child{border-top:0}
.tgt-groupHead{appearance:none;display:flex;align-items:center;gap:8px;width:100%;margin:0;padding:8px 2px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer}
.tgt-groupHead:hover{color:var(--dsw-alias-label-primary)}
.tgt-groupHead:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tgt-groupName{font-family:var(--dsw-font-mono,var(--ds-font-family-code,ui-monospace,Menlo,Consolas,monospace));min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tgt-groupBody{display:flex;flex-wrap:wrap;gap:6px;padding:2px 2px 12px}
.tgt-chip{display:inline-flex;align-items:center;max-width:100%;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);color:var(--dsw-alias-label-secondary);font-family:var(--dsw-font-mono,var(--ds-font-family-code,ui-monospace,Menlo,Consolas,monospace));font-size:11px;line-height:16px;padding:1px 6px}
.tgt-chip[data-kind=core]{color:var(--dsw-alias-label-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,transparent)}
.tgt-chip[data-pack]{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 45%,transparent);color:var(--dsw-alias-state-business-primary);font-family:inherit}
.tgt-chipName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tgt-chipRemove{appearance:none;flex:none;padding:0 0 0 4px;border:0;background:transparent;color:inherit;font-size:11px;line-height:1;cursor:pointer;opacity:0;transition:opacity .12s}
.tgt-chip:hover .tgt-chipRemove,.tgt-chipRemove:focus-visible{opacity:.75}
.tgt-chipRemove:hover{opacity:1;color:var(--dsw-alias-state-error-primary)}
.tgt-chipRemove:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tgt-more{appearance:none;height:20px;padding:0 8px;border:.5px dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;line-height:16px;cursor:pointer}
.tgt-more:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}
.tgt-chips{display:flex;flex-wrap:wrap;align-items:flex-start;align-content:flex-start;gap:6px;min-width:0}
.tgt-empty{padding:6px 0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.tgt-emptyState{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:16px;border:.5px dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.tgt-emptyState strong{color:var(--dsw-alias-label-secondary);font-size:13px;font-weight:500;line-height:20px}
.tgt-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:12px;align-items:start}
.tgt-card{display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:10px;padding:14px 16px;aspect-ratio:1/1;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-settings-card-fill,transparent);min-width:0;overflow:hidden}
.tgt-cardHead{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;min-width:0}
.tgt-cardTitle{display:flex;flex-direction:column;gap:2px;min-width:0}
.tgt-cardName{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;line-height:22px;min-width:0}
.tgt-cardNameText{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tgt-cardPath{font-family:var(--dsw-font-mono,var(--ds-font-family-code,ui-monospace,Menlo,Consolas,monospace));font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tgt-cardDesc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.tgt-cardActions{display:flex;align-items:center;gap:2px;flex:none}
.tgt-cardBody{display:flex;flex-direction:column;gap:8px;min-width:0;min-height:0;overflow-y:auto;scrollbar-width:thin}
.tgt-cardMeta{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0}
.tgt-cardFoot{display:flex;justify-content:flex-end;flex:none;padding-top:2px}
.tgt-rule{display:flex;align-items:flex-start;gap:12px;padding:10px 0;border-top:.5px solid var(--dsw-alias-border-l2);min-width:0}
.tgt-rule:first-child{border-top:0;padding-top:0}
.tgt-ruleMain{display:flex;flex-direction:column;gap:6px;min-width:0;flex:1 1 auto}
.tgt-ruleKeyword{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;line-height:20px;min-width:0}
.tgt-keywordButton{appearance:none;padding:0 2px;margin:0;border:0;border-radius:var(--dsw-radius-xs);background:transparent;color:inherit;font:inherit;cursor:text;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tgt-keywordButton:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tgt-keywordButton:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.tgt-keywordPart{white-space:nowrap}
.tgt-keywordSep{opacity:.45;font-weight:400}
.tgt-keywordInput{height:24px;width:220px;border-radius:var(--dsw-radius-sm);border:.5px solid var(--dsw-alias-state-business-primary);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;padding:0 6px;outline:none}
.tgt-ruleActions{display:flex;align-items:center;gap:2px;flex:none}
.tgt-status{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);min-width:0;overflow-wrap:anywhere}
.tgt-status[data-tone=dirty]{color:var(--dsw-alias-state-warn-primary)}
.tgt-status[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
.tgt-status[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
.tgt-statGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:10px}
.tgt-stat{display:flex;flex-direction:column;gap:2px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform)}
.tgt-statLabel{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}
.tgt-statValue{color:var(--dsw-alias-label-primary);font-size:16px;font-weight:600;line-height:22px}
.tgt-check{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;cursor:pointer}
.tgt-check input{accent-color:var(--dsw-alias-state-business-primary);margin:0;cursor:pointer}
.tgt-log{display:flex;flex-direction:column;gap:2px;max-height:280px;overflow:auto;padding:4px 0;font-family:var(--dsw-font-mono,var(--ds-font-family-code,ui-monospace,Menlo,Consolas,monospace))}
.tgt-logRow{display:flex;gap:10px;font-size:11px;line-height:17px;min-width:0}
.tgt-logTime{flex:none;width:80px;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary)}
.tgt-logKind{flex:none;width:96px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tgt-logDetail{min-width:0;color:var(--dsw-alias-label-primary);word-break:break-all}
.tgt-backdrop{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,#000 38%,transparent)}
.tgt-dialog{display:flex;flex-direction:column;gap:14px;width:min(680px,100%);max-height:82vh;padding:18px 18px 16px;border-radius:var(--dsw-radius-lg);border:.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-soft)}
.tgt-dialogHead{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tgt-dialogTitle{margin:0;font-size:15px;font-weight:600;line-height:22px}
.tgt-dialogSub{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.tgt-dialogBody{display:flex;flex-direction:column;gap:10px;min-height:0;flex:1 1 auto}
.tgt-field{display:flex;flex-direction:column;gap:6px}
.tgt-fieldLabel{font-size:13px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary)}
.tgt-picker{display:flex;flex-direction:column;gap:2px;min-height:160px;max-height:320px;overflow:auto;padding:6px 8px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md)}
.tgt-pickerGroup{display:flex;flex-direction:column;min-width:0}
.tgt-pickerHead{display:flex;align-items:center;gap:8px;padding:6px 2px 2px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.tgt-pickerHead input{accent-color:var(--dsw-alias-state-business-primary);margin:0;cursor:pointer}
.tgt-pickerSection{display:flex;flex-direction:column;padding-bottom:6px;margin-bottom:4px;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.tgt-pickerSectionTitle{padding:2px 2px 4px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}
.tgt-option{display:flex;align-items:flex-start;gap:8px;padding:3px 4px;border-radius:var(--dsw-radius-xs);cursor:pointer;min-width:0}
.tgt-option:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tgt-option input{accent-color:var(--dsw-alias-state-business-primary);margin:2px 0 0;cursor:pointer}
.tgt-optionMain{display:flex;flex-direction:column;min-width:0}
.tgt-optionName{font-family:var(--dsw-font-mono,var(--ds-font-family-code,ui-monospace,Menlo,Consolas,monospace));font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary)}
.tgt-optionDesc{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tgt-dialogFoot{display:flex;align-items:center;gap:8px;justify-content:flex-end;padding-top:2px}
.tgt-dialogHint{margin-right:auto;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.tgt-chevron,.tgt-btn,.tgt-input,.tgt-iconBtn{transition:none}}
`

    function prefixOf(name) {
      if (name.startsWith('mcp__')) {
        const rest = name.slice(5)
        const index = rest.indexOf('__')
        return index > 0 ? 'mcp__' + rest.slice(0, index + 2) : 'mcp__'
      }
      const index = name.indexOf('_')
      return index >= 3 ? name.slice(0, index + 1) : '其他'
    }

    function groupByPrefix(items) {
      const map = {}
      for (const item of items) {
        const name = typeof item === 'string' ? item : item.name
        const prefix = prefixOf(name)
        ;(map[prefix] ??= []).push(item)
      }
      return map
    }

    // Editor rows <-> stored `{ keyword: string[] }`. Duplicate keywords merge
    // their tool lists; rows without a keyword or without tools are dropped.
    function rowsFromDict(dict) {
      return Object.entries(dict || {}).map(([keyword, tools]) => ({
        keyword,
        tools: (Array.isArray(tools) ? tools : [String(tools)]).filter(Boolean),
      }))
    }
    function dictFromRows(rows) {
      const out = {}
      for (const row of rows || []) {
        const keyword = String(row.keyword || '').trim()
        if (!keyword) continue
        const tools = (Array.isArray(row.tools) ? row.tools : []).filter(Boolean)
        if (tools.length === 0) continue
        out[keyword] = [...new Set([...(out[keyword] || []), ...tools])]
      }
      return out
    }
    // One rule may list several keywords; they share the same tool set and any
    // one of them triggers the rule.
    function splitKeywords(value) {
      return String(value)
        .split(/[,，、|/]+/)
        .map(part => part.trim())
        .filter(part => part.length > 0)
    }
    function joinKeywords(value) {
      return [...new Set(splitKeywords(value))].join(', ')
    }

    function sameDict(left, right) {
      return JSON.stringify(left) === JSON.stringify(right)
    }
    function timeOf(ms) {
      try {
        return new Date(ms).toLocaleTimeString()
      } catch {
        return ''
      }
    }
    function num(value) {
      try {
        return typeof value === 'number' ? value.toLocaleString() : String(value)
      } catch {
        return String(value)
      }
    }

    function Chevron({ open }) {
      return h('svg', {
        className: 'tgt-chevron',
        'aria-expanded': open ? 'true' : 'false',
        width: 12,
        height: 12,
        viewBox: '0 0 12 12',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }, h('path', { d: 'M4.5 2.5 8 6l-3.5 3.5' }))
    }

    function EmptyState({ title, hint, action }) {
      return h('div', { className: 'tgt-emptyState' },
        h('strong', null, title),
        hint ? h('span', null, hint) : null,
        action || null,
      )
    }

    function Stat({ label, value }) {
      return h('div', { className: 'tgt-stat' },
        h('span', { className: 'tgt-statLabel' }, label),
        h('span', { className: 'tgt-statValue' }, value),
      )
    }

    /** Left-sidebar entry icon: the same funnel as the bundle icon, in currentColor. */
    function ToolGateIcon({ size }) {
      const edge = typeof size === 'number' ? size : 18
      return h('svg', {
        width: edge,
        height: edge,
        viewBox: '0 0 36 36',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, h('path', { d: 'M8.5 9.5h19L19.8 19v8.6l-5.2 2.6V19L8.5 9.5Z' }))
    }

    function ToolGatePage(props) {
      const [tools, setTools] = useState([])
      const [rules, setRules] = useState(null)
      const [activity, setActivity] = useState(null)
      // Per-workspace rule editor state, keyed by project path.
      const [drafts, setDrafts] = useState(null)
      const [status, setStatus] = useState({})
      const [saving, setSaving] = useState(false)

      const [coreFilter, setCoreFilter] = useState('')
      const [hiddenFilter, setHiddenFilter] = useState('')
      const [openGroups, setOpenGroups] = useState(() => new Set())
      // Inline keyword rename: { project, keyword, value }.
      const [editing, setEditing] = useState(null)
      // Active tab: one of the four management surfaces.
      const [view, setView] = useState('core')

      const [dialog, setDialog] = useState(null)
      const [usageConfirm, setUsageConfirm] = useState(null)
      const rowSeq = useRef(0)

      const propsRef = useRef(props)
      propsRef.current = props

      useEffect(() => {
        const p = typeof props.listTools === 'function' ? props.listTools() : Promise.resolve([])
        p.then(result => setTools(Array.isArray(result) ? result : [])).catch(err => {
          console.log('[tool-gate] listTools failed', err)
          setTools([])
        })
      }, [])

      useEffect(() => {
        const p = typeof props.getRuleState === 'function' ? props.getRuleState() : Promise.resolve(null)
        p.then(result => setRules(result && typeof result === 'object' ? result : null)).catch(err => {
          console.log('[tool-gate] getRuleState failed', err)
          setRules(null)
        })
      }, [])

      const refreshActivity = useCallback(async () => {
        const fn = propsRef.current.getActivity
        if (typeof fn !== 'function') return
        try {
          const result = await fn()
          if (result && typeof result === 'object') setActivity(result)
        } catch (err) {
          console.log('[tool-gate] getActivity failed', err)
        }
      }, [])

      useEffect(() => { void refreshActivity() }, [refreshActivity])

      // Escape closes whichever dialog is open.
      useEffect(() => {
        if (dialog === null && usageConfirm === null) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          if (usageConfirm !== null) setUsageConfirm(null)
          else setDialog(null)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [dialog, usageConfirm])

      // Optimistic always-on set: a chip disappears at once and the Host write
      // reconciles afterwards, so a slow settings round-trip never looks dead.
      const [corePending, setCorePending] = useState(null)
      const coreNames = corePending ?? (rules && Array.isArray(rules.coreTools) ? rules.coreTools : [])

      const packs = useMemo(() => {
        const source = rules && rules.packs && typeof rules.packs === 'object' ? rules.packs : {}
        return Object.entries(source)
          .map(([id, pack]) => ({
            id,
            name: pack.name,
            description: typeof pack.description === 'string' ? pack.description : '',
            tools: Array.isArray(pack.tools) ? pack.tools : [],
          }))
          .sort((a, b) => a.name.localeCompare(b.name))
      }, [rules])
      const defaultCoreSet = useMemo(
        () => new Set(rules && Array.isArray(rules.defaultCore) ? rules.defaultCore : []),
        [rules],
      )
      const packNameOf = (id) => {
        const found = packs.find(pack => pack.id === id)
        return found ? found.name : id
      }

      // Workspaces in registry order, then rule-only projects.
      const projects = useMemo(() => {
        const seen = new Set()
        const list = []
        for (const workspace of (rules && Array.isArray(rules.workspaces) ? rules.workspaces : [])) {
          if (!workspace || typeof workspace.path !== 'string' || seen.has(workspace.path)) continue
          seen.add(workspace.path)
          list.push({ path: workspace.path, title: workspace.title || workspace.path })
        }
        for (const projectPath of Object.keys((rules && rules.projects) || {})) {
          if (seen.has(projectPath)) continue
          seen.add(projectPath)
          list.push({ path: projectPath, title: projectPath })
        }
        return list
      }, [rules])

      // Drafts are seeded once; saves refresh only the saved project.
      useEffect(() => {
        if (drafts !== null || rules === null) return
        const next = {}
        for (const [path, entry] of Object.entries(rules.projects || {})) {
          next[path] = rowsFromDict(entry.keywords)
        }
        setDrafts(next)
      }, [rules, drafts])

      const storedKeywords = (path) => {
        const entry = rules && rules.projects ? rules.projects[path] : undefined
        return entry && entry.keywords ? entry.keywords : {}
      }
      const draftOf = (path) => (drafts && drafts[path]) || []
      const totalRules = useMemo(
        () => Object.values((rules && rules.projects) || {})
          .reduce((sum, entry) => sum + Object.keys(entry.keywords || {}).length, 0),
        [rules],
      )

      const coreTools = useMemo(() => tools.filter(t => coreNames.includes(t.name)), [tools, coreNames])
      const hiddenTools = useMemo(() => tools.filter(t => !coreNames.includes(t.name)), [tools, coreNames])

      const filterOf = (list, needle) => {
        const term = needle.trim().toLowerCase()
        if (!term) return list
        return list.filter(tool => tool.name.toLowerCase().includes(term)
          || String(tool.description || '').toLowerCase().includes(term))
      }
      const coreVisible = useMemo(() => filterOf(coreTools, coreFilter), [coreTools, coreFilter])
      const hiddenVisible = useMemo(() => filterOf(hiddenTools, hiddenFilter), [hiddenTools, hiddenFilter])

      const pickerTools = useMemo(() => {
        if (dialog === null) return []
        const pool = dialog.kind === 'core' ? hiddenTools : tools
        return filterOf(pool, dialog.filter)
      }, [dialog, hiddenTools, tools])

      const reload = useCallback(async () => {
        const fn = propsRef.current.getRuleState
        if (typeof fn !== 'function') return undefined
        try {
          const refreshed = await fn()
          if (refreshed && typeof refreshed === 'object') {
            setRules(refreshed)
            return refreshed
          }
        } catch { /* keep current contents */ }
        return undefined
      }, [])

      /** Re-seed every draft from a freshly read rule state (bulk server changes). */
      const syncDrafts = (state) => {
        const next = {}
        for (const [path, entry] of Object.entries((state && state.projects) || {})) {
          next[path] = rowsFromDict(entry.keywords)
        }
        setDrafts(next)
      }
      const setStatusOf = (path, text, tone) => {
        setStatus(current => ({ ...current, [path]: { text, tone, at: Date.now() } }))
      }

      /** Every rule edit persists immediately; there is no separate save step. */
      const persistProject = async (path, rows) => {
        const fn = propsRef.current.saveProjectRules
        if (typeof fn !== 'function' || saving) return false
        setSaving(true)
        setStatusOf(path, '', '')
        setDrafts(current => ({ ...(current || {}), [path]: rows }))
        try {
          const result = await fn(path, dictFromRows(rows))
          if (result && result.ok) {
            const refreshed = await reload()
            const keywords = refreshed && refreshed.projects && refreshed.projects[path]
              ? refreshed.projects[path].keywords
              : undefined
            setDrafts(current => ({ ...(current || {}), [path]: rowsFromDict(keywords || {}) }))
            setStatusOf(path, '已保存 · ' + timeOf(Date.now()), 'ok')
            void refreshActivity()
            return true
          }
          setStatusOf(path, '保存失败：' + ((result && result.message) || '未知错误'), 'error')
          await reload()
          return false
        } catch (err) {
          setStatusOf(path, '保存失败：' + (err && err.message ? err.message : String(err)), 'error')
          await reload()
          return false
        } finally {
          setSaving(false)
        }
      }

      const openRuleDialog = (projectPath, seed) => {
        const entries = seed ? seed.tools : []
        setDialog({
          kind: 'rule',
          project: projectPath,
          keyword: seed ? seed.keyword : '',
          editing: seed ? seed.keyword : undefined,
          filter: '',
          selected: new Set(entries.filter(entry => !entry.startsWith('@'))),
          packs: new Set(entries.filter(entry => entry.startsWith('@')).map(entry => entry.slice(1))),
          packId: '',
          packName: '',
          packDescription: '',
        })
      }

      const openPackDialog = (seed) => setDialog({
        kind: 'pack',
        packId: seed ? seed.id : '',
        packName: seed ? seed.name : '',
        packDescription: seed ? seed.description : '',
        project: '',
        keyword: '',
        editing: undefined,
        filter: '',
        selected: new Set(seed ? seed.tools : []),
        packs: new Set(),
      })

      const openCoreDialog = () => setDialog({
        kind: 'core',
        packId: '',
        packName: '',
        packDescription: '',
        project: '',
        keyword: '',
        editing: undefined,
        filter: '',
        selected: new Set(),
        packs: new Set(),
      })

      const patchDialog = (patch) => setDialog(current => (current === null ? current : { ...current, ...patch }))

      const toggleTool = (name) => {
        setDialog(current => {
          if (current === null) return current
          const selected = new Set(current.selected)
          if (selected.has(name)) selected.delete(name)
          else selected.add(name)
          return { ...current, selected }
        })
      }

      const toggleGroup = (names) => {
        setDialog(current => {
          if (current === null) return current
          const selected = new Set(current.selected)
          const allSelected = names.every(name => selected.has(name))
          for (const name of names) {
            if (allSelected) selected.delete(name)
            else selected.add(name)
          }
          return { ...current, selected }
        })
      }

      const togglePack = (id) => {
        setDialog(current => {
          if (current === null) return current
          const selected = new Set(current.packs)
          if (selected.has(id)) selected.delete(id)
          else selected.add(id)
          return { ...current, packs: selected }
        })
      }

      const commitDialog = async () => {
        if (dialog === null) return
        const picked = [...dialog.selected]

        if (dialog.kind === 'pack') {
          const name = dialog.packName.trim()
          if (!name || picked.length === 0) return
          const fn = propsRef.current.savePack
          if (typeof fn !== 'function') return
          setSaving(true)
          try {
            const result = await fn(dialog.packId || '', name, dialog.packDescription.trim(), picked)
            if (result && result.ok) {
              setDialog(null)
              await reload()
              void refreshActivity()
            } else {
              console.log('[tool-gate] savePack failed', result && result.message)
            }
          } catch (err) {
            console.log('[tool-gate] savePack failed', err)
          } finally {
            setSaving(false)
          }
          return
        }

        if (dialog.kind === 'rule') {
          const keyword = joinKeywords(dialog.keyword)
          const packRefs = [...dialog.packs].map(id => '@' + id)
          if (!keyword || picked.length + packRefs.length === 0) return
          const entries = [...new Set([...packRefs, ...picked])]
          const path = dialog.project
          const rows = draftOf(path)
          const original = dialog.editing
          const rest = rows.filter(row => row.keyword !== original && row.keyword !== keyword)
          const collide = rows.find(row => row.keyword === keyword && row.keyword !== original)
          const nextRows = [
            ...rest,
            { id: ++rowSeq.current, keyword, tools: [...new Set([...(collide ? collide.tools : []), ...entries])] },
          ]
          setDialog(null)
          void persistProject(path, nextRows)
          return
        }

        if (picked.length === 0 || typeof propsRef.current.setCoreTools !== 'function') return
        const next = [...new Set([...coreNames, ...picked])]
        setDialog(null)
        void writeCoreTools(next)
      }

      /** Write the always-on set with an immediate local preview. */
      const writeCoreTools = async (next) => {
        const fn = propsRef.current.setCoreTools
        if (typeof fn !== 'function') return false
        setCorePending(next)
        try {
          const result = await fn(next)
          if (result && result.ok) {
            await reload()
            void refreshActivity()
            return true
          }
          console.log('[tool-gate] setCoreTools failed', result && result.message)
          return false
        } catch (err) {
          console.log('[tool-gate] setCoreTools failed', err)
          return false
        } finally {
          setCorePending(null)
        }
      }

      /** Ask before taking one tool out of the always-on set. */
      const removeCoreTool = (name) => {
        if (saving) return
        setUsageConfirm({ kind: 'core', name })
      }

      const toggleDebug = async () => {
        const fn = propsRef.current.setDebug
        if (typeof fn !== 'function') return
        try {
          const result = await fn(!(activity && activity.debug))
          if (result && !result.ok) console.log('[tool-gate] setDebug failed', result.message)
          await refreshActivity()
        } catch (err) {
          console.log('[tool-gate] setDebug failed', err)
        }
      }

      const removeRule = (path, keyword) => {
        setUsageConfirm({ kind: 'rule', path, keyword })
      }

      const commitKeyword = (path, original, value) => {
        const next = joinKeywords(value)
        setEditing(null)
        if (!next || next === original) return
        const rows = draftOf(path)
        const row = rows.find(item => item.keyword === original)
        if (!row) return
        const rest = rows.filter(item => item.keyword !== original)
        const collide = rest.find(item => item.keyword === next)
        const merged = collide
          ? rest.map(item => (item.keyword === next
            ? { ...item, tools: [...new Set([...item.tools, ...row.tools])] }
            : item))
          : [...rest, { ...row, keyword: next }]
        void persistProject(path, merged)
      }

      /** Ask before deleting a pack, listing the rules that reference it. */
      const removePack = async (pack) => {
        const fn = propsRef.current.deletePack
        if (typeof fn !== 'function' || saving) return
        try {
          const result = await fn(pack.id, false)
          if (result && Array.isArray(result.usage)) {
            setUsageConfirm({ kind: 'pack', pack, usage: result.usage })
            return
          }
          console.log('[tool-gate] deletePack probe failed', result && result.message)
        } catch (err) {
          console.log('[tool-gate] deletePack probe failed', err)
        }
      }

      const confirmRemove = async () => {
        if (usageConfirm === null) return
        const pending = usageConfirm
        setUsageConfirm(null)
        if (pending.kind === 'rule') {
          const rows = draftOf(pending.path).filter(row => row.keyword !== pending.keyword)
          await persistProject(pending.path, rows)
          return
        }
        if (pending.kind === 'core') {
          await writeCoreTools(coreNames.filter(item => item !== pending.name))
          return
        }
        const fn = propsRef.current.deletePack
        if (typeof fn !== 'function') return
        try {
          const result = await fn(pending.pack.id, true)
          if (result && result.ok) {
            const refreshed = await reload()
            syncDrafts(refreshed)
            void refreshActivity()
          } else {
            console.log('[tool-gate] deletePack failed', result && result.message)
          }
        } catch (err) {
          console.log('[tool-gate] deletePack failed', err)
        }
      }

      const toggleGroupOpen = (key) => {
        setOpenGroups(current => {
          const next = new Set(current)
          if (next.has(key)) next.delete(key)
          else next.add(key)
          return next
        })
      }

      const renderGroups = (list, kind, filterText) => {
        const map = groupByPrefix(list)
        const prefixes = Object.keys(map).sort()
        const filtering = filterText.trim() !== ''
        return h('div', { className: 'tgt-groups' },
          ...prefixes.map(prefix => {
            const items = map[prefix]
            const key = kind + ':' + prefix
            const open = filtering || openGroups.has(key)
            return h('div', { key: prefix, className: 'tgt-group' },
              h('button', {
                className: 'tgt-groupHead',
                'aria-expanded': open ? 'true' : 'false',
                onClick: () => toggleGroupOpen(key),
              },
              h(Chevron, { open }),
              h('span', { className: 'tgt-groupName' }, prefix),
              h('span', { className: 'tgt-count' }, `${items.length} 个`),
              ),
              open
                ? h('div', { className: 'tgt-groupBody' },
                  ...items.slice(0, GROUP_CHIP_LIMIT).map(tool => h('span', {
                    key: tool.name,
                    className: 'tgt-chip',
                    'data-kind': kind,
                    title: tool.description || tool.name,
                  },
                  h('span', { className: 'tgt-chipName' }, tool.name),
                  kind === 'core' && !defaultCoreSet.has(tool.name)
                    ? h('button', {
                      className: 'tgt-chipRemove',
                      disabled: saving,
                      title: '从常驻集移除（之后按需加载）',
                      'aria-label': `从常驻集移除 ${tool.name}`,
                      onClick: (event) => {
                        event.stopPropagation()
                        void removeCoreTool(tool.name)
                      },
                    }, '×')
                    : null)),
                  items.length > GROUP_CHIP_LIMIT
                    ? h('span', { className: 'tgt-more' }, `还有 ${items.length - GROUP_CHIP_LIMIT} 个`)
                    : null,
                )
                : null,
            )
          }),
        )
      }

      const renderPicker = () => {
        if (tools.length === 0) return h('div', { className: 'tgt-empty' }, '工具列表加载中…')
        const showPacks = dialog !== null && dialog.kind === 'rule' && packs.length > 0
        if (pickerTools.length === 0 && !showPacks) {
          return h('div', { className: 'tgt-empty' }, dialog && dialog.kind === 'core'
            ? '没有可添加的工具（全部已在常驻集里，或没有匹配项）'
            : '没有匹配的工具')
        }
        const map = groupByPrefix(pickerTools)
        return h('div', { className: 'tgt-picker' },
          showPacks
            ? h('div', { className: 'tgt-pickerSection' },
              h('div', { className: 'tgt-pickerSectionTitle' }, '工具包'),
              ...packs.map(pack => h('label', { key: pack.id, className: 'tgt-option' },
                h('input', {
                  type: 'checkbox',
                  checked: dialog.packs.has(pack.id),
                  onChange: () => togglePack(pack.id),
                }),
                h('span', { className: 'tgt-optionMain' },
                  h('span', { className: 'tgt-optionName' }, pack.name),
                  h('span', { className: 'tgt-optionDesc' },
                    `${pack.tools.length} 个条目${pack.description ? ' · ' + pack.description : ''}`),
                ),
              )),
            )
            : null,
          ...Object.keys(map).sort().map(prefix => {
            const group = map[prefix]
            const names = group.map(item => item.name)
            const allSelected = names.every(name => dialog.selected.has(name))
            return h('div', { key: prefix, className: 'tgt-pickerGroup' },
              h('label', { className: 'tgt-pickerHead' },
                h('input', { type: 'checkbox', checked: allSelected, onChange: () => toggleGroup(names) }),
                h('span', null, `${prefix} · ${names.length}`),
              ),
              ...group.map(item => h('label', { key: item.name, className: 'tgt-option' },
                h('input', {
                  type: 'checkbox',
                  checked: dialog.selected.has(item.name),
                  onChange: () => toggleTool(item.name),
                }),
                h('span', { className: 'tgt-optionMain' },
                  h('span', { className: 'tgt-optionName' }, item.name),
                  item.description ? h('span', { className: 'tgt-optionDesc', title: item.description }, item.description) : null,
                ),
              )),
            )
          }),
        )
      }

      const renderCore = () => h('div', { className: 'tgt-section' },
        h('div', { className: 'tgt-toolbar' },
          h('p', { className: 'tgt-note' }, '标准模式工具集恒定可见且不可移除；插件与 MCP 工具加到常驻集后，可用标签上的 × 移回按需。点分组展开，悬浮可看说明。'),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flex: 'none' } },
            corePending !== null ? h('span', { className: 'tgt-status' }, '保存中…') : null,
            h('button', {
              className: 'tgt-btn',
              disabled: saving,
              onClick: openCoreDialog,
              title: '从按需工具里挑选，加入常驻集',
            }, '+ 添加'),
          ),
        ),
        coreTools.length === 0
          ? h(EmptyState, {
            title: '还没有常驻工具',
            hint: '常驻工具是所有项目都可见的底子，建议保留标准工具集。',
          })
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
            h('input', {
              className: 'tgt-input tgt-search',
              placeholder: '按名称或说明过滤…',
              value: coreFilter,
              onChange: e => setCoreFilter(e.target.value),
            }),
            coreVisible.length === 0
              ? h(EmptyState, {
                title: '没有匹配的工具',
                hint: `「${coreFilter.trim()}」没有命中任何常驻工具。`,
                action: h('button', { className: 'tgt-btnLink', onClick: () => setCoreFilter('') }, '清除过滤'),
              })
              : renderGroups(coreVisible, 'core', coreFilter),
          ),
      )

      const renderPacks = () => h('div', { className: 'tgt-section' },
        h('div', { className: 'tgt-toolbar' },
          h('p', { className: 'tgt-note' }, '把常用工具组合收成一个包，规则里引用包即可；改包会同步影响所有引用它的规则。'),
          h('button', {
            className: 'tgt-btn',
            disabled: saving,
            onClick: () => openPackDialog(),
          }, '+ 新建工具包'),
        ),
        packs.length === 0
          ? h(EmptyState, {
            title: '还没有工具包',
            hint: '例如把 web_search、web_fetch、context7 收成一个「网页工具」包。',
            action: h('button', { className: 'tgt-btn', onClick: () => openPackDialog() }, '+ 新建第一个工具包'),
          })
          : h('div', { className: 'tgt-cards' },
            ...packs.map(pack => h('div', { key: pack.id, className: 'tgt-card' },
              h('div', { className: 'tgt-cardHead' },
                h('div', { className: 'tgt-cardTitle' },
                  h('div', { className: 'tgt-cardName' },
                    h('span', { className: 'tgt-cardNameText', title: pack.name }, pack.name),
                    h('span', { className: 'tgt-count' }, `${pack.tools.length} 个条目`),
                  ),
                  pack.description
                    ? h('div', { className: 'tgt-cardDesc' }, pack.description)
                    : h('div', { className: 'tgt-cardDesc tgt-note' }, '（没有备注）'),
                ),
                h('div', { className: 'tgt-cardActions' },
                  h('button', {
                    className: 'tgt-iconBtn',
                    disabled: saving,
                    title: '编辑这个工具包',
                    'aria-label': '编辑这个工具包',
                    onClick: () => openPackDialog(pack),
                  }, '✎'),
                  h('button', {
                    className: 'tgt-iconBtn',
                    'data-danger': '',
                    disabled: saving,
                    title: '删除这个工具包',
                    'aria-label': '删除这个工具包',
                    onClick: () => { void removePack(pack) },
                  }, '×'),
                ),
              ),
              h('div', { className: 'tgt-cardBody' },
                h('div', { className: 'tgt-chips' },
                  ...pack.tools.map(entry => h('span', { key: entry, className: 'tgt-chip', title: entry },
                    h('span', { className: 'tgt-chipName' }, entry))),
                ),
              ),
            )),
          ),
      )

      const renderRules = () => h('div', { className: 'tgt-section' },
        h('div', { className: 'tgt-toolbar' },
          h('p', { className: 'tgt-note' }, '每个工作区一张卡片：用户消息命中关键词时，自动放行该卡片里配置的工具或工具包。改动自动保存；关键词可用逗号分隔多个，点关键词可直接编辑。'),
          h('span', { className: 'tgt-count' }, `${projects.length} 个工作区`),
        ),
        projects.length === 0
          ? h(EmptyState, {
            title: '还没有可用工作区',
            hint: '先在侧边栏创建或打开一个工作区，这里就会出现对应卡片。',
          })
          : h('div', { className: 'tgt-cards' },
            ...projects.map(project => {
              const rows = draftOf(project.path)
              return h('div', { key: project.path, className: 'tgt-card' },
                h('div', { className: 'tgt-cardHead' },
                  h('div', { className: 'tgt-cardTitle' },
                    h('div', { className: 'tgt-cardName' },
                      h('span', { className: 'tgt-cardNameText', title: project.title }, project.title),
                    ),
                    h('div', { className: 'tgt-cardMeta' },
                      h('span', { className: 'tgt-count' }, `${rows.length} 条规则`),
                      h('span', { className: 'tgt-cardPath', title: project.path }, project.path),
                    ),
                  ),
                ),
                h('div', { className: 'tgt-cardBody' },
                  rows.length === 0
                    ? h('div', { className: 'tgt-empty' }, '这个工作区还没有规则。')
                    : rows.map(row => h('div', { key: row.keyword, className: 'tgt-rule' },
                      h('div', { className: 'tgt-ruleMain' },
                        h('div', { className: 'tgt-ruleKeyword' },
                          editing !== null && editing.project === project.path && editing.keyword === row.keyword
                            ? h('input', {
                              className: 'tgt-keywordInput',
                              value: editing.value,
                              autoFocus: true,
                              onChange: e => setEditing({ project: project.path, keyword: row.keyword, value: e.target.value }),
                              onBlur: () => { if (editing !== null) commitKeyword(project.path, row.keyword, editing.value) },
                              onKeyDown: (e) => {
                                if (e.key === 'Enter') commitKeyword(project.path, row.keyword, editing.value)
                                else if (e.key === 'Escape') setEditing(null)
                              },
                            })
                            : h('button', {
                              className: 'tgt-keywordButton',
                              title: '点击编辑关键词',
                              onClick: () => setEditing({ project: project.path, keyword: row.keyword, value: row.keyword }),
                            }, ...splitKeywords(row.keyword).map((part, index) => h('span', { key: part, className: 'tgt-keywordPart' },
                              index > 0 ? h('span', { className: 'tgt-keywordSep' }, ' · ') : null,
                              part))),
                          h('span', { className: 'tgt-count' }, `${row.tools.length} 个条目`),
                        ),
                        h('div', { className: 'tgt-chips' },
                          ...row.tools.map(entry => (entry.startsWith('@')
                            ? (() => {
                              const found = packs.find(pack => pack.id === entry.slice(1))
                              return h('span', {
                                key: entry,
                                className: 'tgt-chip',
                                'data-pack': '',
                                title: found
                                  ? `工具包：${found.name}（${found.tools.length} 个条目）`
                                  : '已删除的工具包',
                              }, h('span', { className: 'tgt-chipName' }, found ? found.name : '已删除的工具包'))
                            })()
                            : h('span', { key: entry, className: 'tgt-chip', title: entry },
                              h('span', { className: 'tgt-chipName' }, entry)))),
                        ),
                      ),
                      h('div', { className: 'tgt-ruleActions' },
                        h('button', {
                          className: 'tgt-iconBtn',
                          disabled: saving,
                          title: '编辑这条规则',
                          'aria-label': '编辑这条规则',
                          onClick: () => openRuleDialog(project.path, row),
                        }, '✎'),
                        h('button', {
                          className: 'tgt-iconBtn',
                          'data-danger': '',
                          disabled: saving,
                          title: '删除这条规则',
                          'aria-label': '删除这条规则',
                          onClick: () => removeRule(project.path, row.keyword),
                        }, '×'),
                      ),
                    )),
                ),
                h('div', { className: 'tgt-cardFoot' },
                  h('button', {
                    className: 'tgt-btn',
                    disabled: saving,
                    onClick: () => openRuleDialog(project.path),
                  }, '+ 添加规则'),
                ),
              )
            }),
          ),
      )

      const renderHidden = () => h('div', { className: 'tgt-section' },
        h('p', { className: 'tgt-note' }, '这些工具默认不进 prompt，只在 enable_tools 或项目关键词规则放行后出现。'),
        h('input', {
          className: 'tgt-input tgt-search',
          placeholder: '按名称或说明过滤…',
          value: hiddenFilter,
          onChange: e => setHiddenFilter(e.target.value),
        }),
        hiddenVisible.length === 0
          ? h(EmptyState, {
            title: hiddenTools.length === 0 ? '没有按需工具' : '没有匹配的工具',
            hint: hiddenTools.length === 0
              ? '所有工具都在常驻集里。'
              : `「${hiddenFilter.trim()}」没有命中。`,
            action: hiddenFilter.trim()
              ? h('button', { className: 'tgt-btnLink', onClick: () => setHiddenFilter('') }, '清除过滤')
              : null,
          })
          : renderGroups(hiddenVisible, 'hidden', hiddenFilter),
      )

      const renderLog = () => h('div', { className: 'tgt-section' },
        h('div', { className: 'tgt-toolbar' },
          h('label', { className: 'tgt-check', title: '打开后把每次决策写进 debug.log' },
            h('input', {
              type: 'checkbox',
              checked: Boolean(activity && activity.debug),
              onChange: toggleDebug,
            }),
            '写调试日志',
          ),
          h('button', { className: 'tgt-btn', onClick: () => { void refreshActivity() } }, '刷新'),
        ),
        activity === null || !activity.stats
          ? h('div', { className: 'tgt-empty' }, '加载中…')
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
            h('div', { className: 'tgt-statGrid' },
              h(Stat, { label: '统计会话', value: `${num(activity.stats.sessions)} 场` }),
              h(Stat, { label: '平均隐藏', value: `${num(activity.stats.hiddenAvg)} 个` }),
              h(Stat, { label: '每轮节省', value: `${num(activity.stats.savedCharsAvg)} 字符` }),
              h(Stat, { label: '触发放行', value: Math.round(activity.stats.revealRate * 100) + '%' }),
              h(Stat, {
                label: '首次放行',
                value: !activity.stats.firstRevealAvg ? '—' : `第 ${activity.stats.firstRevealAvg} 轮`,
              }),
            ),
            activity.activity.length === 0
              ? h(EmptyState, {
                title: '还没有活动记录',
                hint: '打开一个会话、命中一次规则，或调用 enable_tools 就会留下记录。',
              })
              : h('div', { className: 'tgt-log' },
                ...activity.activity.slice(0, 80).map(entry => h('div', {
                  key: String(entry.at) + entry.kind + entry.detail,
                  className: 'tgt-logRow',
                },
                h('span', { className: 'tgt-logTime' }, timeOf(entry.at)),
                h('span', { className: 'tgt-logKind' }, entry.kind),
                h('span', { className: 'tgt-logDetail' }, entry.detail),
                )),
              ),
            h('p', { className: 'tgt-note' }, '规则：' + activity.rulesFile
              + '　统计：' + activity.statsFile
              + (activity.debugFile ? '　调试：' + activity.debugFile : '')),
          ),
      )

      const tabs = [
        { key: 'core', label: '全局常驻工具', count: `${coreNames.length} 个`, render: renderCore },
        { key: 'packs', label: '工具包', count: `${packs.length} 个`, render: renderPacks },
        { key: 'rules', label: '项目加载规则', count: `${totalRules} 条`, render: renderRules },
        { key: 'hidden', label: '按需工具', count: `${hiddenTools.length} 个`, render: renderHidden },
        { key: 'log', label: '运行日志与统计', count: `${activity && activity.activity ? activity.activity.length : 0} 条`, render: renderLog },
      ]
      const current = tabs.find(tab => tab.key === view) ?? tabs[0]

      const goBack = () => {
        const fn = propsRef.current.onBack
        if (typeof fn === 'function') fn()
      }

      const dialogTitle = dialog === null
        ? ''
        : (dialog.kind === 'core'
          ? '添加常驻工具'
          : (dialog.kind === 'pack'
            ? (dialog.packId ? '编辑工具包' : '新建工具包')
            : (dialog.editing ? '编辑规则' : '添加关键字规则')))

      return h('div', { className: 'tgt-page' },
        h('style', null, CSS),

        h('header', { className: 'tgt-head' },
          h('div', { className: 'tgt-headTop' },
            h('button', { className: 'tgt-back', onClick: goBack },
              h('svg', {
                width: 12,
                height: 12,
                viewBox: '0 0 12 12',
                fill: 'none',
                stroke: 'currentColor',
                strokeWidth: 1.6,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                'aria-hidden': 'true',
              }, h('path', { d: 'M7.5 2.5 4 6l3.5 3.5' })),
              '返回会话',
            ),
            h('h1', { className: 'tgt-title' }, PANEL_LABEL),
            h('span', { className: 'tgt-tag' }, '存储范围 全局'),
          ),
          rules === null
            ? null
            : h('p', { className: 'tgt-banner' },
              '规则、工具包与统计存于 ' + (rules.rulesFile || '') + '；常驻集存于 profile 配置，修改即时生效。'),
        ),

        h('div', { className: 'tgt-tabs', role: 'tablist' },
          ...tabs.map(tab => h('button', {
            key: tab.key,
            className: 'tgt-tab',
            role: 'tab',
            'aria-selected': tab.key === current.key ? 'true' : 'false',
            onClick: () => setView(tab.key),
          },
          tab.label,
          h('span', { className: 'tgt-tabCount' }, tab.count),
          )),
        ),

        h('div', { className: 'tgt-body' }, current.render()),

        usageConfirm === null ? null : h('div', {
          className: 'tgt-backdrop',
          role: 'presentation',
          onClick: () => setUsageConfirm(null),
        }, h('div', {
          className: 'tgt-dialog',
          style: { width: 'min(560px, 100%)' },
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': usageConfirm.kind === 'rule'
            ? '删除规则'
            : (usageConfirm.kind === 'core' ? '移出常驻集' : '删除工具包'),
          onClick: e => e.stopPropagation(),
        },
        usageConfirm.kind === 'core'
          ? h('div', { className: 'tgt-dialogBody' },
            h('h3', { className: 'tgt-dialogTitle' }, `从常驻集移除「${usageConfirm.name}」？`),
            h('p', { className: 'tgt-dialogSub' }, '移除后它回到按需工具，需要时可由 enable_tools 或项目关键词规则放行。'),
          )
          : null,
        usageConfirm.kind === 'core'
          ? null
          : usageConfirm.kind === 'rule'
          ? h('div', { className: 'tgt-dialogBody' },
            h('h3', { className: 'tgt-dialogTitle' }, `删除规则「${usageConfirm.keyword}」？`),
            h('p', { className: 'tgt-dialogSub' }, '这条规则删除后立即生效，无法撤销。'),
          )
          : h('div', { className: 'tgt-dialogBody' },
            h('h3', { className: 'tgt-dialogTitle' }, `删除工具包「${usageConfirm.pack.name}」？`),
            h('p', { className: 'tgt-dialogSub' },
              usageConfirm.usage.length === 0
                ? '删除后立即生效，无法撤销。'
                : `以下 ${usageConfirm.usage.length} 条规则正在引用它，删除工具包会同时移除这些规则里的引用；只剩引用的规则会一并消失。`),
            usageConfirm.usage.length === 0
              ? null
              : h('div', { className: 'tgt-cardBody' },
                ...usageConfirm.usage.map(item => h('div', {
                  key: item.project + '#' + item.keyword,
                  className: 'tgt-rule',
                },
                h('div', { className: 'tgt-ruleMain' },
                  h('div', { className: 'tgt-ruleKeyword' }, item.keyword),
                  h('div', { className: 'tgt-cardPath', title: item.project }, item.project),
                ),
                )),
              ),
          ),
        h('div', { className: 'tgt-dialogFoot' },
          h('button', { className: 'tgt-btn', onClick: () => setUsageConfirm(null) }, '取消'),
          h('button', { className: 'tgt-btn tgt-btnPrimary', onClick: confirmRemove },
            usageConfirm.kind === 'core' ? '移除' : '删除'),
        ),
        )),

        dialog === null ? null : h('div', {
          className: 'tgt-backdrop',
          role: 'presentation',
          onClick: () => setDialog(null),
        }, h('div', {
          className: 'tgt-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': dialogTitle,
          onClick: e => e.stopPropagation(),
        },
        h('div', { className: 'tgt-dialogHead' },
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } },
            h('h3', { className: 'tgt-dialogTitle' }, dialogTitle),
            h('p', { className: 'tgt-dialogSub' },
              dialog.kind === 'core'
                ? '勾选的工具会加入所有项目都可见的常驻集。'
                : (dialog.kind === 'pack'
                  ? '包名用于展示与 enable_tools 引用；备注只给用户看。'
                  : (dialog.editing ? '修改关键词或增减工具，确定后写回编辑器。' : '关键词触发时，勾选的工具或工具包会出现在下一次请求里。'))),
          ),
          h('button', {
            className: 'tgt-iconBtn',
            'aria-label': '关闭',
            title: '关闭',
            onClick: () => setDialog(null),
          }, '×'),
        ),
        h('div', { className: 'tgt-dialogBody' },
          dialog.kind === 'pack'
            ? h('div', { className: 'tgt-field' },
              h('span', { className: 'tgt-fieldLabel' }, '包名'),
              h('input', {
                className: 'tgt-input',
                value: dialog.packName,
                placeholder: '给用户看的名字，例如：网页工具',
                autoFocus: true,
                onChange: e => patchDialog({ packName: e.target.value }),
              }),
            )
            : null,
          dialog.kind === 'pack'
            ? h('div', { className: 'tgt-field' },
              h('span', { className: 'tgt-fieldLabel' }, '备注'),
              h('input', {
                className: 'tgt-input',
                value: dialog.packDescription,
                placeholder: '这个包是干什么用的，例如：搜索网页、抓取正文',
                onChange: e => patchDialog({ packDescription: e.target.value }),
              }),
            )
            : null,
          dialog.kind === 'rule'
            ? h('div', { className: 'tgt-field' },
              h('span', { className: 'tgt-fieldLabel' }, '关键词'),
              h('input', {
                className: 'tgt-input',
                value: dialog.keyword,
                placeholder: '多个关键词用逗号分隔，命中任意一个即触发，例如：邮件, email, gmail',
                autoFocus: true,
                onChange: e => patchDialog({ keyword: e.target.value }),
              }),
            )
            : null,
          h('div', { className: 'tgt-field' },
            h('span', { className: 'tgt-fieldLabel' }, '工具'),
            h('input', {
              className: 'tgt-input',
              value: dialog.filter,
              placeholder: '按名称或说明过滤，例如 canvas',
              autoFocus: dialog.kind === 'core',
              onChange: e => patchDialog({ filter: e.target.value }),
            }),
          ),
          renderPicker(),
        ),
        h('div', { className: 'tgt-dialogFoot' },
          h('span', { className: 'tgt-dialogHint' },
            '已选 ' + dialog.selected.size + ' 个工具'
            + (dialog.kind === 'rule' && dialog.packs.size > 0 ? ` · ${dialog.packs.size} 个工具包` : '')),
          h('button', { className: 'tgt-btn', onClick: () => setDialog(null) }, '取消'),
          h('button', {
            className: 'tgt-btn tgt-btnPrimary',
            disabled: saving
              || ((dialog.kind === 'rule'
                ? dialog.selected.size + dialog.packs.size
                : dialog.selected.size) === 0)
              || (dialog.kind === 'rule' && dialog.keyword.trim().length === 0)
              || (dialog.kind === 'pack' && dialog.packName.trim().length === 0),
            onClick: commitDialog,
          }, dialog.kind === 'core'
            ? '添加'
            : (dialog.kind === 'pack'
              ? (dialog.packId ? '保存修改' : '创建')
              : (dialog.editing ? '保存修改' : '确定'))),
        ),
        )),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        // Data reaches the Host over the shared `/api` RPC channel. A Client
        // `remote.<namespace>` only exists after this bundle calls
        // `remote.$mount(contribution)` with strict codecs, which a hand-written
        // bundle does not have; the gateway's source-mode fallback resolves
        // `toolGate/<method>` from the Host Service prototype instead.
        let connection
        let layout
        if (typeof ctx.inject === 'function') {
          ctx.inject(['connection'], (cc) => { connection = cc.connection })
          // `ctx.layout` is only readable once injected on the Client.
          ctx.inject(['layout'], (lc) => { layout = lc.layout })
        }
        const rpc = async (method, args) => {
          const conn = connection || (typeof ctx.get === 'function' ? ctx.get('connection') : undefined)
          if (!conn || !conn.rpc) return undefined
          try {
            const result = await conn.rpc.call('/api', 'toolGate/' + method, { args })
            if (!result || !result.ok) {
              console.log('[tool-gate] ' + method + ' failed', result && result.error)
              return undefined
            }
            return result.value
          } catch (err) {
            console.log('[tool-gate] ' + method + ' failed', err)
            return undefined
          }
        }

        const bindings = () => ({
          listTools: () => rpc('listTools', {}),
          getRuleState: () => rpc('getRuleState', {}),
          getActivity: () => rpc('getActivity', {}),
          saveProjectRules: (projectPath, keywords) => rpc('saveProjectRules', { projectPath, keywords }),
          savePack: (packId, name, description, tools) => rpc('savePack', { packId, name, description, tools }),
          deletePack: (packId, force) => rpc('deletePack', { packId, force }),
          setCoreTools: (coreTools) => rpc('setCoreTools', { coreTools }),
          setDebug: (enabled) => rpc('setDebug', { enabled }),
          // `null` returns the centre panel to the Conversation.
          onBack: () => {
            try {
              const service = layout || (typeof ctx.get === 'function' ? ctx.get('layout') : undefined)
              if (service && typeof service.selectPanel === 'function') service.selectPanel(null)
              else console.log('[tool-gate] layout service unavailable')
            } catch (err) {
              console.log('[tool-gate] back navigation failed', err)
            }
          },
        })

        ctx.slots.inject('main', () => ctx.slots.inject('sidebar.panellist', () => {
          const page = ctx.slots.register({
            name: 'main',
            key: PANEL_ID,
            inject: bindings,
          }, ToolGatePage)
          let entry
          try {
            entry = ctx.slots.register({
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 20,
              label: () => PANEL_LABEL,
            }, ToolGateIcon)
          } catch (err) {
            page()
            throw err
          }
          return () => {
            try { entry() } catch { /* already disposed */ }
            try { page() } catch { /* already disposed */ }
          }
        }))
      },
    }
  },
})
