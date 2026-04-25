from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import Session, or_, select

from app.db import get_session
from app.deps import current_user
from app.models import Friend, User

router = APIRouter(prefix="/api/users", tags=["users"])


class UserHit(BaseModel):
    id: str
    display_name: str
    email: str
    is_friend: bool


@router.get("/search", response_model=list[UserHit])
def search_users(
    q: str = "",
    user: User = Depends(current_user),
    db: Session = Depends(get_session),
):
    q = q.strip()
    if len(q) < 2:
        return []
    like = f"%{q}%"
    rows = db.exec(
        select(User)
        .where(User.id != user.id)
        .where(or_(User.display_name.ilike(like), User.email.ilike(like)))  # type: ignore[attr-defined]
        .limit(10)
    ).all()

    friend_ids = {
        f.linked_user_id
        for f in db.exec(
            select(Friend).where(Friend.owner_id == user.id)
        ).all()
        if f.linked_user_id
    }

    return [
        UserHit(
            id=u.id,
            display_name=u.display_name,
            email=u.email,
            is_friend=u.id in friend_ids,
        )
        for u in rows
    ]
