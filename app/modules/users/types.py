from enum import StrEnum
from typing import Annotated

from pydantic import Field

Username = Annotated[str, Field(pattern=r"^[a-zA-Z][a-zA-Z0-9_]{2,19}$")]

# Up to five words, with letters (and their accents) from any language.
_NAME_WORD = r"\p{L}[\p{L}\p{M}]{0,29}"
FullName = Annotated[
  str, Field(pattern=rf"^{_NAME_WORD}(?:[ '’-]{_NAME_WORD}){{0,4}}$")
]


Password = Annotated[str, Field(min_length=8, max_length=128)]


class JoinMethod(StrEnum):
  PASSWORD_OAUTH = "password"

  GOOGLE_OAUTH = "google"

  DISCORD_OAUTH = "discord"

  MICROSOFT_OAUTH = "microsoft"

  FACEBOOK_OAUTH = "facebook"

  GITHUB_OAUTH = "github"


class City(StrEnum):
  CASABLANCA = "Casablanca"
  RABAT = "Rabat"
  SIDI_SLIMANE = "Sidi_Slimane"
  BERLIN = "Berlin"
  BEN_GUERIR = "BenGuerir"
  GUERCIF = "Guercif"
  TAOUJDATE = "Taoujdate"
  MARRAKECH = "Marrakech"
  SIDI_BIBI = "Sidi_Bibi"
  KHMISSATE = "Khmissate"
  GLOBAL = "Global"


class ProPlan(StrEnum):
  MONTHLY = "monthly"
  YEARLY = "yearly"
  LIFETIME = "lifetime"
