"""Background loop that auto-nudges debts as they cross reminder thresholds.

Every TICK_SECONDS the worker scans open debts. For each one whose
`last_nudge_at` (or `created_at`) is older than the next threshold for its
current `nudge_level`, it sends a bunq RequestInquiry on behalf of the
creditor, bumps `nudge_level`, and stamps `last_nudge_at`.

Manual nudges via POST /api/debts/{id}/nudge keep working in parallel — they
just advance the same fields.
"""
from __future__ import annotations

import asyncio
from datetime import datetime

from sqlmodel import Session, select

from app.db import engine
from app.models import Debt, DebtStatus, Friend, User
from app.routes.debts import (
    REMINDER_THRESHOLDS,
    _emit_nudge_notifications,
    _push_bunq_nudge,
)
from app.routes.goals import maybe_emit_goal_notification

TICK_SECONDS = 60


def _run_once() -> int:
    sent = 0
    with Session(engine) as db:
        rows = db.exec(
            select(Debt).where(Debt.status == DebtStatus.open)
        ).all()
        now = datetime.utcnow()
        for d in rows:
            if d.nudge_level >= len(REMINDER_THRESHOLDS):
                continue
            base = d.last_nudge_at or d.created_at
            secs = (now - base).total_seconds()
            if secs < REMINDER_THRESHOLDS[d.nudge_level]:
                continue
            user = db.get(User, d.creditor_id)
            friend = db.get(Friend, d.debtor_friend_id)
            if not user or not friend:
                continue
            # bunq is best-effort: try it if the creditor has a key, but
            # always advance state so the nudge shows in the Notifications
            # popover as an in-app event.
            if user.bunq_context:
                rid = _push_bunq_nudge(user, friend, d)
                if rid:
                    d.bunq_request_id = str(rid)
            _emit_nudge_notifications(db, user, friend, d, auto=True)
            d.nudge_level = min(d.nudge_level + 1, len(REMINDER_THRESHOLDS))
            d.last_nudge_at = now
            db.add(d)
            sent += 1
        if sent:
            db.commit()

        # Goal-warning sweep — once per tick per user, self-throttles to 24h.
        users = db.exec(select(User)).all()
        goal_warns = 0
        for u in users:
            try:
                if maybe_emit_goal_notification(db, u):
                    goal_warns += 1
            except Exception as e:
                print(f"[goal-watcher] {u.id}: {e}")
        if goal_warns:
            db.commit()
            print(f"[goal-watcher] emitted {goal_warns} warning(s)")
    return sent


async def auto_nudge_loop() -> None:
    while True:
        try:
            n = await asyncio.to_thread(_run_once)
            if n:
                print(f"[reminder-worker] sent {n} auto-nudge(s)")
        except Exception as e:
            print(f"[reminder-worker] tick failed: {e}")
        await asyncio.sleep(TICK_SECONDS)
