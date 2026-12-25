"""APScheduler jobs: pre-market news sweep, EOD price pull, weekly refresh.

Jobs are idempotent and record their health in the `sources` table. Times are
IST-ish (server local); adjust as needed. The scheduler is optional — the API
runs without it and every job is also reachable on-demand via REST.
"""
from __future__ import annotations

from datetime import date

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

from app.crawlers.bhavcopy import run_eod_pull
from app.crawlers.news import run_news_sweep
from app.db import session


def _job_news() -> None:
    with session() as conn:
        run_news_sweep(conn)


def _job_eod() -> None:
    with session() as conn:
        try:
            run_eod_pull(conn, date.today())
        except Exception:
            pass  # health recorded inside run_eod_pull


def build_scheduler() -> BackgroundScheduler:
    sched = BackgroundScheduler(timezone="Asia/Kolkata")
    # Pre-market news sweep ~08:00
    sched.add_job(_job_news, CronTrigger(hour=8, minute=0), id="news_sweep",
                  replace_existing=True)
    # EOD price + NAV pull after close ~18:30
    sched.add_job(_job_eod, CronTrigger(hour=18, minute=30), id="eod_pull",
                  replace_existing=True)
    # Weekly fundamentals refresh Sunday 09:00 (placeholder hook for M6 crawler)
    return sched
