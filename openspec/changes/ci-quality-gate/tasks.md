# Tasks

## 1. 工作流骨架与触发

- [x] 1.1 创建 `.github/workflows/ci.yml`，定义 `name`、`on`（`pull_request` + `push` 到 `main`）
- [x] 1.2 配置 `concurrency`：按 `github.ref` 分组、`cancel-in-progress: true`

## 2. 质量校验矩阵 job

- [x] 2.1 定义 `quality` job：`strategy.matrix.os: [ubuntu-latest, macos-latest, windows-latest]`、`fail-fast: false`、`runs-on: ${{ matrix.os }}`
- [x] 2.2 添加准备步骤：`actions/checkout@v4` → `actions/setup-node@v4`（`node-version: 22`、`cache: npm`）→ `npm ci`
- [x] 2.3 添加分步校验：`npm run lint`、`npm run typecheck`、`npm run test`、`npm run build` 各为独立 step

## 3. 依赖安全审计 job

- [x] 3.1 定义 `audit` job：`runs-on: ubuntu-latest`，含 checkout + setup-node（node 22、npm 缓存）+ `npm ci`
- [x] 3.2 添加审计步骤：运行 `npm run audit:strict`（生产依赖 high/critical 即失败）

## 4. 脚本与本地复现

- [x] 4.1 在 `package.json` 新增 `audit:strict` 脚本（`npm audit --omit=dev --audit-level=high`）
- [x] 4.2 本地运行 `npm run audit:strict`，确认当前依赖树通过（如告警则记录并处置）

## 5. 校验与集成验证

- [x] 5.1 校验 workflow YAML 合法性（解析/actionlint），并在本地跑等价命令序列（lint→typecheck→test→build）确认全绿
- [ ] 5.2 推送分支并开测试 PR，观察 GitHub Actions 三平台 `quality` 与 `audit` job 实际运行并通过
- [ ] 5.3 在 GitHub 仓库为 `main` 启用分支保护，将 `quality (ubuntu/macos/windows)` 与 `audit` 设为 required status checks，验证失败时阻断合并

## Workflow follow-up

- 实现全部完成后：提交 GitHub（配置/脚本 + openspec 分次提交）
- 走 `openspec-archive-change` 归档 `ci-quality-gate`，将 delta 同步为主规格 `openspec/specs/ci-quality-gate/spec.md`
