class UnresponsiveConnection(Exception):
  """The client did not send its first (auth) message in time."""

  def __init__(self, message: str = "unresponsive connection"):
    super().__init__(message)


class AuthenticationFailed(Exception):
  """The auth message was invalid, or the session behind it has ended."""


class TooManyMessages(Exception):
  """The client is flooding the server."""
