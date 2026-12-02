# BACKLOG — 后续可扩展项

> 本文件记录开发过程中发现的、**当前不在需求范围内但值得后续迭代**的可扩展项。
> 项目主体完工后统一回顾，再决定是否立项迭代（届时按 AGENTS.md 走 OpenSpec 流程）。
> 记录原则：说明现状、为什么暂缓、以及未来实现的最小改动路径，避免遗忘上下文。

---

## B-001 主题切换仅有文本/IPC 联动，未落地真实视觉样式

- **状态**：待评估（Deferred）
- **发现位置**：`src/renderer/src/App.tsx` `toggleTheme`（约 L35-L39）
- **优先级**：低（属体验增强，非功能阻塞）

### 现状

当前「切换主题」按钮只完成了 IPC 契约层的联调 demo，**没有真正的视觉切换**：

1. `window.api.invoke('settings:set', ...)` 把主题值存进主进程 `src/main/ipc/handlers/app.ts` 的**内存 Map**（注释已标注 M0.4 才替换为 electron-store，故当前无持久化，重启即丢）。
2. `setTheme(newTheme)` 只更新页面上「当前主题：dark/light」这行**文字**。
3. 主题值未写入 `document.documentElement` 的 `data-theme` 属性，也未作为 className 挂到容器。
4. `src/renderer/src/assets/main.less` 只在 `:root` 定义了**一套深色变量**，没有 light 主题的变量覆盖分支。

结论：该代码定位是验证「渲染进程 → preload 白名单 → 主进程 handler」类型安全链路，主题只是测试载体，视觉切换从一开始就不在需求范围内。

### 未来最小实现路径

1. **main.less**：`:root` 保留深色变量，新增 `[data-theme='light'] { --bg-primary: ...; --bg-card: ...; ... }` 一套浅色变量。
2. **App.tsx**：用 `useEffect` 监听 `theme`，统一执行 `document.documentElement.setAttribute('data-theme', theme)`；`loadSettings` 初始化时也应用一次。
3. **可选持久化**：主进程 `settings:set` / `settings:get` handler 换成 electron-store，使主题跨重启保留。

### 暂缓原因

属体验增强项，不阻塞当前脚手架与 IPC 契约层的核心目标；且持久化依赖 M0.4 的 electron-store 引入，一并处理更合理。
