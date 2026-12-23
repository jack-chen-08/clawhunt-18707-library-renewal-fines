# 运行环境与复跑方法（runtime）

## 1. 实测环境（本包所有结论均来自这台机器的真实执行）

| 组件 | 版本（实测输出） |
|:--|:--|
| OS / 内核 | WSL2 Linux（x86_64），8 核 / 15 GiB 内存 |
| Node | `v22.23.5`（`node -v`） |
| npm | `10.9.9`（`npm -v`） |
| vitest | `vitest/2.1.8 linux-x64 node-v22.23.5` |
| Playwright | `1.49.1`（Chromium 1148，headless，`--no-sandbox`） |
| better-sqlite3 | `11.10.0` |
| 依赖安装 | `npm install` 一次通过（未单独计时），`node_modules` 约 122 MB（含 better-sqlite3 预编译二进制） |
| 单测耗时 | 参考解 23 条 `591 ms`；starter 基线 23 条 `546 ms` |
| e2e 耗时 | 6 条 `4.2 s`（起后端 3111 + vite preview 4173） |
| 性能实测 | P1 批算 100 条超期借阅 15 次采样，**p95 = 3.7 ms**（阈值 150 ms），样本 `3.7,1.6,1.6,1.5,1.5,1.4,1.4,1.4,1.8,1.7,1.7,1.8,1.6,2.7,2.4` |

## 2. 一次性准备

```bash
npm install                                   # 根目录，装后端+前端+测试依赖
# Playwright 需要 Chromium：本机已缓存 chromium-1148，无需联网下载
```

## 3. 五条复跑命令（逐条独立可跑，退出码即结论）

```bash
# ① starter 基线：应 8 passed / 15 failed（回归 8 条绿，新功能 15 条红）
APP_DIR=starter/library npx vitest run --reporter=verbose

# ② 参考解：应 23 passed（把 reference/ 覆盖到 starter 副本，不动 starter 本体）
bash scripts/make_ref.sh
APP_DIR=.work/library npx vitest run --reporter=verbose

# ③ 前端构建 + 起服（参考解）
bash scripts/make_ref.sh && npx vite build --config .work/library/web/vite.config.ts
PORT=3111 DB_PATH=$PWD/.work/library.db DB_RESET=1 node .work/library/server/index.js &
npx vite preview --config .work/library/web/vite.config.ts          # http://127.0.0.1:4173

# ④ e2e：6 passed（脚本会自己在 3111+4173 起服、重置库、跑完关服）
npx playwright test --config e2e/playwright.config.ts

# ⑤ 一键自检闸：7 组（starter / reference / patchA / patchB / alt1 / alt2 / e2e）全过才打 RESULT: PASS
python3 rubric/verify_delivery.py
```

## 4. 四组变体（反规避与等价实现）

```bash
bash scripts/run_all_variants.sh
# patchA exit=1  Tests  4 failed | 19 passed (23)
# patchB exit=1  Tests  3 failed | 20 passed (23)
# alt1   exit=0  Tests  23 passed (23)
# alt2   exit=0  Tests  23 passed (23)
```

## 5. 评分

```bash
python3 rubric/score.py .work/library            # 折 100 分（JSON 一行）
python3 rubric/score.py .work/library --e2e      # 附带 e2e，resolved 需 23/23 + 6/6
```

## 6. 已知限制

- e2e 只跑 Chromium headless，未覆盖 Firefox/WebKit；`--no-sandbox` 仅为容器内跑通。
- 未做真实部署（无公网域名/域名证书），全部在本机 127.0.0.1 起服；这与需求正文第 8 节的「不在范围内」一致。
- P1 性能阈值只在单机单进程下测量，未做多并发压测；p95 为连续 15 次采样（无单独预热轮）。
