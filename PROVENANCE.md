# 来源与授权说明（PROVENANCE）

## 1. 本包内容来源

本包全部文件（`starter/`、`reference/`、`tests/`、`e2e/`、`variants/`、`rubric/`、`task/`、文档）**由本单交付方原创编写**，未复制任何第三方仓库、课程作业、书籍正文或他人标书正文。写作依据只有两条：本单原始需求（`task/原始需求.md`）与公开事实性书目信息。

| 内容 | 来源 | 许可 |
|:--|:--|:--|
| `starter/library/server/**`、`web/**` | 本轮原创（为出题写的既有系统基线） | MIT（随本包 LICENSE） |
| `reference/**` | 本轮原创（参考解，覆盖在 starter 之上） | MIT |
| `tests/**`、`e2e/**` | 本轮原创（verifier，含 23 条单测 + 6 条 e2e） | MIT |
| `variants/**` | 本轮原创（2 个错误实现用于反规避、2 个等价实现用于防误杀） | MIT |
| `rubric/**` | 本轮原创（100 分评分表与机械打分脚本） | MIT |
| 种子数据（30 本书 / 45 册 / 6 会员 / 18 借阅） | 编造的虚构数据；ISBN 形如 `978-7-0000-…` **全部为虚构占位**，非真实书号；书名与作者为公开事实性书目信息，仅作列表字段，不含任何受版权保护的正文 | 随包 MIT |

## 2. 第三方依赖（版本取自 `package-lock.json` 与本机 `node_modules/*/package.json` 实测）

| 包 | 版本 | 许可 |
|:--|:--|:--|
| express | 4.19.2 | MIT |
| better-sqlite3 | 11.10.0 | MIT |
| react / react-dom | 18.3.1 | MIT |
| vite | 5.2.14 | MIT |
| @vitejs/plugin-react | 4.3.4 | MIT |
| vitest | 2.1.8 | MIT |
| supertest | 7.0.0 | MIT |
| @playwright/test | 1.49.1 | Apache-2.0 |
| typescript | 5.6.3 | Apache-2.0 |

依赖只装本机、只用于构建与测试，不随包再分发源码；各包许可文本见其 `node_modules/<pkg>/LICENSE`。

## 3. 证据与可复核性

- `evidence/` 下全部 `*.txt` 为**本机真实执行的原始输出**（未删改），包括 starter 基线、参考解、四组变体、e2e、自检闸 `verify_delivery.txt`。
- `evidence/tests_manifest.sha256` 锁定 `tests/`、`e2e/` 的 sha256：被测方若改动测试，`rubric/verify_delivery.py` 的清单校验即失败。
- `evidence/screenshots/` 为 e2e 真机 Chromium 截图（`circulation.png`、`fines.png`）。
- 反规避补丁与参考解的差异见 `evidence/patchA_diff.txt`、`evidence/patchB_diff.txt`（`diff -u` 原始输出）。

## 4. 使用授权

本包以 MIT 许可发布（见 `LICENSE`）：任何一方可自由使用、修改、再分发，只需保留版权与许可声明。包内不包含任何真实用户数据、真实凭据、线上环境配置或第三方受版权保护材料。
