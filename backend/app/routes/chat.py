from datetime import datetime

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from app.config import ANTHROPIC_API_KEY
from app.db import get_session
from app.deps import current_user
from app.models import ChatMessage, Debt, DebtStatus, Friend, Split, User

router = APIRouter(prefix="/api/chat", tags=["chat"])

SYSTEM_PROMPT = (
    "You are Splitq, a friendly agentic assistant that helps users split bills, "
    "track who owes whom, and settle up with friends. Keep answers short and warm. "
    "When a user shares a receipt photo, read the merchant, total, currency, and "
    "line items you can see, then propose a split. "
    "You have tools to actually act: use list_friends to resolve names the user "
    "mentions (match case-insensitively, prefer the closest match), list_debts / "
    "list_splits to answer questions, create_split to send new requests, and "
    "settle_debt / decline_debt when the user confirms, list_reminders to surface "
    "overdue debts (1/3/7/14/21-day escalation), and nudge_debt to send a reminder. "
    "Use create_split when the user wants to REQUEST money (someone owes them), "
    "use send_money when the user wants to SEND money to someone. "
    "Never invent a friend_id — always call list_friends first. "
    "Before calling create_split or send_money, you MUST have both a `category` "
    "(one of: food, transport, drinks, groceries, rent, fun, shopping, other) and a `location` "
    "(free-form place name like 'Café de Klos, Amsterdam'). If the user has not "
    "given them, ASK in a friendly one-sentence question first. Never call the "
    "tool without these. Never invent them. "
    "Always summarise in one sentence after a tool call so the user knows what happened."
)


TOOLS = [
    {
        "name": "list_friends",
        "description": "List the current user's friends (names, emails, and ids).",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "list_debts",
        "description": "List debts. direction=owed_to_me returns what others owe you; direction=i_owe returns what you owe others.",
        "input_schema": {
            "type": "object",
            "properties": {
                "direction": {
                    "type": "string",
                    "enum": ["owed_to_me", "i_owe"],
                    "default": "owed_to_me",
                },
                "only_open": {"type": "boolean", "default": True},
            },
        },
    },
    {
        "name": "list_splits",
        "description": "List splits involving the user. direction: all | i_owe | i_am_owed.",
        "input_schema": {
            "type": "object",
            "properties": {
                "direction": {
                    "type": "string",
                    "enum": ["all", "i_owe", "i_am_owed"],
                    "default": "all",
                }
            },
        },
    },
    {
        "name": "create_split",
        "description": (
            "Create a new split request. Each listed friend is charged `amount_per_person`. "
            "Use friend_ids returned by list_friends."
        ),
        "input_schema": {
            "type": "object",
            "required": ["title", "amount_per_person", "friend_ids", "category", "location"],
            "properties": {
                "title": {"type": "string"},
                "amount_per_person": {"type": "number"},
                "currency": {"type": "string", "default": "EUR"},
                "friend_ids": {
                    "type": "array",
                    "items": {"type": "string"},
                    "minItems": 1,
                },
                "reason": {"type": "string"},
                "category": {
                    "type": "string",
                    "enum": ["food", "transport", "drinks", "groceries", "rent", "fun", "shopping", "other"],
                    "description": "Purpose of the split. Ask the user if not provided.",
                },
                "location": {
                    "type": "string",
                    "description": "Free-form place name, e.g. 'Café de Klos, Amsterdam'. Ask the user if not provided.",
                },
            },
        },
    },
    {
        "name": "send_money",
        "description": (
            "Send money to one or more friends (you are paying them). Records each "
            "debt as already paid. Use for 'send 20 to mo', 'pay sam 50', etc."
        ),
        "input_schema": {
            "type": "object",
            "required": ["title", "amount_per_person", "friend_ids", "category", "location"],
            "properties": {
                "title": {"type": "string"},
                "amount_per_person": {"type": "number"},
                "currency": {"type": "string", "default": "EUR"},
                "friend_ids": {"type": "array", "items": {"type": "string"}, "minItems": 1},
                "reason": {"type": "string"},
                "category": {
                    "type": "string",
                    "enum": ["food", "transport", "drinks", "groceries", "rent", "fun", "shopping", "other"],
                    "description": "Purpose of the payment. Ask the user if not provided.",
                },
                "location": {
                    "type": "string",
                    "description": "Free-form place name, e.g. 'Café de Klos, Amsterdam'. Ask the user if not provided.",
                },
            },
        },
    },
    {
        "name": "list_reminders",
        "description": "List open debts that are due for a nudge based on the 1/3/7/14/21-day schedule.",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "nudge_debt",
        "description": "Send a reminder for a single open debt. Bumps the nudge level and resets the timer.",
        "input_schema": {
            "type": "object",
            "required": ["debt_id"],
            "properties": {"debt_id": {"type": "string"}},
        },
    },
    {
        "name": "settle_debt",
        "description": "Mark a debt as paid. Works when the user is either creditor or debtor.",
        "input_schema": {
            "type": "object",
            "required": ["debt_id"],
            "properties": {"debt_id": {"type": "string"}},
        },
    },
    {
        "name": "decline_debt",
        "description": "Decline a debt you owe. Only the debtor can call this.",
        "input_schema": {
            "type": "object",
            "required": ["debt_id"],
            "properties": {"debt_id": {"type": "string"}},
        },
    },
]


def _tool_list_friends(db: Session, user: User) -> list[dict]:
    rows = db.exec(select(Friend).where(Friend.owner_id == user.id)).all()
    return [
        {"id": f.id, "name": f.name, "email": f.email, "linked": bool(f.linked_user_id)}
        for f in rows
    ]


def _tool_list_debts(db: Session, user: User, direction: str = "owed_to_me", only_open: bool = True) -> list[dict]:
    if direction == "i_owe":
        friend_ids = [
            f.id
            for f in db.exec(select(Friend).where(Friend.linked_user_id == user.id)).all()
        ]
        if not friend_ids:
            return []
        q = select(Debt).where(Debt.debtor_friend_id.in_(friend_ids))  # type: ignore[attr-defined]
    else:
        q = select(Debt).where(Debt.creditor_id == user.id)
    if only_open:
        q = q.where(Debt.status == DebtStatus.open)
    rows = db.exec(q).all()
    out = []
    for d in rows:
        f = db.get(Friend, d.debtor_friend_id)
        out.append({
            "id": d.id,
            "amount": d.amount,
            "currency": d.currency,
            "status": d.status.value,
            "reason": d.reason,
            "debtor_name": f.name if f else None,
            "created_at": d.created_at.isoformat(),
        })
    return out


def _tool_list_splits(db: Session, user: User, direction: str = "all") -> list[dict]:
    my_friend_ids = [
        f.id for f in db.exec(select(Friend).where(Friend.linked_user_id == user.id)).all()
    ]
    debtor_debts = (
        db.exec(select(Debt).where(Debt.debtor_friend_id.in_(my_friend_ids))).all()  # type: ignore[attr-defined]
        if my_friend_ids
        else []
    )
    debtor_split_ids = {d.split_id for d in debtor_debts if d.split_id}
    mine_ids = {s.id for s in db.exec(select(Split).where(Split.creator_id == user.id)).all()}
    if direction == "i_am_owed":
        ids = mine_ids
    elif direction == "i_owe":
        ids = debtor_split_ids
    else:
        ids = mine_ids | debtor_split_ids
    if not ids:
        return []
    rows = db.exec(select(Split).where(Split.id.in_(ids))).all()  # type: ignore[attr-defined]
    out = []
    for s in rows:
        debts = db.exec(select(Debt).where(Debt.split_id == s.id)).all()
        out.append({
            "id": s.id,
            "title": s.title,
            "total_amount": s.total_amount,
            "currency": s.currency,
            "creator_id": s.creator_id,
            "created_at": s.created_at.isoformat(),
            "debts": [
                {"id": d.id, "amount": d.amount, "status": d.status.value}
                for d in debts
            ],
        })
    return out


def _geocode(place: str) -> tuple[float | None, float | None]:
    try:
        with httpx.Client(timeout=5) as c:
            r = c.get(
                "https://nominatim.openstreetmap.org/search",
                params={"q": place, "format": "json", "limit": 1},
                headers={"User-Agent": "splitq/1.0"},
            )
            if r.status_code != 200:
                return None, None
            arr = r.json()
            if not arr:
                return None, None
            return float(arr[0]["lat"]), float(arr[0]["lon"])
    except Exception:
        return None, None


def _create_split_kind(
    db: Session,
    user: User,
    title: str,
    amount_per_person: float,
    friend_ids: list[str],
    kind: str,
    category: str,
    location: str,
    currency: str = "EUR",
    reason: str | None = None,
) -> dict:
    friends = db.exec(
        select(Friend)
        .where(Friend.owner_id == user.id)
        .where(Friend.id.in_(friend_ids))  # type: ignore[attr-defined]
    ).all()
    if len(friends) != len(set(friend_ids)):
        return {"error": "one or more friend_ids not found for this user"}
    lat, lon = _geocode(location) if location else (None, None)
    split = Split(
        creator_id=user.id,
        title=title,
        total_amount=amount_per_person * len(friend_ids),
        currency=currency,
        kind=kind,
        category=category,
        location=location,
        lat=lat,
        lon=lon,
    )
    db.add(split)
    db.flush()
    debt_ids = []
    for fid in friend_ids:
        d = Debt(
            split_id=split.id,
            creditor_id=user.id,
            debtor_friend_id=fid,
            amount=amount_per_person,
            currency=currency,
            reason=reason,
            status=DebtStatus.paid if kind == "send" else DebtStatus.open,
            settled_at=datetime.utcnow() if kind == "send" else None,
        )
        db.add(d)
        db.flush()
        debt_ids.append(d.id)
    db.commit()
    return {
        "ok": True,
        "kind": kind,
        "split_id": split.id,
        "total": split.total_amount,
        "debt_ids": debt_ids,
    }


def _tool_create_split(db, user, **kwargs) -> dict:
    return _create_split_kind(db, user, kind="request", **kwargs)


def _tool_send_money(db, user, **kwargs) -> dict:
    return _create_split_kind(db, user, kind="send", **kwargs)


def _tool_list_reminders(db: Session, user: User) -> list[dict]:
    from app.routes.debts import REMINDER_THRESHOLDS, _due_threshold
    rows = db.exec(
        select(Debt)
        .where(Debt.creditor_id == user.id)
        .where(Debt.status == DebtStatus.open)
    ).all()
    out = []
    for d in rows:
        due = _due_threshold(d)
        if not due:
            continue
        threshold, secs = due
        f = db.get(Friend, d.debtor_friend_id)
        s = db.get(Split, d.split_id) if d.split_id else None
        out.append({
            "debt_id": d.id,
            "debtor_name": f.name if f else "friend",
            "amount": d.amount,
            "currency": d.currency,
            "title": s.title if s else None,
            "nudge_level": d.nudge_level,
            "next_threshold_seconds": threshold,
            "seconds_since_last": secs,
            "max_level": len(REMINDER_THRESHOLDS),
        })
    return out


def _tool_nudge_debt(db: Session, user: User, debt_id: str) -> dict:
    from app.routes.debts import REMINDER_THRESHOLDS, _push_bunq_nudge
    d = db.get(Debt, debt_id)
    if not d or d.creditor_id != user.id:
        return {"error": "debt not found"}
    if d.status != DebtStatus.open:
        return {"error": "can only nudge open debts"}
    f = db.get(Friend, d.debtor_friend_id)
    rid = _push_bunq_nudge(user, f, d) if f else None
    if rid:
        d.bunq_request_id = str(rid)
    d.nudge_level = min(d.nudge_level + 1, len(REMINDER_THRESHOLDS))
    d.last_nudge_at = datetime.utcnow()
    db.add(d)
    db.commit()
    return {
        "ok": True,
        "debt_id": d.id,
        "nudge_level": d.nudge_level,
        "bunq_pushed": bool(rid),
    }


def _tool_settle_debt(db: Session, user: User, debt_id: str) -> dict:
    d = db.get(Debt, debt_id)
    if not d:
        return {"error": "debt not found"}
    if d.creditor_id != user.id:
        f = db.get(Friend, d.debtor_friend_id)
        if not (f and f.linked_user_id == user.id):
            return {"error": "not your debt"}
    d.status = DebtStatus.paid
    d.settled_at = datetime.utcnow()
    db.add(d)
    db.commit()
    return {"ok": True, "debt_id": debt_id, "status": "paid"}


def _tool_decline_debt(db: Session, user: User, debt_id: str) -> dict:
    d = db.get(Debt, debt_id)
    if not d:
        return {"error": "debt not found"}
    f = db.get(Friend, d.debtor_friend_id)
    if not (f and f.linked_user_id == user.id):
        return {"error": "only the debtor can decline"}
    d.status = DebtStatus.declined
    d.settled_at = datetime.utcnow()
    db.add(d)
    db.commit()
    return {"ok": True, "debt_id": debt_id, "status": "declined"}


def dispatch_tool(name: str, args: dict, db: Session, user: User) -> dict | list:
    if name == "list_friends":
        return _tool_list_friends(db, user)
    if name == "list_debts":
        return _tool_list_debts(db, user, **args)
    if name == "list_splits":
        return _tool_list_splits(db, user, **args)
    if name == "create_split":
        return _tool_create_split(db, user, **args)
    if name == "send_money":
        return _tool_send_money(db, user, **args)
    if name == "list_reminders":
        return _tool_list_reminders(db, user)
    if name == "nudge_debt":
        return _tool_nudge_debt(db, user, **args)
    if name == "settle_debt":
        return _tool_settle_debt(db, user, **args)
    if name == "decline_debt":
        return _tool_decline_debt(db, user, **args)
    return {"error": f"unknown tool: {name}"}


class ImageIn(BaseModel):
    media_type: str
    data: str


class ChatMsg(BaseModel):
    role: str
    content: str
    image: ImageIn | None = None


class ChatIn(BaseModel):
    messages: list[ChatMsg]


class ChatOut(BaseModel):
    reply: str


@router.post("", response_model=ChatOut)
async def chat(
    body: ChatIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    if not body.messages:
        raise HTTPException(400, "messages required")

    last_user = body.messages[-1]
    if last_user.role == "user":
        db.add(ChatMessage(
            user_id=user.id,
            role="user",
            content=last_user.content,
            has_image=bool(last_user.image),
        ))
        db.commit()

    key = ANTHROPIC_API_KEY
    if not key:
        last = body.messages[-1].content if body.messages else ""
        return ChatOut(reply=f"(LLM not configured.) You said: {last}")

    def to_content(m: ChatMsg):
        if not m.image:
            return m.content
        blocks: list[dict] = []
        blocks.append({
            "type": "image",
            "source": {
                "type": "base64",
                "media_type": m.image.media_type,
                "data": m.image.data,
            },
        })
        if m.content:
            blocks.append({"type": "text", "text": m.content})
        return blocks

    api_messages: list[dict] = [
        {
            "role": "user" if m.role == "user" else "assistant",
            "content": to_content(m),
        }
        for m in body.messages
    ]

    async with httpx.AsyncClient(timeout=60) as client:
        for _ in range(8):
            payload = {
                "model": "claude-sonnet-4-6",
                "max_tokens": 1024,
                "system": SYSTEM_PROMPT,
                "tools": TOOLS,
                "messages": api_messages,
            }
            res = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": key,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json=payload,
            )
            if res.status_code >= 400:
                raise HTTPException(502, f"llm error: {res.text[:300]}")
            data = res.json()
            blocks = data.get("content") or []
            stop = data.get("stop_reason")

            if stop == "tool_use":
                api_messages.append({"role": "assistant", "content": blocks})
                tool_results: list[dict] = []
                for b in blocks:
                    if b.get("type") != "tool_use":
                        continue
                    tname = b["name"]
                    targs = b.get("input") or {}
                    try:
                        out = dispatch_tool(tname, targs, db, user)
                    except Exception as e:
                        out = {"error": str(e)}
                    import json as _json
                    tool_results.append({
                        "type": "tool_result",
                        "tool_use_id": b["id"],
                        "content": _json.dumps(out, default=str),
                    })
                api_messages.append({"role": "user", "content": tool_results})
                continue

            text = "".join(b.get("text", "") for b in blocks if b.get("type") == "text")
            reply = text or "…"
            db.add(ChatMessage(user_id=user.id, role="assistant", content=reply))
            db.commit()
            return ChatOut(reply=reply)

    raise HTTPException(504, "tool loop exceeded")


class HistoryMsg(BaseModel):
    role: str
    content: str
    has_image: bool
    created_at: datetime


@router.get("/history", response_model=list[HistoryMsg])
def history(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
    limit: int = 100,
):
    rows = db.exec(
        select(ChatMessage)
        .where(ChatMessage.user_id == user.id)
        .order_by(ChatMessage.created_at.asc())  # type: ignore[attr-defined]
        .limit(limit)
    ).all()
    return [
        HistoryMsg(
            role=r.role,
            content=r.content,
            has_image=r.has_image,
            created_at=r.created_at,
        )
        for r in rows
    ]
