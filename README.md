# 图书借阅系统——预约续借与滞纳金（ClawHunt 出题交付包）

B5 功能开发 · React + Node · 中等。一道可直接用在 agent 评测里的完整题包：需求正文 + 初始 workspace（starter）+ 参考解（reference）+ verifier（23 条单测 + 6 条 e2e）+ 100 分评分表 + 反规避与等价实现证据。

所有数字来自本机真实执行，原始输出在 `evidence/`。

## 1. 一键自检

```bash
npm install                                  # 一次性
python3 rubric/verify_delivery.py            # 7 组跑完打 RESULT: PASS（约 40 s，含 e2e）
```

最近一次实测：`RESULT: PASS`（`evidence/verify_delivery.txt`）。

| 组 | 预期 | 实测 |
|:--|:--|:--|
| starter 基线 | 回归 8 绿、新功能 15 红 | `15 failed \| 8 passed (23)` |
| reference 参考解 | 23 绿 | `23 passed (23)`，591 ms |
| patchA（浮点元取整） | 红 4 条 | 红 F2-1 / F3-1 / F4-1 / P2 |
| patchB（不查预约、不写审计、上限宽松） | 红 3 条 | 红 F1-1 / F1-2 / F4-2 |
| alt1（SQL `date/julianday` 等价实现） | 23 绿 | `23 passed (23)` |
| alt2（BigInt + `Date.UTC` 等价实现） | 23 绿 | `23 passed (23)` |
| e2e（Chromium headless） | 6 绿 | `6 passed (4.2 s)` |
| 性能 P1 | p95 ≤ 150 ms | **p95 = 1.8 ms**（1 次预热 + 20 次采样） |

## 2. 目录结构

```
library/
├─ task/原始需求.md            需求正文：R1 续借 / R2 归还与滞纳金 / R3 批算 / R4 借阅台交互 + 验收口径
├─ starter/library/            初始 workspace（可独立起服，8 条回归绿、15 条新功能红）
│  ├─ server/                  Node 22 + Express 4 + better-sqlite3 11（db/seed/routes/lib）
│  └─ web/                     React 18 + Vite 5 借阅台（既有列表页）
├─ reference/                  参考解（覆盖文件，不动 starter 本体）
│  ├─ server/{renew.js,fines.js,routes/circulation.js,app.js}
│  └─ web/src/{api.ts,App.tsx,pages/LoansPage.tsx,pages/FinesPage.tsx}
├─ tests/                      verifier 单测 23 条（regression 8 / feature 12 / perf 3）
├─ e2e/                        Playwright 6 条 + 起服脚本 + 配置
├─ variants/{patchA,patchB,alt1,alt2}/  反规避与等价实现（各 1–2 个替换文件）
├─ rubric/{library_rubric.md,score.py,verify_delivery.py}
├─ scripts/{make_ref.sh,run_all_variants.sh}
├─ evidence/                   全部原始输出 + 截图 + 测试清单 sha256 + 独立复核报告
├─ runtime.md                  实测环境、五条复跑命令、耗时、已知限制
├─ PROVENANCE.md / LICENSE     来源、授权与依赖许可
└─ task / 交付对应 AC1–AC5 见下
```

## 3. 五条复跑命令

```bash
APP_DIR=starter/library npx vitest run --reporter=verbose        # ① starter：8 绿 15 红
bash scripts/make_ref.sh && APP_DIR=.work/library npx vitest run  # ② 参考解：23 绿
bash scripts/make_ref.sh && npx vite build --config .work/library/web/vite.config.ts   # ③ 前端构建
npx playwright test --config e2e/playwright.config.ts             # ④ e2e：6 绿（自起 3111+4173）
bash scripts/run_all_variants.sh                                  # ⑤ 四组变体：4 红 / 3 红 / 全绿 / 全绿
python3 rubric/score.py .work/library --e2e                       # 折 100 分 + resolved
```

## 4. 验收点对照

| 验收点 | 对应交付物 |
|:--|:--|
| 任务说明、初始 workspace、参考解、verifier 齐全 | `task/原始需求.md`、`starter/library/`、`reference/`、`tests/`、`e2e/` |
| 环境可独立启动并稳定复现 | `runtime.md`、`scripts/make_ref.sh`、`e2e/start_server.sh`、`evidence/reference_run.txt` |
| verifier 独立复核，覆盖功能与既有回归，含性能/交互 | `evidence/ac3_independent_review.md`、`tests/library_regression.test.ts`、`tests/library_perf.test.ts`、`e2e/flow.spec.ts` |
| 不完整实现/规避测试不通过；不同正确实现均通过 | `variants/patchA`（4 红）、`variants/patchB`（3 红）、`variants/alt1`、`variants/alt2`（23 绿）、`evidence/*.txt` |
| 来源与授权说明 | `PROVENANCE.md`、`LICENSE`、`evidence/tests_manifest.sha256` |

## 5. 关键口径（出题方与评分方共用）

- 日期一律 `YYYY-MM-DD` 字符串、Asia/Shanghai 切日；`due_at = borrowed_at + 30 天`；续借 `+14 天`。
- 滞纳金 `50 分/天`、封顶 `2000 分`，**整数分**；0 天不写 `fines` 行、`fine_id = null`。
- 预约阻塞：`status='waiting'` 且 `expires_at >= 操作日`（含当日）。
- 错误体固定 `{code, message, field}` 三键，错误码与 `field` 在需求正文第 3–5 节逐条列明。
- 性能：100 条超期批算 p95 ≤ 150 ms（单进程、1 次预热后 20 次采样）。
