"""Explore a deterministic routing decision and benchmark it against the replay suite."""
from __future__ import annotations

import os
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import pandas as pd
import streamlit as st

from routeguard.cache import SemanticCache
from routeguard.eval_harness import GatewayRuntime, handle_request, run_eval_suite
from routeguard.ledger import TelemetryLedger
from routeguard.providers import DeterministicReplayProvider
from routeguard.router import HybridComplexityRouter
from routeguard.security import MAX_PROMPT_CHARS

st.set_page_config(page_title="RouteGuard | Routing replay", layout="wide")
st.title("RouteGuard")
st.caption("Local replay · Responses come from a deterministic provider. Costs are estimates.")
data_dir = Path(os.environ.get("ROUTEGUARD_DATA_DIR", "data_runtime/dashboard"))
ledger = TelemetryLedger(data_dir / "ledger.db")
if "tester_id" not in st.session_state:
    st.session_state.tester_id = uuid4().hex

tester, history, benchmark = st.tabs(["Test a prompt", "Request metrics", "Regression suite"])
with tester:
    with st.form("live_test"):
        prompt = st.text_area("Prompt", "Extract invoice fields into JSON. Invoice INV-2026-909 | Vendor: RazorPay | Total: Rs. 2,400.50",
                              max_chars=MAX_PROMPT_CHARS)
        schema = st.selectbox("Output", ["Plain text", "InvoiceExtraction", "SupportTicketTriage"], index=1)
        submitted = st.form_submit_button("Run replay")
    if submitted:
        st.session_state.pop("last_result", None)
        if not prompt.strip() or len(prompt) > MAX_PROMPT_CHARS:
            st.warning(f"Enter a prompt of 1 to {MAX_PROMPT_CHARS:,} characters.")
        else:
            rt = GatewayRuntime(cache=SemanticCache(data_dir / "cache.db"), ledger=ledger,
                                router=HybridComplexityRouter(), provider=DeterministicReplayProvider())
            st.session_state.last_result = handle_request(
                rt, prompt=prompt, schema_name=None if schema == "Plain text" else schema,
                tenant_id=st.session_state.tester_id, use_cache=False)
    result = st.session_state.get("last_result")
    if result:
        if result["blocked"]:
            st.warning("Prompt blocked · " + ", ".join(result["block_reasons"]))
        else:
            st.subheader("Response")
            if result["data"] is not None:
                st.json(result["data"])
            elif result["text"]:
                st.code(result["text"], language=None)
            else:
                st.warning("The provider did not produce a valid response.")
            st.caption(f"Tier: {result['tier_selected']} · Estimated cost: ${result['actual_cost_usd']:.6f} · "
                       f"Latency: {result['latency_ms']:.1f} ms · Repair attempts: {result['repair_attempts']}")

with history:
    metrics = ledger.get_metrics()
    if metrics["total_requests"]:
        requests, savings, blocked = st.columns(3)
        requests.metric("Recorded requests", f"{metrics['total_requests']:,}")
        savings.metric("Estimated savings vs frontier", f"{metrics['cost_savings_pct']:.1f}%")
        blocked.metric("Blocked prompts", f"{metrics['injections_blocked']:,}")
        st.subheader("Requests by model tier")
        st.bar_chart(pd.Series(metrics["tier_distribution"], name="Requests"))
    else:
        st.info("Run a prompt to see request metrics.")

with benchmark:
    st.write("Run 60 fixed cases and 15 cache probes in a fresh workspace. Results are separate from request metrics.")
    if st.button("Run regression suite"):
        with st.spinner("Evaluating the replay provider…"), TemporaryDirectory() as tmp:
            st.session_state.last_eval = run_eval_suite(tmp)
    if "last_eval" in st.session_state:
        report = st.session_state.last_eval
        cases, first, repaired = st.columns(3)
        cases.metric("Evaluation cases", report["eval_cases_total"])
        first.metric("Valid on first attempt", f"{report['raw_first_shot_valid_pct']:.1f}%")
        repaired.metric("Valid after repair", f"{report['healed_schema_valid_pct']:.1f}%")
        st.caption(f"{report['schema_cases']} schema cases · {report['repeat_cache_hits']} of "
                   f"{report['repeat_queries_tested']} repeat probes served from cache.")
