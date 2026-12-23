# 独立复核意见的处置记录（ac3_review_followup）

复核件：`evidence/ac3_independent_review.md`（独立评审代理仅读 `task/原始需求.md` 与 `tests/`、`e2e/`，未接触 `reference/`、`variants/`）。下表逐条给出处置与验证方式；「已修」项全部在改完后重跑 `rubric/verify_delivery.py` 得到 `RESULT: PASS`（见 `evidence/verify_delivery.txt`）。

## 阻断级

| 编号 | 复核意见 | 处置 | 验证 |
|:--|:--|:--|:--|
| B1 | 需求未声明 `ok` 文案须含「已续借」 | 已修：`task/原始需求.md` §6 写明「续借成功文案须含『已续借』，归还成功文案须含『已归还』」；E1/E4 断言一致 | E1/E4 通过 |
| B2 | e2e 未覆盖归还→滞纳金→两位小数链路 | 已修：保留 6 条 e2e，把「刷新保持」并入 E1，E4 改为归还链路（填 `2026-02-22` → 3 天 1.50 元 → 按钮禁用 → 滞纳金页 `fine-row-1`/`fines-total` 显示 1.50 → 刷新保持） | `evidence/e2e_run.txt` 6 passed |
| B3 | 需求称 message 逐字一致但无断言 | 已修：F1-2/F1-3/F1-4/F2-3/F2-4/F4-1/F4-2 增加了 `message` 与 `field` 的逐字断言，并断言错误体恰为 `code/field/message` 三键 | 23 passed |

## 重要级

| 编号 | 复核意见 | 处置 | 验证 |
|:--|:--|:--|:--|
| I1 | 早还（负天数）未测 | 已修：F2-2 增加借阅 6 于 `2026-03-01` 提前归还（due `2026-03-08`）→ 0 天 0 分、不写 `fines` | 23 passed |
| I2 | 判定顺序未测 | 已修：F1-3 增测 loan 18（已归还且 renew_count=2）→ 409 `LOAN_ALREADY_RETURNED`；F1-4 增测 `2026-02-30` + 不存在借阅 → 422 `DATE_INVALID`（日期先于存在性） | 23 passed |
| I3 | 预约只测 `waiting`，未测 `fulfilled/cancelled` 与「同书不同册」 | 已修：F4-2 增测 `fulfilled` 不阻塞（借阅 7）、另一册 `waiting` 不阻塞（借阅 9） | 23 passed |
| I4 | `POST /api/fines/batch` 缺 422 与空体用例 | 已修：F4-1 增测 `2026-13-01` → 422 `DATE_INVALID`（field `returned_on`）、空体 `{}` → 200 且 `returned_on` 为当天日期 | 23 passed |
| I5 | P1 现取 max 而非分位 | 已修：改为 1 次预热丢弃后 20 次采样，p95 取 `ceil(0.95×20)-1 = 18` 号样本；规格 §7 同步写「1 次预热后 20 次采样」 | 参考解 p95 = 1.8 ms（`evidence/ref_run.txt`） |
| I6 | 需求未列全 `data-testid`，规格外依赖会误伤合格解 | 已修：§6 列出既有 6 个（`loan-row-*`、`due-*`、`renew-count-*`、`status-*`、`status-filter`、`loans-empty`）与本轮新增 10 个（`renew-*`、`return-*`、`return-date`、`ok`、`error`、`tab-loans`、`tab-fines`、`fines-empty`、`fine-row-*`、`fines-total`） | E1–E6 与 spec 一致 |
| I7 | 错误体三键约束未断言 | 已修：F1-2/F1-3/F1-4/F2-3/F4-1/F4-2 均断言键集恰为 `code/field/message` | 23 passed |

## 建议级

| 编号 | 复核意见 | 处置 |
|:--|:--|:--|
| S1 | 闰年样例未钉到 2028-02-29 | 已修：P3 改为借出 `2028-01-30` → 到期 `2028-02-29` → 续借后 `2028-03-14` |
| S2 | `loan` 7 列未断言 | 已修：F1-1/F2-1 断言 `Object.keys(loan).sort()` 恰为 7 列 |
| S3 | 审计 `entity`/`detail`/`created_at` 未断言 | 已修：F1-1 断言 `entity='loan'`、`entity_id=1`、`created_at=on_date`；F2-1 断言 `detail` 含 `days/amount_cents` |
| S4 | 批算「不改库/幂等」未断言 | 已修：F4-1 增测二次调用结果全等、`fines` 与 `loan.return` 审计均为 0 |
| S5 | 担心 e2e 起服脚本不重置库 | 已核实：`e2e/start_server.sh` 先 `make_ref.sh` 重建副本、`rm -f .work/e2e.db*` 后 `DB_RESET=1` 起服，每轮都是干净种子库 |

## 复核中「无需改动」的判断

- 复核确认了 12 条功能测试对 R1–R4 的规则覆盖真实有效（逐条列出对应关系，见复核件第 2 节），我们没有为凑数再加测试，保持「23 单测 + 6 e2e」的对外口径不变。
- 复核提到 starter 已有 `renew-count` 列（`renew_count` 字段名被 starter 固定），此为既有列表字段，非规格提示，保留。

## 复跑结果（改完后）

- `rubric/verify_delivery.py` → `RESULT: PASS`（`evidence/verify_delivery.txt`）
- starter：`15 failed | 8 passed (23)`；reference：`23 passed (23)`；alt1/alt2：`23 passed`；patchA：`4 failed`；patchB：`3 failed`（`evidence/*.txt`）
- e2e：`6 passed (4.6s)`（`evidence/e2e_run.txt`）
