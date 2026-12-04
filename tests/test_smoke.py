def test_api_routes_are_registered(client):
  paths = client.get("/openapi.json").json()["paths"]
  assert "/api/v1/auth/token" in paths
  assert "/api/v1/users/me" in paths
