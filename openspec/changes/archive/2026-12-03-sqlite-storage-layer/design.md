# Design

## Context

见 `proposal.md - Why`。当前 `src/main/ipc/handlers/app.ts` 使用内存 Map 模拟持久化；主进程无数据库连接；`package.json` 尚未引入 `better-sqlite3` 和 `electron-store`。

## Goals / Non-Goals

**Goals:**
- SQLite 连接作为单例贯穿应用生命周期，通过 `getDb()` 函数对上层暴露
- 迁移框架支持后续 M1/M2/M3 不断添加新表，不需改动框架本身
- electron-store 封装层统一命名空间，避免业务模块直接 `import Store from 'electron-store'`
- 原生模块 `better-sqlite3` 在 electron-vite dev/build 及 Electron 运行时均可正确加载

**Non-Goals:**
- 不实现连接池（better-sqlite3 本身是同步 API，单连接足够）
- 不提供向下回滚迁移（down migration），一期只支持向上迁移
- 不在本阶段引入 ORM，使用原始 SQL + 手写迁移

## Decisions

### D1：better-sqlite3 vs node:sqlite

Electron 33 内嵌 Node 20，`node:sqlite`（实验性）仍不稳定且功能不完整。选用 `better-sqlite3`：成熟、同步 API 适合 Electron 主进程（无 async 开销），文档充足。通过 `externalDepsPlugin` 自动外部化，打包时 electron-builder 处理 `.node` 文件的 `asarUnpack`。

**`package.json` build 配置需新增：**
```json
"asarUnpack": ["**/*.node"]
```

### D2：数据库文件路径

```ts
const DB_PATH = join(app.getPath('userData'), 'deepseek-agent.db')
```

`userData` 在开发模式下是 `~/.config/Electron`（Electron 默认），生产打包后是 `~/Library/Application Support/DeepSeekAgent/`（macOS）等。`app.setPath('userData', ...)` 可在 M0.5 调整。

### D3：迁移注册方式

迁移脚本以 TS 文件存储于 `src/main/storage/migrations/`，每个文件导出 `{ version: number; up(db: Database): void }`。`migrations/index.ts` 汇总并排序所有迁移，供 `runMigrations()` 消费。

```
src/main/storage/
├── db.ts              # initDatabase() / getDb() / closeDatabase()
├── migration.ts       # runMigrations() 逻辑
├── settings.ts        # electron-store 封装
└── migrations/
    ├── index.ts        # 导出所有迁移数组
    ├── 001_create_sessions.ts
    └── 002_create_messages.ts
```

### D4：schema_version 表设计

```sql
CREATE TABLE IF NOT EXISTS schema_version (
  version    INTEGER PRIMARY KEY,
  applied_at INTEGER NOT NULL
);
```

`runMigrations()` 逻辑：读取当前最大 version → 筛选 `migrations` 数组中 `version > currentVersion` 的项 → 按 version 升序，逐条在事务内执行 → 插入 `schema_version` 记录。

### D5：electron-store 类型 schema

```ts
// settings.ts
import Store from 'electron-store'

export interface AppSettings {
  theme: 'dark' | 'light'
  language: string
  model: string
  temperature: number
  maxTokens: number
  workspacePath: string
}

const store = new Store<AppSettings>({
  defaults: {
    theme: 'dark',
    language: 'zh-CN',
    model: 'deepseek-chat',
    temperature: 0.7,
    maxTokens: 4096,
    workspacePath: ''
  }
})

export function getSetting<K extends keyof AppSettings>(key: K): AppSettings[K]
export function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void
```

IPC handler 中的 `settings:get` / `settings:set` 改为调用上述 `getSetting` / `setSetting` 函数。key 类型为 `AppSettings` 的合法字段，未知 key 仍兼容返回 `{ value: null }`，不影响 M0.2 IPC 契约 `IpcInvokeMap['settings:get']` 的 request/response 格式。

### D6：initDatabase 失败阻断策略

```ts
// main/index.ts
app.whenReady().then(() => {
  try {
    initDatabase()   // 打开连接
    runMigrations()  // 执行迁移
  } catch (err) {
    console.error('[storage] 数据库初始化失败，应用退出:', err)
    app.quit()
    return           // 不创建窗口
  }
  createWindow()
})
```

## Risks / Trade-offs

| 风险 | 对策 |
|------|------|
| `better-sqlite3` 原生模块 ABI 与 Electron Node 版本不匹配，导致 `NODE_MODULE_VERSION` 错误 | 通过 `electron-rebuild` 处理；M0.5 CI 验证三平台构建 |
| electron-store v9+ 是 ESM 模块，与当前 CJS 主进程不兼容 | 锁定 `electron-store@8.x`（CJS），或改用 `conf@10.x` |
| `before-quit` 事件在某些 macOS 场景下可能未触发 | 补充 `app.on('will-finish-launching')` 兜底；同时监听 `process.on('exit')` 同步关闭 |
| 内存 Map → electron-store 后 `settings:set` 的 value 类型为 `unknown`，与 electron-store 泛型约束有差异 | IPC handler 内部对 key 做 `is keyof AppSettings` 守卫，不合法 key 忽略写入 |
