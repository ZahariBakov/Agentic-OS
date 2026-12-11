"""Tests for show(): it prints text, tool calls and the final result.

show() is called directly with small fake events, so no real agent runs.
"""

from agentic_os.stream import show


def assistant(*parts):
    """A fake assistant event with the given content parts."""
    return {"type": "assistant", "message": {"content": list(parts)}}


def test_text_part_is_printed_as_is(capsys):
    show(assistant({"type": "text", "text": "Hello there"}))
    assert capsys.readouterr().out == "Hello there\n"


def test_tool_use_part_shows_name_and_json_input(capsys):
    show(assistant({"type": "tool_use", "name": "Read", "input": {"file_path": "a.py"}}))
    assert capsys.readouterr().out == '[tool] Read {"file_path": "a.py"}\n'


def test_parts_are_printed_in_order(capsys):
    show(
        assistant(
            {"type": "text", "text": "I will read the file."},
            {"type": "tool_use", "name": "Read", "input": {}},
            {"type": "text", "text": "Done."},
        )
    )
    lines = capsys.readouterr().out.splitlines()
    assert lines == ["I will read the file.", "[tool] Read {}", "Done."]


def test_unknown_part_type_prints_nothing(capsys):
    show(assistant({"type": "thinking", "thinking": "secret"}))
    assert capsys.readouterr().out == ""


def test_result_prints_cost_time_and_turns(capsys):
    show({"type": "result", "total_cost_usd": 0.01234, "duration_ms": 2500, "num_turns": 3})
    out = capsys.readouterr().out
    # a blank line first, then the three facts
    assert out == "\nCost:  $0.0123\nTime:  2.5 s\nTurns: 3\n"


def test_other_event_types_print_nothing(capsys):
    show({"type": "system", "subtype": "init", "session_id": "s1"})
    assert capsys.readouterr().out == ""
