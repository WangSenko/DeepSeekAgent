# DeepSeekAgent 项目开发计划书

> 基于 Electron 的跨平台（Windows / macOS）AI Agent 桌面应用。
> 接入 DeepSeek API，实现 Agent 循环（Harness）、RAG 知识库、MCP 工具生态与可扩展的插件体系。

- **文档版本**：v1.0
- **日期**：2026-12-02
- **项目定位**：全新独立项目（与既有 DeepSeekChat Web 项目无代码耦合，仅借鉴其流式对话、会话管理等经验）

---

## 一、项目概述

### 1.1 背景与目标

构建一个桌面端 AI Agent 应用，核心价值：

1. **对话即助手**：接入 DeepSeek（deepseek-chat / deepseek-reasoner），支持流式输出、思考过程展示、多会话管理。
2. **Agent 能力**：实现完整的 Agent Harness（感知 → 规划 → 工具调用 → 观察 → 迭代），让模型能自主使用工具完成多步任务。
3. **RAG 知识库**：用户可将本地文档（Markdown / PDF / TXT / 代码）导入知识库，对话时自动检索增强。
4. **MCP 生态**：作为 MCP Client 接入任意 MCP Server（文件系统、数据库、浏览器、第三方 SaaS），工具能力可横向扩展。
5. **Harness 扩展点**：通过 Hook / 自定义工具 / 系统提示词模板，让用户和开发者扩展 Agent 行为，而无需改动内核。

### 1.2 非目标（本项目不做）

- 不做多用户 / 团队协作 / 云端同步（纯单机本地应用）。
- 不做模型训练或本地大模型推理（LLM 只走 DeepSeek API；本地推理仅限 Embedding 小模型，见 RAG 章节）。
- 不做 MCP Server 开发工具（只做 Client 侧接入与管理）。

### 1.3 目标平台

| 平台 | 架构 | 最低版本 | 产物 |
| --- | --- | --- | --- |
| macOS | Apple Silicon (arm64) + Intel (x64) | macOS 12 | DMG / zip |
| Windows | x64（arm64 二期） | Windows 10 1809 | NSIS 安装包 / 便携版 |

---

## 二、技术选型

### 2.1 总体选型表

| 层次 | 技术 | 选型理由 |
| --- | --- | --- |
| 桌面框架 | Electron 33+ | 跨平台成熟度最高；主进程 Node.js 能力是 Agent / MCP / 本地向量库的基础 |
| 工程脚手架 | electron-vite | 主进程 / preload / 渲染进程三端统一构建，HMR 快，TS 开箱即用 |
| 语言 | TypeScript（strict） | 全栈类型一致，IPC 通道类型可端到端共享 |
| UI | React 19 + Less | 沿用已验证的技术栈经验（DeepSeekChat 四期实践） |
| 状态管理 | Zustand | 轻量，适合「会话流 + Agent 运行态 + 设置」多 store 拆分 |
| Agent / LLM 协议 | Vercel AI SDK（`ai` 包）或自研轻量 Harness | 见 2.2 决策点 |
| MCP | `@modelcontextprotocol/sdk` | 官方 TS SDK，支持 stdio / Streamable HTTP |
| 本地数据库 | better-sqlite3 | 会话、消息、文档、向量统一落 SQLite，单文件易备份迁移 |
| 向量检索 | sqlite-vec（首选）/ LanceDB（备选） | 见第五章 RAG 方案对比 |
| 本地 Embedding | onnxruntime-node + bge-small-zh-v1.5 | 离线可用、中文效果好、模型约 100MB |
| 密钥存储 | Electron `safeStorage` | macOS Keychain / Windows DPAPI 系统级加密 API Key |
| 打包分发 | electron-builder | DMG + NSIS，含原生模块 rebuild |
| 自动更新 | electron-updater | 二期接入（GitHub Releases 或自建源） |
| 测试 | Vitest（单元）+ Playwright/Spectron 替代方案 WebDriverIO（E2E，二期） | 单测先行，E2E 覆盖关键路径 |

### 2.2 关键决策点：Agent Harness 自研 vs 框架

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| **A. 自研轻量 Harness** | 完全可控；无多余抽象；与 DeepSeek function-calling 特性贴合；学习价值最高 | 需自己处理工具循环、重试、上下文裁剪 | ✅ **推荐** |
| B. Vercel AI SDK | `generateText` + `tools` 自带 agent loop；provider 抽象好 | DeepSeek 需走 OpenAI-compatible provider；深度定制（Hook、权限审批）需绕框架 | 备选，可只用其流式解析部分 |
| C. LangChain.js | 生态大 | 抽象过重、版本漂移快，桌面端 bundle 体积大 | ❌ 不采用 |

> 决策：**自研 Harness**，但消息格式与工具调用协议严格对齐 OpenAI function-calling 规范（DeepSeek 官方兼容），保证未来可无痛切换 provider。

---

## 三、总体架构

### 3.1 进程模型与分层

```
┌─────────────────────────────────────────────────────────────┐
│ Renderer（React 19，contextIsolation，无 Node 权限）          │
│  ChatUI · 会话列表 · Agent 运行可视化 · 知识库管理 · 设置      │
└──────────────▲──────────────────────────────────────────────┘
               │ IPC（typed，preload 暴露白名单 API）
┌──────────────┴──────────────────────────────────────────────┐
│ Main Process（Node.js，所有敏感能力集中于此）                  │
│                                                              │
│  ┌────────────┐  ┌─────────────┐  ┌──────────────────────┐  │
│  │ LLM Client │  │ Agent       │  │ Tool Registry        │  │
│  │ DeepSeek   │◀─│ Harness     │─▶│ · 内置工具(fs/shell/  │  │
│  │ SSE 流式   │  │ 循环/上下文 │  │   search/fetch)      │  │
│  └────────────┘  └──────┬──────┘  │ · MCP 工具(动态)      │  │
│                         │         │ · Hook 扩展点         │  │
│  ┌────────────┐  ┌──────▼──────┐  └──────────┬───────────┘  │
│  │ RAG Engine │  │ MCP Manager │             │              │
│  │ 解析/分块/ │  │ stdio+HTTP  │             │              │
│  │ 嵌入/检索  │  │ 子进程管理   │             │              │
│  └─────┬──────┘  └─────────────┘             │              │
│        │              ▲ 权限审批（危险操作回传 UI 确认）        │
│  ┌─────▼──────────────┴─────────────────────▼────────────┐  │
│  │ Storage：better-sqlite3（会话/消息/文档/向量）           │  │
│  │ safeStorage（API Key）· electron-store（设置）          │  │
│  └────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

### 3.2 架构原则

1. **Renderer 零信任**：渲染进程不持有 API Key、不直接访问文件系统、不直连 DeepSeek；一切经 IPC 白名单通道由主进程执行。
2. **Agent 内核与工具解耦**：Harness 只认 `Tool` 接口（name / description / parameters(JSON Schema) / execute），内置工具、MCP 工具、用户自定义工具统一注册，模型无感知差异。
3. **单主进程 + Worker**：Embedding 计算、文档解析等 CPU 密集任务放 `worker_threads` / `utilityProcess`，避免阻塞主进程与 IPC。
4. **事件流驱动 UI**：Agent 运行过程（思考、工具调用、观察结果、流式 token）以事件形式推送渲染进程，UI 实时可视化整个执行轨迹。

### 3.3 IPC 通道设计（示例）

| 通道 | 方向 | 说明 |
| --- | --- | --- |
| `chat:send` | R→M | 发送消息，返回 runId；后续以事件流推送 |
| `agent:event` | M→R | 流式事件：`token` / `reasoning` / `tool_call` / `tool_result` / `done` / `error` |
| `agent:approve` | R→M | 用户对危险工具调用的批准 / 拒绝 |
| `kb:import` | R→M | 导入文档到知识库（返回进度事件） |
| `kb:search` | R→M | 手动检索测试 |
| `mcp:list` / `mcp:add` / `mcp:toggle` | R→M | MCP Server 管理 |
| `settings:get/set` | R→M | 设置读写（API Key 单独走 `secret:set-key`，只写不回显） |

所有通道 payload 以 `src/shared/ipc-contract.ts` 统一定义类型，preload 用 `contextBridge` 暴露窄接口。

---

## 四、核心模块设计

### 4.1 LLM 接入层（DeepSeek）

- **端点**：`https://api.deepseek.com/chat/completions`（OpenAI 兼容），`stream: true` SSE。
- **模型**：`deepseek-chat`（默认）、`deepseek-reasoner`（推理，解析 `reasoning_content`）。
- **能力矩阵**：
  - function calling：两个模型均支持（reasoner 对 tool 支持有限，Agent 模式默认用 chat，规划中处理）。
  - 流式增量 + 中断（AbortController）。
  - 重试策略：429/5xx 指数退避（最多 3 次）；流中断可从已收内容续传（二期）。
- **API Key 管理**：首次启动引导用户输入 → `safeStorage.encryptString` 加密后落盘；内存中仅在请求期间解密。设置界面只显示掩码。
- **计费观测**：记录每次请求的 `usage`（prompt/completion tokens），会话级与全局用量统计。

### 4.2 Agent Harness（核心）

**执行循环**：

```
用户输入
  → [PreHooks]（注入系统提示词 / RAG 上下文 / 环境信息）
  → LLM 请求（携带 tools 定义）
  → 若返回 tool_calls：
       → 权限检查（安全工具直接执行；危险工具回传 UI 审批）
       → 并发执行工具 → 收集 tool 结果消息
       → [PostToolHooks]（结果裁剪 / 脱敏）
       → 回到 LLM 请求（循环）
  → 若返回纯文本：流式输出 → [EndHooks] → 落库结束
  → 超过 maxSteps（默认 25）或用户中断 → 终止并说明
```

**关键设计**：

| 项 | 方案 |
| --- | --- |
| 上下文管理 | 消息窗口 + token 预算（DeepSeek 64K 上下文，预留输出 8K）；超限时按「保头（system）+ 保尾（最近 N 轮）+ 中段摘要压缩」策略裁剪；工具结果超长自动截断存文件引用 |
| 工具调用策略 | 支持并行 tool_calls；同轮去重（相同工具+相同参数拒绝重复执行） |
| 中断与恢复 | 任意时刻可 Stop；运行状态（步骤、已调工具）落库，崩溃后可查看轨迹 |
| 权限分级 | `safe`（读文件、检索）自动执行；`sensitive`（写文件、shell、网络写操作）默认询问，可配置「本会话始终允许」 |
| 可观测性 | 每个 run 生成完整轨迹（步骤树），UI 以时间线展示：思考 → 工具 → 结果 → 回复 |
| 扩展点（Harness API） | `hooks.beforeRequest / afterToolCall / onError`；自定义工具注册接口；系统提示词模板（角色预设，支持用户自建） |

### 4.3 内置工具集（首批）

| 工具 | 能力 | 权限级 |
| --- | --- | --- |
| `read_file` | 读文本文件（限行数/偏移） | safe |
| `list_dir` / `glob` / `grep` | 目录与内容检索（限定工作区根目录） | safe |
| `write_file` / `edit_file` | 写入 / 精确替换编辑 | sensitive |
| `run_shell` | 执行命令（超时 + 输出截断 + 命令黑名单） | sensitive |
| `web_fetch` | 抓取网页转 Markdown | sensitive |
| `kb_search` | 检索本地 RAG 知识库（见 4.4） | safe |
| `scratch_note` | Agent 自记备忘（长任务中间态） | safe |

沙箱约束：文件工具默认限制在用户选择的「工作区目录」内，路径穿越（`..`、符号链接逃逸）一律拒绝；shell 有超时（默认 60s）与输出上限。

### 4.4 RAG 知识库

#### 方案对比（决策点）

| 维度 | 方案 A：全本地（onnx 本地 Embedding + sqlite-vec） | 方案 B：云端 Embedding + 本地向量存储 |
| --- | --- | --- |
| 隐私 | ✅ 文档与向量完全不出本机 | ⚠️ 文档内容需上传 Embedding API |
| 离线 | ✅ 建库与检索均离线可用 | ❌ 建库依赖网络 |
| 质量 | bge-small-zh 中文检索质量良好（MTEB-zh 前列） | 取决于云端模型（如 deepseek 无官方 embedding，需用硅基流动/百炼等第三方） |
| 成本 | 一次性：安装包 +~80MB（onnxruntime）+ ~100MB 模型（首启下载） | 持续 API 费用（低，但需管理第三方 Key） |
| 工程复杂度 | 中：onnxruntime-node 原生模块需按平台 rebuild；Embedding 走 worker | 低：一个 HTTP 调用 |
| 性能 | CPU 推理，bge-small 单条 ~10ms 级，批量建库可接受 | 网络延迟 + 限流，大批量建库慢 |

> **结论：以方案 A（全本地）为默认实现**，理由：桌面单机应用的隐私承诺是核心卖点；一次工程投入换长期零边际成本。
> **保留扩展**：`EmbeddingProvider` 做成接口（`embed(texts): Float32Array[]`），方案 B 作为可配置的备选 provider 二期提供，供超大文档库用户选择。

#### 流水线设计

```
导入：文件选择/目录监听 → 解析（md/txt 直读；PDF 用 pdf-parse；docx 用 mammoth；代码按语言感知分块）
     → 分块（默认 512 token，重叠 64；标题层级感知，Markdown 按 heading 切）
     → Embedding（worker 池，批量 32）→ 写入 SQLite（chunks 表 + sqlite-vec 虚拟表）
检索：query 嵌入 → 向量 KNN（top 20）→ 关键词混合（FTS5 BM25，top 20）→ RRF 融合 → 可选重排 → top 5 注入上下文
引用：每条 chunk 记录 source（文件路径 + 位置），回复中渲染可点击的引用角标
```

- **知识库管理 UI**：多知识库（按项目/主题），文档列表、重建索引、删除、导入进度。
- **增量更新**：文件 mtime + hash 对比，仅重嵌变更文档。
- **与 Harness 集成**：会话可绑定知识库；绑定后 `beforeRequest` Hook 自动以用户最新消息检索并注入「参考资料」段（带引用标记）；同时暴露 `kb_search` 工具供 Agent 主动多轮检索。

### 4.5 MCP 集成

- **协议**：`@modelcontextprotocol/sdk` Client 侧，支持 **stdio**（拉起子进程，主流）与 **Streamable HTTP** 两种 transport。
- **管理 UI**：
  - Server 配置 CRUD（名称、命令、参数、环境变量、启用开关），JSON 配置导入导出（兼容 Claude Desktop 格式 `mcpServers`）。
  - 每个 Server 展示连接状态、提供的 tools/resources/prompts 清单。
  - 工具级别可单独启用/禁用。
- **生命周期**：应用启动异步连接已启用 Server；崩溃自动重启（退避 3 次）；子进程随应用退出终止（防孤儿进程，Windows 下用进程树 kill）。
- **工具桥接**：MCP tool → 适配为 Harness `Tool` 接口，默认权限级 `sensitive`（可按 Server 配置降为 safe）。
- **安全**：MCP Server 配置中的 env 变量（常含密钥）用 safeStorage 加密存储；工具返回内容做大小截断（默认 25KB）。
- **进阶（三期）**：MCP Resources 作为知识库来源；MCP Prompts 映射为角色预设。

### 4.6 数据与存储

| 数据 | 存储 | 说明 |
| --- | --- | --- |
| 会话 / 消息 / Agent 轨迹 | SQLite（`userData/deepseek-agent.db`） | WAL 模式；消息含 reasoning、tool_calls、usage |
| 文档 / 分块 / 向量 | 同库（sqlite-vec 虚拟表 + FTS5） | 每知识库独立命名空间 |
| API Key / MCP env 密钥 | safeStorage 加密后存 electron-store | 系统级加密（Keychain / DPAPI） |
| 普通设置（模型参数、主题、工作区路径） | electron-store（JSON） | 迁移策略：schema 版本号 + migrate 函数 |
| 导出 | 会话导出 Markdown / JSON | 一期提供 |

### 4.7 安全设计清单

- `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`（渲染进程）。
- CSP 严格化；外链一律 `shell.openExternal`（拦截 `window.open` / 导航，白名单 http/https）。
- preload 只暴露契约内 API，不暴露通用 IPC。
- 文件/shell 工具限定工作区目录；shell 命令黑名单（`rm -rf /`、`format` 等毁灭性命令直接拒绝并要求确认）。
- 敏感操作全链路审计（谁在哪个 run 批准了什么）。
- 依赖供应链：lockfile 提交，CI `npm audit` 门禁。

---

## 五、里程碑计划

> 总周期预估：**14~16 周**（单人全职口径；每阶段末交付可运行版本）。
> 每阶段遵循项目协作规范：任务拆分到文件级、每文件改完即校验（lint / typecheck / test）、阶段末完整 build + 冒烟清单。

### M0 · 项目奠基（第 1 周）

| # | 任务 | 验收 |
| --- | --- | --- |
| 0.1 | electron-vite + React + TS 脚手架；ESLint/Prettier/Vitest；三端 tsconfig | `npm run dev` 起窗口，`lint/build/test` 全绿 |
| 0.2 | IPC 契约层（shared types + preload contextBridge + typed invoke 封装） | 双端类型共享，示例通道 e2e 打通 |
| 0.3 | better-sqlite3 接入 + migration 机制；electron-store 封装 | 建表/迁移脚本可重复执行 |
| 0.4 | safeStorage 密钥模块 + 首启 API Key 引导页 | Key 加密落盘，掩码显示，重启免输 |
| 0.5 | CI（GitHub Actions：lint+test+build 三平台矩阵） | PR 门禁生效 |

### M1 · 对话基座（第 2~3 周）

| # | 任务 | 验收 |
| --- | --- | --- |
| 1.1 | DeepSeek Client（主进程）：SSE 流式、reasoning_content、abort、重试、usage 统计 | 单测（mock SSE）+ 真实 Key 手测 |
| 1.2 | 会话/消息 SQLite 模型与 CRUD 服务 | 单测覆盖增删改查与截断逻辑 |
| 1.3 | Chat UI：会话侧栏、消息列表（Markdown+代码高亮）、流式打字机、停止按钮、思考过程折叠块 | 冒烟清单（借鉴 DeepSeekChat S/M 系列用例） |
| 1.4 | 消息级操作：复制 / 重新生成 / 编辑重发 | 同上 |
| 1.5 | 设置页：模型 / temperature / max_tokens / 工作区目录选择 | 持久化生效 |

**M1 交付物**：可日常使用的桌面版 DeepSeek 聊天应用（相当于把 DeepSeekChat 能力桌面化）。

### M2 · Agent Harness + 内置工具（第 4~6 周）

| # | 任务 | 验收 |
| --- | --- | --- |
| 2.1 | Tool 接口与 Registry；JSON Schema 参数校验（zod） | 单测 |
| 2.2 | Harness 执行循环：function calling、并行调用、maxSteps、中断、轨迹记录落库 | 用 mock LLM 的全链路单测（含多轮工具循环、超限终止） |
| 2.3 | 内置安全工具：read_file / list_dir / glob / grep / kb_search 占位 / scratch_note | 沙箱逃逸测试（路径穿越拒绝） |
| 2.4 | 内置敏感工具：write_file / edit_file / run_shell / web_fetch + 审批流（IPC 审批事件、UI 弹窗、会话级记忆） | 审批拒绝/允许/始终允许三态验证 |
| 2.5 | 上下文管理：token 估算、超窗裁剪、中段摘要压缩 | 长对话压测不爆上下文 |
| 2.6 | Agent UI：模式切换（Chat/Agent）、工具调用时间线、审批卡片、运行态指示、轨迹回放 | 冒烟：让 Agent 完成「读目录→改文件→跑测试」类任务 |
| 2.7 | Harness 扩展点 v1：hooks API + 角色/系统提示词模板管理 | 示例 hook（日志、脱敏）文档化 |

**M2 交付物**：具备文件与 shell 操作能力、带权限审批的本地 Agent。

### M3 · RAG 知识库（第 7~9 周）

| # | 任务 | 验收 |
| --- | --- | --- |
| 3.1 | sqlite-vec + FTS5 集成；EmbeddingProvider 接口 | 向量 KNN 与 BM25 各自单测 |
| 3.2 | onnxruntime worker + bge-small-zh 模型（首启下载器 + 校验） | 双平台嵌入性能基准（≥50 条/秒） |
| 3.3 | 文档解析器（md/txt/pdf/docx/代码）+ 分块策略 | 各格式样例解析快照测试 |
| 3.4 | 导入流水线（进度事件、增量更新、失败重试）+ 知识库管理 UI | 导入 500 文档库全流程验证 |
| 3.5 | 混合检索 + RRF 融合；会话绑定自动注入 + 引用角标 UI | 检索质量评测集（自建 50 组 Q&A，命中率 ≥80%） |
| 3.6 | `kb_search` 工具接入 Harness（Agent 主动检索） | Agent 多轮检索问答冒烟 |

**M3 交付物**：可导入本地文档、带引用溯源的 RAG 问答。

### M4 · MCP 生态（第 10~12 周）

| # | 任务 | 验收 |
| --- | --- | --- |
| 4.1 | MCP Manager：stdio/HTTP transport、连接生命周期、崩溃重启、进程树清理 | 与官方 filesystem/fetch server 联调 |
| 4.2 | MCP 工具桥接进 Registry（含权限级、结果截断） | Agent 调用 MCP 工具冒烟 |
| 4.3 | MCP 管理 UI：Server CRUD、状态面板、工具清单与开关、JSON 导入导出 | 手测 3 个社区 Server |
| 4.4 | env 密钥加密存储；MCP 审计日志 | 安全用例验证 |
| 4.5 | （弹性）MCP Resources → 知识库源；Prompts → 角色预设 | 视进度移入三期 |

**M4 交付物**：可通过 MCP 无限扩展工具能力的 Agent 平台。

### M5 · 打包分发与打磨（第 13~14 周）

| # | 任务 | 验收 |
| --- | --- | --- |
| 5.1 | electron-builder：macOS DMG（arm64+x64，公证流程文档化）/ Windows NSIS（含 VC++ 运行时处理） | 双平台干净环境安装即用 |
| 5.2 | 原生模块 rebuild 流水线（better-sqlite3 / onnxruntime-node） | CI 产物三平台可运行 |
| 5.3 | 自动更新（electron-updater + GitHub Releases） | 模拟升级路径验证 |
| 5.4 | 性能与体验：冷启动 <3s、大会话虚拟滚动、内存泄漏排查 | 性能基准报告 |
| 5.5 | E2E 冒烟（WebDriverIO）：启动→配置 Key→对话→Agent 任务→RAG 问答 | CI 集成 |
| 5.6 | 用户文档：README、快速上手、MCP 配置指南、故障排查 | 随包发布 |

### M6 · 三期展望（Backlog，不排期）

- 自定义插件系统（沙箱化 JS 插件注册工具/Hook）。
- 多 provider 支持（OpenAI 兼容端点泛化：Moonshot、Qwen、Ollama 本地模型）。
- 云端 Embedding provider；重排模型（bge-reranker onnx）。
- 语音输入；系统托盘快捷唤起；全局快捷键。
- Windows arm64 构建；i18n（英文界面）。

---

## 六、目录结构（规划）

```
DeepSeekAgent/
├── electron.vite.config.ts
├── package.json
├── src/
│   ├── main/                      # 主进程
│   │   ├── index.ts               # 入口：窗口、生命周期、模块装配
│   │   ├── ipc/                   # IPC handler 注册（按域拆分）
│   │   ├── llm/
│   │   │   ├── deepseek-client.ts # SSE 流式客户端
│   │   │   └── token-counter.ts
│   │   ├── agent/
│   │   │   ├── harness.ts         # 执行循环
│   │   │   ├── context.ts         # 上下文裁剪/压缩
│   │   │   ├── permission.ts      # 权限分级与审批
│   │   │   ├── hooks.ts           # 扩展点
│   │   │   └── tools/             # 内置工具（fs.ts / shell.ts / web.ts ...）
│   │   ├── rag/
│   │   │   ├── embedding/         # provider 接口 + onnx worker
│   │   │   ├── parsers/           # md/pdf/docx/code
│   │   │   ├── chunker.ts
│   │   │   ├── indexer.ts
│   │   │   └── retriever.ts       # 向量+FTS5+RRF
│   │   ├── mcp/
│   │   │   ├── manager.ts         # server 生命周期
│   │   │   └── bridge.ts          # tool 适配
│   │   ├── storage/
│   │   │   ├── db.ts              # sqlite + migrations/
│   │   │   ├── secrets.ts         # safeStorage
│   │   │   └── settings.ts
│   │   └── windows/
│   ├── preload/
│   │   └── index.ts               # contextBridge 白名单 API
│   ├── renderer/
│   │   └── src/
│   │       ├── components/        # chat / agent-timeline / kb / mcp / settings
│   │       ├── stores/            # zustand：chatStore / agentStore / kbStore / settingsStore
│   │       ├── hooks/
│   │       └── pages/
│   └── shared/
│       ├── ipc-contract.ts        # 通道与 payload 类型（三端共享）
│       └── types.ts
├── resources/                     # 图标、entitlements、安装器资源
├── scripts/                       # 模型下载、rebuild、 notarize
└── docs/                          # 架构决策记录（ADR）、用户文档
```

---

## 七、测试与质量保障

| 层 | 策略 | 工具 |
| --- | --- | --- |
| 单元 | Harness 循环（mock LLM 脚本化多轮响应）、分块器、检索融合、上下文裁剪、工具沙箱 | Vitest |
| 集成 | 主进程服务层对真实 SQLite（内存/临时文件）测试；MCP 用官方示例 server | Vitest + testcontainers 思路 |
| E2E | 关键用户路径（首启→Key→对话→Agent→RAG） | WebDriverIO（M5 引入） |
| 冒烟 | 每阶段末人工冒烟清单（延续 DeepSeekChat 的 S/D/M 编号用例传统） | 手工 |
| 检索质量 | 自建中文 Q&A 评测集（50+ 组），跟踪 recall@5 / MRR，防回归 | 脚本化评测 |
| 性能 | 冷启动、首 token 延迟、嵌入吞吐、大会话滚动帧率，每阶段记录基线 | 脚本 + 手测 |

**协作规范**（沿用既有 AGENTS.md 模式）：AI/开发者直接改代码；每文件改完立即跑对应校验（renderer→lint+test，main→typecheck+test）；任务级 build 兜底；提交前全绿。

---

## 八、风险清单与对策

| # | 风险 | 等级 | 对策 |
| --- | --- | --- | --- |
| R1 | 原生模块（better-sqlite3、onnxruntime-node）跨平台 rebuild 复杂，Electron 版本升级易碎 | 高 | M0 即打通 CI 三平台构建；用 electron-builder 的 rebuild 流程；锁 Electron 大版本，升级走专项 |
| R2 | DeepSeek function-calling 稳定性（并行 tool_calls、流式分片拼接边界） | 高 | Harness 单测覆盖畸形/分片响应；解析层容错（部分 JSON 重试请求）；灰度用真实任务集回归 |
| R3 | onnxruntime 包体与首启模型下载体验 | 中 | 模型异步下载 + 进度 UI + 失败重试；提供「未下载时禁用 RAG」降级 |
| R4 | MCP 子进程管理在 Windows 的差异（进程树、路径、shell） | 中 | M4 前置 Windows 实机验证；封装 platform 适配层；社区 server 兼容性矩阵 |
| R5 | macOS 公证与签名门槛（需开发者账号，$99/年） | 中 | 个人分发可先 ad-hoc 签名 + 文档说明绕过 Gatekeeper；正式发布再上公证 |
| R6 | Agent 危险操作误执行（删文件、破坏性 shell） | 高 | 权限分级默认询问 + 命令黑名单 + 工作区限定 + 审计日志；文档明确风险 |
| R7 | 上下文压缩导致的信息丢失影响任务成功率 | 中 | 压缩前落库原文；Agent 可用 scratch_note 主动记忆；评测集跟踪压缩前后成功率 |
| R8 | 单人开发周期风险（14~16 周偏乐观） | 中 | 每里程碑交付可用版本，M3/M4 可互换顺序；M4.5、E2E 等弹性项可裁剪 |

---

## 九、验收标准（1.0 发布口径）

1. macOS（arm64）与 Windows（x64）安装包在干净环境安装后，完成首启引导即可对话。
2. Agent 模式可完成基准任务集（≥10 个任务，如「统计目录代码行数并生成报告」「批量重命名并按规则整理文件」），成功率 ≥80%。
3. 导入含 100+ 文档的知识库，问答引用正确、可点击溯源；检索评测 recall@5 ≥ 80%。
4. 接入 ≥3 个主流 MCP Server（filesystem / fetch / github）并稳定运行 1 小时无崩溃。
5. 敏感操作 100% 经过审批流；API Key 磁盘态为密文。
6. lint / typecheck / 单测 / E2E 冒烟全绿；冷启动 <3s（M 系 Mac 基准）。

---

## 附录 A：首期依赖清单（预估）

```
# 运行时
electron  electron-vite  react  react-dom  zustand
better-sqlite3  sqlite-vec  @modelcontextprotocol/sdk
onnxruntime-node  pdf-parse  mammoth  tokenizers（或 js-tiktoken）
electron-store  electron-log  electron-updater（M5）
zod  react-markdown  remark-gfm  rehype-highlight

# 开发
typescript  vitest  @vitest/coverage-v8  eslint  prettier
electron-builder  @electron/rebuild  webdriverio（M5）
```

## 附录 B：与 DeepSeekChat 的经验复用

虽为全新项目，以下已验证经验直接继承：

- SSE 流式解析与 reasoning_content 处理的边界坑（见其 BUG_NOTES.md）。
- 消息操作（复制/重生成/编辑重发）的交互细节与并发拦截规则（S1~S9 冒烟用例可直接移植为验收清单）。
- 「每文件即校验」的协作规范与冒烟用例编号传统。
