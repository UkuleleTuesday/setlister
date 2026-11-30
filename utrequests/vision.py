"""Extract whiteboard rows with Gemini as structured JSON.

The catalogue in the prompt only helps read handwriting; matching happens in
:mod:`utrequests.matcher`.
"""

from functools import lru_cache

import google.auth.exceptions
from google import genai
from google.genai import types
from rapidfuzz import fuzz

from .config import get_settings
from .matcher import normalize
from .models import BoardRow, Catalogue, WhiteboardExtraction

PROMPT_TEMPLATE = """\
This photo shows a whiteboard where people write song requests, one per row: \
a handwritten song title and a page number.

Extract every row from top to bottom, including crossed-out ones (set \
crossed_out=true for those). For each row:
- raw_title: exactly what is handwritten, keeping misspellings and \
abbreviations. Side annotations written next to the title (e.g. "(please \
NO!!!)") go in notes, not in the title.
- raw_page: the handwritten page number, or null if missing or unreadable.
- catalogue_guess: the board references the songbook below. If the row \
clearly corresponds to one of its entries, copy that entry's exact \
"Title - Artist" line; otherwise null. Never invent an entry that is not on \
the list.

Never merge two rows into one, and never skip a row. Ignore the column \
headers (e.g. "Song Title" / "Pg."), even when smudged or half wiped: \
they are not requests.

SONGBOOK (page | Title - Artist):
{catalogue_lines}
"""

PROMPT_NO_CATALOGUE = """\
This photo shows a whiteboard where people write song requests, one per row: \
a handwritten song title and a page number.

Extract every row from top to bottom, including crossed-out ones (set \
crossed_out=true for those). For each row:
- raw_title: exactly what is handwritten, keeping misspellings and \
abbreviations. Side annotations written next to the title (e.g. "(please \
NO!!!)") go in notes, not in the title.
- raw_page: the handwritten page number, or null if missing or unreadable.
- catalogue_guess: always null.

Never merge two rows into one, and never skip a row. Ignore the column \
headers (e.g. "Song Title" / "Pg."), even when smudged or half wiped: \
they are not requests.
"""


HEADER_WORDS = frozenset(
    {"song", "songs", "title", "titles", "songtitle", "name", "tune", "tunes"}
    | {"artist", "page", "pages", "pg", "no", "number", "request", "requests"}
)
# Smudged headers come back misread ("Song ritle"); real titles rarely consist
# only of these words, and a catalogue match overrides anyway.
HEADER_WORD_MIN_RATIO = 75.0


def _is_header_word(word: str) -> bool:
    if len(word) <= 3:
        return word in HEADER_WORDS
    return any(fuzz.ratio(word, h) >= HEADER_WORD_MIN_RATIO for h in HEADER_WORDS)


def is_column_header(row: BoardRow, catalogue: Catalogue) -> bool:
    if row.raw_page is not None or row.catalogue_guess:
        return False
    words = normalize(row.raw_title).split()
    if not words or not all(_is_header_word(w) for w in words):
        return False
    titles = {normalize(e.title) for e in catalogue.entries}
    return " ".join(words) not in titles


class VisionConfigError(RuntimeError):
    pass


class VisionError(RuntimeError):
    pass


def build_prompt(catalogue: Catalogue, *, include_catalogue: bool = True) -> str:
    if not include_catalogue:
        return PROMPT_NO_CATALOGUE
    lines = "\n".join(f"{e.page} | {e.display}" for e in catalogue.entries)
    return PROMPT_TEMPLATE.format(catalogue_lines=lines)


@lru_cache
def get_client() -> genai.Client:
    settings = get_settings()
    try:
        return genai.Client(
            vertexai=True,
            project=settings.gcp_project,
            location=settings.gcp_location,
        )
    except google.auth.exceptions.GoogleAuthError as e:
        raise VisionConfigError(
            "No Google Application Default Credentials. Run "
            "`gcloud auth application-default login` (Gemini runs through "
            f"Vertex AI in project {settings.gcp_project})."
        ) from e


def extract_rows(
    image_bytes: bytes,
    mime_type: str,
    catalogue: Catalogue,
    *,
    client: genai.Client | None = None,
    model: str | None = None,
    thinking_budget: int | None = None,
    catalogue_in_prompt: bool | None = None,
) -> WhiteboardExtraction:
    settings = get_settings()
    client = client or get_client()
    model = model or settings.gemini_model
    if thinking_budget is None:
        thinking_budget = settings.gemini_thinking_budget
    if catalogue_in_prompt is None:
        catalogue_in_prompt = settings.catalogue_in_prompt
    try:
        response = client.models.generate_content(
            model=model,
            contents=[
                types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                build_prompt(catalogue, include_catalogue=catalogue_in_prompt),
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=WhiteboardExtraction,
                temperature=0,
                thinking_config=types.ThinkingConfig(thinking_budget=thinking_budget),
            ),
        )
        extraction = WhiteboardExtraction.model_validate_json(response.text)
    except (VisionConfigError, VisionError):
        raise
    except Exception as e:  # genai raises a variety of transport/API errors
        raise VisionError(f"Vision model call failed: {e}") from e

    valid_displays = {e.display for e in catalogue.entries}
    for row in extraction.rows:
        if row.catalogue_guess and row.catalogue_guess not in valid_displays:
            row.catalogue_guess = None
    # The model sometimes returns the header despite the prompt. Headers only
    # sit above the requests, so stop at the first real row.
    while extraction.rows and is_column_header(extraction.rows[0], catalogue):
        extraction.rows.pop(0)
    return extraction
