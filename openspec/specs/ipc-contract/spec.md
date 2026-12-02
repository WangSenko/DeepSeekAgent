# ipc-contract Specification

## Purpose

提供类型安全的 IPC 契约基础设施，使主进程与渲染进程之间的所有通信（请求-响应、事件推送）在编译期即保证通道名与 payload 类型三端一致，消除运行时类型漂移风险。

## Requirements

### Requirement: 通道契约集中定义

所有 IPC 通道的名称、请求 payload 类型、响应 payload 类型 SHALL 在 shared 层单一文件中集中定义，三端（main / preload / renderer）MUST 引用同一定义源，不得各自硬编码通道名或独立声明 payload 类型。

#### Scenario: 新增通道只需修改一处

- **WHEN** 开发者需要增加一个新的 IPC 通道
- **THEN** 仅需在 shared 契约文件中添加通道定义，三端代码即可通过类型推断获得该通道的完整类型信息

#### Scenario: 通道名拼写错误被编译期拦截

- **WHEN** 开发者在任意端使用了契约中不存在的通道名
- **THEN** TypeScript 编译报错，阻止代码通过 typecheck

### Requirement: 渲染进程类型安全调用

渲染进程通过 preload 暴露的 invoke 接口调用主进程时，SHALL 获得完整的请求参数类型约束和响应类型推断，无需手动类型断言。

#### Scenario: invoke 调用参数类型自动约束

- **WHEN** 渲染进程调用 `window.api.invoke('settings:get', payload)` 且 payload 类型不符合契约定义
- **THEN** TypeScript 编译报错，指出参数类型不匹配

#### Scenario: invoke 返回值类型自动推断

- **WHEN** 渲染进程调用 `const result = await window.api.invoke('settings:get', validPayload)`
- **THEN** `result` 的类型自动推断为契约中定义的响应类型，无需额外标注

### Requirement: 主进程类型安全注册

主进程注册 IPC handler 时，SHALL 自动约束 handler 函数的参数类型为契约定义的请求类型、返回值类型为契约定义的响应类型。

#### Scenario: handler 参数和返回值受契约约束

- **WHEN** 主进程使用 `registerHandler('settings:get', handler)` 注册处理器且 handler 的返回值类型与契约不一致
- **THEN** TypeScript 编译报错，指出返回值类型不匹配

### Requirement: 主进程向渲染进程推送类型安全事件

主进程 SHALL 能通过事件推送通道向渲染进程发送结构化事件，渲染进程 SHALL 能订阅指定通道并接收到类型安全的事件 payload。

#### Scenario: 渲染进程订阅事件并收到推送

- **WHEN** 渲染进程通过 `window.api.on('app:status', callback)` 订阅事件通道
- **AND** 主进程通过 `emitToRenderer('app:status', payload)` 推送事件
- **THEN** callback 被调用且参数类型为契约定义的 payload 类型

#### Scenario: 取消订阅后不再收到事件

- **WHEN** 渲染进程取消对某事件通道的订阅
- **AND** 主进程再次推送该通道事件
- **THEN** 原 callback 不再被调用

### Requirement: 契约层零运行时依赖

IPC 契约层 SHALL 仅依赖 Electron 内置的 ipcMain/ipcRenderer 和 TypeScript 类型系统，MUST NOT 引入额外的第三方运行时依赖。

#### Scenario: 安装后无新增 node_modules 包

- **WHEN** 契约层代码全部就绪后执行 `npm install`
- **THEN** `package.json` 的 dependencies 和 devDependencies 无新增条目（与 M0.1 结束时一致）
