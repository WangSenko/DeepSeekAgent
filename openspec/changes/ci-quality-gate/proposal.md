# Proposal

## Why

当前所有质量校验（lint / typecheck / test / build）依赖开发者本机手动执行，无法阻止不合格代码合入 `main`；而项目引入了 `better-sqlite3` 等原生模块（风险 R1），跨平台编译与 Electron ABI 适配极易在某一平台悄悄破损。需要一套自动化的 PR 质量门禁，在三个目标平台上持续验证代码可编译、测试可通过、依赖无高危漏洞。

## What Changes

- 新增 GitHub Actions 工作流 `.github/workflows/ci.yml`，在 **Pull Request** 与 **push 到 main** 时触发。
- 建立 **三平台矩阵**（ubuntu-latest / macos-latest / windows-latest），每个平台执行：`npm ci` → `lint` → `typecheck` → `test` → `build`（编译级 `electron-vite build`，**不做 electron-builder 打包**）。
- 新增 **依赖审计硬门禁**：`npm audit` 存在 high/critical 漏洞时使 CI 失败（单独 job，仅 ubuntu 跑一次）。
- 使用 **npm 缓存**（基于 `package-lock.json`）加速三平台安装；lockfile 已提交，`npm ci` 保证可复现安装。
- PR 门禁生效：任一平台或审计 job 失败即阻断合并（通过分支保护规则，文档说明）。

## Capabilities

### New Capabilities

- `ci-quality-gate`: 约定项目在版本控制平台上必须具备的自动化质量门禁行为——触发时机、跨平台校验矩阵覆盖范围、失败判定与依赖安全审计的阻断条件。

### Modified Capabilities

<!-- 无既有能力的 REQUIREMENTS 发生变化 -->

## Impact

- **新增文件**：`.github/workflows/ci.yml`。
- **可能新增脚本**：`package.json` 增加便于 CI 调用的聚合脚本（如 `ci:check`）与 `audit:strict`（`npm audit --audit-level=high`）。
- **不改动产物源码**：`src/` 代码零改动，仅新增 CI 配置与脚本入口。
- **依赖**：无新增运行时/开发依赖；沿用现有 Node 22 与已锁定的依赖树。
- **仓库设置**：需在 GitHub 分支保护中启用「Require status checks to pass」（文档说明，非本变更代码可自动完成）。
