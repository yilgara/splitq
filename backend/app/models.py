import uuid
from datetime import datetime
from enum import Enum
from typing import Optional

from sqlmodel import Field, SQLModel


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.utcnow()


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: str = Field(default_factory=_uuid, primary_key=True)
    email: str = Field(unique=True, index=True)
    password_hash: str
    display_name: str
    avatar_url: Optional[str] = None
    bunq_user_id: Optional[str] = None
    bunq_api_key: Optional[str] = None  # TODO: encrypt at rest
    bunq_context: Optional[str] = None  # TODO: encrypt at rest
    created_at: datetime = Field(default_factory=_now)
    last_login_at: Optional[datetime] = None


class AuthSession(SQLModel, table=True):
    __tablename__ = "sessions"

    id: str = Field(default_factory=_uuid, primary_key=True)
    user_id: str = Field(foreign_key="users.id", index=True)
    token_hash: str = Field(unique=True, index=True)
    expires_at: datetime
    created_at: datetime = Field(default_factory=_now)
    user_agent: Optional[str] = None


class Settings(SQLModel, table=True):
    __tablename__ = "settings"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    auto_send_request: bool = False
    nudge_enabled: bool = True
    quiet_hours_start: Optional[str] = None  # "22:00"
    quiet_hours_end: Optional[str] = None    # "08:00"
    max_nudge_level: int = 5
    # Social-spending goal: monthly cap + which Split categories count as social.
    monthly_social_budget: Optional[float] = None
    social_categories: Optional[str] = None  # JSON list, e.g. ["food","drinks"]
    last_goal_warning_at: Optional[datetime] = None
    last_goal_warning_level: Optional[str] = None  # "warn" | "over"


class Friend(SQLModel, table=True):
    __tablename__ = "friends"

    id: str = Field(default_factory=_uuid, primary_key=True)
    owner_id: str = Field(foreign_key="users.id", index=True)
    name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    iban: Optional[str] = None
    bunq_alias: Optional[str] = None
    linked_user_id: Optional[str] = Field(default=None, foreign_key="users.id")
    created_at: datetime = Field(default_factory=_now)


class Split(SQLModel, table=True):
    __tablename__ = "splits"

    id: str = Field(default_factory=_uuid, primary_key=True)
    creator_id: str = Field(foreign_key="users.id", index=True)
    title: str
    total_amount: float
    currency: str = "EUR"
    kind: str = Field(default="request", index=True)  # "request" | "send"
    receipt_id: Optional[str] = None
    category: Optional[str] = None  # e.g. food, transport, drinks, groceries, rent, fun, other
    location: Optional[str] = None  # free-form place name, e.g. "Café de Klos, Amsterdam"
    lat: Optional[float] = None
    lon: Optional[float] = None
    created_at: datetime = Field(default_factory=_now)


class ChatMessage(SQLModel, table=True):
    __tablename__ = "chat_messages"

    id: str = Field(default_factory=_uuid, primary_key=True)
    user_id: str = Field(foreign_key="users.id", index=True)
    role: str  # "user" | "assistant"
    content: str
    has_image: bool = False
    created_at: datetime = Field(default_factory=_now, index=True)


class DebtStatus(str, Enum):
    open = "open"
    paid = "paid"
    forgiven = "forgiven"
    written_off = "written_off"
    snoozed = "snoozed"
    declined = "declined"


class Notification(SQLModel, table=True):
    __tablename__ = "notifications"

    id: str = Field(default_factory=_uuid, primary_key=True)
    user_id: str = Field(foreign_key="users.id", index=True)  # recipient
    debt_id: Optional[str] = Field(default=None, foreign_key="debts.id", index=True)
    kind: str  # "incoming_nudge" | "outgoing_nudge"
    title: str
    body: str
    amount: Optional[float] = None
    currency: Optional[str] = None
    nudge_level: int = 0
    created_at: datetime = Field(default_factory=_now, index=True)
    read_at: Optional[datetime] = None


class Debt(SQLModel, table=True):
    __tablename__ = "debts"

    id: str = Field(default_factory=_uuid, primary_key=True)
    split_id: Optional[str] = Field(default=None, foreign_key="splits.id", index=True)
    creditor_id: str = Field(foreign_key="users.id", index=True)
    debtor_friend_id: str = Field(foreign_key="friends.id", index=True)
    amount: float
    currency: str = "EUR"
    reason: Optional[str] = None
    status: DebtStatus = Field(default=DebtStatus.open, index=True)
    due_at: Optional[datetime] = None
    snoozed_until: Optional[datetime] = None
    bunq_request_id: Optional[str] = None
    bunq_payment_id: Optional[str] = None
    nudge_level: int = 0
    last_nudge_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=_now)
    settled_at: Optional[datetime] = None
