"""Tests for the memory search for people: the text report (the command) and the API.

Both use office_mcp.memory_search, the same search the agents use. No agent runs.
"""

import sys

import pytest
from fastapi import HTTPException

from agentic_os import brain, office_mcp, web, memory


@pytest.fixture
def notes(temp_memory, temp_jobs):
    memory.save_note("Git branches", "One branch per feature, merged after review.", area="tech",
                     description="How we use branches")
    memory.save_note("Coffee", "Two cups a day, no sugar.", area="personal")
    memory.save_note("Pull requests", "Small pull requests are easier to review.", area="tech")
    return temp_memory


def test_report_lists_the_best_note_first(notes):
    text = office_mcp.search_report("branch feature")

    lines = text.splitlines()
    assert lines[0] == "1. Git branches"
    assert lines[1] == "   memory/wiki/tech/git-branches.md"
    assert "One branch per feature" in lines[2]
    assert "Coffee" not in text


def test_report_respects_the_limit(notes):
    text = office_mcp.search_report("review", limit=1)

    assert text.startswith("1. ")
    assert "2. " not in text


def test_report_cuts_a_long_snippet(temp_memory, temp_jobs):
    memory.save_note("Long note", "word " * 200, area="tech")

    snippet = office_mcp.search_report("long note").splitlines()[2].strip()

    assert snippet.endswith("...")
    assert len(snippet) == office_mcp.SEARCH_REPORT_CHARS


def test_report_says_when_nothing_fits(notes):
    assert office_mcp.search_report("kubernetes") == "No notes found (searched 3)."


@pytest.mark.parametrize("query, limit", [("   ", 5), ("coffee", 0), ("coffee", 99)])
def test_report_stops_on_a_wrong_query_or_limit(notes, query, limit):
    with pytest.raises(office_mcp.ToolError):
        office_mcp.search_report(query, limit)


def test_command_prints_the_report(notes, monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["memory", "search", "branch feature", "--limit", "1"])

    memory.main()

    out = capsys.readouterr().out
    assert out.startswith("1. Git branches\n")
    assert "2. " not in out


def test_command_turns_a_wrong_query_into_a_clear_exit(notes, monkeypatch):
    monkeypatch.setattr(sys, "argv", ["memory", "search", "   "])

    with pytest.raises(SystemExit, match="Error: "):
        memory.main()


def test_api_returns_the_notes_best_first(notes):
    found = web.api_memory_search("branch feature")

    assert found["searched"] == 3
    assert [note["title"] for note in found["notes"]][0] == "Git branches"
    first = found["notes"][0]
    assert first["path"] == "wiki/tech/git-branches.md"
    assert first["description"] == "How we use branches"


def test_api_paths_match_the_brain_nodes(notes):
    """The Brain page finds a result's dot by "note:" + path."""
    ids = {node["id"] for node in brain.graph()["nodes"]}

    for note in web.api_memory_search("review")["notes"]:
        assert "note:" + note["path"] in ids


def test_api_limit(notes):
    assert len(web.api_memory_search("review", limit=1)["notes"]) == 1


@pytest.mark.parametrize("query, limit", [("", 5), ("coffee", 0), ("coffee", 11)])
def test_api_wrong_query_or_limit_is_400(notes, query, limit):
    with pytest.raises(HTTPException) as error:
        web.api_memory_search(query, limit)

    assert error.value.status_code == 400
