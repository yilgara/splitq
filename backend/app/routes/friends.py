from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlmodel import Session, select

from app.db import get_session
from app.deps import current_user
from app.models import Friend, User

router = APIRouter(prefix="/api/friends", tags=["friends"])


class FriendIn(BaseModel):
    name: str
    email: EmailStr
    phone: str | None = None
    iban: str | None = None
    bunq_alias: str | None = None


class FriendOut(BaseModel):
    id: str
    name: str
    email: str | None
    phone: str | None
    iban: str | None
    bunq_alias: str | None
    linked_user_id: str | None


def _out(f: Friend) -> FriendOut:
    return FriendOut(
        id=f.id,
        name=f.name,
        email=f.email,
        phone=f.phone,
        iban=f.iban,
        bunq_alias=f.bunq_alias,
        linked_user_id=f.linked_user_id,
    )


@router.get("", response_model=list[FriendOut])
def list_friends(
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    rows = db.exec(select(Friend).where(Friend.owner_id == user.id)).all()
    return [_out(f) for f in rows]


@router.post("", response_model=FriendOut, status_code=201)
def create_friend(
    body: FriendIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    if body.email == user.email:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "you can't add yourself")

    other = db.exec(select(User).where(User.email == body.email)).first()
    if not other:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            "no Splitq user with that email — ask them to sign up first",
        )

    existing = db.exec(
        select(Friend)
        .where(Friend.owner_id == user.id)
        .where(Friend.email == body.email)
    ).first()
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "friend already added")

    f = Friend(
        owner_id=user.id,
        name=body.name,
        email=body.email,
        phone=body.phone,
        iban=body.iban,
        bunq_alias=body.bunq_alias,
        linked_user_id=other.id,
    )
    db.add(f)

    reciprocal = db.exec(
        select(Friend)
        .where(Friend.owner_id == other.id)
        .where(Friend.email == user.email)
    ).first()
    if not reciprocal:
        db.add(
            Friend(
                owner_id=other.id,
                name=user.display_name,
                email=user.email,
                linked_user_id=user.id,
            )
        )

    db.commit()
    db.refresh(f)
    return _out(f)


@router.delete("/{friend_id}", status_code=204)
def delete_friend(
    friend_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    f = db.get(Friend, friend_id)
    if not f or f.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "friend not found")
    db.delete(f)
    db.commit()
