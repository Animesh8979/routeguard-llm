from contextlib import closing
from pathlib import Path
import sqlite3

from streamlit.testing.v1 import AppTest


def test_interactive_replay_does_not_cache_prompts_or_mix_in_benchmark(tmp_path, monkeypatch):
    monkeypatch.setenv("ROUTEGUARD_DATA_DIR", str(tmp_path))
    app_file = Path(__file__).resolve().parents[1] / "dashboard" / "app.py"
    app = AppTest.from_file(str(app_file), default_timeout=60).run()
    assert not app.exception
    app.button[0].click().run()
    assert not app.exception
    assert app.session_state["last_result"]["data"]["invoice_id"] == "INV-2026-909"
    with closing(sqlite3.connect(tmp_path / "cache.db")) as conn:
        assert conn.execute("SELECT count(*) FROM cache_entries").fetchone() == (0,)
    app.button[1].click().run()
    assert not app.exception
    assert app.session_state["last_eval"]["eval_cases_total"] == 60
    with closing(sqlite3.connect(tmp_path / "ledger.db")) as conn:
        assert conn.execute("SELECT count(*) FROM request_logs").fetchone() == (1,)
