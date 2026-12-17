"""Purpose-bound authentication tags prevent substitution between fields."""

import hashlib
import hmac
import json
import secrets

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .config import key

if key is None or len(key) != 32:
    raise RuntimeError("Укажите POLIS_KEY (32 байта в hex).")


def derive(label: str) -> bytes:
    return hmac.digest(key, ("polis/v1/" + label).encode(), "sha256")


cipher = AESGCM(derive("encryption"))


def sign(label: str, value: str) -> bytes:
    return hmac.digest(derive(label), value.encode(), "sha256")


def session_id(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


def encrypt(label: str, value: bytes) -> bytes:
    nonce = secrets.token_bytes(12)
    return nonce + cipher.encrypt(nonce, value, label.encode())


def decrypt(label: str, value: bytes) -> bytes:
    return cipher.decrypt(value[:12], value[12:], label.encode())


def pack(label: str, value: dict) -> bytes:
    return encrypt(label, json.dumps(value, ensure_ascii=False).encode())


def unpack(label: str, value: bytes) -> dict:
    return json.loads(decrypt(label, value))
