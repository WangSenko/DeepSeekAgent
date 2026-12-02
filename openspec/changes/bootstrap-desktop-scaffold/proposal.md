# Proposal

## Why

DeepSeekAgent 目前只有一份 `PROJECT_PLAN.md`，尚无任何可运行的工程骨架。在开始任何功能开发（对话、Agent Harness、RAG、MCP）之前，必须先建立一个三端（main / preload / renderer）统一、类型一致、可校验、可 CI 的桌面应用脚手架，作为后续所有里程碑（M0~M5）的落地基座。没有这个基座，后续代码无法编译、无法测试、无法打包。

## What Changes

- 引入 electron-vite 工程脚手架，建立 `src/main`、`src/preload`、`src/renderer`、`src/shared` 四端目录结构（对齐计划书第六章规划）。
- 配置 TypeScript（strict 模式）三端 tsconfig，实现 IPC 契约类型的端到端共享基础。
- 集成 React 19 + Less 作为渲染进程 UI 技术栈。
- 引入 Zustand 作为状态管理（先建立 store 目录约定与示例 store）。
- 配置 ESLint + Prettier 代码规范，Vitest 单元测试框架，并建立 `npm run lint` / `npm run build` / `npm run test` / `npm run typecheck` 脚本。
- 实现最小可运行 Electron 应用：主进程创建窗口、preload 通过 contextBridge 暴露白名单占位 API、renderer 渲染一个占位首页，且开启 `contextIsolation` / `nodeIntegration:false` / `sandbox`。
- 建立 `.gitignore` 与项目基础元信息（package.json、应用名、appId 占位）。

本次变更**不包含**：真实 DeepSeek 接入、better-sqlite3 存储、safeStorage 密钥模块、CI 工作流（分别为 M0.3 / M0.4 / M0.5，另立变更）。

## Capabilities

### New Capabilities
- `app-shell`: 桌面应用的运行骨架能力——应用启动后创建主窗口、以安全隔离的渲染进程加载 UI、通过 preload 白名单桥接主进程，并提供统一的开发/构建/校验入口。这是承载后续所有功能的最小可运行外壳。

### Modified Capabilities
<!-- 无：全新项目，尚无既有 specs。 -->

## Impact

- **新增代码**：`src/main/index.ts`、`src/preload/index.ts`、`src/renderer/**`、`src/shared/ipc-contract.ts`（占位类型）。
- **新增配置**：`electron.vite.config.ts`、三端 `tsconfig*.json`、`.eslintrc` / `eslint.config.js`、`.prettierrc`、`vitest.config.ts`、`package.json`、`.gitignore`。
- **新增依赖**：electron、electron-vite、react、react-dom、zustand、typescript、vite、less、eslint、prettier、vitest（对齐附录 A 首期依赖清单的开发部分）。
- **验收影响**：`npm run dev` 能弹出窗口并显示占位首页；`npm run lint` / `npm run build` / `npm run test` / `npm run typecheck` 全部通过（对齐 M0.1 验收标准）。
- **无破坏性变更**：项目当前无既有代码与用户，属首次奠基。
