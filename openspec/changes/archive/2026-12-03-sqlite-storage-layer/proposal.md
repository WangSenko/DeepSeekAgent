# Proposal

## Why

M0.1/M0.2 完成了脚手架与 IPC 契约层，但数据持久化能力完全缺失。后续 M1 的会话/消息管理、M2 的 Agent 轨迹、M3 的知识库，均依赖 SQLite。electron-store 是设置持久化的基础设施（M0.2 中 `settings` 临时使用内存 Map，重启即丢失）。M0.3 建立存储基座，是所有上层功能的先决条件。

## What Changes

- **新增 `better-sqlite3` 依赖**：主进程打开/管理 SQLite 连接（WAL 模式），路径 `userData/deepseek-agent.db`
- **新增 migration 框架**：版本化迁移脚本（`src/main/storage/migrations/`），应用启动时自动执行待处理迁移，幂等可重入
- **首批建表**：`sessions`、`messages` 两张基础表（M1 会话功能所需），附回滚安全的设计
- **新增 `electron-store` 依赖**：封装类型安全的 `settings.ts` 模块（schema 定义 + 读写接口）
- **替换 `settings` 内存实现**：将 M0.2 中 `handlers/app.ts` 的内存 Map 替换为 electron-store，使主题等设置跨重启保留
- **应用生命周期集成**：SQLite 连接在 `app.whenReady` 后建立、`before-quit` 时关闭；迁移失败记录日志并阻止窗口启动

## Capabilities

### New Capabilities

- **`local-storage`**：主进程本地持久化基础设施，涵盖 SQLite 连接管理、版本化迁移框架、electron-store 设置封装；对外暴露初始化 API，上层业务模块（会话服务、Agent 服务等）依赖本能力而非直接操作底层库

### Modified Capabilities

<!-- 无现有主规格需要修改 -->

## Impact

- 新增运行时依赖：`better-sqlite3`（原生模块，需 Electron ABI rebuild）、`electron-store`
- 新增 devDependency：`@types/better-sqlite3`
- `src/main/storage/` 目录（新）：`db.ts`、`migrations/`、`settings.ts`
- `src/main/ipc/handlers/app.ts`：`settingsStore` 从内存 Map 改为 electron-store 实例
- `src/main/index.ts`：引入 `initDatabase()` / `closeDatabase()` / `runMigrations()` 调用
- `package.json` 的 `build` 段需添加 `asarUnpack` 配置（`better-sqlite3` 原生 `.node` 文件）
- `electron.vite.config.ts` 的 `externalDepsPlugin` 已自动处理 `better-sqlite3`，无需额外配置

## Out of Scope

- safeStorage API Key 加密存储（M0.4）
- 会话/消息 CRUD 服务层与 IPC 通道（M1）
- sqlite-vec 向量扩展集成（M3）
- electron-builder 原生模块 rebuild 流水线（M5）
