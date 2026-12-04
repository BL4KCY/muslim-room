import jwt
import pytest
from jwt.exceptions import InvalidSignatureError, MissingRequiredClaimError

from app.core.config import get_settings
from app.core.security import create_access_token, decode_access_token


def test_access_token_is_str_and_decodes():
  token = create_access_token({"sub": "alice"})
  assert isinstance(token, str)
  assert decode_access_token(token)["sub"] == "alice"


def test_create_access_token_does_not_mutate_payload():
  payload = {"sub": "alice"}
  create_access_token(payload)
  assert payload == {"sub": "alice"}


def test_token_without_exp_is_rejected():
  secret = get_settings().secret_key.get_secret_value()
  token = jwt.encode({"sub": "alice"}, secret, "HS256")
  with pytest.raises(MissingRequiredClaimError):
    decode_access_token(token)


def test_token_with_wrong_signature_is_rejected():
  token = jwt.encode({"sub": "alice"}, "wrong-secret-value-123456789", "HS256")
  with pytest.raises(InvalidSignatureError):
    decode_access_token(token)
