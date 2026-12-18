# Spec Delta

## Purpose

约定 DeepSeekAgent 在版本控制平台上必须具备的自动化质量门禁行为，确保每次代码变更在三个目标平台上均通过静态检查、类型检查、单元测试与编译构建，且依赖树不含高危安全漏洞，不合格变更被自动阻断合入。

## ADDED Requirements

### Requirement: 变更触发质量门禁

CI 流水线 SHALL 在 Pull Request 创建/更新以及 push 到 `main` 分支时被自动触发，MUST NOT 依赖开发者手动启动。同一 PR 的后续提交 SHALL 重新触发门禁以反映最新代码状态。

#### Scenario: 提交 PR 触发门禁

- **WHEN** 开发者针对某个分支创建或更新 Pull Request
- **THEN** 质量门禁工作流自动开始运行并针对该 PR 的最新提交产出校验结果

#### Scenario: 推送 main 触发门禁

- **WHEN** 提交被推送到 `main` 分支
- **THEN** 质量门禁工作流自动运行以持续验证主干健康

---

### Requirement: 三平台校验矩阵

CI SHALL 在 ubuntu、macOS、Windows 三个平台上并行运行同一套校验：静态检查（lint）、类型检查（typecheck）、单元测试（test）与编译构建（build）。任一平台上的任一校验步骤失败，MUST 判定该平台 job 失败。构建阶段 SHALL 止于编译产物生成，MUST NOT 要求生成 electron-builder 安装包。

#### Scenario: 三平台全部通过

- **WHEN** 一次变更在三个平台上 lint、typecheck、test、build 均成功
- **THEN** 校验矩阵 job 整体判定为通过

#### Scenario: 单一平台失败即暴露

- **WHEN** 变更仅在某一平台（如 Windows 原生模块编译）失败
- **THEN** 该平台 job 标记为失败，且在矩阵中可定位到具体失败的平台与步骤

#### Scenario: 原生模块跨平台可用性验证

- **WHEN** CI 在三个平台分别安装依赖并运行涉及 `better-sqlite3` 的单元测试
- **THEN** 每个平台均使用该平台适配的原生二进制完成安装与测试

---

### Requirement: 依赖安全审计硬门禁

CI SHALL 运行 `npm audit` 对生产依赖进行安全审计，当存在 high 或 critical 级别漏洞时 MUST 使审计 job 失败，从而阻断该变更合入；low/moderate 级别漏洞 MUST NOT 触发失败。

#### Scenario: 高危漏洞阻断

- **WHEN** 依赖树中存在 high 或 critical 级别漏洞
- **THEN** 依赖审计 job 失败，整体门禁判定为不通过

#### Scenario: 低危漏洞不阻断

- **WHEN** 依赖树中仅存在 low 或 moderate 级别漏洞
- **THEN** 依赖审计 job 通过，输出审计信息但不阻断合入

---

### Requirement: 可复现安装与依赖缓存

CI SHALL 使用 `npm ci` 基于已提交的 `package-lock.json` 进行可复现安装，MUST NOT 使用可能改写 lockfile 的安装方式。流水线 SHALL 基于 lockfile 启用依赖缓存以缩短安装耗时，缓存失效时 MUST 回退到完整安装而非跳过安装。

#### Scenario: lockfile 命中缓存

- **WHEN** `package-lock.json` 自上次运行以来未变化
- **THEN** CI 复用缓存的依赖完成安装，显著缩短准备时间

#### Scenario: lockfile 变化重新缓存

- **WHEN** `package-lock.json` 发生变化
- **THEN** CI 以新 lockfile 为准执行完整安装并更新缓存键

---

### Requirement: 门禁失败阻断合入

当任一平台的校验 job 或依赖审计 job 失败时，该 Pull Request MUST NOT 被合并到 `main`。分支保护 SHALL 将上述 job 设为必需的上下文检查（required status checks），使 GitHub 在失败时禁用合并按钮。

#### Scenario: 存在失败检查时禁止合并

- **WHEN** 某 PR 的任一必需 CI job 处于失败状态
- **THEN** GitHub 阻止该 PR 合并到 `main`，需修复后重新触发直至全绿

#### Scenario: 全绿方可合并

- **WHEN** 某 PR 的所有必需 CI job 均通过
- **THEN** 该 PR 满足分支保护的检查要求，允许合并
