from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session

from app.db import get_session
from app.deps import current_user
from app.models import User
from app.services import bunq as bunq_svc

router = APIRouter(prefix="/api/bunq", tags=["bunq"])


class ConnectIn(BaseModel):
    api_key: str


class TopupIn(BaseModel):
    amount: float = 1000.0


class BunqStatus(BaseModel):
    connected: bool
    iban: str | None = None
    balance: float | None = None
    currency: str | None = None


def _save(db: Session, user: User, api_key: str, context_json: str) -> None:
    user.bunq_api_key = api_key
    user.bunq_context = context_json
    db.add(user)
    db.commit()


@router.get("/status", response_model=BunqStatus)
def status(user: User = Depends(current_user)):
    if not user.bunq_context:
        return BunqStatus(connected=False)
    try:
        acc = bunq_svc.get_primary_account(user.bunq_context)
    except Exception as e:
        import traceback
        print(f"[bunq status] EXCEPTION: {type(e).__name__}: {e}")
        traceback.print_exc()
        return BunqStatus(connected=True)
    if not acc:
        return BunqStatus(connected=True)
    return BunqStatus(
        connected=True,
        iban=acc["iban"],
        balance=acc["balance"],
        currency=acc["currency"],
    )


@router.post("/connect", response_model=BunqStatus)
def connect(
    body: ConnectIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    try:
        ctx_json = bunq_svc.handshake(body.api_key, description=f"splitq-{user.email}")
    except Exception as e:
        raise HTTPException(400, f"bunq handshake failed: {e}")
    _save(db, user, body.api_key, ctx_json)
    return status(user)  # type: ignore[arg-type]


@router.post("/connect-sandbox", response_model=BunqStatus)
async def connect_sandbox(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    """Mint a fresh sandbox user, wire it up, and seed €500 via sugardaddy."""
    try:
        api_key = await bunq_svc.create_sandbox_user()
        ctx_json = bunq_svc.handshake(api_key, description=f"splitq-{user.email}")
    except Exception as e:
        raise HTTPException(500, f"bunq sandbox connect failed: {e}")
    _save(db, user, api_key, ctx_json)
    try:
        bunq_svc.topup_sugardaddy(ctx_json, 500.0)
    except Exception as e:
        print(f"[bunq] initial topup failed (non-fatal): {e}")
    return status(user)  # type: ignore[arg-type]


@router.post("/topup", response_model=BunqStatus)
def topup(
    body: TopupIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    if not user.bunq_context:
        raise HTTPException(400, "bunq not connected")
    if body.amount <= 0 or body.amount > 10000:
        raise HTTPException(400, "amount must be between 0 and 10000")
    try:
        bunq_svc.topup_sugardaddy(user.bunq_context, body.amount)
    except Exception as e:
        raise HTTPException(500, f"topup failed: {e}")
    return status(user)  # type: ignore[arg-type]


@router.post("/disconnect", response_model=BunqStatus)
def disconnect(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    user.bunq_api_key = None
    user.bunq_context = None
    db.add(user)
    db.commit()
    return BunqStatus(connected=False)


