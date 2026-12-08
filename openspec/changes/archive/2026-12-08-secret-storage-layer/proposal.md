# Proposal

## Why

M1 的 DeepSeek 对话能力必须先持有 API Key，而当前项目没有任何密钥管理模块，Key 一旦引入若明文存储将直接违反 PLAN 4.7 安全底线（API Key 磁盘态必须为密文）。safeStorage 提供系统级加密（macOS Keychain / Windows DPAPI），是 M1 落地的硬前置，也是 M0 奠基的最后一块安全拼图。

## What Changes

- 新增 `secret-storage` 能力：主进程用 Electron `safeStorage` 对 API Key 加解密，密文落 electron-store，明文仅在请求期间驻留内存。
- 新增 3 个 IPC 通道：`secret:has-key`（查询是否已配置）、`secret:set-key`（写入，只写不回显）、`secret:clear-key`（删除）。契约层**不提供**返回明文 Key 的通道，渲染进程无法读取密钥原文。
- 新增首启 API Key 引导页：应用启动时检测 `has-key`，未配置则展示引导 UI 收集 Key 并加密落盘；已配置则正常进入主界面，设置页仅显示掩码。
- 加密不可用时（如 Linux 无 keyring / safeStorage 返回 `isEncryptionAvailable() === false`）降级为拒绝存储并提示，而非明文落盘。
- 范围边界（本变更**不含**）：真正调用 DeepSeek API 消费 Key 属 M1.1；MCP Server env 密钥加密复用本模块，属 M4.4；密钥轮换 / 多 provider 各存一份 Key 属后续。

## Capabilities

### New Capabilities
- `secret-storage`: 覆盖主进程 API Key 的加密存储、解密取用、存在性查询、清除，以及配套的只写不回显 IPC 契约与首启引导行为。

### Modified Capabilities
<!-- 无：新增通道遵循既有 ipc-contract 主规格的「集中定义、三端共享」机制，不改变其需求。 -->

## Impact

- **新增代码**：`src/main/storage/secrets.ts`（safeStorage 封装）、`src/main/ipc/handlers/secret.ts`（3 个 handler）、`src/renderer/src/components/ApiKeySetup.tsx`（首启引导页）。
- **修改代码**：`src/shared/ipc-contract.ts`（新增 3 个 invoke 通道）、`src/main/index.ts`（装配 secret handler + 启动期解密可用性检测）、`src/renderer/src/App.tsx`（启动时按 `has-key` 决定渲染引导页或主界面）。
- **依赖**：复用 Electron 内置 `safeStorage`（无新增三方包）；密文载体复用已引入的 `electron-store@8.x`。
- **安全**：落实 PLAN 4.1「API Key 管理」与 4.7 安全清单；preload 白名单需放行新通道，仍不暴露通用 IPC。
- **测试**：`secrets.ts` 需 mock `safeStorage`（测试环境无系统 keyring）覆盖加密/解密/降级路径。
