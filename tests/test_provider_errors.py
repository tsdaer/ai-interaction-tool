from __future__ import annotations

import httpx

from ai_interaction_tool.providers.base import response_error_detail


def test_response_error_detail_reads_standard_error_object() -> None:
    response = httpx.Response(
        400,
        json={"error": {"message": "Image prompt was rejected."}},
        request=httpx.Request("POST", "https://example.com/images"),
    )

    assert response_error_detail(response) == "Image prompt was rejected."


def test_response_error_detail_handles_top_level_string_json() -> None:
    response = httpx.Response(
        400,
        json="Image generation failed.",
        request=httpx.Request("POST", "https://example.com/images"),
    )

    assert response_error_detail(response) == "Image generation failed."


def test_response_error_detail_falls_back_to_plain_text() -> None:
    response = httpx.Response(
        500,
        text="Internal upstream failure",
        request=httpx.Request("POST", "https://example.com/images"),
    )

    assert response_error_detail(response) == "Internal upstream failure"
