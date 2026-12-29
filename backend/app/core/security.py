from datetime import datetime, timedelta, timezone
import hashlib
import re
import secrets
from typing import Any

from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
import bcrypt
import jwt

from app.core.config import settings

# REG-09: Argon2id password hasher
_argon2_hasher = PasswordHasher(
    time_cost=2,
    memory_cost=65536,
    parallelism=2,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)

COMMON_PASSWORDS = frozenset(
    {
        "123456789012",
        "password1234",
        "qwertyuiop12",
        "garudacerdas",
        "garudacerdas1",
        "indonesia123",
        "admin1234567",
        "rahasia12345",
        "111111111111",
        "000000000000",
        "abcdef123456",
        "iloveyou1234",
    }
)

_E164_REGEX = re.compile(r"^\+[1-9]\d{7,14}$")


def hash_password(password: str) -> str:
    return _argon2_hasher.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    if password_hash.startswith("$argon2"):
        try:
            return _argon2_hasher.verify(password_hash, plain_password)
        except (VerifyMismatchError, VerificationError, InvalidHashError):
            return False
    # Graceful verification fallback for legacy bcrypt hashes
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except ValueError:
        return False


def validate_registration_password(password: str) -> str | None:
    if len(password) < 12:
        return "Password minimal 12 karakter."
    lowered = password.strip().lower()
    if lowered in COMMON_PASSWORDS or len(set(lowered)) <= 3:
        return "Password terlalu umum. Gunakan kombinasi huruf, angka, atau simbol."
    return None


def normalize_phone_e164(raw_phone: str | None) -> str | None:
    if not raw_phone:
        return None
    cleaned = re.sub(r"[\s\-().]", "", raw_phone.strip())
    if not cleaned:
        return None
    if cleaned.startswith("00"):
        cleaned = "+" + cleaned[2:]
    elif cleaned.startswith("0"):
        cleaned = "+62" + cleaned[1:]
    elif cleaned.startswith("62"):
        cleaned = "+" + cleaned
    elif not cleaned.startswith("+"):
        cleaned = "+62" + cleaned
    if not _E164_REGEX.match(cleaned):
        raise ValueError("Nomor HP harus valid (contoh: +6281234567890).")
    return cleaned


def generate_secure_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(user_id: str, role: str, roles: list[str] | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "roles": roles or [role],
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    return jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )
