def test_openapi_contains_testing_examples(client):
  schema = client.get("/openapi.json").json()["components"]["schemas"]

  assert schema["UserCreate"]["examples"][0]["username"] == "alice"
  assert schema["UserCreate"]["examples"][0]["email"] == "alice@example.com"
  assert schema["VerificationRequest"]["examples"][0]["code"] == "12345678"
  assert schema["ForgotPasswordRequest"]["examples"][0]["email"] == "alice@example.com"
  assert schema["ResetPasswordRequest"]["examples"][0]["new_password"] == "newsecret"
