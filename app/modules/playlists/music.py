"""Quran recitations from mp3quran.net (public API, no key)."""

import time
from typing import Annotated, Protocol
from urllib.parse import urlparse

import httpx
from fastapi import Depends, HTTPException, status
from pydantic import BaseModel

API_URL = "https://www.mp3quran.net/api/v3"
AUDIO_DOMAIN = "mp3quran.net"
CACHE_SECONDS = 3600
TIMEOUT_SECONDS = 10


class Reciter(BaseModel):
  id: int
  name: str


class Surah(BaseModel):
  number: int
  name: str


class Moshaf(BaseModel):
  """One recorded reading of a reciter."""

  id: int
  name: str
  surahs: list[Surah]


class ReciterDetail(Reciter):
  moshafs: list[Moshaf]


class TrackSource(BaseModel):
  title: str
  reciter_name: str
  audio_url: str


class MusicCatalog(Protocol):
  async def search_reciters(self, search: str) -> list[Reciter]: ...

  async def get_reciter(self, reciter_id: int) -> ReciterDetail: ...

  async def resolve(
    self, reciter_id: int, moshaf_id: int, surah_number: int
  ) -> TrackSource: ...


def _is_trusted(url: str) -> bool:
  parsed = urlparse(url)
  host = parsed.hostname or ""
  return parsed.scheme == "https" and (
    host == AUDIO_DOMAIN or host.endswith(f".{AUDIO_DOMAIN}")
  )


class Mp3QuranCatalog:
  def __init__(self) -> None:
    self._reciters: dict[int, dict] = {}
    self._surahs: dict[int, str] = {}
    self._expires = 0.0

  async def _load(self) -> None:
    if time.monotonic() < self._expires:
      return
    try:
      async with httpx.AsyncClient(
        timeout=TIMEOUT_SECONDS, follow_redirects=True
      ) as client:
        params = {"language": "eng"}
        reciters = await client.get(f"{API_URL}/reciters", params=params)
        surahs = await client.get(f"{API_URL}/suwar", params=params)
        reciters.raise_for_status()
        surahs.raise_for_status()
        self._reciters = {item["id"]: item for item in reciters.json()["reciters"]}
        self._surahs = {
          item["id"]: item["name"].strip() for item in surahs.json()["suwar"]
        }
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
      raise HTTPException(
        status.HTTP_502_BAD_GATEWAY, detail="the recitation service is unavailable"
      ) from exc
    self._expires = time.monotonic() + CACHE_SECONDS

  async def search_reciters(self, search: str) -> list[Reciter]:
    await self._load()
    needle = search.strip().lower()
    return sorted(
      (
        Reciter(id=item["id"], name=item["name"])
        for item in self._reciters.values()
        if needle in item["name"].lower()
      ),
      key=lambda reciter: reciter.name,
    )

  def _surah_numbers(self, moshaf: dict) -> list[int]:
    return [int(n) for n in moshaf["surah_list"].split(",") if n.strip().isdigit()]

  async def get_reciter(self, reciter_id: int) -> ReciterDetail:
    await self._load()
    item = self._reciters.get(reciter_id)
    if item is None:
      raise HTTPException(status.HTTP_404_NOT_FOUND, detail="reciter not found")
    return ReciterDetail(
      id=item["id"],
      name=item["name"],
      moshafs=[
        Moshaf(
          id=moshaf["id"],
          name=moshaf["name"],
          surahs=[
            Surah(number=n, name=self._surahs.get(n, f"Surah {n}"))
            for n in self._surah_numbers(moshaf)
          ],
        )
        for moshaf in item["moshaf"]
      ],
    )

  async def resolve(
    self, reciter_id: int, moshaf_id: int, surah_number: int
  ) -> TrackSource:
    await self._load()
    item = self._reciters.get(reciter_id)
    moshafs = item["moshaf"] if item else []
    moshaf = next((m for m in moshafs if m["id"] == moshaf_id), None)
    if moshaf is None or surah_number not in self._surah_numbers(moshaf):
      raise HTTPException(
        status.HTTP_422_UNPROCESSABLE_CONTENT, detail="unknown recitation"
      )
    url = f"{moshaf['server'].rstrip('/')}/{surah_number:03d}.mp3"
    if not _is_trusted(url):
      raise HTTPException(
        status.HTTP_502_BAD_GATEWAY, detail="unexpected audio address"
      )
    return TrackSource(
      title=self._surahs.get(surah_number, f"Surah {surah_number}"),
      reciter_name=item["name"],
      audio_url=url,
    )


_catalog = Mp3QuranCatalog()


def get_music_catalog() -> MusicCatalog:
  return _catalog


MusicDep = Annotated[MusicCatalog, Depends(get_music_catalog)]
