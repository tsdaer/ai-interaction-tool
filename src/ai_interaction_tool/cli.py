from __future__ import annotations

import uvicorn


def main() -> None:
    uvicorn.run(
        "ai_interaction_tool.app:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
    )
