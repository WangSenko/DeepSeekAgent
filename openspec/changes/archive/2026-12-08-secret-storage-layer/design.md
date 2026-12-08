# Design

## Context

M0.3 已交付 `local-storage`：electron-store 8.x 封装（`settings.ts`）与 SQLite 连接/迁移框架。M0.4 要在其上叠加**密钥安全存储**，作为 M1.1 DeepSeek Client 消费 API Key 的前置。约束：渲染进程零信任（PLAN 4.7）、Key 磁盘态必须密文、只写不回显。目标平台 macOS（Keychain）/ Windows（DPAPI），Linux 无 keyring 时须安全降级。

## Goals / Non-Goals

- **Goals**：safeStorage 加密封装；只写不回显 IPC 契约；首启引导路由；加密不可用时拒绝明文落盘。
- **Non-Goals**：真正调用 DeepSeek 消费 Key（M1.1）；MCP env 多密钥管理（M4.4）；密钥轮换、云同步。

## Decisions

### D1：使用 Electron 内置 `safeStorage`，不引入三方加密库
`safeStorage.encryptString/decryptString` 直接对接系统级密钥（macOS Keychain / Windows DPAPI），密钥主材由 OS 保管、不落应用目录。符合 PLAN 2.1 选型与 4.7 安全清单，零新增依赖。
- 备选：`keytar` / 自管对称密钥 —— 增依赖且密钥主材仍需落盘，安全模型更弱，弃用。

### D2：密文载体用独立的 electron-store 实例（secrets store）
新建 `new Store({ name: 'secrets' })`，与 `settings` 分离，避免密钥与普通设置混存于同一文件。存 `encryptString` 返回的 `Buffer` 经 `toString('base64')` 的字符串。key 名固定 `apiKey`。
- 理由：隔离关注点，未来 clear/轮换只动 secrets 文件；base64 规避 JSON 无法存 Buffer 的问题。

### D3：`secrets.ts` 对外 API 划分主进程内部 vs IPC 可触发
- `hasApiKey(): boolean`、`setApiKey(plain: string): boolean`、`clearApiKey(): void` —— 供 IPC handler 调用。
- `getApiKey(): string | null`（即时解密、返回明文）—— **仅主进程内部导出**，预留给 M1.1 DeepSeek Client；MUST NOT 经任何 IPC 通道暴露给渲染进程。

### D4：加密不可用时硬失败，绝不降级明文
`setApiKey` 首行判 `safeStorage.isEncryptionAvailable()`；false 时直接返回 false，不写入任何数据。引导 UI 据 `has-key`/写回结果提示「当前系统不支持安全存储密钥」，而非把明文塞进 store。
- 理由：降级明文会直接违反 4.7，宁可阻断功能。

### D5：IPC 契约只增 3 个只写/存在性通道
在 `IpcInvokeMap` 扩展：
```
'secret:has-key':   { request: void;                 response: { hasKey: boolean } }
'secret:set-key':   { request: { apiKey: string };   response: { success: boolean } }
'secret:clear-key': { request: void;                 response: { success: boolean } }
```
无 `secret:get-key`。preload 泛型 `invoke` 自动覆盖，`index.d.ts` 无需改。新建 `handlers/secret.ts` 用 `registerHandler` 注册，在 `main/index.ts` 装配。

### D6：首启路由在渲染进程用 `has-key` 异步判定
`App.tsx` 初始化 `useEffect` 调 `secret:has-key`：false → 渲染 `<ApiKeySetup/>`（输入框 + 保存按钮，保存成功 `setHasKey(true)` 切主界面）；true → 渲染现有主界面。加密不可用时引导页展示降级提示。

### D7：测试通过 mock `electron.safeStorage` 覆盖三态
Vitest environment:node 无系统 keyring，需 `vi.mock('electron', ...)` 提供可控的 `safeStorage`（available / unavailable、encrypt/decrypt 往返），覆盖：加密往返、不可用拒绝、clear 复位。`ApiKeySetup` 属 renderer，可用现有 lint+typecheck:web 覆盖类型正确性。

## Risks / Trade-offs

- **R1 平台差异**：Linux 无 keyring 时功能不可用 → 已用 D4 硬失败 + UI 提示兜底，不牺牲安全。
- **R2 safeStorage 时机**：`isEncryptionAvailable` 须在 app ready 后调用 → 依赖 M0.3 已有的 `whenReady` 后初始化顺序，secrets 模块在 handler 装配前不可被调用。
- **Trade-off**：明文 `getApiKey()` 驻留主进程内存窗口 —— 仅在 M1 请求期短暂存在，可接受；不缓存明文。

## Migration Plan

纯新增能力，无既有数据迁移。老用户首次升级后因无 Key 会走引导页，属预期。回滚只需移除 `handlers/secret.ts` 装配与新增通道，secrets store 文件残留无害。

## Open Questions

- 掩码显示格式（末 4 位 vs 全遮罩）留待 M1.5 设置页细化，本变更仅保证不回显原文。
