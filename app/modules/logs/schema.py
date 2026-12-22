from typing import Annotated

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field


class ClientAction(BaseModel):
  name: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_.]{0,49}$")]
  # When it happened on the device: offline actions are sent later.
  occurred_at: AwareDatetime
  # What it was about, such as a surah number. Never personal data.
  target: Annotated[str, Field(max_length=100)] | None = None


class ClientActions(BaseModel):
  model_config = ConfigDict(
    json_schema_extra={
      "examples": [
        {
          "actions": [
            {
              "name": "playback.pause",
              "occurred_at": "2026-12-21T19:00:00Z",
              "target": "surah:18",
            }
          ]
        }
      ]
    }
  )

  actions: Annotated[list[ClientAction], Field(min_length=1, max_length=100)]
