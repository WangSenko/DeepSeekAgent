# Design

## Context

M0.1 已建立三端目录与安全 preload 桥接，当前 IPC 层状态：`src/shared/ipc-contract.ts` 仅有一个 `IPC_CHANNELS.PING` 常量和空壳 `PingResponse` 类型；preload 手写暴露 `ping()` 方法；主进程直接 `ipcMain.handle`。后续 M1~M4 将新增数十个通道（chat、agent、kb、mcp、settings），需要一套可扩展的类型安全基础设施。动机见 proposal.md — Why，行为契约见 specs/ipc-contract/spec.md。

## Goals / Non-Goals

**Goals:**
- 建立单一通道契约定义源（TypeScript interface Map），编译期保证三端通道名与 payload 类型一致。
- 提供 typed invoke（renderer→main 请求-响应）与 typed event（main→renderer 推送）两种通信模式。
- 保持 `window.api` 命名空间不变，新增 `invoke` / `on` / `off` 方法。
- 零新运行时依赖，仅利用 TypeScript 类型系统 + Electron 内置 IPC。
- 提供首批示例通道验证 e2e 类型安全。

**Non-Goals:**
- 不实现具体业务通道（chat:send、agent:event 等属 M1/M2）。
- 不做运行时 payload 校验（如 zod）—— 本变更仅保证编译期类型安全，运行时校验可在后续变更中叠加。
- 不改变 app-shell 的外部可观测行为（窗口、安全策略、dev/build 脚本不变）。

## Decisions

- **通道契约用 TypeScript interface + mapped type 定义，而非 enum 或 const object。**
  - 理由：interface 支持 declaration merging，后续各模块可在各自文件中扩展通道定义而不修改中心文件；mapped type 可从 interface 自动派生 invoke/handler 的函数签名。
  - 备选：const object + as const（M0.1 当前方案）。放弃，因为无法表达请求/响应类型映射，且每增通道需修改同一文件。
  - 实现形态：`IpcInvokeMap`（请求-响应通道）和 `IpcEventMap`（推送通道）两个 interface，key 为通道名，value 为 `{ request: T; response: R }` 或 `{ payload: P }`。

- **preload 暴露泛型 invoke / on / off，而非逐通道手写方法。**
  - 理由：通道数量将增长到数十个，逐方法暴露维护成本高且易遗漏；泛型方法一次实现、所有通道自动可用。
  - 备选：保留 M0.1 的逐方法模式 + code-gen。放弃，code-gen 增加构建复杂度且与「零依赖」目标冲突。
  - 安全保证：invoke/on 的通道参数受 TypeScript 联合类型约束为契约中已声明的通道，渲染进程无法调用未注册通道（编译期拦截）。运行时 preload 仍仅转发到 ipcRenderer.invoke / ipcRenderer.on，不暴露原始 ipcRenderer。

- **事件推送用 webContents.send + renderer 侧 ipcRenderer.on 封装。**
  - 理由：Electron 原生支持 main→renderer 的 send/on 模式；封装层只需在 preload 中包装订阅/取消订阅逻辑。
  - 订阅管理：`window.api.on(channel, callback)` 返回 unsubscribe 函数，内部维护 listener 引用以支持 `off`。

- **主进程 handler 注册用 typed wrapper 函数 `registerHandler`。**
  - 理由：包装 `ipcMain.handle`，通过泛型约束 handler 的参数和返回值类型；集中注册便于后续叠加日志、错误处理中间件。
  - 位置：`src/main/ipc/registry.ts`，所有 handler 在 `src/main/ipc/handlers/` 按域拆分注册。

- **示例通道选择 `settings:get` / `settings:set` + `app:status` 事件。**
  - 理由：settings 是最简单的 request-response 场景（M0.4 会真正接入 electron-store），app:status 验证事件推送链路。保留 `app:ping` 向后兼容。

## Risks / Trade-offs

- [泛型 invoke 的 DX 略逊于逐方法暴露（IDE 提示需先输入通道名才能推断 payload 类型）] → 可接受；通道名本身有自动补全，选中后 payload 类型立即推断。后续可按需叠加 per-channel 快捷方法。
- [interface declaration merging 可能导致通道定义分散、不易全局审视] → 约定：所有通道定义集中在 `src/shared/ipc-contract.ts`，不按模块分散。后续通道增多时可拆为 `ipc-contract/chat.ts` 等子文件再 re-export。
- [编译期类型安全不保证运行时 payload 正确（如 JSON 序列化后结构变化）] → 本变更接受此风险；后续可叠加 zod runtime validation 中间件。
- [事件推送无内置背压/缓冲] → Electron webContents.send 本身是 fire-and-forget；高频事件场景（流式 token）需在 M1 设计节流/批量策略。

## Migration Plan

渐进式重构，无破坏性变更：
1. 新建 `src/shared/ipc-contract.ts`（覆盖旧文件），定义 `IpcInvokeMap` + `IpcEventMap`。
2. 新建 `src/main/ipc/registry.ts` + `src/main/ipc/emitter.ts`。
3. 重构 `src/preload/index.ts`：保留 `ping()` 快捷方法，新增 `invoke` / `on` / `off`。
4. 更新 `src/preload/index.d.ts` 类型声明。
5. 重构 `src/main/index.ts`：用 `registerHandler` 替代直接 `ipcMain.handle`。
6. 新增示例 handler（settings:get/set）和事件演示。
7. 更新渲染进程 App.tsx 验证 e2e。

回滚策略：本变更修改的文件均为 M0.1 产出的脚手架代码，git revert 即可恢复。
