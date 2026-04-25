from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi import status as http_status
from pydantic import BaseModel
from sqlmodel import Session, select

from app.db import get_session
from app.deps import current_user
from app.models import Debt, DebtStatus, Friend, Notification, User
from app.services import bunq as bunq_svc

router = APIRouter(prefix="/api/debts", tags=["debts"])


class DebtOut(BaseModel):
    id: str
    split_id: str | None
    debtor_friend_id: str
    amount: float
    currency: str
    reason: str | None
    status: DebtStatus
    due_at: datetime | None
    snoozed_until: datetime | None
    nudge_level: int
    created_at: datetime
    settled_at: datetime | None


def _out(d: Debt) -> DebtOut:
    return DebtOut(
        id=d.id,
        split_id=d.split_id,
        debtor_friend_id=d.debtor_friend_id,
        amount=d.amount,
        currency=d.currency,
        reason=d.reason,
        status=d.status,
        due_at=d.due_at,
        snoozed_until=d.snoozed_until,
        nudge_level=d.nudge_level,
        created_at=d.created_at,
        settled_at=d.settled_at,
    )


def _load(db: Session, debt_id: str, user: User, allow_debtor: bool = False) -> Debt:
    d = db.get(Debt, debt_id)
    if not d:
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "debt not found")
    if d.creditor_id == user.id:
        return d
    if allow_debtor:
        f = db.get(Friend, d.debtor_friend_id)
        if f and f.linked_user_id == user.id:
            return d
    raise HTTPException(http_status.HTTP_404_NOT_FOUND, "debt not found")


@router.get("", response_model=list[DebtOut])
def list_debts(
    status: DebtStatus | None = None,
    direction: str = "owed_to_me",
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    if direction == "i_owe":
        friend_ids = [
            f.id
            for f in db.exec(
                select(Friend).where(Friend.linked_user_id == user.id)
            ).all()
        ]
        if not friend_ids:
            return []
        q = select(Debt).where(Debt.debtor_friend_id.in_(friend_ids))  # type: ignore[attr-defined]
    else:
        q = select(Debt).where(Debt.creditor_id == user.id)
    if status:
        q = q.where(Debt.status == status)
    rows = db.exec(q).all()
    return [_out(d) for d in rows]


class SnoozeIn(BaseModel):
    until: datetime


@router.post("/{debt_id}/settle", response_model=DebtOut)
def settle_debt(
    debt_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    d = _load(db, debt_id, user, allow_debtor=True)
    d.status = DebtStatus.paid
    d.settled_at = datetime.utcnow()
    db.add(d)
    db.commit()
    db.refresh(d)
    return _out(d)


@router.post("/{debt_id}/snooze", response_model=DebtOut)
def snooze_debt(
    debt_id: str,
    body: SnoozeIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    d = _load(db, debt_id, user)
    d.status = DebtStatus.snoozed
    d.snoozed_until = body.until
    db.add(d)
    db.commit()
    db.refresh(d)
    return _out(d)


@router.post("/{debt_id}/decline", response_model=DebtOut)
def decline_debt(
    debt_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    d = db.get(Debt, debt_id)
    if not d:
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "debt not found")
    f = db.get(Friend, d.debtor_friend_id)
    if not (f and f.linked_user_id == user.id):
        raise HTTPException(http_status.HTTP_404_NOT_FOUND, "debt not found")
    d.status = DebtStatus.declined
    d.settled_at = datetime.utcnow()
    db.add(d)
    db.commit()
    db.refresh(d)
    return _out(d)


# Thresholds in seconds. First entry (10 min) is for testing the bunq push flow.
REMINDER_THRESHOLDS = [
    10 * 60,
    1 * 86400,
    3 * 86400,
    7 * 86400,
    14 * 86400,
    21 * 86400,
]


class ReminderOut(BaseModel):
    debt_id: str
    split_id: str | None
    debtor_friend_id: str
    debtor_name: str
    amount: float
    currency: str
    reason: str | None
    title: str | None
    nudge_level: int
    next_threshold_seconds: int
    seconds_since_last: int
    created_at: datetime
    last_nudge_at: datetime | None


RECENT_NUDGE_WINDOW = 24 * 3600  # show auto/manual nudges in popover for 24h


def _due_threshold(d: Debt) -> tuple[int, int] | None:
    """Return (threshold, secs_since) for popover display.

    Surfaces a debt if either:
    - It is currently due (next threshold crossed), or
    - It was nudged within RECENT_NUDGE_WINDOW (so the user sees the activity).
    """
    base = d.last_nudge_at or d.created_at
    secs = int((datetime.utcnow() - base).total_seconds())
    next_idx = d.nudge_level
    if next_idx < len(REMINDER_THRESHOLDS):
        threshold = REMINDER_THRESHOLDS[next_idx]
        if secs >= threshold:
            return threshold, secs
    if d.last_nudge_at is not None and secs <= RECENT_NUDGE_WINDOW:
        next_threshold = (
            REMINDER_THRESHOLDS[next_idx]
            if next_idx < len(REMINDER_THRESHOLDS)
            else REMINDER_THRESHOLDS[-1]
        )
        return next_threshold, secs
    return None


@router.get("/reminders", response_model=list[ReminderOut])
def list_reminders(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    from app.models import Split  # local import to avoid cycle
    rows = db.exec(
        select(Debt)
        .where(Debt.creditor_id == user.id)
        .where(Debt.status == DebtStatus.open)
    ).all()
    out: list[ReminderOut] = []
    for d in rows:
        due = _due_threshold(d)
        if not due:
            continue
        threshold, secs = due
        f = db.get(Friend, d.debtor_friend_id)
        s = db.get(Split, d.split_id) if d.split_id else None
        out.append(
            ReminderOut(
                debt_id=d.id,
                split_id=d.split_id,
                debtor_friend_id=d.debtor_friend_id,
                debtor_name=f.name if f else "friend",
                amount=d.amount,
                currency=d.currency,
                reason=d.reason,
                title=s.title if s else None,
                nudge_level=d.nudge_level,
                next_threshold_seconds=threshold,
                seconds_since_last=secs,
                created_at=d.created_at,
                last_nudge_at=d.last_nudge_at,
            )
        )
    out.sort(key=lambda r: r.seconds_since_last, reverse=True)
    return out


def _friend_alias(f: Friend) -> dict | None:
    if f.bunq_alias and "@" in f.bunq_alias:
        return {"type": "EMAIL", "value": f.bunq_alias, "name": f.name}
    if f.email:
        return {"type": "EMAIL", "value": f.email, "name": f.name}
    if f.phone:
        return {"type": "PHONE_NUMBER", "value": f.phone, "name": f.name}
    if f.iban:
        return {"type": "IBAN", "value": f.iban, "name": f.name}
    return None


# Per-level copy. Index = level after increment (1..6).
# Tone escalates: friendly heads-up → firm → final notice.
_INCOMING_TONE: list[tuple[str, str]] = [
    # (title_template, body_template) — uses {creditor}, {amount}, {reason}
    ("{creditor} is asking for {amount}",
     "Heads-up — are you planning to pay {amount} for {reason}? No rush."),
    ("Reminder: {amount} to {creditor}",
     "It's been a day. Are you planning to pay {amount} for {reason}?"),
    ("Still waiting: {amount} to {creditor}",
     "Three days now. Could you sort out {amount} for {reason} when you get a sec?"),
    ("A week overdue: {amount} to {creditor}",
     "It's been a week. Please settle {amount} for {reason} or let them know what's up."),
    ("Two weeks overdue: {amount} to {creditor}",
     "Two weeks have passed. {creditor} is asking you to pay {amount} for {reason}."),
    ("Final notice: {amount} to {creditor}",
     "Three weeks. This is the last reminder for {amount} ({reason}). Time to settle up."),
]

_OUTGOING_TONE: list[tuple[str, str]] = [
    ("Reminder sent to {friend}",
     "Gentle nudge — {friend} owes you {amount} for {reason}."),
    ("1‑day reminder sent to {friend}",
     "{friend} owes you {amount} for {reason}. They've been pinged again."),
    ("3‑day reminder sent to {friend}",
     "Third nudge to {friend} for {amount} ({reason}). Tone is firmer now."),
    ("7‑day reminder sent to {friend}",
     "{friend} is a week late on {amount} for {reason}. They got a direct ask."),
    ("14‑day reminder sent to {friend}",
     "Two weeks. {friend} got an urgent reminder for {amount} ({reason})."),
    ("Final notice sent to {friend}",
     "Three weeks. {friend} got a final notice for {amount} ({reason})."),
]


def _emit_nudge_notifications(
    db: Session,
    creditor: User,
    friend: Friend,
    debt: Debt,
    auto: bool,
) -> None:
    """Write Notification rows for both sides of a nudge.

    Title/body escalate with `nudge_level` (1=gentle … 6=final notice).
    """
    reason = debt.reason or "a split"
    amount_str = f"{debt.currency} {debt.amount:.2f}"
    new_level = min(debt.nudge_level + 1, len(_INCOMING_TONE))
    idx = new_level - 1

    in_title, in_body = _INCOMING_TONE[idx]
    out_title, out_body = _OUTGOING_TONE[idx]

    fmt_in = {"creditor": creditor.display_name, "amount": amount_str, "reason": reason}
    fmt_out = {"friend": friend.name, "amount": amount_str, "reason": reason}

    if friend.linked_user_id:
        db.add(
            Notification(
                user_id=friend.linked_user_id,
                debt_id=debt.id,
                kind="incoming_nudge",
                title=in_title.format(**fmt_in),
                body=in_body.format(**fmt_in),
                amount=debt.amount,
                currency=debt.currency,
                nudge_level=new_level,
            )
        )

    out_title_final = out_title.format(**fmt_out)
    if not auto:
        out_title_final = out_title_final.replace("Reminder", "Manual reminder", 1)

    db.add(
        Notification(
            user_id=creditor.id,
            debt_id=debt.id,
            kind="outgoing_nudge",
            title=out_title_final,
            body=out_body.format(**fmt_out),
            amount=debt.amount,
            currency=debt.currency,
            nudge_level=new_level,
        )
    )


def _push_bunq_nudge(user: User, friend: Friend, debt: Debt) -> int | None:
    ctx = user.bunq_context
    if not ctx:
        return None
    alias = _friend_alias(friend)
    if not alias:
        return None
    try:
        rid = bunq_svc.create_request(
            ctx,
            amount=debt.amount,
            currency=debt.currency,
            from_alias=alias,
            description=(debt.reason or "splitq reminder")[:140],
        )
        return rid
    except Exception as e:
        print(f"[bunq nudge] failed: {e}")
        return None


@router.post("/{debt_id}/nudge", response_model=DebtOut)
def nudge_debt(
    debt_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    d = _load(db, debt_id, user)
    if d.status != DebtStatus.open:
        raise HTTPException(400, "can only nudge open debts")
    f = db.get(Friend, d.debtor_friend_id)
    # bunq delivery is best-effort. If the user has connected bunq AND the
    # debtor has a usable alias, also push a RequestInquiry. Otherwise the
    # nudge stays purely in-app — visible in the Notifications popover.
    if user.bunq_context and f:
        rid = _push_bunq_nudge(user, f, d)
        if rid:
            d.bunq_request_id = str(rid)
    if f:
        _emit_nudge_notifications(db, user, f, d, auto=False)
    d.nudge_level = min(d.nudge_level + 1, len(REMINDER_THRESHOLDS))
    d.last_nudge_at = datetime.utcnow()
    db.add(d)
    db.commit()
    db.refresh(d)
    return _out(d)


@router.post("/{debt_id}/forgive", response_model=DebtOut)
def forgive_debt(
    debt_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    d = _load(db, debt_id, user)
    d.status = DebtStatus.forgiven
    d.settled_at = datetime.utcnow()
    db.add(d)
    db.commit()
    db.refresh(d)
    return _out(d)
