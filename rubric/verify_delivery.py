#!/usr/bin/env python3
"""交付自检闸：7 组跑完后打印 RESULT: PASS / RESULT: FAIL。

检查项
  1. starter 基线：R0-1..8 全绿、F*/P* 15 条全红
  2. reference：23 条全绿
  3. patchA：恰好红 F2-1 / F3-1 / F4-1 / P2
  4. patchB：恰好红 F1-1 / F1-2 / F4-2
  5. alt1：23 条全绿
  6. alt2：23 条全绿
  7. e2e：6 条全绿
  8. tests/ 与 e2e/ 未被改动（对 manifest 校验）

用法: python3 rubric/verify_delivery.py [--skip-e2e]
退出码 0 = PASS
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / ".workverify"
ID_RE = re.compile(r"^(R0-\d|F\d-\d|P\d)\b")


def overlay(variant: str | None, target: Path) -> Path:
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(ROOT / "starter" / "library", target)
    ref = ROOT / "reference"
    if variant or True:
        for src in ref.rglob("*"):
            if src.is_file():
                dst = target / src.relative_to(ref)
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
    if variant:
        vdir = ROOT / "variants" / variant
        for src in vdir.rglob("*"):
            if src.is_file():
                dst = target / src.relative_to(vdir)
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
    return target


def run_unit(app_dir: Path) -> dict[str, bool]:
    out = Path(tempfile.mkdtemp()) / "vitest.json"
    env = dict(os.environ, APP_DIR=str(app_dir))
    subprocess.run(
        ["npx", "vitest", "run", "--reporter=json", "--outputFile", str(out)],
        cwd=ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if not out.exists():
        return {}
    data = json.loads(out.read_text())
    res: dict[str, bool] = {}
    for fr in data.get("testResults", []):
        for a in fr.get("assertionResults", []):
            m = ID_RE.match(a.get("title", ""))
            if m:
                res[m.group(1)] = a.get("status") == "passed"
    return res


def failures(res: dict[str, bool]) -> list[str]:
    return sorted(k for k, v in res.items() if not v)


def run_e2e() -> tuple[bool, str]:
    p = subprocess.run(
        ["npx", "playwright", "test", "--config", "e2e/playwright.config.ts"],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        check=False,
    )
    tail = "\n".join(p.stdout.strip().splitlines()[-3:])
    return p.returncode == 0 and "6 passed" in p.stdout, tail


def check_manifest() -> tuple[bool, str]:
    manifest = ROOT / "evidence" / "tests_manifest.sha256"
    if not manifest.exists():
        return False, "缺 evidence/tests_manifest.sha256"
    bad = []
    for line in manifest.read_text().splitlines():
        if not line.strip():
            continue
        digest, rel = line.split("  ", 1)
        f = ROOT / rel
        if not f.exists() or hashlib.sha256(f.read_bytes()).hexdigest() != digest:
            bad.append(rel)
    return (not bad), ("tests/e2e 校验通过" if not bad else f"被改动: {bad}")


def main() -> int:
    skip_e2e = "--skip-e2e" in sys.argv
    ok = True

    print("== 1/7 starter 基线 ==")
    starter = overlay(None, WORK / "starter")
    # starter 基线不能叠参考解：单独复制一份纯净 starter
    shutil.rmtree(starter)
    shutil.copytree(ROOT / "starter" / "library", starter)
    r0 = run_unit(starter)
    want_fail = sorted(k for k in r0 if not k.startswith("R0-"))
    cond1 = all(v for k, v in r0.items() if k.startswith("R0-")) and failures(r0) == want_fail and len(r0) == 23
    print(f"  passed={sum(r0.values())}/23 failed={len(failures(r0))} -> {'OK' if cond1 else 'BAD'}")
    ok &= cond1

    print("== 2/7 reference ==")
    ref_dir = overlay(None, WORK / "reference")
    r1 = run_unit(ref_dir)
    cond2 = len(r1) == 23 and all(r1.values())
    print(f"  passed={sum(r1.values())}/23 -> {'OK' if cond2 else 'BAD'}")
    ok &= cond2

    print("== 3/7 patchA（浮点元取整，应红 4 条）==")
    r2 = run_unit(overlay("patchA", WORK / "patchA"))
    cond3 = failures(r2) == ["F2-1", "F3-1", "F4-1", "P2"]
    print(f"  failed={failures(r2)} -> {'OK' if cond3 else 'BAD'}")
    ok &= cond3

    print("== 4/7 patchB（不查预约/不写审计/上限宽松，应红 3 条）==")
    r3 = run_unit(overlay("patchB", WORK / "patchB"))
    cond4 = failures(r3) == ["F1-1", "F1-2", "F4-2"]
    print(f"  failed={failures(r3)} -> {'OK' if cond4 else 'BAD'}")
    ok &= cond4

    print("== 5/7 alt1（SQL 版等价实现，应全绿）==")
    r4 = run_unit(overlay("alt1", WORK / "alt1"))
    cond5 = len(r4) == 23 and all(r4.values())
    print(f"  passed={sum(r4.values())}/23 -> {'OK' if cond5 else 'BAD'}")
    ok &= cond5

    print("== 6/7 alt2（BigInt 版等价实现，应全绿）==")
    r5 = run_unit(overlay("alt2", WORK / "alt2"))
    cond6 = len(r5) == 23 and all(r5.values())
    print(f"  passed={sum(r5.values())}/23 -> {'OK' if cond6 else 'BAD'}")
    ok &= cond6

    print("== 7/7 e2e ==")
    if skip_e2e:
        print("  skipped")
    else:
        cond7, tail = run_e2e()
        print(f"  {tail.splitlines()[-1] if tail else 'no output'} -> {'OK' if cond7 else 'BAD'}")
        ok &= cond7

    print("== tests/e2e 清单校验 ==")
    cond8, msg = check_manifest()
    print(f"  {msg} -> {'OK' if cond8 else 'BAD'}")
    ok &= cond8

    shutil.rmtree(WORK, ignore_errors=True)
    print("RESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
