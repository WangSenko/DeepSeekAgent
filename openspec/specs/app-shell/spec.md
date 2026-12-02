# app-shell Specification

## Purpose

定义 DeepSeekAgent 桌面应用的运行骨架：应用启动后创建主窗口、以安全隔离的渲染进程加载 UI、通过 preload 白名单桥接主进程，并对外提供统一的开发、构建与质量校验入口。它是承载后续所有功能能力的最小可运行外壳。

## Requirements

### Requirement: 应用启动并展示主窗口

应用启动后 SHALL 创建一个主窗口并加载渲染进程 UI，用户能看到应用界面。

#### Scenario: 正常启动

- **WHEN** 用户在开发模式下执行启动命令
- **THEN** 应用弹出一个主窗口，窗口内渲染出占位首页内容

#### Scenario: 窗口关闭后退出

- **WHEN** 用户关闭主窗口
- **THEN** 应用进程正常退出，无残留孤儿进程

### Requirement: 渲染进程以安全隔离模式运行

渲染进程 SHALL 在开启上下文隔离、禁用 Node 集成、启用沙箱的模式下运行，不直接持有 Node.js 或系统级能力。

#### Scenario: 渲染进程无法直接访问 Node API

- **WHEN** 渲染进程代码尝试直接调用 Node.js 原生模块或 `require`
- **THEN** 该调用不可用，渲染进程只能通过 preload 暴露的白名单接口与主进程通信

### Requirement: preload 通过白名单桥接主进程

preload 脚本 SHALL 仅通过 contextBridge 暴露契约内定义的窄接口，MUST NOT 暴露通用 IPC 或原始 Node 能力。

#### Scenario: 渲染进程调用已暴露的桥接接口

- **WHEN** 渲染进程调用 preload 暴露的某个白名单方法
- **THEN** 该调用被转发至主进程对应处理逻辑，并返回契约定义的结果

#### Scenario: 契约外能力不可达

- **WHEN** 渲染进程尝试访问未在契约中声明的能力
- **THEN** 该能力对渲染进程不可见，调用不生效

### Requirement: 统一的开发与质量校验入口

项目 SHALL 提供统一的脚本入口用于开发运行、构建、代码检查、类型检查与单元测试，且这些校验命令 MUST 能在本地与后续 CI 环境中以退出码判定成败。

#### Scenario: 全量校验通过

- **WHEN** 开发者依次执行 lint、typecheck、test、build 命令
- **THEN** 四条命令均以退出码 0 结束，产物构建成功

#### Scenario: 校验失败可被门禁捕获

- **WHEN** 代码存在类型错误、lint 违规或测试失败
- **THEN** 对应命令以非 0 退出码结束并输出可定位的错误信息
