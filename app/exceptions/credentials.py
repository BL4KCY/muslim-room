from fastapi import HTTPException, status


class CredentialsException(HTTPException):
	def __init__(self, e: Exception = None):
		super().__init__(
			status_code=status.HTTP_401_UNAUTHORIZED,
			detail=f"Could not validate credentials {e}",
			headers={"WWW-Authenticate": "Bearer"},
		)

class FailedEmailVerificationException(HTTPException):
	def __init__(self, e: Exception = None):
		super().__init__(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail=f"Failed to send verification email {e}",
		)

class InvalidVerificationCodeException(HTTPException):
	def __init__(self):
		super().__init__(
			status_code=status.HTTP_400_BAD_REQUEST,
			detail="Invalid or expired verification code",
		)