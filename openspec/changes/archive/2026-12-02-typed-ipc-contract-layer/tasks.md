# Tasks

## 1. 契约类型系统

- [x] 1.1 重写 `src/shared/ipc-contract.ts`：定义 `IpcInvokeMap` interface（key=通道名, value=`{ request: T; response: R }`）和 `IpcEventMap` interface（key=通道名, value=`{ payload: P }`）；注册首批通道 `app:ping`、`settings:get`、`settings:set`（invoke）和 `app:status`（event）；导出辅助类型 `InvokeChannel`、`EventChannel`、`InvokeRequest<C>`、`InvokeResponse<C>`、`EventPayload<C>`；验证：`npm run typecheck` 通过，辅助类型可被三端 import
- [x] 1.2 为契约类型编写单测 `src/shared/ipc-contract.test.ts`：验证类型导出存在（编译期）+ 通道名常量值正确（运行时）；验证：`npm run test` 通过

## 2. 主进程 typed handler 注册

- [x] 2.1 创建 `src/main/ipc/registry.ts`：实现 `registerHandler<C extends InvokeChannel>(channel: C, handler: (event: IpcMainInvokeEvent, payload: InvokeRequest<C>) => InvokeResponse<C> | Promise<InvokeResponse<C>>): void`，内部包装 `ipcMain.handle`；验证：`npm run typecheck` 通过
- [x] 2.2 创建 `src/main/ipc/handlers/app.ts`：用 `registerHandler` 注册 `app:ping` 和 `settings:get` / `settings:set`（settings 暂用内存 Map 模拟）；验证：`npm run typecheck` 通过
- [x] 2.3 重构 `src/main/index.ts`：移除直接 `ipcMain.handle` 调用，改为 import 并执行 handler 注册模块；验证：`npm run typecheck` 通过，`npm run build` 通过

## 3. 主进程事件推送

- [x] 3.1 创建 `src/main/ipc/emitter.ts`：实现 `emitToRenderer<C extends EventChannel>(channel: C, payload: EventPayload<C>): void`，内部遍历 `BrowserWindow.getAllWindows()` 调用 `webContents.send`；验证：`npm run typecheck` 通过
- [x] 3.2 在 `src/main/ipc/handlers/app.ts` 中添加示例：`app:ping` handler 执行后通过 `emitToRenderer('app:status', ...)` 推送一条状态事件；验证：`npm run typecheck` 通过

## 4. preload 泛型桥接

- [x] 4.1 重构 `src/preload/index.ts`：新增 `invoke<C extends InvokeChannel>(channel: C, payload: InvokeRequest<C>): Promise<InvokeResponse<C>>`（包装 `ipcRenderer.invoke`）；新增 `on<C extends EventChannel>(channel: C, callback: (payload: EventPayload<C>) => void): () => void`（包装 `ipcRenderer.on`，返回 unsubscribe）；新增 `off<C extends EventChannel>(channel: C, callback: ...): void`；保留 `ping()` 快捷方法向后兼容；验证：`npm run typecheck` 通过
- [x] 4.2 更新 `src/preload/index.d.ts`：声明 `window.api` 包含 `invoke`、`on`、`off`、`ping` 四个方法，类型引用 shared 契约；验证：`npm run typecheck` 通过，渲染进程中 `window.api.invoke` 有完整类型推断

## 5. 渲染进程集成验证

- [x] 5.1 创建 `src/renderer/src/hooks/useIpcEvent.ts`：封装 `window.api.on` 为 React Hook（mount 时订阅、unmount 时取消），泛型约束通道与 payload 类型；验证：`npm run typecheck` 通过
- [x] 5.2 更新 `src/renderer/src/App.tsx`：使用 `window.api.invoke('settings:get', ...)` 获取设置、使用 `useIpcEvent('app:status', ...)` 订阅状态事件并展示；保留原 ping 展示；验证：`npm run typecheck` 通过，`npm run build` 通过

## 6. 质量校验与集成验证

- [x] 6.1 为 `registerHandler` 和 `emitToRenderer` 编写单测（mock ipcMain/BrowserWindow）；验证：`npm run test` 通过
- [x] 6.2 全量校验：依次执行 `npm run lint`、`npm run typecheck`、`npm run test`、`npm run build` 均退出码 0；验证：对照 M0.2 验收标准逐条核对
- [x] 6.3 冒烟：`npm run dev` 启动→渲染进程 invoke `settings:get` 得到返回→主进程推送 `app:status` 事件→渲染进程收到并展示；验证：手动走查通过

## Workflow follow-up

- 变更实现完成并通过项目评审要求后，执行 `/openspec-archive-change` 归档，delta spec 合并进 `openspec/specs/ipc-contract/spec.md`。
- 归档后运行 `openspec list --specs` 确认 `ipc-contract` 已成为主规格的一部分。
