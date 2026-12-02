# Design

## Context

全新项目，仓库中仅有 `PROJECT_PLAN.md`，无既有代码或构建约束。技术选型已在计划书第二章锁定（Electron 33+ / electron-vite / TypeScript strict / React 19 + Less / Zustand），本设计只需把这些既定选型落成一个可运行、可校验的最小骨架。动机见 proposal.md — Why，行为契约见 specs/app-shell/spec.md。

## Goals / Non-Goals

**Goals:**
- 建立三端（main / preload / renderer）+ shared 的目录与构建结构，一次 `npm run dev` 即可弹窗。
- 让 IPC 契约类型可在三端共享，为后续 M0.2 的 typed IPC 打基础。
- 建立安全默认值（contextIsolation / nodeIntegration:false / sandbox），从第一行代码起遵循计划书 4.7 安全清单。
- 建立 lint / typecheck / test / build 四道校验闸门，契合项目「文件级强制自动校验」协作规范。

**Non-Goals:**
- 不实现任何业务功能（对话、Agent、RAG、MCP）。
- 不接入 better-sqlite3 / safeStorage / electron-store（M0.3、M0.4）。
- 不搭建 CI 工作流（M0.5）。
- 不做打包与原生模块 rebuild（M5）。

## Decisions

- **脚手架用 electron-vite 官方模板起手，而非手工拼装 Vite + Electron。**
  - 理由：electron-vite 已内建三端构建、HMR、TS 支持，手工拼装易在 main/preload 的 CJS/ESM 与 externals 上踩坑。
  - 备选：`electron-forge` + Vite 插件（配置更繁琐）；纯 `vite` + `vite-plugin-electron`（灵活但需自己维护三端边界）。放弃，选 electron-vite。

- **shared 层先行，仅放 IPC 契约与公共类型（`src/shared/ipc-contract.ts`）。**
  - 理由：三端共享同一份类型定义，避免通道名/payload 结构在各端漂移；本变更先放占位类型，M0.2 再填充完整通道。
  - 备选：每端各自定义类型。放弃，违背计划书 3.3「统一契约」原则。

- **preload 只经 contextBridge 暴露一个命名空间对象（如 `window.api`），不暴露通用 ipcRenderer。**
  - 理由：满足 spec「契约外能力不可达」，符合渲染进程零信任原则。
  - 备选：暴露 `ipcRenderer.invoke` 直通。放弃，等于打开任意通道。

- **校验脚本映射：`lint`=ESLint、`typecheck`=tsc --noEmit（三端）、`test`=Vitest、`build`=electron-vite build。**
  - 理由：与项目既有协作规范（前端 lint+build、服务端 typecheck）一致，退出码可直接用于门禁。
  - 备选：把 typecheck 合并进 build。放弃，独立 typecheck 更快、定位更准。

- **包管理器沿用 npm（当前环境 npm 10.9.9），提交 package-lock.json。**
  - 理由：计划书 4.7 要求 lockfile 提交以做供应链门禁；避免团队多包管理器混用。

## Risks / Trade-offs

- [Electron 与 React 19 / electron-vite 版本匹配可能有 peer 依赖告警] → 锁定 electron 大版本，按 electron-vite 官方模板的兼容版本组合初始化，遇告警以 lockfile 固定。
- [sandbox:true 下 preload 能力受限，部分 Node API 不可用] → 这正是安全目标；preload 仅用 contextBridge + ipcRenderer 白名单，不依赖 Node 原生模块。
- [首启窗口白屏或渲染进程加载路径在 dev/build 下不一致] → 用 electron-vite 提供的 `ELECTRON_RENDERER_URL` 约定区分开发与生产加载路径，并在 tasks 中加冒烟验证。
- [本变更刻意不含 CI，校验仅靠本地] → 可接受；M0.5 单独立项补 CI，届时复用本变更定义的四道校验命令。

## Migration Plan

首次奠基，无既有代码迁移。部署即「初始化脚手架 → 装依赖 → 跑通四道校验 → 首次提交」。回滚策略：本变更全部为新增文件，若失败可直接 `git revert` 或删除新增目录回到仅有计划书的状态。
