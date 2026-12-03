# Spec Delta

## Purpose

为 DeepSeekAgent 主进程提供本地持久化基础设施，涵盖 SQLite 连接生命周期管理、可重入的版本化迁移框架，以及类型安全的 electron-store 设置封装，作为上层会话服务、Agent 服务与设置功能的共同依赖层。

## ADDED Requirements

### Requirement: SQLite 连接生命周期受控

主进程 SHALL 在应用就绪后（`app.whenReady` 完成后）建立唯一的 SQLite 连接，数据库文件 SHALL 存储于 Electron `userData` 目录下，连接 SHALL 启用 WAL 模式。应用退出前（`before-quit` 事件）SHALL 关闭连接并释放文件句柄。

#### Scenario: 应用正常启动后连接可用

- **WHEN** `app.whenReady` 完成且主窗口创建
- **THEN** 数据库连接已建立，上层业务模块调用数据库 API 时可正常读写

#### Scenario: 应用退出时连接关闭

- **WHEN** 应用收到 `before-quit` 事件
- **THEN** SQLite 连接已关闭，`.db`、`.db-wal`、`.db-shm` 文件句柄释放，进程无文件锁定残留

#### Scenario: 数据库文件路径使用 userData

- **WHEN** 应用在不同操作系统上运行
- **THEN** 数据库文件路径始终位于 `app.getPath('userData')` 目录内，与用户主目录隔离，不受工作区目录配置影响

---

### Requirement: 版本化迁移框架幂等可重入

系统 SHALL 维护 `schema_version` 元数据表追踪已执行的迁移版本号。应用启动时 SHALL 检测当前版本并仅执行高于当前版本的迁移脚本，每条迁移 SHALL 在事务内运行。迁移成功执行后 SHALL 更新 `schema_version`，失败时 SHALL 回滚该事务并阻止应用继续启动，同时向日志输出失败的版本号与原因。

#### Scenario: 首次启动执行全量迁移

- **WHEN** 数据库文件不存在或 `schema_version` 表为空
- **THEN** 系统从版本 0 开始，按序执行所有已注册迁移，完成后 `schema_version` 记录为最新版本号

#### Scenario: 重复启动不重复执行已完成的迁移

- **WHEN** 应用重启且所有迁移版本均已在 `schema_version` 中记录
- **THEN** 系统检测到无需执行任何迁移，直接完成启动，不对已有数据做任何变更

#### Scenario: 迁移失败时事务回滚并阻断启动

- **WHEN** 某条迁移脚本执行过程中抛出异常
- **THEN** 该迁移所在事务回滚，数据库保持迁移前的完整状态，应用不渲染主窗口，控制台日志输出失败版本与异常信息

---

### Requirement: 首批基础业务表结构就位

迁移框架建立后 SHALL 创建后续功能所需的基础业务表。`sessions` 表 SHALL 存储会话元数据（id、title、createdAt、updatedAt、model）；`messages` 表 SHALL 存储会话消息（id、sessionId、role、content、reasoning、createdAt），并对 `sessionId` 建立外键约束（级联删除）。两张表均使用 UUID 字符串作为主键。

#### Scenario: sessions 表基础字段可用

- **WHEN** 迁移完成后查询 `sessions` 表结构
- **THEN** 表包含 id（TEXT PRIMARY KEY）、title（TEXT NOT NULL）、model（TEXT）、createdAt（INTEGER NOT NULL）、updatedAt（INTEGER NOT NULL）字段

#### Scenario: messages 外键级联删除

- **WHEN** 删除一条 `sessions` 记录，且存在关联的 `messages` 记录
- **THEN** 所有 `sessionId` 匹配的消息记录自动删除，不产生孤儿数据

---

### Requirement: electron-store 设置持久化类型安全

系统 SHALL 使用 electron-store 封装一个类型安全的设置模块，所有可持久化的设置项 SHALL 在统一的 schema 接口中声明，读写操作 SHALL 通过该模块而非直接访问 store 实例。设置文件 SHALL 持久化于 Electron userData 目录。

#### Scenario: 设置项跨重启保留

- **WHEN** 用户通过 `settings:set` IPC 通道写入某设置项后重启应用
- **THEN** 通过 `settings:get` 读取该设置项可得到重启前保存的值

#### Scenario: 未知设置 key 返回 null

- **WHEN** 客户端请求一个 schema 中未定义的 key
- **THEN** `settings:get` 返回 `{ value: null }`，不抛出异常

#### Scenario: schema 类型约束阻止非法写入

- **WHEN** 开发者尝试向类型化设置模块写入与 schema 声明类型不符的值
- **THEN** TypeScript 编译期报错，不允许该操作通过 typecheck

---

### Requirement: 设置 IPC handler 切换至持久化实现

`settings:get` 和 `settings:set` IPC 通道的 handler SHALL 改为调用 electron-store 设置模块，M0.2 中的内存 Map 实现 SHALL 被移除。对外 IPC 接口的请求/响应格式 SHALL 保持不变，渲染进程无需修改调用代码。

#### Scenario: 渲染进程无需修改调用代码

- **WHEN** 渲染进程调用 `window.api.invoke('settings:set', { key: 'theme', value: 'light' })` 后应用重启
- **THEN** `window.api.invoke('settings:get', { key: 'theme' })` 返回 `{ value: 'light' }`，渲染进程调用方式与 M0.2 完全相同

#### Scenario: 内存 Map 代码已移除

- **WHEN** 检查 `src/main/ipc/handlers/app.ts` 文件内容
- **THEN** 不存在 `const settingsStore = new Map` 或任何内存临时存储逻辑，所有设置读写均委托给持久化模块
