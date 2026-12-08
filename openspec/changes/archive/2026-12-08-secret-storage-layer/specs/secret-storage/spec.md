# Spec Delta

## Purpose

约定 DeepSeekAgent 主进程对敏感密钥（首期 API Key）的加密存储、只写不回显取用与清除行为，以及配套的首启引导流程，确保密钥磁盘态恒为密文、明文不下发渲染进程。

## ADDED Requirements

### Requirement: API Key 加密后落盘

主进程 SHALL 使用 Electron `safeStorage` 对 API Key 加密后再持久化，磁盘存储的密钥内容 MUST 为密文，明文 MUST NOT 写入 electron-store、SQLite 或任何日志。加密结果 SHALL 存于 userData 目录下的 electron-store。

#### Scenario: 保存后磁盘为密文

- **WHEN** 用户通过 `secret:set-key` 写入 API Key
- **THEN** electron-store 对应字段存储的是加密后的字节（base64），用文本方式查看文件内容不含该 Key 明文

#### Scenario: 解密取回原文一致

- **WHEN** 主进程调用解密 API 读取已保存的 Key
- **THEN** 返回的明文字符串与当初写入时完全一致

---

### Requirement: 密钥只写不回显的 IPC 契约

系统 SHALL 仅提供 `secret:has-key`、`secret:set-key`、`secret:clear-key` 三个 IPC 通道管理 API Key，MUST NOT 定义任何向渲染进程返回密钥明文的通道。`secret:set-key` 请求携带明文 Key，`secret:has-key` 仅返回布尔存在性。

#### Scenario: 查询存在性不返回密钥

- **WHEN** 渲染进程调用 `secret:has-key`
- **THEN** 响应为 `{ hasKey: boolean }`，响应体不含任何密钥内容

#### Scenario: 契约中无明文读取通道

- **WHEN** 检查 `src/shared/ipc-contract.ts` 的 `IpcInvokeMap`
- **THEN** 不存在任何返回 API Key 明文的通道定义

#### Scenario: 清除后状态复位

- **WHEN** 调用 `secret:clear-key` 删除已保存的 Key
- **THEN** 随后 `secret:has-key` 返回 `{ hasKey: false }`

---

### Requirement: 加密不可用时拒绝降级明文

当 `safeStorage.isEncryptionAvailable()` 返回 false（如 Linux 无可用 keyring）时，系统 MUST 拒绝持久化 API Key 并返回明确失败状态，MUST NOT 将明文 Key 写入任何持久化介质。

#### Scenario: 加密不可用时写入失败

- **WHEN** `isEncryptionAvailable()` 为 false 且客户端调用 `secret:set-key`
- **THEN** 返回 `{ success: false }`，electron-store 中不产生任何密钥数据

#### Scenario: 引导页提示不可安全存储

- **WHEN** 加密能力不可用时进入 API Key 引导页
- **THEN** 界面展示「当前系统不支持安全存储密钥」的提示，不引导用户输入并保存明文 Key

---

### Requirement: 首启引导页按密钥存在性路由

应用启动完成（存储层初始化后）SHALL 查询密钥存在性；尚未配置 API Key 时渲染进程 SHALL 展示引导页收集并保存 Key，已配置时 SHALL 直接进入主功能界面；引导页保存成功后 SHALL 切换到主界面而无需重启。

#### Scenario: 首次启动无密钥进入引导

- **WHEN** 应用启动且 `secret:has-key` 返回 false
- **THEN** 渲染 API Key 输入引导页而非主功能界面

#### Scenario: 已配置直接进入主界面

- **WHEN** 应用启动且 `secret:has-key` 返回 true
- **THEN** 跳过引导页，直接渲染主功能界面

#### Scenario: 保存后即时切换无需重启

- **WHEN** 用户在引导页输入并成功保存 API Key
- **THEN** 界面切换到主功能页，无需重启应用

---

### Requirement: 明文密钥仅在必要时解密且不下发渲染进程

明文 API Key SHALL 仅由主进程在必要时刻即时解密获取，MUST NOT 长期驻留渲染进程，跨 IPC 传递 MUST NOT 携带明文 Key。渲染进程只能通过白名单 IPC 触发主进程行为，密钥原文不下发。

#### Scenario: 渲染进程全程零明文

- **WHEN** 渲染进程执行任意与密钥相关的 IPC 调用
- **THEN** 其收到的所有响应 payload 中均不含 API Key 明文
