"""The songbook catalogue, from songbook-generator's public GCS manifests.

``<edition>/latest.json`` names the manifest. Its ``content_info.file_names``
are in page order, one page per song, so song *i* is on
``page_indices.body.first_page + i``. ``<edition>/changes.json``, newest first,
says when each song was added.
"""

import re
import time
import xml.etree.ElementTree as ET

import httpx
from unidecode import unidecode

from .config import KNOWN_EDITIONS, get_settings
from .models import Catalogue, CatalogueEntry, EditionInfo

_cache: dict[str, tuple[float, Catalogue]] = {}

# Skips Drive-based editions, published under mixed-case folder IDs. Also guards
# `edition` in URLs: httpx normalises dot segments, so an unchecked value walks
# out of the bucket and takes the songbook, and the prompt, with it.
_EDITION_ID = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


class CatalogueError(RuntimeError):
    pass


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", unidecode(text).lower()).strip("-")


def split_display(display: str) -> tuple[str, str | None]:
    """Split a "Title - Artist" string; titles may themselves contain " - "."""
    title, sep, artist = display.rpartition(" - ")
    if not sep:
        return display.strip(), None
    return title.strip(), artist.strip() or None


def build_catalogue(manifest: dict, edition_id: str) -> Catalogue:
    content = manifest.get("content_info") or {}
    file_names = content.get("file_names") or []
    if not file_names:
        raise CatalogueError(f"Manifest for edition '{edition_id}' lists no songs")
    page_indices = manifest.get("page_indices") or {}
    body = page_indices.get("body") or {}
    first_page = body.get("first_page")
    if not first_page:
        raise CatalogueError(
            f"Manifest for edition '{edition_id}' has no body page index"
        )

    entries = []
    for i, display in enumerate(file_names):
        title, artist = split_display(display)
        entries.append(
            CatalogueEntry(
                id=slugify(display),
                display=display,
                title=title,
                artist=artist,
                page=first_page + i,
            )
        )

    edition_meta = manifest.get("edition") or {}
    edition = EditionInfo(
        id=edition_meta.get("id") or edition_id,
        title=edition_meta.get("title") or edition_id,
        description=edition_meta.get("description") or "",
    )
    return Catalogue(
        edition=edition,
        generated_at=manifest.get("generated_at") or "",
        entries=entries,
    )


def added_dates(changes: dict, entries: list[CatalogueEntry]) -> dict[str, str]:
    """Entry id -> ``generated_at`` of the publish that last added it.

    The latest add wins: a seasonal song rotated out and back is new again.
    """
    ids = {entry.display: entry.id for entry in entries}
    added: dict[str, str] = {}
    for change in changes.get("entries") or []:
        when = change.get("generated_at")
        if not isinstance(when, str):
            continue
        for display in change.get("added") or []:
            entry_id = ids.get(display)
            if entry_id and entry_id not in added:
                added[entry_id] = when
    return added


def _fetch_added(base: str, entries: list[CatalogueEntry]) -> dict[str, str]:
    # Best effort: an edition without a changelog still has a catalogue.
    try:
        changes = httpx.get(f"{base}/changes.json", timeout=20).raise_for_status()
        return added_dates(changes.json(), entries)
    except (httpx.HTTPError, ValueError, AttributeError, TypeError):
        return {}


def fetch_catalogue(
    edition: str | None = None, *, ttl: float | None = None
) -> Catalogue:
    settings = get_settings()
    edition = edition or settings.default_edition
    # Before the cache lookup, so a rejected value can never take a slot either.
    if not _EDITION_ID.match(edition):
        raise CatalogueError(f"Unknown edition '{edition}'")
    ttl = settings.catalogue_cache_ttl if ttl is None else ttl

    cached = _cache.get(edition)
    if cached and time.monotonic() - cached[0] < ttl:
        return cached[1]

    base = f"{settings.bucket_base_url}/{edition}"
    try:
        latest = httpx.get(f"{base}/latest.json", timeout=20).raise_for_status().json()
        manifest_filename = latest.get("manifest_filename")
        if not manifest_filename:
            raise CatalogueError(
                f"latest.json for edition '{edition}' has no manifest_filename"
            )
        manifest = (
            httpx.get(f"{base}/{manifest_filename}", timeout=20)
            .raise_for_status()
            .json()
        )
    except httpx.HTTPStatusError as e:
        if e.response.status_code == 404:
            raise CatalogueError(
                f"No published songbook found for edition '{edition}'"
            ) from e
        raise CatalogueError(f"Failed to fetch catalogue for '{edition}': {e}") from e
    except httpx.HTTPError as e:
        raise CatalogueError(f"Failed to fetch catalogue for '{edition}': {e}") from e

    catalogue = build_catalogue(manifest, edition)
    catalogue.added = _fetch_added(base, catalogue.entries)
    _cache[edition] = (time.monotonic(), catalogue)
    return catalogue


def clear_cache() -> None:
    _cache.clear()


def list_editions() -> list[EditionInfo]:
    """Discover editions from the public bucket listing, with a static fallback."""
    settings = get_settings()
    try:
        resp = httpx.get(
            settings.bucket_base_url, params={"delimiter": "/"}, timeout=20
        )
        resp.raise_for_status()
        root = ET.fromstring(resp.text)
        ns = root.tag.partition("}")[0] + "}" if root.tag.startswith("{") else ""
        ids = sorted(
            prefix.text.rstrip("/")
            for el in root.iter(f"{ns}CommonPrefixes")
            if (prefix := el.find(f"{ns}Prefix")) is not None
            and prefix.text
            and _EDITION_ID.match(prefix.text.rstrip("/"))
        )
        if ids:
            return [EditionInfo(id=i, title=i) for i in ids]
    except (httpx.HTTPError, ET.ParseError):
        pass
    return [EditionInfo(id=i, title=i) for i in KNOWN_EDITIONS]
