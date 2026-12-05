import secrets


def generate_verification_code(length: int = 8) -> str:
  """Generate a random verification code.
  Args:
          length (int): Length of the verification code. Default is 8.
  Returns:
          str: A random verification code consisting of digits.
  """
  return str(secrets.randbelow(10**length)).zfill(length)
