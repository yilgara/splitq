from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field as PField
from sqlmodel import Session, select

from app.db import get_session
from app.deps import current_user
from app.models import Debt, DebtStatus, Friend, Split, User

router = APIRouter(prefix="/api/splits", tags=["splits"])


class DebtShare(BaseModel):
    friend_id: str
    amount: float
    reason: str | None = None
    due_at: datetime | None = None


class SplitIn(BaseModel):
    title: str
    total_amount: float
    currency: str = "EUR"
    kind: str = "request"  # "request" | "send"
    category: str | None = None
    location: str | None = None
    lat: float | None = None
    lon: float | None = None
    shares: list[DebtShare] = PField(min_length=1)


class DebtOut(BaseModel):
    id: str
    split_id: str | None
    debtor_friend_id: str
    debtor_user_id: str | None
    debtor_name: str
    amount: float
    currency: str
    reason: str | None
    status: DebtStatus
    due_at: datetime | None


class SplitOut(BaseModel):
    id: str
    title: str
    total_amount: float
    currency: str
    kind: str
    category: str | None
    location: str | None
    lat: float | None
    lon: float | None
    created_at: datetime
    creator_id: str
    creator_name: str
    debts: list[DebtOut]


def _enrich_debts(db: Session, debts: list[Debt]) -> list[DebtOut]:
    out: list[DebtOut] = []
    for d in debts:
        f = db.get(Friend, d.debtor_friend_id)
        out.append(
            DebtOut(
                id=d.id,
                split_id=d.split_id,
                debtor_friend_id=d.debtor_friend_id,
                debtor_user_id=f.linked_user_id if f else None,
                debtor_name=f.name if f else "friend",
                amount=d.amount,
                currency=d.currency,
                reason=d.reason,
                status=d.status,
                due_at=d.due_at,
            )
        )
    return out


def _split_out(db: Session, s: Split, debts: list[Debt]) -> SplitOut:
    creator = db.get(User, s.creator_id)
    return SplitOut(
        id=s.id,
        title=s.title,
        total_amount=s.total_amount,
        currency=s.currency,
        kind=getattr(s, "kind", "request") or "request",
        category=getattr(s, "category", None),
        location=getattr(s, "location", None),
        lat=getattr(s, "lat", None),
        lon=getattr(s, "lon", None),
        created_at=s.created_at,
        creator_id=s.creator_id,
        creator_name=creator.display_name if creator else "someone",
        debts=_enrich_debts(db, debts),
    )


@router.get("", response_model=list[SplitOut])
def list_splits(
    direction: str = "all",
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    split_ids: set[str] | None = None
    if direction in ("i_owe", "all"):
        my_friend_ids = [
            f.id
            for f in db.exec(
                select(Friend).where(Friend.linked_user_id == user.id)
            ).all()
        ]
        if my_friend_ids:
            debtor_debts = db.exec(
                select(Debt).where(Debt.debtor_friend_id.in_(my_friend_ids))  # type: ignore[attr-defined]
            ).all()
            debtor_split_ids = {d.split_id for d in debtor_debts if d.split_id}
        else:
            debtor_split_ids = set()
        if direction == "i_owe":
            split_ids = debtor_split_ids
    if direction == "i_am_owed":
        split_ids = None

    q = select(Split)
    if direction == "i_am_owed":
        q = q.where(Split.creator_id == user.id)
    elif direction == "i_owe":
        if not split_ids:
            return []
        q = q.where(Split.id.in_(split_ids))  # type: ignore[attr-defined]
    else:  # all
        my_splits_q = select(Split.id).where(Split.creator_id == user.id)
        mine_ids = {row for row in db.exec(my_splits_q).all()}
        all_ids = mine_ids | debtor_split_ids
        if not all_ids:
            return []
        q = q.where(Split.id.in_(all_ids))  # type: ignore[attr-defined]

    q = q.order_by(Split.created_at.desc())  # type: ignore[attr-defined]
    rows = db.exec(q).all()
    out: list[SplitOut] = []
    for s in rows:
        debts = db.exec(select(Debt).where(Debt.split_id == s.id)).all()
        out.append(_split_out(db, s, debts))
    return out


@router.post("", response_model=SplitOut, status_code=201)
def create_split(
    body: SplitIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    friend_ids = {s.friend_id for s in body.shares}
    friends = db.exec(
        select(Friend)
        .where(Friend.owner_id == user.id)
        .where(Friend.id.in_(friend_ids))  # type: ignore[attr-defined]
    ).all()
    if len(friends) != len(friend_ids):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "one or more friends not found")

    kind = body.kind if body.kind in ("request", "send") else "request"
    split = Split(
        creator_id=user.id,
        title=body.title,
        total_amount=body.total_amount,
        currency=body.currency,
        kind=kind,
        category=body.category,
        location=body.location,
        lat=body.lat,
        lon=body.lon,
    )
    db.add(split)
    db.flush()

    debts: list[Debt] = []
    for s in body.shares:
        d = Debt(
            split_id=split.id,
            creditor_id=user.id,
            debtor_friend_id=s.friend_id,
            amount=s.amount,
            currency=body.currency,
            reason=s.reason,
            due_at=s.due_at,
            status=DebtStatus.paid if kind == "send" else DebtStatus.open,
            settled_at=datetime.utcnow() if kind == "send" else None,
        )
        db.add(d)
        debts.append(d)
    db.commit()
    for d in debts:
        db.refresh(d)
    db.refresh(split)

    return _split_out(db, split, debts)
