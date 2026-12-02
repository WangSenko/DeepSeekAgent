# AGENTS.md — DeepSeekAgent 开发协作规范

> 本文件定义 AI 与开发者协作开发 DeepSeekAgent 时必须遵循的工作流与纪律。
> 项目整体蓝图见 `PROJECT_PLAN.md`；规格与变更资产见 `openspec/`。

## 一、工具链与作用域

本项目同时使用两套「工程纪律」工具，定位不同、互补使用：

| 工具 | 安装位置 | 作用域 | 职责 |
| --- | --- | --- | --- |
| **OpenSpec** | 项目内 `.agents/skills/`（`.qoder/skills/` 软链接） | 项目级，随 git 版本控制 | 管理**规格与计划资产**：需求落盘、Delta Spec、归档合并 |
| **Superpowers** | 全局 `~/.qoder/superpowers/skills/` | 全局，所有项目共享 | 提供**实现时的工程动作纪律**：TDD、调试、评审、完成前验证等 |

核心分工原则：**OpenSpec 管「做什么 / 规格资产」，Superpowers 管「怎么做 / 过程纪律」**。

## 二、分层协作工作流

按以下阶段推进任一功能变更，避免规划环节重复劳动：

```
需求发散   →  Superpowers: brainstorming（或 OpenSpec: explore，二选一）
规划落盘   →  OpenSpec: propose  ★主路径
             产出 proposal.md / specs/<capability>/spec.md / design.md / tasks.md
             （不再使用 Superpowers: writing-plans，避免产生重复计划文档）
实现执行   →  OpenSpec: apply-change（逐项勾选 tasks.md 追踪进度）
             叠加 Superpowers: test-driven-development / systematic-debugging
代码评审   →  Superpowers: requesting-code-review / receiving-code-review
完成验证   →  Superpowers: verification-before-completion（与「文件级强制自动校验」一致）
分支收尾   →  Superpowers: finishing-a-development-branch
规格归档   →  OpenSpec: archive-change（Delta Spec 合并进 openspec/specs/）
```

### 重叠环节处理约定

- **写计划**：以 OpenSpec `propose` 产出的 `design.md` / `tasks.md` 为**唯一计划来源**；跳过 Superpowers `writing-plans`。
- **需求探索**：`brainstorming` 与 OpenSpec `explore` 二选一，同一次变更不重复走两遍。
- **执行追踪**：以 OpenSpec `tasks.md` 的复选框进度为准；Superpowers 的 `executing-plans` / `subagent-driven-development` 仅在需要并行子代理时作为执行手段，不另立计划文档。

## 三、文件级强制自动校验（不可跳过）

AI 有权直接创建、修改、删除项目中任何源码文件，但每改完一个文件必须立即校验：

- **渲染进程 `src/renderer/`**：`npm run lint`（ESLint）+ `npm run test`（Vitest）
- **主进程 / preload `src/main/`、`src/preload/`**：`npm run typecheck`（tsc --noEmit）+ `npm run test`
- **规则**：
  1. 每改完一个文件，立即对其所属范围运行校验，通过后才能改下一个文件。
  2. 校验报错时，AI 直接定位并修改源码、重跑校验，循环直到通过。
  3. 必须以命令**实际退出码 / 输出**为准，禁止跳过校验或谎报通过。
  4. 一个任务全部文件改完后，再跑一次完整 `npm run build` 兜底。
  5. `git commit` 前相关校验必须全部通过。

## 四、OpenSpec 约定

- 规格正文用中文；**结构性标题与 `SHALL` / `MUST` 关键字保留英文**（见 `openspec/config.yaml`）。
- Delta Spec 用 `## ADDED / MODIFIED / REMOVED Requirements` 标注增量；`#### Scenario:` 必须用 4 个井号 + WHEN/THEN。
- 变更目录结构：`openspec/changes/<kebab-name>/{proposal.md, specs/<capability>/spec.md, design.md, tasks.md}`。
- 提交前用 `openspec validate <change> --strict` 校验通过。
- 仅在**中大型、易产生歧义**的功能上使用完整流程；改文案、修 typo 等零碎改动直接改即可，不套流程。

## 五、安全底线（对齐 PROJECT_PLAN.md 4.7）

- 渲染进程零信任：`contextIsolation:true`、`nodeIntegration:false`、`sandbox:true`。
- preload 只经 contextBridge 暴露契约内白名单 API，不暴露通用 IPC。
- 文件 / shell 工具限定工作区目录，危险命令走审批。
- lockfile 提交，依赖变更走 `npm audit`。
