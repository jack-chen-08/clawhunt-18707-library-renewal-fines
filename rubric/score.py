#!/usr/bin/env python3
"""按 rubric/library_rubric.md 给的权重，把 vitest 的 JSON 结果折成 100 分。

用法:
  python3 rubric/score.py [APP_DIR] [--e2e]
  APP_DIR 默认 .work/library；--e2e 时额外跑 Playwright 并把 E1..E6 计入 resolved。

输出: 一行 JSON（score / max_score / failed / resolved / e2e）。
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

WEIGHTS = {
    **{f"R0-{i}": 2 for i in range(1, 9)},
    "F1-1": 6,
    "F1-2": 5,
    "F1-3": 4,
    "F1-4": 4,
    "F2-1": 8,
    "F2-2": 5,
    "F2-3": 4,
    "F2-4": 4,
    "F3-1": 6,
    "F3-2": 5,
    "F4-1": 7,
    "F4-2": 6,
    "P1": 8,
    "P2": 6,
    "P3": 6,
}
MAX_SCORE = sum(WEIGHTS.values())
ID_RE = re.compile(r"^(R0-\d|F\d-\d|P\d)\b")


def run_unit(app_dir: str) -> dict:
    out = Path(tempfile.mkdtemp()) / "vitest.json"
    env = dict(os.environ, APP_DIR=app_dir)
    subprocess.run(
        ["npx", "vitest", "run", "--reporter=json", "--outputFile", str(out)],
        cwd=ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if not out.exists():
        return {"numFailedTests": -1, "testResults": []}
    return json.loads(out.read_text())


def run_e2e() -> tuple[int, int]:
    res = subprocess.run(
        ["npx", "playwright", "test", "--config", "e2e/playwright.config.ts", "--reporter=json"],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    try:
        data = json.loads(res.stdout)
    except json.JSONDecodeError:
        return 0, 0
    passed = failed = 0
    for suite in data.get("suites", []):
        for spec in suite.get("specs", []):
            ok = all(t.get("results", [{}])[-1].get("status") == "passed" for t in spec.get("tests", []))
            passed += int(ok)
            failed += int(not ok)
    return passed, passed + failed


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    app_dir = args[0] if args else ".work/library"
    report = run_unit(app_dir)

    passed_ids: dict[str, bool] = {}
    for file_result in report.get("testResults", []):
        for assertion in file_result.get("assertionResults", []):
            m = ID_RE.match(assertion.get("title", ""))
            if not m:
                continue
            passed_ids[m.group(1)] = assertion.get("status") == "passed"

    score = sum(w for tid, w in WEIGHTS.items() if passed_ids.get(tid))
    failed = [tid for tid in WEIGHTS if not passed_ids.get(tid)]
    result = {
        "app_dir": app_dir,
        "score": score,
        "max_score": MAX_SCORE,
        "passed": len(WEIGHTS) - len(failed),
        "total": len(WEIGHTS),
        "failed": failed,
        "resolved": not failed,
    }
    if "--e2e" in sys.argv:
        p, t = run_e2e()
        result["e2e"] = {"passed": p, "total": t}
        result["resolved"] = not failed and t > 0 and p == t
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result["resolved"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
