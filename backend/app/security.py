import hashlib
import secrets
from datetime import datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

_ph = PasswordHasher()

SESSION_TTL = timedelta(days=30)


def hash_password(pw: str) -> str:
    return _ph.hash(pw)


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, pw)
    except VerifyMismatchError:
        return False


def new_token() -> tuple[str, str, datetime]:
    """Returns (plaintext_token, sha256_hash, expires_at)."""
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    return token, token_hash, datetime.utcnow() + SESSION_TTL


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
