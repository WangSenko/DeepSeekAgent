# Tasks

## 1. 依赖安装与构建配置

- [x] 1.1 安装运行时依赖并验证加载

  ```bash
  npm install better-sqlite3 electron-store@^8.1.0
  npm install -D @types/better-sqlite3
  ```

  > **注意**：`electron-store` 锁定 `8.x`（CJS），9.x+ 为 ESM，与 electron-vite CJS 主进程不兼容。

  安装完成后执行 `npx electron-rebuild -f -w better-sqlite3` 重编译原生模块以适配 Electron ABI。

- [x] 1.2 更新 `package.json` build 配置

  在 `build` 字段添加 `asarUnpack`，防止 `better-sqlite3` 原生 `.node` 文件被打包进 asar 后无法加载：

  ```json
  "asarUnpack": ["**/*.node"]
  ```

## 2. SQLite 连接与迁移框架

- [x] 2.1 创建 `src/main/storage/db.ts`

  实现三个导出：
  - `initDatabase()`：使用 `app.getPath('userData')` 拼接 `deepseek-agent.db` 路径，以 `{ verbose }` 创建 better-sqlite3 连接，执行 `PRAGMA journal_mode = WAL` 和 `PRAGMA foreign_keys = ON`，存储单例
  - `getDb()`：返回已初始化的连接实例；未初始化时抛出明确错误
  - `closeDatabase()`：关闭连接并清除单例

  类型提示：`import Database from 'better-sqlite3'`，`type Database = Database.Database`

- [x] 2.2 创建 `src/main/storage/migration.ts`

  实现 `runMigrations()` 函数：
  1. 查询 `schema_version` 表获取当前最高 version（表不存在时返回 0）
  2. 从 `./migrations` 导入迁移数组，筛选 `version > currentVersion` 的项
  3. 按 version 升序逐条执行：`db.transaction(() => { migration.up(db); db.prepare('INSERT INTO schema_version ...').run(...) })`
  4. 若事务抛出异常，`console.error` 输出失败版本与原因并重新抛出

  迁移接口：
  ```ts
  export interface Migration {
    version: number
    up(db: Database.Database): void
  }
  ```

- [x] 2.3 创建 `src/main/storage/migrations/001_create_sessions.ts`

  ```ts
  export const migration: Migration = {
    version: 1,
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
          id         TEXT    PRIMARY KEY,
          title      TEXT    NOT NULL DEFAULT '新对话',
          model      TEXT    NOT NULL DEFAULT 'deepseek-chat',
          createdAt  INTEGER NOT NULL,
          updatedAt  INTEGER NOT NULL
        )
      `)
    }
  }
  ```

- [x] 2.4 创建 `src/main/storage/migrations/002_create_messages.ts`

  ```ts
  export const migration: Migration = {
    version: 2,
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS messages (
          id         TEXT    PRIMARY KEY,
          sessionId  TEXT    NOT NULL,
          role       TEXT    NOT NULL,
          content    TEXT    NOT NULL DEFAULT '',
          reasoning  TEXT,
          createdAt  INTEGER NOT NULL,
          FOREIGN KEY (sessionId) REFERENCES sessions(id) ON DELETE CASCADE
        )
      `)
      db.exec(`CREATE INDEX IF NOT EXISTS idx_messages_sessionId ON messages(sessionId)`)
    }
  }
  ```

- [x] 2.5 创建 `src/main/storage/migrations/index.ts`

  汇总所有迁移并按 version 排序后导出数组：
  ```ts
  import { migration as m001 } from './001_create_sessions'
  import { migration as m002 } from './002_create_messages'
  export const migrations: Migration[] = [m001, m002].sort((a, b) => a.version - b.version)
  ```

## 3. electron-store 设置封装

- [x] 3.1 创建 `src/main/storage/settings.ts`

  定义 `AppSettings` 接口（字段：`theme`、`language`、`model`、`temperature`、`maxTokens`、`workspacePath`）与默认值。

  创建 `electron-store` 实例并导出：
  - `getSetting<K extends keyof AppSettings>(key: K): AppSettings[K]`
  - `setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void`
  - `isValidKey(key: string): key is keyof AppSettings`（运行时类型守卫，供 IPC handler 使用）

## 4. 应用生命周期集成

- [x] 4.1 重构 `src/main/index.ts`

  在 `app.whenReady().then()` 回调内，`createWindow()` 之前插入：
  ```ts
  try {
    initDatabase()
    runMigrations()
  } catch (err) {
    console.error('[storage] 数据库初始化失败:', err)
    app.quit()
    return
  }
  ```

  在 `app.on('before-quit', ...)` 中调用 `closeDatabase()`。

- [x] 4.2 更新 `src/main/ipc/handlers/app.ts`

  移除内存 `const settingsStore = new Map` 声明。

  `settings:get` handler 改为：
  ```ts
  registerHandler('settings:get', (_e, { key }) => {
    const value = isValidKey(key) ? getSetting(key) : null
    return { value }
  })
  ```

  `settings:set` handler 改为：
  ```ts
  registerHandler('settings:set', (_e, { key, value }) => {
    if (!isValidKey(key)) return { success: false }
    setSetting(key, value as AppSettings[typeof key])
    return { success: true }
  })
  ```

## 5. 单元测试

- [x] 5.1 为 `src/main/storage/migration.ts` 编写单测

  使用 `better-sqlite3` 内存数据库（`:memory:`）：
  - 验证 `schema_version` 表可自动创建
  - 验证首次运行后所有迁移均记录到 `schema_version`
  - 验证二次运行 `runMigrations()` 不重复执行（幂等）
  - 验证迁移失败时数据库状态不变（事务回滚）

- [x] 5.2 为 `src/main/storage/db.ts` 编写单测

  - 验证 `initDatabase()` 后 `getDb()` 可调用
  - 验证 `closeDatabase()` 后 `getDb()` 抛出错误
  - 验证 WAL 模式已启用（`PRAGMA journal_mode` 返回 `wal`）

- [x] 5.3 为 `src/main/storage/settings.ts` 编写单测

  - 验证 `isValidKey('theme')` 为 true，`isValidKey('unknown')` 为 false
  - 验证 `getSetting` 返回默认值（theme → 'dark'）

## 6. 全量校验与冒烟

- [x] 6.1 运行完整质量闸门

  ```bash
  npm run lint
  npm run typecheck
  npm run test
  npm run build
  ```

  所有命令退出码为 0 才能继续。

- [x] 6.2 冒烟验证数据持久化

  1. `npm run dev` 启动应用
  2. 在 App.tsx 中点击「切换主题」
  3. 完全退出应用（`Cmd+Q`）
  4. 再次启动，确认主题切换状态被保留（`settings:get` 返回持久化后的值）
  5. 检查 userData 目录下 `deepseek-agent.db` 文件存在，无 `.db-wal` 残留（WAL checkpoint 正常）

## Workflow follow-up

- `openspec-apply-change sqlite-storage-layer` 开始实现
- `openspec-archive-change sqlite-storage-layer` 归档变更，同步 `local-storage` delta spec 至主规格
