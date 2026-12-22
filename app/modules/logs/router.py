from typing import Annotated

from fastapi import APIRouter, Depends, Request, status

from app.core.action_log import client_info, log_action
from app.modules.logs.schema import ClientActions
from app.modules.users.model import User
from app.modules.users.router import get_current_active_user

router = APIRouter(prefix="/logs", tags=["logs"])


@router.post(
  "/actions",
  status_code=status.HTTP_204_NO_CONTENT,
  summary="Log actions that happened only on the device",
)
def log_client_actions(
  body: ClientActions,
  request: Request,
  current_user: Annotated[User, Depends(get_current_active_user)],
) -> None:
  client = client_info(request.headers)
  for action in body.actions:
    log_action(
      f"client.{action.name}",
      occurred_at=action.occurred_at,
      target=action.target,
      user_id=current_user.id,
      **client,
    )
