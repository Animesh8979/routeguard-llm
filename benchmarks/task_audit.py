"""Generate the public, prompt-free paired comparison from the production sweep."""
from pathlib import Path
import json
import sys
from collections import defaultdict
from hashlib import sha256

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from routeguard.routerbench_eval import run_routerbench_ood_eval


def summarize(decisions, report):
    policies = []
    reference_ids = None
    for point in report["pareto_sweep"]:
        rows = [x for x in decisions if x["margin"] == point["margin_threshold"]]
        ids = {(r["task"],r["id"]) for r in rows}
        if len(ids) != report["test_cases"] or len(rows) != len(ids):
            raise ValueError("Missing or repeated test cases")
        if reference_ids is not None and ids != reference_ids:
            raise ValueError("Policies must use the same cases")
        reference_ids = ids
        tasks = defaultdict(list)
        for row in rows:
            tasks[row["task"]].append(row)
        summary = []
        for task, cases in sorted(tasks.items()):
            n = len(cases)
            summary.append(dict(task=task, n=n,
                score=round(100*sum(r["score"] for r in cases)/n, 4),
                base=round(100*sum(r["reference"] for r in cases)/n, 4),
                gains=sum(r["score"] > r["reference"] for r in cases),
                drops=sum(r["score"] < r["reference"] for r in cases),
                cost=round(sum(r["cost"] for r in cases), 8)))
        policies.append(summary)
    return policies


def build():
    decisions = []
    report = run_routerbench_ood_eval(audit=decisions)
    policies = summarize(decisions, report)
    withheld = []
    for task in report["tasks"]:
        fold = run_routerbench_ood_eval(audit=withheld, exclude_task=task)
        if fold["train_cases"] != 700 or fold["test_cases"] != 50:
            raise ValueError("Unexpected fold size")
    def keys(rows):
        return {(r["task"], r["id"], r["margin"], r["reference"]) for r in rows}
    if keys(decisions) != keys(withheld):
        raise ValueError("The paired comparison needs identical evaluation prompts")
    return {"withoutTask": summarize(withheld, report),
            "source":sha256((ROOT/"benchmarks/routerbench_sample.jsonl").read_bytes()).hexdigest(),
            "margins":[p["margin_threshold"] for p in report["pareto_sweep"]], "policies":policies}


if __name__ == "__main__":
    target = ROOT / "workbench/task-audit.mjs"
    document = "export default " + json.dumps(build(), separators=(",",":")) + "\n"
    if "--check" in sys.argv:
        if target.read_text(encoding="utf-8") != document:
            raise SystemExit("Rebuilt results differ from published task audit.")
        print("All paired decisions match the published report.")
    else:
        target.write_text(document, encoding="utf-8", newline="\n")
