"""Social-spending goal: monthly budget on hangout categories.

The watcher in reminder_worker calls compute_goal_status() per user and emits
a Notification when the user crosses warn/over thresholds (throttled to one
per 24h per level).
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from app.db import get_session
from app.deps import current_user
from app.models import Debt, DebtStatus, Notification, Settings, Split, User

router = APIRouter(prefix="/api/goals", tags=["goals"])

DEFAULT_SOCIAL_CATEGORIES = ["food", "drinks", "fun", "shopping", "transport"]
WARN_PCT = 0.8


def _settings(db: Session, user_id: str) -> Settings:
    s = db.get(Settings, user_id)
    if not s:
        s = Settings(user_id=user_id)
        db.add(s)
        db.commit()
        db.refresh(s)
    return s


def _social_categories(s: Settings) -> list[str]:
    if not s.social_categories:
        return list(DEFAULT_SOCIAL_CATEGORIES)
    try:
        v = json.loads(s.social_categories)
        return [c for c in v if isinstance(c, str)] or list(DEFAULT_SOCIAL_CATEGORIES)
    except Exception:
        return list(DEFAULT_SOCIAL_CATEGORIES)


def compute_goal_status(db: Session, user_id: str) -> dict:
    s = _settings(db, user_id)
    cats = _social_categories(s)
    budget = s.monthly_social_budget
    cutoff = datetime.utcnow() - timedelta(days=30)

    # pull every split where user is creator OR a linked debtor in last 30d
    splits = db.exec(
        select(Split).where(Split.created_at >= cutoff)
    ).all()

    spent = 0.0
    by_cat: dict[str, float] = {}
    for sp in splits:
        if sp.category and sp.category not in cats:
            continue
        if not sp.category:
            continue
        debts = db.exec(select(Debt).where(Debt.split_id == sp.id)).all()
        # creator's own share in a "request" is total - sum(debts)
        if sp.creator_id == user_id:
            if sp.kind == "send":
                share = sp.total_amount
            else:
                owed = sum(d.amount for d in debts)
                share = max(sp.total_amount - owed, 0.0)
            spent += share
            by_cat[sp.category] = by_cat.get(sp.category, 0.0) + share
            continue
        # otherwise check if user is the debtor on any of the debts via linked friend
        for d in debts:
            from app.models import Friend  # local import
            f = db.get(Friend, d.debtor_friend_id)
            if f and f.linked_user_id == user_id:
                share = d.amount if sp.kind == "request" else 0.0
                spent += share
                by_cat[sp.category] = by_cat.get(sp.category, 0.0) + share
                break

    pct = (spent / budget) if (budget and budget > 0) else 0.0
    if not budget:
        level = "unset"
    elif pct >= 1.0:
        level = "over"
    elif pct >= WARN_PCT:
        level = "warn"
    else:
        level = "ok"

    return {
        "budget": budget,
        "categories": cats,
        "spent_30d": round(spent, 2),
        "by_category": {k: round(v, 2) for k, v in by_cat.items()},
        "pct": round(pct, 3),
        "level": level,
    }


def maybe_emit_goal_notification(db: Session, user: User) -> bool:
    """Create a goal_warning notification when level transitions to warn/over,
    throttled to once per 24h per level. Returns True if a row was added."""
    status = compute_goal_status(db, user.id)
    level = status["level"]
    if level not in ("warn", "over"):
        return False
    s = _settings(db, user.id)
    now = datetime.utcnow()
    if (
        s.last_goal_warning_at
        and s.last_goal_warning_level == level
        and (now - s.last_goal_warning_at) < timedelta(hours=24)
    ):
        return False
    spent = status["spent_30d"]
    budget = status["budget"]
    pct = int(status["pct"] * 100)
    if level == "over":
        title = "You're over your social budget"
        body = (
            f"You've spent €{spent:.2f} on hangouts in the last 30 days "
            f"({pct}% of your €{budget:.0f} cap). Time to slow down a bit."
        )
    else:
        title = "Heads-up on social spending"
        body = (
            f"You've used €{spent:.2f} of your €{budget:.0f} monthly social "
            f"budget ({pct}%). Want to dial back hangouts this week?"
        )
    db.add(
        Notification(
            user_id=user.id,
            kind="goal_over" if level == "over" else "goal_warn",
            title=title,
            body=body,
            amount=spent,
            currency="EUR",
            nudge_level=0,
        )
    )
    s.last_goal_warning_at = now
    s.last_goal_warning_level = level
    db.add(s)
    return True


class GoalIn(BaseModel):
    monthly_social_budget: float | None = None
    social_categories: list[str] | None = None


class GoalStatusOut(BaseModel):
    budget: float | None
    categories: list[str]
    spent_30d: float
    by_category: dict[str, float]
    pct: float
    level: str


@router.get("/status", response_model=GoalStatusOut)
def get_status(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    return compute_goal_status(db, user.id)


@router.post("", response_model=GoalStatusOut)
def set_goal(
    body: GoalIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    s = _settings(db, user.id)
    fields = body.model_fields_set
    if "monthly_social_budget" in fields:
        v = body.monthly_social_budget
        if v is not None and v < 0:
            raise HTTPException(400, "budget must be non-negative")
        s.monthly_social_budget = v if (v is not None and v > 0) else None
        if s.monthly_social_budget is None:
            s.last_goal_warning_at = None
            s.last_goal_warning_level = None
    if "social_categories" in fields:
        if body.social_categories is None:
            s.social_categories = None
        else:
            valid = [c for c in body.social_categories if isinstance(c, str) and c]
            s.social_categories = json.dumps(valid) if valid else None
    db.add(s)
    # also clear any unread goal notifications when goal is removed
    if "monthly_social_budget" in fields and s.monthly_social_budget is None:
        for n in db.exec(
            select(Notification).where(
                Notification.user_id == user.id,
                Notification.kind.in_(["goal_warn", "goal_over"]),
            )
        ).all():
            db.delete(n)
    db.commit()
    return compute_goal_status(db, user.id)
