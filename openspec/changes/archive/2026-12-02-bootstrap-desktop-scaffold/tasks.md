# Tasks

## 1. 脚手架与目录结构

- [x] 1.1 用 electron-vite 官方 React + TS 模板初始化工程，建立 `src/main`、`src/preload`、`src/renderer`、`src/shared` 四端目录；验证：目录结构与计划书第六章一致，`npm run dev` 能弹出默认窗口
- [x] 1.2 建立 `src/shared/ipc-contract.ts` 占位契约（通道名常量 + payload 类型骨架），并在三端 tsconfig 中配置可共享引用；验证：`npm run typecheck` 通过，shared 类型能在 main/preload/renderer 中被 import
- [x] 1.3 添加 `.gitignore`（node_modules、dist、out、日志等）与 package.json 基础元信息（name、appId 占位、scripts）；验证：`git status` 不再显示构建产物，`npm run` 能列出全部脚本

## 2. 主进程与安全窗口

- [x] 2.1 实现 `src/main/index.ts`：应用就绪后创建主窗口，dev 加载 `ELECTRON_RENDERER_URL`、生产加载打包后 index.html；窗口创建时设置 `contextIsolation:true`、`nodeIntegration:false`、`sandbox:true`；验证：`npm run dev` 弹窗显示占位首页，关闭窗口进程退出无残留
- [x] 2.2 处理窗口生命周期（全部窗口关闭时退出、macOS dock 点击重建等基础行为）；验证：手动关闭/重开行为符合预期

## 3. preload 白名单桥接

- [x] 3.1 实现 `src/preload/index.ts`：仅经 contextBridge 暴露命名空间对象 `window.api`，内含至少一个占位方法（如 `ping`）转发到主进程 handler；不暴露通用 ipcRenderer；验证：渲染进程调用 `window.api.ping()` 得到主进程返回，且 `window.require` / 原始 `ipcRenderer` 在渲染进程不可见
- [x] 3.2 主进程注册对应占位 IPC handler，payload 类型引用 shared 契约；验证：`npm run typecheck` 通过，调用往返类型一致

## 4. 渲染进程 UI 基座

- [x] 4.1 搭建 React 19 + Less 占位首页（展示应用名与 `window.api` 可用性提示）；验证：`npm run dev` 页面正确渲染，Less 样式生效
- [x] 4.2 建立 Zustand store 目录约定（`src/renderer/src/stores/`）与一个示例 store；验证：示例 store 可被组件读取，`npm run typecheck` 通过

## 5. 质量校验闸门

- [x] 5.1 配置 ESLint + Prettier，`npm run lint` 覆盖三端源码；验证：故意引入一处违规时 `npm run lint` 以非 0 退出，修复后退出码 0
- [x] 5.2 配置 Vitest，为一个纯函数（如 shared 中的工具或示例 store）写首个单测；验证：`npm run test` 通过，覆盖率报告可生成
- [x] 5.3 配置 `npm run typecheck`（三端 tsc --noEmit）与 `npm run build`（electron-vite build）；验证：两条命令均以退出码 0 结束，build 产物生成成功

## 6. 集成验证

- [x] 6.1 全量校验跑通：依次执行 `npm run lint`、`npm run typecheck`、`npm run test`、`npm run build` 均退出码 0；验证：对照 M0.1 验收标准逐条核对
- [x] 6.2 冒烟：`npm run dev` 启动→弹窗→渲染进程调用 `window.api.ping()` 得到回传→关闭窗口进程退出；验证：手动走查全部通过，记录到变更说明

## Workflow follow-up

- 变更实现完成并通过项目评审要求后，执行 `/openspec-archive-change` 归档，delta spec 合并进 `openspec/specs/app-shell/spec.md`。
- 归档后运行 `openspec list --specs` 确认 `app-shell` 已成为主规格的一部分。
