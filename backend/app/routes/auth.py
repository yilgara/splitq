from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr
from sqlmodel import Session, select

from app.db import get_session
from app.deps import current_user
from app.models import (
    AuthSession,
    ChatMessage,
    Debt,
    Friend,
    Notification,
    Settings,
    Split,
    User,
)
from app.security import hash_password, new_token, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


class SignupIn(BaseModel):
    email: EmailStr
    password: str
    display_name: str | None = None


class SigninIn(BaseModel):
    email: EmailStr
    password: str


class AuthOut(BaseModel):
    token: str
    user: dict


def _user_public(u: User) -> dict:
    return {
        "id": u.id,
        "email": u.email,
        "display_name": u.display_name,
        "avatar_url": u.avatar_url,
    }


def _issue_session(db: Session, user: User, request: Request) -> str:
    token, token_hash, expires = new_token()
    sess = AuthSession(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires,
        user_agent=request.headers.get("user-agent"),
    )
    db.add(sess)
    db.commit()
    return token


@router.post("/signup", response_model=AuthOut, status_code=201)
def signup(body: SignupIn, request: Request, db: Session = Depends(get_session)):
    if len(body.password) < 8:
        raise HTTPException(400, "password must be at least 8 characters")
    existing = db.exec(select(User).where(User.email == body.email)).first()
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "email already registered")

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        display_name=body.display_name or body.email.split("@")[0],
    )
    db.add(user)
    db.add(Settings(user_id=user.id))
    db.commit()
    db.refresh(user)

    token = _issue_session(db, user, request)
    return AuthOut(token=token, user=_user_public(user))


@router.post("/signin", response_model=AuthOut)
def signin(body: SigninIn, request: Request, db: Session = Depends(get_session)):
    user = db.exec(select(User).where(User.email == body.email)).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid email or password")

    user.last_login_at = datetime.utcnow()
    db.add(user)
    db.commit()

    token = _issue_session(db, user, request)
    return AuthOut(token=token, user=_user_public(user))


@router.post("/signout", status_code=204)
def signout(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    for s in db.exec(select(AuthSession).where(AuthSession.user_id == user.id)):
        db.delete(s)
    db.commit()


@router.get("/me")
def me(user: User = Depends(current_user)):
    return _user_public(user)


class ProfileIn(BaseModel):
    display_name: str | None = None
    email: EmailStr | None = None


@router.patch("/me")
def update_me(
    body: ProfileIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    if body.display_name is not None:
        name = body.display_name.strip()
        if not name:
            raise HTTPException(400, "name cannot be empty")
        user.display_name = name
    if body.email is not None and body.email != user.email:
        clash = db.exec(select(User).where(User.email == body.email)).first()
        if clash and clash.id != user.id:
            raise HTTPException(409, "email already in use")
        user.email = body.email
    db.add(user)
    db.commit()
    db.refresh(user)
    return _user_public(user)


@router.delete("/me", status_code=204)
def delete_me(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    """Permanently delete the current account and all owned data."""
    uid = user.id
    # owned data
    for n in db.exec(select(Notification).where(Notification.user_id == uid)).all():
        db.delete(n)
    for d in db.exec(select(Debt).where(Debt.creditor_id == uid)).all():
        db.delete(d)
    for s in db.exec(select(Split).where(Split.creator_id == uid)).all():
        db.delete(s)
    for f in db.exec(select(Friend).where(Friend.owner_id == uid)).all():
        db.delete(f)
    for m in db.exec(select(ChatMessage).where(ChatMessage.user_id == uid)).all():
        db.delete(m)
    s = db.get(Settings, uid)
    if s:
        db.delete(s)
    for sess in db.exec(select(AuthSession).where(AuthSession.user_id == uid)).all():
        db.delete(sess)
    # detach friend links pointing at this user
    for fr in db.exec(select(Friend).where(Friend.linked_user_id == uid)).all():
        fr.linked_user_id = None
        db.add(fr)
    db.delete(user)
    db.commit()
