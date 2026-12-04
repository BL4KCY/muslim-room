from typing import Annotated

from fastapi import APIRouter, Depends, Security
from redis_fastapi import AsyncRedisDep

from app.dependences import SessionDep
from app.modules.users.model import User
from app.modules.users.schema import UserResponse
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


@router.get("/{user_id}/verify")
async def verify_email(
  user_id: int, code: str, session: SessionDep, redis: AsyncRedisDep
):
  await verify_email_code(user_id, code, session, redis)
  return {"message": f"User {user_id} verified successfully"}
