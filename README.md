# dsh-tool-gate

DeepSeek Harness（DSH）插件：把「标准模式」工具集设为常驻可见，其余工具（MCP、额外插件工具）默认隐藏，
由模型按需通过 `enable_tools` 拉起，从而压缩每轮会话的工具 schema 上下文。

## 结构

| 文件 | 作用 |
| --- | --- |
| `index.js` | 宿主侧插件：门控 `coreTools`、维护 pack / 关键词规则、暴露 `list_tool_groups` 与 `enable_tools` |
| `client.js` | Web 端 UI（设置页里的工具门控面板） |
| `cordis.patch.yml` | 以 bundle 形式注入插件 |
| `locale/*.json` | 中英文文案 |
| `icon.svg` | 插件图标 |

## 配置

`cordis.patch.yml` 里 `config` 支持：

- `coreTools`：常驻可见的工具名列表（默认即标准工具集）
- `debug`：输出调试日志

pack 与关键词规则由 UI 维护，持久化在 `~/.dsh/dsh-tool-gate/rules.json`；
会话裁剪统计写入 `~/.dsh/dsh-tool-gate/stats.jsonl`。

## 本地加载

以 link 方式挂进 DSH profile（`~/.dsh/profiles/web/package.json`）：

```json
"dependencies": {
  "@local/dsh-tool-gate": "link:/home/longhang/my-pro/dsh-tool-gate"
}
```

并在 `dsh.profile.bundles` 中列出 `@local/dsh-tool-gate`。

依赖 `@deepseek-ai/schemastery` 与 `@deepseek-ai/dsh-typert-protocol`，二者由本目录
`node_modules/@deepseek-ai/` 下的软链指向 DSH 安装目录解析（`node_modules/` 不入库）。
