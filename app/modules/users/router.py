from typing import Annotated

from fastapi import APIRouter, Depends, Security
from redis_fastapi import AsyncRedisDep

from app.core.rate_limit import make_rate_limit
from app.dependences import SessionDep
from app.modules.users.model import User
from app.modules.users.schema import UserResponse, VerificationRequest
from app.modules.users.service import get_current_user, verify_email_code

router = APIRouter(prefix="/users", tags=["users"])


async def get_current_active_user(
  current_user: Annotated[User, Security(get_current_user, scopes=["me"])],
):
  return current_user


@router.get("/me", response_model=UserResponse)
def my_profile(
  current_user: Annotated[User, Depends(get_current_active_user)],
) -> UserResponse:
  return current_user


verify_rate_limit = make_rate_limit(5, 60)


@router.post("/{user_id}/verify", dependencies=[Depends(verify_rate_limit)])
async def verify_email(
  user_id: int,
  body: VerificationRequest,
  session: SessionDep,
  redis: AsyncRedisDep,
):
  await verify_email_code(user_id, body.code, session, redis)
  return {"message": f"User {user_id} verified successfully"}
