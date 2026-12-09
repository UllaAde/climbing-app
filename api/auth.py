import bcrypt
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from hmac import compare_digest, digest
from os import getenv
from secrets import token_urlsafe
from jose import jwt, JWTError

SECURE_COOKIES = getenv("COOKIE_SECURE") == "1"
SECRET = getenv("SESSION_SECRET")
if SECRET and (len(SECRET) < 32 or SECRET == "change-me-in-production"):
    raise RuntimeError("SESSION_SECRET must contain at least 32 characters.")
if SECURE_COOKIES and not SECRET:
    raise RuntimeError("Set SESSION_SECRET when COOKIE_SECURE=1.")
SECRET = SECRET or token_urlsafe(48)
ALGORITHM = "HS256"
PASSWORD_HASH_PREFIX = "bcrypt-sha256:"

def hash_password(password: str) -> str:
    digest = sha256(password.encode()).hexdigest().encode("ascii")
    return PASSWORD_HASH_PREFIX + bcrypt.hashpw(digest, bcrypt.gensalt()).decode()

def verify_password(password: str, hashed: str) -> bool:
    if hashed.startswith(PASSWORD_HASH_PREFIX):
        digest = sha256(password.encode()).hexdigest().encode("ascii")
        return bcrypt.checkpw(digest, hashed.removeprefix(PASSWORD_HASH_PREFIX).encode())
    encoded = password.encode()
    return len(encoded) <= 72 and bcrypt.checkpw(encoded, hashed.encode())

def session_binding(password_hash: str) -> str:
    return digest(SECRET.encode(), b"session-password:" + password_hash.encode(), "sha256").hex()


def create_token(user_id: int, password_hash: str) -> str:
    payload = {
        "sub": str(user_id),
        "binding": session_binding(password_hash),
        "exp": datetime.now(timezone.utc) + timedelta(days=7)
    }
    return jwt.encode(payload, SECRET, algorithm=ALGORITHM)

def decode_token(token: str):
    try:
        payload = jwt.decode(token, SECRET, algorithms=[ALGORITHM], options={"require_exp": True})
        binding = payload.get("binding")
        if isinstance(binding, str) and len(binding) == 64 and binding.isascii():
            return int(payload["sub"]), binding
    except (JWTError, KeyError, ValueError):
        return None


def matches_password(binding: str, password_hash: str) -> bool:
    return compare_digest(binding, session_binding(password_hash))
