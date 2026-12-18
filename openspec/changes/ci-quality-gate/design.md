# Design

## Context

见 `proposal.md - Why`。当前项目已有完整的本地校验脚本（`lint` / `typecheck` / `test` / `build`），依赖含原生模块 `better-sqlite3`（需 `postinstall` 触发 `electron-builder install-app-deps` 做 ABI 适配），Node 版本本地为 v22。仓库尚无 `.github/`。本设计只覆盖「编译级门禁」，正式三平台打包与产物发布归属 M5.2。

## Goals / Non-Goals

**Goals:**
- 单一工作流文件即可在 PR 与 main push 时于三平台运行完整质量校验。
- 失败可定位到具体平台与具体步骤（lint/typecheck/test/build 分步）。
- 依赖审计作为独立、快速的阻断信号。
- 安装可复现（`npm ci`）且利用缓存降低耗时。

**Non-Goals:**
- 不做 electron-builder 打包、不产出/上传安装包 artifact（M5.2）。
- 不做 E2E（WebDriverIO）测试（M5.5）。
- 不在 CI 中运行真实 Electron GUI（无头环境不适合，且单测已 mock electron）。
- 不自动配置 GitHub 分支保护（需在仓库 Settings 手动开启，本变更提供文档说明与验证）。

## Decisions

### D1：单工作流、双 job（matrix + audit）
`.github/workflows/ci.yml` 含两个 job：
- `quality`：`strategy.matrix.os` 覆盖三平台，跑 lint→typecheck→test→build。
- `audit`：仅 ubuntu，跑 `npm ci` 后 `npm audit --omit=dev --audit-level=high`。
**理由**：关注点分离，audit 无需三平台重复；单文件便于维护。备选是拆成两个 workflow 文件，对本项目规模过度。
**审计范围（4.2 处置记录）**：审计对象为生产依赖（`--omit=dev`），与规格「对生产依赖进行安全审计」一致。当前生产依赖树 0 漏洞；dev 链（electron / vitest→tinypool / electron-builder→glob/tar 等）存在 high/critical，均属开发/构建工具链，升级需跨大版本（electron 45、vitest 5），不在本变更内强升，后续随依赖升级计划处置。

### D2：矩阵 `fail-fast: false`
一个平台失败不取消其余平台运行。
**理由**：原生模块问题常是平台特有（如 Windows），需同时看到三平台结果才能定位；默认 `fail-fast: true` 会掩盖其他平台状态。对应 spec「单一平台失败即暴露」。

### D3：校验分步执行，不合并成聚合脚本
workflow 内 `npm run lint`、`npm run typecheck`、`npm run test`、`npm run build` 各为独立 step。
**理由**：GitHub UI 直接显示哪一步失败，优于塞进单个 `ci:check` 脚本。**新增脚本仅 `audit:strict`**（`npm audit --omit=dev --audit-level=high`）便于本地复现门禁；不引入 `ci:check` 聚合脚本。

### D4：Node 22 + setup-node 内置缓存
用 `actions/setup-node@v4`，`node-version: 22`，`cache: npm`。
**理由**：与本地一致；setup-node 的 npm 缓存以 `package-lock.json` 为键，天然满足「lockfile 命中缓存 / 变化重缓存」，无需手写 `actions/cache`。

### D5：安装用 `npm ci`，依赖 `postinstall` 完成原生适配
`npm ci` 会触发 `postinstall`（`electron-builder install-app-deps`），在各平台重编译/下载 `better-sqlite3` 对应二进制。
**理由**：这正是跨平台原生可用性的验证点。单测运行于 Node 环境（vitest，非 Electron runtime），与本地一致，无需 Xvfb。

### D6：build 仅 `electron-vite build`
调用现有 `npm run build`，产出 `out/` 编译产物即止，不调用 `build:mac/win`。
**理由**：对齐用户决策「仅编译级 build」，避免三平台打包的时长与签名/证书复杂度。

### D7：触发与并发控制
`on: pull_request` + `push: branches: [main]`；`concurrency` 按 `github.ref` 分组并 `cancel-in-progress: true`。
**理由**：同一 PR 连续 push 时取消过期运行，节省 macOS/Windows 付费 runner 额度。

## Risks / Trade-offs

- **[macOS/Windows runner 耗时与额度]** → 仅 PR/main 触发 + `concurrency` 取消过期运行；矩阵并行而非串行。
- **[npm audit 上游偶发高危告警导致 main 变红]** → 用户已选硬门禁，接受该代价；出现时以升级/替换依赖修复，必要时后续引入 `.npmrc` 或 audit 豁免策略（本期不做）。
- **[better-sqlite3 在某平台无 prebuild 触发 node-gyp 编译失败]** → 三平台矩阵正是为暴露此问题；失败时该平台 job 红，本地已验证可用，CI 环境差异（缺编译工具链）通过 GitHub runner 预装工具链缓解。
- **[分支保护需手动开启，代码无法自证]** → 本变更交付 workflow 并在 tasks 中列出「开启分支保护并验证 required checks 生效」为文档化步骤；spec 的「门禁失败阻断合入」在 workflow 层可自动验证（job 状态），分支保护属仓库配置项由人工确认。

## Migration Plan

1. 新增 `.github/workflows/ci.yml` 与 `package.json` 的 `audit:strict` 脚本。
2. 开一个测试 PR，观察三平台 `quality` job 与 `audit` job 是否按预期运行并全绿。
3. 在 GitHub 仓库 Settings → Branches 为 `main` 启用分支保护，将 `quality (ubuntu/macos/windows)` 与 `audit` 设为 required status checks。
4. 回滚策略：CI 为纯附加配置，移除 workflow 文件即恢复原状，不影响产物代码。

## Open Questions

- 是否将 `test:coverage` 纳入 CI 并上传覆盖率报告？——本期不纳入，覆盖率门槛待有实际业务代码后（M1+）再定，不影响当前 specs/tasks。
