# Proposal

## Why

M0.1 脚手架仅放置了一个占位 `ping` 通道来验证 IPC 链路，但后续所有功能（对话、Agent、RAG、MCP、设置）都依赖主进程与渲染进程之间大量通道的类型安全通信。如果没有统一的契约层，各端手写通道名和 payload 类型极易漂移、运行时才发现不匹配，且无法支持主进程向渲染进程推送事件流（Agent 运行轨迹、流式 token）。M0.2 需在功能开发之前把这套基础设施建好。

## What Changes

- 建立完整的 IPC 契约类型系统：以 TypeScript 泛型 Map 定义所有通道的请求/响应类型，编译期保证三端一致。
- 实现 typed invoke 封装（renderer 侧）：渲染进程通过 `window.api.invoke(channel, payload)` 获得完整类型推断与自动补全，无需手写类型断言。
- 实现 typed handler 注册（main 侧）：主进程通过 `registerHandler(channel, handler)` 注册处理器，handler 参数和返回值自动约束为契约定义的类型。
- 实现 typed event 推送（main → renderer）：主进程可通过 `emitToRenderer(channel, payload)` 向渲染进程推送事件，渲染进程通过 `window.api.on(channel, callback)` 订阅，类型端到端安全。
- 定义首批示例通道（`app:ping`、`settings:get`、`settings:set`）验证契约层 e2e 可用。
- 重构 preload：从手写逐方法暴露改为基于契约 Map 自动生成白名单 API，保持 `window.api` 命名空间不变。

## Capabilities

### New Capabilities
- `ipc-contract`: 类型安全的 IPC 契约基础设施——覆盖通道定义、请求-响应 invoke、主进程事件推送、三端编译期类型一致性保证。这是所有后续功能模块（对话、Agent、RAG、MCP、设置）与主进程通信的唯一基座。

### Modified Capabilities
<!-- app-shell 的 "preload 通过白名单桥接主进程" 要求不变（仍然只暴露契约内接口），本次只是升级其内部实现机制，不改变外部可观测行为，因此不构成 spec 级修改。 -->

## Impact

- **重构文件**：`src/shared/ipc-contract.ts`（从占位升级为完整类型系统）、`src/preload/index.ts`（自动白名单生成）、`src/preload/index.d.ts`（类型声明升级）、`src/main/index.ts`（handler 注册方式升级）。
- **新增文件**：`src/shared/ipc-types.ts`（通道 Map 与辅助类型）、`src/main/ipc/registry.ts`（typed handler 注册器）、`src/main/ipc/emitter.ts`（事件推送）、`src/renderer/src/hooks/useIpcEvent.ts`（事件订阅 Hook）。
- **新增依赖**：无（纯 TypeScript 类型系统实现，零运行时依赖）。
- **验收影响**：`npm run typecheck` 通过且三端通道类型一致；示例通道 `settings:get/set` e2e 打通；渲染进程订阅主进程推送事件可收到。
- **向后兼容**：`window.api.ping()` 行为保留，原有 app-shell 验收标准不受影响。
