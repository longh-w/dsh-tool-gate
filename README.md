# dsh-tool-gate

DeepSeek Harness（DSH）插件：把「标准模式」工具集设为常驻可见，其余工具（MCP、额外插件工具）默认隐藏，
由模型按需通过 `enable_tools` 拉起，从而压缩每轮会话的工具 schema 上下文。

## 结构

| 文件 | 作用 |
| --- | --- |
| `index.js` | 入口：只做转发，导出 `apply` / `inject` / `Config` / `ToolGateService` |
| `lib/constants.js` | 数据目录与文件路径、默认常驻集 `DEFAULT_CORE`、各项上限 |
| `lib/text.js` | 关键词拆分、消息正文提取、去代码/链接（纯函数） |
| `lib/rules.js` | `rules.json` 的原子读写、项目路径匹配、工具包增删改查 |
| `lib/telemetry.js` | 活动环形缓冲、`debug.log`、`stats.jsonl` |
| `lib/gate.js` | 隐藏集状态机：`restrict`、按需放行、关键词扫描 |
| `lib/loader-tools.js` | 注册 `enable_tools` 与 `list_tool_groups` |
| `lib/service.js` | `ToolGateService`：Config、Remote API、把以上模块组装起来 |
| `client.js` | Web 端 UI（左侧栏「工具门控」面板），DSH 按包加载的单文件 bundle |
| `cordis.patch.yml` | 以 bundle 形式注入插件 |
| `locale/*.json` | 中英文文案 |
| `icon.svg` | 插件图标 |

## 配置

`cordis.patch.yml` 里 `config` 支持：

- `coreTools`：常驻可见的工具名列表（默认即标准工具集）
- `debug`：输出调试日志

pack 与关键词规则由 UI 维护，持久化在 `~/.dsh/dsh-tool-gate/rules.json`；
会话裁剪统计写入 `~/.dsh/dsh-tool-gate/stats.jsonl`。

## 安装

### 从 GitHub 安装（推荐）

在 Plugins 页面选择从 git 地址安装，或让 agent 执行 `plugin_manager` 的
`install_bundle`，target 传：

```text
github:longh-w/dsh-tool-gate
```

### 从本地目录安装（开发）

以 link 方式挂进 DSH profile（`~/.dsh/profiles/web/package.json`）：

```json
"dependencies": {
  "@longh-w/dsh-tool-gate": "link:/path/to/dsh-tool-gate"
}
```

并在 `dsh.profile.bundles` 中列出 `@longh-w/dsh-tool-gate`。

### 依赖解析

运行时依赖 `@deepseek-ai/schemastery` 与 `@deepseek-ai/dsh-typert-protocol`，
由 DSH 从自身安装目录解析，不需要单独安装。仅在本机以 link 方式开发且解析失败时，
才需要在本目录 `node_modules/@deepseek-ai/` 下建同名软链（`node_modules/` 不入库）。

## 许可

MIT，见 [LICENSE](LICENSE)。
