# Tasks

## 1. 契约层扩展（shared）

- [x] 1.1 在 `src/shared/ipc-contract.ts` 的 `IpcInvokeMap` 新增 `secret:has-key`、`secret:set-key`、`secret:clear-key` 三个通道类型（request/response 对齐 design D5），确认不新增任何返回明文 Key 的通道
- [x] 1.2 在 `src/shared/ipc-contract.test.ts` 补充三通道 `InvokeRequest`/`InvokeResponse` 的类型断言用例

## 2. 主进程密钥模块（main/storage/secrets）

- [x] 2.1 确认无需新增三方依赖（`safeStorage` 为 Electron 内置、`electron-store@8.x` 已装），如需则补装
- [x] 2.2 创建 `src/main/storage/secrets.ts`：独立 `Store({ name: 'secrets' })`；实现 `hasApiKey()`、`setApiKey(plain)`（先判 `isEncryptionAvailable()`，false 直接返回 false 不落盘；true 则 `encryptString` → base64 存 `apiKey`）、`clearApiKey()`、`getApiKey()`（即时解密返回明文，仅主进程内部导出）
- [x] 2.3 创建 `src/main/ipc/handlers/secret.ts`：用 `registerHandler` 注册 `secret:has-key` / `secret:set-key` / `secret:clear-key`，分别委托 secrets 模块，`set-key` 返回 `{ success }`
- [x] 2.4 在 `src/main/index.ts` 的 `whenReady` 内（handler 装配处）调用 `registerSecretHandlers()`

## 3. 渲染进程首启引导（renderer）

- [x] 3.1 创建 `src/renderer/src/components/ApiKeySetup.tsx`：密钥输入框 + 保存按钮，调用 `invoke('secret:set-key', { apiKey })`；保存成功回调切换主界面；`success:false` 时展示「当前系统不支持安全存储密钥」提示；输入框 `type="password"` 不回显
- [x] 3.2 修改 `src/renderer/src/App.tsx`：初始化 `useEffect` 调 `invoke('secret:has-key')`，`hasKey===false` 渲染 `<ApiKeySetup/>`，`true` 渲染现有主界面；保存成功后本地状态切主界面（无需重启）
- [x] 3.3 在 `src/renderer/src/assets/main.less` 补引导页基础样式（居中卡片、输入框、按钮）

## 4. 单元测试

- [x] 4.1 创建 `src/main/storage/secrets.test.ts`：`vi.mock('electron')` 提供可控 `safeStorage`（可用/不可用两态 + encrypt/decrypt 往返），覆盖①加密往返取回原文一致②不可用时 `setApiKey` 返回 false 且不写 store③`clearApiKey` 后 `hasApiKey` 为 false

## 5. 校验与冒烟

- [x] 5.1 运行全量校验：`lint` + `typecheck:node` + `typecheck:web` + `test` + `build` 全绿（以实际退出码为准）
- [x] 5.2 冒烟：`electron-vite dev` 启动，验证首启引导页出现 → 输入 Key 保存 → 重启后直接进入主界面（不再出现引导页）→ 检查 userData 下 `secrets.json` 中 `apiKey` 为密文（base64，无明文）
