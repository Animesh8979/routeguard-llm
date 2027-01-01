# RouteGuard

**[Compare model prices](https://animesh-shukla.dampchicory512.chatgpt.site/routeguard/)** · [Standalone demo](demo.html) · [Portfolio](https://animesh-shukla.dampchicory512.chatgpt.site/)

### Recalculate a saved plan without retaining prompts

Save a monthly cost scenario. On restore, the planner recalculates the eligible policies with the saved prompt count, mean score, spend ceiling and per-task drop limit. The account record excludes prompt logs, API keys and prior recommendations.

Open [Saved work](https://animesh-shukla.dampchicory512.chatgpt.site/routeguard/#saved) on the hosted demo. Sign in with ChatGPT before starting. The public demo stays available to guests. Each signed-in visitor has one optional copy for this project. A stale edit from another tab cannot overwrite a newer save. You can download or delete your copy.

The hosted application uses a [project-specific validator](workbench/checkpoint.mjs) and stores account-scoped data in D1. The local workbench runs without access to hosted identities or user records. To check a downloaded file offline, run the following commands from this repository. They check consistency, not authorship.

```sh
node --test tests/checkpoint.test.mjs
node workbench/check-save.mjs routeguard-save.json
```

### Can an average score conceal a failed task?

[Compare policies](https://animesh-shukla.dampchicory512.chatgpt.site/routeguard/#policy) for 100,000 requests with a 66% minimum mean and a $300 budget. Margin 0.25 costs a modeled $166.40 but loses 30 percentage points on WinoGrande. Cap the largest loss on any task at 10 points and the lowest-cost qualifying margin moves to 0.45 at $275.34.

The planner derives task differences from the original eight groups of 50 prompts. It scales benchmark costs in microdollars and rounds up once to a cent. Live price comparisons and held-out-task experiments are separate. Run `node --test tests/policy-floor.test.mjs`.

## Which prompts pay for the saving?

[Inspect the task breakdown](https://animesh-shukla.dampchicory512.chatgpt.site/routeguard/#quality). On the matched 400-prompt replay, a routing margin of 0.25 gave a mean score of 66.5%, compared with 79.5% for the GPT-4 reference. Of the same 400 prompts, 66 scored lower, 14 higher and 320 tied. Ties include answers on which both policies failed. WinoGrande dropped from 86% to 56%. Grade-school maths stayed at 68%.

These are eight slices of 50 prompts each. The router trains on other examples from these same tasks. The original split uses examples from each task during training. In the second experiment, I trained eight routers on 700 examples apiece, leaving out a different task each time. Each then scored the original 50 test cases from the excluded task. At the same margin, the pooled mean fell from 66.5% to 62.75%. HellaSwag fell from 76% to 50%. Training size also changes here, so this is a stress test rather than an isolated estimate of distribution shift. The benchmark estimates prices, not provider latency.

Run `python benchmarks/task_audit.py --check` after installing the project dependencies. The exporter replays all six policies, verifies the same 400 case identities and matches the checked-in aggregates without publishing prompts to the website. Run `node --test tests/task-report.test.mjs` to compare each task total and price against the benchmark.

For observed performance, [load a local request log](https://animesh-shukla.dampchicory512.chatgpt.site/routeguard/batch.html). Add numeric `latency_ms` and Boolean `success` fields to token records. The planner reports nearest-rank median, p95 and p99 across timed attempts, including failures. It reports incomplete label coverage separately. The observations belong only to the imported workload.

## How many batches can move to a second model?

[Try a traffic split](https://animesh-shukla.dampchicory512.chatgpt.site/routeguard/batch.html). Choose two eligible models, set a dollar budget and vary the share assigned to the second model. Each request must fit both models. Only whole batches move. The report includes the selected allocation, exact token cost and affordable range.

For example, seven batches at $0.04 each exceed a $0.20 budget. If a second model costs $0.01 per batch, at least three must move. The resulting bill is $0.19. These are test prices. The browser uses the current public catalogue.

The [allocation calculation](workbench/batch.mjs) works in trillionths of a dollar. [Tests](workbench/split.test.mjs) compare it to every possible split across 30 budgets, in both price directions and with tied prices. Run `node --test workbench/split.test.mjs`. Check answer quality separately with the [400-prompt benchmark](https://animesh-shukla.dampchicory512.chatgpt.site/routeguard/?threshold=70#policy).

## How much could the same workload cost in INR?

The [batch planner](https://animesh-shukla.dampchicory512.chatgpt.site/routeguard/batch.html) reprices the same monthly token usage at each available ECB reference rate over the past five weeks. Choose a model and enter an INR limit. See how often it fits, the cost at both exchange-rate extremes, and what happens if traffic doubles at the highest rate.

The [calculation](workbench/inr.mjs) preserves up to 12 decimal places of USD usage cost before rounding to paise. The report includes the source, dates, model, limit and scenario balances. [Frankfurter](https://github.com/lineofflight/frankfurter) receives only the currency pair, provider and dates. If rates are missing or too old, USD estimates continue independently. Provider tiers, taxes and card spreads are excluded.

Run `node --test tests/*.test.mjs` with Node 22 or newer to exercise both pricing and currency tests offline.

## Will a month of traffic fit the budget?

Start the [workbench](workbench/server.mjs) with `node workbench/server.mjs` on Node.js 20 or later. Open the [batch planner](http://127.0.0.1:8080/batch.html). Try a single request, or import one day of usage and enter 30 batches per month. The planner reads OpenRouter's [public model catalog](https://openrouter.ai/docs/api/api-reference/models/get-models). Usage files stay in the browser. No API key or model calls are needed.

Select a model to see its monthly input and output costs, how many whole batches fit the budget and the effect of doubling traffic. Download a JSON report to keep the rate timestamp, aggregate counts, limits, exclusions and all eligible estimates. Search only filters the displayed list.

The same calculation runs from the terminal. This example represents 100,000 requests of 1,000 input and 250 output tokens, with a $100 monthly limit.

```sh
echo '{"input_tokens":1000,"output_tokens":250}' | node examples/monthly.mjs 100000 100
```

For a real export, pipe the file contents into the same command. Use one JSON object, a JSON array, or JSON Lines with one object per request. The limit is 10,000 requests and 2 MB. Both of these formats work in the same file.

```jsonl
{"usage":{"prompt_tokens":820,"completion_tokens":135}}
{"input_tokens":345,"output_tokens":610}
```

Use text-only traffic. Each model must cover **every request** in the batch. The largest combined request and the largest output are checked separately. For the two requests above, a model needs 955 context tokens and 610 output tokens. A model missing an output limit is excluded by default. The browser lets you include those models as estimates with unknown output capacity.

The [cost engine](workbench/batch.mjs) uses integer trillionths of a dollar for rate multiplication and budget checks. Rates that cannot round-trip at that precision are excluded. The server caches the catalog for five minutes. When a refresh fails it returns an error instead of a fallback price. The comparison holds token counts constant and omits cache discounts, tools, tiered rates, taxes and provider-specific charges. Actual tokenization and bills can vary. Evaluate quality separately for your task.

Run the local tests using `node --test tests/batch.test.mjs`. They include per-request limit checks, exact budget boundaries, file validation and an offline workbench API test.

## Price one request against the current catalog

The [text cost estimator](examples/pricing.mjs) reads OpenRouter’s public catalog and filters models by text support, fixed positive rates, context and known output limits. It sorts the remaining models by estimated cost for the same input and output token counts. No prompt or inference call is sent.

Run with Node.js 20 or later from the repository root.

```sh
node examples/pricing.mjs 1000 250
```

The arguments are input and output token counts. The JSON lists the ten lowest estimates in USD. Provider differences, tokenization, context tiers, cache rates, tools and taxes can change a bill. Model quality is evaluated separately below.

## Run the interactive case study

Set monthly request volume, a budget in USD and a minimum benchmark score. The API compares the six recorded policies and the GPT-4 baseline, returns the lowest projected cost that meets both limits, or reports that no option fits. Cost scales linearly from a fixed 400-prompt sample. No external models are called.

From the repository root with Node.js 20 or later, run

```sh
node workbench/server.mjs
```

Open [localhost:8080](http://127.0.0.1:8080). The UI and API share the same origin.

## Project notes

Change the routing threshold and compare modeled cost with mean score. The chart shows all six threshold settings from [the saved sweep](benchmarks/results.json). Select 0.25 and 0.45 to compare the cost of retaining more of the baseline score.

RouteGuard is a FastAPI proxy that chooses a language model for each request. It checks structured responses against a Pydantic schema, retries invalid fields within a budget and caches repeated requests by tenant.

## When is cheaper routing worth it?

In a [RouterBench replay](benchmarks/run_benchmark.py) of 400 held-out prompts, the balanced policy reduced modeled cost by **49.78%** compared with always selecting GPT-4. Mean score fell from **79.5% to 66.5%**. A team using the router would need to decide whether a 13 percentage point drop is acceptable for its task.

The separate 60-case regression suite checks proxy behavior under controlled conditions. Its cost figures use a different workload. A response can pass schema validation and still give an incorrect answer.

## Architecture

```mermaid
flowchart LR
    A[Client Request] --> B[Guardrails Engine<br/>NFKC + Zero-Width + Base64 Block + PII Mask]
    B --> C{Tenant-Isolated SQLite WAL Cache<br/>TF-IDF Cosine + schema_version}
    C -->|Hit >= 0.80| H[Return <5ms at $0.00]
    C -->|Miss| D[Hybrid Complexity Router<br/>TF-IDF LogReg + Tenant Budget Cap]
    D --> E{Circuit Breaker Failover<br/>CLOSED -> OPEN -> HALF_OPEN}
    E --> F[Model Tier Execution<br/>Tier 1 Fast / Tier 2 SQL / Tier 3 Frontier]
    F --> G[Pydantic v2 Self-Healing Repair Loop<br/>Targeted Field Diff + Tier Escalation]
    G --> I[(SQLite WAL Telemetry Ledger)]
    G --> J[FastAPI Proxy & Streamlit Cockpit]
```

---

## Benchmark results

Generated by [`benchmarks/run_benchmark.py`](benchmarks/run_benchmark.py) across BOTH (A) an **800-train / 400-test stratified slice of the public [`withmartian/routerbench`](https://huggingface.co/datasets/withmartian/routerbench) dataset** (8 reasoning, math, coding & QA benchmarks) and (B) the 60-case deterministic guardrail & schema-repair regression suite:

![RouteGuard Pareto Frontier](docs/assets/routeguard_pareto.png)

### Public Dataset Stratified Holdout (`withmartian/routerbench`, $n = 400$ Held-Out)

| Router Policy / Model | Held-Out Accuracy | Accuracy Retention vs GPT-4 | Cost vs Always-GPT-4 |
|---|---:|---:|---:|
| Always `mistralai/mistral-7b-chat` | 34.88% | 43.87% | **-98.81%** (`$0.0158`) |
| Always `mistralai/mixtral-8x7b-chat` | 51.94% | 65.33% | **-96.38%** (`$0.0480`) |
| Always `gpt-3.5-turbo-1106` | 60.31% | 75.86% | **-93.45%** (`$0.0868`) |
| **RouteGuard (`margin=0.00` classifier only)** | **61.25%** | **77.04%** | **-59.70%** (`$0.5341`) |
| **RouteGuard (`margin=0.25` balanced escalation)** | **66.50%** | **83.65%** | **-49.78%** (`$0.6656`) |
| **RouteGuard (`margin=0.45` high-retention)** | **76.00%** | **95.60%** | **-16.89%** (`$1.1013`) |
| Always `gpt-4-1106-preview` (Frontier Baseline) | 79.50% | 100.00% | `0.00%` (`$1.3252`) |

### Deterministic Guardrail, Repair & Proxy CI Suite (`60` Golden Cases + `15` Cache Probes)

| Metric | Measured Value |
|---|---:|
| Cost Reduction on Guardrail Proxy Workload | **76.68%** (`$0.009635` vs `$0.041313`) |
| Deterministic Tier Rule Accuracy (Synthetic Suite) | **100.00%** (`60/60`) |
| Schema Validity (Cold Tier-1 -> Self-Healed Pydantic v2) | **50.00%** -> **100.00%** (`16` repairs executed) |
| Prompt-Injection Block & PII Redaction Rate | **100.00%** / **100.00%** |
| Repeat Semantic Cache Hit Rate | **14 / 15** |
| Proxy Median / p95 Request Latency | **5.15 ms** / **59.30 ms** |
| OpenAI SSE Streaming (`stream=True`) & 429 Failover | **Verified (`31/31` Pytest Pass)** |

---

## Security Hardening & Red-Team Chaos Backtest (`31/31` Pytest Pass)

Audited under [`tests/test_security_redteam.py`](tests/test_security_redteam.py):

- **Obfuscated Prompt-Injection Defense:** Normalizes full-width NFKC homoglyphs (`Ｉｇｎｏｒｅ`), strips zero-width Unicode joiners (`\u200b-\u200f`, `\ufeff`), and decodes embedded Base64 instruction blobs prior to security scanning (`100%` blocked).
- **Strict Multi-Tenant Cache Isolation:** Partitioned SQLite WAL exact + TF-IDF semantic lookups by `tenant_id` (`UNIQUE(tenant_id, prompt_hash, schema_name, schema_version)`), preventing cross-tenant cached response leaks.
- **SSRF Upstream Allowlist:** Blocks AWS IMDS (`169.254.169.254`), RFC-1918 private networks, non-HTTP schemes (`file://`, `gopher://`), and unauthorized loopback hosts inside `OpenAICompatibleProvider`.
- **Zero-Leak PII Masking & Auth:** Masks Indian PAN (`IN_PAN`), Aadhaar (`IN_AADHAAR`), SSN, and card numbers before caching or storage (`0` raw PAN/Aadhaar strings persisted in `cache.db`/`ledger.db`), backed by timing-safe `X-RouteGuard-Key` auth and `MAX_PROMPT_CHARS = 32,000` (`HTTP 413` DoS cap).
- **300-Request Adversarial Chaos Backtest:** Replayed 300 mixed benign requests, malformed JSON responses, obfuscated injection bursts, PII payloads, and injected HTTP 429 brownouts across 3 tenants (`100%` attack block rate, `100%` healed schema validity, `60/60` automatic Tier-2 failovers, `>= 65%` savings sustained).

---

## Failure Modes & Engineering Trade-Offs

1. **Why Semantic Caching Requires Tenant & Schema Isolation:** Sharing a global semantic cache across tenants leaks sensitive extractions across accounts, while sharing across schema updates returns outdated JSON structures. Scoping cache rows on `(tenant_id, schema_name, schema_version)` eliminates both leaks.
2. **Targeted Field-Path Repair Diffs vs Full Stack Tracebacks:** Feeding full raw validation tracebacks back into an LLM wastes output tokens and often triggers repeat formatting hallucinations. Extracting only `{field_loc: error_msg}` slices repair prompts to concise instructions and escalates from Tier 1 to Tier 2 on attempt 2.
3. **Exponential Circuit-Breaker Cooldowns Without Starving Recovery:** Treating upstream HTTP 429 bursts with tight fixed retries amplifies rate-limit cascading outages. Exponential cooldowns paired with single `HALF_OPEN` probe gating restore healthy tiers cleanly without flooding distressed APIs.

---

## Quickstart

```bash
# 1. Install editable package and dev dependencies
pip install -e ".[dev]"

# 2. Run all 31 core, RouterBench holdout, SSE streaming & security tests
pytest -v

# 3. Run public RouterBench holdout + 60-case proxy benchmark + Pareto chart generation
python benchmarks/run_benchmark.py

# 4. Launch OpenAI-compatible proxy and Streamlit cockpit
uvicorn api.app:app --reload
streamlit run dashboard/app.py
```
