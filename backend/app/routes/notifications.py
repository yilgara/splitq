from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from app.db import get_session
from app.deps import current_user
from app.models import Notification, User

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


class NotificationOut(BaseModel):
    id: str
    debt_id: str | None
    kind: str
    title: str
    body: str
    amount: float | None
    currency: str | None
    nudge_level: int
    created_at: datetime
    read_at: datetime | None


def _out(n: Notification) -> NotificationOut:
    return NotificationOut(
        id=n.id,
        debt_id=n.debt_id,
        kind=n.kind,
        title=n.title,
        body=n.body,
        amount=n.amount,
        currency=n.currency,
        nudge_level=n.nudge_level,
        created_at=n.created_at,
        read_at=n.read_at,
    )


@router.get("", response_model=list[NotificationOut])
def list_notifications(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    rows = db.exec(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())  # type: ignore[attr-defined]
    ).all()
    return [_out(n) for n in rows[:50]]


@router.post("/{nid}/read", response_model=NotificationOut)
def mark_read(
    nid: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    n = db.get(Notification, nid)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "notification not found")
    if not n.read_at:
        n.read_at = datetime.utcnow()
        db.add(n)
        db.commit()
        db.refresh(n)
    return _out(n)


@router.delete("/{nid}")
def dismiss(
    nid: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    n = db.get(Notification, nid)
    if not n or n.user_id != user.id:
        raise HTTPException(404, "notification not found")
    db.delete(n)
    db.commit()
    return {"ok": True}


@router.post("/read-all")
def mark_all_read(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    rows = db.exec(
        select(Notification)
        .where(Notification.user_id == user.id)
        .where(Notification.read_at == None)  # noqa: E711
    ).all()
    now = datetime.utcnow()
    for n in rows:
        n.read_at = now
        db.add(n)
    db.commit()
    return {"ok": True, "count": len(rows)}
