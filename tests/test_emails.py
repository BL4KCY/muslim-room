import re

import pytest

from app.utils.email_send import render_reset_password_email, render_verification_email

CODE = "12345678"
TOKEN = "kX3v9_Tq-7LmZ2wR8sYb1NcV5pHd4GjF6aQe0UiO8fLw"


@pytest.mark.parametrize(
  ("html", "secret"),
  [
    (render_verification_email("alice", CODE), CODE),
    (render_reset_password_email("alice", TOKEN), TOKEN),
  ],
)
def test_email_has_the_code_to_copy_and_no_link(html, secret):
  assert html.count(secret) == 1
  # Alone in its element, so selecting it copies nothing else.
  assert f">{secret}</span>" in html
  assert "Press and hold to copy" in html
  # Only the support address can be clicked.
  assert re.findall(r'href="([^:"]*:)', html) == ["mailto:"]
  assert "http" not in html
