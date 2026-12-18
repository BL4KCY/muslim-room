from sqlalchemy import or_, update
from sqlmodel import Session

from app.modules.users.model import User

FREE_DOWNLOAD_LIMIT = 3


def try_consume_download(session: Session, user_id: int) -> int | None:
  """Atomically take one download slot; return the new count, or None if at limit."""
  stmt = (
    update(User)
    .where(
      User.id == user_id,
      or_(User.is_pro.is_(True), User.download_count < FREE_DOWNLOAD_LIMIT),
    )
    .values(download_count=User.download_count + 1)
    .returning(User.download_count)
  )
  new_count = session.exec(stmt).scalar_one_or_none()
  session.commit()
  return new_count
