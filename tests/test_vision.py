import json
from types import SimpleNamespace

import pytest

from utrequests import vision
from utrequests.models import BoardRow
from utrequests.vision import (
    VisionConfigError,
    VisionError,
    build_prompt,
    extract_rows,
    is_column_header,
)

from .conftest import load_fixture


class FakeClient:
    def __init__(self, text):
        self.calls = []
        outer = self

        class Models:
            def generate_content(self, **kwargs):
                outer.calls.append(kwargs)
                return SimpleNamespace(text=text)

        self.models = Models()


@pytest.fixture
def fake_client():
    return FakeClient(json.dumps(load_fixture("vision_sample.json")))


def test_build_prompt_contains_every_catalogue_line(sample_catalogue):
    prompt = build_prompt(sample_catalogue)
    for entry in sample_catalogue.entries:
        assert f"{entry.page} | {entry.display}" in prompt


def test_extract_rows_parses_structured_output(sample_catalogue, fake_client):
    extraction = extract_rows(
        b"img", "image/jpeg", sample_catalogue, client=fake_client
    )
    assert len(extraction.rows) == 7
    assert extraction.rows[0].raw_title == "Vampire"
    call = fake_client.calls[0]
    assert call["config"].response_mime_type == "application/json"
    assert call["config"].temperature == 0


def test_build_prompt_omits_catalogue_when_disabled(sample_catalogue):
    prompt = build_prompt(sample_catalogue, include_catalogue=False)
    assert "SONGBOOK" not in prompt
    for entry in sample_catalogue.entries:
        assert entry.display not in prompt


def test_extract_rows_passes_thinking_budget(sample_catalogue, fake_client):
    extract_rows(
        b"img", "image/jpeg", sample_catalogue, client=fake_client, thinking_budget=0
    )
    config = fake_client.calls[0]["config"]
    assert config.thinking_config.thinking_budget == 0


def test_extract_rows_defaults_thinking_budget_from_settings(
    sample_catalogue, fake_client
):
    extract_rows(b"img", "image/jpeg", sample_catalogue, client=fake_client)
    assert fake_client.calls[0]["config"].thinking_config.thinking_budget == 0


def test_extract_rows_without_catalogue_prompt_omits_songbook(
    sample_catalogue, fake_client
):
    extract_rows(
        b"img",
        "image/jpeg",
        sample_catalogue,
        client=fake_client,
        catalogue_in_prompt=False,
    )
    sent_prompt = fake_client.calls[0]["contents"][1]
    assert "SONGBOOK" not in sent_prompt


def test_extract_rows_discards_non_verbatim_guesses(sample_catalogue):
    rows = {
        "rows": [
            {
                "raw_title": "Vampire",
                "raw_page": 112,
                "catalogue_guess": "Fake Song - Nobody",
            },
            {
                "raw_title": "Kids",
                "raw_page": 70,
                "catalogue_guess": sample_catalogue.entries[0].display,
            },
        ]
    }
    extraction = extract_rows(
        b"img", "image/jpeg", sample_catalogue, client=FakeClient(json.dumps(rows))
    )
    assert extraction.rows[0].catalogue_guess is None
    assert extraction.rows[1].catalogue_guess == sample_catalogue.entries[0].display


def test_extract_rows_wraps_model_errors(sample_catalogue):
    extraction_error = FakeClient("this is not json")
    with pytest.raises(VisionError):
        extract_rows(b"img", "image/jpeg", sample_catalogue, client=extraction_error)


def test_missing_credentials_raises_config_error(sample_catalogue, monkeypatch):
    import google.auth.exceptions

    def boom(*a, **k):
        raise google.auth.exceptions.DefaultCredentialsError("no ADC")

    monkeypatch.setattr(vision.genai, "Client", boom)
    with pytest.raises(VisionConfigError, match="application-default"):
        extract_rows(b"img", "image/jpeg", sample_catalogue)


def _extract(catalogue, rows):
    client = FakeClient(json.dumps({"rows": rows}))
    return extract_rows(b"img", "image/jpeg", catalogue, client=client)


@pytest.mark.parametrize(
    "header", ["Song title", "Song ritle", "SONG TITLE / Pg.", "Songs", "Title"]
)
def test_extract_rows_drops_leading_column_headers(sample_catalogue, header):
    extraction = _extract(
        sample_catalogue,
        [
            {"raw_title": header},
            {"raw_title": "Pg."},
            {"raw_title": "Vampire", "raw_page": 112},
        ],
    )
    assert [r.raw_title for r in extraction.rows] == ["Vampire"]


@pytest.mark.parametrize(
    "row",
    [
        {"raw_title": "Song 2"},
        {"raw_title": "Song title", "raw_page": 12},
        {"raw_title": "Song title", "catalogue_guess": "Dreams - The Cranberries"},
    ],
    ids=["has a non-header word", "has a page", "has a catalogue guess"],
)
def test_extract_rows_keeps_rows_that_are_not_headers(sample_catalogue, row):
    assert len(_extract(sample_catalogue, [row]).rows) == 1


def test_extract_rows_keeps_header_words_below_the_first_request(sample_catalogue):
    extraction = _extract(
        sample_catalogue, [{"raw_title": "Vampire"}, {"raw_title": "Songs"}]
    )
    assert len(extraction.rows) == 2


def test_header_matching_a_catalogue_title_is_kept(sample_catalogue):
    entry = sample_catalogue.entries[0].model_copy(update={"title": "Title"})
    catalogue = sample_catalogue.model_copy(update={"entries": [entry]})
    assert not is_column_header(BoardRow(raw_title="Title"), catalogue)
