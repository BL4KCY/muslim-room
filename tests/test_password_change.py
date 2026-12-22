from tests.test_login import add_user


def login(client, username="alice", password="secret-pass"):
  r = client.post(
    "/api/v1/auth/token", data={"username": username, "password": password}
  )
  assert r.status_code == 200
  return r.json()["access_token"]


def test_password_change_success(client, session):
  add_user(session, username="alice")
  token = login(client)
  r = client.post(
    "/api/v1/users/me/password",
    headers={"Authorization": f"Bearer {token}"},
    json={"old_password": "secret-pass", "new_password": "newsecret"},
  )
  assert r.status_code == 200
  assert (
    client.post(
      "/api/v1/auth/token", data={"username": "alice", "password": "secret-pass"}
    ).status_code
    == 401
  )
  assert (
    client.post(
      "/api/v1/auth/token", data={"username": "alice", "password": "newsecret"}
    ).status_code
    == 200
  )


def test_password_change_wrong_old_password(client, session):
  add_user(session, username="alice")
  token = login(client)
  r = client.post(
    "/api/v1/users/me/password",
    headers={"Authorization": f"Bearer {token}"},
    json={"old_password": "wrong", "new_password": "newsecret"},
  )
  assert r.status_code == 401
